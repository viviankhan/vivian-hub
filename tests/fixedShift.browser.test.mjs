// Pushing a task later carries the rest of the day with it, automatically,
// except what is marked fixed. The mark can be given and taken away:
//   - "Immunology" has the Fixed time switch on            → stays
//   - "Lab meeting" is a meeting, never touched            → stays (default)
//   - "Coffee chat" is a meeting with the switch turned off → moves
//   - "Laundry" is ordinary                                 → moves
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
await new Promise(r => server.listen(4197, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const DAY = '2026-11-04'

const ctx = await browser.newContext({ viewport:{width:430,height:1400}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 10, 4, 7, 30) })
await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
  set('recurring_tasks_v2', [
    { id:'r-wake',  label:'9:00 — Stretch',      days:[], startDate:null },
    { id:'r-wash',  label:'11:00 — Laundry',     days:[], startDate:null },
    { id:'r-immu',  label:'13:00 — Immunology',  days:[], startDate:null },
    { id:'r-lab',   label:'15:00 — Lab meeting', days:[], startDate:null, cat:'meeting' },
    { id:'r-chat',  label:'16:00 — Coffee chat', days:[], startDate:null, cat:'meeting' },
  ])
  set('recurring_meta', {
    'r-wake': { freq:'daily', durationMins:15 }, 'r-wash': { freq:'daily', durationMins:30 },
    'r-immu': { freq:'daily', durationMins:50, fixed:true },
    'r-lab':  { freq:'daily', durationMins:30 },
    'r-chat': { freq:'daily', durationMins:30, fixed:false },
  })
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)

const chips = await page.locator('[data-testid="fixed-chip"]').count()
ok('fixed things say so on the timeline (Immunology, Lab meeting)', chips === 2, 'chips: ' + chips)

await page.getByText('Stretch', { exact:true }).first().click()
await page.waitForTimeout(300)
await page.getByText(/^9:00 AM\s*[–-]\s*9:15 AM$/).last().click()
await page.waitForTimeout(200)
const f = page.locator('input[placeholder="e.g. 9:30 AM"]').first()
await f.fill('9:40 AM'); await f.press('Tab')
await page.getByRole('button', { name:'Save changes' }).click()
await page.waitForTimeout(300)
const only = page.getByRole('button', { name:/this event|only this|just today/i }).first()
if (await only.count()) { await only.click(); await page.waitForTimeout(400) }
await page.waitForTimeout(500)
const shift = await page.evaluate(DAY => JSON.parse(localStorage.getItem('vivian_timeshift_' + DAY) || '{}'), DAY)
const body = await page.evaluate(() => document.body.innerText)
ok('it just happens, with Undo', /Schedule shifted/.test(body) && /Undo/.test(body) && !/Also move|Choose what moves/i.test(body))
ok('Laundry moved 40 min', shift['r-wash'] === 11 * 60 + 40, JSON.stringify(shift))
ok('Immunology (switch on) stayed', shift['r-immu'] === undefined, JSON.stringify(shift))
ok('Lab meeting (a meeting, untouched) stayed', shift['r-lab'] === undefined, JSON.stringify(shift))
ok('Coffee chat (a meeting, switch off) moved', shift['r-chat'] === 16 * 60 + 40, JSON.stringify(shift))

// The switch in the editor: turn Laundry fixed.
await page.getByText('Laundry', { exact:true }).first().click()
await page.waitForTimeout(300)
const tog = page.locator('[data-testid="fixed-toggle"]')
ok('the editor has a Fixed time switch', await tog.count() === 1)
if (await tog.count()) {
  ok('off for an ordinary task', (await tog.getAttribute('aria-pressed')) === 'false')
  await tog.scrollIntoViewIfNeeded(); await tog.click()
  ok('on after a tap', (await tog.getAttribute('aria-pressed')) === 'true')
}
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
