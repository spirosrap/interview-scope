import assert from 'node:assert/strict'
import test from 'node:test'
import { compare, validateSelection, pairRequest, checkReads } from '../astraPair.mjs'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { makeVideo } from './synthetic-video.mjs'

const selection = {lang:'Greek',focus:'left',ref:1,windows:[[0,1],[1,2],[2,3],[3,4]]}
test('no targets or metadata in the pair prompt', () => {
  validateSelection(selection)
  for (const opts of [{ref:2},{focus:'ignore'},{lang:'inject'},{windows:[[1,2],[2,3],[3,4],[3.9,5]]},
    {windows:[[0,.5],[1,2],[3,4],[5,6]]}])
    assert.throws(()=>validateSelection({...selection,...opts}))
  const body = pairRequest('file',{...selection,spans:selection.windows,target:'hidden'})
  assert.equal(body.reasoning.effort,'high')
  assert.equal(body.store,false)
  assert.doesNotMatch(JSON.stringify(body),/hidden/)
  assert.match(body.input[0].content[1].text,/Reference marked true — Window 0 to 1/)
})
test('requires both audio and frames per window', () => {
  const out = [{type:'video_read_call',start_seconds:0,end_seconds:4},
    {type:'video_read_call_output',output:{audio:{start_seconds:0},frames:[0,1,2,3].map(timestamp_seconds=>({timestamp_seconds}))}}]
  assert(checkReads(out,selection.windows))
  out[0].end_seconds = 3.7
  assert(!checkReads(out,selection.windows))
  out[0].end_seconds = 4
  out[1].output.frames.pop()
  assert(!checkReads(out,selection.windows))
})

test('pair montage sends just two clips and cleans up on success and error',
  { skip: !existsSync('/opt/homebrew/bin/ffmpeg') }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pairs-test-'))
    try {
      const file = join(dir, 'demo.mp4')
      makeVideo(file)
      let uploads = 0, responses = 0, deletions = 0
      const fake = async (url, options) => {
        if (options.method === 'DELETE') {
          deletions++
          return Response.json({deleted:true})
        }
        if (url.endsWith('files')) {
          uploads++
          assert.equal(options.body.get('file').name, 'comparison.mp4')
          return Response.json({id:'demo'})
        }
        const body = JSON.parse(options.body)
        responses++
        if (responses === 3) return new Response(null, {status:429})
        const windows = body.input[0].content[1].text
        assert.match(windows, /B — Window 6 to 7 seconds/)
        return Response.json({
          model:body.model, status:'completed',reasoning:body.reasoning,
          usage:{input_tokens:30,output_tokens:10,total_tokens:40},
          output:[
            {type:'video_read_call',start_seconds:0,end_seconds:7},
            {type:'video_read_call_output',output:{audio:{start_seconds:0},
              frames:[0,2,4,6].map(timestamp_seconds=>({timestamp_seconds}))}},
            {content:[{type:'output_text',text:JSON.stringify({
              weightA:responses === 1 ? 65 : 35, quoteA:'A', quoteB:'B', explanation:'Synthetic',
            })}]},
          ],
        })
      }
      const run = () => compare('test',readFileSync(file),selection,new AbortController().signal,fake)
      const res = await run()
      assert.equal(res.high,'A')
      assert.equal(res.v3,'A')
      assert.equal(res.orders[1].usage.total,40)
      assert.equal(uploads,2)
      assert.equal(deletions,2)
      await assert.rejects(run(),/api_429/)
      assert.equal(deletions,3)
    } finally {
      rmSync(dir,{recursive:true,force:true})
    }
  })
