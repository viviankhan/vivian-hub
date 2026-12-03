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
await new Promise(r => server.listen(4203, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const ctx = await browser.newContext({ viewport:{width:430,height:900}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 2, 12, 25) })   // Wed 2 Dec 2026, 12:25 PM
await page.goto(`http://localhost:4203${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => { localStorage.setItem('vivian_commitments', '[]'); localStorage.setItem('vivian_recurring_tasks_v2', '[]') })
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

const s = await saved()
const row = t => s.rows.find(r => r.text === t)
ok('all three were added', ['Mouse handling training', 'Stain', 'Already started'].every(t => row(t)), JSON.stringify(s.rows.map(r => r.text)))
ok('9:00–10:30, added at 12:25: checked off', row('Mouse handling training')?.done === true && s.ticks[row('Mouse handling training')?.id] === true, JSON.stringify(row('Mouse handling training')))
ok('…and logged, so it counts toward stats', s.log.some(e => e.label === 'Mouse handling training'))
ok('later today: still open', row('Stain')?.done === false && !s.ticks[row('Stain')?.id], JSON.stringify(row('Stain')))
ok('started but not over: still open', row('Already started')?.done === false && !s.ticks[row('Already started')?.id], JSON.stringify(row('Already started')))
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
