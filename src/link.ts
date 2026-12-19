// Parse the same small set of URLs in the browser and on the local server.
// Never pass a pasted URL or its query string to a subprocess.
export function seconds(value: string) {
  const s = value.trim()
  if (!/^(?:\d{1,6}|(?:\d{1,3}:)?\d{1,3}:[0-5]\d)$/.test(s)) return NaN
  const parts = s.split(':').map(Number)
  if (parts.length === 3 && parts[1] > 59) return NaN
  return parts.reduce((a, b) => 60 * a + b, 0)
}
export function clockText(s: number) {
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + pad((s / 60) % 60) + ':' + pad(s % 60)
}
function shareTime(text: string) {
  if (!text) return 0
  if (Number.isFinite(seconds(text))) return seconds(text)
  const parts = text.match(/^(?:(\d{1,3})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s)?$/i)
  return parts ? Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0) : 0
}
export function parseLink(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 4096) return null
  const value = raw.trim()
  if (!value || /[\s\\]/.test(value)) return null
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value)
  } catch {
    return null
  }
  if (url.username || url.password || url.port || !['http:', 'https:'].includes(url.protocol)) return null
  const name = url.hostname.replace(/^www\./, '')
  const path = url.pathname.replace(/\/$/, '')
  if (/^(?:mobile\.)?(?:x|twitter)\.com$/.test(name)) {
    const match = path.match(
      /^\/(?:[A-Za-z0-9_]{1,15}|i\/web)\/status(?:es)?\/(\d{1,20})(?:\/video\/([1-4]))?$/,
    )
    if (!match) return null
    const item = Number(match[2] || 1)
    return { site: 'X', url: 'https://x.com/i/status/' + match[1], item, start: 0 }
  }
  let id
  if (name === 'youtu.be') id = path.slice(1)
  if (['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(name))
    id =
      path === '/watch'
        ? url.searchParams.get('v')
        : path.match(/^\/(?:shorts|live|embed|v)\/([^/]+)$/)?.[1]
  if (!id || !/^[\w-]{11}$/.test(id)) return null
  const start = shareTime(
    url.searchParams.get('t') ||
      url.searchParams.get('start') ||
      url.searchParams.get('time_continue') ||
      new URLSearchParams(url.hash.slice(1)).get('t') ||
      '',
  )
  return { site: 'YouTube', url: 'https://www.youtube.com/watch?v=' + id, item: 1, start }
}
export type Source = { site: string; url: string; start: number; total: number | null; title: string }
