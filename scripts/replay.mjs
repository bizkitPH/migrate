import { readdirSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const cli = fileURLToPath(new URL('../packages/cli/src/main.ts', import.meta.url))
const { MAPPING, CASES } = process.env
if (!MAPPING || !CASES || !statSync(MAPPING).isFile()) throw new Error('Supply MAPPING and CASES')
const files = readdirSync(CASES, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.repro.json'))
  .sort()
if (!files.length) throw new Error('No .repro.json cases found')
for (const file of files) {
  const result = spawnSync(
    process.execPath,
    [cli, 'replay', '--mapping', MAPPING, '--annotations', '--', join(CASES, file)],
    { stdio: 'inherit' },
  )
  if (result.status !== 0) process.exitCode = Math.max(process.exitCode || 0, result.status ?? 2)
}
