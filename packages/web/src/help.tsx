import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  Download,
  FileInput,
  FlaskConical,
  FolderOpen,
  Lightbulb,
  SlidersHorizontal,
  Smartphone,
  Terminal,
  TriangleAlert,
  WandSparkles,
} from 'lucide-react'
import guide from '../../../docs/how-to-use.md?raw'
import { Modal, SearchBox } from './ui.tsx'
import { Migo } from './migo.tsx'
import './help.css'

const titles = [
  ['start', BookOpen],
  ['import', FileInput],
  ['repair', WandSparkles],
  ['fields', SlidersHorizontal],
  ['round-trip', ArrowRightLeft],
  ['stress', FlaskConical],
  ['projects', FolderOpen],
  ['export', Download],
  ['phone', Smartphone],
  ['tools', Terminal],
  ['fix', TriangleAlert],
] as const
export type Topic = (typeof titles)[number][0]
const topics = guide
  .replaceAll('\r', '')
  .split(/^## /m)
  .slice(1)
  .map((section, i) => {
    const [title, ...paragraphs] = section.trim().split(/\n\n/)
    const [id, Icon] = titles[i]
    return { title, id, Icon, paragraphs, text: section.toLowerCase().replace(/[*\x60]/g, '') }
  })
// Render the limited emphasis and code syntax used by the offline guide as text.
function inline(text: string) {
  return text
    .split(/(\*\*[^*]+\*\*|\x60[^\x60]+\x60)/g)
    .map((part, i) =>
      part.startsWith('**') ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : part.startsWith('\x60') ? (
        <code key={i}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    )
}
export function Help({
  initial,
  close,
  actions,
  saveGuide,
}: {
  initial: Topic
  close: () => void
  actions: Partial<Record<Topic, [string, () => void]>>
  saveGuide: (guide: string) => void
}) {
  const [selected, select] = useState(initial)
  const [query, setQuery] = useState('')
  const words = query.trim().toLowerCase().split(/\s+/)
  const results = topics.filter((t) => words.every((word) => t.text.includes(word)))
  const topic = results.find((t) => t.id === selected) ?? results[0]
  const index = results.indexOf(topic)
  const action = topic && actions[topic.id]
  function choose(id: Topic) {
    select(id)
  }
  return (
    <Modal title="How to use Migrate" close={close} variant="help" art={<Migo />}>
      <div className="helpLayout">
        <aside>
          <SearchBox label="Search help" value={query} change={setQuery} />
          <div className="helpTopics" aria-label="Help topics" role="group">
            {results.map(({ id, title, Icon }) => (
              <button key={id} aria-pressed={topic.id === id} onClick={() => choose(id)}>
                <Icon />
                {title}
              </button>
            ))}
          </div>
          {topic && (
            <select
              aria-label="Help topic"
              value={topic.id}
              onChange={(e) => choose(e.target.value as Topic)}
            >
              {results.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          )}
          <button className="downloadHelp" onClick={() => saveGuide(guide)}>
            <Download />
            Download guide
          </button>
        </aside>
        {topic ? (
          <div className="helpPane">
            <article key={topic.id} tabIndex={0} aria-labelledby="articleTitle">
              <h3 id="articleTitle">{topic.title}</h3>
              {topic.paragraphs.map((line, i) => {
                if (line.startsWith('> '))
                  return (
                    <div className="helpTip" key={i}>
                      <Lightbulb />
                      <span>{inline(line.slice(2))}</span>
                    </div>
                  )
                if (line.startsWith('1. '))
                  return (
                    <ol key={i}>
                      {line.split('\n').map((s, n) => (
                        <li key={n}>{inline(s.replace(/^\d+\. /, ''))}</li>
                      ))}
                    </ol>
                  )
                return <p key={i}>{inline(line)}</p>
              })}
            </article>
            <div className="helpFoot">
              <button
                className="icon"
                disabled={!index}
                aria-label="Previous topic"
                onClick={() => choose(results[index - 1].id)}
              >
                <ArrowLeft />
              </button>
              <small aria-live="polite">
                {index + 1} of {results.length}
              </small>
              <button
                className="icon"
                aria-label="Next topic"
                disabled={index === results.length - 1}
                onClick={() => choose(results[index + 1].id)}
              >
                <ArrowRight />
              </button>
              {action ? (
                <button className="primary compact" onClick={action[1]}>
                  {action[0]} <ArrowRight />
                </button>
              ) : (
                <button className="primary compact" onClick={close}>
                  <CheckCircle2 /> Done
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="noTopic" role="status">
            <Migo mood="worried" />
            <h3>No matching topics</h3>
            <p>Try a field type, button name or shorter error message.</p>
            <button className="secondary" onClick={() => setQuery('')}>
              Show all topics
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
