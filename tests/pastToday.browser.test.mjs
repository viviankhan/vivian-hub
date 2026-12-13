// Adding a task whose time has already ended today lands it checked off,
// the same as adding one to a day that's already gone. One that hasn't ended
// yet stays open. (src/lib/alreadyOver.js, App's addCommitment)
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
await new Promise(r => server.listen(4241, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const ctx = await browser.newContext({ viewport:{width:430,height:900}, serviceWorkers:'block' })
await ctx.route("**/*", route => route.request().url().startsWith("http://localhost:4241") ? route.continue() : route.abort())
const page = await ctx.newPage()
page.setDefaultTimeout(8000)
await page.clock.install({ time: new Date(2026, 11, 2, 12, 25) })   // Wed 2 Dec 2026, 12:25 PM
await page.goto(`http://localhost:4241${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  localStorage.setItem('vivian_commitments', JSON.stringify([
    {id:'c-backfill', text:'Moved workshop', date:'2026-12-02', time:'15:00', durationMins:45, done:false},
    {id:'c-missed', text:'Missed appointment', date:'2026-12-02', time:'08:00', durationMins:45, done:false},
  ]))
  localStorage.setItem('vivian_recurring_tasks_v2', '[]')
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(600)

async function add(text, start, end) {
  await page.locator('.today-fab').click(); await page.waitForTimeout(300)
  await page.locator('input[placeholder="What\'s happening?"]').fill(text)
  await page.getByText('Add a time', { exact:true }).last().click(); await page.waitForTimeout(200)
  const fields = page.locator('input[inputmode="text"][autocomplete="off"]')
  await fields.nth(0).fill(start); await fields.nth(0).blur()
  await fields.nth(1).fill(end); await fields.nth(1).blur()
  await page.waitForTimeout(150)
  await page.getByRole('button', { name:/^Add to / }).last().click(); await page.waitForTimeout(600)
}
const saved = () => page.evaluate(() => ({
  rows: JSON.parse(localStorage.getItem('vivian_commitments') || '[]'),
  ticks: JSON.parse(localStorage.getItem('vivian_completions') || '{}'),
  log: JSON.parse(localStorage.getItem('vivian_log') || '[]'),
}))

await add('Mouse handling training', '9:00 AM', '10:30 AM')
await add('Stain', '1:00 PM', '4:45 PM')
await add('Already started', '12:00 PM', '1:00 PM')

async function edit(text, start, end) {
  await page.getByText(text, {exact:true}).first().click()
  if (start || end) await page.getByText('3:00 PM – 3:45 PM', {exact:true}).last().click()
  const fields = page.locator('input[inputmode="text"][autocomplete="off"]')
  if (start) { await fields.nth(0).fill(start); await fields.nth(0).blur() }
  if (end) { await fields.nth(1).fill(end); await fields.nth(1).blur() }
  await page.getByRole('button', {name:'Save changes', exact:true }).click({timeout:8000})
  const shiftNone = page.getByRole('button', {name:'Shift none', exact:true})
  if (await shiftNone.isVisible()) await shiftNone.click()
  await page.waitForTimeout(350)
}
await edit('Moved workshop', '10:15 AM', '11:00 AM')
await edit('Missed appointment')
await page.reload({ waitUntil:'networkidle' })
const s = await saved()
const row = t => s.rows.find(r => r.text === t)
ok('all three were added', ['Mouse handling training', 'Stain', 'Already started'].every(t => row(t)), JSON.stringify(s.rows.map(r => r.text)))
ok('9:00–10:30, added at 12:25: checked off', row('Mouse handling training')?.done === true && s.ticks[row('Mouse handling training')?.id] === true, JSON.stringify(row('Mouse handling training')))
ok('…and logged, so it counts toward stats', s.log.some(e => e.label === 'Mouse handling training'))
ok('later today: still open', row('Stain')?.done === false && !s.ticks[row('Stain')?.id], JSON.stringify(row('Stain')))
ok('started but not over: still open', row('Already started')?.done === false && !s.ticks[row('Already started')?.id], JSON.stringify(row('Already started')))
ok('explicitly moved to a finished time: saved done and stays done after reload',
  row('Moved workshop')?.time?.slice(0,5) === '10:15' && row('Moved workshop')?.done === true &&
  s.ticks['c-backfill'] === true, JSON.stringify(row('Moved workshop')))
ok('the historical move counts only once', s.log.filter(e => e.storageKey === 'c-backfill').length === 1)
ok('merely opening or saving a missed appointment never assumes it happened', row('Missed appointment')?.done === false && !s.ticks['c-missed'])
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
