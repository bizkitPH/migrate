import { check, fieldRules, validateMapping, validateRepro, validateSeed, valueOf } from './model.ts'
import { scaleLabel, type DecimalScale } from './scale.ts'
import type { Assertion, Case, Data, Field, Mapping, Repro, Value } from './model.ts'
import { put } from './io.ts'
import { empty, evaluate } from './engine.ts'

function probe(m: Mapping, field: number, rule: Assertion, values: Value[]) {
  const records = values.map((v) => {
    const row: Data = {}
    if ('value' in v) put(row, m.fields[field].source, m.from, v.value)
    return row
  })
  return evaluate(
    { records, columns: [m.fields[field].source], lines: records.map((_, i) => i + 1) },
    m,
    'round-trip',
    { field, rule },
  )
}
export function replay(repro: Repro, updated?: Mapping) {
  validateRepro(repro)
  const m = updated ?? repro.mapping
  validateMapping(m)
  check(m.from === repro.mapping.from, 'Repro and mapping must use the same source format')
  const { source, rule } = repro.assertion
  const field = m.fields.findIndex((f) => f.source === source)
  check(field !== -1, 'Updated mapping lacks assertion field ' + source)
  check(rule !== 'scale' || m.fields[field].scale, 'Updated mapping lacks a decimal scale for ' + source)
  const result = probe(m, field, rule, repro.fixture)
  result.mode = 'replay'
  delete result.fields
  result.seed = repro.seed
  result.cases = [
    {
      scenario: repro.scenario,
      field,
      passed: result.passed,
      cells: result.cells,
      findings: result.findings,
    },
  ]
  return result
}
type Scenario = [string, unknown[]]
// Start with a valid decimal so a failed probe identifies a conversion problem.
function scaleScenarios(scale: DecimalScale): Scenario[] {
  const n = scale.places
  const samples = [n ? '1.' + '0'.repeat(n) : '1']
  if (n) samples.push('0.' + '0'.repeat(n - 1) + '1')
  return [[scaleLabel(scale), samples]]
}
function scenarios(f: Field, m: Mapping, random: number): Scenario[] {
  const pair = f.rules.includes('distinct')
  const sample = String(100 + (random % 900))
  const cases: Scenario[] = []
  if (f.type === 'boolean') {
    cases.push(['Boolean case', pair ? ['false', 'TRUE', 'true'] : ['TRUE']], ['Whitespace', [' true ']])
  } else if (f.type === 'json') {
    cases.push(
      ['Array value', [m.from === 'json' ? [sample, null] : '["' + sample + '",null]']],
      ['Whitespace', pair ? [' [1] ', '[1]'] : [' [1] ']],
    )
  } else {
    cases.push(
      ['Leading zeros', pair ? [sample + '4', '00123', '123', sample + '5'] : ['00123']],
      ['Unsafe integer', ['9007199254740993']],
      ['Mobile number', pair ? ['09123456789', '9123456789'] : ['09123456789']],
      ['Decimal places', pair ? ['1.230', '1.23'] : ['1.230']],
      ['Whitespace', pair ? [' ' + sample + ' ', sample] : [' ' + sample + ' ']],
      ['Seeded digits', pair ? ['0' + sample, sample] : [sample]],
    )
  }
  cases.push(['Empty string', ['']])
  if (f.rules.includes('leadingZeros') && !cases.some(([name]) => name === 'Leading zeros'))
    cases.push(['Leading zeros', ['00123']])
  if (m.from === 'json')
    cases.push(
      ['Null', pair ? [null, ''] : [null]],
      ['Missing field', pair ? [undefined, ''] : [undefined]],
    )
  return cases
}
// Delete rows while the same assertion still fails. Keep the original boundary
// tokens intact so the reduced fixture documents the exact triggering format.
function shrink(m: Mapping, field: number, rule: Assertion, values: Value[], scenario: string) {
  const matches = (v: Value[]) => probe(m, field, rule, v).findings.some((x) => x.rule === rule)
  for (let i = values.length - 1; i >= 0 && values.length > 1; i--) {
    const candidate = values.filter((_, k) => k !== i)
    if (matches(candidate)) values = candidate
  }
  // Reduce generated digits in lockstep so a collision stays a collision.
  // Leave fixed boundary examples (00123, unsafe integers) reproducible.
  if (scenario === 'Whitespace' || scenario === 'Seeded digits') {
    const smaller = values.map((v) =>
      'value' in v && typeof v.value === 'string'
        ? valueOf(v.value.replace(/[1-9]\d*/g, '1').trimEnd())
        : v,
    )
    if (matches(smaller)) values = smaller
  }
  return values
}
export function stress(m: Mapping, seed = 42) {
  validateMapping(m)
  validateSeed(seed)
  const result = empty('stress')
  result.seed = seed
  let state = seed
  m.fields.forEach((f, i) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    for (const rule of ['convert', ...fieldRules(f)] as Assertion[]) {
      const probes = rule === 'scale' && f.scale ? scaleScenarios(f.scale) : scenarios(f, m, state)
      for (const [scenario, inputs] of probes) {
        if (
          rule === 'leadingZeros' &&
          !['Leading zeros', 'Mobile number', 'Seeded digits'].includes(scenario)
        )
          continue
        if (rule === 'distinct' && inputs.length < 2) continue
        const values = inputs.map(valueOf)
        const initial = probe(m, i, rule, values)
        // Conversion failures are checked once, never counted as assertion passes.
        if (
          rule !== 'convert' &&
          initial.findings.some((x) => x.rule === 'convert') &&
          !initial.findings.some((x) => x.rule === rule)
        )
          continue
        const coverage = f.source + ' · ' + rule
        if (!result.coverage.includes(coverage)) result.coverage.push(coverage)
        const test: Case = {
          scenario: scenario + ' · ' + rule,
          field: i,
          passed: initial.passed,
          cells: initial.cells,
          findings: initial.findings,
        }
        if (!initial.passed) {
          const fixture = shrink(m, i, rule, values, scenario)
          const reduced = probe(m, i, rule, fixture)
          test.cells = reduced.cells
          test.findings = reduced.findings
          test.repro = {
            version: 1,
            mapping: m,
            seed,
            scenario,
            fixture,
            assertion: { source: f.source, rule },
          }
          result.passed = false
          result.findings.push(...reduced.findings)
        }
        result.rows += inputs.length
        result.cases.push(test)
      }
    }
  })
  result.cases.sort(
    (a, b) =>
      Number(a.passed) - Number(b.passed) ||
      Number(b.findings[0]?.rule === 'distinct') - Number(a.findings[0]?.rule === 'distinct'),
  )
  return result
}
