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
      {
        ...captions[0],
        lyingConfidence: p,
        reason: base.reason,
        basis: 'linked',
        evidence: captions[1],
      },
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

test('One clear answer can carry a tentative number, including neutral and boundary values', () => {
  for (const text of ['No.', 'Ναι.', 'Δεν ήμουν εκεί.']) {
    for (const p of [0, 22, 50, 81, 100]) {
      const line = { start: 0, end: 1, text }
      const estimate = {
        quote: text,
        start: 0,
        basis: 'statement',
        lyingConfidence: p,
        reason: 'The answer is unqualified.',
        evidenceTime: null,
        evidenceQuote: '',
      }
      assert.deepEqual(alignEstimates([estimate], [line]), [
        { ...line, lyingConfidence: p, basis: 'statement', reason: estimate.reason },
      ])
    }
  }
})

test('No fallback percentages, invented evidence, or silent downgrades of broken linked quotes', () => {
  const single = { basis: 'statement', evidenceTime: null, evidenceQuote: '' }
  for (const patch of [
    { lyingConfidence: null },
    { lyingConfidence: undefined },
    { lyingConfidence: '63' },
    { lyingConfidence: 101 },
    { reason: '' },
    { basis: 'linked' },
    { basis: 'test' },
    { basis: undefined },
    { evidenceTime: 0 },
    { evidenceQuote: 'Made up' },
    { quote: 'ήξερα' },
  ])
    assert.equal(check({ ...single, ...patch })[0].lyingConfidence, null)
  assert.equal(check({ basis: 'linked', evidenceQuote: 'Made up' })[0].lyingConfidence, null)
  assert.equal(
    alignEstimates(
      [
        { ...base, ...single },
        { ...base, ...single },
      ],
      captions,
    )[0].lyingConfidence,
    null,
  )
  assert.equal(alignEstimates([{ ...base, ...single }], []).length, 0)
})

test('Repeated wording is marked only when two timed answers match different caption spans', () => {
  const lines = [
    { start: 1, end: 2, text: 'Correct.' },
    { start: 5, end: 6, text: 'Correct.' },
  ]
  const linked = {
    ...base,
    basis: 'linked',
    quote: 'Correct.',
    evidenceTime: 5,
    evidenceQuote: 'Correct.',
  }
  const [row] = alignEstimates([linked], lines)
  assert.equal(row.basis, 'repeated')
  assert.equal(row.lyingConfidence, 74)
  assert.equal(row.evidence.start, 5)
  for (const t of [1, 3])
    assert.equal(alignEstimates([{ ...linked, evidenceTime: t }], lines)[0].lyingConfidence, null)
  assert.equal(alignEstimates([linked], [...lines, { ...lines[1] }])[0].lyingConfidence, null)
})
