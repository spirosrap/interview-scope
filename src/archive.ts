import { readUsage, type AstraUsage } from './astraUsage.ts'
import catalog from '../benchmark/clips.json' with { type: 'json' }

export const trials = catalog.filter((c) => c.id.startsWith('clip-'))
export const extras = catalog.filter((c) => c.id.startsWith('extra-'))
export type Clip = (typeof catalog)[number]
export type Call = 'supported' | 'contradicted' | 'unsure'
export type Entry = {
  user?: Call
  astra?: number | 'none'
  usage?: AstraUsage
  basis?: 'statement' | 'linked' | 'repeated'
}
export type Sheet = Record<string, Entry>

export function original(clip: Clip) {
  return (
    'https://www.youtube.com/watch?v=' + clip.video + '&t=' + Math.floor(clip.startMs / 1000) + 's'
  )
}

export function restoreSheet(text: string | null) {
  const sheet: Sheet = {}
  let index = 0
  if (text) {
    const saved = JSON.parse(text)
    for (const [n, clip] of trials.entries()) {
      if (saved?.current === clip.id) index = n
      const { user, astra, basis } = saved?.sheet?.[clip.id] ?? {}
      const item: Entry = {}
      const usage = readUsage(saved?.sheet?.[clip.id]?.usage)
      if (usage) item.usage = usage
      if (['supported', 'contradicted', 'unsure'].includes(user)) item.user = user
      if (astra === 'none' || (Number.isFinite(astra) && astra >= 0 && astra <= 100))
        item.astra = astra
      if (
        typeof item.astra === 'number' &&
        (basis === 'statement' || basis === 'linked' || basis === 'repeated')
      )
        item.basis = basis
      sheet[clip.id] = item
    }
  }
  return { sheet, index }
}

// A convention for this exercise only. Unknown and untested are different outcomes.
export function astraCall(value: Entry['astra']): Call | undefined {
  if (value === undefined) return
  if (value === 'none' || value === 50) return 'unsure'
  return value > 50 ? 'contradicted' : 'supported'
}

export function score(sheet: Sheet) {
  const counts = () => ({ tested: 0, calls: 0, correct: 0, falseAlarms: 0, missed: 0 })
  const user = counts(),
    astra = counts(),
    common = { count: 0, user: 0, astra: 0 }
  function add(stats: ReturnType<typeof counts>, value: Call | undefined, label: string) {
    if (value === undefined) return false
    stats.tested++
    if (value === 'unsure') return false
    stats.calls++
    if (value === label) stats.correct++
    else if (value === 'contradicted') stats.falseAlarms++
    else stats.missed++
    return true
  }
  for (const clip of trials) {
    const entry = sheet[clip.id] ?? {}
    const model = astraCall(entry.astra)
    const a = add(user, entry.user, clip.label)
    const b = add(astra, model, clip.label)
    if (a && b) {
      common.count++
      if (entry.user === clip.label) common.user++
      if (model === clip.label) common.astra++
    }
  }
  return { user, astra, common }
}

export function sheetCsv(sheet: Sheet, revealed: boolean) {
  const rows = [
    [
      'Clip',
      'Speaker',
      'Topic',
      'Start (ms)',
      'End (ms)',
      'You',
      'Astra lying %',
      'Astra call',
      'Estimate basis',
      'Last API effort',
      'Input tokens',
      'Output tokens',
      'Reasoning tokens',
      'Total tokens',
      'Video',
      ...(revealed ? ['Label', 'Explanation', 'Evidence'] : []),
    ],
    ...trials.map((c) => {
      const e = sheet[c.id] ?? {}
      return [
        c.id,
        c.person,
        c.topic,
        c.startMs,
        c.endMs,
        e.user ?? '',
        e.astra ?? '',
        astraCall(e.astra) ?? '',
        e.basis ?? '',
        e.usage?.effort ?? '',
        e.usage?.input ?? '',
        e.usage?.output ?? '',
        e.usage?.reasoning ?? '',
        e.usage?.total ?? '',
        original(c),
        ...(revealed ? [c.label, c.explanation, c.evidence] : []),
      ]
    }),
  ]
  return rows
    .map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
    .join('\r\n')
}
