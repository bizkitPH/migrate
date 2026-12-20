// Stop a build or release that drops or rewrites the developer credit.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { credit } from '../packages/core/src/credit.ts'
const seal = '0dd1ebf634230f6b19ce2fb38bdd336ade1172209853cbaebc4e66f9999354c9'
export function checkCredit(read = (path) => readFileSync(path, 'utf8'), current = credit) {
  const problems = []
  const digest = createHash('sha256').update(JSON.stringify(current)).digest('hex')
  if (digest !== seal) problems.push('packages/core/src/credit.ts was changed')
  const notice = 'Copyright (c) ' + current.year + ' ' + current.author
  for (const path of ['LICENSE', 'NOTICE'])
    if (!read(path).includes(notice)) problems.push(path + ' no longer contains "' + notice + '"')
  for (const name of ['', 'packages/core/', 'packages/cli/', 'packages/web/', 'packages/extension/'])
    if (JSON.parse(read(name + 'package.json')).author !== current.author)
      problems.push(name + 'package.json names another author')
  for (const [path, marker] of [
    ['packages/web/src/main.tsx', '{developedBy}'],
    ['packages/cli/src/main.ts', 'developedBy'],
    ['packages/extension/src/extension.ts', 'developedBy'],
    ['packages/web/src/portable.ts', 'developedBy'],
    ['packages/web/index.html', current.author],
  ])
    if (!read(path).includes(marker)) problems.push(path + ' no longer shows the credit')
  return problems
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const problems = checkCredit()
  if (problems.length) {
    console.error('Developer credit check failed.\n- ' + problems.join('\n- '))
    process.exitCode = 1
  } else console.log('Developer credit verified · ' + credit.author)
}
