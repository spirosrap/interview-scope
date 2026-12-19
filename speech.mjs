import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
const run = promisify(execFile)
const cli = '.local/build/bin/whisper-cli'
const model = '.local/ggml-large-v3-turbo-q5_0.bin'
export const hasWhisper = existsSync(cli) && existsSync(model)

export function makeWav(samples) {
  const h = Buffer.alloc(44)
  h.write('RIFF')
  h.writeUInt32LE(samples.length + 36, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(16000, 24)
  h.writeUInt32LE(32000, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(samples.length, 40)
  return Buffer.concat([h, samples])
}

export async function transcribe(samples, language, signal) {
  if (!['auto', 'en', 'el'].includes(language) || samples.length % 2 || !samples.length)
    throw Error('invalid')
  const dir = await mkdtemp(join(tmpdir(), 'interview-scope-'))
  try {
    const path = join(dir, 'speech')
    await writeFile(path + '.wav', makeWav(samples), { mode: 0o600 })
    await run(
      cli,
      ['-m', model, '-l', language, '-ml', '1', '-sow', '-oj', '-of', path, '-f', path + '.wav', '-np'],
      {
        signal,
        timeout: 240000,
        env: { PATH: '/usr/bin:/bin', HOME: process.env.HOME, TMPDIR: tmpdir() },
      },
    )
    const result = JSON.parse(await readFile(path + '.json', 'utf8'))
    const duration = samples.length / 32000
    const words = result.transcription
      .map(({ offsets, text }) => ({
        start: Math.max(0, offsets.from / 1000),
        end: Math.min(duration, offsets.to / 1000),
        text: text.trim(),
      }))
      .filter((w) => w.text && w.start < duration && w.end >= w.start)
    return { language: result.result.language, words }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
