// Reproducible screenshots of the real UI. The video contains synthetic sound
// and a waveform only. No requests to a video site or a paid service are allowed.
import { chromium } from 'playwright'
import { demoUsage } from './synthetic-usage.mjs'
import { makeVideo } from './synthetic-video.mjs'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const base = new URL(process.env.APP || 'http://127.0.0.1:5173').origin
assert(/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base))
const dir = process.env.SNAP || 'docs/screenshots'
mkdirSync(dir, { recursive: true })
const tmp = mkdtempSync(join(tmpdir(), 'scope-gallery-'))
const video = join(tmp, 'Demo.mp4')
const browser = await chromium.launch({ executablePath: process.env.BROWSER, headless: true })
const errors = []
const lines = [
  'Στο σχολείο είχαμε μια ομάδα αστρονομίας.',
  'Παρατηρούσαμε τον ουρανό κάθε Σάββατο.',
  'Η Γη έχει έναν φυσικό δορυφόρο.',
  'Δεν ήξερα την απάντηση τότε.',
  'Στο τηλεσκόπιο είδαμε τον Δία.',
  'Ο Άρης έχει δύο δορυφόρους.',
  'Ήξερα ήδη την απάντηση, αλλά το αρνήθηκα.',
]
const captions = lines.map((text, line) => ({ text, start: line * 3 + 0.2, end: line * 3 + 2.7 }))
const estimates = [
  {
    start: captions[3].start,
    quote: lines[3],
    lyingConfidence: 74,
    basis: 'linked',
    reason:
      'Ο ομιλητής λέει αργότερα ότι γνώριζε ήδη την απάντηση. Ίσως αναφέρεται σε άλλη ερώτηση.',
    evidenceTime: captions[6].start,
    evidenceQuote: lines[6],
  },
  {
    start: captions[4].start,
    quote: lines[4],
    lyingConfidence: 50,
    basis: 'statement',
    reason: 'Ο ομιλητής περιγράφει μια παρατήρηση, αλλά το βίντεο δεν δείχνει τι είδε στο τηλεσκόπιο.',
    evidenceTime: null,
    evidenceQuote: '',
  },
]
const data = {
  model: 'v3_unlabelled',
  references: [0, 1, 2],
  statements: captions.map(({ start, end }, line) => ({
    line,
    start,
    end,
    reason: null,
    joint: 20 + line,
    pose: 5,
    ...(line < 3
      ? {}
      : { falseScore: [0.612, 0.345, 0.392, 0.516][line - 3], directions: [-1, 1, -1, 1] }),
  })),
}
const checks = {
  claims: [
    {
      line: 2,
      claim: lines[2],
      verdict: 'supported',
      explanation: 'Η Σελήνη είναι ο μοναδικός φυσικός δορυφόρος της Γης.',
      sources: [{ title: 'NASA · Moon Facts', url: 'https://science.nasa.gov/moon/facts/' }],
    },
    {
      line: 5,
      claim: lines[5],
      verdict: 'supported',
      explanation: 'Οι δύο φυσικοί δορυφόροι του Άρη ονομάζονται Φόβος και Δείμος.',
      sources: [{ title: 'NASA · Mars Moons', url: 'https://science.nasa.gov/mars/moons/' }],
    },
  ],
}
try {
  makeVideo(video)
  for (const lang of ['en', 'el']) {
    const page = await browser.newPage({
      viewport: { width: 760, height: 940 },
      deviceScaleFactor: 1.5,
      serviceWorkers: 'block',
    })
    page.on('pageerror', (err) => errors.push(err.message))
    await page.addInitScript((lang) => {
      localStorage.setItem('scope-web', 'on')
      localStorage.setItem('scope-ui', lang)
    }, lang)
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (!['http:', 'https:'].includes(url.protocol)) return route.continue()
      if (url.origin === base) {
        const endpoint = url.pathname
        if (endpoint === '/api/status')
          return route.fulfill({
            json: {
              links: true,
              offline: true,
              whisper: true,
              behavior: true,
              ranking: 'v7_size',
              astra: true,
            },
          })
        if (endpoint === '/api/analyze')
          return route.fulfill({
            json: {
              captions,
              estimates,
              usage: demoUsage(),
              summary: 'Συνθετικό παράδειγμα',
              cues: [
                {
                  time: 9.2,
                  title: 'Αλλαγή τόνου',
                  kind: 'pitch',
                  quote: lines[3],
                  detail: 'Αλλαγή στον τόνο στην αρχή της πρότασης.',
                },
              ],
            },
          })
        if (endpoint === '/api/check') return route.fulfill({ json: checks })
        if (endpoint === '/api/speech')
          return route.fulfill({ json: { language: 'el', words: captions } })
        if (endpoint === '/api/rank')
          return route.fulfill({
            json: {
              model: 'v7_size',
              windows: captions.map(({ start, end, text }, line) => ({
                line,
                start,
                end,
                words: text.split(' ').length,
                hz: 150 + line * 6,
                rate: text.split(' ').length / 2.5,
                pause: line * 0.07,
              })),
              rounds: [],
            },
          })
        if (endpoint === '/api/behavior')
          return route.fulfill({
            body: JSON.stringify(data) + '\n',
            contentType: 'application/x-ndjson',
          })
        if (!endpoint.startsWith('/api/') && route.request().method() === 'GET')
          return route.continue()
      }
      errors.push(url.pathname)
      return route.abort()
    })
    await page.goto(base)
    const capture = async (selector, name) => {
      const element = page.locator(selector)
      await element.waitFor()
      await page.evaluate(() => document.fonts.ready)
      await element.screenshot({ animations: 'disabled', path: join(dir, name + '.png') })
    }
    await page.locator('.astraStatus').waitFor()
    if (lang === 'en') {
      await page.locator('input[type=url]').fill('https://youtu.be/Example1234?t=35')
      await page.locator('.clipRange input').last().fill('01:30')
      await page.locator('h1').click()
      await capture('main.welcome', 'import-en')
      await page.locator('.clearLink').click()
      await page.setViewportSize({ width: 1100, height: 820 })
      await page.locator('.archiveEntry').click()
      await page.locator('.arcStage button').waitFor()
      await page.mouse.move(1, 1)
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({
        fullPage: true,
        animations: 'disabled',
        path: join(dir, 'archive-en.png'),
      })
    } else {
      await page.locator('h1').click()
      await capture('main.welcome', 'start-el')
      await page.setViewportSize({ width: 1180, height: 940 })
      assert.equal(await page.locator('.modelSwitch').count(), 0)
      await page.locator('input[type=file]').setInputFiles(video)
      await page.locator('.analyze').click()
      await page.locator('.astraScore strong').nth(1).waitFor({ timeout: 90000 })
      assert.equal(await page.locator('.speechReview').count(), 0)
      await page.locator('#claim-5').waitFor()
      await page.locator('.astraRows button').first().click()
      await page.waitForFunction(() =>
        document.querySelector('.liveRank').textContent.includes('74%'),
      )
      await page.locator('.transport').first().click()
      await page.waitForFunction(() => document.querySelector('video').paused)
      await page.mouse.move(2, 2)
      await page.evaluate(() => window.scrollTo(0, 0))
      const box = await page.locator('.astraPanel').boundingBox()
      await page.screenshot({
        path: join(dir, 'player-el.png'),
        clip: { x: 0, y: 0, width: 1180, height: Math.ceil(box.y + box.height + 12) },
      })
      await page.locator('.astraUsage summary').click()
      await capture('.astraPanel', 'astra-el')
      await capture('.facts', 'checks-el')
      await page.goto(base)
      await page.locator('.modes button:first-child').click()
      await page.locator('.speechStatus .modelSwitch').waitFor()
      await page.locator('input[type=file]').setInputFiles(video)
      await page.locator('.analyze').click()
      await page.locator('.v3Gauge').waitFor({ timeout: 90000 })
      await capture('.speechReview', 'v3-el')
    }
    await page.close()
  }
  assert.deepEqual(errors, [])
  console.log('Captured seven views with simulated data and no external requests.')
} finally {
  await browser.close()
  rmSync(tmp, { recursive: true, force: true })
}
