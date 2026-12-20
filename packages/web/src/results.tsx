import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CodeXml,
  FileCheck2,
  RotateCw,
  Table2,
  TriangleAlert,
  XCircle,
} from 'lucide-react'
import { count, display, get, valueOf, expectations } from '@migrate/core'
import type { Mapping, Report, Repro, Value } from '@migrate/core'
import type { View, Filter } from './worker.ts'
import { pageSize } from './pages.ts'
import { Pager, SearchBox, TypeIcon } from './ui.tsx'

// `changed` marks a run that broke no rule but still altered values.
export function Status({ valid, changed, label }: { valid: boolean; changed?: boolean; label: string }) {
  return (
    <span className={'status ' + (!valid ? 'bad' : changed ? 'changed' : 'ok')}>
      {!valid ? <XCircle /> : changed ? <TriangleAlert /> : <CheckCircle2 />}
      {label}
    </span>
  )
}
function ValueText({ v }: { v: Value }) {
  const s = display(v)
  return (
    <code className="value" title={s}>
      {s}
    </code>
  )
}
export function DataView({
  report: r,
  mapping: m,
  code,
  view,
  navigate,
}: {
  report: Report
  mapping: Mapping
  code: boolean
  view: View
  navigate: (page: number, filter: Filter, query: string) => void
}) {
  const round = r.mode === 'round-trip'
  const { page, total, counts } = view
  const failed = new Set(r.findings.map((x) => x.row))
  const rows = r.converted
  const [query, setQuery] = useState(view.query)
  // The search and filter asked for last. The view shows older ones until the answer arrives.
  const asked = useRef({ filter: view.filter, query: view.query })
  function show(page: number, filter = asked.current.filter) {
    const text = query.trim()
    asked.current = { filter, query: text }
    navigate(text === view.query && filter === view.filter ? page : 0, filter, text)
  }
  // Wait for a pause in typing, because a large file takes a moment to search.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.trim() !== asked.current.query) show(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [query])
  const choices: [Filter, string][] = [
    ['all', round ? 'All values' : 'All rows'],
    ['failed', 'Failed'],
    ['changed', round ? 'Changed' : 'Round-trip changes'],
  ]
  return (
    <>
      <div className="tools previewTools">
        {(counts.failed > 0 || counts.changed > 0) && (
          <div className="tools" role="group" aria-label="Filter results">
            {choices.map(
              ([value, label]) =>
                (value === 'all' || counts[value] > 0) && (
                  <button
                    key={value}
                    aria-pressed={view.filter === value}
                    onClick={() => show(0, value)}
                  >
                    {label} ({count(counts[value])})
                  </button>
                ),
            )}
          </div>
        )}
        <SearchBox
          label={round ? 'Search fields or values' : 'Search values'}
          value={query}
          change={setQuery}
        />
      </div>
      {r.findings.slice(0, 5).map((x, i) => (
        <div className="error" key={i}>
          <TriangleAlert />
          Row {count(x.row)} · Line {x.line} · {m.fields[x.field].source} · {x.message}
        </div>
      ))}
      {r.findings.length > 5 && (
        <p className="strip">
          Showing 5 of {r.findings.length} findings on this page. Export the report for all details.
        </p>
      )}
      {!total ? (
        <p className="strip">
          No {round ? 'field or value' : 'row'} matches “{view.query}”.
        </p>
      ) : code ? (
        <pre>{JSON.stringify(round ? r.cells : rows, null, 2)}</pre>
      ) : (
        <div className="scroll">
          <table className="preview">
            {round ? (
              <>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Status</th>
                    <th>Field</th>
                    <th>Original</th>
                    <th>Converted</th>
                    <th>Restored</th>
                    <th>Rule</th>
                  </tr>
                </thead>
                <tbody>
                  {r.cells.map((c, i) => {
                    const f = m.fields[c.field]
                    return (
                      <tr key={i}>
                        <td title={'Source line ' + c.line}>{count(c.row)}</td>
                        <td>
                          <span className={c.status}>{c.status}</span>
                        </td>
                        <td>
                          <span className="value">{f.source}</span>
                        </td>
                        <td>
                          <ValueText v={c.original} />
                        </td>
                        <td>
                          <ValueText v={c.converted} />
                        </td>
                        <td>
                          <ValueText v={c.restored} />
                        </td>
                        <td>
                          {f.type} → {f.reverse.type}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Status</th>
                    {m.fields.map((f, i) => (
                      <th key={i}>
                        <span className="fieldHead">
                          <TypeIcon type={f.type} />
                          {f.target}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const num = r.cells[i * m.fields.length].row,
                      valid = !failed.has(num)
                    return (
                      <tr key={i}>
                        <td title={'Source line ' + r.cells[i * m.fields.length].line}>{count(num)}</td>
                        <td>
                          <Status valid={valid} label={valid ? 'Valid' : 'Invalid'} />
                        </td>
                        {m.fields.map((f, j) => {
                          const v = get(row, f.target, m.to)
                          return (
                            <td key={j}>
                              {typeof v === 'string' && v.trim() && v === v.trim() ? (
                                <span className="value">{v}</span>
                              ) : (
                                <ValueText v={valueOf(v)} />
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </>
            )}
          </table>
        </div>
      )}
      {total > 0 && (
        <Pager page={page} setPage={(p) => show(p)} total={total} noun={round ? 'value' : 'row'} />
      )}
    </>
  )
}
export function Tests({
  report: r,
  mapping: m,
  save,
  rerun,
}: {
  report: Report
  mapping: Mapping
  save: (r: Repro) => void
  rerun: (s: number) => void
}) {
  const [selected, setSelected] = useState(0)
  const [query, setQuery] = useState('')
  const [onlyFailed, filter] = useState(false)
  const [chosen, setPage] = useState(0)
  const failures = r.cases.filter((c) => !c.passed).length
  const matches = useMemo(() => {
    const text = query.trim().toLowerCase()
    return r.cases.flatMap((c, i) =>
      !(onlyFailed && c.passed) &&
      (c.scenario + '\n' + m.fields[c.field].source).toLowerCase().includes(text)
        ? [i]
        : [],
    )
  }, [r, query, onlyFailed])
  const page = Math.max(0, Math.min(chosen, Math.ceil(matches.length / pageSize) - 1))
  // Show the first case of the page when a search or another page hides the chosen one.
  const visible = matches.slice(page * pageSize, (page + 1) * pageSize),
    current = visible.includes(selected) ? selected : (visible[0] ?? selected)
  const test = r.cases[current] ?? r.cases[0],
    f = m.fields[test.field],
    failure = test.findings[0]
  const [seed, setSeed] = useState(String(r.seed))
  return (
    <>
      <div className="bar testBar">
        <b>
          {count(r.cases.length)} {r.mode === 'stress' ? 'synthetic cases' : 'regression case'} ·{' '}
          {count(failures)} failed
        </b>
        {r.mode === 'stress' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              rerun(Number(seed))
            }}
            className="tools"
          >
            <label>
              Seed{' '}
              <input
                type="number"
                required
                min="0"
                max="4294967295"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
              />
            </label>
            <button className="secondary compact">
              <RotateCw /> Run again
            </button>
          </form>
        )}
      </div>
      {r.cases.length > 1 && (
        <div className="tools previewTools">
          {failures > 0 && failures < r.cases.length && (
            <div className="tools" role="group" aria-label="Filter cases">
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  aria-pressed={onlyFailed === value}
                  onClick={() => {
                    filter(value)
                    setPage(0)
                  }}
                >
                  {value ? 'Failed' : 'All cases'} ({count(value ? failures : r.cases.length)})
                </button>
              ))}
            </div>
          )}
          <SearchBox
            label="Search cases"
            value={query}
            change={(text) => {
              setQuery(text)
              setPage(0)
            }}
          />
        </div>
      )}
      <div className="cases">
        <div className="caseList">
          {visible.map((i) => {
            const c = r.cases[i]
            return (
              <button key={i} aria-pressed={current === i} onClick={() => setSelected(i)}>
                {c.passed ? <CheckCircle2 className="ok" /> : <XCircle className="bad" />}
                <span>
                  {c.scenario}
                  <small>{m.fields[c.field].source}</small>
                </span>
              </button>
            )
          })}
          {!matches.length && <p className="strip">No case matches “{query.trim()}”.</p>}
        </div>
        {matches.length > pageSize && (
          <Pager page={page} setPage={setPage} total={matches.length} noun="case" name="cases " />
        )}
        <div className="detail">
          <h3>
            {f.source} <ArrowRight /> {f.target} <code>{f.type}</code>
          </h3>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Input</th>
                  <th>Converted</th>
                  <th>Restored</th>
                </tr>
              </thead>
              <tbody>
                {test.cells.map((c, i) => (
                  <tr key={i}>
                    <td>
                      <ValueText v={c.original} />
                    </td>
                    <td>
                      <ValueText v={c.converted} />
                    </td>
                    <td>
                      <ValueText v={c.restored} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {failure ? (
            <>
              <p>
                <b>Expected</b> {expectations[failure.rule]}
              </p>
              <p className="bad">
                <b>Actual</b> {failure.message}
              </p>
            </>
          ) : (
            <p className="ok">
              <Check /> This case passed.
            </p>
          )}
          {test.repro && (
            <button className="primary" onClick={() => save(test.repro!)}>
              <FileCheck2 /> Save as Regression Test
            </button>
          )}
        </div>
      </div>
      <details>
        <summary>Rule coverage ({count(r.coverage.length)})</summary>
        <div className="coverage" role="region" aria-label="Rule coverage" tabIndex={0}>
          {r.coverage.map((c) => (
            <p key={c}>{c}</p>
          ))}
        </div>
      </details>
    </>
  )
}
export function ViewToggle({ code, set }: { code: boolean; set: (v: boolean) => void }) {
  return (
    <div className="toggle view">
      <button aria-label="Table view" aria-pressed={!code} onClick={() => set(false)}>
        <Table2 />
      </button>
      <button aria-label="JSON view" aria-pressed={code} onClick={() => set(true)}>
        <CodeXml />
      </button>
    </div>
  )
}
