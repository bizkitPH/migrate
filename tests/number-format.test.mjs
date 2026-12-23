import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  collect,
  infer,
  mappedNumberWarning,
  numberNote,
  parse,
  prepare,
  repairSource,
} from '../packages/core/src/index.ts'

test('count changed formats once, including long decimals and exponents', () => {
  const source = '[{"prices":[12345678901234.50, 1.230, 1.230000000000000e2, 1234567890123456]}]'
  assert.deepEqual(numberNote(source), {
    count: '3 numbers lose their exact format when the JSON is read.',
    example: 'For example, 12345678901234.50 becomes 12345678901234.5.',
  })
})

test('ignore unchanged long numbers and digits inside quoted strings', () => {
  const source = String.raw`[{"id":1234567890123456,"price":123456789012345.5,"text":"\"1.230000000000000\""}]`
  assert.equal(numberNote(source), undefined)
})

test('repair keeps long decimals in the long number group and preserves all digits', () => {
  const source = '[{"price":1.230000000000000}]'
  const plan = repairSource(source, 'json')
  assert.deepEqual(
    plan.groups.map((group) => group.kind),
    ['long'],
  )
  assert.equal(plan.text, '[{"price":"1.230000000000000"}]')
  assert.equal(numberNote(plan.text), undefined)
  assert.equal(repairSource(source, 'json', ',', { long: false }).text, source)
})

test('notice a numeric mapping that removes a repaired zero outside the preview', () => {
  const rows = Array(205).fill('{"order":{"price":1.23}}')
  rows.push('{"order":{"price":12345678901234.50}}')
  const repaired = repairSource('[' + rows.join(',') + ']', 'json')
  const data = parse(repaired.text, 'json')
  const m = infer(data, 'json')
  const warning = () => mappedNumberWarning(data, m, collect(prepare(data, m), 0))
  assert.equal(warning(), undefined)
  m.fields[0].type = 'number'
  assert.match(warning(), /row 206 for "order.price"/)
})

test('ignore padding, invalid values and unchanged numeric strings in the formatting note', () => {
  const data = parse('price\n007\ninvalid\n1.23\n1234567890123456', 'csv')
  const m = infer(data, 'csv')
  m.fields[0].type = 'number'
  assert.equal(mappedNumberWarning(data, m, collect(prepare(data, m))), undefined)
})

for (const command of ['check', 'round-trip']) {
  test(command + ' warns on stderr and keeps the JSON report readable', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'migrate-format-'))
    t.after(() => rmSync(dir, { recursive: true }))
    const data = join(dir, 'prices.json')
    const mapping = join(dir, 'prices.mapping.json')
    const price = { target: 'price', type: 'number' }
    writeFileSync(data, '[{"price":1.230000000000000}]')
    writeFileSync(
      mapping,
      JSON.stringify({
        version: 1,
        from: 'json',
        to: 'csv',
        delimiter: ',',
        fields: [{ source: 'price', ...price, reverse: price, rules: [] }],
      }),
    )
    const result = spawnSync(
      process.execPath,
      ['packages/cli/src/main.ts', command, data, '-m', mapping, '--strict', '--json'],
      { encoding: 'utf8' },
    )
    assert.equal(result.status, 0, result.stderr)
    assert.equal(JSON.parse(result.stdout).passed, true)
    assert.match(result.stderr, /1 number loses its exact format/)
    assert.match(result.stderr, /1\.230000000000000 becomes 1\.23\./)

    writeFileSync(data, '[{"price":"1.230000000000000"}]')
    const mapped = spawnSync(
      process.execPath,
      ['packages/cli/src/main.ts', command, data, '-m', mapping, '--json'],
      { encoding: 'utf8' },
    )
    assert.equal(mapped.status, 0, mapped.stderr)
    assert.equal(JSON.parse(mapped.stdout).converted[0].price, '1.23')
    assert.match(mapped.stderr, /Number formatting changed in row 1 for "price"/)
    assert.doesNotMatch(mapped.stderr, /when the JSON is read/)
  })
}
