import type { Caption } from './metrics.ts'

export type AstraEstimate = Caption & {
  lyingConfidence: number | null
  reason: string
  evidence?: Caption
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
    const supported =
      !repeated &&
      proof &&
      proof !== line &&
      !overlaps(line) &&
      !overlaps(proof) &&
      normalize(x.quote) === normalize(line.text) &&
      normalize(x.evidenceQuote) === normalize(proof.text) &&
      reason &&
      Number.isInteger(p) &&
      p >= 0 &&
      p <= 100 &&
      normalize(proof.text) !== normalize(line.text)
    out.set(
      line,
      supported
        ? { ...line, lyingConfidence: p, reason, evidence: { ...proof } }
        : { ...line, lyingConfidence: null, reason: !repeated && p === null ? reason : '' },
    )
  }
  return [...out.values()].sort((a, b) => a.start - b.start)
}
