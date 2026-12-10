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
  ok('it says what the log showed', (await page.getByTestId('night-app').textContent()).includes('Recent Claude activity'), await page.getByTestId('night-app').textContent())
  ok('it says what closing means', (await page.getByTestId('night-note').textContent()) === 'If you close this, Bloom may check in again in 30 min.')
  ok('the keyboard does not open on its own', !(await page.getByTestId('night-what').evaluate(el => el === document.activeElement)))
  ok('the name is optional', (await page.locator('label:has([data-testid=night-what]) span').textContent()) === 'Name what you’re working on (optional)')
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
  ok('the deadline comes first', (await page.getByTestId('night-bed').textContent()) === 'Bed by 12:05 AM')
  const why = await page.getByTestId('night-why').textContent()
  ok('then the reason: the coffee, and when to leave', why === 'Coffee with Jillian at 9:00 AM tomorrow · Leave by 8:35 AM.', why)
  const need = await page.getByTestId('night-need').textContent()
  ok('what the routine and the task need', need === 'Your routine needs about 37 min. MCAT study has 1h left.', need)
  ok('it adds up: more than the time left', (await page.getByTestId('night-free').textContent()) === 'About 2 min more than the time left before bed.', await page.getByTestId('night-free').textContent())
  ok('the detail is behind a disclosure', !(await page.getByTestId('night-left').isVisible()))
  await page.locator('[data-testid=night-details] summary').click()
  const left = await page.getByTestId('night-left').textContent()
  ok('tonight’s plan, with times', left === 'Shower (20 min), Meds (2 min), Set out clothes (5 min), Wash face (5 min), Brush teeth (5 min), MCAT study (1h).', left)
  ok('it says the routine times are estimates', (await page.getByTestId('night-guess').textContent()) === 'Routine times are estimates. Adjust them in Sleep & evenings.')
  ok('it asks what comes first, before any typing', (await page.getByTestId('night-first').textContent()) === 'What comes first tonight?' && await page.getByTestId('night-what').count() === 0)
  ok('with both as answers', (await page.getByTestId('night-keep').textContent()) === 'Keep MCAT study tonight' && (await page.getByTestId('night-make').textContent()) === 'Make time for Claude')
  await page.getByTestId('night-make').click(); await page.waitForTimeout(300)
  await page.getByTestId('night-what').fill('Bloom')
  const pre = await page.getByTestId('night-preview').textContent()
  ok('a preview first: shower, then Bloom until 11:48 PM', pre === 'Shower first, then Bloom until 11:48 PM.', pre)
  ok('what it would change, to untick', (await page.getByTestId('night-moves').textContent()).includes('Move MCAT study to your Inbox for Thu, Dec 10'))
  ok('nothing moved before Confirm', (await stored(page)).list.find(c => c.id === 'c-mcat')?.date === '2026-12-09')
  await page.locator('[data-testid=night-moves] input').uncheck(); await page.waitForTimeout(200)
  ok('keeping MCAT tonight: no time left for Bloom', (await page.getByTestId('night-preview').textContent()) === 'That leaves no time for Bloom before bed.' && await page.getByTestId('night-confirm-plan').isDisabled())
  await page.locator('[data-testid=night-moves] input').check(); await page.waitForTimeout(200)
  await page.getByTestId('night-confirm-plan').click(); await page.waitForTimeout(500)
  const plan = await page.getByTestId('night-plan').textContent()
  ok('the plan: shower, Bloom until 11:48 PM, the rest, bed', plan === 'Shower first, then Bloom until 11:48 PM. Then Meds, Set out clothes, Wash face and Brush teeth, and bed by 12:05 AM.', plan)
  ok('MCAT study went to tomorrow', (await page.getByTestId('night-moved').textContent()) === 'MCAT study is in your Inbox for Thu, Dec 10.')
  ok('and when the reminder comes', (await page.locator('.mind-note', { hasText: 'Bloom will remind you' }).textContent()) === 'Bloom will remind you at 11:48 PM.')
  const st = await stored(page)
  const mcat = st.list.find(c => c.id === 'c-mcat')
  ok('it is in the Inbox, for tomorrow', mcat && !mcat.date && !mcat.time && st.meta['c-mcat']?.forDate === '2026-12-10', JSON.stringify([mcat, st.meta['c-mcat']]))
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_mind')).nightPlan)
  ok('the plan is kept for its reminder', saved && saved.what === 'Bloom' && saved.untilMs === new Date(2026, 11, 9, 23, 48).getTime(), JSON.stringify(saved))
  await ctx.close()
}
{
  const { ctx, page } = await open(new Date(2026, 11, 9, 22, 30), '?night=Claude', tonightSetup)
  await page.getByTestId('night-keep').click(); await page.waitForTimeout(300)
  await page.getByTestId('night-what').fill('Bloom')
  await page.getByTestId('night-tomorrow').click(); await page.waitForTimeout(500)
  ok('MCAT first: Bloom goes to tomorrow', (await page.getByTestId('night-added').textContent()) === 'Added to your Inbox for Thu, Dec 10.')
  const rest = await page.getByTestId('night-rest').textContent()
  ok('and what is still tonight', rest.startsWith('Still tonight: Shower, Meds') && rest.includes('MCAT study') && rest.endsWith('Bed by 12:05 AM.'), rest)
  const st = await stored(page)
  ok('MCAT study stays on tonight', st.list.find(c => c.id === 'c-mcat')?.date === '2026-12-09')
  ok('Bloom is in the Inbox', st.list.some(c => c.text === 'Bloom' && !c.date))
  await ctx.close()
}

{
  // ChatGPT: a task you keep stays at its time, so the time for Claude ends before it starts.
  const { ctx, page } = await open(new Date(2026, 11, 9, 22, 30), '?night=Claude', () => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [
      { id:'c-coffee', text:'Coffee with Jillian', date:'2026-12-10', time:'09:00', durationMins:60, cat:'', done:false, prepMin:25 },
      { id:'c-mcat', text:'MCAT study', date:'2026-12-09', time:'22:00', durationMins:90, cat:'', done:false },
      { id:'c-call', text:'Call Sam', date:'2026-12-09', time:'23:20', durationMins:10, cat:'', done:false },
    ])
    const m = JSON.parse(localStorage.getItem('vivian_wellness_mind')); m.rules.care = true
    set('wellness_mind', m)
  })
  await page.getByTestId('night-make').click(); await page.waitForTimeout(300)
  await page.getByTestId('night-what').fill('Bloom')
  await page.locator('label.night-move', { hasText: 'Call Sam' }).locator('input').uncheck(); await page.waitForTimeout(200)
  const pre = await page.getByTestId('night-preview').textContent()
  ok('keeping Call Sam at 11:20: Bloom ends when it starts', pre === 'Shower first, then Bloom until 11:20 PM.', pre)
  await page.getByTestId('night-confirm-plan').click(); await page.waitForTimeout(500)
  const plan = await page.getByTestId('night-plan').textContent()
  ok('and the plan keeps it at its time', plan === 'Shower first, then Bloom until 11:20 PM. Then Call Sam at 11:20 PM, Meds, Set out clothes, Wash face and Brush teeth, and bed by 12:05 AM.', plan)
  const st = await stored(page)
  ok('Call Sam stays on tonight, MCAT study moved', st.list.find(c => c.id === 'c-call')?.date === '2026-12-09' && !st.list.find(c => c.id === 'c-mcat')?.date)
  await ctx.close()
}

{
  // Codex: a kept task that ends after bedtime can't leave time for Claude.
  const { ctx, page } = await open(new Date(2026, 11, 9, 22, 30), '?night=Claude', () => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [
      { id:'c-coffee', text:'Coffee with Jillian', date:'2026-12-10', time:'09:00', durationMins:60, cat:'', done:false, prepMin:25 },
      { id:'c-mcat', text:'MCAT study', date:'2026-12-09', time:'22:00', durationMins:90, cat:'', done:false },
      { id:'c-study', text:'Problem set', date:'2026-12-09', time:'23:30', durationMins:60, cat:'', done:false },
    ])
    const m = JSON.parse(localStorage.getItem('vivian_wellness_mind')); m.rules.care = true
    set('wellness_mind', m)
  })
  await page.getByTestId('night-make').click(); await page.waitForTimeout(300)
  await page.locator('label.night-move', { hasText: 'Problem set' }).locator('input').uncheck(); await page.waitForTimeout(200)
  const pre = await page.getByTestId('night-preview').textContent()
  ok('keeping a task that ends after bedtime: it says by how much', pre === 'With Problem set kept, tonight runs 42 min past bedtime.', pre)
  ok('and there is no plan to confirm', await page.getByTestId('night-confirm-plan').isDisabled())
  await ctx.close()
}

console.log('\n— 11:48 PM: the plan’s time is up —')
{
  const { ctx, page } = await open(new Date(2026, 11, 9, 23, 48), '?night=Claude&end=1', () => {
    const m = JSON.parse(localStorage.getItem('vivian_wellness_mind'))
    m.nightPlan = { date: '2026-12-09', what: 'Bloom', app: 'Claude', untilMs: new Date(2026, 11, 9, 23, 48).getTime(), bedMs: new Date(2026, 11, 10, 0, 5).getTime() }
    localStorage.setItem('vivian_wellness_mind', JSON.stringify(m))
  })
  ok('it says the time is up', (await page.getByTestId('night-end').textContent()) === 'The time you set for Bloom is up.', await page.getByTestId('night-end').textContent())
  ok('with the two answers', (await page.getByTestId('night-end-done').textContent()) === 'I’m done' && (await page.getByTestId('night-end-later').textContent()) === 'Put it in my Inbox for tomorrow')
  await page.getByTestId('night-end-later').click(); await page.waitForTimeout(500)
  ok('not done: it waits till tomorrow, in the Inbox', (await page.getByTestId('night-added').textContent()) === 'Added to your Inbox for Thu, Dec 10.' && (await stored(page)).list.some(c => c.text === 'Bloom' && !c.date))
  ok('and the plan is cleared', await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_mind')).nightPlan == null))
  await ctx.close()
}

{
  const { ctx, page } = await open(new Date(2026, 11, 9, 23, 48), '?night=Claude&end=1', () => {
    const m = JSON.parse(localStorage.getItem('vivian_wellness_mind'))
    m.nightPlan = { date: '2026-12-09', what: 'Bloom', app: 'Claude', untilMs: new Date(2026, 11, 9, 23, 48).getTime(), bedMs: new Date(2026, 11, 10, 0, 5).getTime() }
    localStorage.setItem('vivian_wellness_mind', JSON.stringify(m))
  })
  await page.getByTestId('night-end-done').click(); await page.waitForTimeout(500)
  ok('I’m done: it closes, adds nothing, clears the plan', await page.getByTestId('night-sheet').count() === 0 && !(await stored(page)).list.some(c => c.text === 'Bloom')
    && await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_mind')).nightPlan == null))
  // Signed out (as here), an answer isn't kept to send later: it would have no account to go to.
  ok('signed out, no answer is kept for later', await page.evaluate(() => localStorage.getItem('vivian_night_answer_pending') === null))
  await ctx.close()
}

{
  // Codex: the sheet is still open on the confirmed plan when the time-up reminder is tapped.
  const { ctx, page } = await open(new Date(2026, 11, 9, 22, 30), '?night=Claude', tonightSetup)
  await page.getByTestId('night-make').click(); await page.waitForTimeout(300)
  await page.getByTestId('night-what').fill('Bloom')
  await page.getByTestId('night-confirm-plan').click(); await page.waitForTimeout(500)
  ok('the plan is showing', await page.getByTestId('night-plan').isVisible())
  const sent = await page.evaluate(() => {
    if (!navigator.serviceWorker) return false
    navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'notification-click', url: './?night=Claude&end=1' } }))
    return true
  })
  await page.waitForTimeout(400)
  if (sent) ok('tapping the time-up reminder switches the open sheet to it', (await page.getByTestId('night-end').textContent()) === 'The time you set for Bloom is up.')
  else ok('(no service worker object in this browser: skipped)', true)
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
  await page.locator('[data-testid=night-details] summary').click()
  ok('a time you set is used', (await page.getByTestId('night-left').textContent()).includes('Shower (30 min)'))
  ok('and the need adds it up', (await page.getByTestId('night-need').textContent()).startsWith('Your routine needs about 47 min.'))
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
