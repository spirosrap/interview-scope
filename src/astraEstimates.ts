import type { Caption } from './metrics.ts'

export type AstraEstimate = Caption & {
  lyingConfidence: number | null
  reason: string
  basis?: 'statement' | 'linked' | 'repeated'
  evidence?: Caption
  review?: { support: string; challenge: string; checkable: string; alternative: string }
}

// Match quotes to unique, time-aligned transcript spans. Do not attach an
// ambiguous percentage to a different speaker, or invent a score on a gap.
function normalize(text: string) {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
}
export function alignEstimates(raw: unknown, captions: Caption[]): AstraEstimate[] {
  if (!Array.isArray(raw)) return []
  const spans = captions.map((c) => ({ c, key: ' ' + normalize(c.text) + ' ' }))
  const overlaps = (line: Caption) =>
    captions.some((other) => other !== line && other.start < line.end && other.end > line.start)
  const find = (time: unknown, quote: unknown) => {
    if (typeof time !== 'number' || !Number.isFinite(time) || time < 0 || typeof quote !== 'string')
      return
    const key = normalize(quote)
    if (!key) return
    const matches = spans.filter(
      ({ c, key: text }) => Math.abs(time - c.start) <= 0.5 && text.includes(' ' + key + ' '),
    )
    if (matches.length === 1) return matches[0].c
  }
  const out = new Map<Caption, AstraEstimate>()
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue
    const line = find(x.start, x.quote)
    if (!line) continue
    const reason = typeof x.reason === 'string' ? x.reason.trim().slice(0, 400) : ''
    const p = x.lyingConfidence
    const proof = find(x.evidenceTime, x.evidenceQuote)
    const repeated = out.has(line)
    const valid =
      !repeated &&
      !overlaps(line) &&
      normalize(x.quote) === normalize(line.text) &&
      reason &&
      Number.isInteger(p) &&
      p >= 0 &&
      p <= 100
    // Require an explicit single-statement assessment. A broken reference must
    // never silently become an independent estimate.
    const single = x.basis === 'statement' && x.evidenceTime === null && x.evidenceQuote === ''
    // The same short answer can occur at two distinct, unambiguous times.
    // Keep the context but explicitly mark repetition on these new-format reviews.
    const sameWords = proof && normalize(proof.text) === normalize(line.text)
    const linked =
      (x.basis === 'linked' || x.basis === undefined) &&
      proof &&
      proof !== line &&
      !overlaps(proof) &&
      normalize(x.evidenceQuote) === normalize(proof.text) &&
      (!sameWords || x.basis === 'linked')
    const review = x.review && ['support','challenge','checkable','alternative'].every(k =>
      typeof x.review[k] === 'string' && x.review[k].length <= 600)
      ? { review: { support: x.review.support, challenge: x.review.challenge,
          checkable: x.review.checkable, alternative: x.review.alternative } } : {}
    if (valid && single) {
      out.set(line, { ...line, lyingConfidence: p, reason, ...review, basis: 'statement' })
    } else if (valid && linked && proof) {
      out.set(line, {
        ...line,
        lyingConfidence: p,
        reason,
        basis: sameWords ? 'repeated' : 'linked',
        ...review,
        evidence: { ...proof },
      })
    } else {
      out.set(line, {
        ...line,
        lyingConfidence: null,
        reason: !repeated && p === null ? reason : '',
      })
    }
  }
  return [...out.values()].sort((a, b) => a.start - b.start)
}
