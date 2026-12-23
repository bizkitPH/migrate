export interface DecimalScale {
  mode: 'max' | 'exact'
  places: number
}

export const maxDecimalPlaces = 100

export function scaleLabel({ mode, places }: DecimalScale) {
  return (
    (mode === 'exact' ? 'Exactly ' : 'At most ') +
    places +
    (places === 1 ? ' decimal place' : ' decimal places')
  )
}

// Count digits in the original decimal. Multiplying a floating-point value by
// 10 ** places can round away a violation or reject a valid price like 0.29.
export function matchesScale(value: unknown, { mode, places }: DecimalScale) {
  if (typeof value !== 'string' && typeof value !== 'number') return false
  const text = String(value)
  if (mode === 'exact') {
    if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) return false
    const dot = text.indexOf('.')
    return (dot < 0 ? 0 : text.length - dot - 1) === places
  }
  const parts = /^[+-]?(\d+(?:\.\d*)?|\.\d+)(?:e([+-]?\d+))?$/i.exec(text.trim())
  if (!parts) return false
  const digits = parts[1]
  const dot = digits.indexOf('.')
  const fraction = dot < 0 ? 0 : digits.length - dot - 1
  let zeros = 0
  for (let i = digits.length - 1; i >= 0; i--) {
    if (digits[i] === '.') continue
    if (digits[i] !== '0') return fraction - zeros - Number(parts[2] ?? 0) <= places
    zeros++
  }
  return true // Zero fits any scale, including 0e-1000.
}
