// Short 8-bit sounds, made on the device from plain tones. Nothing is downloaded.
// Each tone has a start and a length in seconds, a pitch in hertz and the pitch it slides to.
type Tone = [start: number, length: number, pitch: number, to?: number, wave?: OscillatorType]
const melody = (pitches: number[], step: number, last = step) =>
  pitches.map((pitch, i): Tone => [i * step, i === pitches.length - 1 ? last : step, pitch])
export const sounds = {
  // A sheet drops into its slot.
  import: [
    [0, 0.13, 988, 330],
    [0.13, 0.1, 165, 82, 'triangle'],
    ...melody([1319], 0.14).map(later(0.25)),
  ],
  // Two pairs of fields cross and connect.
  fields: melody([523, 784, 587, 880], 0.075, 0.16),
  // Up and back to the same note.
  'round-trip': melody([523, 659, 784, 1047, 784, 659, 523], 0.065, 0.16),
  // Bubbles rise in the flask.
  stress: [
    [0, 0.08, 300, 620, 'sine'],
    [0.1, 0.07, 430, 900, 'sine'],
    [0.18, 0.08, 350, 760, 'sine'],
    [0.28, 0.1, 560, 1300, 'sine'],
    [0.4, 0.06, 900, 1800, 'sine'],
  ],
  // A floppy drive seeks, then confirms.
  projects: [
    [0, 0.035, 98, 98, 'sawtooth'],
    [0.06, 0.035, 98, 98, 'sawtooth'],
    [0.12, 0.035, 123, 123, 'sawtooth'],
    [0.2, 0.08, 880],
    [0.28, 0.18, 1175],
  ],
  // The arrow falls into the tray.
  export: [...melody([1047, 784, 659, 523], 0.06), [0.26, 0.24, 1047], [0.26, 0.24, 1568]],
  // Migo says its name, in a different voice for each format.
  csv: [
    [0, 0.09, 659, 784],
    [0.1, 0.15, 988, 1319],
    ...melody([1319, 1568], 0.06, 0.12).map(later(0.28)),
  ],
  json: [
    [0, 0.09, 784, 659],
    [0.1, 0.15, 1175, 880],
    ...melody([1175, 1397], 0.06, 0.12).map(later(0.28)),
  ],
  happy: melody([784, 988, 1175, 1568], 0.07, 0.2),
  worried: [
    [0, 0.15, 392, 370, 'triangle'],
    [0.17, 0.28, 330, 262, 'triangle'],
  ],
} satisfies Record<string, Tone[]>
export type Sound = keyof typeof sounds
// Moving across the help tiles plays a scale that has no wrong notes.
const scale = [523, 587, 659, 784, 880, 1047]
function later(delay: number) {
  return ([start, ...rest]: Tone): Tone => [start + delay, ...rest]
}

// Schedule tones on any audio context and return their shared volume.
export function compose(context: BaseAudioContext, tones: Tone[], volume: number) {
  const master = context.createGain()
  master.gain.value = volume
  master.connect(context.destination)
  for (const [start, length, pitch, to, wave = 'square'] of tones) {
    const from = context.currentTime + start
    const tone = context.createOscillator()
    const shape = context.createGain()
    tone.type = wave
    tone.frequency.setValueAtTime(pitch, from)
    if (to) tone.frequency.exponentialRampToValueAtTime(to, from + length)
    // Round waves sound quieter than square ones. Fading both ends avoids clicks.
    const peak = wave === 'square' || wave === 'sawtooth' ? 0.5 : 1
    shape.gain.setValueAtTime(0, from)
    shape.gain.linearRampToValueAtTime(peak, from + 0.005)
    shape.gain.setValueAtTime(peak, from + length * 0.5)
    shape.gain.linearRampToValueAtTime(0, from + length)
    tone.connect(shape).connect(master)
    tone.start(from)
    tone.stop(from + length)
  }
  return master
}

const key = 'migrate-sound'
let on = true
try {
  on = localStorage.getItem(key) !== 'off'
} catch {
  // Sounds still work where the browser blocks storage. The choice lasts until the tab closes.
}
export const audible = () => on
export function hear(value: boolean) {
  on = value
  try {
    localStorage.setItem(key, value ? 'on' : 'off')
  } catch {
    // See above.
  }
  if (value) play('csv')
}

let context: AudioContext | undefined
let playing: GainNode | undefined
function start(tones: Tone[], volume: number) {
  // Browsers stay silent until the first click, tap or key.
  if (!on || typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false)
    return
  context ??= new AudioContext()
  if (context.state !== 'running') context.resume().catch(() => {})
  // A new sound takes over from the last one, so quick clicks never pile up.
  playing?.gain.setTargetAtTime(0, context.currentTime, 0.008)
  playing = compose(context, tones, volume)
}
export const play = (name: Sound) => start(sounds[name], 0.22)
export const note = (step: number) => start([[0, 0.07, scale[step], undefined, 'triangle']], 0.16)
