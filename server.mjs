import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import sirv from 'sirv'
import { compare } from './astraPair.mjs'
import { analyze } from './astra.mjs'
import { defaultEffort, isEffort } from './src/astraUsage.ts'
import { verify } from './verify.mjs'
import { getClip, linksReady } from './links.mjs'
import { behaviorReady, behaviorScan } from './behavior-worker.mjs'
import { speechWorker } from './rank-worker.mjs'
import { hasWhisper, transcribe } from './speech.mjs'

if (existsSync('.env')) process.loadEnvFile()
const port = Number(process.env.PORT || 5173)
const prod = process.argv.includes('--production')
const key = process.env.OPENAI_API_KEY
const webRoot = prod ? 'dist/ui' : 'public'
const devServer = prod
  ? null
  : await (await import('vite')).createServer({
      server: { middlewareMode: true, hmr: { host: '127.0.0.1', port: port + 1 } },
      worker: { format: 'es' },
    })
const web = devServer?.middlewares ?? sirv(webRoot, { single: true })
const speechModel = speechWorker()
void speechModel.start()
const routes = {
  '/api/behavior': ['behavior', 101 * 1024 * 1024, ['application/octet-stream']],
  '/api/rank': ['rank', 512 * 1024, ['application/json']],
  '/api/link': ['link', 8192, ['application/json']],
  '/api/pair': ['pair', 100 * 1024 * 1024, ['video/mp4', 'video/webm']],
  '/api/analyze': ['astra', 100 * 1024 * 1024, ['video/mp4', 'video/webm']],
  '/api/speech': ['speech', 32000 * 301, ['application/octet-stream']],
  '/api/check': ['check', 128 * 1024, ['application/json']],
}
const busy = new Map()
const server = createServer(async (req, res) => {
  const send = (status, object) => {
    if (res.destroyed) return
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(object))
  }
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (!['localhost:' + port, '127.0.0.1:' + port].includes(req.headers.host))
    return send(403, { error: 'localhost' })
  if (!req.url.startsWith('/api/')) {
    if (prod)
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'",
      )
    return web(req, res)
  }
  if (req.url === '/api/status')
    return send(200, {
      astra: !!key,
      pair: !!key && existsSync('/opt/homebrew/bin/ffmpeg'),
      behavior: behaviorReady(),
      ranking: (await speechModel.start()) ? 'v7_size' : null,
      links: linksReady,
      whisper: hasWhisper,
      offline: existsSync(webRoot + '/speech/vosk.tar.gz'),
    })
  const route = routes[req.url]
  if (!route || req.method !== 'POST') return send(404, { error: 'unknown' })
  const [name, limit, types] = route
  if (req.headers.origin !== 'http://' + req.headers.host || req.headers['x-scope'] !== name)
    return send(403, { error: 'origin' })
  if (['check', 'astra', 'pair'].includes(name) && !key) return send(503, { error: 'key' })
  const version = req.headers['x-astra-version'] ?? 'standard'
  if (name === 'astra' && !['standard', 'v2'].includes(version))
    return send(400, { error: 'Invalid Astra version' })
  const effort = req.headers['x-astra-effort'] ?? defaultEffort
  if (name === 'astra' && !isEffort(effort)) return send(400, { error: 'Invalid reasoning effort' })
  if (busy.has(name)) return send(429, { error: 'busy' })
  const type = req.headers['content-type']
  if (!types.includes(type)) return send(415, { error: 'type' })
  if (!(Number(req.headers['content-length']) <= limit)) return send(413, { error: 'size' })
  const controller = new AbortController()
  busy.set(name, controller)
  res.on('close', () => controller.abort())
  const signal = AbortSignal.any([
    controller.signal,
    AbortSignal.timeout(name === 'check' ? 120000 : (name === 'pair' || name === 'astra' && version === 'v2') ? 900000 : 300000),
  ])
  try {
    const data = []
    for await (const chunk of req) data.push(chunk)
    signal.throwIfAborted()
    const lang = req.headers['x-ui'] === 'el' ? 'el' : 'en'
    if (name === 'behavior') {
      res.writeHead(200, {'Content-Type':'application/x-ndjson','Cache-Control':'no-store'})
      const emit=event=>{ if(!res.destroyed) res.write(JSON.stringify(event)+'\n') }
      try {
        emit(await behaviorScan(Buffer.concat(data),signal,emit))
      } catch {
        emit({error:'behavior'})
      }
      return res.end()
    }
    if (name === 'rank') {
      const payload = JSON.parse(Buffer.concat(data).toString('utf8'))
      const result = await speechModel.score(payload, signal)
      return send(result.error === 'invalid' ? 400 : result.error ? 503 : 200, result)
    }
    if (name === 'link') {
      const { data: bytes, source } = await getClip(
        JSON.parse(Buffer.concat(data).toString('utf8')),
        signal,
      )
      signal.throwIfAborted()
      res.writeHead(200, {
        'Content-Type': 'video/mp4',
        'Content-Length': bytes.length,
        'Cache-Control': 'no-store',
        'X-Source': encodeURIComponent(JSON.stringify(source)),
      })
      return res.end(bytes)
    }
    if (name === 'pair') {
      const options = JSON.parse(req.headers['x-selection'] || 'null')
      return send(200, await compare(key, Buffer.concat(data), options, signal))
    }
    if (name === 'speech')
      return send(200, await transcribe(Buffer.concat(data), req.headers['x-language'], signal))
    if (name === 'check') {
      const { lines } = JSON.parse(Buffer.concat(data).toString('utf8'))
      const claims = await verify(key, lines, lang, signal)
      return send(200, { claims, checkedAt: new Date().toISOString() })
    }
    const question = decodeURIComponent(req.headers['x-question'] || '').slice(0, 300)
    send(200, await analyze(key, new Blob(data, { type }), question, signal, fetch, lang, effort, version))
  } catch (err) {
    if (name === 'rank')
      return send(err instanceof SyntaxError ? 400 : 503, { error: 'rank' })
    if (name === 'link')
      return send(502, { error: signal.aborted ? 'timeout' : err.linkError || 'unavailable' })
    send(502, { error: err.publicMessage || (/^api_[0-9]+$/.test(err.message) ? err.message : 'failed') })
  } finally {
    busy.delete(name)
  }
})
server.listen(port, '127.0.0.1', () => console.log('Interview Scope  http://127.0.0.1:' + port))
function stop() {
  void devServer?.close()
  speechModel.close()
  for (const job of busy.values()) job.abort()
  server.close()
  server.closeAllConnections()
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
if (process.env.SCOPE_PARENT) {
  const parent = Number(process.env.SCOPE_PARENT)
  setInterval(() => {
    if (process.ppid !== parent) stop()
  }, 3000).unref()
}
