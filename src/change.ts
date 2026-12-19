import { median, type Metrics, type Scan } from './metrics.ts'

type Reference = { center: number; scale: number }
function reference(values: number[], floor: number): Reference | undefined {
  const good = values.filter(Number.isFinite)
  if (good.length < 8) return
  const center = median(good)
  const mad = median(good.map((x) => Math.abs(x - center)))
  return { center, scale: Math.max(floor, 1.4826 * mad) }
}
const pitchUnits = (hz: number) => 12 * Math.log2(hz / 100)

// An illustrative display scale, never calibrated against anyone's truthfulness.
export function buildReference(frames: Scan[], audio: Metrics) {
  const brow = reference(
    frames.map((f) => f.brow),
    0.02,
  )
  const mouth = reference(
    frames.map((f) => f.opening),
    0.04,
  )
  const tilt = reference(
    frames.map((f) => f.tilt),
    2,
  )
  if (!brow || !mouth || !tilt) return
  const pitch = reference(audio.pitch.filter((h) => h > 0).map(pitchUnits), 1.5)
  return { brow, mouth, tilt, pitch }
}
export type ChangeReference = NonNullable<ReturnType<typeof buildReference>>
function change(x: number, ref: Reference) {
  return Math.min(1, Math.abs(x - ref.center) / (3 * ref.scale))
}
export function signalChange(
  ref: ChangeReference | undefined,
  frame: Scan | undefined,
  hz: number,
  faceOnly = false,
) {
  if (!ref || !frame || ![frame.brow, frame.opening, frame.tilt].every(Number.isFinite)) return
  const values = [
    change(frame.brow, ref.brow),
    change(frame.opening, ref.mouth),
    change(frame.tilt, ref.tilt),
  ]
  // A dropout must not silently switch a four-signal comparison to a three-signal one.
  if (ref.pitch && !faceOnly) {
    if (!(hz > 0 && Number.isFinite(hz))) return { values, points: undefined }
    values.push(change(pitchUnits(hz), ref.pitch))
  }
  // Measure typical change without letting a single extreme drive the whole display.
  // Keep the bars in anatomical order. Sorting a copy also keeps pitch tied to its own label.
  const sorted = values.slice().sort((a, b) => a - b)
  const typical = sorted.length === 4 ? (sorted[1] + sorted[2]) / 2 : sorted[1]
  return { values, points: Math.round(100 * typical) }
}
