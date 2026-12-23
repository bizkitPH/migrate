import {
  collect,
  display,
  importSource,
  infer,
  needsPrefix,
  numberNote,
  numberRisk,
  parse,
  prepare,
  readMapping,
  readRepro,
  repairSource,
  replay,
  reportParts,
  serializeParts,
  stress,
  delimiter as validateDelimiter,
} from '@migrate/core'
import type {
  Cell,
  Dataset,
  Evaluator,
  FieldCount,
  Format,
  Mapping,
  Repro,
  Report,
  Value,
} from '@migrate/core'
import type { Repair, RepairOptions } from '@migrate/core'
import { pageSize } from './pages.ts'
import { portable } from './portable.ts'
export interface Job {
  action:
    | 'import'
    | 'repair'
    | 'check'
    | 'round-trip'
    | 'stress'
    | 'replay'
    | 'convert'
    | 'portable'
    | 'report'
  repairs?: RepairOptions
  auto?: boolean
  format: Format
  delimiter: string
  mapping?: Mapping
  repro?: Repro
  seed?: number
  safe?: boolean
  strict?: boolean
  mode?: Report['mode']
  focusField?: number
}
export interface Result {
  repair?: Repair
  mapping?: Mapping
  repro?: Repro
  columns?: string[]
  report?: Report
  view?: View
  blob?: Blob
}
export type Filter = 'all' | 'failed' | 'changed'
export type PageRequest = {
  action: 'page'
  id: number
  page: number
  filter: Filter
  query: string
  // Limits the round trip to one field.
  field?: number
}
export type Request = Job | PageRequest | { action: 'clear' }
export type Message = { id: number; job: Request; text?: string }
export type Reply = { id: number; result?: Result; error?: string; done?: number }
export interface DigitExample {
  field: number
  row: number
  risk: NonNullable<ReturnType<typeof numberRisk>>
  before: string
  after?: string
}
// The preview lists rows. The round trip lists single values, because a row can have 128 of them.
export type View = Omit<PageRequest, 'action'> & {
  total: number
  counts: Record<Filter, number>
  fields: FieldCount[]
  digits: DigitExample[]
  // Rows with a failed value.
  invalid: number
  // Values that have no converted form at all
  unconverted: number
  scaleFailures: number
  preserved: number
  cellCount: number
  changes: number
  prefixes: number
  numberWarning?: string
}
// The page sends a source once. Later jobs reuse its text and its parsed rows.
let source = ''
let parsed: { key: string; data: Dataset; numberWarning?: string } | undefined
function dataset(format: Format, delimiter: string) {
  const key = format === 'csv' ? format + delimiter : format
  if (parsed?.key !== key) {
    parsed = undefined
    const data = parse(source, format, delimiter)
    // Only the source still has the original decimals. Cache the note across mapping changes.
    const note = format === 'json' ? numberNote(source) : undefined
    parsed = { key, data, numberWarning: note && note.count + ' ' + note.example }
  }
  return parsed.data
}
let newest = 0
let last:
  | {
      m: Mapping
      check: Evaluator
      report: Report
      view: View
      // Row numbers for the preview and cell numbers for the round trip, counted from zero.
      lists: { failed: number[]; changed: number[] }
      found?: { key: string; list: number[] }
    }
  | undefined
// Let other requests in during a long loop, and end the loop when nobody waits for it any more.
async function rest(wanted: () => boolean) {
  await new Promise((resolve) => setTimeout(resolve))
  if (!wanted()) throw new Error('A newer request replaced this one.')
  return performance.now() + 100
}
// Offer a Text shortcut only for a numeric mapping with matching return paths
// and string inputs. One bounded example per field is enough for the preview.
function digitExamples(m: Mapping) {
  const candidates = m.fields.map(
    ({ type, reverse, source }) =>
      reverse.target === source &&
      [type, reverse.type].some((kind) => kind === 'number' || kind === 'integer') &&
      [type, reverse.type].every((kind) => kind === 'number' || kind === 'integer' || kind === 'text'),
  )
  const examples = new Map<number, DigitExample>()
  const short = (s: string) => (s.length > 48 ? s.slice(0, 24) + '…' + s.slice(-18) : s)
  function add(c: Cell) {
    const { field, original } = c
    if (!candidates[field] || 'missing' in original || original.value == null) return
    if (typeof original.value !== 'string') {
      // A mixed JSON column could change genuine numbers into strings.
      candidates[field] = false
      examples.delete(field)
      return
    }
    if (c.status === 'preserved' || examples.has(field)) return
    const input = original.value.trim()
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(input)) return
    const risk = numberRisk(input)
    if (!risk) return
    const after = 'value' in c.restored ? short(String(c.restored.value)) : undefined
    if (after === original.value) return
    examples.set(field, { field, row: c.row, risk, before: short(original.value), after })
  }
  return { add, list: () => [...examples.values()] }
}
// Check every row but keep only what the page needs. A page of cells is worked out again on request.
async function preview(id: number, check: Evaluator, m: Mapping, focusField?: number): Promise<Result> {
  newest = id
  last = undefined
  const numberWarning = parsed?.numberWarning
  const round = check.mode === 'round-trip',
    failed: number[] = [],
    changed: number[] = [],
    { row, tally, ...about } = check,
    byField = tally(),
    digits = digitExamples(m)
  let invalid = 0,
    unconverted = 0,
    scaleFailures = 0,
    preserved = 0,
    changes = 0,
    cellCount = 0,
    prefixes = m.to === 'csv' ? m.fields.filter((f) => needsPrefix(f.target)).length : 0,
    pause = performance.now() + 100
  for (let i = 0; i < check.rows; i++) {
    const { cells, findings } = row(i)
    byField.add(cells)
    let differs = false
    for (const c of cells) {
      digits.add(c)
      if ('missing' in c.converted && !('missing' in c.original)) unconverted++
      if (c.status === 'preserved') preserved++
      else if (c.status !== 'failed') {
        changes++
        differs = true
        if (round) changed.push(cellCount)
      } else if (round) failed.push(cellCount)
      cellCount++
      if (
        m.to === 'csv' &&
        'value' in c.converted &&
        typeof c.converted.value === 'string' &&
        needsPrefix(c.converted.value)
      )
        prefixes++
    }
    if (findings.length) invalid++
    // A failed reverse cast also blocks export when the field must meet a scale.
    if (findings.some((f) => f.rule === 'scale' || (f.rule === 'convert' && m.fields[f.field].scale)))
      scaleFailures++
    if (!round && findings.length) failed.push(i)
    if (!round && differs) changed.push(i)
    if (performance.now() > pause) {
      self.postMessage({ id, done: i + 1 } satisfies Reply)
      pause = await rest(() => newest === id)
    }
  }
  const all = round ? cellCount : check.rows
  last = {
    m,
    check,
    lists: { failed, changed },
    report: {
      version: 1,
      passed: !invalid,
      ...about,
      findings: [],
      cells: [],
      converted: [],
      cases: [],
    },
    view: {
      id,
      page: 0,
      total: all,
      filter: 'all',
      query: '',
      counts: { all, failed: failed.length, changed: changed.length },
      fields: byField.list(),
      digits: digits.list(),
      invalid,
      unconverted,
      scaleFailures,
      changes,
      preserved,
      cellCount,
      prefixes,
      numberWarning,
    },
  }
  const focus = round && last.view.fields.find((f) => f.field === focusField)
  return page(
    {
      action: 'page',
      id,
      page: 0,
      query: '',
      field: focus ? focus.field : undefined,
      filter: focus ? (focus.failed ? 'failed' : 'changed') : 'all',
    },
    id,
  )
}
const text = (v: Value) =>
  ('missing' in v || typeof v.value !== 'string' ? display(v) : v.value).toLowerCase()
let paging = 0
// Find the rows or values that contain the text. Field names count too in the round trip, where each
// line names its field. Choosing a field keeps only its values.
async function search(id: number, { filter, query, field }: PageRequest) {
  const current = last!,
    { check, lists, m, view } = current,
    key = [filter, field, query].join(' ')
  if (current.found?.key === key) return current.found.list
  const wantedText = query.toLowerCase(),
    round = check.mode === 'round-trip',
    width = m.fields.length,
    names = m.fields.map((f) => (f.source + '\n' + f.target).toLowerCase().includes(wantedText)),
    matches = (c: Cell) =>
      text(c.original).includes(wantedText) ||
      text(c.converted).includes(wantedText) ||
      (round && text(c.restored).includes(wantedText))
  const pool = filter === 'all' ? undefined : lists[filter],
    list: number[] = []
  let cells: Cell[] = [],
    loaded = -1,
    pause = performance.now() + 100
  for (let i = 0; i < view.counts[filter]; i++) {
    const item = pool ? pool[i] : i,
      row = round ? Math.floor(item / width) : item
    if (field !== undefined && item % width !== field) continue
    if (!query || (round && names[item % width])) {
      list.push(item)
      continue
    }
    if (row !== loaded) {
      cells = check.row(row).cells
      loaded = row
      if (performance.now() > pause) pause = await rest(() => paging === id && last === current)
    }
    if (round ? matches(cells[item % width]) : cells.some(matches)) list.push(item)
  }
  current.found = { key, list }
  return list
}
async function page(request: PageRequest, id: number): Promise<Result> {
  if (!last || last.view.id !== request.id)
    throw new Error('The preview has changed. Run the check again.')
  paging = id
  const { check, lists, m, report, view } = last,
    { filter, query, field } = request
  const list =
    query || field !== undefined
      ? await search(id, request)
      : filter === 'all'
        ? undefined
        : lists[filter]
  const total = list ? list.length : view.counts.all,
    index = Math.max(0, Math.min(request.page, Math.ceil(total / pageSize) - 1)),
    start = index * pageSize
  const visible = Array.from({ length: Math.min(pageSize, total - start) }, (_, i) =>
    list ? list[start + i] : start + i,
  )
  const shown: Report = { ...report, findings: [], cells: [], converted: [] }
  for (const item of visible) {
    if (check.mode === 'round-trip') {
      const field = item % m.fields.length,
        { cells, findings } = check.row(Math.floor(item / m.fields.length))
      shown.cells.push(cells[field])
      shown.findings.push(...findings.filter((f) => f.field === field))
    } else {
      const { converted, cells, findings } = check.row(item)
      shown.converted.push(converted)
      shown.cells.push(...cells)
      shown.findings.push(...findings)
    }
  }
  return { view: { ...view, page: index, total, filter, query, field }, report: shown }
}
// Hand finished text to the browser piece by piece, so a large export never sits in memory as one
// string.
function pack(parts: Iterable<string>, type: string) {
  const blobs: Blob[] = []
  for (const part of parts) blobs.push(new Blob([part]))
  return new Blob(blobs, { type })
}
function* convertedRows(check: Evaluator) {
  for (let i = 0; i < check.rows; i++) {
    const { converted, findings } = check.row(i)
    if (findings.length) throw new Error('Resolve preview errors before exporting converted data.')
    yield converted
  }
}
// Reports this long list only the cells that failed or changed.
const longReport = 150_000
async function execute(job: Request, id: number): Promise<Result> {
  if (job.action === 'clear') {
    newest = id
    last = undefined
    return {}
  }
  if (job.action === 'page') return page(job, id)
  const { action, format, delimiter } = job
  if (action === 'repair') {
    validateDelimiter(delimiter)
    return { repair: repairSource(source, format, delimiter, job.repairs) }
  }
  if (action === 'import') {
    const start = source.search(/[^\s\uFEFF]/)
    if (format === 'json' && source[start] === '{') {
      // Mapping and replay files have their own strict parsers. Only data
      // records (including JSON Lines) go through automatic repair.
      let doc
      try {
        doc = JSON.parse(source.slice(start))
      } catch (error) {
        if (!job.auto) throw error
        doc = {}
      }
      if ('fixture' in doc) return { repro: readRepro(source) }
      if ('fields' in doc) return { mapping: readMapping(source) }
      if ('cells' in doc && 'findings' in doc)
        throw new Error('This is a report. Import the original data, a mapping or a regression file.')
      if (!job.auto) throw new Error('Expected a JSON array of records. Wrap a single record in [ ].')
    }
    validateDelimiter(delimiter)
    const { data, repair } = job.auto
      ? importSource(source, format, delimiter)
      : { data: dataset(format, delimiter), repair: undefined }
    if (job.auto && !repair) parsed = { key: format === 'csv' ? format + delimiter : format, data }
    if (!data.columns.length || !data.records.length) throw new Error('Add at least one row with fields')
    return { mapping: infer(data, format, delimiter), columns: data.columns, repair }
  }
  const m = job.mapping!
  if (action === 'portable') return { blob: portable(m, job.repro, job.strict, job.safe, job.seed) }
  const mode = action === 'report' ? job.mode : action
  if (mode === 'stress' || mode === 'replay') {
    const report = mode === 'stress' ? stress(m, job.seed) : replay(job.repro!, m)
    return action === 'report'
      ? { blob: new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }) }
      : { report }
  }
  const check = prepare(
    dataset(m.from, m.delimiter),
    m,
    mode === 'round-trip' ? 'round-trip' : 'check',
    job.strict,
  )
  if (action === 'convert')
    return {
      blob: pack(
        serializeParts(convertedRows(check), m, job.safe),
        m.to === 'csv' ? 'text/csv' : 'application/json',
      ),
    }
  if (action === 'report') {
    const all = check.rows * m.fields.length <= longReport
    return { blob: pack(reportParts(collect(check, 0), check, 2, all), 'application/json') }
  }
  return preview(id, check, m, job.focusField)
}
self.onmessage = async ({ data: { id, job, text } }: { data: Message }) => {
  let reply: Reply
  try {
    if (text !== undefined) {
      source = text
      parsed = undefined
    }
    reply = { id, result: await execute(job, id) }
  } catch (e) {
    reply = { id, error: (e as Error).message }
  }
  self.postMessage(reply)
}
