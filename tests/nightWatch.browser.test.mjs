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

async function open(clock, query = '?night=Claude', setup = null) {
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
  if (setup) await page.evaluate(setup)
  await page.goto(`http://localhost:4199${BASE}${query}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}
const stored = (page) => page.evaluate(() => ({ list: JSON.parse(localStorage.getItem('vivian_commitments') || '[]'), meta: JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}') }))

console.log('\n— 1 AM: it can wait —')
{
  const { ctx, page } = await open(new Date(2026, 11, 10, 1, 0))
  ok('the sheet is open', await page.getByTestId('night-sheet').isVisible())
  ok('it says what the log showed', (await page.getByTestId('night-app').textContent()) === 'Bloom saw Claude in use.', await page.getByTestId('night-app').textContent())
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

console.log('\n— 10:30 PM: coffee tomorrow, MCAT study and the routine tonight —')
// Tomorrow: coffee with Jillian at 9 (leave 25 min early) → bed by 12:05 AM.
// Tonight: MCAT study 10–11:30 PM, and the whole night routine still to do.
const tonightSetup = () => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [
    { id:'c-coffee', text:'Coffee with Jillian', date:'2026-12-10', time:'09:00', durationMins:60, cat:'', done:false, prepMin:25 },
    { id:'c-mcat', text:'MCAT study', date:'2026-12-09', time:'22:00', durationMins:90, cat:'', done:false },
  ])
  const m = JSON.parse(localStorage.getItem('vivian_wellness_mind'))
  m.rules.care = true
  set('wellness_mind', m)
}
{
  const { ctx, page } = await open(new Date(2026, 11, 9, 22, 30), '?night=Claude', tonightSetup)
  const bed = await page.getByTestId('night-bed').textContent()
  ok('why that bedtime: the coffee, and when to leave', bed.startsWith('Bed by 12:05 AM, for Coffee with Jillian at 9:00 AM.') && bed.includes('Leave 8:35 AM'), bed)
  const left = await page.getByTestId('night-left').textContent()
  ok('what is still to do tonight, with times', left === 'Still to do tonight: Shower (20 min), Meds (2 min), Clothes for tomorrow (5 min), Wash face (5 min), Teeth (5 min), MCAT study (1h).', left)
  ok('it adds up: more than the time left', (await page.getByTestId('night-free').textContent()) === 'That’s 2 min more than the time before bed.', await page.getByTestId('night-free').textContent())
  ok('it says the routine times are guesses', (await page.getByTestId('night-guess').textContent()).includes('times are Bloom’s guesses'))
  await page.getByTestId('night-what').fill('Bloom')
  const q = await page.getByTestId('night-first').textContent()
  ok('it asks what comes first', q === 'What comes first tonight: Bloom or MCAT study?', q)
  ok('with both as answers', (await page.getByTestId('night-mine').textContent()) === 'Bloom first' && (await page.getByTestId('night-planned').textContent()) === 'MCAT study first')
  await page.getByTestId('night-mine').click(); await page.waitForTimeout(500)
  const plan = await page.getByTestId('night-plan').textContent()
  ok('the plan: shower, Bloom until 11:48 PM, the rest, bed', plan === 'Shower first. Then Bloom until 11:48 PM. Then Meds, Clothes for tomorrow, Wash face and Teeth, and bed by 12:05 AM.', plan)
  ok('MCAT study goes to tomorrow', (await page.getByTestId('night-moved').textContent()) === 'MCAT study is in your Inbox for Thu, Dec 10.')
  const st = await stored(page)
  const mcat = st.list.find(c => c.id === 'c-mcat')
  ok('it is in the Inbox, for tomorrow', mcat && !mcat.date && !mcat.time && st.meta['c-mcat']?.forDate === '2026-12-10', JSON.stringify([mcat, st.meta['c-mcat']]))
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_mind')).nightPlan)
  ok('the plan is kept for its reminder', saved && saved.what === 'Bloom' && saved.untilMs === new Date(2026, 11, 9, 23, 48).getTime(), JSON.stringify(saved))
  await ctx.close()
}
{
  const { ctx, page } = await open(new Date(2026, 11, 9, 22, 30), '?night=Claude', tonightSetup)
  await page.getByTestId('night-what').fill('Bloom')
  await page.getByTestId('night-planned').click(); await page.waitForTimeout(500)
  ok('MCAT first: Bloom goes to tomorrow', (await page.getByTestId('night-added').textContent()) === 'Added to your Inbox for Thu, Dec 10.')
  const rest = await page.getByTestId('night-rest').textContent()
  ok('and what is still tonight', rest.startsWith('Still tonight: Shower, Meds') && rest.includes('MCAT study') && rest.endsWith('Bed by 12:05 AM.'), rest)
  const st = await stored(page)
  ok('MCAT study stays on tonight', st.list.find(c => c.id === 'c-mcat')?.date === '2026-12-09')
  ok('Bloom is in the Inbox', st.list.some(c => c.text === 'Bloom' && !c.date))
  await ctx.close()
}

console.log('\n— 11:48 PM: the plan’s time is up —')
{
  const { ctx, page } = await open(new Date(2026, 11, 9, 23, 48), '?night=Claude&end=1', () => {
    const m = JSON.parse(localStorage.getItem('vivian_wellness_mind'))
    m.nightPlan = { date: '2026-12-09', what: 'Bloom', app: 'Claude', untilMs: new Date(2026, 11, 9, 23, 48).getTime(), bedMs: new Date(2026, 11, 10, 0, 5).getTime() }
    localStorage.setItem('vivian_wellness_mind', JSON.stringify(m))
  })
  ok('it asks if it is done', (await page.getByTestId('night-end').textContent()) === 'It’s 11:48 PM. Is Bloom done?', await page.getByTestId('night-end').textContent())
  await page.getByTestId('night-end-later').click(); await page.waitForTimeout(500)
  ok('not done: it waits till tomorrow, in the Inbox', (await page.getByTestId('night-added').textContent()) === 'Added to your Inbox for Thu, Dec 10.' && (await stored(page)).list.some(c => c.text === 'Bloom' && !c.date))
  ok('and the plan is cleared', await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_mind')).nightPlan == null))
  await ctx.close()
}

console.log('\n— 6 AM, still inside the night’s window —')
{
  // Wake-up 7:30 → the night of Dec 9 runs 11 PM to 7:30 AM.
  const { ctx, page } = await open(new Date(2026, 11, 10, 6, 0), '?night=Claude', () => {
    const m = JSON.parse(localStorage.getItem('vivian_wellness_mind')); m.rules.wakeTime = '07:30'
    localStorage.setItem('vivian_wellness_mind', JSON.stringify(m))
  })
  await page.getByTestId('night-tomorrow').click(); await page.waitForTimeout(500)
  ok('tomorrow is the morning of that night, not the day after', (await page.getByTestId('night-added').textContent()) === 'Added to your Inbox for Thu, Dec 10.', await page.getByTestId('night-added').textContent())
  await ctx.close()
}

console.log('\n— the routine lengths in settings —')
{
  const { ctx, page } = await open(new Date(2026, 11, 9, 22, 30), '?night=Claude', tonightSetup)
  await page.evaluate(() => {
    const m = JSON.parse(localStorage.getItem('vivian_wellness_mind')); m.rules.careMins = { shower: 30 }
    localStorage.setItem('vivian_wellness_mind', JSON.stringify(m))
  })
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  ok('a time you set is used', (await page.getByTestId('night-left').textContent()).includes('Shower (30 min)'))
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
