import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { art, count } from '@migrate/core'
import type { Format } from '@migrate/core'
import { Volume2, VolumeX } from 'lucide-react'
import { audible, hear, play } from './sound.ts'

export type Mood = 'idle' | 'working' | 'happy' | 'cheer' | 'worried' | 'sleepy'
const { migo, icons, plants, size } = art
function Pixels({ sprite }: { sprite: art.Sprite }) {
  return art.outline(sprite).map(({ fill, d }) => <path key={fill} fill={fill} d={d} />)
}
// Draw each part once. Poses only swap which of these elements is mounted.
const drawn = Object.fromEntries(
  Object.entries(migo).map(([name, sprite]) => [name, <Pixels key={name} sprite={sprite} />]),
) as Record<art.Part, React.ReactElement>
export function PixelIcon({ name, className = '' }: { name: art.Icon; className?: string }) {
  const { rows } = icons[name]
  const side = rows.length > 12 ? 16 : 12
  return (
    <svg className={'pixel ' + className} viewBox={`0 0 ${side} ${side}`} aria-hidden>
      <Pixels sprite={icons[name]} />
    </svg>
  )
}
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// A tool in Migo's free hand. The hinge is on the sprite's right wrist.
function Wrench() {
  return (
    <g className="migoTool">
      <g className="wrench">
        <path fill={art.colors.k} d="M35 27h3V17h3v-2h2v-6h-3v4h-4V9h-3v6h2z" />
        <path fill={art.colors.c} d="M34 10h1v4h6v-4h1v5h-2v1h-4v-1h-2z" />
        <path fill={art.colors.i} d="M36 17h1v9h-1z" />
        <path fill={art.colors.k} d="M34 22h5v4h-5z" />
        <path fill={art.colors.w} d="M35 23h3v2h-3z" />
      </g>
      <path
        className="spark"
        fill={art.colors.i}
        d="M42 3h2v3h3v2h-3v3h-2V8h-3V6h3zM34 3h1V2h1v1h1v1h-1v1h-1V4h-1z"
      />
    </g>
  )
}

export function Migo({
  mood = 'idle',
  format = 'csv',
  className = '',
  tool = false,
}: {
  mood?: Mood
  format?: Format
  className?: string
  tool?: boolean
}) {
  const root = useRef<SVGSVGElement>(null)
  const pupils = useRef<SVGGElement>(null)
  const watching = mood === 'idle' || mood === 'worried'
  useEffect(() => {
    const gaze = pupils.current
    if (!watching || !gaze || still()) return
    let frame = 0
    const look = (event: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = root.current!.getBoundingClientRect()
        const x = event.clientX - box.left - box.width / 2
        const y = event.clientY - box.top - box.height * 0.4
        const length = Math.hypot(x, y) || 1
        const pull = (Math.min(1, length / 40) / length) * 1.4
        // Whole steps keep the pupils on the pixel grid.
        gaze.style.transform = `translate(${Math.round(x * pull)}px, ${Math.round(y * pull)}px)`
      })
    }
    window.addEventListener('pointermove', look, { passive: true })
    window.addEventListener('pointerdown', look, { passive: true })
    return () => {
      window.removeEventListener('pointermove', look)
      window.removeEventListener('pointerdown', look)
      cancelAnimationFrame(frame)
      gaze.style.transform = ''
    }
  }, [watching])
  const joyful = mood === 'happy' || mood === 'cheer'
  return (
    <svg
      ref={root}
      className={'pixel migo ' + mood + ' ' + className}
      viewBox={`0 0 ${size.width} ${size.height}`}
      aria-hidden
    >
      {drawn.legs}
      <g className="upper">
        <g className="arms">{mood === 'cheer' ? drawn.up : drawn.hold}</g>
        {format === 'csv' ? drawn.csv : drawn.json}
        {joyful ? (
          drawn.happy
        ) : mood === 'sleepy' ? (
          drawn.lids
        ) : (
          <>
            <g className="sight">
              {drawn.eyes}
              <g className="pupils" ref={pupils}>
                {drawn.pupils}
              </g>
            </g>
            <g className="blink">{drawn.lids}</g>
          </>
        )}
        {mood === 'cheer' ? drawn.open : mood === 'worried' ? drawn.worry : drawn.smile}
        {tool && <Wrench />}
      </g>
      {mood === 'sleepy' && (
        <path
          className="zzz"
          fill={art.colors.f}
          d="M34 3h4v1h-4zM36 4h1v1h-1zM35 5h1v1h-1zM34 6h4v1h-4z"
        />
      )}
    </svg>
  )
}
// Scenery is plain geometry on the same grid: columns for hills, rows for the sun.
type Level = (x: number) => number
const level =
  (height: number, rise: number, phase: number): Level =>
  (x) => {
    const step = Math.floor(x / 4) * 4
    const wave = Math.sin(step / 34 + phase) + Math.sin(step / 13 + phase * 2.3) * 0.35
    return 48 - Math.round(height + rise * wave)
  }
function ridge(top: Level) {
  let d = 'M0 48'
  for (let x = 0; x < 480; x += 4) d += 'V' + top(x) + 'H' + (x + 4)
  return d + 'V48z'
}
function disc(radius: number) {
  let d = ''
  for (let y = -radius; y < radius; y += 2) {
    const half = Math.round(Math.sqrt(radius * radius - (y + 1) * (y + 1)) / 2) * 2
    d += 'M' + (50 - half) + ' ' + (50 + y) + 'h' + half * 2 + 'v2h-' + half * 2 + 'z'
  }
  return d
}
// The far hills dip in the middle, where the sun stands behind Migo.
const far = level(25, 9, 3.9)
const near = level(15, 6, 2.9)
const hills = [ridge(far), ridge(near)]
// Below the road the grass thins out in uneven steps until only the page is left.
function tufts(depth: number, rise: number, phase: number) {
  let d = 'M0 0'
  for (let x = 0; x < 480; x += 2) {
    const wave = Math.sin(x * 1.9 + phase) + Math.sin(x * 0.63 + phase * 2) + Math.sin(x / 11 + phase)
    d += 'V' + Math.max(1, Math.round(depth + (rise * wave) / 3)) + 'H' + (x + 2)
  }
  return d + 'V0z'
}
const verge = [tufts(10, 3, 0.8), tufts(7, 2.6, 2.1), tufts(4, 2.2, 4.4)]
// Each plant stands at x with its foot this far below the ridge. Phones show about 190 to 290.
const garden: [keyof typeof plants, number, number][] = [
  ['pine', 14, 2],
  ['tree', 38, 2],
  ['pine', 84, 2],
  ['pine', 96, 3],
  ['tree', 112, 2],
  ['pine', 160, 2],
  ['tree', 194, 3],
  ['pine', 272, 2],
  ['tree', 284, 3],
  ['pine', 330, 2],
  ['tree', 346, 2],
  ['pine', 386, 2],
  ['pine', 398, 3],
  ['tree', 440, 2],
  ['flower', 60, 10],
  ['flower', 128, 11],
  ['flower', 148, 14],
  ['flower', 180, 12],
  ['flower', 212, 4],
  ['flower', 268, 2],
  ['flower', 312, 9],
  ['flower', 362, 13],
  ['flower', 376, 11],
  ['flower', 424, 12],
]
const sun = [disc(50), disc(36)]
const cloud = 'M6 0h10v2h6v2h6v4h4v4H0V8h2V4h4z'
export function Landscape() {
  useEffect(() => {
    // Phones tint the status bar with this color, so the sky continues above the page.
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!
    const ground = meta.content
    meta.content = '#bfe5ff'
    return () => {
      meta.content = ground
    }
  }, [])
  return (
    <div className="scene" aria-hidden>
      <svg className="pixel sun" viewBox="0 0 100 100">
        <path className="halo" d={sun[0]} />
        <path d={sun[1]} />
      </svg>
      {['a', 'b', 'c', 'd'].map((name) => (
        <svg key={name} className={'pixel cloud ' + name} viewBox="0 0 32 12">
          <path d={cloud} />
          <path className="shadow" d="M0 10h32v2H0z" />
        </svg>
      ))}
      <svg className="pixel hills" viewBox="0 0 480 48">
        <path className="far" d={hills[0]} />
        <path className="near" d={hills[1]} />
        {garden.map(([name, x, foot]) => {
          const { rows } = plants[name]
          const top = near(x + rows[0].length) + foot - rows.length
          return (
            <g key={x} transform={`translate(${x} ${top})`}>
              <Pixels sprite={plants[name]} />
            </g>
          )
        })}
      </svg>
      <div className="earth" />
      <svg className="pixel verge" viewBox="0 0 480 13">
        {verge.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </div>
  )
}
const tips = [
  'Hi, I’m Migo! Drop a file and I’ll show you what changes.',
  'Keep codes like 007 as Text so the zeros stay.',
  'Round Trip sends your data there and back to find what got lost.',
  'Stress Test tries odd values you may not have in your file.',
  'Found a bug in a mapping? Save it as a regression test.',
  'Strict mode blocks the export if any value would change.',
  'Export a TypeScript converter to use your mapping in a build.',
  'Press ? at any time and I’ll open the guide.',
]
// The hero: data blocks cross the page and Migo changes format when greeted.
export function Greeting({ dragging }: { dragging: boolean }) {
  const [tip, next] = useState(0)
  const [jumping, jump] = useState(false)
  const [format, turn] = useState<Format>('csv')
  useEffect(() => {
    if (!jumping) return
    const timer = setTimeout(() => jump(false), 1100)
    return () => clearTimeout(timer)
  }, [jumping, tip])
  return (
    <div className="greeting">
      <div className="lane" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={'cargo n' + i}>
            <PixelIcon name="cell" />
            <PixelIcon name="brace" />
          </span>
        ))}
      </div>
      <p className="bubble" role="status">
        {dragging ? 'Yes! Drop it in the box.' : tips[tip]}
      </p>
      <button
        className={'poke' + (jumping ? ' jumping' : '')}
        aria-label="Ask Migo for a tip"
        onClick={() => {
          const other = format === 'csv' ? 'json' : 'csv'
          next((tip + 1) % tips.length)
          turn(other)
          play(other)
          jump(true)
        }}
      >
        <Migo mood={jumping || dragging ? 'cheer' : 'idle'} format={format} />
      </button>
    </div>
  )
}
export function SoundButton() {
  const [on, set] = useState(audible)
  return (
    <button
      className="guide headerHelp"
      aria-label="Sound"
      aria-pressed={on}
      title={on ? 'Turn sound off' : 'Turn sound on'}
      onClick={() => {
        hear(!on)
        set(!on)
      }}
    >
      {on ? <Volume2 /> : <VolumeX />}
    </button>
  )
}
export interface Advice {
  mood: Mood
  text: string
  action?: [string, () => void]
}
// Keeps the last advice on screen during a check so typing does not make it flicker. A check that takes
// longer reports the rows it has finished.
export function Guide({
  advice,
  format,
  checked,
  children,
}: {
  advice?: Advice
  format: Format
  checked: number
  children?: ReactNode
}) {
  const [shown, show] = useState(advice)
  useEffect(() => {
    if (advice) show(advice)
  }, [advice?.text, advice?.mood])
  const told = useRef<Mood>(undefined)
  useEffect(() => {
    // Speak when the verdict changes, not after every edit.
    const mood = advice?.mood
    if ((mood !== 'happy' && mood !== 'worried') || mood === told.current) return
    told.current = mood
    play(mood)
  }, [advice?.mood])
  const current = advice ?? shown
  return (
    <section
      className={'guideBar ' + (advice ?? shown)?.mood + (children ? ' withRepairs' : '')}
      aria-label="Migo’s advice"
    >
      <Migo mood={advice?.mood ?? 'working'} format={format} tool={!!children} />
      <p>
        {!advice && checked > 0
          ? 'Checking your data… ' + count(checked) + ' rows so far.'
          : (current?.text ?? 'Reading your data…')}
      </p>
      {current?.action && (
        <button
          className="secondary compact"
          disabled={!advice}
          onClick={() => (advice ?? current).action?.[1]()}
        >
          {current.action[0]}
        </button>
      )}
      {children}
    </section>
  )
}
