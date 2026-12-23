import { maxDecimalPlaces, scaleLabel, type DecimalScale } from './scale.ts'

export type Format = 'csv' | 'json'
export const types = ['text', 'integer', 'number', 'boolean', 'json'] as const
export type Kind = (typeof types)[number]
export const rules = ['distinct', 'preserve', 'leadingZeros', 'required'] as const
export type Rule = (typeof rules)[number]
export type Assertion = Rule | 'convert' | 'scale'
export const expectations: Record<Assertion, string> = {
  distinct: 'Distinct inputs must stay distinct',
  preserve: 'Restore the exact original value and type',
  leadingZeros: 'Keep leading zeros after a round trip',
  required: 'Supply a non-empty value',
  scale: 'Meet the decimal scale set for this field',
  convert: 'Convert without errors or unsafe numbers',
}
export interface Field {
  source: string
  target: string
  type: Kind
  reverse: { target: string; type: Kind }
  rules: Rule[]
  scale?: DecimalScale
}
export const fieldRules = (f: Field): Assertion[] => (f.scale ? [...f.rules, 'scale'] : f.rules)
export interface Mapping {
  version: 1
  from: Format
  to: Format
  delimiter: string
  fields: Field[]
}
export type Data = Record<string, unknown>
export type Value = { missing: true } | { value: unknown }
export interface Repro {
  version: 1
  mapping: Mapping
  seed: number
  scenario: string
  fixture: Value[]
  assertion: { source: string; rule: Assertion }
}
export function assertionLabel({ mapping, assertion }: Repro) {
  const scale = mapping.fields.find((f) => f.source === assertion.source)?.scale
  return assertion.rule === 'scale' && scale ? scaleLabel(scale) : expectations[assertion.rule]
}
export interface Dataset {
  columns: string[]
  records: Data[]
  lines: number[]
  numberTokens?: Map<string, Map<number, string>>
}
export interface Finding {
  field: number
  line: number
  row: number
  rule: Assertion
  expected: string
  message: string
  relatedRow?: number
}
export interface Cell {
  field: number
  row: number
  line: number
  original: Value
  converted: Value
  restored: Value
  status: 'preserved' | 'changed' | 'missing' | 'failed'
}
export interface Case {
  scenario: string
  field: number
  passed: boolean
  findings: Finding[]
  cells: Cell[]
  repro?: Repro
}
// How many values of one field did not return the same.
export interface FieldCount {
  field: number
  source: string
  changed: number
  missing: number
  failed: number
}
export interface Report {
  version: 1
  mode: 'check' | 'round-trip' | 'stress' | 'replay'
  passed: boolean
  rows: number
  findings: Finding[]
  // Round trips only. Fields that returned every value unchanged are left out.
  fields?: FieldCount[]
  cells: Cell[]
  // Unchanged cells left out of a browser report on a large file.
  omittedCells?: number
  converted: Data[]
  coverage: string[]
  seed?: number
  cases: Case[]
}
export const limits = {
  bytes: 50 * 1024 * 1024,
  rows: 500_000,
  fields: 128,
  cells: 5_000_000,
  depth: 32,
}
export const count = (n: number) => n.toLocaleString('en-US')
export const maxSize = limits.bytes / 1024 / 1024 + ' MiB'
export function fits(text: string) {
  // UTF-8 needs one to three bytes for each unit, so most sizes are known without encoding.
  const size = text.length * 3 <= limits.bytes ? 0 : new TextEncoder().encode(text).length
  check(text.length <= limits.bytes && size <= limits.bytes, 'File exceeds ' + maxSize)
}
export const valueOf = (v: unknown): Value => (v === undefined ? { missing: true } : { value: v })
export function display(v: Value): string {
  return 'missing' in v ? '⟨missing⟩' : JSON.stringify(v.value)
}
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
export function record(v: unknown): v is Data {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
function exact(v: unknown, keys: string, label: string): asserts v is Data {
  const names = keys.split(' ')
  check(
    record(v) && Object.keys(v).length === names.length && names.every((k) => Object.hasOwn(v, k)),
    'Invalid ' + label + ' (expected ' + keys + ')',
  )
}
export function delimiter(d: unknown): asserts d is string {
  check(
    typeof d === 'string' && d.length === 1 && d.charCodeAt(0) !== 0 && !/["\r\n\ud800-\udfff]/.test(d),
    'Delimiter must be one character other than a quote or newline',
  )
}
export function path(name: unknown, format: Format): asserts name is string {
  check(
    typeof name === 'string' && name.trim() && name.length <= 256,
    'Field names must contain 1–256 characters',
  )
  if (format === 'json') {
    const parts = name.split('.'),
      quoted = 'JSON name ' + JSON.stringify(name)
    check(parts.length <= limits.depth, quoted + ' has more than ' + limits.depth + ' levels')
    check(
      parts.every((p) => p.trim()),
      quoted + ' has an extra dot. A dot starts a nested object, so remove it or add a name after it.',
    )
    check(
      !parts.some((p) => ['__proto__', 'constructor', 'prototype'].includes(p)),
      quoted + ' uses a reserved word. Choose another name.',
    )
  }
}
function unique(names: string[], format: Format) {
  const seen = new Set(names)
  check(seen.size === names.length, 'Duplicate field name in mapping')
  for (const name of names) {
    path(name, format)
    if (format === 'json') {
      const parts = name.split('.')
      while (parts.length > 1) {
        parts.pop()
        check(!seen.has(parts.join('.')), 'Overlapping JSON paths at ' + name)
      }
    }
  }
}
export function validateMapping(m: unknown): asserts m is Mapping {
  exact(m, 'version from to delimiter fields', 'mapping')
  check(
    m.version === 1 && ((m.from === 'json' && m.to === 'csv') || (m.from === 'csv' && m.to === 'json')),
    'Expected a v1 CSV ↔ JSON mapping',
  )
  delimiter(m.delimiter)
  check(
    Array.isArray(m.fields) && m.fields.length && m.fields.length <= limits.fields,
    'Expected 1–128 mapping fields',
  )
  for (const f of m.fields) {
    const hasScale = record(f) && Object.hasOwn(f, 'scale')
    exact(f, 'source target type reverse rules' + (hasScale ? ' scale' : ''), 'mapping field')
    if (hasScale) {
      exact(f.scale, 'mode places', 'decimal scale')
      const { mode, places } = f.scale
      check(mode === 'max' || mode === 'exact', 'Decimal scale mode must be max or exact')
      check(
        typeof places === 'number' &&
          Number.isInteger(places) &&
          places >= 0 &&
          places <= maxDecimalPlaces,
        'Decimal places must be an integer from 0 to ' + maxDecimalPlaces,
      )
    }
    exact(f.reverse, 'target type', 'reverse mapping')
    check(
      types.includes(f.type as Kind) && types.includes(f.reverse.type as Kind),
      'Unsupported mapping type',
    )
    check(
      Array.isArray(f.rules) &&
        f.rules.every((r) => rules.includes(r)) &&
        new Set(f.rules).size === f.rules.length,
      'Invalid or duplicate rule',
    )
  }
  unique(
    m.fields.map((f) => f.source),
    m.from,
  )
  unique(
    m.fields.map((f) => f.target),
    m.to,
  )
  unique(
    m.fields.map((f) => f.reverse.target),
    m.from,
  )
}
export function validateSeed(n: unknown): asserts n is number {
  check(
    typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 4294967295,
    'Seed must be an unsigned 32-bit integer',
  )
}
export function validateRepro(r: unknown): asserts r is Repro {
  exact(r, 'version mapping seed scenario fixture assertion', 'repro')
  check(
    r.version === 1 &&
      typeof r.scenario === 'string' &&
      r.scenario.length > 0 &&
      r.scenario.length <= 128,
    'Invalid repro version or scenario',
  )
  validateMapping(r.mapping)
  validateSeed(r.seed)
  exact(r.assertion, 'source rule', 'assertion')
  const { source, rule } = r.assertion
  check(
    r.mapping.fields.some((f) => f.source === source && (rule !== 'scale' || f.scale)) &&
      [...rules, 'convert', 'scale'].includes(rule as Rule),
    'Invalid assertion',
  )
  check(
    Array.isArray(r.fixture) && r.fixture.length > 0 && r.fixture.length <= 10,
    'Expected 1–10 fixture values',
  )
  for (const item of r.fixture) {
    if (record(item) && item.missing === true) exact(item, 'missing', 'missing value')
    else exact(item, 'value', 'fixture value')
    check(
      r.mapping.from !== 'csv' || typeof item.value === 'string',
      'CSV fixture values must be strings',
    )
    check(!record(item.value), 'Objects must be mapped by leaf path')
  }
  const values = r.fixture.map((v) => JSON.stringify(v))
  check(
    rule !== 'distinct' || new Set(values).size >= 2,
    'Distinct assertions require two different inputs',
  )
  check(
    rule !== 'leadingZeros' ||
      r.fixture.some((v) => typeof v.value === 'string' && hasLeadingZeros(v.value)),
    'Expected an input with leading zeros',
  )
}
export function readMapping(text: string) {
  const m: unknown = parseDocument(text)
  validateMapping(m)
  return m
}
export function readRepro(text: string) {
  const r: unknown = parseDocument(text)
  validateRepro(r)
  return r
}
export const parseDocument = (text: string) => readDocument(text).value
// Read a JSON document once before parsing it. Refuse duplicate keys and numbers that parsing would
// round, and note the line where each record starts.
export function readDocument(
  text: string,
  numberTokens?: Dataset['numberTokens'],
): { value: unknown; lines: number[] } {
  fits(text)
  text = text.replace(/^\uFEFF/, '')
  const stack: (Set<string> | undefined)[] = [],
    lines: number[] = [],
    keysByDepth: string[] = []
  let line = 1
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') {
      const start = i
      do {
        i = text.indexOf('"', i + 1)
      } while (i !== -1 && escaped(text, i))
      // JSON.parse below explains a missing quote and every other syntax error.
      if (i === -1) break
      const keys = stack.at(-1)
      if (!keys) continue
      let next = i + 1
      while (/\s/.test(text.charAt(next))) next++
      if (text[next] !== ':') continue
      let key = text.slice(start + 1, i)
      if (key.includes('\\')) key = JSON.parse('"' + key + '"')
      check(!keys.has(key), 'Duplicate JSON key ' + JSON.stringify(key) + ' at offset ' + start)
      keys.add(key)
      if (numberTokens && stack.length >= 2) keysByDepth[stack.length - 2] = key
    } else if (c === '{' || c === '[') {
      if (stack.length === 1) lines.push(line)
      stack.push(c === '{' ? new Set() : undefined)
      check(stack.length <= limits.depth + 4, 'Nesting limit exceeded')
    } else if (c === '}' || c === ']') stack.pop()
    else if (c === '\n' || (c === '\r' && text[i + 1] !== '\n')) line++
    else if (c === '-' || (c >= '0' && c <= '9')) {
      const start = i
      while (i + 1 < text.length && /[\d.eE+-]/.test(text[i + 1])) i++
      const token = text.slice(start, i + 1)
      check(
        safeNumber(token) || Number.isNaN(Number(token)),
        'Unsafe number ' + token + ' at offset ' + start + ' — quote it to preserve digits',
      )
      // The browser may add a scale rule after import. Remember only changed
      // spellings of numeric leaf fields, never elements inside an array cell.
      if (
        numberTokens &&
        stack.length >= 2 &&
        String(Number(token)) !== token &&
        !stack.includes(undefined, 1)
      ) {
        const name = keysByDepth.slice(0, stack.length - 1).join('.')
        let column = numberTokens.get(name)
        if (!column) {
          column = new Map()
          numberTokens.set(name, column)
        }
        column.set(lines.length - 1, token)
      }
    }
  }
  return { value: JSON.parse(text), lines }
}
function escaped(text: string, quote: number) {
  let i = quote
  while (text[i - 1] === '\\') i--
  return (quote - i) % 2 === 1
}
export const hasLeadingZeros = (s: string) => /^[+-]?0\d/.test(s)

// Only inspect unquoted numeric tokens. A numeric round trip can succeed while
// changing the spelling of a price, or the type of a long identifier.
export function numberRisk(s: string) {
  if (hasLeadingZeros(s)) return 'padding'
  if (!safeNumber(s)) return 'precision'
  if (s.length >= 16 && s.split(/[eE]/, 1)[0].replace(/[+.-]/g, '').length >= 16) return 'long'
  if (String(Number(s)) !== s) return 'notation'
}
export function safeNumber(s: string) {
  // Every plain decimal of up to 15 digits survives a conversion to a number and back.
  if (s.length <= 15 && !/e/i.test(s)) return true
  const n = Number(s)
  if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) return false
  // Decimal round-trip guard. Ignore insignificant zeros and normalize exponents.
  const normalized = (v: string) => {
    const [base, e = '0'] = v.toLowerCase().replace(/^[-+]/, '').split('e')
    const digits = base.replace('.', '').replace(/^0+/, '')
    if (!digits) return '0'
    const compact = digits.replace(/0+$/, '')
    return (
      compact + 'e' + (Number(e) - (base.split('.')[1]?.length ?? 0) + digits.length - compact.length)
    )
  }
  return normalized(s) === normalized(String(n))
}
