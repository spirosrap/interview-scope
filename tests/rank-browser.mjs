// Local integration test with synthetic Greek speech, no remote analysis.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const base = process.env.APP || 'http://127.0.0.1:52390'
const file = process.env.TEST_VIDEO
assert(file, 'Supply a synthetic Greek clip with at least seven voiced captions.')
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1250, height: 820 } })
const locale = process.env.LOCALE || 'el'
const errors = [],
  paid = [],
  results = []
const panel = page.locator('.speechReview')
const choices = panel.locator('.voiceChoice strong')
const method = panel.locator('.rankMethod select')
const stats = panel.locator('.rankTest')
const reference = panel.locator('.voiceKey select')
const snap = async (box, name) => {
  if (process.env.SNAP) await box.screenshot({ path: process.env.SNAP + '/' + name + '.png' })
}
try {
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', async (res) => {
    if (res.url() === base + '/api/rank') results.push(await res.json())
  })
  await page.route('**/api/{analyze,check,link}', (route) => {
    paid.push(route.request().url())
    return route.abort()
  })
  await page.addInitScript((lang) => {
    localStorage.setItem('scope-ui', lang)
    localStorage.setItem('scope-web', 'off')
  }, locale)
  await page.goto(base)
  await page.locator('.modes button:first-child').click()
  await page.locator('.speechStatus small').first().waitFor()
  await page.locator('.speechStatus .modelSwitch button:first-child').click()
  await snap(page.locator('.welcome'), 'start')
  await page.locator('select').first().selectOption('el')
  if (process.env.LINK_FIXTURE) {
    // Mock only the site download, then exercise the real importer, local
    // video processing, transcription and ranking pipeline.
    await page.route('**/api/link', (route) =>
      route.fulfill({
        contentType: 'video/mp4',
        body: readFileSync(file),
        headers: {
          'X-Source': encodeURIComponent(
            JSON.stringify({
              site: 'YouTube',
              url: 'https://youtu.be/abcdefghijk',
              start: 0,
              total: 34,
              title: 'Synthetic Greek speech',
            }),
          ),
        },
      }),
    )
    await page.locator('input[type=url]').fill('https://youtu.be/abcdefghijk')
  } else await page.locator('input[type=file]').setInputFiles(file)
  await page.locator('.analyze').click()
  await panel.waitFor({ timeout: 120000 })
  await panel.locator('.voiceCards, .voiceWaiting').first().waitFor({ timeout: 12000 })
  console.log((await panel.innerText()).slice(0, 890))
  assert.equal(await choices.count(), 3)
  assert.equal(results.length, 1)
  assert.equal(results[0].model, 'v7_size')
  assert(results[0].windows.length >= 7)
  const expected = (model, k = 0) =>
    results.at(-1).rounds[0].shares[model][k].map((n) => (100 * n).toFixed(1) + '%')
  assert.equal(await method.inputValue(), 'v7_size')
  assert.equal(await reference.count(), 0)
  assert.match(await stats.innerText(), /8\/26[\s\S]*11\/28/)
  assert.deepEqual(await choices.allInnerTexts(), expected('v7_size'))
  assert.match(await page.locator('.liveRank').innerText(), /V7/)
  assert(!(await page.locator('body').innerText()).includes('V8'))
  const exported = async () => {
    await page.locator('.verdict').click()
    const dl = page.waitForEvent('download')
    await page.locator('dialog .reportActions button:last-child').click()
    const report = JSON.parse(readFileSync(await (await dl).path(), 'utf8'))
    assert.equal(report.truthfulness, 'Inconclusive')
    assert.equal(report.factCheck, null)
    assert.deepEqual(
      report.speechAnalysis.comparisons,
      results
        .at(-1)
        .rounds.map((r) => ({
          indices: r.indices,
          choices: r.shares[report.speechAnalysis.model],
        })),
    )
    await page.keyboard.press('Escape')
    return report.speechAnalysis
  }
  const defaults = await exported()
  assert.equal(defaults.model, 'v7_size')
  assert.equal(defaults.referenceFalsePosition, null)
  assert.equal(defaults.comparisons[0].choices.length, 1)
  await snap(page.locator('main'), 'review')
  await snap(panel, 'panel')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap(panel, 'narrow')
  for (const width of [810, 700, 390, 1250]) {
    await page.setViewportSize({ width, height: 820 })
    assert.equal(
      await panel.evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
      true,
      'panel width ' + width,
    )
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
      'layout width ' + width,
    )
  }
  await method.selectOption('v5')
  assert.match(await stats.innerText(), /4\/26[\s\S]*5\/28/)
  assert.equal(await reference.inputValue(), '')
  await reference.selectOption('0')
  assert.deepEqual(await choices.allInnerTexts(), expected('v5'))
  assert.match(await page.locator('.liveRank').innerText(), /V5/)
  await method.selectOption('v7')
  assert.equal(await reference.inputValue(), '')
  assert.match(await stats.innerText(), /7\/26[\s\S]*9\/28/)
  assert((await choices.allInnerTexts()).some((s) => s.includes('–')))
  await reference.selectOption('1')
  assert.deepEqual(await choices.allInnerTexts(), expected('v7', 1))
  await snap(panel, 'calibrated')
  await panel.locator('.voiceChoice').first().click()
  await page.waitForFunction(
    () =>
      document.querySelector('.liveRank')?.textContent.includes('%') &&
      !document.querySelector('video').paused,
  )
  assert.equal(await page.locator('.voiceChoice[aria-current=true]').count(), 1)
  await page.waitForFunction(() => document.querySelector('video').paused)
  assert.match(await page.locator('.liveRank').innerText(), /%/)
  await method.selectOption('v7_size')
  assert.equal(await reference.count(), 0)
  assert.equal(results.length, 1)
  assert((await page.locator('.liveRank').innerText()).includes(expected('v7_size')[0]))
  await page.locator('.liveRank').click()
  await method.selectOption('v7')
  const end = results[0].windows[3].end
  assert(Math.abs((await page.locator('video').evaluate((v) => v.currentTime)) - end) < 0.22)
  await panel.locator('button[aria-expanded]').click()
  const slots = panel.locator('.voiceEdit select')
  await slots.nth(5).selectOption('4')
  assert(await panel.locator('.voiceEdit button').first().isDisabled())
  await slots.nth(5).selectOption('6')
  const custom = page.waitForResponse((r) => r.url() === base + '/api/rank')
  await panel.locator('.voiceEdit button').first().click()
  await custom
  await reference.waitFor()
  assert.equal(await reference.inputValue(), '')
  assert.deepEqual(results.at(-1).rounds[0].indices, [0, 1, 2, 3, 4, 6])
  await reference.selectOption('0')
  const report = await exported()
  assert.equal(report.model, 'v7')
  assert.equal(report.referenceFalsePosition, 1)
  await page.locator('.factHeader button').click()
  await page.locator('.tools button').first().click()
  await page
    .locator('.lines input')
    .first()
    .fill('Το διορθωμένο κείμενο είναι τελείως διαφορετικό και έχει περισσότερες λέξεις.')
  const update = page.waitForResponse((r) => r.url() === base + '/api/rank')
  await page.locator('.tools button').first().click()
  await update
  await method.waitFor()
  assert.equal(await method.inputValue(), 'v7_size')
  assert.equal(await reference.count(), 0)
  assert.deepEqual(await choices.allInnerTexts(), expected('v7_size'))
  assert.equal(results.length, 3)
  assert.notEqual(results[0].windows[0].rate, results[2].windows[0].rate)
  assert.deepEqual(errors, [])
  assert.deepEqual(paid, [])
  console.log(
    'Automatic V7 length, switching models, responsive layout, manual selection, bounded replay, JSON, transcript edit passed.',
    locale,
  )
} finally {
  await browser.close()
}
