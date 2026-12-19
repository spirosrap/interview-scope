// Pair experiment only. Reference labels refer to a game's reveal.
import { measure, rate, type Metrics } from './metrics.ts'

export type Window = [number, number]
export type Profile = [number, number, number, number]
const scales = [2, 2, 5, 0.15]
function quantile(sorted: number[], q: number) {
  return sorted[Math.floor(q * (sorted.length - 1))]
}
const spread = (values: number[]) => quantile(values, 0.75) - quantile(values, 0.25)
const asc = (a: number, b: number) => a - b

export function profile({ pitch, level }: Metrics): Profile | null {
  if (pitch.length < 30 || level.length !== pitch.length) return null
  const tones: number[] = [], loudness: number[] = []
  // Omit two 20 ms frames at both cuts.
  for (let i = 2; i < pitch.length - 2; i++) {
    if (pitch[i] > 0) {
      tones.push(12 * Math.log2(pitch[i] / 100))
      loudness.push(level[i])
    }
  }
  if (tones.length < 12) return null
  tones.sort(asc)
  loudness.sort(asc)
  const levels = level.slice(2, -2).sort(asc)
  const threshold = quantile(levels, 0.9) - 18
  return [quantile(tones, 0.5), spread(tones), spread(loudness),
    levels.filter(x => x < threshold).length / levels.length]
}

export function adjustment(profiles: (Profile | null)[], falseIndex?: number) {
  const skip = { points: 0, signals: [] as number[] }
  if (profiles.length !== 4 || (falseIndex !== 0 && falseIndex !== 1)) return skip
  const f = profiles[falseIndex], t = profiles[1 - falseIndex], a = profiles[2], b = profiles[3]
  if (!f || !t || !a || !b) return skip
  let norm = 1
  const signals = scales.map((scale, i) => {
    const ref = Math.tanh((f[i] - t[i]) / scale)
    norm += Math.abs(ref)
    return ref * Math.tanh((a[i] - b[i]) / scale)
  })
  const delta = 12 * signals.reduce((sum, x) => sum + x, 0) / norm
  if (!Number.isFinite(delta)) return skip
  return { points: Math.sign(delta) * Math.round(Math.abs(delta)) || 0, signals }
}

export function personalize(data: Float32Array, windows: Window[], falseIndex?: number) {
  if (windows.length !== 4 || windows.some(([a, b], i) =>
    !Number.isFinite(a + b) || a < 0 || b - a < 0.6 - 1e-6 ||
    b > data.length / rate + 0.04 || (i && a < windows[i - 1][1]))) return adjustment([])
  const profiles = windows.map(([a, b]) =>
    profile(measure(data.subarray(Math.round(a * rate), Math.round(b * rate)))))
  return adjustment(profiles, falseIndex)
}

export function shifted(high: number, points: number) {
  if (!Number.isInteger(high) || high < 0 || high > 100 || !Number.isInteger(points) || Math.abs(points) > 10)
    throw Error('Invalid pair weights')
  return Math.max(0, Math.min(100, high + points))
}

export function decision(first: number, reverse: number) {
  if (first === 50 || reverse === 50) return 'tie'
  if ((first > 50) === (reverse > 50)) return 'flip'
  return first > 50 ? 'A' : 'B'
}
