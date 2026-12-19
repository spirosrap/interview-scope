import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import prompt from './astraPairPrompt.json' with { type: 'json' }
import { responseUsage } from './astra.mjs'
import { personalize, shifted, decision } from './src/astraV3.ts'

const exec = promisify(execFile)
const binary = '/opt/homebrew/bin/ffmpeg'
const text = { type: 'string' }
const fields = { quoteA: text, quoteB: text, explanation: text, weightA: { type: 'integer' },
  pick: { type: 'string', enum: ['A', 'B'] } }

export function pairRequest(file_id, { lang, focus, ref, spans }) {
  const labels = ['Reference marked false', 'Reference marked true']
  if (ref === 1) labels.reverse()
  const windows = lang + ' language. Focus on ' + focus + '. ' +
    [...labels, 'A','B'].map((l,i) => l + ' — Window ' + spans[i].join(' to ') + ' seconds.').join('\n')
  return {
    model: 'gpt-6.3-astra', store: false, reasoning: { effort: 'high' }, max_output_tokens: 16384,
    instructions: prompt.join(' '),
    input: [{ role: 'user', content: [
      { type: 'input_video_reference', execution: 'server', file_id },
      { type: 'input_text', text: windows },
    ] }],
    text: { format: { type:'json_schema', name:'compare_claims', strict:true,
      schema: { type:'object', properties:fields, required:Object.keys(fields), additionalProperties:false } } },
    tools: [{ type: 'video_read', execution: 'server' }],
  }
}

export function validateSelection({ windows, focus, lang, ref }) {
  if (!['left','right','sole player'].includes(focus) || !['Greek','English','Spanish','French','Portuguese','German'].includes(lang)
    || ![0,1].includes(ref) || !Array.isArray(windows) || windows.length !== 4
    || windows.some((w, i) => !Array.isArray(w) || w.length !== 2 || !w.every(Number.isFinite)
      || w[0] < 0 || w[1] > 300 || w[1]-w[0] < 0.6 - 1e-6 || w[1]-w[0] > 30
      || (i && w[0] < windows[i-1][1]))) throw Error('Invalid comparison')
}

export async function montage(source, windows, dest, signal) {
  let time = 0
  const inputs = [], filters = [], parts = [], spans = []
  for (const [i,[a,b]] of windows.entries()) {
    const count = Math.round((b-a)*30)
    inputs.push('-ss', String(a), '-t', String(b-a), '-protocol_whitelist','file,pipe',
      '-format_whitelist','mov,matroska,webm','-i',source)
    spans.push([+time.toFixed(3), +(time + count/30).toFixed(3)])
    time += count/30 + 1
    if (i) {
      filters.push(`color=c=black:s=640x360:r=30:d=1,setsar=1[blk${i}]`,
        `anullsrc=r=48000:cl=stereo:d=1[sil${i}]`)
      parts.push(`[blk${i}][sil${i}]`)
    }
    filters.push(`[${i}:v]setpts=PTS-STARTPTS,fps=30,scale=640:360:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=640:360:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=0.2,trim=end_frame=${count},setpts=PTS-STARTPTS[v${i}]`,
      `[${i}:a]asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=end_sample=${count*1600},asetpts=PTS-STARTPTS[a${i}]`)
    parts.push(`[v${i}][a${i}]`)
  }
  filters.push(parts.join('')+'concat=n=7:v=1:a=1[v][a]')
  await exec(binary, ['-nostdin','-v','error',...inputs,'-filter_complex_threads','2','-filter_complex',
    filters.join(';'),'-map','[v]','-map','[a]','-map_metadata','-1','-threads','2','-c:v','libx264',
    '-preset','veryfast','-crf','17','-c:a','aac','-b:a','128k','-movflags','+faststart',dest],
    {signal,timeout:90000})
  const {stdout} = await exec(binary, ['-nostdin','-v','error','-i',dest,'-vn','-ac','1','-ar','16000','-f','f32le','-'],
    { signal, encoding:'buffer', maxBuffer:9000000, timeout:20000 })
  if (Math.abs(stdout.length/64000 - spans[3][1]) > .06) throw Error('Incomplete video')
  return {spans, audio: new Float32Array(stdout.buffer, stdout.byteOffset, stdout.length/4)}
}

export function checkReads(output, spans) {
  const calls = output.filter(x => x.type === 'video_read_call')
  const reads = output.filter(x => x.type === 'video_read_call_output').map((x,i) => {
    const meta = calls.find(c => c.call_id && c.call_id === x.call_id) ?? calls[i]
    const a = x.output?.audio
    return { frames:x.output?.frames, audio:a && {
      start_seconds:a.start_seconds ?? meta?.start_seconds,
      end_seconds:a.end_seconds ?? meta?.end_seconds,
    } }
  })
  return spans.every(([a,b]) => {
    let through = a
    const audio = reads.map(x=>x?.audio).filter(Boolean).sort((x,y)=>x.start_seconds-y.start_seconds)
    for (const clip of audio)
      if (Number.isFinite(clip.end_seconds) && clip.start_seconds <= through + 0.075) through = Math.max(through, clip.end_seconds)
    return through >= b - 0.075 && reads.some(x => x?.frames?.some(f =>
      f.timestamp_seconds >= a - 0.035 && f.timestamp_seconds < b))
  })
}

async function review(bytes, params, signal, request) {
  const url = 'https://api.openai.com/v1/'
  async function post(path, body, json=false) {
    const response = await request(url+path, {method:'POST', signal, redirect:'error', body,
      headers: json ? {'Content-Type':'application/json'} : {}})
    if (!response.ok) throw Error('api_'+response.status)
    return response.json()
  }
  const form = new FormData()
  form.set('purpose','user_data')
  form.set('file',new Blob([bytes],{type:'video/mp4'}),'comparison.mp4')
  form.set('expires_after[anchor]','created_at')
  form.set('expires_after[seconds]','3600')
  const id = (await post('files',form)).id
  if (!id) throw Error('Missing upload')
  const result = {}
  try {
    const res = await post('responses',JSON.stringify(pairRequest(id,params)),true)
    const usage = responseUsage(res,'high')
    if (res.status !== 'completed' || usage?.effort !== 'high' || !checkReads(res.output,params.spans))
      throw Error('Incomplete review')
    const raw = res.output.flatMap(x=>x.content??[]).find(c=>c.type==='output_text')
    const {weightA,quoteA,quoteB,explanation} = JSON.parse(raw.text)
    if (!quoteA.trim() || !quoteB.trim()) throw Error('Missing quote')
    Object.assign(result,{high:shifted(weightA,0),quoteA,quoteB,explanation,usage})
  } finally {
    try {
      const reply = await request(url+'files/'+encodeURIComponent(id), {
        method:'DELETE', redirect:'error', signal:AbortSignal.timeout(15000) })
      result.deleted = reply.ok && (await reply.json()).deleted === true
    } catch { result.deleted = false }
  }
  return result
}

export async function compare(key, bytes, selection, signal, request=fetch) {
  validateSelection(selection)
  const {windows, ...params} = selection
  const send = (url, options) => request(url, {...options, headers: {
    ...options.headers, Authorization:'Bearer '+key }})
  const dir = await mkdtemp(join(tmpdir(),'scope-pairs-'))
  try {
    const source = join(dir,'source')
    await writeFile(source,bytes,{mode:0o600})
    const orders = []
    for (const rev of [false,true]) {
      const path = join(dir,rev ? 'ba.mp4' : 'ab.mp4')
      const cuts = rev ? [windows[0],windows[1],windows[3],windows[2]] : windows
      const {spans,audio} = await montage(source,cuts,path,signal)
      const local = personalize(audio,spans,params.ref)
      const response = await review(await readFile(path),{...params,spans},signal,send)
      orders.push({...response,points:local.points,available:local.signals.length>0,
        v3:shifted(response.high,local.points)})
    }
    const result = {orders}
    for (const method of ['high','v3']) result[method] = decision(orders[0][method],orders[1][method])
    return result
  } finally { await rm(dir,{recursive:true,force:true}) }
}
