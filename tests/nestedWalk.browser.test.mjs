// Walk Prince rides in the MCAT walk even when the MCAT walk itself sits inside another task.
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
await new Promise(r => server.listen(4191, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:430,height:1100}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 8, 20, 13) })
await page.goto(`http://localhost:4191${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [
    { id:'c-f', text:'Fanfic and Mcat', date:'2026-12-08', time:'17:26', durationMins:81, cat:'', done:true },
    { id:'c-mcat-n', text:'MCAT night walk: Dot structures — guided application', date:'2026-12-08', time:'17:40', durationMins:30, cat:'study', done:true },
  ])
  set('commitment_meta', {})
  set('recurring_tasks_v2', [{ id:'r-p', label:'7:30 PM — Walk Prince', days:[], startDate:null }])
  set('recurring_meta', { 'r-p': { freq:'daily', durationMins:20 } })
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const rowIds = async () => page.$$eval('[data-task-row]', r => r.map(x => x.dataset.taskRow))
ok('with the task folded, Walk Prince is folded away with the walk it rode in', !(await rowIds()).includes('r-p'), JSON.stringify(await rowIds()))
await page.locator('button[aria-label="Expand time block"]').first().click(); await page.waitForTimeout(700)
const walk = page.locator('[data-task-row="c-mcat-n"]')
ok('opened up, Walk Prince sits inside the MCAT walk, not as its own row', (await rowIds()).includes('c-mcat-n') && /Walk Prince/.test(await walk.innerText().catch(() => '')) && await page.evaluate(() => [...document.querySelectorAll('[data-task-row="r-p"]')].every(e => !!e.closest('[data-task-row="c-mcat-n"]'))), JSON.stringify(await rowIds()) + ' :: ' + (await walk.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160))
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
