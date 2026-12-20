import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Braces,
  ClipboardPaste,
  FileSpreadsheet,
  FolderClosed,
  Upload,
  Trash2,
  HardDrive,
  ChevronRight,
  Save,
} from 'lucide-react'
import { Modal } from './ui.tsx'
import { commit, createId, listProjects, readProject } from './projects.ts'
import type { Entry, Project } from './projects.ts'
import { maxSize, validateMapping } from '@migrate/core'
import { Greeting, Landscape, Migo, PixelIcon } from './migo.tsx'
import type { Topic } from './help.tsx'
import { note, play } from './sound.ts'

const abilities = [
  ['import', 'cell', 'Import a file', 'CSV, TSV or JSON'],
  ['fields', 'map', 'Map fields', 'Names, types and rules'],
  ['round-trip', 'loop', 'Round Trip', 'Spot every changed value'],
  ['stress', 'flask', 'Stress Test', 'Try the odd cases'],
  ['projects', 'disk', 'Save your work', 'Kept in this browser'],
  ['export', 'box', 'Export', 'Data, mapping or code'],
] as const

export function Start({
  importFile,
  open,
  help,
}: {
  help: (topic?: Topic) => void
  importFile: (input?: File | string) => void
  open: (p: Project) => Promise<void>
}) {
  const [drag, setDrag] = useState(false)
  const [text, setText] = useState('')
  const [projects, list] = useState<Entry[]>([])
  const [error, warn] = useState('')
  const [deleting, remove] = useState<Entry>()
  const [busy, wait] = useState(false)
  const reload = () =>
    listProjects()
      .then(list)
      .catch(() => warn('Local project storage is unavailable. You can still import and export files.'))
  useEffect(() => {
    void reload()
    window.addEventListener('focus', reload)
    return () => window.removeEventListener('focus', reload)
  }, [])
  async function action(entry: Entry, deleting = false) {
    wait(true)
    warn('')
    try {
      if (deleting) {
        await commit(entry.id, entry.revision)
        await reload()
      } else await open(await readProject(entry.id))
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
      remove(undefined)
    }
  }
  function receive(files: FileList | null) {
    setDrag(false)
    if (!files?.length) return
    if (files.length !== 1) {
      warn('Choose one file at a time.')
      return
    }
    warn('')
    importFile(files[0])
  }
  return (
    <div className="start">
      <div className="hero">
        <Landscape />
        <h1>
          Move your data. <br />
          Keep every digit.
        </h1>
        <p>Inspect and repair data, convert CSV and JSON, and test for data loss.</p>
        <Greeting dragging={drag} />
      </div>
      <div className="bar startHead">
        <h2>New migration</h2>
        <button className="helpLink" onClick={() => help()}>
          How to use Migrate
        </button>
      </div>
      <div className="startGrid">
        <section className="uploadCard">
          <div
            className={'landingDrop ' + (drag ? 'dragging' : '')}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              receive(e.dataTransfer.files)
            }}
          >
            <div className="formatArt" aria-hidden>
              <PixelIcon name="cell" />
              <ArrowRight />
              <PixelIcon name="brace" />
            </div>
            <h2>
              <span className="mouse">Drop a file here</span>
              <span className="touch">Pick a file</span>
            </h2>
            <p>CSV, TSV, JSON, JSONL, mapping or regression file</p>
            <label className="primary browse">
              <Upload />
              Choose file
              <input
                type="file"
                aria-label="Choose file"
                accept=".csv,.tsv,.txt,.json,.jsonl,.ndjson,text/csv,text/plain,text/tab-separated-values,application/json"
                onChange={(e) => {
                  receive(e.target.files)
                  e.target.value = ''
                }}
              />
            </label>
            <small>UTF-8 · Up to {maxSize} per file</small>
          </div>
        </section>
        <section className="pastePanel">
          <h2>
            <ClipboardPaste /> Paste data
          </h2>
          <textarea
            spellCheck={false}
            aria-label="Paste CSV or JSON"
            placeholder="Paste column headers and rows, or a JSON array…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="bar">
            <small>
              {text ? new TextEncoder().encode(text).length.toLocaleString() + ' bytes' : 'CSV or JSON'}
            </small>
            <button id="beginImport" className="secondary" onClick={() => importFile(text || undefined)}>
              Import
              <ArrowRight />
            </button>
          </div>
        </section>
      </div>
      <section className="library">
        <div className="bar cardHead">
          <h2>
            <FolderClosed />
            Saved projects
          </h2>
          <small>
            <HardDrive />
            This browser
          </small>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {!projects.length && !error && (
          <div className="blankProjects">
            <Migo mood="sleepy" />
            <div>
              <b>No saved projects yet</b>
              <small>Save a mapping to reuse it with another file.</small>
            </div>
          </div>
        )}
        {projects.map((entry) => (
          <div className="entry" key={entry.id}>
            <button disabled={busy} onClick={() => action(entry)}>
              {entry.format === 'csv' ? (
                <FileSpreadsheet className="csv" />
              ) : (
                <Braces className="json" />
              )}
              <span>
                {entry.title}
                <small>
                  {entry.fields} fields · {entry.hasSource ? 'Includes source' : 'Mapping only'} ·{' '}
                  {new Date(entry.saved).toLocaleString()}
                </small>
              </span>
              <ChevronRight />
            </button>
            <button
              disabled={busy}
              className="icon remove"
              aria-label={'Delete ' + entry.title}
              onClick={() => remove(entry)}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </section>
      <section className="abilities" aria-label="What Migrate can do">
        {abilities.map(([topic, icon, title, detail], i) => (
          <button
            key={topic}
            aria-label={'Learn about ' + title}
            onPointerEnter={(e) => e.pointerType === 'mouse' && note(i)}
            onClick={() => {
              play(topic)
              help(topic)
            }}
          >
            <b>{title}</b>
            <small>{detail}</small>
            <PixelIcon name={icon} />
          </button>
        ))}
      </section>
      {deleting && (
        <Modal title="Delete project?" close={() => remove(undefined)}>
          <p>
            This removes {deleting.title}, its saved data and its tests from this browser. Your original
            files are unaffected.
          </p>
          <div className="actions">
            <button onClick={() => remove(undefined)}>Cancel</button>
            <button disabled={busy} className="primary" onClick={() => action(deleting, true)}>
              Delete project
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

export function SaveDialog({
  project,
  close,
  saved,
}: {
  project: Project
  close: () => void
  saved: (p: Project) => void
}) {
  const [title, name] = useState(project.title)
  const [include, select] = useState(false)
  const [copy, duplicate] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function save() {
    wait(true)
    try {
      validateMapping(project.mapping)
      const id = copy || !project.id ? createId() : project.id
      const revision = copy ? 0 : project.revision
      const next = {
        ...project,
        title: title.trim(),
        id,
        revision: revision + 1,
        saved: Date.now(),
        source: include ? project.source : undefined,
      }
      await commit(id, revision, next)
      saved(next)
    } catch (e) {
      warn((e as Error).message)
      wait(false)
    }
  }
  return (
    <Modal
      close={() => {
        if (!busy) close()
      }}
      title="Save project"
    >
      <p>
        Save the mapping, seed and {project.cases.length} regression tests in this browser. Anyone using
        this browser profile can access them.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="projectName">
          Project name
          <input
            data-focus
            maxLength={140}
            required
            value={title}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        {project.source && (
          <label className="choice">
            <input type="checkbox" checked={include} onChange={(e) => select(e.target.checked)} />
            <span>
              Include source data
              <small>
                {project.source.name} · Stored on this device until deleted or browser storage is
                cleared.
              </small>
            </span>
          </label>
        )}
        {project.id && (
          <label className="choice">
            <input type="checkbox" checked={copy} onChange={(e) => duplicate(e.target.checked)} />
            Save as a separate project
          </label>
        )}
        {project.id && !include && !copy && (
          <p>Saving without the source removes any previously saved source from this project.</p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button disabled={!title.trim() || busy} className="primary">
            <Save />
            Save locally
          </button>
        </div>
      </form>
    </Modal>
  )
}
