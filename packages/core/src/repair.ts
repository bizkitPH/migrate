import { check, fits, limits, numberRisk, record } from './model.ts'
import type { Format } from './model.ts'
import { checkSize, needsPrefix, parse, scanCsv } from './io.ts'

export const repairs = {
  header: 'Name empty or repeated headers',
  width: 'Keep extra columns and fill short rows with empty cells',
  blank: 'Skip blank lines outside records',
  comma: 'Remove trailing JSON commas',
  digits: 'Keep at-risk numbers as text',
  long: 'Keep numbers with 16 or more digits as text',
  notation: 'Preserve exact number formatting as text',
  array: 'Wrap records in a JSON array',
  trim: 'Trim outer spaces in text values',
}
export type RepairKind = keyof typeof repairs
export type RepairOptions = Partial<Record<RepairKind, boolean>>
export interface RepairGroup {
  kind: RepairKind
  enabled: boolean
  count: number
  examples: { line: number; field: string; before: string; after: string }[]
}
export interface Repair {
  text: string
  groups: RepairGroup[]
  rows: number
  fields: number
  formula?: boolean
  error?: string
}
type Suggest = (type: RepairKind, line: number, field: string, before: string, after: string) => boolean
const abbreviated = (s: string) => (s.length <= 120 ? s : s.slice(0, 78) + '…' + s.slice(-35))
const trim = (s: string) => s.trim()
function csvDraft(text: string, d: string, suggest: Suggest) {
  let width = 0,
    rows = 0,
    header: string[] = []
  scanCsv(text, d, (row, _line, start, end) => {
    if (!header.length) {
      header = row
      width = row.length
    } else if (start !== end || header.length === 1) {
      width = Math.max(width, row.length)
      checkSize(++rows, width)
    }
  })
  checkSize(rows, width)
  const quoted = (s: string) => '"' + s.replaceAll('"', '""') + '"'
  const used = new Set(header)
  function name(base: string) {
    let s = base
    for (let i = 2; used.has(s); i++) s = base.slice(0, 245) + '_' + i
    used.add(s)
    return s
  }
  const seen = new Set<string>()
  const columns = header.map((value, i) => {
    if (!value.trim() || seen.has(value)) {
      const next = name(value.trim() ? value : 'Column_' + (i + 1))
      if (suggest('header', 1, 'Column ' + (i + 1), value, next)) return next
    }
    seen.add(value)
    return value
  })
  const extra = Array.from({ length: width - header.length }, (_, i) =>
    name('Column_' + (header.length + i + 1)),
  )
  const extend =
    extra.length &&
    suggest('width', 1, 'Header', header.length + ' columns', width + ' columns · ' + extra.join(', '))
  if (extend) columns.push(...extra)
  let cursor = 0,
    result = ''
  scanCsv(text, d, (row, line, start, end, next) => {
    const replace = (value: string, to = end) => {
      result += text.slice(cursor, start) + value
      cursor = to
    }
    if (start === 0) {
      if (columns.length !== row.length || columns.some((c, i) => c !== row[i]))
        replace(columns.map(quoted).join(d))
      return
    }
    if (start === end && header.length > 1) {
      if (suggest('blank', line, 'Row', 'Blank line', 'Skip line')) replace('', next)
      return
    }
    let changed = false
    if (row.length < width && suggest('width', line, 'Row', row.length + ' cells', width + ' cells')) {
      while (row.length < width) row.push('')
      changed = true
    }
    for (let i = 0; i < row.length; i++) {
      const value = row[i],
        clean = trim(value)
      if (clean !== value && suggest('trim', line, columns[i] || 'Column ' + (i + 1), value, clean)) {
        row[i] = clean
        changed = true
      }
    }
    if (changed) replace(row.map(quoted).join(d))
  })
  return result + text.slice(cursor)
}

// Edit JSON tokens before parsing to avoid rounding long numbers or touching quoted content.
function jsonDraft(text: string, suggest: Suggest) {
  let output = '',
    cursor = 0,
    depth = 0,
    line = 1,
    key = '',
    previous = ''
  const separated: number[] = []
  const first = text.search(/\S/)
  const wrap = text[first] === '{'
  const edit = (start: number, end: number, replacement: string) => {
    output += text.slice(cursor, start) + replacement
    cursor = end
  }
  function skip(i: number) {
    while (i < text.length && /[ \r\n\t]/.test(text[i])) i++
    return i
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\n' || (ch === '\r' && text[i + 1] !== '\n')) line++
    if (/\s/.test(ch)) continue
    if (ch === '"') {
      const start = i++
      while (i < text.length && text[i] !== '"') {
        if (text[i] === '\\') i++
        i++
      }
      check(i < text.length, 'Unterminated JSON string on line ' + line)
      const s: string = JSON.parse(text.slice(start, i + 1))
      if (text[skip(i + 1)] === ':') key = s
      else if (trim(s) !== s && suggest('trim', line, key || 'String', s, trim(s)))
        edit(start, i + 1, JSON.stringify(trim(s)))
    } else if (ch === '{' || ch === '[') {
      if (wrap && depth === 0 && i !== first) {
        check(
          ch === '{' && previous === '}' && /[\r\n]/.test(text.slice(separated.at(-1), i)),
          'Expected one JSON record per line at line ' + line,
        )
        edit(i, i, ',')
      }
      depth++
      check(depth <= limits.depth + 4, 'Nesting limit exceeded')
    } else if (ch === '}' || ch === ']') {
      depth--
      if (wrap && depth === 0) separated.push(i + 1)
      check(separated.length <= limits.rows, 'Too many JSON records')
    } else if (
      ch === ',' &&
      !['[', '{', ',', ':'].includes(previous) &&
      ['}', ']'].includes(text[skip(i + 1)])
    ) {
      if (suggest('comma', line, 'Separator', ',', 'Remove comma')) edit(i, i + 1, '')
    } else if (ch === '-' || /[0-9]/.test(ch)) {
      const start = i
      while (i + 1 < text.length && /[0-9.eE+-]/.test(text[i + 1])) i++
      const n = text.slice(start, i + 1)
      const risk = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(n) && numberRisk(n)
      if (risk) {
        const kind = risk === 'padding' || risk === 'precision' ? 'digits' : risk
        const replacement = JSON.stringify(n)
        if (suggest(kind, line, key || 'Number', n, replacement)) edit(start, i + 1, replacement)
      }
    }
    previous = ch
  }
  let draft = output + text.slice(cursor)
  if (wrap) {
    const many = separated.length > 1
    if (!many) {
      const doc: unknown = JSON.parse(draft)
      check(
        record(doc) && !('fixture' in doc || 'fields' in doc || ('cells' in doc && 'findings' in doc)),
        'Repair accepts source records only. Open mappings, reports and regression files separately.',
      )
    }
    if (suggest('array', 1, 'Document', many ? 'JSON Lines' : 'Single record', 'JSON array'))
      draft = '[' + draft + ']'
    else if (many) throw new Error('Select “Wrap records in a JSON array” to import JSON Lines.')
  }
  return draft
}

export function repairSource(
  source: string,
  format: Format,
  d = ',',
  options: RepairOptions = {},
): Repair {
  return inspect(source, format, d, options).plan
}

// Even valid JSON needs inspection before parsing. Reuse the validated rows so
// a large clean file does not have to be parsed a second time.
export function importSource(source: string, format: Format, d = ',') {
  if (format === 'csv') {
    try {
      return { data: parse(source, format, d), repair: undefined }
    } catch {
      // Try structural repairs and validate the result below.
    }
  }
  const { plan, data } = inspect(source, format, d, {})
  check(data, plan.error ?? 'Cannot read this file')
  return { data, repair: plan.text === source ? undefined : plan }
}

function inspect(source: string, format: Format, d: string, options: RepairOptions) {
  const groups = new Map<RepairKind, RepairGroup>()
  const suggest: Suggest = (kind, line, field, before, after) => {
    let item = groups.get(kind)
    if (!item) {
      item = { kind, enabled: options[kind] ?? kind !== 'trim', count: 0, examples: [] }
      groups.set(kind, item)
    }
    item.count++
    if (item.examples.length < 8)
      item.examples.push({
        line,
        field: abbreviated(field),
        before: abbreviated(before),
        after: abbreviated(after),
      })
    return item.enabled
  }
  let text = source
  try {
    fits(source)
    const bom = source.startsWith('\uFEFF') ? '\uFEFF' : ''
    const body = source.slice(bom.length)
    text = bom + (format === 'csv' ? csvDraft(body, d, suggest) : jsonDraft(body, suggest))
    const data = parse(text, format, d)
    const { records, columns } = data
    check(records.length && columns.length, 'Add at least one row with fields')
    const formula =
      format === 'csv' &&
      (columns.some(needsPrefix) ||
        records.some((row) => columns.some((col) => needsPrefix(row[col] as string))))
    const plan: Repair = {
      text,
      groups: [...groups.values()],
      rows: records.length,
      fields: columns.length,
      formula,
    }
    return { plan, data }
  } catch (e) {
    const plan: Repair = {
      text,
      groups: [...groups.values()],
      rows: 0,
      fields: 0,
      error: (e as Error).message,
    }
    return { plan, data: undefined }
  }
}
// Tell when reading JSON rewrites a number, such as 1.230 to 1.23. Only the original text shows it, because
// the parsed value is already shorter. The command line and the editor read a file as it is.
export function numberNote(source: string) {
  let total = 0,
    first = ''
  jsonDraft(source.replace(/^\uFEFF/, ''), (kind, _line, _field, before) => {
    // Long numbers have their own repair group, even when parsing also changes their format.
    if (kind === 'notation' || (kind === 'long' && String(Number(before)) !== before)) {
      if (total === 0) first = before
      total++
    }
    return false
  })
  if (!total) return undefined
  const short = (s: string) => (s.length > 40 ? s.slice(0, 39) + '…' : s)
  return {
    count:
      total.toLocaleString('en-US') +
      (total === 1 ? ' number loses its' : ' numbers lose their') +
      ' exact format when the JSON is read.',
    example: 'For example, ' + short(first) + ' becomes ' + short(String(Number(first))) + '.',
  }
}
export function sourceFormat(file: string): Format {
  return /\.(?:json|jsonl|ndjson)$/i.test(file) ? 'json' : 'csv'
}
