import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4329, r))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })

import assert from 'node:assert/strict'
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await page.clock.install({ time: new Date(2026, 11, 15, 13) })
  const url = 'http://localhost:4329' + BASE
  await page.goto(url, { waitUntil: 'networkidle' })
  const seedLowMood = (mins = 35) => page.evaluate((mins) => {
    localStorage.setItem('vivian_wellness_checkins', JSON.stringify([{ ts: new Date(Date.now() - mins * 60000).toISOString(), mood: 1 }]))
  }, mins)
  await page.evaluate(() => {
    localStorage.setItem('vivian_wellness_mind', JSON.stringify({
      since: new Date(2026, 11, 1).getTime(),
      rules: { morning:false, goodnight:false, askLateNights:false, askMissed:false, askCheckins:false, askLate:false, askApps:false, care:false },
    }))
    localStorage.setItem('vivian_recurring_tasks_v2', '[]')
  })
  const reload = () => page.reload({ waitUntil: 'networkidle' })
  const sheet = page.getByTestId('body-sheet')
  // Answered five minutes ago: not asked again so soon.
  await seedLowMood(5)
  await reload()
  await page.waitForTimeout(1500)
  assert.equal(await sheet.count(), 0, 'No second how-are-you within half an hour of the last')
  await seedLowMood()
  await reload()
  await sheet.waitFor({ timeout: 5000 })
  assert.equal(await sheet.count(), 1)
  await page.getByTestId('body-later').click()
  await reload()
  assert.equal(await sheet.count(), 0, 'Later must survive reload')
  await page.clock.setSystemTime(new Date(2026, 11, 15, 15, 1))
  await reload()
  await sheet.waitFor({ timeout: 5000 })
  await page.getByTestId('body-never').click()
  await reload()
  assert.equal(await sheet.count(), 0, 'Declining must not ask again today')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_checkins')).length), 1, 'Declining does not create history')
  await page.clock.setSystemTime(new Date(2026, 11, 16, 13))
  await seedLowMood()
  await reload()
  await sheet.waitFor({ timeout: 5000 })
  await sheet.getByTestId('mood-4').click()
  await page.getByTestId('body-save').click()
  await reload()
  assert.equal(await sheet.count(), 0, 'Saving must not ask again')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_checkins')).filter(c => c.via === 'body').length), 1)
  console.log('PASS: mobile snooze/reload, retry after two hours, decline without history, next-day prompt, and save once')
} finally { await browser.close(); server.close() }
