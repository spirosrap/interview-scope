// Only synthetic data. Never forward Astra, link or web check requests.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoUsage } from './synthetic-usage.mjs'
import { makeVideo } from './synthetic-video.mjs'
const base = process.env.APP || 'http://127.0.0.1:52390'
const lang = process.env.LOCALE || 'el'
const el = lang === 'el'
const v2 = process.env.V2 === '1'
const usage = {...demoUsage('max'), ...(v2 ? {requests:4} : {})}
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT })
  : await chromium.launch({
      executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      headless: true,
    })
const page = await browser.newPage({ viewport: { width: 1250, height: 820 } })
const errors = [],
  calls = []
const captions = [
  { start: 1, end: 3, text: 'Δεν το ήξερα τότε.' },
  { start: 4, end: 6, text: 'Πήγα σπίτι μετά.' },
  { start: 7, end: 10, text: 'Ήξερα ήδη την απάντηση, αλλά το αρνήθηκα.' },
]
const estimates = captions.map(({ start, text }, i) => ({
  start,
  quote: text,
  lyingConfidence: [74, 50, 150][i],
  basis: i === 0 ? 'linked' : 'statement',
  reason:
    i === 0
      ? el
        ? 'Αργότερα είπε ότι ήδη γνώριζε την απάντηση. Το πλαίσιο μπορεί να διαφέρει.'
        : 'They later said they already knew the answer. The context may differ.'
      : el
        ? 'Δεν γνωρίζουμε τι ήξερε τότε.'
        : 'Their knowledge at the time is unclear.',
  evidenceTime: i === 0 ? 7 : null,
  evidenceQuote: i === 0 ? captions[2].text : '',
}))
const panel = page.locator('.astraPanel')
const tmp = mkdtempSync(join(tmpdir(), 'scope-test-'))
async function exported() {
  await page.locator('.verdict').click()
  assert(await page.locator('dialog .reportActions button:last-child').isEnabled())
  const waiting = page.waitForEvent('download')
  await page.locator('dialog .reportActions button:last-child').click()
  const report = JSON.parse(readFileSync(await (await waiting).path(), 'utf8'))
  await page.keyboard.press('Escape')
  assert.equal(report.truthfulness, 'Inconclusive')
  assert(!('speechAnalysis' in report))
  assert.equal(report.factCheck, null)
  assert(!('astraEstimates' in report))
  return report.astraAssessment
}
try {
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== base && ['http:', 'https:'].includes(url.protocol)) return route.abort()
    if (url.pathname === '/api/status')
      return route.fulfill({
        json: {
          astra: true,
          behavior: true,
          ranking: 'v7_size',
          links: true,
          whisper: true,
          offline: true,
        },
      })
    if (url.pathname === '/api/pair') {
      const selection = JSON.parse(route.request().headers()['x-selection'])
      assert.equal(selection.ref, 0)
      assert.deepEqual(selection.windows, [[1,3],[4,6],[7,10],[11,15]])
      assert.equal(selection.lang, el ? 'Greek' : 'English')
      const order = {quoteA:'A',quoteB:'B',explanation:'Synthetic',usage:{total:215},deleted:true,available:true}
      return route.fulfill({json:{high:'flip',v3:'A',orders:[
        {...order,high:52,v3:54,points:2},{...order,high:51,v3:49,points:-2},
      ]}})
    }
    if (url.pathname === '/api/analyze') {
      assert.equal(route.request().headers()['x-astra-version'], v2 ? 'v2' : undefined)
      if (v2) estimates[0].review = {support:'Consistent',challenge:'Unclear',alternative:'Error',checkable:'Time'}
      calls.push(route.request().headers()['x-ui'])
      assert.equal(route.request().headers()['x-astra-effort'], 'max')
      return route.fulfill({
        json: { summary: 'Synthetic test', usage, captions, estimates, cues: [] },
      })
    }
    if (
      ['/api/link', '/api/check', '/api/behavior', '/api/rank', '/api/speech'].includes(
        url.pathname,
      )
    ) {
      errors.push(url.pathname)
      return route.abort()
    }
    return route.continue()
  })
  await page.addInitScript((locale) => {
    localStorage.setItem('scope-ui', locale)
    localStorage.setItem('scope-web', 'off')
  }, lang)
  await page.goto(base)
  await page.locator('.astraStatus').waitFor()
  assert.equal(await page.locator('.modes button:last-child').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.modelSwitch').count(), 0)
  assert.match(await page.locator('.analyze').innerText(), /Paid upload|Με χρέωση/)
  const picker = page.locator('.effortPicker select').last()
  assert.equal(await picker.inputValue(), 'medium')
  assert.deepEqual(
    await picker.locator('option').evaluateAll((options) => options.map((x) => x.value)),
    ['low', 'medium', 'high', 'xhigh', 'max'],
  )
  await picker.selectOption('max')
  await page.reload()
  await picker.waitFor()
  assert.equal(await picker.inputValue(), 'max')
  await page.locator('.modes button').first().click()
  assert.equal(await picker.count(), 0)
  await page.locator('.modes button').last().click()
  if (v2) {
    await page.locator('.effortPicker select').first().selectOption('v2')
    assert.match(await page.locator('.analyze').innerText(), /V2/)
  }
  const url = page.locator('input[type=url]')
  await url.fill('https://youtu.be/Example1234')
  await url.press('Enter')
  assert(await page.locator('.analyze').evaluate((b) => b === document.activeElement))
  assert.deepEqual(calls, [])
  await url.fill('')
  const video = join(tmp, 'demo.mp4')
  makeVideo(video)
  await page.locator('input[type=file]').setInputFiles(video)
  await page.locator('.analyze').click()
  await panel.waitFor({ timeout: 60000 })
  if (v2) {
    await page.locator('.astraArguments summary').click()
    assert.match(await page.locator('.astraArguments').innerText(), /Consistent/)
    assert.match(await panel.locator('h2').innerText(), /V2/)
  }
  assert.match(await panel.locator('.astraUsage summary').innerText(), /Max|Μέγιστο/)
  await panel.locator('.astraUsage summary').click()
  assert.match(await panel.locator('.usageDetail').innerText(), /gpt-6.3-astra/)
  assert.match(await panel.locator('.usageDetail').innerText(), /96/)
  assert.equal(await page.locator('.speechReview, .modelSwitch, .changes').count(), 0)
  assert.deepEqual(await panel.locator('.astraScore strong').allTextContents(), ['74%', '50%'])
  assert.equal(await panel.locator('article').count(), 3)
  const single = panel.locator('article').nth(1)
  assert.match(await single.locator('.astraScore').innerText(), /Undecided|Αβεβαιότητα/)
  assert.equal(
    await single.locator('.astraBasis').textContent(),
    el ? 'Μόνο η δήλωση' : 'Statement only',
  )
  assert.equal(await single.locator('.astraEvidence').count(), 0)
  assert.equal(await panel.locator('article').nth(2).locator('.astraScore strong').count(), 0)
  assert((await panel.innerText()).includes(captions[2].text))
  const capture = async (name) => {
    if (process.env.SNAP)
      await panel.screenshot({ path: process.env.SNAP + '/astra-' + lang + name + '.png' })
  }
  await capture('')
  const pair = page.locator('.astraPairs')
  await pair.locator('summary').first().click()
  assert(await pair.locator('.pairRun').isDisabled())
  await pair.locator('.pairSettings select').last().selectOption('0')
  for (let j=0;j<3;j++) await pair.locator('.pairCut select').nth(j).selectOption(String(j))
  await pair.locator('input').nth(6).fill('9')
  await pair.locator('input').nth(7).fill('15')
  assert(await pair.locator('.pairRun').isDisabled())
  await pair.locator('input').nth(6).fill('11')
  await pair.locator('.pairRun').click({timeout:5000})
  await pair.locator('.pairResult').waitFor({timeout:5000})
  const result = await pair.locator('tbody tr').last().locator('td').allTextContents()
  assert.deepEqual(result.slice(0,3),['Astra V3','54%','51%'])
  if (process.env.SNAP) await pair.screenshot({path:process.env.SNAP+'/pairs-'+lang+'.png'})
  for (const width of [810, 390, 1250]) {
    await page.setViewportSize({ width, height: 820 })
    assert(
      await panel.evaluate(
        (n) =>
          n.scrollWidth <= n.clientWidth + 1 &&
          n.querySelector('.astraRows').scrollWidth <=
            n.querySelector('.astraRows').clientWidth + 1,
      ),
    )
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    assert(await pair.evaluate(n=>n.scrollWidth <= n.clientWidth+1))
    if (width === 390) await capture('-narrow')
  }
  await panel.locator('button').first().click()
  await page.waitForFunction(
    () =>
      document.querySelector('.liveRank').textContent.includes('74%') &&
      !document.querySelector('video').paused,
  )
  await page.locator('.liveRank').click()
  assert(await page.locator('video').evaluate((n) => n.paused))
  await panel.locator('.astraEvidence button').click()
  await page.waitForFunction(() => {
    const v = document.querySelector('video')
    return v.currentTime >= 7 && v.currentTime < 10 && !v.paused
  })
  await page.waitForFunction(() => document.querySelector('video').paused)
  const before = await exported()
  assert.deepEqual(before.usage, usage)
  assert.equal(before.status, 'reviewed')
  assert.deepEqual(
    before.statements.map((s) => s.lyingConfidence),
    [74, 50, null],
  )
  assert.deepEqual(before.statements[0].evidence, captions[2])
  assert.equal(before.statements[1].basis, 'statement')
  assert.equal(before.statements[1].evidence, undefined)
  await page.locator('.factHeader button').click()
  await page.locator('.tools button').first().click()
  await page.locator('.lines input').first().fill('Changed transcript.')
  await page.locator('.tools button').first().click()
  await panel.locator('[role=status]').waitFor()
  assert(!(await panel.innerText()).includes('74%'))
  const after = await exported()
  assert.equal(after.status, 'cleared_after_edit')
  assert.deepEqual(after.statements, [])
  assert.deepEqual(calls, [lang])
  assert.deepEqual(errors, [])
  console.log(
    lang,
    'Mock Astra, real local player. Astra default, no game models, score, abstentions, mobile, replay, JSON and edit passed.',
  )
} catch (err) {
  console.error(
    'Page errors',
    errors,
    'calls',
    calls,
    (await page.locator('body').innerText()).slice(0, 450),
  )
  throw err
} finally {
  await browser.close()
  rmSync(tmp, { recursive: true, force: true })
}
