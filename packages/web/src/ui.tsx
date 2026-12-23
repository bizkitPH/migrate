import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Braces,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CopyCheck,
  Fingerprint,
  Hash,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Type,
  X,
  ToggleLeft,
  ArrowRightLeft,
} from 'lucide-react'
import {
  count,
  types,
  rules,
  expectations,
  suggestTarget,
  maxDecimalPlaces,
  scaleLabel,
} from '@migrate/core'
import type { Field, Kind, Mapping, Rule, DecimalScale } from '@migrate/core'
import { pageSize } from './pages.ts'

export const labels = {
  distinct: 'Distinct',
  preserve: 'Preserve',
  leadingZeros: 'Leading zeros',
  required: 'Required',
}
export function Modal({
  title,
  close,
  children,
  variant,
  art,
}: {
  title: string
  close: () => void
  children: ReactNode
  variant?: string
  art?: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const latest = useRef(close)
  const pressed = useRef(false)
  useEffect(() => {
    latest.current = close
  })
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    // Announce the title first. A phone should not raise its keyboard unasked.
    const field = el.querySelector<HTMLElement>('[data-focus]')
    if (field && matchMedia('(pointer: fine)').matches) field.focus()
    else heading.current?.focus()
    // Browsers can force a dialog shut on a repeated Escape. Keep it in step with
    // React state so a dialog that declines to close never disappears.
    const forced = () => {
      el.showModal()
      latest.current()
    }
    el.addEventListener('close', forced)
    return () => {
      el.removeEventListener('close', forced)
      el.close()
    }
  }, [])
  return (
    <dialog
      className={variant}
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        // Dismissing a file picker also sends a bubbling cancel event.
        if (e.target !== dialog.current) return
        e.preventDefault()
        close()
      }}
      onPointerDown={(e) => {
        pressed.current = e.target === dialog.current
      }}
      onClick={(e) => {
        // Ignore text selections that start inside and end on the backdrop.
        if (e.target === dialog.current && pressed.current) close()
      }}
    >
      <div className="dialogBody">
        <div className="bar">
          <h2 ref={heading} tabIndex={-1}>
            {art}
            {title}
          </h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function SearchBox({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (text: string) => void
}) {
  return (
    <label className="search">
      <Search />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      {value && (
        <button
          className="icon"
          aria-label="Clear search"
          onClick={(e) => {
            e.preventDefault()
            change('')
          }}
        >
          <X />
        </button>
      )}
    </label>
  )
}
// Pages are counted from zero. The name tells two pagers on one screen apart.
export function Pager({
  page,
  setPage,
  total,
  noun,
  name = '',
}: {
  page: number
  setPage: (p: number) => void
  total: number
  noun: string
  name?: string
}) {
  const pages = Math.ceil(total / pageSize)
  return (
    <div className="bar pager">
      <span>
        Showing {count(page * pageSize + 1)}–{count(Math.min(total, (page + 1) * pageSize))} of{' '}
        {count(total)} {noun}
        {total === 1 ? '' : 's'}
      </span>
      <div className="tools">
        {pages > 1 && (
          <form
            key={page}
            onSubmit={(e) => {
              e.preventDefault()
              setPage(Number(new FormData(e.currentTarget).get('page')) - 1)
            }}
          >
            <label>
              Page{' '}
              <input
                aria-label={'Go to ' + name + 'page'}
                name="page"
                type="number"
                min="1"
                max={pages}
                required
                defaultValue={page + 1}
              />{' '}
              of {count(pages)}
            </label>
          </form>
        )}
        <button
          className="icon"
          aria-label={'Previous ' + name + 'page'}
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft />
        </button>
        <button
          className="icon"
          aria-label={'Next ' + name + 'page'}
          disabled={page + 1 >= pages}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
export function TypeIcon({ type }: { type: Kind }) {
  const Icon = type === 'text' ? Type : type === 'boolean' ? ToggleLeft : type === 'json' ? Braces : Hash
  return <Icon className={'kind ' + type} aria-hidden />
}
function Rules({ field, update }: { field: Field; update: (f: Field) => void }) {
  const [open, set] = useState(false)
  const [invalid, setInvalid] = useState<string>()
  const change = (rules: Rule[]) => update({ ...field, rules })
  const { scale } = field
  const close = () => {
    setInvalid(undefined)
    set(false)
  }
  const hasRules = field.rules.length > 0 || !!scale
  return (
    <div className="ruleList">
      {field.rules.map((r) => (
        <button
          key={r}
          className={'pill ' + r}
          title={expectations[r]}
          aria-label={'Remove ' + labels[r] + ' from ' + field.source}
          onClick={() => change(field.rules.filter((x) => x !== r))}
        >
          {r === 'distinct' ? <Fingerprint /> : <CopyCheck />}
          {labels[r]}
          <X />
        </button>
      ))}
      {scale && (
        <button
          className="pill"
          title={scaleLabel(scale)}
          aria-label={'Edit decimal scale for ' + field.source}
          onClick={() => set(true)}
        >
          <Hash /> {scale.mode === 'exact' ? 'Exact' : 'Max'} {scale.places} dp
        </button>
      )}
      <button
        className={'addRule ' + (hasRules ? 'mini' : '')}
        aria-label={'Add rule for ' + field.source}
        onClick={() => set(true)}
      >
        <Plus />
        {!hasRules && 'Add rule'}
      </button>
      {open && (
        <Modal title={'Rules for ' + field.source} close={close}>
          {rules.map((r) => (
            <label key={r} className="choice">
              <input
                type="checkbox"
                checked={field.rules.includes(r)}
                onChange={(e) =>
                  change(e.target.checked ? [...field.rules, r] : field.rules.filter((x) => x !== r))
                }
              />
              <span>
                <b>{labels[r]}</b>
                <small>{expectations[r]}</small>
              </span>
            </label>
          ))}
          <label className="choice">
            <input
              type="checkbox"
              checked={!!scale}
              onChange={(e) => {
                setInvalid(undefined)
                const next = { ...field }
                if (e.target.checked) next.scale = { mode: 'max', places: 2 }
                else delete next.scale
                update(next)
              }}
            />
            <span>
              <b>Decimal scale</b>
              <small>Check decimal places without rounding or padding.</small>
            </span>
          </label>
          {scale && (
            <>
              <div className="scaleOptions">
                <select
                  aria-label="Scale mode"
                  value={scale.mode}
                  onChange={(e) =>
                    update({
                      ...field,
                      scale: { ...scale, mode: e.target.value as DecimalScale['mode'] },
                    })
                  }
                >
                  <option value="max">At most</option>
                  <option value="exact">Exactly</option>
                </select>
                <input
                  aria-label="Decimal places"
                  type="number"
                  min={0}
                  max={maxDecimalPlaces}
                  aria-invalid={invalid !== undefined}
                  value={invalid ?? scale.places}
                  onChange={(e) => {
                    const places = e.target.valueAsNumber
                    if (!Number.isInteger(places) || places < 0 || places > maxDecimalPlaces) {
                      setInvalid(e.target.value)
                      return
                    }
                    setInvalid(undefined)
                    update({ ...field, scale: { ...scale, places } })
                  }}
                />
                decimal places
              </div>
              {invalid !== undefined ? (
                <small role="alert">Enter a whole number from 0 to {maxDecimalPlaces}.</small>
              ) : (
                <small>
                  {scale.mode === 'exact'
                    ? 'Count trailing zeros. Use Text in both directions to keep them.'
                    : 'Trailing zeros do not count. Values that need rounding fail.'}
                </small>
              )}
            </>
          )}
          <div className="actions">
            <button className="primary" disabled={invalid !== undefined} onClick={close}>
              <Check /> Done
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
export function MappingTable({
  mapping,
  columns,
  update,
}: {
  mapping: Mapping
  columns: string[]
  update: (m: Mapping) => void
}) {
  const [reverse, setReverse] = useState(false)
  const { fields } = mapping
  const [query, search] = useState('')
  const [chosen, setPage] = useState(0)
  // Search again when the text, the number of fields or the whole mapping changes. A field must not
  // vanish while its own name is being edited here.
  const known = useRef({ fields, version: 0 })
  if (known.current.fields !== fields) known.current = { fields, version: known.current.version + 1 }
  const matches = useMemo(() => {
    const text = query.trim().toLowerCase()
    return fields.flatMap((f, i) =>
      [
        f.source,
        f.target,
        f.type,
        ...f.rules.map((r) => labels[r]),
        f.scale ? 'decimal scale ' + scaleLabel(f.scale) : '',
      ].some((s) => s.toLowerCase().includes(text))
        ? [i]
        : [],
    )
  }, [query, fields.length, known.current.version])
  const page = Math.max(0, Math.min(chosen, Math.ceil(matches.length / pageSize) - 1))
  const apply = (fields: Field[]) => {
    known.current.fields = fields
    update({ ...mapping, fields })
  }
  function add() {
    const source = columns.find((c) => !fields.some((f) => f.source === c)) ?? ''
    const target =
      source &&
      suggestTarget(
        source,
        mapping.to,
        fields.map((f) => f.target),
      )
    apply([
      ...fields,
      { source, target, type: 'text', reverse: { target: source, type: 'text' }, rules: [] },
    ])
    search('')
    setPage(Math.floor(fields.length / pageSize))
  }
  return (
    <section aria-label="Field mapping">
      <div className="bar cardHead">
        <h2>
          <span className="headingIcon">
            <SlidersHorizontal />
          </span>{' '}
          Field mapping
        </h2>
        <div className="tools">
          <SearchBox
            label="Search fields"
            value={query}
            change={(text) => {
              search(text)
              setPage(0)
            }}
          />
          <div className="toggle">
            <button aria-pressed={!reverse} onClick={() => setReverse(false)}>
              <ArrowRight />
              Forward
            </button>
            <button aria-pressed={reverse} onClick={() => setReverse(true)}>
              <ArrowLeft />
              Reverse
            </button>
          </div>
          <button className="secondary compact" onClick={add} disabled={fields.length >= 128 || reverse}>
            <Plus />
            Add field
          </button>
        </div>
      </div>
      {reverse && (
        <p className="strip">
          <ArrowRightLeft /> Restoring {mapping.to.toUpperCase()} to {mapping.from.toUpperCase()}. Point
          each field back to its original name.
        </p>
      )}
      <div className="scroll">
        <table className="map">
          <thead>
            <tr>
              <th>Source field</th>
              <th aria-label="maps to" />
              <th>Target field</th>
              <th>Target type</th>
              <th>{reverse ? 'Original field' : 'Validation rules'}</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {matches.slice(page * pageSize, (page + 1) * pageSize).map((i) => {
              const f = fields[i]
              const current = reverse ? f.reverse : f
              const change = (v: Partial<Field>) =>
                apply(fields.map((item, j) => (j === i ? { ...item, ...v } : item)))
              const edit = (patch: Partial<Field['reverse']>) =>
                change(reverse ? { reverse: { ...f.reverse, ...patch } } : patch)
              return (
                <tr key={i}>
                  <td>
                    {reverse ? (
                      <span className="source">
                        <TypeIcon type={f.type} />
                        {f.target}
                      </span>
                    ) : (
                      <div className="source">
                        <TypeIcon type={f.reverse.type} />
                        <input
                          list="fields"
                          aria-label={'Source field ' + (i + 1)}
                          value={f.source}
                          title={f.source}
                          onChange={(e) =>
                            change({
                              source: e.target.value,
                              reverse: { ...f.reverse, target: e.target.value },
                            })
                          }
                          placeholder="Source field"
                        />
                      </div>
                    )}
                  </td>
                  <td className="linkCell">
                    <ArrowRight />
                  </td>
                  <td>
                    <input
                      className="target"
                      aria-label={'Target field ' + (i + 1)}
                      value={current.target}
                      onChange={(e) => edit({ target: e.target.value })}
                      placeholder="Target field"
                    />
                  </td>
                  <td>
                    <div className="select">
                      <TypeIcon type={current.type} />
                      <select
                        aria-label={'Target type ' + (i + 1)}
                        value={current.type}
                        onChange={(e) => edit({ type: e.target.value as Kind })}
                      >
                        {types.map((k) => (
                          <option key={k} value={k}>
                            {k === 'json' ? 'JSON' : k[0].toUpperCase() + k.slice(1)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown />
                    </div>
                  </td>
                  <td>
                    {reverse ? (
                      f.source
                    ) : (
                      <Rules
                        field={f}
                        update={(next) => apply(fields.map((item, j) => (i === j ? next : item)))}
                      />
                    )}
                  </td>
                  <td>
                    <button
                      className="icon remove"
                      aria-label={'Remove field ' + (i + 1)}
                      disabled={fields.length === 1 || reverse}
                      onClick={() => apply(fields.filter((_, j) => j !== i))}
                    >
                      <Trash2 />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!matches.length && <p className="strip">No field matches “{query.trim()}”.</p>}
      </div>
      {matches.length > pageSize && (
        <Pager page={page} setPage={setPage} total={matches.length} noun="field" name="fields " />
      )}
      <datalist id="fields">
        {columns.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </section>
  )
}
