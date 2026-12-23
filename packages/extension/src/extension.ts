import * as vscode from 'vscode'
import { randomUUID } from 'node:crypto'
import {
  collect,
  decode,
  describeChanges,
  developedBy,
  display,
  limits,
  locate,
  mappedNumberWarning,
  maxSize,
  readMapping,
  readRepro,
  numberNote,
  parse,
  prepare,
  repairSource,
  scaleLabel,
  sourceFormat,
  replay,
  stress,
} from '@migrate/core'
import { helpPage } from './help.ts'
import type { Mapping, Report } from '@migrate/core'

interface Inputs {
  delimiter?: string
  mapping?: vscode.Uri
  data?: vscode.Uri
  repro?: vscode.Uri
  seed?: number
}
async function pick(label: string, extensions: string[]) {
  return (
    await vscode.window.showOpenDialog({
      openLabel: label,
      canSelectMany: false,
      filters: { [label]: extensions },
    })
  )?.[0]
}
async function read(uri: vscode.Uri) {
  if ((await vscode.workspace.fs.stat(uri)).size > limits.bytes)
    throw new Error('File exceeds ' + maxSize)
  const open = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString())
  return open?.isDirty ? open.getText() : decode(await vscode.workspace.fs.readFile(uri))
}
export function activate(context: vscode.ExtensionContext) {
  const problems = vscode.languages.createDiagnosticCollection('migrate')
  const reports = new Map<string, { text: string; links: vscode.DocumentLink[] }>()
  const scheme = 'migrate-report'
  let serial = 0
  let help: vscode.WebviewPanel | undefined
  context.subscriptions.push(
    problems,
    vscode.workspace.registerTextDocumentContentProvider(scheme, {
      provideTextDocumentContent: (uri) => reports.get(uri.path)?.text ?? '',
    }),
    vscode.languages.registerDocumentLinkProvider(
      { scheme },
      {
        provideDocumentLinks: (doc) => reports.get(doc.uri.path)?.links ?? [],
      },
    ),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      if (doc.uri.scheme === scheme) reports.delete(doc.uri.path)
    }),
  )

  async function show(
    report: Report,
    m: Mapping,
    mapping: vscode.Uri,
    raw: string,
    data?: vscode.Uri,
    note?: ReturnType<typeof numberNote>,
    mappingWarning?: string,
  ) {
    const links: vscode.DocumentLink[] = [],
      errors: vscode.Diagnostic[] = []
    const lines: string[] = [
      (report.passed ? 'PASS' : 'FAIL') + '   Migrate / ' + report.mode,
      report.rows +
        ' rows · ' +
        report.cases.length +
        ' cases · ' +
        report.findings.length +
        ' findings',
      ...(note
        ? [
            note.count + ' ' + note.example,
            'To keep the format, run Migrate: Inspect and Repair. Use the copy and map the affected fields as Text in both directions.',
          ]
        : []),
      ...(mappingWarning ? [mappingWarning] : []),
      '',
    ]
    const link = (label: string, target: vscode.Uri, line: number, column: number) => {
      const range = new vscode.Range(lines.length, 0, lines.length, label.length)
      const item = new vscode.DocumentLink(range, target.with({ fragment: 'L' + line + ',' + column }))
      item.tooltip = 'Open ' + target.fsPath + ' at line ' + line
      links.push(item)
    }
    const clean = (s: string) => s.replace(/[\r\n]/g, ' ')
    for (const x of report.findings.slice(0, 200)) {
      const p = locate(raw, x.field)
      const text = clean(
        m.fields[x.field].source + ' [' + x.rule + '] ' + x.message + '. Expected: ' + x.expected,
      )
      const label = 'Open mapping at ' + p.line + ':' + p.column
      link(label, mapping, p.line, p.column)
      lines.push(label + '    ' + text)
      const range = new vscode.Range(p.line - 1, p.column - 1, p.line - 1, p.column - 1 + p.length)
      const diagnostic = new vscode.Diagnostic(range, text, vscode.DiagnosticSeverity.Error)
      diagnostic.source = 'Migrate'
      if (data) {
        const location = 'Open source line ' + x.line
        link(location, data, x.line, 1)
        lines.push(location)
      }
      errors.push(diagnostic)
    }
    problems.clear()
    problems.set(mapping, errors)
    if (report.findings.length > 200) lines.push('Showing first 200 findings.')
    lines.push('', 'MAPPING')
    for (const [i, f] of m.fields.entries()) {
      const p = locate(raw, i)
      const label = clean(f.source + ' → ' + f.target + ' (' + f.type + ')')
      link(label, mapping, p.line, p.column)
      lines.push(label + (f.scale ? ' · ' + scaleLabel(f.scale) : ''))
    }
    if (report.fields?.length)
      lines.push(
        '',
        'CHANGED BY FIELD',
        ...report.fields.map((c) => clean(c.source + '   ' + describeChanges(c))),
      )
    lines.push('', 'VALUES')
    for (const cell of report.cells.slice(0, 200)) {
      lines.push(
        clean(
          'Row ' +
            cell.row +
            ' · ' +
            m.fields[cell.field].source +
            '   ' +
            display(cell.original) +
            ' → ' +
            display(cell.converted) +
            (report.mode === 'check' ? '' : ' → ' + display(cell.restored) + '   ' + cell.status),
        ),
      )
    }
    if (report.cells.length > 200) lines.push('Showing first 200 cells.')
    lines.push('', 'COVERAGE', ...report.coverage.map(clean), '', 'Migrate · ' + developedBy)
    const uri = vscode.Uri.from({ scheme, path: '/Migrate-' + report.mode + '-' + ++serial + '.txt' })
    reports.set(uri.path, { text: lines.join('\n'), links })
    const doc = await vscode.workspace.openTextDocument(uri)
    await vscode.window.showTextDocument(doc, { preview: true, viewColumn: vscode.ViewColumn.Beside })
    return report
  }
  context.subscriptions.push(
    vscode.commands.registerCommand('migrate.repair', async (args: Inputs = {}) => {
      try {
        const active = vscode.window.activeTextEditor?.document.uri
        const uri =
          args.data ??
          (active?.scheme === 'file' && /\.(csv|tsv|json|jsonl|ndjson)$/i.test(active.path)
            ? active
            : await pick('Inspect source', ['csv', 'tsv', 'json', 'jsonl', 'ndjson']))
        if (!uri) return
        const source = await read(uri)
        const format = sourceFormat(uri.path)
        const delimiter = args.delimiter ?? (/\.tsv$/i.test(uri.path) ? '\t' : ',')
        const plan = repairSource(source, format, delimiter)
        if (plan.error) throw new Error(plan.error)
        if (plan.text === source) {
          void vscode.window.showInformationMessage(
            'Migrate checked ' + plan.rows + ' rows. No structural repairs needed.',
          )
          return { changed: false, rows: plan.rows }
        }
        const copy = await vscode.workspace.openTextDocument({
          content: plan.text,
          language: format === 'json' ? 'json' : 'plaintext',
        })
        const count = plan.groups.reduce((n, g) => n + (g.enabled ? g.count : 0), 0)
        await vscode.commands.executeCommand(
          'vscode.diff',
          uri,
          copy.uri,
          'Migrate · ' + count + ' repairs · Save a copy',
          { preview: false },
        )
        if (plan.formula)
          void vscode.window.showWarningMessage('Raw copy contains possible formulas. Open as text.')
        return { changed: true, rows: plan.rows, copy: copy.uri }
      } catch (e) {
        void vscode.window.showErrorMessage('Migrate: ' + (e as Error).message)
        return undefined
      }
    }),
    vscode.commands.registerCommand('migrate.help', async () => {
      try {
        const guide = decode(
          await vscode.workspace.fs.readFile(vscode.Uri.joinPath(context.extensionUri, 'HELP.md')),
        )
        help ??= vscode.window.createWebviewPanel(
          'migrateHelp',
          'Migrate Help',
          vscode.ViewColumn.Active,
          { enableScripts: false, localResourceRoots: [] },
        )
        help.iconPath = vscode.Uri.joinPath(context.extensionUri, 'icon.png')
        help.onDidDispose(() => {
          help = undefined
        })
        help.webview.html = helpPage(guide, randomUUID())
        help.reveal()
        return help.webview.html
      } catch (e) {
        void vscode.window.showErrorMessage('Migrate: ' + (e as Error).message)
        return undefined
      }
    }),
  )
  for (const cmd of ['preview', 'roundTrip', 'stress', 'replay']) {
    context.subscriptions.push(
      vscode.commands.registerCommand('migrate.' + cmd, async (args: Inputs = {}) => {
        try {
          const active = vscode.window.activeTextEditor?.document.uri
          const use = (pattern: RegExp) =>
            active?.scheme === 'file' && pattern.test(active.path) ? active : undefined
          let data = args.data,
            repro = args.repro
          if (cmd === 'preview' || cmd === 'roundTrip') {
            data ??= use(/\.(csv|tsv|json)$/i)
            if (data && /\.(mapping|repro|report)\.json$/i.test(data.path)) data = undefined
            data ??= await pick('Select source data', ['csv', 'tsv', 'json'])
            if (!data) return
          } else if (cmd === 'replay') {
            repro ??= use(/\.repro\.json$/i) ?? (await pick('Select regression case', ['json']))
            if (!repro) return
          }
          const mapping =
            args.mapping ?? use(/\.mapping\.json$/i) ?? (await pick('Select mapping', ['json']))
          if (!mapping) return
          const raw = await read(mapping),
            m = readMapping(raw)
          if (cmd === 'stress') return await show(stress(m, args.seed), m, mapping, raw, data)
          if (cmd === 'replay')
            return await show(replay(readRepro(await read(repro!)), m), m, mapping, raw, data)
          const input = await read(data!)
          const dataset = parse(input, m.from, m.delimiter)
          // The report shows the first 200 cells. One more says whether there are others.
          const r = collect(prepare(dataset, m, cmd === 'preview' ? 'check' : 'round-trip'), 201)
          const note = m.from === 'json' ? numberNote(input) : undefined
          return await show(r, m, mapping, raw, data, note, mappedNumberWarning(dataset, m, r))
        } catch (e) {
          void vscode.window.showErrorMessage('Migrate: ' + (e as Error).message)
          return undefined
        }
      }),
    )
  }
}
