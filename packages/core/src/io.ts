import { check, count, delimiter, fits, limits, maxSize, path, readDocument, record } from './model.ts'
import type { Data, Dataset, Format, Mapping, Kind } from './model.ts'

export function decode(bytes: Uint8Array) {
  check(bytes.length <= limits.bytes, 'File exceeds ' + maxSize)
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw new Error('File is not UTF-8 text. In Excel, save it as CSV UTF-8 and try again.')
  }
}
// Strict import and repair use the same quote, delimiter and multiline rules.
export function scanCsv(
  text: string,
  d: string,
  visit: (row: string[], line: number, start: number, end: number, next: number) => void,
) {
  delimiter(d)
  check(text, 'Missing CSV header')
  const [quote, newline, carriage, split] = ['"', '\n', '\r', d].map((c) => c.charCodeAt(0))
  let row: string[] = [],
    start = 1,
    line = 1,
    offset = 0
  // Copy whole cells out of the text. The last cell of a line ends at a newline or the end of file.
  for (let i = 0, more = true; more;) {
    let value: string
    if (text[i] === '"') {
      const from = i + 1
      let end = text.indexOf('"', from)
      while (end !== -1 && text[end + 1] === '"') end = text.indexOf('"', end + 2)
      check(end !== -1, 'Unterminated quote on line ' + start)
      value = text.slice(from, end)
      line += value.match(/\r\n?|\n/g)?.length ?? 0
      if (value.includes('"')) value = value.replaceAll('""', '"')
      i = end + 1
      check(
        i === text.length || text[i] === d || text[i] === '\n' || text[i] === '\r',
        'Invalid CSV quote on line ' + line,
      )
    } else {
      const from = i
      for (; i < text.length; i++) {
        const c = text.charCodeAt(i)
        if (c === split || c === newline || c === carriage) break
        if (c === quote) throw new Error('Invalid CSV quote on line ' + line)
      }
      value = text.slice(from, i)
    }
    row.push(value)
    check(row.length <= limits.fields, 'Too many fields on line ' + start)
    if (text[i] === d) i++
    else {
      const end = i
      i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1
      visit(row, start, offset, end, Math.min(i, text.length))
      offset = i
      row = []
      start = ++line
      more = i < text.length
    }
  }
}
function csv(text: string, d: string): Dataset {
  const records: Data[] = [],
    lines: number[] = []
  let columns: string[] = [],
    add: ((row: Data, value: unknown) => void)[] = []
  scanCsv(text, d, (row, start) => {
    if (!columns.length) {
      columns = row
      const seen = new Set<string>()
      for (const col of columns) {
        path(col, 'csv')
        check(!seen.has(col), 'Duplicate CSV header ' + JSON.stringify(col))
        seen.add(col)
      }
      add = columns.map((name) => writer(name, 'csv'))
    } else {
      if (row.length !== columns.length)
        throw new Error(
          'Line ' +
            start +
            (row.length === 1 && !row[0]
              ? ' is blank. Remove it from the file.'
              : ': expected ' + columns.length + ' fields, got ' + row.length),
        )
      checkSize(records.length + 1, columns.length)
      const item: Data = {}
      for (let i = 0; i < add.length; i++) add[i](item, row[i])
      records.push(item)
      lines.push(start)
    }
  })
  return { columns, records, lines }
}
export function checkSize(rows: number, fields: number) {
  // This runs for every row, so write the message only when it is needed.
  const over =
    rows > limits.rows
      ? count(limits.rows) + ' rows'
      : rows * fields > limits.cells
        ? count(limits.cells) + ' cells (rows × fields)'
        : ''
  if (over) throw new Error('File has more than ' + over + '. Split it and try again.')
}
function json(text: string): Dataset {
  const numberTokens = new Map<string, Map<number, string>>()
  const { value, lines } = readDocument(text, numberTokens)
  check(Array.isArray(value), 'Expected a JSON array of records')
  const records = value as Data[]
  const columns = new Set<string>()
  checkSize(records.length, 0)
  function visit(obj: Data, prefix = '') {
    for (const k in obj) {
      const v = obj[k],
        name = prefix + k
      check(!k.includes('.'), 'Literal dots in JSON keys are unsupported')
      if (!record(v) && columns.has(name)) continue
      path(name, 'json')
      if (record(v)) visit(v, name + '.')
      else {
        columns.add(name)
        check(columns.size <= limits.fields, 'File has more than ' + limits.fields + ' fields')
        checkSize(records.length, columns.size)
      }
    }
  }
  for (const item of records) {
    check(record(item), 'Each JSON row must be a record')
    visit(item)
  }
  return { records, columns: [...columns], lines, ...(numberTokens.size && { numberTokens }) }
}
export function parse(text: string, format: Format, d = ','): Dataset {
  fits(text)
  text = text.replace(/^\uFEFF/, '')
  return format === 'csv' ? csv(text, d) : json(text)
}
// Look a path up once, then read or write it in every row.
export function reader(name: string, format: Format): (row: Data) => unknown {
  const keys = format === 'csv' ? [name] : name.split('.')
  if (keys.length === 1) return (row) => (Object.hasOwn(row, name) ? row[name] : undefined)
  return (row) => {
    let node: unknown = row
    for (const key of keys) {
      if (!record(node) || !Object.hasOwn(node, key)) return undefined
      node = node[key]
    }
    return node
  }
}
export function writer(name: string, format: Format): (row: Data, value: unknown) => void {
  const parents = format === 'csv' ? [] : name.split('.')
  const last = parents.pop() ?? name
  return (row, value) => {
    if (value === undefined) return
    let obj = row
    for (const k of parents) {
      if (!Object.hasOwn(obj, k)) obj[k] = {}
      obj = obj[k] as Data
    }
    // A CSV column may have this name. Assigning it would set the prototype instead.
    if (last === '__proto__')
      Object.defineProperty(obj, last, { value, enumerable: true, configurable: true, writable: true })
    else obj[last] = value
  }
}
export const get = (row: Data, name: string, format: Format) => reader(name, format)(row)
export const put = (row: Data, name: string, format: Format, value: unknown) =>
  writer(name, format)(row, value)
// Suggest a target name for a column. In JSON a dot starts a nested object, so names such as
// "Student No." or "Reg. No" lose their dots, while "address.city" stays a path. Pass the names in use
// to get one that fits beside them.
export function suggestTarget(source: string, to: Format, used: string[]) {
  const reserved = (p: string) => ['__proto__', 'constructor', 'prototype'].includes(p)
  const fits = (name: string) =>
    !used.some((u) => u === name || (to === 'json' && (u + '.').startsWith(name + '.'))) &&
    !(to === 'json' && used.some((u) => name.startsWith(u + '.')))
  const parts = source.split('.')
  if (
    fits(source) &&
    (to === 'csv' ||
      (parts.length <= limits.depth && parts.every((p) => p && p === p.trim() && !reserved(p))))
  )
    return source
  let plain = (to === 'csv' ? source : source.replaceAll('.', '')).trim().slice(0, 240) || 'field'
  if (to === 'json' && reserved(plain)) plain += '_'
  let name = plain
  for (let n = 2; !fits(name); n++) name = plain + ' ' + n
  return name
}
export function infer(data: Dataset, from: Format, d = ','): Mapping {
  const to = from === 'csv' ? 'json' : 'csv',
    used: string[] = []
  return {
    version: 1,
    from,
    to,
    delimiter: d,
    fields: data.columns.map((source) => {
      let v: unknown
      if (from === 'json') {
        const read = reader(source, from)
        for (const row of data.records) {
          const current = read(row)
          if (current == null) continue
          if (v == null) v = current
          // A later string may be an identifier preserved by numeric repair.
          // Never cast it to a number merely because the first row was numeric.
          if (typeof current === 'string') {
            v = current
            break
          }
          if (Array.isArray(current)) break
        }
      }
      const type: Kind = Array.isArray(v)
        ? 'json'
        : typeof v === 'number'
          ? 'number'
          : typeof v === 'boolean'
            ? 'boolean'
            : 'text'
      const target = suggestTarget(source, to, used)
      used.push(target)
      return { source, target, type, reverse: { target: source, type }, rules: [] }
    }),
  }
}
export function csvValue(v: unknown) {
  return v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v)
}
export const needsPrefix = (s: string) => /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/.test(s)
export const serialize = (rows: Iterable<Data>, m: Mapping, safe = true) =>
  [...serializeParts(rows, m, safe)].join('')
// Write converted rows in pieces. A large file would not fit in one string.
export function* serializeParts(rows: Iterable<Data>, m: Mapping, safe = true): Generator<string> {
  if (m.to === 'json') {
    yield* jsonList(rows, 2, '')
    return
  }
  const quote = (v: unknown) => {
    let s = csvValue(v)
    if (safe && needsPrefix(s)) s = "'" + s
    return '"' + s.replaceAll('"', '""') + '"'
  }
  const cells = m.fields.map((f) => reader(f.target, 'csv'))
  let part = m.fields.map((f) => quote(f.target)).join(m.delimiter) + '\r\n'
  for (const row of rows) {
    part += cells.map((read) => quote(read(row))).join(m.delimiter) + '\r\n'
    if (part.length > 1e6) {
      yield part
      part = ''
    }
  }
  yield part
}
// The same text as JSON.stringify(list, null, indent), in pieces.
export function* jsonList(list: Iterable<unknown>, indent: number, margin: string): Generator<string> {
  const inner = indent ? '\n' + margin + ' '.repeat(indent) : ''
  let part = '[',
    first = true
  for (const item of list) {
    const text = JSON.stringify(item, null, indent)
    part += (first ? '' : ',') + inner + (indent ? text.replaceAll('\n', inner) : text)
    first = false
    if (part.length > 1e6) {
      yield part
      part = ''
    }
  }
  yield part + (first || !indent ? '' : '\n' + margin) + ']'
}
