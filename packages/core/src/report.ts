import type { Dataset, FieldCount, Mapping, Report } from './model.ts'
import { display, numberRisk } from './model.ts'
import { reader } from './io.ts'

// A saved numeric mapping can undo the protection added by quoting a decimal during repair.
// Compare the actual output so an unrelated numeric field never causes a warning.
export function mappedNumberWarning(data: Dataset, mapping: Mapping, report: Report) {
  for (const field of mapping.fields) {
    if (field.type !== 'number' && field.type !== 'integer') continue
    const input = reader(field.source, mapping.from)
    const output = reader(field.target, mapping.to)
    for (let i = 0; i < data.records.length; i++) {
      const before = input(data.records[i])
      if (typeof before !== 'string' || before === '') continue
      const after = output(report.converted[i])
      if (after == null || before === String(after)) continue
      const risk = numberRisk(before.trim())
      if (risk !== 'notation' && risk !== 'long') continue
      return (
        'Number formatting changed in row ' +
        (i + 1) +
        ' for ' +
        JSON.stringify(field.source) +
        '. Map the field as Text in both directions to keep the original format.'
      )
    }
  }
}
// Token offsets keep editor links correct for single-line and pretty-printed mappings.
export function locate(text: string, field: number) {
  let index = -1,
    depth = 0,
    inFields = false
  const tokens = [...text.matchAll(/"(?:[^"\\]|\\.)*"|[[\]{}:]/g)]
  for (const [i, t] of tokens.entries()) {
    const k = t[0]
    if (k === '"fields"' && tokens[i + 1]?.[0] === ':') inFields = true
    if (k === '{' || k === '[') {
      if (k === '{' && inFields && depth === 2) index++
      depth++
    }
    if (k === '}' || k === ']') depth--
    if (k === '"type"' && tokens[i + 1]?.[0] === ':' && depth === 3 && index === field) {
      const offset = tokens[i + 2].index!
      const lines = text.slice(0, offset).split(/\r\n?|\n/)
      return {
        line: lines.length,
        column: lines.at(-1)!.length + 1,
        offset,
        length: tokens[i + 2][0].length,
      }
    }
  }
  return { line: 1, column: 1, offset: 0, length: 0 }
}
// For example "2 failed, 12 changed".
export const describeChanges = (c: FieldCount) =>
  (['failed', 'changed', 'missing'] as const)
    .filter((status) => c[status])
    .map((status) => c[status].toLocaleString('en-US') + ' ' + status)
    .join(', ')
export function summary(r: Report, m: Mapping) {
  const lines = [
    (r.passed ? 'PASS' : 'FAIL') +
      ' · ' +
      r.mode +
      ' · ' +
      r.rows +
      ' rows · ' +
      r.cases.length +
      ' cases · ' +
      r.findings.length +
      ' findings',
  ]
  for (const f of r.findings.slice(0, 1000))
    lines.push(
      m.fields[f.field].source +
        ' [' +
        f.rule +
        '] row ' +
        f.row +
        ' (line ' +
        f.line +
        '): ' +
        f.message +
        '. Expected: ' +
        f.expected,
    )
  if (r.findings.length > 1000)
    lines.push('Showing the first 1,000 findings. Use JSON for the full report.')
  if (r.fields?.length) {
    lines.push('By field')
    for (const c of r.fields) lines.push('  ' + c.source + ': ' + describeChanges(c))
  }
  for (const c of r.cells.slice(0, 100))
    lines.push(
      '#' +
        c.row +
        ' ' +
        m.fields[c.field].source +
        ': ' +
        display(c.original) +
        ' → ' +
        display(c.converted) +
        (r.mode === 'check' ? '' : ' → ' + display(c.restored) + ' (' + c.status + ')'),
    )
  if (r.cells.length > 100) lines.push('Showing the first 100 cells. Use JSON for the full report.')
  lines.push('Coverage: ' + r.coverage.join(', '))
  return lines.join('\n')
}
