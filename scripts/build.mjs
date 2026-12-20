import { build } from 'esbuild'
import { chmodSync, cpSync, copyFileSync } from 'node:fs'
import { checkCredit } from './check-credit.mjs'
const problems = checkCredit()
if (problems.length) throw new Error('Developer credit check failed. ' + problems.join('. '))
const options = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  legalComments: 'none',
  footer: { js: '// Migrate · Copyright (c) 2026 John Syte Tiopes · MIT License' },
}
const cli = 'packages/cli/dist/migrate.cjs'
await build({
  ...options,
  entryPoints: ['packages/cli/src/main.ts'],
  outfile: cli,
  banner: { js: '#!/usr/bin/env node' },
})
chmodSync(cli, 0o755)
await build({
  ...options,
  entryPoints: ['packages/extension/src/extension.ts'],
  external: ['vscode'],
  outfile: 'packages/extension/dist/extension.cjs',
})
cpSync('schemas', 'packages/extension/schemas', { recursive: true })
copyFileSync('LICENSE', 'packages/extension/LICENSE')
copyFileSync('NOTICE', 'packages/extension/NOTICE')
// HELP.md opens from the Help command. README.md is the extension's page in VS Code.
for (const name of ['HELP.md', 'README.md'])
  copyFileSync('docs/how-to-use.md', 'packages/extension/' + name)
