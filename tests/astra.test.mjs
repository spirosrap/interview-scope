import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../astra.mjs'

for (const fails of [false, true]) {
  test(
    'Astra uses hosted video and requests deletion on ' + (fails ? 'failure' : 'success'),
    async () => {
      const calls = []
      const expected = { summary: 'Example', cues: [], captions: [], estimates: [] }
      const mock = async (url, options) => {
        const { method, body } = options
        calls.push([url, method])
        if (method === 'DELETE') return Response.json({ deleted: true })
        if (url.endsWith('/files')) {
          assert.equal(body.get('purpose'), 'user_data')
          assert.equal(body.get('expires_after[seconds]'), '3600')
          return Response.json({ id: 'file-123' })
        }
        const data = JSON.parse(body)
        assert.equal(data.input[0].content[0].file_id, 'file-123')
        assert.equal(data.tools[0].type, 'video_read')
        assert.equal(data.model, 'gpt-6.3-astra')
        assert.equal(data.store, false)
        assert.deepEqual(data.reasoning, { effort: 'medium' })
        const schema = data.text.format.schema
        assert(schema.required.includes('estimates'))
        const item = schema.properties.estimates.items
        assert.deepEqual(item.properties.lyingConfidence, {
          type: 'integer',
          minimum: 0,
          maximum: 100,
        })
        assert.deepEqual(item.properties.basis.enum, ['statement', 'linked'])
        assert(item.required.includes('basis'))
        assert.match(data.instructions, /A second quote is optional/)
        assert.match(data.instructions, /Exactly 50 means/)
        assert.match(data.instructions, /Do not manufacture a difference/)
        assert(item.required.includes('evidenceQuote') && item.required.includes('evidenceTime'))
        assert.match(data.instructions, /lyingConfidence/)
        assert.match(data.instructions, /Never derive a percentage from appearance/)
        if (fails) return new Response(null, { status: 401 })
        return Response.json({
          output: [{ content: [{ type: 'output_text', text: JSON.stringify(expected) }] }],
        })
      }
      const pending = analyze(
        'test',
        new Blob(['test'], { type: 'video/mp4' }),
        'Topic',
        new AbortController().signal,
        mock,
      )
      if (fails) await assert.rejects(pending)
      else assert.deepEqual(await pending, expected)
      assert.deepEqual(calls.at(-1), ['https://api.openai.com/v1/files/file-123', 'DELETE'])
    },
  )
}

test('All five efforts reach the API and only sanitized usage reaches the reviewer', async () => {
  for (const effort of ['low', 'medium', 'high', 'xhigh', 'max']) {
    const mock = async (url, { method, body }) => {
      if (method === 'DELETE') return Response.json({ deleted: true })
      if (url.endsWith('/files')) return Response.json({ id: 'private-file' })
      const data = JSON.parse(body)
      assert.deepEqual(data.reasoning, { effort })
      assert.deepEqual(data.tools, [{ type: 'video_read', execution: 'server' }])
      return Response.json({
        model: 'gpt-6.3-astra',
        reasoning: { effort: 'medium' },
        usage: {
          input_tokens: 190,
          output_tokens: 100,
          total_tokens: 290,
          input_tokens_details: { cached_tokens: 60 },
          output_tokens_details: { reasoning_tokens: 0 },
        },
        output: [
          {
            type: 'video_read_call_output',
            output: { frames: [{}, {}], audio: { data: 'secret' } },
          },
          { type: 'video_read_call_output', output: { frames: [{}] } },
          { type: 'message', content: [{ type: 'output_text', text: '{"captions":[]}' }] },
        ],
      })
    }
    const result = await analyze(
      'test',
      new Blob(['test']),
      '',
      AbortSignal.timeout(3000),
      mock,
      'en',
      effort,
    )
    assert.deepEqual(result, {
      captions: [],
      usage: {
        model: 'gpt-6.3-astra',
        requested: effort,
        effort: 'medium',
        frames: 3,
        audio: true,
        input: 190,
        output: 100,
        total: 290,
        cached: 60,
        reasoning: 0,
      },
    })
  }
})

test('Unknown efforts are rejected before upload', async () => {
  let called = false
  for (const effort of ['none', 'MAX', 'max, low', '__proto__', '', null]) {
    await assert.rejects(
      analyze(
        'test',
        new Blob(),
        '',
        AbortSignal.timeout(1000),
        () => {
          called = true
        },
        'en',
        effort,
      ),
      /Invalid reasoning effort/,
    )
  }
  assert.equal(called, false)
})
