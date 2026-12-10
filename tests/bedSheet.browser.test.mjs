// Before bed (components/Mind.jsx BedSheet): what tomorrow needs from tonight,
// opened by the hour-before notification (?bed=DATE).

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
await new Promise(r => server.listen(4198, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

// Wednesday 9:30 PM. Tomorrow: coffee with Jillian at 9 (leave 25 min early),
// and lab work that overlaps it.
async function open(query = '?bed=2026-12-09') {
  const ctx = await browser.newContext({ viewport:{ width: 390, height: 844 }, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: new Date(2026, 11, 9, 21, 30) })
  await page.goto(`http://localhost:4198${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
    set('commitments', [
      { id:'c-coffee', text:'Coffee with Jillian', date:'2026-12-10', time:'09:00', durationMins:60, cat:'', done:false, prepMin:25 },
      { id:'c-flow', text:'Flow run', date:'2026-12-10', time:'09:30', durationMins:150, cat:'', done:false },
      { id:'c-stain', text:'Stain plates', date:'2026-12-10', time:'11:00', durationMins:120, cat:'', done:false },
    ])
    set('commitment_meta', { 'c-coffee': { location: { name: 'Cafe', lat: 41.79, lng: -87.6 } } })
    set('recurring_exceptions', {}); set('completions', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('wellness_mind', { since: t(1, 0), rules: { wakeTime:'', care:false, askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false } })
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await page.goto(`http://localhost:4198${BASE}${query}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}

console.log('\n— the hour-before notification opens Before bed —')
{
  const { ctx, page } = await open()
  const sheet = page.getByTestId('bed-sheet')
  ok('the sheet is open', await sheet.isVisible())
  ok('bed by 12:05 AM: leave 8:35 for coffee at 9, 8½ hours before', (await page.getByTestId('bed-by').textContent()) === 'Bed by 12:05 AM', await page.getByTestId('bed-by').textContent())
  ok('and how long that is from now', (await page.getByTestId('bed-until').textContent()) === 'In 2h 35m.', await page.getByTestId('bed-until').textContent())
  const steps = await page.getByTestId('bed-steps').innerText()
  ok('the working: coffee, leave, bed', /9:00 AM\s+Coffee with Jillian/.test(steps) && /8:35 AM\s+Leave · the task says leave 25 min early/.test(steps) && /12:05 AM\s+Bed · 8½ hours of sleep before that/.test(steps), steps)
  ok('it says what it doesn’t know yet', await page.getByTestId('bed-unknown-ready').isVisible())
  ok('both overlaps are listed', await page.getByTestId('bed-overlap').count() === 2)
  const first = await page.getByTestId('bed-overlap').first().textContent()
  ok('coffee and the flow run, with their times', /Coffee with Jillian \(9:00 AM–10:00 AM\) and Flow run \(9:30 AM–12:00 PM\)/.test(first), first)
  await page.getByTestId('bed-keep').first().click(); await page.waitForTimeout(300)
  ok('Leave both: that one goes', await page.getByTestId('bed-overlap').count() === 1)
  const mind = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_mind') || '{}'))
  ok('and is remembered', Object.keys(mind.answered || {}).some(k => k.startsWith('overlap:2026-12-09:')), JSON.stringify(Object.keys(mind.answered || {})))
  await page.getByRole('button', { name: 'Change Stain plates' }).click(); await page.waitForTimeout(600)
  ok('Change: the sheet closes', await sheet.count() === 0)
  ok('and Today shows tomorrow, with its tasks', (await page.locator('body').innerText()).includes('Stain plates'))
  await ctx.close()
}

console.log('\n— Escape and Close —')
{
  const { ctx, page } = await open()
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  ok('Escape closes it', await page.getByTestId('bed-sheet').count() === 0)
  await ctx.close()
}

console.log('\n— nothing tomorrow morning —')
{
  const { ctx, page } = await open('?bed=2026-12-12')
  ok('it says there is nothing to work out', /Nothing on tomorrow morning/.test(await page.getByTestId('bed-sheet').innerText()))
  await page.getByTestId('bed-close').click(); await page.waitForTimeout(200)
  ok('Close closes it', await page.getByTestId('bed-sheet').count() === 0)
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
