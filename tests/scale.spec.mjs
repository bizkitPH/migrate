import { expect, test } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const port = Number(process.env.MIGRATE_TEST_PORT)
const url = port
  ? 'http://127.0.0.1:' + port
  : pathToFileURL('release/migrate-' + version + '.html').href
const button = (page, name) => page.getByRole('button', { name, exact: true })
const scale = (page) => page.getByRole('checkbox', { name: /Decimal scale/ })

async function importFile(page, text, auto = true) {
  await page.goto(url)
  await page.getByLabel('Paste CSV or JSON').fill(text)
  await page.locator('#beginImport').click()
  if (!auto) await page.getByLabel('Let Migo fix my data').uncheck()
  await button(page, 'Import file').click()
  await button(page, 'Add rule for unit_price').click()
  await scale(page).check()
  await expect(page.getByLabel('Scale mode')).toHaveValue('max')
  await expect(page.getByLabel('Decimal places', { exact: true })).toHaveValue('2')
}

async function download(page, name) {
  await button(page, 'Export').click()
  const transfer = page.waitForEvent('download')
  await button(page, name).click()
  return readFileSync(await (await transfer).path())
}

test('scale is per field, blocks invalid exports, and can be removed', async ({ page }) => {
  await importFile(page, 'unit_price,weight_kg\n12.50,12.505\n12.5,12.5')
  const places = page.getByLabel('Decimal places', { exact: true })
  await places.fill('101')
  await expect(button(page, 'Done')).toBeDisabled()
  await places.fill('2')
  await page.getByLabel('Scale mode').selectOption('exact')
  await button(page, 'Done').click()
  await expect(page.getByText(/Row 2 .*unit_price.*Exactly 2 decimal places/)).toBeVisible()
  await button(page, 'Export').click()
  await expect(button(page, 'Converted JSON')).toBeDisabled()
  await button(page, 'Export').click()
  await button(page, 'Round Trip').click()
  await expect(page.getByText(/Row 2 .*unit_price.*Exactly 2 decimal places/)).toBeVisible()
  await button(page, 'Export').click()
  await expect(button(page, 'Converted JSON')).toBeDisabled()
  await button(page, 'Export').click()
  await button(page, 'Edit decimal scale for unit_price').click()
  await page.getByLabel('Scale mode').selectOption('max')
  await button(page, 'Done').click()
  await button(page, 'Preview').click()
  await expect(page.getByText('2 of 2 rows valid')).toBeVisible()
  const m = JSON.parse(await download(page, 'Mapping'))
  expect(m.fields[0].scale).toEqual({ mode: 'max', places: 2 })
  expect(m.fields[1].scale).toBeUndefined()
  await button(page, 'Edit decimal scale for unit_price').click()
  await scale(page).uncheck()
  await button(page, 'Done').click()
  expect(JSON.parse(await download(page, 'Mapping')).fields[0].scale).toBeUndefined()
})

test('Stress Test export checks actual rows outside the visible preview', async ({ page }) => {
  await importFile(page, 'unit_price\n' + '12.50\n'.repeat(10) + '12.505')
  await button(page, 'Done').click()
  await expect(page.getByText('10 of 11 rows valid')).toBeVisible()
  await button(page, 'Stress Test').click()
  await expect(page.getByText(/synthetic cases .* 0 failed/)).toBeVisible()
  await button(page, 'Export').click()
  await button(page, 'Converted JSON').click()
  await expect(page.getByText('Resolve failed values before downloading.')).toBeVisible()
  await expect(button(page, 'Download JSON')).toBeDisabled()
})

test('a raw JSON number cannot silently lose its third decimal place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await importFile(page, '[{"unit_price":12.340}]', false)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy()
  await page.getByLabel('Scale mode').selectOption('exact')
  await button(page, 'Done').click()
  await expect(page.getByText(/unit_price.*12\.340.*Exactly 2 decimal places/)).toBeVisible()
})

test('exported converter enforces exact prices and numeric limits on weight', async ({ page }, info) => {
  await importFile(page, 'unit_price,weight_kg\n12.50,12.500')
  await page.getByLabel('Scale mode').selectOption('exact')
  await button(page, 'Done').click()
  await button(page, 'Add rule for weight_kg').click()
  await scale(page).check()
  await button(page, 'Done').click()
  await expect(page.getByText('1 of 1 rows valid')).toBeVisible()
  const zip = unzipSync(await download(page, 'TypeScript converter'))
  for (const [name, bytes] of Object.entries(zip)) writeFileSync(info.outputPath(name), bytes)
  const run = (values) => {
    writeFileSync(info.outputPath('prices.csv'), 'unit_price,weight_kg\n' + values)
    return spawnSync(process.execPath, ['converter.ts', 'prices.csv'], {
      cwd: info.outputDir,
      encoding: 'utf8',
    })
  }
  const good = run('12.50,12.500')
  expect(good.status, good.stderr).toBe(0)
  expect(JSON.parse(good.stdout)[0].unit_price).toBe('12.50')
  for (const [values, expected] of [
    ['12.5,12.50', /unit_price.*Exactly 2 decimal places/],
    ['12.50,12.505', /weight_kg.*At most 2 decimal places/],
  ]) {
    const bad = run(values)
    expect(bad.status).toBe(1)
    expect(bad.stderr).toMatch(expected)
    expect(bad.stdout).toBe('')
  }
})
