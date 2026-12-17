// Sleep ends at your next task (Vivian's bug doc, Dec 17: "Sleep should end at
// my next task"). She moved the morning routine to 5:30 and Sleep still ran
// to 7:00 over it. Sleep 12:10 AM for 6h50m (to 7:00), the routine at 5:30:
// the band reads 12:10 to 5:30. A ride the phone logged at 2 AM doesn't count.
// With the first thing at 8:00 instead, Sleep runs on to 8:00.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import assert from 'node:assert/strict'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4333, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
const run = async (next) => {
  const ctx = await browser.newContext({ viewport:{ width:390, height:667 }, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago' })
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date('2026-12-17T00:20:00-06:00') })
  await page.goto('http://localhost:4333/bloom/')
  await page.evaluate((next) => {
    const put = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    put('commitments', [
      { id:'sleep', text:'Sleep', date:'2026-12-17', time:'00:10', durationMins:410 },
      { id:'c-pl-ride', text:'Car ride', date:'2026-12-17', time:'02:00', durationMins:20, done:true },
      { id:'morning', text:'Morning routine', date:'2026-12-17', time:next, durationMins:90 },
    ])
    put('commitment_meta', { sleep:{ block:true, fixed:true }, morning:{ block:true } })
    put('wellness_mind', { since:Date.now(), rules:{ wakeTime:'07:00', askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false } })
  }, next)
  await page.reload({ waitUntil:'networkidle' })
  // The Sleep band, open or folded: the block that holds its sleep note.
  try { await page.getByTestId('sleep-band-record').first().waitFor({ timeout:8000 }) }
  catch (e) { console.log('page shows:', (await page.locator('body').innerText()).slice(0, 600)); throw e }
  const band = page.locator('[data-time-span]').filter({ has: page.getByTestId('sleep-band-record') }).first()
  const text = await band.innerText(), end = Number(await band.getAttribute('data-emin'))
  await ctx.close()
  return { text, end }
}
try {
  const early = await run('05:30')
  assert.equal(early.end, 330, early.text)
  assert.match(early.text, /5:30 AM/i, early.text)
  const late = await run('08:00')
  assert.equal(late.end, 480, late.text)
  console.log('PASS: Sleep ends at the next task, earlier or a little later; a logged ride at 2 AM is ignored')
} finally { await browser.close(); server.close() }
