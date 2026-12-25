// A break that has gone by can be claimed afterwards: tap it, say what it was, and it is saved as done.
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
await new Promise(r => server.listen(4192, r))
const browser = await chromium.launch(process.env.BLOOM_BROWSER_BIN ? { executablePath:process.env.BLOOM_BROWSER_BIN } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 7, 13, 0) })
await page.goto(`http://localhost:4192${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [{ id:'c-1', text:'Breakfast', date:'2026-12-07', time:'08:00', durationMins:30, cat:'', done:true }, { id:'c-2', text:'Clock in', date:'2026-12-07', time:'09:30', durationMins:15, cat:'', done:true },
    { id:'c-3', text:'Ride', date:'2026-12-07', time:'12:20', durationMins:10, cat:'', done:true },
    { id:'c-4', text:'Wind down practice', date:'2026-12-07', time:'13:20', durationMins:40, cat:'', done:false },
    { id:'c-5', text:'Next appointment', date:'2026-12-07', time:'15:30', durationMins:15, cat:'', done:false }])
  set('wellness_mind', { since:Date.now(), rules:{ morning:false, goodnight:false, askMissed:false, askCheckins:false, askLateNights:false, askBody:false } })
  set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const gap = page.locator('[data-testid="past-gap"]').first()
ok('a gone-by break reads as before, with nothing asking you to fill it', /^Took .* break$/.test((await gap.innerText()).replace(/\s+/g, ' ').trim()), await gap.innerText().catch(() => 'none'))
await page.locator('[data-testid="past-gap-fill"]').first().click(); await page.waitForTimeout(600)
const sheet = await page.evaluate(() => document.body.innerText)
ok('tapping its length opens the add sheet on that stretch', /8:30 AM\s*[–-]\s*9:30 AM/.test(sheet), (sheet.match(/\d{1,2}:\d{2} [AP]M\s*[–-]\s*\d{1,2}:\d{2} [AP]M/g) || []).join(' | '))
await page.locator('input[placeholder="What\'s happening?"]').fill('Bus ride'); await page.waitForTimeout(200)
const btns = await page.$$eval('button', b => b.filter(x => x.offsetParent).map(x => x.innerText.trim()).filter(t => /^(add|save|create)/i.test(t) && t !== 'Saved tasks'))
await page.getByRole('button', { name: btns[btns.length - 1] || 'Add' }).last().click(); await page.waitForTimeout(800)
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).find(c => c.text === 'Bus ride'))
ok('what you save sits on that stretch and is already done', !!saved && /^08:30/.test(saved.time) && saved.durationMins === 60 && saved.done === true, JSON.stringify(saved) + ' buttons: ' + JSON.stringify(btns))
const logNow = page.getByRole('button', { name: 'Log time so far', exact:true })
ok('only the running gap offers to log elapsed time', await logNow.count() === 1)
await page.getByRole('button', { name: /20m left\. Log time so far/ }).click({ timeout:3500 })
const moment = page.locator('.rail-sheet')
ok('a 50-minute running gap opens only its elapsed 30 minutes', /12:30 PM to 1:00 PM/.test(await moment.locator('.rail-sheet-title').innerText()))
await page.getByTestId('moment-details').click()
await page.getByTestId('mood-1').click()
await page.getByPlaceholder('What were you doing? (optional)').fill('Sad and staring at my phone')
await page.getByTestId('rail-log').click()
await page.waitForTimeout(300)
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
const records = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_checkins') || '[]'))
const commitCount = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).length)
const start = new Date(2026, 11, 7, 12, 30).toISOString(), end = new Date(2026, 11, 7, 13, 0).toISOString()
ok('the entered mood and note reload with exactly the elapsed window', records.length === 1 && records[0].ts === start && records[0].endTs === end && records[0].mood === 1 && records[0].note === 'Sad and staring at my phone', JSON.stringify(records))
ok('logging a mood never creates or completes any scheduled task', commitCount === 6, String(commitCount))
const pastLog = page.getByRole('button', { name:'Log what happened',exact:true }).first()
await pastLog.click({ timeout:3500 })
ok('a fully past break still offers its actual start and end', /9:45 AM to 12:20 PM/.test(await moment.locator('.rail-sheet-title').innerText()), await moment.locator('.rail-sheet-title').innerText())
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
