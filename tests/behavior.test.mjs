import { test } from 'node:test'
import assert from 'node:assert/strict'
import { behaviorReady, behaviorScan } from '../behavior-worker.mjs'

test('Behavior rejects paths, oversized metadata and unsupported media', async () => {
  for (const input of [
    Buffer.from('file:///video'),
    Buffer.alloc(530000, 65),
    Buffer.from('{}\nplain'),
  ]) {
    await assert.rejects(behaviorScan(input, AbortSignal.timeout(5000), () => {}))
  }
})

test('Behavior cancellation releases the scan', { skip: !behaviorReady() }, async () => {
  const job = new AbortController()
  job.abort()
  await assert.rejects(
    behaviorScan(Buffer.from('{}\n0000ftypvideo'), job.signal, () => {}),
    { name: 'AbortError' },
  )
})

test(
  'Behavior declines a clip with too few voiced captions',
  { skip: !behaviorReady() },
  async () => {
    const body = Buffer.from(
      JSON.stringify({
        captions: [{ start: 0, end: 1, text: 'Σήμερα' }],
        level: Array(50).fill(-30),
        pitch: Array(50).fill(100),
      }) + '\n0000ftypvideo',
    )
    const result = await behaviorScan(body, AbortSignal.timeout(12000), () => {})
    assert.deepEqual(result, { model: 'v3_unlabelled', references: [], statements: [] })
  },
)
