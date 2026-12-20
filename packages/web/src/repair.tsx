import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, Download, ShieldCheck, TriangleAlert } from 'lucide-react'
import { count, repairs } from '@migrate/core'
import type { Repair, RepairKind, RepairOptions } from '@migrate/core'
import type { Source } from './projects.ts'
import { Modal } from './ui.tsx'
import { Migo } from './migo.tsx'
import './repair.css'

// Numeric repairs already contain the original token and its quoted replacement.
const example = (kind: RepairKind, text: string) =>
  kind === 'digits' || kind === 'long' || kind === 'notation' ? text : JSON.stringify(text)

export interface Receipt {
  before: Source
  after: Source
  plan: Repair
  undone: boolean
}
export function repairedFile(file: Source, plan: Repair): Source {
  const ext = file.format === 'json' ? 'json' : file.delimiter === '\t' ? 'tsv' : 'csv'
  return {
    ...file,
    name: (file.name.replace(/\.[^.]*$/, '') || 'data') + '.repaired.' + ext,
    text: plan.text,
  }
}
// Import uses the worker's validated copy. The input stays available for editing.
export function MigoFix({
  file,
  enabled,
  toggle,
  working,
  plan,
  failed,
}: {
  file: Source
  enabled: boolean
  toggle: (value: boolean) => void
  working: boolean
  plan?: Repair
  failed: boolean
}) {
  const group = plan?.groups.find((g) => g.enabled)
  const sample = group?.examples[0]
  const mood = !enabled ? 'sleepy' : failed ? 'worried' : working ? 'working' : plan ? 'happy' : 'idle'
  return (
    <div className="migoFix" role="group" aria-label="Migo’s workbench" aria-busy={working}>
      <Migo format={file.format} mood={mood} tool={enabled} />
      <div>
        <label>
          <input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} />
          Let Migo fix my data
        </label>
        <div className="migoSample" aria-live="polite">
          {group && sample ? (
            <>
              <code>{example(group.kind, sample.before)}</code>
              <ArrowRight />
              <code>{example(group.kind, sample.after)}</code>
            </>
          ) : !enabled ? (
            'Check the original as written.'
          ) : working ? (
            'Checking your file…'
          ) : failed ? (
            'Open Inspect & repair to check the source.'
          ) : (
            'Your original file stays unchanged.'
          )}
        </div>
      </div>
    </div>
  )
}
export function RepairTools({
  receipt,
  toggle,
  download,
}: {
  receipt: Receipt
  toggle: () => void
  download: (name: string, blob: Blob) => void
}) {
  const { after, undone, plan } = receipt
  const [review, show] = useState(false)
  const [raw, allow] = useState(false)
  const enabled = plan.groups.filter((g) => g.enabled)
  const save = () =>
    download(
      after.name,
      new Blob([after.text], {
        type: after.format === 'json' ? 'application/json' : 'text/plain;charset=utf-8',
      }),
    )
  const close = () => {
    show(false)
    allow(false)
  }
  return (
    <div className="migoTools" role="group" aria-label="Migo’s repair tools">
      {!undone && (
        <>
          <button onClick={() => show(true)}>Review changes</button>
          <button onClick={() => (plan.formula ? show(true) : save())}>
            <Download /> Download repaired copy
          </button>
        </>
      )}
      <button onClick={toggle}>{undone ? 'Redo repair' : 'Undo repair'}</button>
      {review &&
        createPortal(
          <Modal
            title="Migo’s changes"
            variant="repair"
            close={close}
            art={<Migo format={after.format} mood="happy" tool />}
          >
            <p>{receipt.before.name}</p>
            {enabled.some((g) => g.kind === 'width') && (
              <p className="warning">Check column alignment. A short row gets empty cells at the end.</p>
            )}
            {enabled.map((g) => (
              <div key={g.kind} className="repairGroup">
                <h3>
                  {repairs[g.kind]} · {count(g.count)}
                </h3>
                {g.examples.length < g.count && <p>Showing the first {g.examples.length} changes.</p>}
                {g.examples.map(({ line, field, before, after }, i) => (
                  <div className="repairDiff" key={i}>
                    <small>
                      Line {count(line)} · {field}
                    </small>
                    <code>{example(g.kind, before)}</code>
                    <ArrowRight />
                    <code>{example(g.kind, after)}</code>
                  </div>
                ))}
              </div>
            ))}
            {plan.formula && (
              <label className="choice">
                <input type="checkbox" checked={raw} onChange={(e) => allow(e.target.checked)} />
                Raw copy may contain formulas. I will open it as text.
              </label>
            )}
            <div className="actions">
              <button
                onClick={() => {
                  close()
                  toggle()
                }}
              >
                Undo repair
              </button>
              <button
                className="primary"
                disabled={plan.formula && !raw}
                onClick={() => {
                  save()
                  close()
                }}
              >
                <Download /> Download repaired copy
              </button>
            </div>
          </Modal>,
          document.body,
        )}
    </div>
  )
}
export function RepairDialog({
  file,
  inspect,
  apply,
  keepOriginal,
  close,
  download,
  help,
}: {
  file: Source
  inspect: (options: RepairOptions) => Promise<Repair>
  apply: (file: Source, plan: Repair) => void
  keepOriginal: () => void
  close: () => void
  download: (name: string, blob: Blob) => void
  help: () => void
}) {
  const [options, choose] = useState<RepairOptions>({})
  const [plan, set] = useState<Repair>()
  const [error, warn] = useState('')
  const [busy, wait] = useState(true)
  const [raw, allowRaw] = useState(false)
  useEffect(() => {
    let active = true
    wait(true)
    allowRaw(false)
    warn('')
    inspect(options)
      .then((next) => {
        if (active) set(next)
      })
      .catch((e: Error) => {
        if (active) warn(e.message)
      })
      .finally(() => {
        if (active) wait(false)
      })
    return () => {
      active = false
    }
  }, [options])
  const ext = file.format === 'json' ? 'json' : file.delimiter === '\t' ? 'tsv' : 'csv'
  const name = plan ? repairedFile(file, plan).name : ''
  const problem = error || plan?.error
  const ready = plan && !busy && !problem
  const changed = plan && plan.text !== file.text
  const n = plan?.groups.reduce((total, g) => total + (g.enabled ? g.count : 0), 0) ?? 0
  return (
    <Modal
      title="Inspect & repair"
      variant="repair"
      close={close}
      art={<Migo format={file.format} tool mood={problem ? 'worried' : busy ? 'working' : 'happy'} />}
    >
      <div className="repairMeta">
        <b>{file.name}</b>
        <button className="helpLink" onClick={help}>
          Repair help
        </button>
      </div>
      <div
        aria-live="polite"
        className={'repairStatus ' + (busy ? 'busy' : problem ? 'blocked' : 'valid')}
      >
        {busy ? (
          'Checking every record…'
        ) : problem ? (
          <>
            <TriangleAlert />
            <span>
              <strong>Needs your review</strong>
              {problem} Go back to edit the source or adjust the fixes below.
            </span>
          </>
        ) : (
          plan && (
            <>
              <ShieldCheck />
              <span>
                <strong>
                  {changed ? 'Repaired copy passed validation' : 'Source passed validation'}
                </strong>
                {count(plan.rows)} {plan.rows === 1 ? 'row' : 'rows'} · {count(plan.fields)}{' '}
                {plan.fields === 1 ? 'field' : 'fields'} · {count(n)} {n === 1 ? 'change' : 'changes'}{' '}
                selected
              </span>
            </>
          )
        )}
      </div>
      {plan?.groups.length ? (
        <p>Choose which fixes to apply. Your original file stays unchanged.</p>
      ) : ready ? (
        <p>No structural issues found. Check your field types and rules in Preview.</p>
      ) : null}
      {plan?.groups.map(({ kind, count: total, enabled, examples }) => (
        <section className="repairGroup" key={kind}>
          <label>
            <input
              aria-label={repairs[kind]}
              type="checkbox"
              checked={options[kind] ?? enabled}
              disabled={busy}
              onChange={(e) => choose({ ...options, [kind]: e.target.checked })}
            />
            <b>{repairs[kind]}</b>
            <span>{count(total)}</span>
          </label>
          <details open={total <= 3}>
            <summary>
              {total > examples.length ? 'First ' + examples.length + ' examples' : 'Before and after'}
            </summary>
            {examples.map(({ line, field, before, after }, i) => (
              <div className="repairDiff" key={i}>
                <small>
                  Line {count(line)} · {field}
                </small>
                <code>{example(kind, before)}</code>
                <ArrowRight />
                <code>{example(kind, after)}</code>
              </div>
            ))}
          </details>
        </section>
      ))}
      {ready && changed && (
        <details className="repairPreview">
          <summary>Preview repaired {ext.toUpperCase()}</summary>
          <pre>{plan.text.slice(0, 12000)}</pre>
          {plan.text.length > 12000 && (
            <small>First 12,000 characters shown. The full file passed validation.</small>
          )}
        </details>
      )}
      {ready && changed && plan.formula && (
        <label className="choice">
          <input type="checkbox" checked={raw} onChange={(e) => allowRaw(e.target.checked)} />I
          understand this raw copy contains possible formulas. Open it in a text editor. Use Export for
          spreadsheet protection.
        </label>
      )}
      <div className="actions">
        <button onClick={close}>Back</button>
        {ready &&
          !changed &&
          plan.groups.some((g) => !g.enabled && (g.kind === 'long' || g.kind === 'notation')) && (
            <button className="primary" onClick={keepOriginal}>
              Use original numbers
            </button>
          )}
        {changed && (
          <button
            className="secondary"
            disabled={!ready || (plan?.formula && !raw)}
            onClick={() =>
              download(
                name,
                new Blob([plan!.text], {
                  type: file.format === 'json' ? 'application/json' : 'text/plain;charset=utf-8',
                }),
              )
            }
          >
            <Download />
            Download copy
          </button>
        )}
        {changed && (
          <button
            className="primary"
            disabled={!ready}
            onClick={() => apply({ ...file, name, text: plan!.text }, plan!)}
          >
            <Check />
            Use repaired copy
          </button>
        )}
      </div>
    </Modal>
  )
}
