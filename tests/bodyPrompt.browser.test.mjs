import { openOffer, offered } from './_offers.mjs'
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
  const seedLowMood = (mins = 35, health = null) => page.evaluate(({mins, health}) => {
    localStorage.setItem('vivian_wellness_checkins', JSON.stringify([{ ts: new Date(Date.now() - mins * 60000).toISOString(), mood: 1, ...(health == null ? {} : {health}) }]))
  }, {mins, health})
  await page.evaluate(() => {
    localStorage.setItem('vivian_wellness_mind', JSON.stringify({
      since: new Date(2026, 11, 1).getTime(),
      rules: { morning:false, goodnight:false, askLateNights:false, askMissed:false, askCheckins:false, askLate:false, askApps:false, care:false },
    }))
    localStorage.setItem('vivian_recurring_tasks_v2', '[]')
  })
  const reload = () => page.reload({ waitUntil: 'networkidle' })
  const sheet = page.getByTestId('body-sheet')
  // The automatic sheet must not reopen about an already-covered period.
  await seedLowMood(35, 2)
  await reload()
  await page.waitForTimeout(1500)
  assert.equal(await offered(page, 'mood'), false, 'A low mood with a body reading does not invite a duplicate')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_checkins')).length), 1)
  // Answered five minutes ago: not asked again so soon.
  await seedLowMood(5)
  await reload()
  await page.waitForTimeout(1500)
  assert.equal(await offered(page, 'mood'), false, 'No second how-are-you within half an hour of the last')
  await seedLowMood()
  await reload()
  assert.equal(await sheet.count(), 0, 'Nothing opens by itself')
  await openOffer(page, 'mood'); await sheet.waitFor({ timeout: 5000 })
  assert.equal(await sheet.count(), 1)
  await page.waitForFunction(() => !!JSON.parse(localStorage.getItem('vivian_wellness_mind')).answered?.['mood-offer:2026-12-15:shown'])
  await reload()
  assert.equal(await offered(page, 'mood'), false, 'An unanswered automatic sheet does not pop up again on relaunch')
  // Begin a fresh daily slot to test the explicit Later path.
  await page.clock.setSystemTime(new Date(2026, 11, 17, 13))
  await seedLowMood()
  await reload()
  assert.equal(await sheet.count(), 0, 'Nothing opens by itself')
  await openOffer(page, 'mood'); await sheet.waitFor({ timeout: 5000 })
  await page.getByTestId('body-later').click()
  await reload()
  assert.equal(await offered(page, 'mood'), false, 'Later must survive reload')
  await page.clock.setSystemTime(new Date(2026, 11, 17, 15, 1))
  await reload()
  assert.equal(await sheet.count(), 0, 'Nothing opens by itself')
  await openOffer(page, 'mood'); await sheet.waitFor({ timeout: 5000 })
  await page.getByTestId('body-never').click()
  await reload()
  assert.equal(await offered(page, 'mood'), false, 'Declining must not ask again today')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_checkins')).length), 1, 'Declining does not create history')
  await page.clock.setSystemTime(new Date(2026, 11, 18, 13))
  await seedLowMood()
  await reload()
  assert.equal(await sheet.count(), 0, 'Nothing opens by itself')
  await openOffer(page, 'mood'); await sheet.waitFor({ timeout: 5000 })
  await sheet.getByTestId('mood-4').click(); await sheet.getByTestId('body-save').click()
  await sheet.waitFor({ state: 'hidden' }); await page.waitForTimeout(500)   // saved
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo' }).click(); await page.waitForTimeout(600)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_checkins')).filter(c => c.via === 'body').length), 0, 'Undo takes it back')
  assert.equal(await openOffer(page, 'mood'), true, 'and the question with it'); await sheet.waitFor({ timeout: 5000 })
  await sheet.getByTestId('mood-4').click(); await sheet.getByTestId('body-save').click(); await sheet.waitFor({ state: 'hidden' }); await page.waitForTimeout(500)
  await reload()
  assert.equal(await offered(page, 'mood'), false, 'Saving must not ask again')
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_checkins')).filter(c => c.via === 'body').length), 1)
  // A different in-app source and a notification link share the same daily
  // limit, but a missed-task check-in remains available.
  await page.clock.setSystemTime(new Date(2026, 11, 18, 17))
  await page.evaluate(() => {
    const mind = JSON.parse(localStorage.getItem('vivian_wellness_mind'))
    Object.assign(mind.rules, {askCheckins:true, askMissed:true})
    localStorage.setItem('vivian_wellness_mind', JSON.stringify(mind))
    localStorage.setItem('vivian_commitments', JSON.stringify([
      {id:'miss-fixture',text:'Practice set',date:'2026-12-18',time:'15:00',durationMins:20,done:false}
    ]))
  })
  await page.goto(url + '?checkin=1', {waitUntil:'networkidle'})
  const miss = page.getByTestId('miss-sheet')
  await openOffer(page, 'miss'); await miss.waitFor({timeout:5000})
  assert.match(await miss.innerText(), /Practice set/)
  await miss.getByTestId('didnt-happen').click()
  await miss.waitFor({state:'hidden'})
  await page.waitForTimeout(900)
  assert.equal(await page.getByTestId('nudge-sheet').count() + Number(await offered(page, 'mood')), 0, 'Notification entry cannot bypass a saved daily mood offer')
  assert.equal(new URL(page.url()).searchParams.has('checkin'), false, 'A notification link cannot repeat on reload')
  console.log('PASS: mobile snooze/reload, retry after two hours, decline without history, next-day prompt, and save once')
} finally { await browser.close(); server.close() }
