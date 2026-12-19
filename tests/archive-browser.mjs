// All media is synthetic. No connection to YouTube or OpenAI during this test.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { demoUsage } from './synthetic-usage.mjs'
import { makeVideo } from './synthetic-video.mjs'
const root = process.env.APP || 'http://127.0.0.1:52390'
const dir = mkdtempSync(join(tmpdir(), 'archive-test-'))
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT })
  : await chromium.launch({ executablePath: process.env.BROWSER })
try {
  const path = join(dir, 'sample.mp4')
  makeVideo(path)
  const media = readFileSync(path)
  const p = await browser.newPage({ viewport: { width: 1100, height: 850 } })
  p.setDefaultTimeout(6000)
  const errors = [],
    imports = [],
    paid = []
  let tools = false
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    if (url.origin !== root && ['http:', 'https:'].includes(url.protocol)) {
      errors.push(url.origin)
      return route.abort()
    }
    if (url.pathname === '/api/status')
      return route.fulfill({
        json: {
          links: tools,
          astra: tools,
          behavior: false,
          ranking: null,
          whisper: false,
          offline: false,
        },
      })
    if (url.pathname === '/api/link') {
      const { archiveId } = req.postDataJSON()
      imports.push(req.postDataJSON())
      if (archiveId === 'clip-03')
        return route.fulfill({ status: 502, json: { error: 'unavailable' } })
      return route.fulfill({
        contentType: 'video/mp4',
        body: media,
        headers: { 'X-Source': encodeURIComponent(JSON.stringify({ title: 'Synthetic source' })) },
      })
    }
    if (url.pathname === '/api/analyze') {
      paid.push(req.headers()['x-question'])
      assert.equal(req.headers()['x-astra-effort'], 'high')
      const captions = [
        { start: 1, end: 2, text: 'Example.' },
        { start: 3, end: 4, text: 'Support.' },
      ]
      const estimates =
        paid.length === 1
          ? []
          : [
              {
                start: 1,
                quote: 'Example.',
                lyingConfidence: 76,
                basis: 'statement',
                reason: 'Example reason',
                evidenceTime: null,
                evidenceQuote: '',
              },
              {
                start: 3,
                quote: 'Support.',
                lyingConfidence: 50,
                basis: 'statement',
                reason: 'Neutral example',
                evidenceTime: null,
                evidenceQuote: '',
              },
            ]
      return route.fulfill({
        json: { captions, estimates, usage: demoUsage('high'), summary: 'Test only', cues: [] },
      })
    }
    if (url.pathname.startsWith('/api/')) {
      errors.push(url.pathname)
      return route.abort()
    }
    return route.continue()
  })
  // WebKit does not expose a Blob body to Playwright's route handler.
  await p.addInitScript(() => {
    localStorage.setItem('scope-ui', location.search.includes('el') ? 'el' : 'en')
    const send = window.fetch
    window.uploadSizes = []
    window.fetch = (url, init) => {
      if (url === '/api/analyze') window.uploadSizes.push(init.body.size)
      return send(url, init)
    }
  })
  await p.goto(root)
  await p.click('.archiveEntry')
  await p.waitForSelector('.arcStage a')
  assert.equal(await p.locator('.arcSteps button').count(), 12)
  assert.equal(await p.locator('.arcEvidence').count(), 0)
  await p.locator('.arcChoices button').first().click()
  await p.fill('#arcConfidence', '0')
  await p.locator('.archive nav button').nth(1).click()
  assert.deepEqual(await p.locator('.arcStat').allTextContents(), ['100%', '100%'])
  await p.click('.archive .arcPrimary')
  assert.equal(await p.locator('.arcAnswer').count(), 12)
  const pending = p.waitForEvent('download')
  await p.getByRole('button', { name: 'CSV' }).click()
  assert.equal(readFileSync(await (await pending).path(), 'utf8').split('\r\n').length, 13)
  await p.locator('.archive nav button').last().click()
  assert.equal(await p.locator('.arcSteps button').count(), 3)
  await p.click('.arcBack')
  await p.waitForSelector('.archiveEntry')
  assert.deepEqual([imports, paid], [[], []])
  tools = true
  await p.goto(root + '/?en#archive')
  await p.waitForSelector('.arcStage button')
  assert.equal(await p.inputValue('#arcConfidence'), '0')
  for (const n of [1, 2]) {
    await p
      .locator('.arcSteps button')
      .nth(n - 1)
      .click()
    await p.click('.arcStage button')
    await p.waitForSelector('.arcMedia video')
    await p.waitForFunction(() => document.querySelector('video')?.readyState >= 2)
    assert.equal(paid.length, n - 1)
    if (n === 1) await p.selectOption('.effortPicker select', 'high')
    assert.equal(await p.inputValue('.effortPicker select'), 'high')
    await p.click('.arcPaid')
    await p.waitForSelector('.astraUsage summary')
    assert.match(await p.locator('.astraUsage summary').textContent(), /High/)
    await p.click('.astraUsage summary')
    assert.match(await p.locator('.usageDetail').textContent(), /96/)
    if (n === 1)
      await p.waitForSelector(
        '.arcChoices button:last-child[aria-pressed=true]:has-text("No score")',
      )
    else {
      const buttons = p.locator('.arcEstimate')
      assert.equal(await buttons.count(), 2)
      assert.match(await buttons.first().textContent(), /Statement only/)
      assert.match(await buttons.first().textContent(), /Example reason/)
      await buttons.last().click()
      assert.equal(await p.inputValue('#arcConfidence'), '50')
      assert.match(await p.locator('.arcSavedScore').textContent(), /Undecided/)
      await buttons.first().click()
      assert.equal(await p.inputValue('#arcConfidence'), '76')
      assert.equal(await buttons.first().getAttribute('aria-pressed'), 'true')
      assert.match(await p.locator('.arcSavedScore').textContent(), /76%/)
      if (process.env.SNAP)
        await p
          .locator('.arcGrid')
          .screenshot({ path: join(process.env.SNAP, 'archive-result.png') })
      await p.setViewportSize({ width: 360, height: 810 })
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await p.setViewportSize({ width: 1100, height: 850 })
    }
  }
  await p.locator('.arcSteps button').nth(2).click()
  await p.click('.arcStage button')
  await p.waitForSelector('[role=alert]')
  assert.equal(await p.locator('.arcPaid').count(), 0)
  assert.deepEqual(imports, [
    { archiveId: 'clip-01' },
    { archiveId: 'clip-02' },
    { archiveId: 'clip-03' },
  ])
  assert.deepEqual(paid, ['', ''])
  assert.deepEqual(await p.evaluate(() => window.uploadSizes), [media.length, media.length])
  await p.reload()
  await p.waitForSelector('.arcStage button')
  assert.equal(await p.locator('.arcMedia h2').innerText(), 'Bill Clinton')
  await p.locator('.archive nav button').nth(1).click()
  await p.getByRole('button', { name: 'Reset results' }).click()
  await p.getByRole('button', { name: 'Clear results' }).click()
  assert.equal(await p.inputValue('#arcConfidence'), '')
  await p.goto(root + '/?el#archive')
  await p.waitForSelector('.arcStage button')
  assert.equal(await p.locator('.archive h1').innerText(), 'Δοκιμή με βίντεο αρχείου')
  for (const width of [900, 700, 360]) {
    await p.setViewportSize({ width, height: 830 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  assert.deepEqual(errors, [])
  console.log('Archive test passed with no external requests')
} finally {
  await browser.close()
  rmSync(dir, { recursive: true, force: true })
}
