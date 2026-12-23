import {
  readFileSync,
  statSync,
  writeFileSync,
  linkSync,
  unlinkSync,
  openSync,
  closeSync,
  fsyncSync,
} from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { parseArgs } from 'node:util'
import {
  art,
  collect,
  count,
  credit,
  decode,
  developedBy,
  limits,
  locate,
  mappedNumberWarning,
  maxSize,
  parse,
  prepare,
  readMapping,
  readRepro,
  numberNote,
  repairSource,
  repairs,
  sourceFormat,
  replay,
  reportParts,
  serializeParts,
  stress,
  summary,
} from '../../core/src/index.ts'

const version = '1.6.0'
const usage = `Migrate ${version} · ${developedBy}
Export a mapping from the browser, then run one of these commands.

migrate repair <data> [--out <corrected>] [--trim]
migrate check <data> --mapping <file> [--out <converted>]
migrate round-trip <data> --mapping <file> [--out <converted>]
migrate stress --mapping <file> [--seed 42]
migrate replay <case> [--mapping <override>]
migrate help [repair | check | round-trip | stress | replay]

Example
  migrate check records.csv -m records.mapping.json --out converted.json
  migrate replay case.repro.json -m records.mapping.json

Options: --json | --annotations | --quiet, --delimiter <character> for data
Use --strict for data to fail on any omitted column or round-trip change.
Use -m for --mapping. Output paths must be new. Use --version to print the version.
Exit codes: 0 pass, 1 failed assertion or conversion, 2 invalid input`
const commandHelp = new Map([
  [
    'repair',
    'Inspect CSV, TSV, JSON or JSON Lines locally. Dry runs exit 1 for pending changes. Use --out to write a validated raw copy. Add --trim to trim text values. Formula-like cells remain raw.\n  migrate repair records.csv --out cleaned.csv\n  migrate repair events.jsonl --out events.json',
  ],
  [
    'check',
    'Validate source rows and apply a mapping. Add --out to write a new converted file on success.\n  migrate check records.csv -m records.mapping.json --out converted.json',
  ],
  [
    'round-trip',
    'Compare original, converted and restored values. Use --strict for exact preservation.\n  migrate round-trip records.csv -m records.mapping.json --strict --json',
  ],
  [
    'stress',
    'Generate synthetic boundary cases without a source file. Repeat with the same seed (0 to 4294967295).\n  migrate stress -m records.mapping.json --seed 42',
  ],
  [
    'replay',
    'Replay a saved assertion using its embedded mapping. Pass -m to test an updated mapping.\n  migrate replay case.repro.json -m records.mapping.json',
  ],
])
// Show Migo only to a person at a terminal. Pipes, logs and JSON stay plain.
// Git Bash starts Node through winpty, which reports 24 bits of color but can only show 16 colors.
const depth = !process.stdout.isTTY
  ? 1
  : /winpty/.test(process.env._ ?? '')
    ? 4
    : process.stdout.getColorDepth()
const color = !process.env.NO_COLOR && depth >= 4
function banner() {
  if (!process.stdout.isTTY) return
  const facts: [string, string][] = [
    ['Version', version],
    ['Developer', credit.author],
    ['License', credit.license],
    ['Converts', 'CSV <-> JSON'],
    ['Checks', 'round trip, stress test'],
    ['Max file', maxSize],
    ['Max rows', count(limits.rows)],
    ['Max cells', count(limits.cells)],
    ['Runs on', 'Node ' + process.versions.node],
    ['Your data', 'stays on this computer'],
  ]
  const picture = art.terminal(facts, color ? depth : 1, process.stdout.columns)
  if (picture) console.log(picture + '\n')
}
const paint = (text: string) =>
  color
    ? text.replace(
        /^(PASS|FAIL)/,
        (word) => '\x1b[1;' + (word === 'PASS' ? 32 : 31) + 'm' + word + '\x1b[0m',
      )
    : text
function read(path: string) {
  const info = statSync(path)
  if (!info.isFile()) throw new Error('Expected a regular input file')
  if (info.size > limits.bytes) throw new Error(path + ' exceeds ' + maxSize)
  return decode(readFileSync(path))
}
// Publish only complete files. An existing path always wins a concurrent race.
function publish(path: string, parts: Iterable<string>) {
  const temporary = join(dirname(path), '.migrate-' + randomUUID() + '.tmp')
  const fd = openSync(temporary, 'wx', 0o600)
  try {
    try {
      for (const part of parts) writeFileSync(fd, part)
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    linkSync(temporary, path)
  } finally {
    unlinkSync(temporary)
  }
}
// A large report is written in pieces, no faster than the reader takes them.
async function print(parts: Iterable<string>) {
  try {
    await pipeline(Readable.from(parts), process.stdout, { end: false })
  } catch (e) {
    // The reader may stop early, as head does.
    if ((e as NodeJS.ErrnoException).code !== 'EPIPE') throw e
  }
}
const escapeCommand = (s: string) =>
  s.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')
const escapeFile = (s: string) => escapeCommand(s).replaceAll(':', '%3A').replaceAll(',', '%2C')
async function main() {
  const { positionals, values: v } = parseArgs({
    allowPositionals: true,
    options: {
      mapping: { type: 'string', short: 'm' },
      delimiter: { type: 'string' },
      seed: { type: 'string' },
      out: { type: 'string' },
      strict: { type: 'boolean' },
      trim: { type: 'boolean' },
      quiet: { type: 'boolean' },
      json: { type: 'boolean' },
      annotations: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  })
  const [cmd, file] = positionals
  if (v.version) {
    console.log(version)
    return
  }
  if (v.help || cmd === 'help' || !process.argv.slice(2).length) {
    const topic = cmd === 'help' ? file : cmd
    if (topic && (!commandHelp.has(topic) || positionals.length > 2))
      throw new Error('Unknown topic. Run migrate --help.')
    if (!topic) banner()
    const text = topic ? commandHelp.get(topic) + '\n\n' + usage : usage
    console.log(color ? text.replace(/^ *migrate .*/gm, '\x1b[92m$&\x1b[0m') : text)
    return
  }
  if (
    !['check', 'round-trip', 'stress', 'replay', 'repair'].includes(cmd) ||
    (v.trim && cmd !== 'repair') ||
    (cmd === 'repair' && (v.mapping !== undefined || v.annotations)) ||
    positionals.length !== (cmd === 'stress' ? 1 : 2) ||
    [v.json, v.annotations, v.quiet].filter(Boolean).length > 1 ||
    (v.strict && cmd !== 'check' && cmd !== 'round-trip') ||
    v.mapping === '' ||
    v.out === '' ||
    (v.seed !== undefined && (cmd !== 'stress' || !/^\d+$/.test(v.seed))) ||
    (['stress', 'replay'].includes(cmd) && (v.delimiter !== undefined || v.out !== undefined))
  )
    throw new Error(usage)
  if (cmd === 'repair') {
    const d = v.delimiter === '\\t' ? '\t' : (v.delimiter ?? (/\.tsv$/i.test(file) ? '\t' : ','))
    const format = sourceFormat(file)
    if (format === 'json' && v.delimiter !== undefined)
      throw new Error('Delimiter applies only to delimited text.')
    const input = read(file)
    const { text, ...plan } = repairSource(input, format, d, { trim: v.trim })
    const changed = text !== input
    const written = !!v.out && !plan.error
    if (v.out && !plan.error) publish(v.out, [text])
    const status = plan.error ? 'INVALID' : changed && !written ? 'REVIEW' : 'PASS'
    if (v.json)
      console.log(JSON.stringify({ version: 1, mode: 'repair', format, changed, written, ...plan }))
    else {
      console.log(
        status +
          ' · ' +
          plan.rows +
          ' rows · ' +
          plan.fields +
          ' fields' +
          (written ? ' · Saved raw copy' : ''),
      )
      if (!v.quiet) {
        if (plan.error) console.error(plan.error)
        for (const g of plan.groups) {
          console.log((g.enabled ? '✓ ' : 'Optional · ') + repairs[g.kind] + ' (' + g.count + ')')
          for (const e of g.examples)
            console.log(
              '  Line ' +
                e.line +
                ' ' +
                JSON.stringify(e.field) +
                ' · ' +
                JSON.stringify(e.before) +
                ' → ' +
                JSON.stringify(e.after),
            )
        }
        if (status === 'REVIEW') console.log('Use --out with a new path to save the repaired copy.')
        if (plan.formula) console.log('Raw values may contain formulas. Open as text.')
      }
    }
    process.exitCode = plan.error ? 2 : changed && !written ? 1 : 0
    return
  }
  const repro = cmd === 'replay' ? readRepro(read(file)) : undefined
  const source = v.mapping ? read(v.mapping) : undefined
  const m = source !== undefined ? readMapping(source) : repro?.mapping
  if (!m) throw new Error('Missing --mapping')
  if (v.delimiter !== undefined) m.delimiter = v.delimiter === '\\t' ? '\t' : v.delimiter
  const data =
    cmd === 'check' || cmd === 'round-trip' ? ({ text: read(file), mode: cmd } as const) : undefined
  const dataset = data && parse(data.text, m.from, m.delimiter)
  const rows = data && dataset && prepare(dataset, m, data.mode, v.strict)
  const note = data && m.from === 'json' ? numberNote(data.text) : undefined
  // On stderr, so a report or converted data on stdout stays as it is.
  if (note)
    console.error(
      (v.annotations ? '::warning::' : 'Note: ') +
        (v.quiet ? note.count : note.count + ' ' + note.example) +
        ' To keep the format, run migrate repair FILE --out COPY. Use the copy and map the affected fields as text in both directions.',
    )
  // Keep one cell more than the summary shows, so it can say that there are others.
  const r = rows
    ? collect(rows, v.json ? 0 : 101)
    : repro
      ? replay(repro, m)
      : stress(m, Number(v.seed ?? 42))
  const warning = dataset && mappedNumberWarning(dataset, m, r)
  if (warning)
    console.error(
      v.annotations
        ? '::warning::' + escapeCommand(warning)
        : 'Note: ' + (v.quiet ? 'Number formatting changed during conversion.' : warning),
    )
  if (v.out && r.passed) publish(v.out, serializeParts(r.converted, m))
  if (v.quiet) {
    console.log(
      (r.passed ? 'PASS' : 'FAIL') + ' · ' + r.rows + ' rows · ' + r.findings.length + ' findings',
    )
  } else if (v.annotations) {
    const positions = m.fields.map((_, i) => (source ? locate(source, i) : undefined))
    for (const x of r.findings) {
      const loc = positions[x.field] ?? { line: repro ? 1 : x.line, column: 1 }
      console.log(
        '::error file=' +
          escapeFile(v.mapping ?? file) +
          ',line=' +
          loc.line +
          ',col=' +
          loc.column +
          '::' +
          escapeCommand(
            m.fields[x.field].source + ' [' + x.rule + '] ' + x.message + '. Expected: ' + x.expected,
          ),
      )
    }
    console.log(
      (r.passed ? 'PASS' : 'FAIL') +
        ' · ' +
        escapeCommand(file ?? 'stress') +
        ' · ' +
        r.findings.length +
        ' findings',
    )
  } else if (v.json) {
    await print(rows ? reportParts(r, rows) : [JSON.stringify(r)])
    console.log()
  } else console.log(paint(summary(r, m)))
  process.exitCode = r.passed ? 0 : 1
}
main().catch((e: Error) => {
  const error = e.message
  if (process.argv.includes('--quiet')) console.error('Invalid input or output')
  else if (process.argv.includes('--json')) console.log(JSON.stringify({ error }))
  else if (process.argv.includes('--annotations')) console.error('::error::' + escapeCommand(error))
  else console.error('Invalid input: ' + error)
  process.exitCode = 2
})
