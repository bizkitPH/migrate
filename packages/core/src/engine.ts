import {
  check,
  display,
  expectations,
  fieldRules,
  hasLeadingZeros,
  parseDocument,
  safeNumber,
  validateMapping,
  valueOf,
} from './model.ts'
import type {
  Assertion,
  Cell,
  Data,
  Dataset,
  FieldCount,
  Finding,
  Format,
  Kind,
  Mapping,
  Report,
} from './model.ts'
import { checkSize, csvValue, jsonList, needsPrefix, parse, reader, writer } from './io.ts'
import { matchesScale, scaleLabel } from './scale.ts'

function cast(v: unknown, type: Kind, format: Format) {
  if (v == null) return format === 'csv' ? '' : v
  const s = csvValue(v)
  let result: unknown
  if (type === 'text') result = s
  else if (type === 'json') result = typeof v === 'string' ? parseDocument(v) : v
  else if (type === 'boolean') {
    check(/^(true|false)$/i.test(s.trim()), 'Expected true or false')
    result = s.trim().toLowerCase() === 'true'
  } else {
    const input = s.trim()
    check(
      (type === 'integer' ? /^[+-]?\d+$/ : /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i).test(input),
      'Expected ' + type,
    )
    check(safeNumber(input), 'Unsafe ' + type + ' conversion would lose precision')
    result = Number(input)
  }
  return format === 'csv' ? csvValue(result) : result
}
export function empty(mode: Report['mode']): Report {
  return {
    version: 1,
    mode,
    passed: true,
    rows: 0,
    ...(mode === 'round-trip' ? { fields: [] } : {}),
    cells: [],
    converted: [],
    coverage: [],
    findings: [],
    cases: [],
  }
}
type Mode = 'check' | 'round-trip'
interface Options {
  focused?: { field: number; rule: Assertion }
  strict?: boolean
}
export interface Outcome {
  converted: Data
  cells: Cell[]
  findings: Finding[]
}
function same(a: unknown, b: unknown) {
  if (a === b) return true
  // Two different plain values never print alike. Arrays, objects and null have to be compared as text.
  if (typeof a !== 'object' && typeof b !== 'object') return false
  return display(valueOf(a)) === display(valueOf(b))
}
// Check rows one at a time. Visit every row in order once. After that any row can be checked again
// with the same outcome, so callers need not keep millions of cells.
export function evaluator(data: Dataset, m: Mapping, mode: Mode, { focused, strict }: Options = {}) {
  checkSize(data.records.length, m.fields.length)
  const plan = (focused ? [focused.field] : m.fields.map((_, i) => i)).map((field) => {
    const f = m.fields[field],
      active = focused ? [focused.rule] : fieldRules(f)
    return {
      f,
      field,
      tokens: f.scale ? data.numberTokens?.get(f.source) : undefined,
      rules: new Set<Assertion>(strict ? [...active, 'preserve'] : active),
      source: reader(f.source, m.from),
      target: reader(f.target, m.to),
      convert: writer(f.target, m.to),
      restore: writer(f.reverse.target, m.from),
      // The first row of each converted value.
      seen: new Map<string, number>(),
    }
  })
  function row(index: number): Outcome {
    const input = data.records[index],
      line = data.lines[index],
      converted: Data = {},
      restored: Data = {},
      cells: Cell[] = [],
      findings: Finding[] = []
    const fail = (cell: Cell, rule: Assertion, message: string, relatedRow?: number) => {
      cell.status = 'failed'
      findings.push({
        field: cell.field,
        row: index + 1,
        line,
        rule,
        message,
        expected: rule === 'scale' ? scaleLabel(m.fields[cell.field].scale!) : expectations[rule],
        ...(relatedRow ? { relatedRow } : {}),
      })
    }
    for (const { f, field, rules, source, target, convert, restore, seen, tokens } of plan) {
      const original = source(input)
      const cell: Cell = {
        field,
        line,
        row: index + 1,
        original: valueOf(original),
        converted: valueOf(undefined),
        restored: valueOf(undefined),
        status: 'preserved',
      }
      cells.push(cell)
      try {
        const value = cast(original, f.type, m.to)
        convert(converted, value)
        cell.converted = valueOf(value)
      } catch (e) {
        fail(cell, 'convert', display(cell.original) + ': ' + (e as Error).message)
        continue
      }
      if (rules.has('required') && (original == null || original === ''))
        fail(cell, 'required', 'Required field is ' + display(cell.original))
      if (rules.has('scale') && f.scale && original != null && original !== '') {
        const raw = tokens?.get(index) ?? original
        if (!matchesScale(raw, f.scale))
          fail(cell, 'scale', 'Source ' + display(valueOf(raw)) + ' does not match the decimal scale')
        else if (!matchesScale(target(converted), f.scale))
          fail(
            cell,
            'scale',
            display(valueOf(raw)) +
              ' became ' +
              display(cell.converted) +
              '. Repair the source and use Text to keep decimal places',
          )
      }
      if (rules.has('distinct')) {
        const key = display(cell.converted),
          first = seen.get(key)
        if (first === undefined) seen.set(key, index)
        else {
          const a = display(valueOf(source(data.records[first]))),
            b = display(cell.original)
          if (a !== b)
            fail(
              cell,
              'distinct',
              `${a} and ${b} both became ${key} in ${f.target} (${f.type})`,
              first + 1,
            )
        }
      }
      try {
        restore(restored, cast(target(converted), f.reverse.type, m.from))
      } catch (e) {
        if (
          mode === 'round-trip' ||
          rules.has('preserve') ||
          rules.has('leadingZeros') ||
          rules.has('scale')
        )
          fail(
            cell,
            'convert',
            `${display(cell.original)} became ${display(cell.converted)}, which cannot return as ${f.reverse.type}: ` +
              (e as Error).message,
          )
      }
    }
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i],
        { f, rules, source } = plan[i]
      const before = source(input),
        after = source(restored)
      cell.restored = valueOf(after)
      if (
        cell.status !== 'failed' &&
        rules.has('scale') &&
        f.scale &&
        before != null &&
        before !== '' &&
        !matchesScale(after, f.scale)
      )
        fail(
          cell,
          'scale',
          'Restored ' +
            display(cell.restored) +
            ' does not match the decimal scale. Check the reverse mapping',
        )
      if (cell.status !== 'failed' && !same(before, after)) {
        cell.status = after === undefined ? 'missing' : 'changed'
        const message = () =>
          `${display(cell.original)} restored as ${display(cell.restored)} via ${f.target} (${f.type} → ${f.reverse.type})`
        if (rules.has('preserve')) fail(cell, 'preserve', message())
        if (rules.has('leadingZeros') && typeof before === 'string' && hasLeadingZeros(before))
          fail(cell, 'leadingZeros', message())
      }
      if (
        strict &&
        m.to === 'csv' &&
        cell.status !== 'failed' &&
        'value' in cell.converted &&
        typeof cell.converted.value === 'string' &&
        needsPrefix(cell.converted.value)
      )
        fail(cell, 'preserve', 'Spreadsheet-safe CSV would prefix this cell with an apostrophe')
    }
    return { converted, cells, findings }
  }
  // Count the values that did not return the same, with the most affected field first.
  function tally() {
    const counts: FieldCount[] = plan.map(({ f, field }) => ({
      field,
      source: f.source,
      changed: 0,
      missing: 0,
      failed: 0,
    }))
    return {
      add(cells: Cell[]) {
        for (let i = 0; i < cells.length; i++) {
          const { status } = cells[i]
          if (status !== 'preserved') counts[i][status]++
        }
      },
      list: () => counts.filter(affected).sort((a, b) => affected(b) - affected(a)),
    }
  }
  return {
    mode,
    rows: data.records.length,
    tally,
    coverage: plan.flatMap(({ f, rules }) =>
      [...new Set(['convert', ...rules])].map((r) => f.source + ' · ' + r),
    ),
    row,
  }
}
export const affected = (c: FieldCount) => c.changed + c.missing + c.failed
export type Evaluator = ReturnType<typeof evaluator>
// Collect every row in one report. Pass a number of cells to keep when only the first few are shown.
export function collect({ mode, rows, coverage, row, tally }: Evaluator, keep = Infinity) {
  const report = empty(mode),
    counts = tally()
  Object.assign(report, { rows, coverage })
  for (let i = 0; i < rows; i++) {
    const { converted, cells, findings } = row(i)
    report.converted.push(converted)
    counts.add(cells)
    for (const finding of findings) report.findings.push(finding)
    if (report.cells.length < keep) report.cells.push(...cells)
  }
  report.passed = !report.findings.length
  if (report.fields) report.fields = counts.list()
  return report
}
// Write a report as JSON in pieces, because the cells of a large file fit neither in memory nor in one
// string. Pass a collected report without cells. With all off, cells that came back unchanged are only
// counted.
export function* reportParts(
  report: Report,
  { rows, row }: Evaluator,
  indent = 0,
  all = true,
): Generator<string> {
  let omitted = 0,
    comma = ''
  function* cells() {
    for (let i = 0; i < rows; i++)
      for (const cell of row(i).cells) {
        if (all || cell.status !== 'preserved') yield cell
        else omitted++
      }
  }
  const name = (key: string) => {
    const text =
      comma + (indent ? '\n' + ' '.repeat(indent) : '') + '"' + key + '":' + (indent ? ' ' : '')
    comma = ','
    return text
  }
  yield '{'
  for (const [key, value] of Object.entries(report)) {
    yield name(key)
    if (Array.isArray(value))
      yield* jsonList(key === 'cells' ? cells() : value, indent, ' '.repeat(indent))
    else yield JSON.stringify(value)
  }
  if (omitted) yield name('omittedCells') + omitted
  yield (indent ? '\n' : '') + '}'
}
export const evaluate = (data: Dataset, m: Mapping, mode: Mode, focused?: Options['focused']) =>
  collect(evaluator(data, m, mode, { focused }))
// Match a mapping with its data before any row is checked.
export function prepare(data: Dataset, m: Mapping, mode: Mode = 'check', strict = false) {
  validateMapping(m)
  check(data.records.length, 'Expected at least one data row')
  for (const f of m.fields) {
    check(
      data.columns.includes(f.source),
      (m.from === 'csv' ? 'Missing CSV header ' : 'JSON path absent from every record: ') + f.source,
    )
  }
  if (strict) {
    const excluded = data.columns.filter((c) => !m.fields.some((f) => f.source === c))
    check(!excluded.length, 'Strict mapping omits fields: ' + excluded.join(', '))
    check(
      m.to === 'json' || !m.fields.some((f) => needsPrefix(f.target)),
      'Strict CSV export would modify a header',
    )
  }
  return evaluator(data, m, mode, { strict })
}
export function run(text: string, m: Mapping, mode: Mode = 'check', strict = false, keep = Infinity) {
  validateMapping(m)
  return collect(prepare(parse(text, m.from, m.delimiter), m, mode, strict), keep)
}
