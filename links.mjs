import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseLink } from './src/link.ts'
import archive from './benchmark/clips.json' with { type: 'json' }

const resolver = resolve('.local/link-tools/bin/yt-dlp')
const ffmpeg = '/opt/homebrew/bin/ffmpeg'
const ffprobe = '/opt/homebrew/bin/ffprobe'
export const linksReady = [resolver, ffmpeg, ffprobe, '/opt/homebrew/bin/deno'].every((f) =>
  existsSync(f),
)
const limit = 100 * 1024 * 1024
const fail = (code) => {
  throw Object.assign(Error(code), { linkError: code })
}
export function validateRequest(input) {
  // Only curated IDs can request fractional cuts and the fixed news banner crop.
  // Pasted links retain the regular integer-second contract.
  if (input?.archiveId !== undefined) {
    const entry = archive.find((c) => c.id === input.archiveId)
    if (!entry || Object.keys(input).length !== 1) fail('bad_link')
    const link = parseLink('https://www.youtube.com/watch?v=' + entry.video)
    if (!link || link.site !== 'YouTube') fail('bad_link')
    const { startMs, endMs } = entry
    if (
      !Number.isSafeInteger(startMs) ||
      !Number.isSafeInteger(endMs) ||
      startMs < 0 ||
      startMs > 999999000 ||
      endMs - startMs < 1000 ||
      endMs - startMs > 300000
    )
      fail('bad_range')
    return {
      ...link,
      start: startMs / 1000,
      length: (endMs - startMs) / 1000,
      removeBanner: entry.removeBanner === true,
    }
  }
  const link = parseLink(input?.url)
  const { start, length } = input || {}
  if (!link) fail('bad_link')
  if (
    !Number.isInteger(start) ||
    start < 0 ||
    start > 999999 ||
    !Number.isInteger(length) ||
    length < 1 ||
    length > 300
  )
    fail('bad_range')
  return { ...link, start, length }
}

// The resolver runs without user configs, cookies, API keys or shell interpolation.
// Wait for close before removing the private job directory, including on cancellation.
function run(bin, args, dir, signal, code) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, {
      cwd: dir,
      detached: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      env: {
        PATH: '/opt/homebrew/bin:/usr/bin:/bin',
        HOME: dir,
        TMPDIR: dir,
        LANG: 'en_US.UTF-8',
        PYTHONUTF8: '1',
        PYTHONDONTWRITEBYTECODE: '1',
      },
    })
    const kill = () => {
      if (proc.pid)
        try {
          process.kill(-proc.pid, 'SIGKILL')
        } catch {}
    }
    signal.addEventListener('abort', kill, { once: true })
    let size = 0
    const chunks = []
    proc.stdout.on('data', (chunk) => {
      size += chunk.length
      if (size > 16 * 1024 * 1024) kill()
      else chunks.push(chunk)
    })
    proc.on('error', () => reject(Object.assign(Error('tools'), { linkError: 'tools' })))
    proc.on('close', (status) => {
      signal.removeEventListener('abort', kill)
      if (signal.aborted) return reject(signal.reason)
      if (status !== 0) return reject(Object.assign(Error(code), { linkError: code }))
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
  })
}

export function pickStreams(info, site) {
  const youtube = site === 'YouTube'
  if (info.is_live || ['is_live', 'is_upcoming', 'post_live'].includes(info.live_status)) fail('live')
  const allowed = (info.formats || []).filter((f) => {
    if (f.protocol !== 'https' || f.has_drm || !f.url) return false
    let u
    try {
      u = new URL(f.url)
    } catch {
      return false
    }
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return false
    return youtube ? u.hostname.endsWith('.googlevideo.com') : u.hostname === 'video.twimg.com'
  })
  const videos = allowed.filter(
    (f) =>
      f.vcodec !== 'none' &&
      f.height > 0 &&
      f.width > 0 &&
      Math.max(f.width, f.height) <= 2160 &&
      Math.min(f.width, f.height) <= 1080 &&
      ['mp4', 'webm'].includes(f.ext),
  )
  const rank = (f) =>
    Math.min(Math.min(f.width, f.height), 720) * 10 -
    Math.max(0, Math.min(f.width, f.height) - 720) +
    (/^avc/.test(f.vcodec) ? 3 : 0) +
    (f.acodec !== 'none' ? 1 : 0)
  const video = videos.sort((a, b) => rank(b) - rank(a))[0]
  if (!video) fail('unavailable')
  if (video.acodec !== 'none') return [video]
  const audio = allowed.filter(
    (f) =>
      f.vcodec === 'none' &&
      f.acodec !== 'none' &&
      ['m4a', 'webm', 'mp4'].includes(f.ext) &&
      !String(f.format_note || '')
        .toLowerCase()
        .includes('descriptive'),
  )
  const score = (f) =>
    (f.language_preference ?? -1) * 1000 + (f.ext === 'm4a' ? 300 : 0) + Math.min(160, f.abr || 0)
  audio.sort((a, b) => score(b) - score(a))
  if (!audio.length) fail('unavailable')
  return [video, audio[0]]
}

export function streamInputs(streams, clip) {
  return streams.flatMap((f) => {
    const ua = f.http_headers?.['User-Agent']
    return [
      '-ss',
      String(clip.start),
      '-rw_timeout',
      '20000000',
      '-protocol_whitelist',
      'https,tls,tcp',
      // A newly listed public YouTube stream can briefly return 403. FFmpeg
      // resets its HTTP options after each input, including separate audio.
      ...(clip.site === 'YouTube'
        ? [
            // Keep range reads bounded even on long recordings.
            '-request_size', String(4 * 1024 * 1024),
            '-reconnect', '1',
            '-reconnect_on_network_error', '1',
            '-reconnect_on_http_error', '403,502,503,504',
            '-reconnect_max_retries', '3',
            '-reconnect_delay_max', '3',
          ]
        : []),
      ...(ua && !/[\r\n]/.test(ua) ? ['-user_agent', ua] : []),
      '-i',
      f.url,
    ]
  })
}

export async function getClip(body, signal) {
  const clip = validateRequest(body)
  if (!linksReady) fail('tools')
  const dir = await mkdtemp(join(tmpdir(), 'scope-link-'))
  try {
    const meta = JSON.parse(
      await run(
        resolver,
        [
          '--ignore-config',
          '--no-update',
          '--no-cache-dir',
          '--no-plugin-dirs',
          '--no-remote-components',
          '--no-playlist',
          '--playlist-items',
          String(clip.item),
          '--use-extractors',
          'Youtube,Twitter',
          '--socket-timeout',
          '12',
          '--retries',
          '1',
          '--extractor-retries',
          '1',
          '--simulate',
          '-J',
          '--',
          clip.url,
        ],
        dir,
        signal,
        'unavailable',
      ),
    )
    const info = meta.entries?.[0] ?? meta
    if (!info || (clip.item > 1 && !meta.entries)) fail('unavailable')
    const streams = pickStreams(info, clip.site)
    const total = Number.isFinite(info.duration) && info.duration > 0 ? info.duration : null
    if (total && clip.start >= total) fail('range_end')
    // Bound the decoded section, dimensions, bitrate and file size. No full-length input file.
    const file = join(dir, 'clip.mp4')
    await run(
      ffmpeg,
      [
        '-nostdin',
        '-loglevel',
        'error',
        ...streamInputs(streams, clip),
        '-map',
        '0:v:0',
        '-map',
        streams.length - 1 + ':a:0?',
        '-map_metadata',
        '-1',
        '-map_chapters',
        '-1',
        '-t',
        String(clip.length === 300 ? 299.92 : clip.length),
        '-vf',
        (clip.removeBanner ? 'crop=iw:trunc(ih*0.72/2)*2:0:0,' : '') +
          "scale=w='min(iw,1440)':h='min(ih,1440)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-fpsmax',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-threads',
        '4',
        '-crf',
        '20',
        '-maxrate',
        '2200k',
        '-bufsize',
        '4400k',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-ac',
        '2',
        '-movflags',
        '+faststart',
        '-fs',
        String(limit),
        file,
      ],
      dir,
      signal,
      'stream',
    )
    const details = JSON.parse(
      await run(
        ffprobe,
        ['-v', 'error', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', file],
        dir,
        signal,
        'stream',
      ),
    )
    const duration = Number(details.format?.duration)
    if (!details.streams?.some((s) => s.codec_type === 'video') || !(duration > 0 && duration <= 300))
      fail('stream')
    if ((await stat(file)).size >= limit) fail('size')
    const expected = Math.min(clip.length, total ? total - clip.start : clip.length)
    if (total && duration + Math.max(1.5, expected * 0.02) < expected) fail('incomplete')
    const title = String(info.title || clip.site)
      .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const url =
      clip.url +
      (clip.site === 'YouTube' && clip.start
        ? '&t=' + Math.floor(clip.start) + 's'
        : clip.item > 1
          ? '/video/' + clip.item
          : '')
    const source = {
      site: clip.site,
      url,
      start: clip.start,
      total,
      title: Array.from(title).slice(0, 140).join(''),
    }
    return { source, data: await readFile(file, { signal }) }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
