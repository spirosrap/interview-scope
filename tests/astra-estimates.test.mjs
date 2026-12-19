import test from 'node:test'
import assert from 'node:assert/strict'
import { alignEstimates } from '../src/astraEstimates.ts'

const captions = [
  { start: 1, end: 3, text: 'Δεν το ήξερα.' },
  { start: 4, end: 6, text: 'I already knew about it then.' },
]
const base = {
  start: 1,
  quote: 'δεν το ήξερα',
  lyingConfidence: 74,
  reason: 'The speaker later said they knew.',
  evidenceTime: 4,
  evidenceQuote: 'I already knew about it then',
}
const check = (x) => alignEstimates([{ ...base, ...x }], captions)
test('Astra matches bilingual statements and quotes with an integer percentage, including zero', () => {
  for (const p of [0, 74, 100]) {
    assert.deepEqual(check({ lyingConfidence: p }), [
      { ...captions[0], lyingConfidence: p, reason: base.reason, evidence: captions[1] },
    ])
  }
})
test('Astra suppresses unsupported scores and preserves abstentions', () => {
  for (const patch of [
    { lyingConfidence: null },
    { lyingConfidence: 1.5 },
    { lyingConfidence: 101 },
    { lyingConfidence: -1 },
    { lyingConfidence: '74' },
    { quote: 'ήξερα' },
    { evidenceQuote: 'knew' },
    { evidenceQuote: 'missing' },
    { evidenceTime: 5.5 },
    { evidenceTime: null },
    { evidenceTime: 1, evidenceQuote: base.quote },
    { reason: ' ' },
  ]) {
    const [row] = check(patch)
    assert.equal(row.lyingConfidence, null)
    assert.equal(row.evidence, undefined)
  }
  assert.equal(check({ lyingConfidence: null, reason: 'No admission.' })[0].reason, 'No admission.')
})
test('Astra never guesses the speaker on missing, duplicate or overlapping inputs', () => {
  for (const broken of [
    undefined,
    {},
    [null],
    [{ ...base, start: 2.8 }],
    [{ ...base, quote: 'never said' }],
  ]) {
    assert.deepEqual(alignEstimates(broken, captions), [])
  }
  assert.deepEqual(alignEstimates([base], [...captions, captions[0]]), [])
  assert.equal(
    alignEstimates([base, { ...base, lyingConfidence: 5 }], captions)[0].lyingConfidence,
    null,
  )
  assert.equal(
    alignEstimates([base], [...captions, { start: 2, end: 5, text: 'Other voice' }])[0]
      .lyingConfidence,
    null,
  )
})
