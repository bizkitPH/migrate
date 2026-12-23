import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  matchesScale,
  readMapping,
  readRepro,
  repairSource,
  replay,
  run,
  stress,
  validateMapping,
} from '../packages/core/src/index.ts'

const exact = { mode: 'exact', places: 2 }
const max = { mode: 'max', places: 2 }
function mapping(scale, from = 'csv', source = 'price') {
  return {
    version: 1,
    from,
    to: from === 'csv' ? 'json' : 'csv',
    delimiter: ',',
    fields: [
      {
        source,
        target: 'price',
        type: 'text',
        reverse: { target: source, type: 'text' },
        rules: [],
        scale,
      },
    ],
  }
}

test('max counts significant fractional digits without binary rounding', () => {
  for (const value of [
    '0.29',
    '12.5',
    '12.50',
    '12.500',
    '-0.10',
    '125e-2',
    '1200e-4',
    '.50',
    '0e-999',
    '123456789012345678901234567890.10',
  ])
    assert.equal(matchesScale(value, max), true, value)
  for (const value of [
    '12.505',
    '1e-3',
    '1000e-6',
    '12.50000000000000000000001',
    '0x10',
    ' ',
    'Infinity',
    'NaN',
    false,
    [],
    {},
  ])
    assert.equal(matchesScale(value, max), false, String(value))
  assert.equal(matchesScale('10.000', { ...max, places: 0 }), true)
  assert.equal(matchesScale('1.0', { ...exact, places: 0 }), false)
  assert.equal(matchesScale('42', { ...exact, places: 0 }), true)
})

test('exact requires a plain decimal with the declared scale on each leg', () => {
  const m = mapping(exact)
  const csv = 'price\n12.50\n12.5\n12.500\n12.505\n-0.29\n1250e-2'
  for (const action of ['check', 'round-trip']) {
    const r = run(csv, m, action)
    assert.deepEqual(
      r.findings.map((f) => f.row),
      [2, 3, 4, 6],
    )
    assert.ok(r.findings.every((f) => f.rule === 'scale' && f.expected === 'Exactly 2 decimal places'))
    assert.equal(r.converted[0].price, '12.50')
    assert.equal(r.converted[3].price, '12.505')
    const forward = mapping(exact)
    forward.fields[0].type = 'number'
    assert.match(run('price\n12.50', forward, action).findings[0].message, /became 12.5/)
    const reverse = mapping(exact)
    reverse.fields[0].reverse.type = 'number'
    assert.match(run('price\n12.50', reverse, action).findings[0].message, /Restored/)
  }
})

test('independent price and weight rules coexist with strict comparison and older mappings', () => {
  const m = readMapping(readFileSync('examples/prices.mapping.json', 'utf8'))
  const csv = readFileSync('examples/prices.csv', 'utf8')
  const r = run(csv, m)
  assert.equal(r.passed, true)
  assert.deepEqual(r.converted[1], { unit_price: '0.29', weight_kg: 12.5 })
  assert.equal(run(csv, m, 'round-trip', true).findings[0].rule, 'preserve')
  const bad = 'unit_price,weight_kg\n12.5,12.500\n12.50,12.505'
  assert.deepEqual(
    run(bad, m).findings.map((f) => [f.field, f.row]),
    [
      [0, 1],
      [1, 2],
    ],
  )
  for (const f of m.fields) delete f.scale
  assert.equal(run(bad, m).passed, true)
})

test('raw JSON scale follows the row and nested decoded path even when parsing drops zeros', () => {
  const m = mapping(exact, 'json', 'order.price')
  const raw =
    '[{"order":{"price":12.34},"list":[{"price":1.000}]},\n{"order":{"pr\\u0069ce":12.340}},\n{"order":{"price":12.50}},\n{"order":{"price":1.234e1}}]'
  const result = run(raw, m)
  assert.deepEqual(
    result.findings.map((f) => [f.row, f.line]),
    [
      [2, 2],
      [3, 3],
      [4, 4],
    ],
  )
  assert.match(result.findings[0].message, /12\.340/)
  assert.match(result.findings[1].message, /12\.50.*became/)
  assert.match(result.findings[2].message, /1\.234e1/)
  const repaired = repairSource('[{"order":{"price":12.50}}]', 'json')
  assert.equal(run(repaired.text, m, 'round-trip', true).passed, true)
})

test('optional blanks skip scale, required and non-decimal values still fail', () => {
  const m = mapping(exact, 'json')
  const raw = '[{"price":""},{"price":null},{},{"price":"xyz"},{"price":true}]'
  assert.deepEqual(
    run(raw, m).findings.map((f) => f.row),
    [4, 5],
  )
  m.fields[0].rules.push('required')
  assert.deepEqual(
    run(raw, m).findings.map((f) => f.rule),
    ['required', 'required', 'required', 'scale', 'scale'],
  )
})

test('mapping validation bounds decimal places and rejects malformed scale settings', () => {
  for (const scale of [
    null,
    {},
    [],
    { mode: 'other', places: 2 },
    { ...max, extra: true },
    ...[NaN, Infinity, -1, 101, 1.5, '2', null].map((places) => ({ ...max, places })),
  ])
    assert.throws(() => validateMapping(mapping(scale)))
  const m = mapping({ ...exact, places: 100 })
  assert.equal(run('price\n1.' + '0'.repeat(100), m).passed, true)
})

test('stress and replay preserve the rule and isolate a lost zero', () => {
  const m = mapping(exact)
  assert.equal(stress(m).passed, true)
  m.fields[0].type = 'number'
  const r = stress(m)
  assert.ok(r.coverage.includes('price · scale'))
  const testCase = r.cases.find((c) => c.repro?.assertion.rule === 'scale')
  const repro = readRepro(JSON.stringify(testCase.repro))
  assert.deepEqual(repro.fixture, [{ value: '1.00' }])
  assert.equal(replay(repro).passed, false)
  const fixed = mapping(exact)
  assert.equal(replay(repro, fixed).passed, true)
  delete fixed.fields[0].scale
  assert.throws(() => replay(repro, fixed), /lacks a decimal scale/)
  assert.throws(() => readRepro(JSON.stringify({ ...repro, mapping: fixed })), /Invalid assertion/)
})

for (const action of ['check', 'round-trip']) {
  test('CLI ' + action + ' reports a scale error and withholds the converted file', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'migrate-scale-'))
    t.after(() => rmSync(dir, { recursive: true }))
    const input = join(dir, 'prices.csv'),
      file = join(dir, 'prices.mapping.json'),
      output = join(dir, 'converted.json')
    writeFileSync(file, JSON.stringify(mapping(exact)))
    const check = () =>
      spawnSync(
        process.execPath,
        ['packages/cli/src/main.ts', action, input, '-m', file, '--json', '--out', output],
        { encoding: 'utf8' },
      )
    writeFileSync(input, 'price\n12.5')
    const invalid = check()
    assert.equal(invalid.status, 1, invalid.stderr)
    assert.equal(JSON.parse(invalid.stdout).findings[0].expected, 'Exactly 2 decimal places')
    assert.equal(existsSync(output), false)
    writeFileSync(input, 'price\n12.50')
    const valid = check()
    assert.equal(valid.status, 0, valid.stderr)
    assert.equal(JSON.parse(readFileSync(output, 'utf8'))[0].price, '12.50')
  })
}
