import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  Save,
  FolderClosed,
  Undo2,
  Braces,
  Check,
  ChevronDown,
  CircleHelp,
  CloudOff,
  Download,
  Eye,
  FileCheck2,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FlaskConical,
  FolderOpen,
  Import,
  LayoutDashboard,
  LockKeyhole,
  Pencil,
  Play,
  ShieldCheck,
  Upload,
  WandSparkles,
  X,
} from 'lucide-react'
import {
  count,
  credit,
  decode,
  developedBy,
  display,
  assertionLabel,
  limits,
  maxSize,
  readMapping,
  sourceFormat,
} from '@migrate/core'
import type { FieldCount, Format, Mapping, Report, Repro } from '@migrate/core'
import type { Filter, Message, Reply, Request, Result, View } from './worker.ts'
import { createWorker, logo, standalone } from './runtime.ts'
import { MappingTable, Modal } from './ui.tsx'
import { ByField, DataView, Status, Tests, ViewToggle } from './results.tsx'
import { Help, type Topic } from './help.tsx'
import { RepairDialog, MigoFix, RepairTools, repairedFile, type Receipt } from './repair.tsx'
import { Start, SaveDialog } from './start.tsx'
import type { Project, Source } from './projects.ts'
import { Guide, Migo, SoundButton } from './migo.tsx'
import type { Advice } from './migo.tsx'
import '@fontsource-variable/inter'
import '@fontsource/jersey-25/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'
import './workspace.css'
import './migo.css'
import './mobile.css'

let worker: Worker | undefined
let sequence = 0
interface Task {
  resolve: (r: Result) => void
  reject: (e: Error) => void
  progress?: (rows: number) => void
}
const pending = new Map<number, Task>()
// The source text the worker already has. Copying a large file again for every check would be slow.
let sent: string | undefined
function getWorker() {
  if (worker) return worker
  const instance = createWorker()
  instance.onmessage = ({ data: { id, result, error, done } }: { data: Reply }) => {
    const task = pending.get(id)
    if (done !== undefined) {
      task?.progress?.(done)
      return
    }
    if (result) task?.resolve(result)
    else task?.reject(new Error(error))
    pending.delete(id)
  }
  instance.onmessageerror = instance.onerror = () => {
    instance.terminate()
    worker = sent = undefined
    for (const task of pending.values())
      task.reject(new Error('Processing stopped. Retry the operation or use a smaller file.'))
    pending.clear()
  }
  worker = instance
  return instance
}
function submit(job: Request, text?: string, progress?: Task['progress']) {
  return new Promise<Result>((resolve, reject) => {
    const id = ++sequence,
      target = getWorker()
    target.postMessage({ id, job, text: text === sent ? undefined : text } satisfies Message)
    if (text !== undefined) sent = text
    pending.set(id, { resolve, reject, progress })
  })
}
function download(name: string, body: Blob | object) {
  const url = URL.createObjectURL(
    body instanceof Blob
      ? body
      : new Blob([JSON.stringify(body, null, 2) + '\n'], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
const tabs = [
  ['check', 'Preview', Eye],
  ['round-trip', 'Round Trip', ArrowLeftRight],
  ['stress', 'Stress Test', FlaskConical],
] as const
const empty: Mapping = { version: 1, from: 'csv', to: 'json', delimiter: ',', fields: [] }
const defaults = { name: '', text: '', format: 'csv' as Format, columns: [] as string[] }
const message = (e: unknown) => (e as Error).message
// Tell one bad field from a problem across the file.
function where(fields: FieldCount[]) {
  const list = fields
      .map((c) => ({ name: '“' + shorten(c.source) + '”', values: c.changed + c.missing }))
      .filter((c) => c.values)
      .sort((a, b) => b.values - a.values),
    total = list.reduce((n, c) => n + c.values, 0)
  if (!total) return ''
  if (total === 1) return ' in ' + list[0].name
  if (list.length === 1) return ', all in ' + list[0].name
  return list[0].values * 2 > total
    ? ', mostly in ' + list[0].name
    : ' across ' + count(list.length) + ' fields'
}
const shorten = (s: string) => (s.length > 40 ? s.slice(0, 39) + '…' : s)

function App() {
  const [source, setSource] = useState(defaults)
  const [receipt, recordRepair] = useState<Receipt>()
  const [mapping, setMapping] = useState(empty)
  const [title, setTitle] = useState('')
  const [initialInput, selectInput] = useState<File | string | Source>()
  const [identity, identify] = useState({ id: '', revision: 0 })
  const [dirty, mark] = useState(false)
  const [history, undoStack] = useState<Mapping[]>([])
  const [exporting, exportState] = useState(false)
  const home = !mapping.fields.length
  // Start each screen at its title, even when the previous one was scrolled.
  useEffect(() => {
    // New browsers return a promise here, which React would take for a cleanup function.
    scrollTo(0, 0)
  }, [home])
  const loaded = !!source.text
  const omitted = source.columns.filter((c) => !mapping.fields.some((f) => f.source === c))
  const [editing, edit] = useState(false)
  const [mode, setMode] = useState<Report['mode']>('check')
  const [modal, setModal] = useState('')
  const [help, showHelp] = useState<Topic | undefined>(location.hash === '#help' ? 'start' : undefined)
  const [leaveAfterSave, leave] = useState(false)
  const [menu, setMenu] = useState(false)
  const [safe, setSafe] = useState(true)
  const [strict, setStrict] = useState(false)
  const [code, setCode] = useState(false)
  const [seed, setSeed] = useState(42)
  const [tick, refresh] = useState(0)
  const [cases, setCases] = useState<Repro[]>([])
  const [active, activate] = useState<Repro>()
  const [candidate, confirm] = useState<Repro>()
  const [view, showView] = useState<View>()
  const focusField = useRef<number | undefined>(undefined)
  const pageSeq = useRef(0)
  async function navigate(page: number, filter: Filter, query: string, field?: number) {
    if (!view) return
    const current = ++pageSeq.current
    try {
      const result = await submit({ action: 'page', page, filter, query, field, id: view.id })
      if (current === pageSeq.current) {
        setReport(result.report)
        showView(result.view)
      }
    } catch (e) {
      if (current === pageSeq.current) notify(message(e))
    }
  }
  // Advice opens a filter with an empty search box, which a fresh table gives.
  const [opened, reopen] = useState(0)
  function open(filter: Filter, field?: number) {
    void navigate(0, filter, '', field).then(() => reopen((n) => n + 1))
  }
  const [report, setReport] = useState<Report>()
  const [checked, setChecked] = useState(0)
  const [error, setError] = useState('')
  const [offline, ready] = useState<boolean>(standalone)
  const [notice, notify] = useState('')
  const dropdown = useRef<HTMLDivElement>(null)
  const results = useRef<HTMLElement>(null)
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/-migration$/, '') || 'migration'
  function resetSession() {
    focusField.current = undefined
    setStrict(false)
    identify({ id: '', revision: 0 })
    mark(false)
    undoStack([])
    setCases([])
    activate(undefined)
    confirm(undefined)
    setReport(undefined)
    setSafe(true)
    setCode(false)
    setSeed(42)
    setError('')
    setMenu(false)
    setSource(defaults)
    recordRepair(undefined)
    setMode('check')
    setTitle('')
    selectInput(undefined)
    edit(false)
  }
  function homeScreen() {
    resetSession()
    setMapping(empty)
    close()
    void submit({ action: 'clear' }, '').catch(() => undefined)
  }
  async function openProject(p: Project) {
    const data = p.source
    const cols = data
      ? (await submit({ format: data.format, delimiter: data.delimiter, action: 'import' }, data.text))
          .columns
      : undefined
    if (data && !cols) throw new Error('Invalid saved source')
    resetSession()
    identify({ id: p.id, revision: p.revision })
    setStrict(p.strict === true)
    setTitle(p.title)
    setMapping(p.mapping)
    setSeed(p.seed)
    setCases(p.cases)
    if (data) setSource({ ...data, columns: cols! })
  }
  function startImport(input?: File | string | Source) {
    selectInput(input)
    setModal('import')
  }
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const job = {
    strict,
    format: source.format,
    delimiter: mapping.delimiter,
    mapping,
    repro: active,
    seed,
  }
  const close = () => {
    setModal('')
    leave(false)
  }
  function closeHelp() {
    showHelp(undefined)
    if (location.hash === '#help')
      window.history.replaceState(null, '', location.pathname + location.search)
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.key !== '?' ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        document.querySelector('dialog[open]')
      )
        return
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,[contenteditable]'))
        return
      e.preventDefault()
      setMenu(false)
      showHelp('start')
    }
    const link = () => {
      if (location.hash === '#help') showHelp('start')
    }
    window.addEventListener('keydown', shortcut)
    window.addEventListener('hashchange', link)
    return () => {
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('hashchange', link)
    }
  }, [])
  useEffect(() => {
    if (!standalone && import.meta.env.PROD && 'serviceWorker' in navigator)
      navigator.serviceWorker
        .register('./sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(() => ready(true))
        .catch(() => ready(false))
    const outside = (e: MouseEvent) => {
      if (!dropdown.current?.contains(e.target as Node)) setMenu(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
    }
    // A file dropped beside a drop area must not replace the app with its contents.
    const stray = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    document.addEventListener('click', outside)
    document.addEventListener('keydown', escape)
    window.addEventListener('dragover', stray)
    window.addEventListener('drop', stray)
    return () => {
      window.removeEventListener('dragover', stray)
      window.removeEventListener('drop', stray)
      document.removeEventListener('click', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => notify(''), 3800)
    return () => clearTimeout(id)
  }, [notice])
  useEffect(() => {
    let alive = true
    pageSeq.current++
    showView(undefined)
    setReport(undefined)
    setError('')
    setChecked(0)
    if (home || (!loaded && (mode === 'check' || mode === 'round-trip'))) return
    const timer = setTimeout(() => {
      if ((mode === 'check' || mode === 'round-trip') && source.format !== mapping.from) {
        setError('Import a ' + mapping.from.toUpperCase() + ' data file for this mapping.')
        return
      }
      const field = focusField.current
      focusField.current = undefined
      submit(
        { ...job, action: mode, focusField: field },
        mode === 'stress' || mode === 'replay' ? undefined : source.text,
        (rows) => {
          if (alive) setChecked(rows)
        },
      )
        .then((r) => {
          if (alive) {
            setReport(r.report)
            showView(r.view)
          }
        })
        .catch((e) => {
          if (alive) setError(message(e))
        })
    }, 120)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [source, mapping, mode, seed, tick, active, strict])
  function update(m: Mapping) {
    setReport(undefined)
    undoStack((items) => [mapping, ...items.slice(0, 29)])
    mark(true)
    setMapping(m)
  }
  function switchTab(next: Report['mode']) {
    if (mode !== next) setReport(undefined)
    focusField.current = undefined
    setMode(next)
  }
  function inspectField(c: FieldCount) {
    close()
    if (mode === 'round-trip') open(c.failed ? 'failed' : 'changed', c.field)
    else {
      switchTab('round-trip')
      focusField.current = c.field
    }
    results.current?.scrollIntoView({ block: 'start' })
  }
  function protect(fields: number[]) {
    const selected = new Set(fields)
    update({
      ...mapping,
      fields: mapping.fields.map((f, i) =>
        selected.has(i) ? { ...f, type: 'text', reverse: { ...f.reverse, type: 'text' } } : f,
      ),
    })
    const what =
      fields.length === 1
        ? '“' + shorten(mapping.fields[fields[0]].source) + '”'
        : count(fields.length) + ' fields'
    notify(what + ' set to Text in both directions. Checking again…')
  }
  function replay(r: Repro, useOriginal: boolean) {
    if (useOriginal) {
      update(r.mapping)
      if (source.format !== r.mapping.from) {
        setSource(defaults)
        recordRepair(undefined)
      }
    }
    activate(r)
    switchTab('replay')
    refresh(tick + 1)
    close()
    requestAnimationFrame(() => results.current?.scrollIntoView({ block: 'nearest' }))
  }
  function remember(r: Repro) {
    mark(true)
    setCases([r, ...cases.filter((c) => JSON.stringify(c) !== JSON.stringify(r))])
  }
  async function output(kind: 'mapping' | 'convert' | 'portable' | 'report' | 'round-trip') {
    setMenu(false)
    exportState(true)
    try {
      if (kind === 'mapping') {
        const doc = readMapping(JSON.stringify(mapping))
        download(base + '.mapping.json', doc)
      } else {
        if ((kind === 'convert' || kind === 'round-trip') && source.format !== mapping.from)
          throw new Error('Import matching source data first.')
        const result = await submit(
          {
            ...job,
            action: kind === 'round-trip' ? 'report' : kind,
            mode: kind === 'round-trip' ? kind : mode,
            safe,
          },
          kind === 'portable' || (kind === 'report' && test) ? undefined : source.text,
        )
        download(
          base +
            (kind === 'convert'
              ? '.' + mapping.to
              : kind === 'portable'
                ? '-converter.zip'
                : '.' + (kind === 'round-trip' ? kind : mode) + '.report.json'),
          result.blob!,
        )
      }
    } catch (e) {
      notify(message(e))
    } finally {
      exportState(false)
    }
  }
  const valid = report ? report.rows - (view?.invalid ?? 0) : 0
  const test = mode === 'stress' || mode === 'replay'
  const changes = view?.changes ?? 0
  // Stress and replay results describe synthetic records. Inspect the actual
  // file before offering a download from either tab.
  const [preflight, setPreflight] = useState<View>()
  const [reviewError, setReviewError] = useState('')
  useEffect(() => {
    setPreflight(undefined)
    setReviewError('')
    if (!test || modal !== 'review') return
    let live = true
    submit({ ...job, action: 'round-trip' }, source.text)
      .then((r) => {
        if (live) setPreflight(r.view)
      })
      .catch((e) => {
        if (live) setReviewError(message(e))
      })
    return () => {
      live = false
    }
  }, [test, modal, source, mapping, strict])
  const review = test ? preflight : view
  const prefixes = safe ? (review?.prefixes ?? 0) : 0
  const numberWarning = !test && view?.numberWarning
  function advise(): Advice | undefined {
    const rows = (n: number) => count(n) + (n === 1 ? ' row' : ' rows')
    if (!test && !loaded)
      return {
        mood: 'sleepy',
        text:
          'Attach a ' +
          mapping.from.toUpperCase() +
          ' file and I’ll check this mapping. Stress Test works without one.',
        action: ['Choose source', () => startImport()],
      }
    if (error) return { mood: 'worried', text: 'I could not run this check. The reason is shown below.' }
    if (!report) return
    if (mode === 'stress') {
      const broken = report.cases.filter((c) => !c.passed).length
      return report.passed
        ? {
            mood: 'happy',
            text: 'This mapping handled all ' + report.cases.length + ' odd cases I tried.',
          }
        : {
            mood: 'worried',
            text:
              broken +
              (broken === 1 ? ' odd case breaks' : ' odd cases break') +
              ' this mapping. Could your data contain ' +
              (broken === 1 ? 'it' : 'them') +
              '? Change the field type, or save a regression test to fix later.',
          }
    }
    if (mode === 'replay')
      return report.passed
        ? { mood: 'happy', text: 'Fixed! This regression case passes with the current mapping.' }
        : { mood: 'worried', text: 'This case still fails. Try another field type, then replay it.' }
    if (mode === 'round-trip' && view && view.counts.failed)
      return {
        mood: 'worried',
        text: view.unconverted
          ? count(view.unconverted) +
            (view.unconverted === 1 ? ' value' : ' values') +
            ' can’t be converted yet. Fix the field type or the source value.'
          : count(view.counts.failed) +
            (view.counts.failed === 1 ? ' value fails' : ' values fail') +
            ' the round trip. Open the list to see why.',
        action: [
          'Show failed values',
          () => {
            open('failed')
            results.current?.scrollIntoView({ block: 'start' })
          },
        ],
      }
    if (!report.passed)
      return {
        mood: 'worried',
        text: view?.scaleFailures
          ? rows(view.scaleFailures) +
            ' with decimal scale errors. Check the values and both field types.'
          : rows(view?.invalid ?? 0) +
            ' can’t be converted yet. Fix the field type or the source value.',
        action: [
          'Show problem rows',
          () => {
            open('failed')
            results.current?.scrollIntoView({ block: 'start' })
          },
        ],
      }
    if (changes)
      return {
        mood: 'worried',
        text:
          'Every row converts, but ' +
          count(changes) +
          (changes === 1 ? ' value comes' : ' values come') +
          ' back different' +
          where(view!.fields) +
          '.',
        action: [
          mode === 'round-trip' ? 'Show differences' : 'Compare values',
          () => {
            if (mode === 'round-trip') open('changed')
            else switchTab('round-trip')
            results.current?.scrollIntoView({ block: 'start' })
          },
        ],
      }
    if (numberWarning)
      return {
        mood: 'worried',
        text: 'The parsed values match, but some numbers changed format on import. Check the example below.',
      }
    if (omitted.length)
      return {
        mood: 'idle',
        text: 'Every mapped value survives the trip. Check the fields left out below before you export.',
      }
    return {
      mood: 'happy',
      text: rows(report.rows) + ' made it there and back with nothing lost. Ready to export!',
    }
  }
  const From = mapping.from === 'csv' ? FileSpreadsheet : Braces,
    To = mapping.to === 'csv' ? FileSpreadsheet : Braces
  return (
    <>
      <header>
        <div className="shell bar">
          <div className="brand">
            <img width="33" height="33" src={logo} alt="" />
            Migrate
          </div>
          <nav aria-label="Main">
            <button
              className={home ? 'current' : ''}
              onClick={() => {
                if (!home) {
                  if (dirty) setModal('leave')
                  else homeScreen()
                }
                window.scrollTo(0, 0)
              }}
            >
              <LayoutDashboard />
              Workspace
            </button>
            {!home && (
              <button
                className="current"
                onClick={() => results.current?.scrollIntoView({ block: 'nearest' })}
              >
                <FolderClosed />
                Migration
              </button>
            )}
            <button onClick={() => setModal('cases')}>
              <FileCheck2 />
              Regressions{cases.length > 0 && <span className="count">{cases.length}</span>}
            </button>
          </nav>
          <div className="right tools">
            <span className="local" title="Data stays in this browser">
              <ShieldCheck />
              Local only
            </span>
            <SoundButton />
            <button
              className="guide headerHelp"
              aria-keyshortcuts="?"
              title="How to use Migrate (?)"
              onClick={() => showHelp('start')}
            >
              <CircleHelp />
              Help
            </button>
          </div>
        </div>
      </header>
      <main className="shell">
        {home ? (
          <Start
            importFile={startImport}
            open={openProject}
            help={(topic = 'start') => showHelp(topic)}
          />
        ) : (
          <>
            <div className="bar intro">
              <div>
                {editing ? (
                  <input
                    className="rename"
                    aria-label="Migration name"
                    autoFocus
                    defaultValue={title}
                    onBlur={(e) => {
                      if (e.target.value.trim() && e.target.value.trim() !== title) {
                        mark(true)
                        setTitle(e.target.value.trim())
                      }
                      edit(false)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                      if (e.key === 'Escape') edit(false)
                    }}
                  />
                ) : (
                  <h1>
                    {title}
                    <button className="icon" aria-label="Rename migration" onClick={() => edit(true)}>
                      <Pencil />
                    </button>
                  </h1>
                )}
                <div className="metadata">
                  <span>
                    <From className={mapping.from} />
                    {source.name || mapping.from.toUpperCase() + ' source needed'}
                  </span>
                  <ArrowRight />
                  <span>
                    <To className={mapping.to} />
                    {mapping.to.toUpperCase()}
                  </span>
                  <i />
                  <span>
                    {mapping.fields.length} {mapping.fields.length === 1 ? 'field' : 'fields'}
                    {!test && report && (
                      <>
                        <em /> {count(report.rows)} {report.rows === 1 ? 'row' : 'rows'}
                      </>
                    )}
                    {dirty && (
                      <>
                        <em /> <b className="unsaved">Unsaved</b>
                      </>
                    )}
                  </span>
                </div>
              </div>
              <div className="tools">
                {history.length > 0 && (
                  <button
                    className="icon"
                    title="Undo mapping change"
                    aria-label="Undo mapping change"
                    onClick={() => {
                      setReport(undefined)
                      setMapping(history[0])
                      undoStack(history.slice(1))
                      mark(true)
                    }}
                  >
                    <Undo2 />
                  </button>
                )}
                <button className="secondary" onClick={() => startImport()}>
                  <Upload />
                  Import
                </button>
                <button className="secondary" onClick={() => setModal('save')}>
                  <Save />
                  Save project
                </button>
                <div ref={dropdown} className="anchor">
                  <button
                    className="primary"
                    disabled={exporting}
                    aria-expanded={menu}
                    onClick={() => setMenu(!menu)}
                  >
                    <Download />
                    Export
                    <ChevronDown />
                  </button>
                  {menu && (
                    <div className="menu">
                      <button
                        disabled={
                          !loaded ||
                          !report ||
                          (mode === 'check' && !report.passed) ||
                          (!test && !!view?.scaleFailures)
                        }
                        onClick={() => {
                          setMenu(false)
                          if (
                            test ||
                            !report!.passed ||
                            changes ||
                            numberWarning ||
                            omitted.length ||
                            prefixes ||
                            (mapping.to === 'csv' && !safe)
                          )
                            setModal('review')
                          else void output('convert')
                        }}
                      >
                        <Download />
                        Converted {mapping.to.toUpperCase()}
                      </button>
                      {mapping.to === 'csv' && (
                        <label title="Prefix formula-like cells with an apostrophe">
                          <input
                            type="checkbox"
                            checked={safe}
                            disabled={strict}
                            onChange={(e) => setSafe(e.target.checked)}
                          />
                          Spreadsheet-safe CSV
                        </label>
                      )}
                      <button onClick={() => output('mapping')}>
                        <FileJson />
                        Mapping
                      </button>
                      <button disabled={!loaded} onClick={() => output('round-trip')}>
                        <ArrowLeftRight />
                        Round Trip report
                      </button>
                      {test && (
                        <button onClick={() => output('report')}>
                          <FlaskConical />
                          Current report
                        </button>
                      )}
                      <button onClick={() => output('portable')}>
                        <FileCode2 />
                        TypeScript converter
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <Guide advice={advise()} format={mapping.from} checked={checked}>
              {receipt && !test && (
                <RepairTools
                  key={receipt.after.name}
                  receipt={receipt}
                  download={download}
                  toggle={() => {
                    const file = receipt.undone ? receipt.after : receipt.before
                    setSource({ ...file, columns: source.columns })
                    recordRepair({ ...receipt, undone: !receipt.undone })
                    setReport(undefined)
                    mark(true)
                  }}
                />
              )}
            </Guide>
            {numberWarning && (
              <div className="warning" role="status">
                <strong>Number formatting</strong> · {numberWarning} Use Inspect &amp; repair source and
                set the affected fields to Text in both directions to keep the original format.
              </div>
            )}
            {loaded && !test && (
              <div className="repairOpen">
                <button
                  className="helpLink"
                  onClick={() => startImport({ ...source, delimiter: mapping.delimiter })}
                >
                  <WandSparkles /> Inspect &amp; repair source
                </button>
              </div>
            )}
            {omitted.length > 0 && (
              <div className="warning" role="status">
                Excluded from export · {omitted.join(', ')}
              </div>
            )}
            <MappingTable
              key={source.name + identity.id}
              mapping={mapping}
              columns={source.columns}
              update={update}
            />
            <label className="strict">
              <input
                type="checkbox"
                checked={strict}
                onChange={(e) => {
                  setReport(undefined)
                  setStrict(e.target.checked)
                  setSafe(true)
                  mark(true)
                }}
              />
              <b>Strict mode</b>
              <span>
                Block data export if a field is excluded or a value cannot be restored exactly.
              </span>
            </label>
            <section ref={results} className="results" aria-label="Migration results">
              <div className="bar resultHead">
                <div className="tabs">
                  {tabs.map(([value, label, Icon]) => (
                    <button key={value} aria-pressed={mode === value} onClick={() => switchTab(value)}>
                      <Icon />
                      {label}
                    </button>
                  ))}
                  {active && (
                    <button aria-pressed={mode === 'replay'} onClick={() => switchTab('replay')}>
                      <Play />
                      Replay
                    </button>
                  )}
                </div>
                <div className="tools" aria-live="polite">
                  {report && (
                    <Status
                      valid={report.passed}
                      changed={
                        !!numberWarning ||
                        (!test && mode !== 'check' && !!view && view.preserved < view.cellCount)
                      }
                      label={
                        test
                          ? report.passed
                            ? 'Passed'
                            : 'Failed'
                          : mode === 'check'
                            ? count(valid) + ' of ' + count(report.rows) + ' rows valid'
                            : count(view?.preserved ?? 0) +
                              ' of ' +
                              count(view?.cellCount ?? 0) +
                              (numberWarning ? ' preserved after parsing' : ' preserved')
                      }
                    />
                  )}
                  {!test && <ViewToggle code={code} set={setCode} />}
                </div>
              </div>
              {!test && !loaded ? (
                <p className="strip">Waiting for source data</p>
              ) : error ? (
                <p role="alert" className="error">
                  {error}{' '}
                  <button className="helpLink" onClick={() => showHelp('fix')}>
                    Troubleshoot
                  </button>
                </p>
              ) : !report ? (
                <p className="strip" role="status">
                  Running checks…
                </p>
              ) : test ? (
                <Tests
                  report={report}
                  mapping={mapping}
                  save={(r) => {
                    confirm(r)
                    setModal('confirm')
                  }}
                  rerun={(s) => {
                    mark(true)
                    setSeed(s)
                    refresh(tick + 1)
                  }}
                />
              ) : (
                view && (
                  <DataView
                    key={mode + opened}
                    report={report}
                    mapping={mapping}
                    code={code}
                    view={view}
                    navigate={navigate}
                    inspect={inspectField}
                    protect={protect}
                  />
                )
              )}
            </section>
          </>
        )}
        <footer className="bar">
          <span>
            {offline ? <CloudOff /> : <LockKeyhole />}
            {offline ? 'Available offline' : 'Processed locally'}
          </span>
          <button className="maker" onClick={() => setModal('about')}>
            {developedBy}
          </button>
        </footer>
      </main>
      {modal === 'import' && (
        <Importer
          close={close}
          current={mapping}
          initial={initialInput}
          dirty={dirty}
          hasData={loaded}
          help={(topic) => showHelp(topic)}
          imported={(result, file, keep, repaired) => {
            const newData = !!result.columns
            const doc = result.mapping ?? result.repro!.mapping
            if (home || (newData && !keep)) {
              resetSession()
              setTitle(
                (
                  (repaired?.before.name ?? file.name).replace(/(\.(mapping|repro))?\.[^.]+$/i, '') ||
                  'New'
                ).replace(/^./, (c) => c.toUpperCase()) + ' migration',
              )
            }
            if (result.repro) {
              if (home) setCases([result.repro])
              else remember(result.repro)
              if (home) {
                setMapping(doc)
                activate(result.repro)
                switchTab('replay')
                close()
              } else replay(result.repro, true)
              return
            }
            if (newData) {
              setSource({ ...file, columns: result.columns! })
              recordRepair(repaired)
            } else if (doc.from !== source.format) {
              setSource(defaults)
              recordRepair(undefined)
            }
            const next = keep ? { ...mapping, delimiter: file.delimiter } : doc
            if (home || (newData && !keep)) setMapping(next)
            else update(next)
            if (repaired) mark(true)
            activate(undefined)
            switchTab('check')
            close()
          }}
        />
      )}
      {modal === 'about' && (
        <Modal title="About Migrate" close={close} variant="about">
          <div className="portrait">
            <Migo mood="cheer" />
          </div>
          <p className="by">
            <b>{credit.author}</b>
            Creator and developer of {credit.project} and {credit.mascot}
          </p>
          <p>
            Copyright © {credit.year} {credit.author}. Open source under the {credit.license} License.
            Every copy or modified version must keep this copyright notice.
          </p>
          <div className="actions">
            <button className="primary" onClick={close}>
              Done
            </button>
          </div>
        </Modal>
      )}
      {modal === 'save' && (
        <SaveDialog
          project={{
            ...identity,
            title,
            saved: 0,
            mapping,
            cases,
            seed,
            strict,
            source:
              loaded && !receipt?.undone
                ? {
                    name: source.name,
                    text: source.text,
                    format: source.format,
                    delimiter: mapping.delimiter,
                  }
                : undefined,
          }}
          close={close}
          saved={(p) => {
            if (leaveAfterSave) {
              homeScreen()
              notify('Project saved in this browser.')
              return
            }
            identify({ id: p.id, revision: p.revision })
            setTitle(p.title)
            mark(false)
            close()
            notify('Project saved in this browser.')
          }}
        />
      )}
      {modal === 'leave' && (
        <Modal title="Unsaved changes" close={close}>
          <p>Save this project before returning to the workspace?</p>
          <div className="actions">
            <button onClick={homeScreen}>Discard changes</button>
            <button
              className="primary"
              onClick={() => {
                leave(true)
                setModal('save')
              }}
            >
              Save project
            </button>
          </div>
        </Modal>
      )}
      {modal === 'review' && (
        <Modal title="Review converted data" close={close}>
          <p>
            Export {source.name} as {mapping.to.toUpperCase()} using {mapping.fields.length} mapped
            fields.
          </p>
          {omitted.length > 0 && <p className="warning">Excluded fields · {omitted.join(', ')}</p>}
          {review?.numberWarning && (
            <p className="warning">
              <strong>Number formatting</strong> · {review.numberWarning} This download uses the parsed
              values. To keep the original format, go back and repair the source first.
            </p>
          )}
          {reviewError ? (
            <p className="error" role="alert">
              {reviewError}
            </p>
          ) : (
            !review && <p role="status">Checking the source file…</p>
          )}
          {!!review?.counts.failed && (
            <p className="warning">
              {review.unconverted || review.scaleFailures || strict
                ? 'Resolve failed values before downloading.'
                : count(review.counts.failed) +
                  ' values fail on the return path. Export only checks the way out.'}
            </p>
          )}
          {review && review.changes > 0 && (
            <p className="warning">
              {count(review.changes)} {review.changes === 1 ? 'value' : 'values'} changed or went missing
              on the return path{where(review.fields)}. Select a field below to review its values.
            </p>
          )}
          {review && review.fields.length > 0 && (
            <ByField view={review} mapping={mapping} choose={inspectField} review />
          )}
          {!!prefixes && (
            <p className="warning">
              Spreadsheet protection will modify {count(prefixes)} cells or headers.
            </p>
          )}
          {mapping.to === 'csv' && (
            <p>
              CSV stores null and missing values as empty text.{' '}
              {safe
                ? 'Spreadsheet protection will prefix formula-like values, including negative numbers, with an apostrophe.'
                : 'Spreadsheet protection is off.'}
            </p>
          )}
          <div className="actions">
            <button
              onClick={() => {
                close()
                switchTab('round-trip')
              }}
            >
              Review Round Trip
            </button>
            <button
              className="primary"
              disabled={
                !review ||
                !!review.unconverted ||
                !!review.scaleFailures ||
                (strict && !!review.counts.failed)
              }
              onClick={() => {
                close()
                void output('convert')
              }}
            >
              Download {mapping.to.toUpperCase()}
            </button>
          </div>
        </Modal>
      )}
      {modal === 'confirm' && candidate && (
        <Modal close={close} title="Save as Regression Test">
          <p>This file includes synthetic values, the current mapping, and the assertion below.</p>
          <pre>
            {candidate.assertion.source} · {candidate.fixture.map(display).join(' and ')}
          </pre>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              remember(candidate)
              activate(candidate)
              download(base + '.repro.json', candidate)
              close()
              notify('Regression saved. Open Regressions to replay it.')
            }}
          >
            <label className="choice">
              <input type="checkbox" required />
              <span>
                I confirm this assertion<small>{assertionLabel(candidate)}</small>
              </span>
            </label>
            <div className="actions">
              <button className="primary">
                <Download />
                Save and download
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal === 'cases' && (
        <Modal close={close} title="Regressions">
          <p>
            Replay a synthetic case against the current mapping or the version saved in the file.
            Downloaded files stay available after you close this tab.
          </p>
          {!cases.length && (
            <p className="strip">Save a failed Stress Test or import a .repro.json file to start.</p>
          )}
          {cases.map((r, i) => (
            <div key={i} className="saved">
              <b>
                {r.assertion.source} · {r.scenario}
              </b>
              <small>{assertionLabel(r)}</small>
              <div className="tools">
                <button className="secondary compact" onClick={() => replay(r, true)}>
                  Restore original
                </button>
                <button className="primary compact" onClick={() => replay(r, false)}>
                  <Play />
                  Replay current
                </button>
              </div>
            </div>
          ))}
          <div className="actions">
            <button className="secondary" onClick={() => startImport()}>
              <FolderOpen />
              Import case
            </button>
          </div>
        </Modal>
      )}
      {help && (
        <Help
          initial={help}
          close={closeHelp}
          saveGuide={(s) =>
            download('Migrate-Help.md', new Blob([s], { type: 'text/markdown;charset=utf-8' }))
          }
          actions={
            modal
              ? {}
              : {
                  start: home
                    ? [
                        'Start import',
                        () => {
                          closeHelp()
                          document.getElementById('beginImport')?.click()
                        },
                      ]
                    : loaded
                      ? [
                          'Show preview',
                          () => {
                            closeHelp()
                            switchTab('check')
                            results.current?.scrollIntoView({ block: 'start' })
                          },
                        ]
                      : [
                          'Choose source',
                          () => {
                            closeHelp()
                            startImport()
                          },
                        ],
                  import: [
                    'Open import',
                    () => {
                      closeHelp()
                      if (home) document.getElementById('beginImport')?.click()
                      else startImport()
                    },
                  ],
                  fields: home
                    ? undefined
                    : [
                        'Show mapping',
                        () => {
                          closeHelp()
                          document
                            .querySelector('section[aria-label="Field mapping"]')
                            ?.scrollIntoView({ block: 'start' })
                        },
                      ],
                  'round-trip': loaded
                    ? [
                        'Run Round Trip',
                        () => {
                          closeHelp()
                          switchTab('round-trip')
                          results.current?.scrollIntoView({ block: 'start' })
                        },
                      ]
                    : undefined,
                  stress: home
                    ? undefined
                    : [
                        'Run Stress Test',
                        () => {
                          closeHelp()
                          switchTab('stress')
                          results.current?.scrollIntoView({ block: 'start' })
                        },
                      ],
                  projects: home
                    ? undefined
                    : [
                        'Save project',
                        () => {
                          closeHelp()
                          setModal('save')
                        },
                      ],
                  export: home
                    ? undefined
                    : [
                        'Show exports',
                        () => {
                          closeHelp()
                          requestAnimationFrame(() => {
                            setMenu(true)
                            dropdown.current?.scrollIntoView({ block: 'center' })
                          })
                        },
                      ],
                }
          }
        />
      )}
      {notice && (
        <button className="toast" role="status" onClick={() => notify('')}>
          {notice}
          <X />
        </button>
      )}
    </>
  )
}

function Importer({
  close,
  imported,
  initial,
  dirty,
  hasData,
  help,
  current,
}: {
  close: () => void
  imported: (r: Result, file: Source, keep: boolean, repaired?: Receipt) => void
  initial?: File | string | Source
  dirty: boolean
  hasData: boolean
  help: (topic: Topic) => void
  current: Mapping
}) {
  const [file, setFile] = useState<Source>({
    name: 'data.csv',
    format: current.from,
    delimiter: current.delimiter,
    text: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fromWorkspace = !!initial && typeof initial !== 'string' && !(initial instanceof File)
  const [keep, setKeep] = useState(current.fields.length > 0 && (!hasData || fromWorkspace))
  const [review, inspect] = useState(fromWorkspace)
  const [manual, restore] = useState<Receipt>()
  const [automatic, auto] = useState(true)
  const [typing, editingSource] = useState(false)
  const [checked, finish] = useState<{ file: Source; result?: Result }>()
  const scan = useRef<{ file: Source; job: Promise<Result> } | undefined>(undefined)
  const eligible = !!file.text && !manual && !/\.(mapping|repro|report)\.json$/i.test(file.name)
  const useMigo = eligible && automatic
  // Start on selection or after a pause in typing. Import shares the pending job
  // so pressing the button immediately never processes the same source twice.
  function prepareInput() {
    if (useMigo && scan.current?.file === file) return scan.current.job
    const job = submit(
      { action: 'import', format: file.format, delimiter: file.delimiter, auto: useMigo },
      file.text,
    )
    if (useMigo) scan.current = { file, job }
    return job
  }
  useEffect(() => {
    if (scan.current?.file !== file || !useMigo) scan.current = undefined
    finish(undefined)
    if (!useMigo || review) return
    let live = true
    const timer = setTimeout(
      () => {
        void prepareInput().then(
          (result) => {
            if (live) finish({ file, result })
          },
          () => {
            if (live) finish({ file })
          },
        )
      },
      typing ? 320 : 60,
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [file, useMigo, review])
  const prepared = useMigo && checked?.file === file ? checked : undefined
  const plan = prepared?.result?.repair
  const preview = (!typing && plan?.text) || file.text
  const [overwrite, accept] = useState(false)
  const mounted = useRef(true)
  const request = useRef(0)
  useEffect(() => {
    mounted.current = true
    if (typeof initial === 'string') paste(initial)
    else if (initial instanceof File) void load(initial)
    else if (initial) setFile(initial)
    return () => {
      mounted.current = false
    }
  }, [])
  function paste(text: string) {
    restore(undefined)
    request.current++
    setBusy(false)
    setError('')
    accept(false)
    const format = /^\s*[[{]/.test(text) ? 'json' : 'csv'
    setFile({
      ...file,
      text,
      format,
      name: 'pasted.' + format,
      delimiter: chooseDelimiter(text, format),
    })
  }
  function chooseDelimiter(text: string, format: Format) {
    if (format === 'json' || (keep && current.from === format)) return current.delimiter
    const first = text.split(/[\r\n]/, 1)[0].replace(/"(?:[^"]|"")*"/g, '')
    return [',', ';', '\t', '|']
      .map((d) => ({ d, count: first.split(d).length }))
      .sort((a, b) => b.count - a.count)[0].d
  }
  async function load(f?: File) {
    if (!f) return
    restore(undefined)
    const id = ++request.current
    accept(false)
    setFile({ ...file, text: '', name: f.name })
    setBusy(true)
    setError('')
    try {
      if (f.size > limits.bytes) throw new Error('File exceeds ' + maxSize)
      const format = sourceFormat(f.name)
      const text = decode(new Uint8Array(await f.arrayBuffer()))
      if (id === request.current)
        setFile({
          format,
          name: f.name,
          text,
          delimiter: f.name.toLowerCase().endsWith('.tsv') ? '\t' : chooseDelimiter(text, format),
        })
    } catch (e) {
      if (id === request.current) setError(message(e))
    } finally {
      if (id === request.current) setBusy(false)
    }
  }
  const data = file.format === 'csv' || !file.text.trimStart().startsWith('{')
  // Browsers slow down when a text box holds megabytes.
  const large = file.text.length > 200_000 || preview.length > 200_000
  const replacing = dirty && data && (!keep || current.from !== file.format)
  return (
    <>
      <Modal close={close} title="Import into workspace">
        <p>
          Choose CSV, TSV, JSON, JSON Lines, a mapping or a regression file. You can also paste data
          below.{' '}
          <button className="helpLink" onClick={() => help('import')}>
            Import help
          </button>
        </p>
        <label
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            load(e.dataTransfer.files[0])
          }}
        >
          <Import />
          {file.text ? file.name : 'Choose file or drop it here'}
          <input
            type="file"
            accept=".csv,.tsv,.txt,.json,.jsonl,.ndjson,text/csv,text/plain,text/tab-separated-values,application/json"
            onChange={(e) => {
              void load(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        <textarea
          aria-label="Paste data"
          placeholder="Paste CSV or JSON…"
          value={large ? preview.slice(0, 2000) + '…' : preview}
          onFocus={() => editingSource(true)}
          onBlur={() => editingSource(false)}
          readOnly={large}
          spellCheck={false}
          onChange={(e) => paste(e.target.value)}
        />
        {large && (
          <small className="large">
            Large file. Only the start is shown here, but all of it will be imported.{' '}
            <button className="helpLink" onClick={() => paste('')}>
              Clear
            </button>
          </small>
        )}
        <div className="tools importSettings">
          <label>
            Format{' '}
            <select
              value={file.format}
              onChange={(e) => setFile({ ...file, format: e.target.value as Format })}
            >
              <option value="csv">CSV</option>
              <option value="json">JSON</option>
            </select>
          </label>
          {data && (
            <label>
              CSV delimiter{' '}
              <input
                aria-label="CSV delimiter"
                placeholder=","
                maxLength={2}
                value={file.delimiter === '\t' ? '\\t' : file.delimiter}
                onChange={(e) =>
                  setFile({ ...file, delimiter: e.target.value === '\\t' ? '\t' : e.target.value })
                }
              />
            </label>
          )}
        </div>
        {eligible && (
          <MigoFix
            file={file}
            enabled={automatic}
            toggle={(value) => {
              auto(value)
              setError('')
            }}
            working={useMigo && !prepared}
            plan={plan}
            failed={!!prepared && !prepared.result}
          />
        )}
        {file.text && (
          <div className="repairOpen">
            <button className="secondary" disabled={busy} onClick={() => inspect(true)}>
              <WandSparkles /> Inspect &amp; repair
            </button>
            {manual && (
              <button
                className="helpLink"
                onClick={() => {
                  setFile(manual.before)
                  restore(undefined)
                  auto(false)
                  setError('')
                  accept(false)
                }}
              >
                <Undo2 /> Restore original
              </button>
            )}
          </div>
        )}
        {replacing && (
          <label className="choice">
            <input type="checkbox" checked={overwrite} onChange={(e) => accept(e.target.checked)} />
            Discard unsaved work and start a new migration
          </label>
        )}
        {data && current.fields.length > 0 && current.from === file.format && (
          <label className="choice">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            Keep current field mapping
          </label>
        )}
        <small>
          UTF-8 · {maxSize} · {count(limits.rows)} rows · {limits.fields} fields · {count(limits.cells)}{' '}
          cells
        </small>
        {error && (
          <p role="alert" className="error">
            {error}{' '}
            <button className="helpLink" onClick={() => help('fix')}>
              Troubleshoot
            </button>
          </p>
        )}
        <div className="actions">
          <button onClick={close}>Cancel</button>
          <button
            className="primary"
            disabled={busy || !file.text || (replacing && !overwrite)}
            onClick={async () => {
              setBusy(true)
              const id = ++request.current
              try {
                const result = await prepareInput()
                if (!mounted.current || id !== request.current) return
                const next = result.repair ? repairedFile(file, result.repair) : file
                const receipt = result.repair
                  ? { before: file, after: next, plan: result.repair, undone: false }
                  : manual
                const retain = !!result.columns && keep && current.from === file.format
                if (result.columns && dirty && !retain && !overwrite) {
                  setBusy(false)
                  setFile(next)
                  restore(receipt)
                  setError('Confirm before replacing unsaved work.')
                  return
                }
                imported(result, next, retain, receipt)
              } catch (e) {
                if (!mounted.current || id !== request.current) return
                setError(message(e))
                setBusy(false)
              }
            }}
          >
            <Check />
            {busy ? 'Reading file…' : 'Import file'}
          </button>
        </div>
      </Modal>
      {review && file.text && (
        <RepairDialog
          file={file}
          close={() => inspect(false)}
          keepOriginal={() => {
            auto(false)
            inspect(false)
          }}
          help={() => help('repair')}
          download={download}
          inspect={async (repairs) =>
            (
              await submit(
                { action: 'repair', format: file.format, delimiter: file.delimiter, repairs },
                file.text,
              )
            ).repair!
          }
          apply={(copy, plan) => {
            restore({ before: file, after: copy, plan, undone: false })
            setFile(copy)
            setError('')
            accept(false)
            inspect(false)
          }}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
