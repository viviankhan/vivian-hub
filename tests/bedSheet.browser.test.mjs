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
async function open(query = '?bed=2026-12-09', commitments = null) {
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
  if (commitments) await page.evaluate((c) => localStorage.setItem('vivian_commitments', JSON.stringify(c)), commitments)
  await page.goto(`http://localhost:4198${BASE}${query}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}

console.log('\n— the hour-before notification opens Before bed —')
{
  const { ctx, page } = await open()
  const sheet = page.getByTestId('bed-sheet')
  ok('the sheet is open', await sheet.isVisible())
  ok('bed by 12:05 AM, after midnight so with the day', (await page.getByTestId('bed-by').textContent()) === 'Bed by 12:05 AM (Thu)', await page.getByTestId('bed-by').textContent())
  ok('the deadline is the biggest type on the sheet', await page.evaluate(() => { const by = parseFloat(getComputedStyle(document.querySelector('[data-testid=bed-by]')).fontSize); return [...document.querySelectorAll('[data-testid=bed-sheet] *')].every(el => el.closest('[data-testid=bed-by]') || parseFloat(getComputedStyle(el).fontSize) < by) }))
  ok('marked as an estimate (getting ready isn’t known)', (await page.getByTestId('bed-estimate').textContent()) === 'Estimate')
  ok('and how long that is from now', (await page.getByTestId('bed-until').textContent()) === '2h 35m until bedtime.', await page.getByTestId('bed-until').textContent())
  const steps = await page.getByTestId('bed-steps').innerText()
  ok('the steps, earliest first: leave by, then the coffee', /^8:35 AM · Leave by\s*25 min from this task’s Prep time\.\s*9:00 AM · Coffee with Jillian$/.test(steps.trim()), steps)
  ok('what it doesn’t know yet', (await page.getByTestId('bed-unknown-ready').textContent()) === 'This estimate uses your leave time. Getting ready may mean an earlier bedtime.')
  ok('no sleep line without a real wake-up time', await page.getByTestId('bed-sleep').count() === 0)
  ok('it asks once what to do', (await page.getByTestId('bed-overlaps').innerText()).split('What would you like to do?').length === 2)
  ok('both overlaps are listed', await page.getByTestId('bed-overlap').count() === 2)
  const first = await page.getByTestId('bed-overlap').first().textContent()
  ok('coffee and the flow run, with their times', /Coffee with Jillian \(9:00 AM–10:00 AM\) and Flow run \(9:30 AM–12:00 PM\)/.test(first), first)
  ok('the first pair’s choices are open, the next one’s folded', await page.locator('[data-testid=bed-overlap] details').first().evaluate(d => d.open) && !(await page.locator('[data-testid=bed-overlap] details').nth(1).evaluate(d => d.open)))
  await page.getByTestId('bed-keep').first().click(); await page.waitForTimeout(300)
  ok('Keep both for now: that one goes', await page.getByTestId('bed-overlap').count() === 1)
  const mind = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_mind') || '{}'))
  ok('and is remembered', Object.keys(mind.answered || {}).some(k => k.startsWith('overlap:2026-12-09:')), JSON.stringify(Object.keys(mind.answered || {})))
  await page.getByRole('button', { name: 'Open Stain plates' }).click(); await page.waitForTimeout(600)
  ok('Open: the sheet closes', await sheet.count() === 0)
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

console.log('\n— the keyboard stays in the sheet —')
{
  const { ctx, page } = await open()
  await page.getByTestId('bed-close').focus()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    if (!(await page.evaluate(() => !!document.activeElement?.closest('[data-testid=bed-sheet]')))) { ok('Tab stays inside', false, `after ${i + 1} Tabs`); break }
    if (i === 11) ok('Tab stays inside', true)
  }
  ok('it is a modal dialog', (await page.getByTestId('bed-sheet').getAttribute('aria-modal')) === 'true')
  await ctx.close()
}

console.log('\n— a wake-up after the first thing —')
{
  const { ctx, page } = await open('?bed=2026-12-09', [
    { id:'c-wake', text:'Wake up', date:'2026-12-10', time:'08:00', durationMins:5, cat:'', done:false },
    { id:'c-call', text:'Call with Sam', date:'2026-12-10', time:'07:00', durationMins:30, cat:'', done:false },
  ])
  ok('it says the two disagree', (await page.getByTestId('bed-conflict').innerText()).includes('Your wake-up is set for 8:00 AM. Call with Sam starts at 7:00 AM.'))
  ok('and works back from the call, as an estimate', (await page.getByTestId('bed-by').textContent()) === 'Bed by 10:30 PM' && await page.getByTestId('bed-estimate').isVisible(), await page.getByTestId('bed-by').textContent())
  await page.getByTestId('bed-conflict-review').click(); await page.waitForTimeout(600)
  ok('Review wake-up opens tomorrow', await page.getByTestId('bed-sheet').count() === 0)
  await ctx.close()
}

console.log('\n— overlaps with no morning plans —')
{
  const { ctx, page } = await open('?bed=2026-12-09', [
    { id:'c-a', text:'Call', date:'2026-12-10', time:'16:00', durationMins:60, cat:'', done:false },
    { id:'c-b', text:'Workshop', date:'2026-12-10', time:'16:30', durationMins:60, cat:'', done:false },
  ])
  ok('no bedtime: “No morning plans”', (await page.getByTestId('bed-none').textContent()) === 'No morning plans')
  ok('the afternoon overlap is still there', (await page.getByTestId('bed-overlap').count()) === 1 && (await page.getByTestId('bed-overlap').textContent()).includes('Call (4:00 PM–5:00 PM) and Workshop (4:30 PM–5:30 PM)'))
  await ctx.close()
}

console.log('\n— a sleep period on the schedule —')
{
  const { ctx, page } = await open('?bed=2026-12-09', [
    { id:'c-coffee', text:'Coffee with Jillian', date:'2026-12-10', time:'09:00', durationMins:60, cat:'', done:false, prepMin:25 },
    { id:'c-sleep', text:'Sleep', date:'2026-12-09', time:'23:00', durationMins:480, cat:'', done:false },
  ])
  ok('both bedtimes, with where each comes from', (await page.getByTestId('bed-by').textContent()) === 'Bed by 12:05 AM (Thu)' && (await page.getByTestId('bed-scheduled').innerText()).includes('Your schedule has Sleep at 11:00 PM. The time above works back from tomorrow morning.'))
  await ctx.close()
}

console.log('\n— nothing tomorrow —')
{
  const { ctx, page } = await open('?bed=2026-12-12')
  ok('it says there are no morning plans', (await page.getByTestId('bed-none').textContent()) === 'No morning plans')
  await page.getByTestId('bed-close').click(); await page.waitForTimeout(200)
  ok('Close closes it', await page.getByTestId('bed-sheet').count() === 0)
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
