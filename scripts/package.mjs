import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { zipSync } from 'fflate'
import { checkCredit } from './check-credit.mjs'
import { standaloneHtml } from './standalone.mjs'
import { credit, developedBy } from '../packages/core/src/credit.ts'
const problems = checkCredit()
if (problems.length) throw new Error('Developer credit check failed. ' + problems.join('. '))
const out = resolve('release')
mkdirSync(out, { recursive: true })
const { version, homepage, repository, bugs } = JSON.parse(readFileSync('package.json', 'utf8'))
const name = 'migrate-' + version
const artifacts = [name + '.vsix', name + '-web.zip', name + '-cli.tgz', name + '.html']
execFileSync(
  process.execPath,
  [
    resolve('node_modules/@vscode/vsce/vsce'),
    'package',
    '--no-dependencies',
    '-o',
    resolve(out, artifacts[0]),
  ],
  { cwd: 'packages/extension', stdio: 'inherit' },
)
const site = 'packages/web/dist'
const files = {}
for (const path of readdirSync(site, { recursive: true, withFileTypes: true })) {
  if (!path.isFile()) continue
  const file = resolve(path.parentPath, path.name)
  files[file.slice(resolve(site).length + 1).replaceAll('\\', '/')] = readFileSync(file)
}
for (const [name, path] of Object.entries({
  Inter: '@fontsource-variable/inter',
  Jersey: '@fontsource/jersey-25',
  Plex: '@fontsource/ibm-plex-mono',
}))
  files['LICENSE-' + name + '.txt'] = readFileSync('node_modules/' + path + '/LICENSE')
files['LICENSE.txt'] = readFileSync('LICENSE')
files['NOTICE.txt'] = readFileSync('NOTICE')
files['serve.mjs'] = readFileSync('scripts/serve.mjs')
files['HELP.md'] = readFileSync('docs/how-to-use.md')
files['START-HERE.txt'] = Buffer.from(`Migrate ${version} · ${developedBy}

1. Extract the entire ZIP into one folder.
2. Install Node.js 24 or later if needed. Check with node --version.
3. Open a terminal in this folder. Run node serve.mjs and leave it running.
4. Open http://127.0.0.1:4173/#help in your browser.
5. Start with Your first migration. Press ? to reopen Help.

Opening index.html directly does not start the app. No npm install is needed.
To run Migrate without Node or a server, download ${artifacts[3]} and open it.
For offline instructions, open HELP.md in a text editor. Press Ctrl+C to stop the server.
`)
for (const name of ['react', 'react-dom', 'lucide-react', 'fflate', 'scheduler']) {
  const path = resolve('node_modules', name)
  const license = readdirSync(path).find((file) => /^license(\..+)?$/i.test(file))
  if (!license) throw new Error('Missing license for ' + name)
  files['LICENSE-' + name + '.txt'] = readFileSync(resolve(path, license))
}
writeFileSync(resolve(out, artifacts[1]), zipSync(files))
writeFileSync(resolve(out, artifacts[3]), await standaloneHtml(files))
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp/pack-cli-'))
copyFileSync('docs/how-to-use.md', dir + '/README.md')
copyFileSync('packages/cli/dist/migrate.cjs', dir + '/migrate.cjs')
copyFileSync('LICENSE', dir + '/LICENSE')
copyFileSync('NOTICE', dir + '/NOTICE')
writeFileSync(
  dir + '/package.json',
  JSON.stringify({
    name: '@migrate/cli',
    version,
    license: 'MIT',
    author: credit.author,
    description: 'Repair CSV and JSON, check conversions for lost values and replay regressions.',
    homepage,
    repository,
    bugs,
    bin: { migrate: 'migrate.cjs' },
    engines: { node: '>=24' },
  }),
)
const packed = execFileSync(
  process.execPath,
  [process.env.npm_execpath, 'pack', '--silent', '--pack-destination', out],
  { cwd: dir, encoding: 'utf8' },
).trim()
renameSync(resolve(out, packed), resolve(out, artifacts[2]))
const sums = artifacts.map(
  (file) =>
    createHash('sha256')
      .update(readFileSync(resolve(out, file)))
      .digest('hex') +
    '  ' +
    file,
)
writeFileSync(resolve(out, 'SHA256SUMS'), sums.join('\n') + '\n')
console.log(sums.join('\n'))
