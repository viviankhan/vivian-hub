// Something saved as finished is finished, whether or not a tick was ever recorded for it.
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
await new Promise(r => server.listen(4188, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:430,height:1000}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 7, 13, 0) })
await page.goto(`http://localhost:4188${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [
    { id:'c-pl-1', text:'Bus ride', date:'2026-12-07', time:'09:18', durationMins:26, cat:'', done:true },
    { id:'c-2', text:'Call the bank', date:'2026-12-07', time:'10:00', durationMins:15, cat:'', done:false },
    { id:'c-3', text:'Unticked on purpose', date:'2026-12-07', time:'11:00', durationMins:15, cat:'', done:true },
  ])
  set('completions', { 'c-3': false })
  set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const row = (id) => page.locator(`[data-task-row="${id}"]`).first().innerHTML().catch(() => '')
const ride = await row('c-pl-1'), bank = await row('c-2'), off = await row('c-3')
ok('the ride is on the day', ride.length > 0)
ok('a ride saved as done is not overdue', !/OVERDUE/.test(ride))
ok('and reads as crossed off', /line-through/.test(ride))
ok('an unfinished task past its time still is overdue', /OVERDUE/.test(bank))
// An empty circle says nothing by itself (Vivian, 2026-12-26: "either forgot or not on bloom").
ok('a recorded untick still wins over the saved flag', off.length > 0 && !/Didn’t get to it/i.test(off) && !/line-through/.test(off) && !/>✓</.test(off))
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
