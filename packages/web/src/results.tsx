import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CodeXml,
  FileCheck2,
  RotateCw,
  ShieldCheck,
  Table2,
  TriangleAlert,
  XCircle,
} from 'lucide-react'
import { affected, count, display, get, valueOf } from '@migrate/core'
import type { FieldCount, Mapping, Report, Repro, Value } from '@migrate/core'
import type { View, Filter, DigitExample } from './worker.ts'
import { pageSize } from './pages.ts'
import { Modal, Pager, SearchBox, TypeIcon } from './ui.tsx'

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
// One line per field that did not return the same. The bar shows the share of its rows.
export function ByField({
  view,
  mapping,
  choose,
  review = false,
}: {
  view: View
  mapping: Mapping
  choose: (c: FieldCount) => void
  review?: boolean
}) {
  const [all, showAll] = useState(false)
  const [search, setSearch] = useState('')
  const fields = mapping.fields.length,
    rows = view.cellCount / fields,
    query = search.trim().toLowerCase(),
    matching = query
      ? view.fields.filter((c) =>
          (c.source + '\n' + mapping.fields[c.field].target).toLowerCase().includes(query),
        )
      : view.fields
  const list = all || query ? matching : matching.slice(0, pageSize)
  const selected = view.fields.find((c) => c.field === view.field)
  if (selected && !review && !query && !list.includes(selected)) list[list.length - 1] = selected
  return (
    <div className="byField" role="group" aria-label="Changes by field">
      <div className="fieldSummary">
        <p>
          <b>Changes by field</b> {count(view.fields.length)} of {count(fields)}{' '}
          {fields === 1 ? 'field' : 'fields'} affected
        </p>
        {view.fields.length > pageSize && (
          <SearchBox label="Find affected field" value={search} change={setSearch} />
        )}
      </div>
      {!list.length && <p>No affected field matches “{search}”.</p>}
      {list.map((c) => {
        const changed = c.changed + c.missing,
          total = count(rows)
        return (
          <button
            className="fieldBar"
            key={c.field}
            aria-pressed={review ? undefined : view.field === c.field}
            title={review ? 'Review ' + c.source + ' in Round Trip' : 'Filter by ' + c.source}
            onClick={() => {
              setSearch('')
              choose(c)
            }}
          >
            <span className="value" title={c.source}>
              {c.source}
            </span>
            <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
              <rect className="track" width="100" height="10" />
              {/* Keep one changed value in a large file visible. */}
              <rect className="some" width={Math.max(1.5, (affected(c) / rows) * 100)} height="10" />
              {c.failed > 0 && (
                <rect className="lost" width={Math.max(1.5, (c.failed / rows) * 100)} height="10" />
              )}
            </svg>
            <span className="fieldTotal">
              {c.failed && changed
                ? count(c.failed) + ' failed, ' + count(changed) + ' changed of ' + total
                : c.failed
                  ? count(c.failed) + ' of ' + total + ' failed'
                  : count(changed) + ' of ' + total + ' changed'}
              {review && <ArrowRight aria-hidden />}
            </span>
          </button>
        )
      })}
      {!query && view.fields.length > pageSize && (
        <button className="helpLink" onClick={() => showAll(!all)}>
          {all ? 'Show fewer fields' : 'Show all ' + count(view.fields.length) + ' fields'}
        </button>
      )}
    </div>
  )
}

const explanations = {
  padding: 'Leading zeros',
  precision: 'Unsafe number',
  long: '16 or more digits',
  notation: 'Number formatting',
}
function Difference({ before, after }: DigitExample) {
  // Highlight the characters that would disappear, even on a narrow screen.
  let start = 0,
    end = 0
  if (after !== undefined) {
    while (start < before.length && before[start] === after[start]) start++
    while (
      end < Math.min(before.length, after.length) - start &&
      before.at(-1 - end) === after.at(-1 - end)
    )
      end++
  }
  const stop = before.length - end
  return (
    <div className="digitDiff">
      <code>
        {before.slice(0, start)}
        <mark>{before.slice(start, stop)}</mark>
        {before.slice(stop)}
      </code>
      <ArrowRight aria-hidden />
      {after === undefined ? <strong>Blocked</strong> : <code>{after}</code>}
    </div>
  )
}
function DigitDetail({ source, sample }: { source: string; sample: DigitExample }) {
  return (
    <div className="digitDetail">
      <div>
        <b>{source}</b> · {explanations[sample.risk]} · Row {count(sample.row)}
      </div>
      <Difference {...sample} />
    </div>
  )
}
function DigitAdvice({ view, protect }: { view: View; protect: (fields: number[]) => void }) {
  const [selected, select] = useState<number[]>()
  const examples = new Map(view.digits.map((d) => [d.field, d]))
  const candidates = view.fields.filter((c) => examples.has(c.field))
  const first = view.field === undefined ? candidates[0] : candidates.find((c) => c.field === view.field)
  if (!first) return null
  return (
    <div className="digitAdvice" role="group" aria-label="Protect original digits">
      <DigitDetail source={first.source} sample={examples.get(first.field)!} />
      <div className="digitFix">
        <div className="tools">
          <button className="primary compact" onClick={() => protect([first.field])}>
            <ShieldCheck aria-hidden /> Keep as Text
          </button>
          {candidates.length > 1 && view.field === undefined && (
            <button className="secondary compact" onClick={() => select(candidates.map((c) => c.field))}>
              Review {count(candidates.length)} fixes
            </button>
          )}
        </div>
        <small>Sets the whole field to Text in both directions.</small>
      </div>
      {selected && (
        <Modal title="Keep original digits" close={() => select(undefined)}>
          <p>
            Each example shows what happens with the current mapping. Select the fields to keep as Text
            in both directions.
          </p>
          <div className="digitChoices">
            {candidates.map(({ source, field }) => (
              <label key={field}>
                <input
                  type="checkbox"
                  aria-label={source}
                  checked={selected.includes(field)}
                  onChange={(e) =>
                    select(e.target.checked ? [...selected, field] : selected.filter((i) => i !== field))
                  }
                />
                <DigitDetail source={source} sample={examples.get(field)!} />
              </label>
            ))}
          </div>
          <div className="actions">
            <button onClick={() => select(undefined)}>Cancel</button>
            <button className="primary" disabled={!selected.length} onClick={() => protect(selected)}>
              <ShieldCheck aria-hidden /> Protect {count(selected.length)}{' '}
              {selected.length === 1 ? 'field' : 'fields'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
export function DataView({
  report: r,
  mapping: m,
  code,
  view,
  navigate,
  inspect,
  protect,
}: {
  report: Report
  mapping: Mapping
  code: boolean
  view: View
  navigate: (page: number, filter: Filter, query: string, field?: number) => void
  inspect: (c: FieldCount) => void
  protect: (fields: number[]) => void
}) {
  const round = r.mode === 'round-trip'
  const { page, total } = view
  // With a field chosen, the filters count only its values.
  const chosen = view.fields.find((c) => c.field === view.field)
  const counts = chosen
    ? { all: r.rows, failed: chosen.failed, changed: chosen.changed + chosen.missing }
    : view.counts
  const failed = new Set(r.findings.map((x) => x.row))
  const rows = r.converted
  const [query, setQuery] = useState(view.query)
  // The search, filter and field asked for last. The view shows older ones until the answer arrives.
  const asked = useRef({ filter: view.filter, query: view.query, field: view.field })
  function show(page: number, filter = asked.current.filter, field = asked.current.field) {
    const text = query.trim(),
      same = text === view.query && filter === view.filter && field === view.field
    asked.current = { filter, query: text, field }
    navigate(same ? page : 0, filter, text, field)
  }
  // Open a field on the values that need a look. Choosing it again shows every field.
  function choose(c: FieldCount) {
    const { filter, field } = asked.current
    if (field === c.field) {
      asked.current.field = undefined
      show(0)
      return
    }
    const has = { all: 0, failed: c.failed, changed: c.changed + c.missing }
    show(0, has[filter] ? filter : c.failed ? 'failed' : 'changed', c.field)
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
      {view.fields.length > 0 && (
        <ByField view={view} mapping={m} choose={round ? choose : inspect} review={!round} />
      )}
      {view.digits.length > 0 && <DigitAdvice view={view} protect={protect} />}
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
          {x.rule === 'scale' && ' · ' + x.expected}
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
                <b>Expected</b> {failure.expected}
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
