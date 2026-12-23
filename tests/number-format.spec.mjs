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
const prices = '[{"price":12345678901234.50},{"price":1.230000000000000}]'
const button = (page, name) => page.getByRole('button', { name, exact: true })
const note = (page) => page.getByText(/2 numbers lose their exact format/)

async function importPrices(page, auto) {
  await page.goto(url)
  await page.getByLabel('Paste CSV or JSON').fill(prices)
  await page.locator('#beginImport').click()
  if (!auto) await page.getByLabel('Let Migo fix my data').uncheck()
  await button(page, 'Import file').click()
  await expect(page.getByText('2 of 2 rows valid')).toBeVisible()
}

test('repair keeps both decimals and undo restores the warning', async ({ page }) => {
  await importPrices(page, true)
  await expect(page.getByText('12345678901234.50', { exact: true })).toBeVisible()
  await expect(page.getByText('1.230000000000000', { exact: true })).toBeVisible()
  await expect(note(page)).toHaveCount(0)
  await button(page, 'Undo repair').click()
  await expect(note(page)).toBeVisible()
  await button(page, 'Redo repair').click()
  await expect(page.getByText('1.230000000000000', { exact: true })).toBeVisible()
  await expect(note(page)).toHaveCount(0)
})

test('raw JSON flags format loss in Preview, Round Trip and export review', async ({ page }) => {
  await importPrices(page, false)
  await expect(note(page)).toContainText('12345678901234.50 becomes 12345678901234.5')
  await expect(page.getByText(/nothing lost/)).toHaveCount(0)
  await button(page, 'Round Trip').click()
  await expect(page.getByText(/2 of 2 preserved after parsing/)).toBeVisible()
  await expect(note(page)).toBeVisible()
  await button(page, 'Export').click()
  await button(page, 'Converted CSV').click()
  await expect(note(page.getByRole('dialog'))).toBeVisible()
})

for (const auto of [true, false]) {
  test(
    'exported converter with a ' + (auto ? 'Text' : 'Number') + ' mapping',
    async ({ page }, info) => {
      await importPrices(page, auto)
      await button(page, 'Export').click()
      const transfer = page.waitForEvent('download')
      await button(page, 'TypeScript converter').click()
      const zip = unzipSync(readFileSync(await (await transfer).path()))
      for (const [name, bytes] of Object.entries(zip)) writeFileSync(info.outputPath(name), bytes)
      writeFileSync(info.outputPath('prices.json'), prices)
      const run = (...flags) =>
        spawnSync(process.execPath, ['converter.ts', 'prices.json', ...flags], {
          cwd: info.outputDir,
          encoding: 'utf8',
        })
      const normal = run()
      expect(normal.status, normal.stderr).toBe(0)
      if (auto) {
        expect(normal.stdout).toContain('"12345678901234.50"')
        expect(normal.stdout).toContain('"1.230000000000000"')
        expect(normal.stderr).not.toContain('Note:')
      } else {
        expect(normal.stderr).toContain('Number formatting changed in row 1')
      }
      const strict = run('--strict-input')
      expect(strict.status, strict.stderr).toBe(0)
      expect(strict.stderr).toContain('2 numbers lose their exact format')
      expect(strict.stdout).toContain('"1.23"')
      expect(strict.stdout).not.toContain('Note:')
    },
  )
}
