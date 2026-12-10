// After a climbing session: the workout sheet opens by itself with your usual
// grades and exercises, saves into the climb's day note; then, home, the
// shower card says you have time, and its countdown rings three times and
// starts the shower unless stopped. Stop or "Not yet" puts it in the Inbox.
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
await new Promise(r => server.listen(4207, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

// 9:40 PM on Dec 9. Climbed 8:40–9:28 at the gym, home since 9:32; the daily
// shower is planned for 9:30 PM; a call at 11 PM.
async function open({ logged = false, busy = false, carried = false } = {}) {
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' })
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  const page = await ctx.newPage()
  page.on('dialog', d => d.accept())
  await page.clock.install({ time: new Date(2026, 11, 9, 21, 40) })
  await page.goto(`http://localhost:4207${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ logged, busy, carried }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (h, m = 0) => new Date(2026, 11, 9, h, m).getTime()
    const HOME = { name: 'Home', lat: 44.0488, lng: -92.4927 }
    set('commitments', [
      { id:'c-pl-gym', text:'Climbing at Roca Climbing & Fitness', date:'2026-12-09', time:'20:40', durationMins:48, cat:'', done:true },
      { id:'c-call', text: busy ? 'Study group' : 'Call Mom', date:'2026-12-09', time: busy ? '21:30' : '23:00', durationMins: busy ? 60 : 30, cat:'', done:false },
      ...(carried ? [{ id:'shifted-r-sh-1', text:'Shower', date:'2026-12-09', time:null, durationMins:null, cat:'health', done:false }] : []),
    ])
    set('commitment_meta', { 'c-pl-gym': { description: 'From your check-ins' }, ...(carried ? { 'shifted-r-sh-1': { description: 'Shifted from 2026-12-08 — ran out of day' } } : {}) })
    set('completions', {}); set('recurring_exceptions', {})
    set('recurring_tasks_v2', [{ id:'r-sh', label:'21:30 — Shower', days:[], startDate:'2026-11-01', cat:'health' }])
    set('recurring_meta', { 'r-sh': { freq:'daily', durationMins:20 } })
    // An earlier climb, written in words: two 5.11s and 40 push-ups.
    const notes = { '2026-12-07_c-old': { date:'2026-12-07', taskId:'c-old', title:'Climbing at Roca Climbing & Fitness', text:'Did two 5.11s and 40 push-ups', at:'2026-12-08T03:00:00.000Z' } }
    if (logged) notes['2026-12-09_c-pl-gym'] = { date:'2026-12-09', taskId:'c-pl-gym', title:'Climbing at Roca Climbing & Fitness', workout: { climbs:[{ grade:'5.9', way:'top', n:1 }], moves:{}, stretches:[] }, at:'2026-12-10T03:35:00.000Z' }
    set('day_notes', notes)
    localStorage.setItem('bloom_saved_places', JSON.stringify([{ id:'p-home', ...HOME, kind:'home' }]))
    localStorage.setItem('bloom_visits', JSON.stringify([{ id:'v-home', ...HOME, start: t(21, 32), end: t(21, 39), fixes: 3 }]))
  }, { logged, busy, carried })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1800)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
  // From here the test moves the clock itself, so the countdown reads exactly.
  await page.clock.pauseAt(new Date(2026, 11, 9, 21, 40, 30))
  return { ctx, page }
}
const read = (page) => page.evaluate(() => ({
  c: JSON.parse(localStorage.getItem('vivian_commitments') || '[]'),
  m: JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}'),
  x: JSON.parse(localStorage.getItem('vivian_recurring_exceptions') || '{}'),
  n: JSON.parse(localStorage.getItem('vivian_day_notes') || '{}'),
}))

{
  console.log('\n— the workout sheet —')
  const { ctx, page } = await open()
  const sheet = page.getByTestId('workout-sheet')
  ok('opens by itself after the climb', await sheet.isVisible())
  const text = await sheet.innerText().catch(() => '')
  ok('says where and asks what you climbed', /Roca Climbing & Fitness/i.test(text) && /What did you climb\?/.test(text), text.slice(0, 160))
  const grades = await page.$$eval('.wk-grade-name', e => e.map(x => x.textContent))
  ok('your grade first, then the ones around it, easiest first', JSON.stringify(grades) === '["5.10","5.10+","5.11-","5.11","5.11+","5.12-"]', JSON.stringify(grades))
  const moves = await page.$$eval('.wk-move', e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim()))
  ok('push-ups (what you do) first, stretches last', /Push-ups/.test(moves[0]) && /Stretches/.test(moves.at(-1)), JSON.stringify(moves))

  await page.getByTestId('grade-5.10').click()
  await page.getByRole('button', { name: 'One more: Up and down' }).click()
  await page.getByRole('button', { name: 'One more: Up and down' }).click()
  ok('+ on 5.10 → up and down ×2', /2 up and down/.test(await page.getByTestId('grade-5.10').innerText()))
  await page.getByTestId('move-pushups').click()
  await page.getByRole('button', { name: 'Same as last time: 40' }).click()
  await page.getByTestId('move-stretch').click()
  await page.getByRole('button', { name: 'Left split' }).click()
  const line = await page.getByTestId('workout-line').innerText()
  ok('the line says what will be saved', line === '2× 5.10 up and down · 40 push-ups · Stretched: left split', line)
  await page.getByTestId('workout-save').click(); await page.waitForTimeout(600)
  const s = await read(page)
  const note = s.n['2026-12-09_c-pl-gym']
  ok('saved on the climb’s day note', note && note.workout?.climbs?.[0]?.grade === '5.10' && note.workout.moves.pushups === 40 && note.workout.stretches[0] === 'Left split', JSON.stringify(note))
  ok('the sheet closes', !(await sheet.isVisible()))

  console.log('\n— then the shower —')
  const ask = page.getByTestId('shower-ask')
  ok('the shower card shows', await ask.isVisible())
  const at = await ask.innerText().catch(() => '')
  ok('"You’ve got time to shower now."', /You’ve got time to shower now\./.test(at), at)
  ok('says the climb, the planned time and the next thing', /You were at Roca Climbing & Fitness until 9:28 PM\./.test(at) && /It was planned for 9:30 PM\./.test(at) && /Nothing else on until 11:00 PM \(Call Mom\)\./.test(at), at)
  await page.getByTestId('shower-yes').click(); await page.waitForTimeout(500)
  let st = await read(page)
  const sh = st.c.find(c => /^c-shower-/.test(c.id))
  ok('today’s 9:30 repeat is set aside', st.x['r-sh:2026-12-09'] === true || Object.keys(st.x).some(k => k.includes('r-sh')), JSON.stringify(st.x))
  ok('the shower goes on the day 5 min from now', sh && sh.date === '2026-12-09' && /^21:45/.test(sh.time || '') && sh.durationMins === 20, JSON.stringify(sh))
  ok('the countdown shows 5:00', (await page.getByTestId('shower-timer-left').innerText().catch(() => '')) === '5:00')
  await page.getByTestId('shower-timer-hide').click()
  ok('× hides it; a small shower pill stays', await page.getByTestId('shower-timer-pill').isVisible() && !(await page.getByTestId('shower-timer').isVisible()))
  await page.clock.runFor(5 * 60000 + 500); await page.waitForTimeout(300)
  ok('at zero it rings, and shows itself again', await page.getByTestId('shower-timer-ringing').isVisible() && /Ring 1 of 3/.test(await page.getByTestId('shower-timer').innerText()))
  await page.clock.runFor(2600); await page.waitForTimeout(200)
  ok('ring 2', /Ring 2 of 3/.test(await page.getByTestId('shower-timer').innerText().catch(() => '')))
  await page.clock.runFor(6000); await page.waitForTimeout(500)
  st = await read(page)
  ok('not stopped → the shower starts', await page.getByTestId('shower-timer').count() === 0 && !!st.m[sh.id]?.startedAt, JSON.stringify(st.m[sh.id]))
  ok('and stays on today', st.c.find(c => c.id === sh.id)?.date === '2026-12-09')
  await ctx.close()
}

{
  console.log('\n— stop the countdown → Inbox —')
  const { ctx, page } = await open({ logged: true })
  ok('already logged: no workout sheet', !(await page.getByTestId('workout-sheet').isVisible()))
  await page.getByTestId('shower-yes').click(); await page.waitForTimeout(400)
  await page.clock.runFor(60000); await page.waitForTimeout(200)
  ok('counting down', (await page.getByTestId('shower-timer-left').innerText()) === '4:00')
  await page.getByTestId('shower-timer-stop').click(); await page.waitForTimeout(500)
  const s = await read(page)
  const sh = s.c.find(c => /^c-shower-/.test(c.id))
  ok('stopped → the shower has no day (Inbox)', sh && sh.date == null && sh.time == null, JSON.stringify(sh))
  ok('the timer is gone', await page.getByTestId('shower-timer').count() === 0 && await page.getByTestId('shower-timer-pill').count() === 0)
  ok('and it isn’t asked again today', !(await page.getByTestId('shower-ask').isVisible()))
  await ctx.close()
}

{
  console.log('\n— busy now: a later time, and "Not yet" —')
  const { ctx, page } = await open({ logged: true, busy: true })
  const ask = page.getByTestId('shower-ask')
  const at = await ask.innerText().catch(() => '')
  ok('names the first gap that fits', /Shower at 10:30 PM\?/.test(at), at)
  ok('the yes button says the time', (await page.getByTestId('shower-yes').innerText()) === 'Yes, at 10:30 PM')
  await page.getByTestId('shower-no').click(); await page.waitForTimeout(500)
  const s = await read(page)
  const sh = s.c.find(c => /^c-shower-/.test(c.id))
  ok('"Not yet" → a Shower with no day (Inbox)', sh && sh.text === 'Shower' && sh.date == null, JSON.stringify(sh))
  ok('no countdown', await page.getByTestId('shower-timer').count() === 0)
  await ctx.close()
}

{
  console.log('\n— carried over from yesterday, plus today’s repeat —')
  const { ctx, page } = await open({ logged: true, carried: true })
  const at = await page.getByTestId('shower-ask').innerText().catch(() => '')
  ok('says since yesterday', /It’s been on your list since yesterday\./.test(at), at)
  await page.getByTestId('shower-yes').click(); await page.waitForTimeout(500)
  const s = await read(page)
  const sh = s.c.find(c => c.id === 'shifted-r-sh-1')
  ok('the carried-over shower gets the time', sh.date === '2026-12-09' && /^21:45/.test(sh.time || ''), JSON.stringify(sh))
  ok('today’s 9:30 repeat is set aside, so there aren’t two', Object.keys(s.x).some(k => k.includes('r-sh')), JSON.stringify(s.x))
  ok('no new shower made', !s.c.some(c => /^c-shower-/.test(c.id)))
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
