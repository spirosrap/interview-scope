import test from 'node:test'
import assert from 'node:assert/strict'
import { parseLink, seconds, clockText } from '../src/link.ts'
import { validateRequest, pickStreams, streamInputs } from '../links.mjs'
import { browBaseline, browDelta } from '../src/metrics.ts'
const y = 'https://www.youtube.com/watch?v=jNQXAC9IVRw'
const x = 'https://x.com/i/status/1234567890123456789'
test('normalizes public links and keeps the shared start, without sharing tracking parameters', () => {
  for (const url of [
    y + '&t=72s&list=abc',
    'youtu.be/jNQXAC9IVRw?t=1m12s',
    'https://m.youtube.com/shorts/jNQXAC9IVRw#t=72',
    'www.youtube.com/embed/jNQXAC9IVRw?start=72',
  ]) {
    assert.deepEqual(parseLink(url), { url: y, start: 72, site: 'YouTube', item: 1 })
  }
  for (const url of [
    'https://x.com/example_video/status/1234567890123456789?a=a&s=20',
    'http://mobile.twitter.com/i/web/status/1234567890123456789',
    x + '/video/1',
  ])
    assert.equal(parseLink(url).url, x)
  assert.equal(parseLink(x + '/video/3').item, 3)
  assert.equal(parseLink(y + '&t=1h2m3s').start, 3723)
})
test('rejects arbitrary hosts, credentials, unsupported paths, playlists and invalid inputs', () => {
  for (const value of [
    'javascript:alert(1)',
    'file:///private/file',
    'https://x.com.invalid/me/status/123',
    'https://x.com:1234/u/status/1',
    'https://a@x.com/me/status/1',
    'https://youtu.be/123',
    'https://www.youtube.com/playlist?list=123',
    y.replace('youtube.com', 'youtube.com@localhost'),
    x + '/something',
    null,
    {},
    '--exec cmd',
  ])
    assert.equal(parseLink(value), null)
})
test('checks clip boundaries on both sides', () => {
  assert.equal(seconds('1:02:03'), 3723)
  assert.equal(clockText(3723), '1:02:03')
  assert.equal(clockText(72), '01:12')
  for (const bad of ['-1', '0:61', '@', '3:93:00', '3.5']) assert.ok(Number.isNaN(seconds(bad)))
  assert.equal(validateRequest({ url: y, start: 20, length: 300 }).start, 20)
  for (const input of [
    { start: -1, length: 4 },
    { start: 0, length: 301 },
    { start: 10, length: 0 },
    { start: '0', length: 10 },
    { start: 0.1, length: 10 },
  ]) {
    assert.throws(() => validateRequest({ ...input, url: y }), /bad_range/)
  }
})
test('only expected media hosts and non-live, non-DRM streams can reach the clipper', () => {
  const video = {
    url: 'https://r1.googlevideo.com/video',
    height: 720,
    width: 1280,
    vcodec: 'avc1',
    acodec: 'none',
    protocol: 'https',
    ext: 'mp4',
  }
  const audio = { ...video, vcodec: 'none', acodec: 'mp4a', ext: 'm4a' }
  const evil = { ...video, url: 'https://r.googlevideo.com.example.org/file' }
  assert.deepEqual(pickStreams({ formats: [evil, video, audio] }, 'YouTube'), [video, audio])
  assert.throws(() => pickStreams({ formats: [evil, audio] }, 'YouTube'), /unavailable/)
  assert.throws(
    () => pickStreams({ formats: [{ ...video, has_drm: true }, audio] }, 'YouTube'),
    /unavailable/,
  )
  assert.throws(() => pickStreams({ is_live: true, formats: [video, audio] }, 'YouTube'), /live/)
  assert.throws(() => pickStreams({ formats: [video, audio] }, 'X'), /unavailable/)
})
test('retries brief YouTube failures independently for video and audio without losing the seek', () => {
  const video = { url: 'https://r1.googlevideo.com/video' }
  const audio = { url: 'https://r1.googlevideo.com/audio' }
  const clip = validateRequest({ url: y, start: 94, length: 300 })
  const args = streamInputs([video, audio], clip)
  for (const stream of [video, audio]) {
    const input = args.splice(0, args.indexOf('-i') + 2)
    const option = (name) => {
      assert.ok(input.includes(name), name)
      return input[input.indexOf(name) + 1]
    }
    assert.equal(option('-i'), stream.url)
    assert.equal(option('-ss'), '94')
    assert.equal(option('-protocol_whitelist'), 'https,tls,tcp')
    assert.equal(Number(option('-request_size')), 4 * 1024 * 1024)
    assert.equal(option('-reconnect_on_network_error'), '1')
    assert.ok(option('-reconnect_on_http_error').split(',').includes('403'))
    assert.equal(option('-reconnect_max_retries'), '3')
    assert.equal(option('-reconnect_delay_max'), '3')
  }
  assert.equal(args.length, 0)
})
test('keeps X imports separate and rejects multiline user agents', () => {
  const media = {
    url: 'https://video.twimg.com/video.mp4',
    http_headers: { 'User-Agent': 'ignored\r\nX-Extra: ignored' },
  }
  const args = streamInputs([media], validateRequest({ url: x, start: 0, length: 10 }))
  assert.ok(!args.includes('-reconnect_on_http_error'))
  assert.ok(!args.includes('-user_agent'))
  assert.equal(args.at(-1), media.url)
})
test('brow readout is a relative distance with a minimum number of frames', () => {
  const frames = [0.2, 0.25, 0.25, 0.32, 0.23].map((brow) => ({ brow }))
  assert.equal(browBaseline(frames.slice(0, 2)), undefined)
  assert.equal(browDelta(0.3, browBaseline(frames)), 20)
  assert.equal(browDelta(undefined, 0.3), undefined)
})

import { buildReference, signalChange } from '../src/change.ts'

const frame = { tilt: 0, opening: 0.05, brow: 0.28, time: 0 }
const faces = Array(10).fill(frame)
const audio = { pitch: Array(50).fill(175) }
test('no fabricated result when tracking drops, samples are sparse or a metric is invalid', () => {
  const ref = buildReference(faces, audio)
  assert.equal(buildReference(faces.slice(0, 7), audio), undefined)
  assert.equal(signalChange(ref, undefined, 170), undefined)
  assert.equal(signalChange(ref, { ...frame, brow: NaN }, 190), undefined)
  assert.equal(signalChange(undefined, frame, 170), undefined)
})
test('change scale is bounded and keeps unavailable pitch out of the bars', () => {
  const ref = buildReference(faces, audio)
  assert.equal(signalChange(ref, frame, 175).points, 0)
  assert.equal(signalChange(ref, { ...frame, tilt: 12 }, 0).values.length, 3)
  assert.equal(signalChange(ref, frame, 175).values.length, 4)
  assert.equal(signalChange(ref, { ...frame, brow: 1, tilt: 10, opening: 1 }, 360).points, 100)
})

test('an isolated movement or pitch outlier stays visible without moving the typical change score', () => {
  const ref = buildReference(faces, audio)
  for (const [i, patch] of [{ brow: 1 }, { opening: 0.5 }, { tilt: 12 }, {}].entries()) {
    const reading = signalChange(ref, { ...frame, ...patch }, i === 3 ? 350 : 175)
    assert.equal(reading.values[i], 1)
    assert.equal(reading.points, 0)
  }
  for (const hz of [0, undefined, NaN, Infinity, 175]) {
    const reading = signalChange(ref, { ...frame, tilt: 12 }, hz)
    assert.equal(reading.points, hz === 175 ? 0 : undefined)
    assert.equal(signalChange(ref, { ...frame, tilt: 12 }, hz, true).points, 0)
    assert.equal(reading.values[2], 1)
  }
})
test('uses the two middle changes with pitch and the middle facial change without it', () => {
  const ref = buildReference(faces, audio)
  const moved = { ...frame, brow: 0.34, opening: 0.08, tilt: -3 }
  const full = signalChange(ref, moved, 175)
  assert.deepEqual(full.values.map((v) => Math.round(100 * v)), [100, 25, 50, 0])
  assert.equal(full.points, 38)
  for (const hz of [0, NaN]) assert.equal(signalChange(ref, moved, hz).points, undefined)
  for (const hz of [0, 175, 350, NaN]) {
    const facial = signalChange(ref, moved, hz, true)
    assert.equal(facial.points, 50)
    assert.equal(facial.values.length, 3)
  }
  const silent = buildReference(faces, { pitch: Array(7).fill(175) })
  assert.equal(signalChange(silent, moved, 175).points, 50)
})
