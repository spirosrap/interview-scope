// Integration fixture: a still image or motion test clip and unrelated synthetic speech.
// Never interpret these numbers as predictions about the person in the image.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const base = process.env.APP || 'http://127.0.0.1:52390'
const still = !!process.env.STILL
const absent = !!process.env.NO_FACE
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT })
  : await chromium.launch({
      executablePath: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      headless: true,
    })
const page = await browser.newPage({ viewport: { width: 1250, height: 820 } })
const errors = [],
  paid = []
const capture = async (box, name) => {
  if (process.env.SNAP) await box.screenshot({ path: process.env.SNAP + '/' + name + '.png' })
}
try {
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('requestfailed', (r) => {
    if (r.url() === base + '/api/behavior') console.log('V3 failed', r.failure())
  })
  await page.route('**/api/{analyze,check,link}', (route) => {
    paid.push(route.request().method())
    return route.abort()
  })
  await page.addInitScript((lang) => {
    localStorage.setItem('scope-ui', lang)
    localStorage.setItem('scope-web', 'off')
  }, process.env.LOCALE || 'el')
  await page.goto(base)
  await page.locator('.modes button:first-child').click()
  const initial = page.locator('.speechStatus .modelSwitch button:last-child')
  await initial.waitFor()
  assert.equal(await initial.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.speechStatus [aria-pressed=true]').count(), 1)
  await capture(page.locator('.welcome'), 'home')
  await page.locator('select').first().selectOption('el')
  await page
    .locator('input[type=file]')
    .setInputFiles(
      absent
        ? '.local/speech-model/qa/greek.mp4'
        : still
          ? '.local/behavior/qa/static.mp4'
          : '.local/behavior/qa/motion.mp4',
    )
  const completed = page.waitForResponse((r) => r.url() === base + '/api/behavior', {
    timeout: 120000,
  })
  await page.locator('.analyze').click()
  const response = await completed
  const events = (await response.text())
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x))
  const data = events.at(-1)
  assert.equal(data.model, 'v3_unlabelled', JSON.stringify(Object.keys(data)))
  const panel = page.locator('.behavior')
  await panel.locator('.v3History').waitFor()
  assert.match(await panel.innerText(), /19\/24[\s\S]*9\/16/)
  console.log(
    'Completed windows',
    data.statements.length,
    'scored',
    data.statements.filter((s) => s.falseScore !== undefined).length,
  )
  await capture(panel, absent ? 'no-face' : still ? 'still' : 'panel')
  if (absent || still) {
    if (still) assert(data.statements.some((s) => s.reason === 'still'))
    assert.equal(data.references.length, 0)
    assert(
      data.statements.length >= 4 &&
        data.statements.every((s) => s.reason && s.falseScore === undefined),
    )
    assert.equal(await panel.locator('.v3Gauge').count(), 0)
  } else {
    assert.equal(data.references.length, 3)
    const scores = data.statements.filter((s) => s.falseScore !== undefined)
    assert(scores.length >= 2)
    assert.equal(await panel.locator('.v3Channels strong').count(), 4)
    await page.setViewportSize({ width: 390, height: 844 })
    await capture(panel, 'narrow')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
    await page.setViewportSize({ width: 1250, height: 820 })
    const second = panel.locator('.voiceChoice').nth(1)
    await second.click()
    await page.waitForFunction(() => document.querySelector('.liveRank')?.innerText.includes('%'))
    await page.waitForFunction(() => document.querySelector('video').paused)
    const value = scores[1].falseScore
    assert(
      (await page.locator('.liveRank').innerText()).includes(
        (100 * Math.max(value, 1 - value)).toFixed(1) + '%',
      ),
    )
    assert.equal(await second.getAttribute('aria-current'), 'true')
    await panel.locator('.v3Refs summary').click()
    const slots = panel.locator('.v3Refs select')
    await slots.nth(1).selectOption(String(data.references[0]))
    assert(await panel.locator('.voiceEdit button').isDisabled())
    await slots.nth(1).selectOption(String(data.references[1]))
    await slots.nth(2).selectOption(String(data.statements.indexOf(scores[0])))
    assert(await panel.locator('.voiceEdit button').isEnabled())
    if (process.env.RECALC) {
      const custom = page.waitForResponse((r) => r.url() === base + '/api/behavior')
      await panel.locator('.voiceEdit button').click()
      const res = await custom
      const fresh = JSON.parse((await res.text()).trim().split('\n').at(-1))
      assert.equal(fresh.references[2], data.statements.indexOf(scores[0]))
      await panel.locator('.v3History').waitFor()
      Object.assign(data, fresh)
    }
  }
  await page.locator('.verdict').click()
  const dl = page.waitForEvent('download')
  await page.locator('dialog .reportActions button:last-child').click()
  const report = JSON.parse(readFileSync(await (await dl).path(), 'utf8'))
  assert.equal(report.truthfulness, 'Inconclusive')
  assert.equal(report.speechAnalysis.model, 'v3_unlabelled')
  assert.deepEqual(report.speechAnalysis.statements, data.statements)
  assert.deepEqual(report.speechAnalysis.references, data.references)
  await page.keyboard.press('Escape')
  await page.locator('.speechReview .modelSwitch button:first-child').click()
  assert.equal(await page.locator('.rankMethod select').inputValue(), 'v7_size')
  await page.locator('.speechReview .modelSwitch button:last-child').click()
  await panel.locator('.v3History').waitFor()
  assert.deepEqual(errors, [])
  assert.deepEqual(paid, [])
  console.log('V3 display, export and switching passed. No paid calls.')
} finally {
  await browser.close()
}
