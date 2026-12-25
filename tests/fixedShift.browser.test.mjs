// Moving a task into free time moves nothing else. Moving it onto something
// asks what else should move, and what is marked fixed never does:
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
await new Promise(r => server.listen(4297, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const DAY = '2026-11-04'

const ctx = await browser.newContext({ viewport:{width:430,height:1400}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 10, 4, 7, 30) })
await page.goto(`http://localhost:4297${BASE}`, { waitUntil:'networkidle' })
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
ok('the free time after it takes up the change: nothing else moves, and nothing is asked', Object.keys(shift).join() === 'r-wake' && shift['r-wake'] === 580 && await page.getByTestId('shift-choice').count() === 0, JSON.stringify(shift))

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
await ctx.close()

// Now a real overlap: Stretch moved to 10:50 runs into Laundry at 11:00.
for (const [action, want] of [['Shift all', { 'r-wash': 1, 'r-chat': 1 }], ['Shift some', { 'r-wash': 1 }], ['Shift none', {}]]) {
  const c2 = await browser.newContext({ viewport:{width:430,height:1400}, serviceWorkers:'block' }), p = await c2.newPage()
  await p.clock.install({ time: new Date(2026, 10, 4, 7, 30) })
  await p.goto(`http://localhost:4297${BASE}`, { waitUntil:'networkidle' })
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [['r-wake', '9:00 — Stretch'], ['r-wash', '11:00 — Laundry'], ['r-chat', '11:30 — Coffee chat'], ['r-immu', '13:00 — Immunology']].map(([id, label]) => ({ id, label, days:[], startDate:null })))
    set('recurring_meta', { 'r-wake': { freq:'daily', durationMins:15 }, 'r-wash': { freq:'daily', durationMins:30 }, 'r-chat': { freq:'daily', durationMins:30 }, 'r-immu': { freq:'daily', durationMins:50, fixed:true } })
  })
  await p.reload({ waitUntil:'networkidle' }); await p.waitForTimeout(600)
  await p.getByText('Stretch', { exact:true }).first().click(); await p.waitForTimeout(300)
  await p.getByText(/^9:00 AM\s*[–-]\s*9:15 AM$/).last().click(); await p.waitForTimeout(200)
  const f2 = p.locator('input[placeholder="e.g. 9:30 AM"]').first()
  await f2.fill('10:50 AM'); await f2.press('Tab')
  await p.getByRole('button', { name:'Save changes' }).click(); await p.waitForTimeout(300)
  const one = p.getByRole('button', { name:/this event|only this|just today/i }).first()
  if (await one.count()) await one.click()
  const chooser = p.getByTestId('shift-choice')
  await chooser.waitFor({ timeout: 5000 }).catch(() => {})
  const moves = () => p.evaluate(d => JSON.parse(localStorage.getItem('vivian_timeshift_' + d) || '{}'), DAY)
  const before = await moves()
  ok(action + ': an overlap asks, and nothing has moved yet', await chooser.isVisible() && Object.keys(before).join() === 'r-wake', JSON.stringify(before))
  await chooser.getByRole('button', { name: action, exact:true }).click()
  if (action === 'Shift some') { await chooser.getByRole('checkbox', { name:/Laundry/ }).check(); await chooser.getByRole('button', { name:'Shift selected (1)' }).click() }
  await p.waitForTimeout(900)
  const after = await moves()
  ok(action + ': moves what was picked, and never the fixed one', ['r-wash', 'r-chat'].every(id => (after[id] !== undefined) === !!want[id]) && after['r-immu'] === undefined && !Object.keys(after).some(k => k.startsWith('fit')), JSON.stringify(after))
  if (action !== 'Shift none') {
    await p.getByTestId('undo-toast').getByRole('button', { name:'Undo', exact:true }).click(); await p.waitForTimeout(300)
    ok(action + ': Undo puts the others back', JSON.stringify(await moves()) === JSON.stringify(before), JSON.stringify(await moves()))
  }
  await c2.close()
}
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
