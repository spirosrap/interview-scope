import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { speechWorker } from '../rank-worker.mjs'

const installed = existsSync('.local/speech-model/params.npz')
function fixture(count) {
  const captions = [],
    pitch = [],
    level = []
  for (let i = 0; i < count; i++) {
    captions.push({
      start: i,
      end: i + 1,
      text: i % 2 ? 'Μια δοκιμή' : 'Σήμερα έχουμε πολύ ωραίο καιρό.',
    })
    for (let j = 0; j < 50; j++) {
      pitch.push(j < i ? 0 : 110 + 13 * i + (j % 9))
      level.push(-30 + (j % 4))
    }
  }
  return { pitch, level, captions }
}

test(
  'Ranking excludes unusable and overlapping segments and withholds missing choices',
  { skip: !installed },
  async (t) => {
    const worker = speechWorker()
    t.after(() => worker.close())
    assert(await worker.start())
    const run = (data) => worker.score(data, AbortSignal.timeout(8000))
    const silence = fixture(7)
    silence.pitch.fill(0)
    const empty = await run(silence)
    assert.deepEqual(empty, { model: 'v7_size', windows: [], rounds: [] })
    const data = fixture(6)
    data.captions[1].start = 0.4
    const short = await run(data)
    assert.equal(short.windows.length, 5)
    assert.deepEqual(short.rounds, [])
    assert(!JSON.stringify(short).includes('δοκιμή'))
    assert.equal((await run({ pitch: [0], level: [], captions: [] })).error, 'invalid')
    assert.equal((await run(null)).error, 'invalid')
  },
)

test(
  'Ranking calculates key-free and conditional shares, preserves order and rejects reused statements',
  { skip: !installed },
  async (t) => {
    const worker = speechWorker()
    t.after(() => worker.close())
    const run = (data) => worker.score(data, AbortSignal.timeout(8000))
    const data = fixture(9)
    const auto = await run(data)
    assert.equal(auto.rounds.length, 2)
    for (const r of auto.rounds) {
      assert.equal(r.shares.v7_size.length, 1)
      for (const rows of Object.values(r.shares)) {
        for (const row of rows) {
          assert.equal(row.length, 3)
          assert(row.every((n) => Number.isFinite(n) && n > 0 && n < 1))
          assert(Math.abs(row.reduce((a, b) => a + b) - 1) < 1e-10)
        }
      }
      for (const method of ['v7', 'v5']) {
        assert.equal(r.shares[method].length, 3)
        assert.notDeepEqual(r.shares[method][0], r.shares[method][1])
      }
    }
    const manual = await run({ ...data, selection: [0, 1, 2, 6, 7, 8] })
    assert.deepEqual(manual.rounds, [auto.rounds[1]])
    for (const selection of [
      [0, 1, 2, 2, 3, 4],
      [1, 2, 3, 0, 4, 5],
      [0, 1, 2, 3, 4, 9],
      [0, 1],
    ]) {
      assert.equal((await run({ ...data, selection })).error, 'invalid')
    }
    const controller = new AbortController()
    controller.abort()
    await assert.rejects(worker.score(data, controller.signal), { name: 'AbortError' })
    assert.deepEqual(await run(data), auto)
  },
)

test(
  'V7 length reproduces the original formula and ignores pitch and wording',
  { skip: !installed },
  async (t) => {
    const worker = speechWorker()
    t.after(() => worker.close())
    const run = (data) => worker.score(data, AbortSignal.timeout(8000))
    const data = fixture(6)
    const actual = await run(data)
    assert.equal(actual.model, 'v7_size')
    assert.deepEqual(
      actual.windows.map((w) => w.words),
      [5, 2, 5, 2, 5, 2],
    )
    // Original v7.Formula(..., SPEECH) for one-second statements, these word counts.
    const golden = [0.3475171804582975, 0.30496563908340496, 0.3475171804582975]
    const base = actual.rounds[0].shares.v7_size[0]
    golden.forEach((x, i) => assert(Math.abs(base[i] - x) < 1e-10))
    data.pitch.fill(195)
    data.captions[3].text = 'Other wording.'
    const edited = await run(data)
    assert.deepEqual(edited.rounds[0].shares.v7_size[0], base)
    assert.notDeepEqual(edited.rounds[0].shares.v7, actual.rounds[0].shares.v7)
    data.captions[3].text += ' Another word.'
    assert.notDeepEqual((await run(data)).rounds[0].shares.v7_size[0], base)
  },
)

test(
  'Skip incomplete and uncountable statements even when selected manually',
  { skip: !installed },
  async (t) => {
    const worker = speechWorker()
    t.after(() => worker.close())
    const run = (data) => worker.score(data, AbortSignal.timeout(8000))
    const data = fixture(8)
    data.captions[0].text = '…'
    data.captions[7].end = 16
    const out = await run(data)
    assert.equal(out.windows.length, 8)
    assert.equal(out.windows[0].words, null)
    assert.equal(out.windows[7].words, null)
    assert.deepEqual(out.rounds[0].indices, [1, 2, 3, 4, 5, 6])
    assert.equal((await run({ ...data, selection: [0, 1, 2, 3, 4, 5] })).error, 'invalid')
    assert.equal((await run({ ...data, selection: [1, 2, 3, 4, 5, 7] })).error, 'invalid')
  },
)
