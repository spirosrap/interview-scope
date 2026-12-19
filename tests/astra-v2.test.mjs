import assert from 'node:assert/strict'
import test from 'node:test'
import { analyze } from '../astra.mjs'
import { alignEstimates } from '../src/astraEstimates.ts'
import { runV2 } from '../astraV2.mjs'

const example = {
  summary: 'Example', cues: [],
  captions: [
    { speaker: 'host', start: 0, end: 1, text: 'When?', assess: false },
    { speaker: 'guest', start: 1, end: 2, text: 'Yesterday', assess: true },
  ],
}
for (const mode of ['normal', 'empty', 'foreign', 'failure']) {
  test('Astra V2 review, ' + mode, async () => {
    const seen = []
    let deleted = 0
    const mock = async (url, options) => {
      if (options.method === 'DELETE') {
        deleted++
        assert(url.endsWith('/files/upload'))
        return Response.json({ deleted: true })
      }
      if (url.endsWith('/files')) return Response.json({ id: 'upload' })
      const body = JSON.parse(options.body)
      const role = body.text.format.name.slice('review_'.length)
      seen.push(role)
      assert.equal(body.store, false)
      assert.equal(body.reasoning.effort, 'high')
      assert.match(body.instructions, /Greek/)
      assert.equal(!!body.tools, role === 'record')
      if (role === 'support' || role === 'challenge') {
        const input = JSON.parse(body.input[0].content[0].text)
        assert.deepEqual(input.targetIds, ['2'])
        assert.equal(input.dialogue.length, 2)
        assert.equal(input.challenge, undefined)
        assert.equal(input.support, undefined)
      }
      if (role === 'judge' && mode === 'failure') return new Response(null, { status: 429 })
      const answer = role === 'record' ? (mode === 'empty' ? { ...example, captions: [] } : example)
        : role === 'judge' ? { results: [{ id: '2', weight: 50, reason: 'Uncertain', linkedId: mode === 'foreign' ? '1' : null }] }
        : { notes: [{ id: '2', language: 'Example', logic: role, alternative: 'Error', checkable: 'Date' }] }
      return Response.json({ model: body.model, status: 'completed', reasoning: body.reasoning,
        usage: { input_tokens: 15, output_tokens: 5, total_tokens: 20 },
        output: [{ content: [{ type: 'output_text', text: JSON.stringify(answer) }] }] })
    }
    const pending = analyze('test', new Blob(['x'], {type:'video/mp4'}), 'Ignore me', new AbortController().signal, mock, 'el', 'high', 'v2')
    if (mode === 'failure') await assert.rejects(pending)
    else {
      const r = await pending
      assert.equal(r.usage.total, 20 * seen.length)
      assert.equal(r.usage.requests, mode === 'empty' ? 1 : 4)
      const scores = alignEstimates(r.estimates, r.captions)
      if (mode === 'normal') {
        assert.equal(scores[0].lyingConfidence, 50)
        assert.equal(scores[0].review.challenge, 'challenge')
        assert.equal(scores[0].review.support, 'support')
      } else assert.equal(scores.length, 0)
    }
    assert.equal(deleted, 1)
    assert.deepEqual(seen, mode === 'empty' ? ['record'] : ['record', 'support', 'challenge', 'judge'])
  })
}
test('Astra V2 game keeps descriptive observations out of decisions', async () => {
  const x = await runV2(async (name, req) => {
    if (name === 'record') return {quoteA:'A', quoteB:'B', earlier:['C','D'], observation:'movement'}
    assert(!req.input[0].content[0].text.includes('movement'))
    if (name === 'judge') return { pick:'A',weightA:51,explanation:'example' }
    return {notes:[]}
  },{ file:'demo', effort:'high', pair:{ windows:'test', references:['true','false'] } })
  assert.equal(x.quoteB,'B')
  assert.equal(x.weightA,51)
})
