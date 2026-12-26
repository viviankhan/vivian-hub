// An easier day: medications and fixed plans stay, nothing moves without a tap,
// and one Undo puts everything back (lib/care.js, App's setAside).
import { openOffer } from './_offers.mjs'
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
await new Promise(r => server.listen(4237, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:430,height:1000}, serviceWorkers:'block' })
const page = await ctx.newPage(); page.setDefaultTimeout(4000)
const errors = []; page.on('pageerror', e => errors.push(e.message))
await page.clock.install({ time: new Date(2026, 11, 15, 8, 30) })
await page.goto(`http://localhost:4237${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v)), D = '2026-12-15'
  const c = (id, text, time) => ({ id, text, date:D, time, durationMins:30, cat:'', done:false })
  set('commitments', [c('c-dose', 'Examplex', '10:00'), c('c-fixed', 'Budget sync', '11:00'), c('c-person', 'Catch up', '12:00'), c('c-sort', 'Sort photos', '14:00')])
  set('commitment_meta', { 'c-fixed': { fixed:true }, 'c-person': { person:'Sample Person' } })
  set('med_tasks', { 'c-dose': true })
  set('recurring_tasks_v2', [{ id:'r-sketch', label:'15:00 — Sketch', days:[], startDate:'2026-12-01' }])
  set('recurring_meta', { 'r-sketch': { freq:'daily', durationMins:30 } }); set('completions', {}); set('day_notes', {})
  const low = (day) => ({ id:'k' + day, date:`2026-12-${day}`, mood:1, moodFine:1, ts:new Date(2026, 11, day, 15).toISOString() })
  set('wellness_mind', { since:new Date(2026, 11, 1).getTime(), rules:{} })
  set('wellness_checkins', [low(13), low(14)])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1800)
const day = () => page.evaluate(() => ({
  c: Object.fromEntries(JSON.parse(localStorage.getItem('vivian_commitments')).map(c => [c.id, `${c.date} ${c.time}`])),
  ex: Object.keys(JSON.parse(localStorage.getItem('vivian_recurring_exceptions') || '{}')).length,
}))
const start = await day()
ok('the offer is one line on Today, and opens when tapped', await openOffer(page, 'easy'), (await page.locator('body').innerText()).slice(0, 500))
const items = await page.getByTestId('easy-item').allInnerTexts()
ok('only the two movable plans are listed', items.length === 2 && /Sort photos/.test(items.join()) && /Sketch/.test(items.join()), JSON.stringify(items))
ok('nothing has moved yet', JSON.stringify(await day()) === JSON.stringify(start))
await page.getByTestId('easy-aside').click(); await page.waitForTimeout(700)
const moved = await day()
ok('the picked plans leave today', moved.c['c-sort'] !== start.c['c-sort'] && moved.ex === start.ex + 1, JSON.stringify(moved))
ok('the dose, the fixed plan and the one with a person stay', ['c-dose', 'c-fixed', 'c-person'].every(k => moved.c[k] === start.c[k]))
ok('one message for both', await page.getByText('Moved 2 plans to the inbox.').count() === 1)
await page.getByRole('button', { name: /^Undo$/ }).first().click(); await page.waitForTimeout(900)
ok('one Undo puts both back at their times', JSON.stringify(await day()) === JSON.stringify(start), JSON.stringify(await day()))
ok('no page errors', !errors.length, errors.join())
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
