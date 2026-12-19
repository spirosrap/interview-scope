import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import { clamp } from './metrics'
import type { Scan } from './metrics'

let model: Promise<FaceLandmarker> | undefined
export function loadFace() {
  return (model ??= FilesetResolver.forVisionTasks('/wasm').then((base) =>
    FaceLandmarker.createFromOptions(base, {
      baseOptions: { modelAssetPath: '/face_landmarker.task' },
      runningMode: 'IMAGE',
      numFaces: 1,
      minFaceDetectionConfidence: 0.42,
    }),
  ))
}
type Point = { x: number; y: number }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const patch = document.createElement('canvas')
const patchCtx = patch.getContext('2d', { willReadFrequently: true })!
export function track(detector: FaceLandmarker, video: HTMLVideoElement) {
  const { videoWidth: w, videoHeight: h } = video
  let landmarks = detector.detect(video).faceLandmarks[0]
  let x = 0,
    y = 0,
    width = w,
    height = h
  const retry = (cx: number, cy: number, side: number) => {
    width = height = Math.min(w, h, Math.round(side))
    x = clamp(Math.round(cx - width / 2), 0, w - width)
    y = clamp(Math.round(cy - height / 2), 0, h - height)
    // Smoothing a side panel reduces interference from burned-in graphics.
    const size = Math.min(128, width)
    if (patch.width !== size) patch.width = patch.height = size
    patchCtx.imageSmoothingQuality = 'high'
    patchCtx.drawImage(video, x, y, width, height, 0, 0, size, size)
    landmarks = detector.detect(patch).faceLandmarks[0]
  }
  // The detector still has to find a face in this frame on every retry.
  if (!landmarks && w > h * 1.3) {
    retry(w * 0.25, h / 2, h)
    if (!landmarks) retry(w * 0.75, h / 2, h)
  } else if (!landmarks && h > w * 1.3) {
    retry(w / 2, h * 0.36, w)
    if (!landmarks) retry(w / 2, h * 0.68, w)
  }
  if (!landmarks) return null
  const points = landmarks.map((p) => ({ x: x + p.x * width, y: y + p.y * height }))
  const left = mid(points[33], points[133]),
    right = mid(points[362], points[263])
  const eyes = mid(left, right),
    mouth = mid(points[13], points[14])
  const unit = distance(left, right)
  if (!Number.isFinite(unit) || unit < 4) return null
  const stats: Scan = {
    time: video.currentTime,
    tilt: (Math.atan2(right.y - left.y, right.x - left.x) * 180) / Math.PI,
    opening: distance(points[13], points[14]) / unit,
    brow: (distance(points[105], left) + distance(points[334], right)) / (2 * unit),
  }
  return { points, left, right, eyes, mouth, unit, stats, w, h }
}
export type Face = NonNullable<ReturnType<typeof track>>
const aqua = '#64f6ea',
  lime = '#70deff',
  peach = '#ffb28c'
type Ctx = CanvasRenderingContext2D
function line(ctx: Ctx, color: string, pts: Point[], dots = false, width = 1.6) {
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.beginPath()
  for (const p of pts) ctx.lineTo(p.x, p.y)
  ctx.stroke()
  if (dots)
    for (const p of pts) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, width * 1.8, 0, 2 * Math.PI)
      ctx.fillStyle = color
      ctx.fill()
      ctx.strokeStyle = '#102023'
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
}
function bracket(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  s: number,
  color: string,
  width: number,
) {
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const a = x + (i * w) / 2,
        b = y + (j * h) / 2
      line(
        ctx,
        color,
        [
          { x: a - i * s, y: b },
          { x: a, y: b },
          { x: a, y: b - j * s },
        ],
        false,
        width,
      )
    }
}
function contours(ctx: Ctx, face: Face, region: 'eyes' | 'mouth', size: number) {
  const path = (indices: number[], color: string) =>
    line(
      ctx,
      color,
      indices.map((i) => face.points[i]),
      true,
      size,
    )
  if (region === 'eyes') {
    line(ctx, aqua, [face.left, face.right], true, size * 1.5)
    path([70, 63, 105, 66, 107], aqua)
    path([336, 296, 334, 293, 300], aqua)
  } else path([61, 40, 37, 0, 267, 270, 291, 321, 314, 17, 84, 91, 61], peach)
}

export function drawCrop(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  face: Face,
  region: 'eyes' | 'mouth' | 'face',
) {
  const ctx = canvas.getContext('2d')!
  const c = region === 'face' ? mid(face.eyes, face.mouth) : face[region]
  const width = Math.min(face.w, face.unit * (region === 'eyes' ? 2.52 : region === 'mouth' ? 2 : 4.25))
  const height = (width * canvas.height) / canvas.width
  const x = clamp(c.x - width / 2, 0, face.w - width),
    y = clamp(c.y - height / 2, 0, face.h - height)
  ctx.drawImage(video, x, y, width, height, 0, 0, canvas.width, canvas.height)
  ctx.save()
  const scale = canvas.width / width
  ctx.scale(scale, scale)
  ctx.translate(-x, -y)
  if (region !== 'face') contours(ctx, face, region, (canvas.width > 600 ? 2.8 : 2.1) / scale)
  ctx.restore()
}

export function drawOverlay(canvas: HTMLCanvasElement, f: Face) {
  const ctx = canvas.getContext('2d')!
  const { w, h, left, right, eyes, mouth, points, unit, stats } = f
  const scale = Math.max(w, h * 1.35) / 1280
  const size = clamp(unit, 55 * scale, Math.min(w, h) * 0.33)
  const top = Math.min(points[10].y - size * 0.56, eyes.y - size * 1.52)
  const bottom = points[152].y + size * 0.34
  const center = mid(points[234], points[454]).x
  ctx.save()
  ctx.shadowColor = '#02090a99'
  ctx.shadowBlur = 3 * scale
  bracket(
    ctx,
    center,
    (top + bottom) / 2,
    Math.max(size * 2.94, distance(points[234], points[454]) * 1.25),
    bottom - top,
    23 * scale,
    lime,
    2.5 * scale,
  )
  ctx.restore()
  mesh(ctx, f, scale, false)
}

// Connect a sparse subset of actual MediaPipe points to keep the video legible.
const paths = [
  [
    10, 109, 67, 103, 54, 21, 127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378,
    379, 365, 397, 288, 361, 323, 454, 356, 251, 284, 332, 297, 338, 10,
  ],
  [70, 63, 105, 66, 107, 168, 336, 296, 334, 293, 300],
  [33, 160, 158, 133, 153, 144, 33],
  [263, 387, 385, 362, 380, 373, 263],
  [61, 40, 37, 0, 267, 270, 291, 321, 314, 17, 84, 91, 61],
  [61, 13, 291, 14, 61],
  [10, 151, 168, 6, 1, 2, 0, 13],
  [14, 17, 200, 152],
  [98, 1, 327, 2, 98],
  [127, 70, 103, 105, 67, 66, 109, 151, 107, 6, 133, 98, 205, 61, 172, 205, 33, 127],
  [356, 300, 332, 334, 297, 296, 338, 151, 336, 6, 362, 327, 425, 291, 397, 425, 263, 356],
  [234, 33, 70, 160, 105, 158, 66, 133, 107],
  [454, 263, 300, 387, 334, 385, 296, 362, 336],
  [234, 205, 93],
  [454, 425, 323],
  [132, 205, 144, 98, 153, 205],
  [361, 425, 373, 327, 380, 425],
  [61, 98, 37, 2, 267, 327, 291],
  [136, 61, 150, 91, 200, 84, 176, 200, 149],
  [365, 291, 379, 321, 200, 314, 400, 200, 378],
  [176, 152, 400],
]
const nodes = [...new Set(paths.flat())]
function mesh(ctx: Ctx, face: Face, scale: number, detail: boolean) {
  const points = face.points
  ctx.save()
  ctx.strokeStyle = detail ? '#82f3f3aa' : '#7bffef80'
  ctx.lineWidth = scale * (detail ? 1.45 : 1.1)
  ctx.beginPath()
  for (const [first, ...rest] of paths) {
    ctx.moveTo(points[first].x, points[first].y)
    for (const id of rest) ctx.lineTo(points[id].x, points[id].y)
  }
  ctx.stroke()
  ctx.fillStyle = '#befff7'
  ctx.beginPath()
  for (const n of nodes) {
    const r = scale * (detail ? 3.3 : 2.1)
    const { x, y } = points[n]
    ctx.moveTo(x + r, y)
    ctx.arc(x, y, r, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.restore()
}
export function drawInset(canvas: HTMLCanvasElement, face: Face) {
  const ctx = canvas.getContext('2d')!
  const p = nodes.map((i) => face.points[i])
  const xs = p.map((pt) => pt.x),
    ys = p.map((pt) => pt.y)
  const left = Math.min(...xs),
    top = Math.min(...ys)
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top
  const zoom = 244 / Math.max(w, h, 1)
  ctx.clearRect(0, 0, 300, 300)
  ctx.save()
  ctx.translate(150, 150)
  ctx.scale(zoom, zoom)
  ctx.translate(-left - w / 2, -top - h / 2)
  mesh(ctx, face, 1 / zoom, true)
  ctx.restore()
}
