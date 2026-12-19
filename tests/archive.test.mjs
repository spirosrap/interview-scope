import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  trials,
  extras,
  original,
  restoreSheet,
  score,
  sheetCsv,
  astraCall,
} from '../src/archive.ts'
import { validateRequest } from '../links.mjs'
import { parseLink } from '../src/link.ts'

test('every scored speaker has both outcomes and extras are excluded', () => {
  assert.equal(trials.length, 12)
  assert.equal(extras.length, 3)
  const subjects = new Set(trials.map((c) => c.person))
  assert.equal(subjects.size, 6)
  for (const name of subjects)
    assert.deepEqual(
      trials
        .filter((c) => c.person === name)
        .map((c) => c.label)
        .sort(),
      ['contradicted', 'supported'],
    )
  assert.equal(score({ [extras[0].id]: { user: 'contradicted', astra: 75 } }).user.tested, 0)
})

test('each source has a unique, reproducible range and a documented evidence link', () => {
  const items = [...trials, ...extras]
  const docs = readFileSync(new URL('../benchmark/README.md', import.meta.url), 'utf8')
  assert.equal(new Set(items.map((c) => c.id)).size, 15)
  for (const c of items) {
    const link = parseLink(original(c))
    assert.equal(link?.site, 'YouTube')
    assert.equal(link.start, Math.floor(c.startMs / 1000))
    assert.ok(
      c.explanation && c.explanationEl && c.topicEl && new URL(c.evidence).protocol === 'https:',
    )
    assert.ok(docs.includes(original(c)) && docs.includes(c.evidence))
    const cut = validateRequest({ archiveId: c.id })
    assert.equal(cut.url, link.url)
    assert.equal(cut.start, c.startMs / 1000)
    assert.equal(cut.length, (c.endMs - c.startMs) / 1000)
    assert.equal(cut.removeBanner, c.person === 'Anthony Weiner')
    assert.ok(cut.length > 0 && cut.length < 30)
  }
  assert.equal(validateRequest({ archiveId: 'clip-09' }).start, 194.21)
})

test('archive imports only accept known IDs and cannot override the cut or host', () => {
  for (const input of [
    { archiveId: 'clip-99' },
    { archiveId: null },
    { archiveId: ['clip-01'] },
    { archiveId: 'clip-01', url: original(trials[0]) },
    { archiveId: 'clip-01', length: 3 },
  ])
    assert.throws(() => validateRequest(input), /bad_link/)
  assert.throws(
    () => validateRequest({ url: original(trials[0]), length: 1.2, start: 9 }),
    /bad_range/,
  )
})

test('unknown results, exact ties and untested clips have separate denominators', () => {
  assert.deepEqual([0, 50, 51, 100, 'none', undefined].map(astraCall), [
    'supported',
    'unsure',
    'contradicted',
    'contradicted',
    'unsure',
    undefined,
  ])
  const stats = score({
    'clip-01': { user: 'supported', astra: 100 },
    'clip-02': { user: 'unsure', astra: 0 },
    'clip-03': { user: 'contradicted', astra: 'none' },
    'clip-04': { astra: 50 },
    'clip-05': { user: 'contradicted', astra: 0 },
  })
  assert.deepEqual(stats.user, { calls: 3, correct: 2, tested: 4, falseAlarms: 1, missed: 0 })
  assert.deepEqual(stats.astra, { calls: 3, correct: 1, tested: 5, falseAlarms: 1, missed: 1 })
  assert.deepEqual(stats.common, { count: 2, user: 1, astra: 1 })
  assert.equal(score({}).astra.calls, 0)
})

test('local results are validated and CSV omits the answer key until reveal', () => {
  const { sheet, index } = restoreSheet(
    JSON.stringify({
      current: 'clip-09',
      sheet: {
        'clip-09': { user: 'unsure', astra: 0 },
        'clip-06': { astra: 101, user: 'bad' },
        'extra-1': { astra: 99 },
      },
    }),
  )
  assert.equal(index, 8)
  assert.deepEqual(sheet['clip-06'], {})
  assert.equal(sheet['extra-1'], undefined)
  assert.deepEqual(sheet['clip-09'], { user: 'unsure', astra: 0 })
  const csv = sheetCsv(sheet, false)
  assert.equal(csv.split('\r\n').length, 13)
  assert.ok(!csv.includes('Evidence') && !csv.includes(trials[0].evidence))
  assert.ok(sheetCsv(sheet, true).includes(trials[0].evidence))
})

test('Usage survives an abstention, strips extra data and cannot be forged by a manual score', () => {
  const usage = {
    model: 'gpt-6.3-astra',
    requested: 'max',
    effort: 'max',
    input: 10,
    output: 7,
    reasoning: 4,
    total: 17,
  }
  const { sheet } = restoreSheet(
    JSON.stringify({
      sheet: {
        'clip-01': { astra: 'none', usage: { ...usage, id: 'private', raw: 'private' } },
        'clip-02': { astra: 61, usage: { ...usage, total: 21 } },
        'clip-03': { astra: 14, usage: { ...usage, model: '=untrusted' } },
      },
    }),
  )
  assert.deepEqual(sheet['clip-01'], { astra: 'none', usage })
  assert.deepEqual(sheet['clip-02'], { astra: 61 })
  assert.deepEqual(sheet['clip-03'], { astra: 14 })
  assert.equal(score(sheet).astra.calls, 2)
  assert.match(sheetCsv(sheet, false), /"max","10","7","4","17"/)
})

test('Archive preserves score basis, neutral scores and an old unscored entry without inventing values', () => {
  const { sheet } = restoreSheet(
    JSON.stringify({
      sheet: {
        'clip-01': { astra: 50, basis: 'statement' },
        'clip-02': { astra: 'none', basis: 'linked' },
        'clip-03': { astra: 81, basis: 'linked' },
        'clip-04': { astra: 67, basis: 'invalid' },
      },
    }),
  )
  assert.deepEqual(sheet['clip-01'], { astra: 50, basis: 'statement' })
  assert.deepEqual(sheet['clip-02'], { astra: 'none' })
  assert.equal(sheet['clip-04'].basis, undefined)
  assert.equal(score(sheet).astra.calls, 2)
  assert.match(sheetCsv(sheet, false), /"50","unsure","statement"/)
  assert.match(sheetCsv(sheet, false), /"81","contradicted","linked"/)
})
