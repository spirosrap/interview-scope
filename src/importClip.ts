import { tr } from './i18n'
import { parseLink, seconds, type Source } from './link'

export const linkErrors: Record<string, string> = {
  bad_link: tr(
    'Paste a public X post or YouTube video link.',
    'Επικολλήστε δημόσια ανάρτηση του X ή σύνδεσμο βίντεο YouTube.',
  ),
  bad_range: tr(
    'Use seconds, mm:ss or h:mm:ss. Length must be 1 second to 5 minutes.',
    'Δώστε δευτερόλεπτα, λλ:δδ ή ω:λλ:δδ. Η διάρκεια πρέπει να είναι από 1 δευτερόλεπτο έως 5 λεπτά.',
  ),
  live: tr(
    'Choose a recorded video. Live streams are unsupported.',
    'Επιλέξτε αποθηκευμένο βίντεο. Οι ζωντανές μεταδόσεις δεν υποστηρίζονται.',
  ),
  unavailable: tr(
    'No accessible video found. Check that the link opens without signing in, or choose a file.',
    'Το βίντεο δεν είναι διαθέσιμο. Ελέγξτε αν ανοίγει χωρίς σύνδεση σε λογαριασμό ή επιλέξτε αρχείο.',
  ),
  stream: tr(
    'Couldn’t load this clip. Retry in a moment. If it still fails, open a local video file.',
    'Το απόσπασμα δεν φορτώθηκε. Δοκιμάστε ξανά σε λίγο. Αν το πρόβλημα επιμένει, ανοίξτε ένα αρχείο βίντεο από τη συσκευή σας.',
  ),
  incomplete: tr(
    'The clip was incomplete. Retry or choose a shorter section.',
    'Το απόσπασμα ήταν ελλιπές. Δοκιμάστε ξανά ή μειώστε τη διάρκεια.',
  ),
  size: tr(
    'Choose a shorter clip to stay below 100 MB.',
    'Μειώστε τη διάρκεια για μέγεθος κάτω από 100 MB.',
  ),
  range_end: tr(
    'Start time is past the end of this video.',
    'Η έναρξη είναι μετά το τέλος του βίντεο.',
  ),
  timeout: tr(
    'Import timed out. Try a shorter clip.',
    'Η εισαγωγή καθυστέρησε. Δοκιμάστε μικρότερο απόσπασμα.',
  ),
  tools: tr(
    'The link importer needs yt-dlp, Deno and FFmpeg.',
    'Η εισαγωγή απαιτεί yt-dlp, Deno και FFmpeg.',
  ),
  busy: tr('Another link is loading. Please wait.', 'Εκτελείται ήδη εισαγωγή. Περιμένετε λίγο.'),
}

export async function importClip(
  url: string,
  offset: string,
  duration: string,
  signal: AbortSignal,
) {
  const link = parseLink(url)
  if (!link) throw Error(linkErrors.bad_link)
  const start = seconds(offset.trim() || '0')
  const length = seconds(duration.trim() || '300')
  if (!(start >= 0 && start <= 999999 && length >= 1 && length <= 300))
    throw Error(linkErrors.bad_range)
  return requestClip(
    { url: link.url + (link.item > 1 ? '/video/' + link.item : ''), start, length },
    signal,
  )
}

export function importArchiveClip(archiveId: string, signal: AbortSignal) {
  return requestClip({ archiveId }, signal)
}

async function requestClip(
  input: { archiveId: string } | { url: string; start: number; length: number },
  signal: AbortSignal,
) {
  const res = await fetch('/api/link', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-Scope': 'link' },
    body: JSON.stringify(input),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw Error(linkErrors[data.error] || linkErrors.unavailable)
  }
  const source = JSON.parse(decodeURIComponent(res.headers.get('X-Source')!)) as Source
  const file = new File([await res.blob()], source.site + '.mp4', { type: 'video/mp4' })
  return { file, source }
}
