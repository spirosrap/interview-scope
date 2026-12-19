import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const python = '.local/v2/env/bin/python'
export function behaviorReady() {
  return [
    python,
    '.local/behavior/v3.npz',
    '.local/v2/pose.task',
    'public/face_landmarker.task',
    'scope_behavior.py',
  ].every((f) => existsSync(f))
}

// The browser supplies bytes, never a filename, path or network URL.
export async function behaviorScan(body, signal, update) {
  const i = body.indexOf(10)
  if (i < 1 || i > 512 * 1024 || body.length - i - 1 > 100 * 1024 * 1024) throw new Error('invalid')
  const data = body.subarray(0, i)
  const media = body.subarray(i + 1)
  const valid =
    media.toString('ascii', 4, 8) === 'ftyp' || media.toString('hex', 0, 4) === '1a45dfa3'
  if (!valid || !behaviorReady()) throw new Error('media')
  const folder = await mkdtemp(join(tmpdir(), 'scope-v3-'))
  const file = join(folder, 'source')
  try {
    await writeFile(file, media, { mode: 0o600, signal })
    signal.throwIfAborted()
    const child = spawn(python, ['-u', 'scope_behavior.py', '--scan', file], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: {
        PATH: '/opt/homebrew/bin:/usr/bin:/bin',
        HOME: process.env.HOME,
        PYTHONNOUSERSITE: '1',
        PYTHONUTF8: '1',
        OMP_NUM_THREADS: '1',
        OPENBLAS_NUM_THREADS: '1',
        OPENCV_FFMPEG_CAPTURE_OPTIONS:
          'protocol_whitelist;file|format_whitelist;mov,mp4,m4a,3gp,3g2,mj2,matroska,webm',
      },
    })
    const stop = () => child.kill('SIGTERM')
    signal.addEventListener('abort', stop, { once: true })
    let final
    try {
      await new Promise((resolve, reject) => {
        const stream = createInterface({ input: child.stdout })
        stream.on('line', (line) => {
          try {
            const event = JSON.parse(line)
            if (event.model === 'v3_unlabelled') final = event
            else if (Number.isInteger(event.done) && event.done <= event.total) update(event)
            else stop()
          } catch {
            stop()
          }
        })
        child.once('error', reject)
        child.once('close', (code) => (code === 0 && final ? resolve() : reject(new Error('scan'))))
        child.stdin.on('error', stop)
        child.stdin.end(data)
      })
      return final
    } finally {
      signal.removeEventListener('abort', stop)
    }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
