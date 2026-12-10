// After bedtime (components/Mind.jsx NightWatchSheet): opened from the
// "Hey, get off Claude" notification (?night=Claude).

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
await new Promise(r => server.listen(4199, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

async function open(clock, query = '?night=Claude') {
  const ctx = await browser.newContext({ viewport:{ width: 390, height: 844 }, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: clock })
  await page.goto(`http://localhost:4199${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {})
    set('recurring_exceptions', {}); set('completions', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('wellness_mind', { since: new Date(2026, 11, 1).getTime(), rules: { wakeTime:'', care:false, askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false } })
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await page.goto(`http://localhost:4199${BASE}${query}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}
const stored = (page) => page.evaluate(() => ({ list: JSON.parse(localStorage.getItem('vivian_commitments') || '[]'), meta: JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}') }))

console.log('\n— 1 AM: it can wait —')
{
  const { ctx, page } = await open(new Date(2026, 11, 10, 1, 0))
  ok('the sheet is open', await page.getByTestId('night-sheet').isVisible())
  ok('it says what the log showed', (await page.getByTestId('night-app').textContent()) === 'Bloom saw Claude in use after your bedtime.', await page.getByTestId('night-app').textContent())
  ok('it says what no answer means', (await page.getByTestId('night-note').textContent()).includes('counts it as urgent and checks in 30 minutes later'))
  ok('the box is ready to type in', await page.getByTestId('night-what').evaluate(el => el === document.activeElement))
  await page.getByTestId('night-what').fill('Fixing the Inbox')
  await page.getByTestId('night-tomorrow').click(); await page.waitForTimeout(500)
  const added = await page.getByTestId('night-added').textContent()
  ok('after midnight, tomorrow is the day you wake into', added === 'Added to your Inbox for Thu, Dec 10.', added)
  const { list, meta } = await stored(page)
  const t = list.find(c => c.text === 'Fixing the Inbox')
  ok('it is an Inbox task, no day or time', t && !t.date && !t.time, JSON.stringify(t))
  ok('kept for that day', t && meta[t.id]?.forDate === '2026-12-10', JSON.stringify(t && meta[t.id]))
  await page.getByTestId('night-close').click(); await page.waitForTimeout(300)
  ok('Close closes it', await page.getByTestId('night-sheet').count() === 0)
  await ctx.close()
}

console.log('\n— before midnight, with nothing typed —')
{
  const { ctx, page } = await open(new Date(2026, 11, 9, 23, 30), '?night=YouTube')
  ok('it names the app from the notification', (await page.getByTestId('night-app').textContent()).includes('YouTube'))
  await page.getByTestId('night-tomorrow').click(); await page.waitForTimeout(500)
  ok('tomorrow is the next day', (await page.getByTestId('night-added').textContent()) === 'Added to your Inbox for Thu, Dec 10.')
  const { list } = await stored(page)
  ok('a task named for the app when nothing was typed', list.some(c => c.text === 'What I was doing on YouTube' && !c.date), JSON.stringify(list.map(c => c.text)))
  await ctx.close()
}

console.log('\n— urgent, and Escape —')
{
  const { ctx, page } = await open(new Date(2026, 11, 10, 1, 0))
  await page.getByTestId('night-what').fill('Grant figure')
  await page.getByTestId('night-urgent').click(); await page.waitForTimeout(300)
  ok('urgent closes it', await page.getByTestId('night-sheet').count() === 0)
  ok('and adds nothing', !(await stored(page)).list.some(c => c.text === 'Grant figure'))
  await ctx.close()
}
{
  const { ctx, page } = await open(new Date(2026, 11, 10, 1, 0))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok('Escape closes it', await page.getByTestId('night-sheet').count() === 0)
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
