import test from 'node:test'
import assert from 'node:assert/strict'
import { parseChecks, verify } from '../verify.mjs'
import { makeWav } from '../speech.mjs'
import { repetitions } from '../src/metrics.ts'

const lines = ['Η Αθήνα είναι η πρωτεύουσα της Ελλάδας.']
const base = {
  line: 0,
  claim: lines[0],
  verdict: 'supported',
  explanation: 'test',
  urls: ['https://example.org/source', 'https://example.org/invented'],
}
const response = (claims) => ({
  status: 'completed',
  output: [
    {
      type: 'web_search_call',
      status: 'completed',
      action: {
        sources: [
          { url: 'https://example.org/source?utm_source=openai' },
          { url: 'javascript:alert(1)' },
          { url: 'https://user:priv@example.org/' },
        ],
      },
    },
    { type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ claims }) }] },
  ],
})
test('only traceable sources and real transcript positions appear', () => {
  const result = parseChecks(response([base, { ...base, line: 3 }]), lines, 'el')
  assert.equal(result.length, 1)
  assert.equal(result[0].sources.length, 1)
  assert.equal(result[0].sources[0].title, 'example.org')
  assert.equal(result[0].verdict, 'supported')
})
test('missing or unsafe citations cannot label a claim true or false', () => {
  const result = parseChecks(
    response([
      {
        ...base,
        verdict: 'contradicted',
        urls: ['https://example.org/unknown', 'javascript:alert(1)', 'https://user:priv@example.org/'],
      },
    ]),
    lines,
    'el',
  )
  assert.equal(result[0].verdict, 'unverified')
  assert.equal(result[0].sources.length, 0)
  assert.notEqual(result[0].explanation, base.explanation)
})
test('failed, incomplete and search-free answers do not become evidence', () => {
  assert.throws(() => parseChecks({ ...response([base]), status: 'incomplete' }, lines, 'en'))
  assert.throws(() =>
    parseChecks({ status: 'completed', output: response([base]).output.slice(1) }, lines, 'en'),
  )
})
test('one bounded web search request contains only indexed caption text as user input', async () => {
  let calls = 0
  const result = await verify('fake-key', lines, 'el', AbortSignal.timeout(1000), async (url, args) => {
    calls++
    const req = JSON.parse(args.body)
    assert.equal(req.store, false)
    assert.equal(req.max_tool_calls, 4)
    assert.equal(req.tools[0].type, 'web_search')
    assert.deepEqual(JSON.parse(req.input), [{ line: 0, text: lines[0] }])
    return Response.json(response([base]))
  })
  assert.equal(result[0].claim, lines[0])
  assert.equal(calls, 1)
  await assert.rejects(verify('fake-key', [], 'en', null), /invalid/)
})
test('speech input is mono 16 kHz and Greek repetitions are recognized', () => {
  const data = makeWav(Buffer.alloc(32000))
  assert.equal(data.readUInt32LE(24), 16000)
  assert.equal(data.readUInt16LE(22), 1)
  assert.equal(data.readUInt32LE(40), 32000)
  const hits = repetitions(
    ['Μια', 'στιγμή,', 'μια', 'στιγμή.'].map((text, i) => ({ text, start: i, end: i + 1 })),
  )
  assert.equal(hits[0].quote, 'μια στιγμή')
})
