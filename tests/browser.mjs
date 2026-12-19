import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const plist = readFileSync(new URL('../mac/Info.plist', import.meta.url), 'utf8')
const version = plist.match(/<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/)[1]
const build = plist.match(/<key>CFBundleVersion<\/key>\s*<string>([^<]+)<\/string>/)[1]
const browser = await chromium.launch({
  executablePath: process.env.BROWSER || '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.addInitScript(() => {
  localStorage.setItem('scope-ui', 'en')
  localStorage.setItem('scope-web', 'off')
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const click = async (s) => page.locator(s).first().click()
async function checkVersion() {
  const badge = page.locator('h1 .appVersion')
  assert.ok(await badge.isVisible())
  assert.equal(await badge.innerText(), `v${version}`)
  assert.equal(await badge.getAttribute('title'), `Version ${version} (build ${build})`)
}
try {
  // Block paid requests even if the local server has a key.
  const requests = []
  await page.route('**/api/{check,analyze}', (route) => {
    requests.push(route.request().method())
    return route.abort()
  })
  await page.goto(process.env.APP || 'http://localhost:5173')
  await page.waitForSelector('.welcome, .verdict')
  const sample = await page.locator('.verdict').isVisible()
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [810, 1000],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(100)
    await checkVersion()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  if (sample) {
    await click('.guided')
    await page.waitForSelector('.detailVideo', { timeout: 25000 })
    await page.waitForTimeout(1800)
    assert.match(await page.locator('.detailVideo span').innerText(), /0.25/)
    await page.waitForSelector('dialog', { state: 'hidden', timeout: 10000 })
    await page.waitForTimeout(600)
    assert.equal(await page.locator('video').evaluate((v) => v.paused), false)
    await click('.guided')
    await click('.transport')
    await click('.arrows button:last-child')
    assert.ok(await page.locator('.cueName').innerText())
    await click('header .primary')
  }
  await page.getByRole('button', { name: 'On device' }).click()
  assert.equal(await page.locator('.analyze').isDisabled(), true)
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'unreadable.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fixture') })
  await click('.analyze')
  await page.waitForSelector('[role=alert]')
  if (process.env.TEST_VIDEO) {
    await page.locator('input[type=file]').setInputFiles(process.env.TEST_VIDEO)
    await click('.analyze')
    await page.waitForSelector('dialog[open] .analyze, .welcome', { state: 'hidden', timeout: 120000 })
  } else if (sample) {
    await page.keyboard.press('Escape')
  }
  if (process.env.TEST_VIDEO || sample) {
    await checkVersion()
    await click('.verdict')
    assert.equal(await page.locator('dialog .result').innerText(), 'Video review')
    const dl = page.waitForEvent('download')
    await click('.reportActions button:last-child')
    const download = await dl
    assert.equal(download.suggestedFilename(), 'interview-scope.json')
    const report = JSON.parse(readFileSync(await download.path(), 'utf8'))
    assert.equal(report.truthfulness, 'Inconclusive')
    if (process.env.TEST_VIDEO) {
      assert.equal(report.engine, 'Local')
      if (report.localModels?.behavior) assert.equal(report.speechAnalysis.model, 'v3_unlabelled')
      else if (!report.localModels?.ranking) assert(!('speechAnalysis' in report))
      if (process.env.EXPECT_LANGUAGE) {
        assert.equal(report.language, process.env.EXPECT_LANGUAGE)
        assert.ok(report.captions.length)
      }
    }
    assert.ok(!('url' in report))
    console.log('Report and JSON export passed.')
  }
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  console.log('Responsive layout and invalid file handling passed. No Astra requests.')
} finally {
  await browser.close()
}
