// The study page: findings from the records, predictions written down, scored, and your marks kept.
import { openAsk, openView } from './insightsView.mjs'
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
await new Promise(r => server.listen(4193, r))
const browser = await chromium.launch(process.env.BLOOM_CHROMIUM ? { executablePath: process.env.BLOOM_CHROMIUM } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 8, 15, 0) })
await page.goto(`http://localhost:4193${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const key = (i) => { const d = new Date(2026, 11, 8 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const checkins = []
  for (let i = 0; i < 12; i++) {
    checkins.push({ id: 'm' + i, date: key(i), mood: 2, moodFine: 2.2, emotions: [], note: '', photos: [], ts: new Date(2026, 11, 8 - i, 9, 0).toISOString() })
    checkins.push({ id: 'e' + i, date: key(i), mood: 4, moodFine: 4.1, emotions: [], note: '', photos: [], ts: new Date(2026, 11, 8 - i, 20, 0).toISOString() })
  }
  set('wellness_checkins', checkins)
  set('commitments', []); set('commitment_meta', {})
  set('recurring_tasks_v2', [{ id: 'r-b', label: '7:35 AM — Breakfast', days: [], startDate: null }, { id: 'r-m', label: '8:00 PM — Take notes', days: [], startDate: null }])
  set('recurring_meta', { 'r-b': { freq: 'daily', durationMins: 15 }, 'r-m': { freq: 'daily', durationMins: 15 } })
  const done = {}; for (let i = 1; i < 12; i++) done[`${key(i)}_r-m`] = true
  done[key(4) + '_r-b'] = true
  set('completions', done)
  const notes = {}
  for (const i of [1, 2, 3, 4, 5, 6]) notes[key(i) + '_r-b'] = { date: key(i), taskId: 'r-b', notDone: true }
  for (const id of ['call-back', 'future', 'during', 'removed', 'dismissed', 'moved', 'split']) notes[key(0) + '_' + id] = { date: key(0), taskId: id, notDone: true }
  set('day_notes', notes)
  set('recurring_exceptions', { ['r-b@' + key(5)]: true })
  const repeats = JSON.parse(localStorage.getItem('vivian_recurring_tasks_v2'))
  set('recurring_tasks_v2', [...repeats,{ id:'r-new', label:'09:00 — Recent repeat with early start', days:[], startDate:key(6), createdAt:key(0)+'T12:00:00' }])
  const recurringMeta = JSON.parse(localStorage.getItem('vivian_recurring_meta'))
  set('recurring_meta', {...recurringMeta,'r-new':{freq:'daily',durationMins:30}})
  const one = (id, text, time) => ({ id, text, date:key(0), time, durationMins:15 })
  set('commitments', [
    { id: 'deferred:' + key(6) + ':r-b', text: 'Deferred meal', date: '2026-12-09', time: '07:35', durationMins: 15 },
    one('call-back','Call back','09:10'),
    one('automatic','Automatic check fixture','09:40'),
    one('future','Future fixture','20:00'),
    one('during','Still in progress','14:57'),
    one('removed','Removed fixture','10:10'),
    one('dismissed','Cut and dismissed fixture','11:05'),
    one('moved','Shifted fixture','19:00'),
    one('paused','Active paused Focus','12:00'),
    one('split','Later split slot','12:40'),

  ])
  set('commitment_meta', { automatic:{autoComplete:true}, split:{extraSlots:[{time:'17:00',durationMins:30}]} })
  set('deleted_' + key(0), ['removed'])
  set('timeshift_' + key(0), { moved:11*60+40, 'split@1':14*60 })
  localStorage.setItem('bloom_focus_pauses', JSON.stringify({ [key(0)+':paused']:{pausedAt:new Date(key(0)+'T12:05:00').getTime(),pauses:[]} }))
  localStorage.setItem('bloom_off_dismissed_' + key(0), JSON.stringify(['dismissed']))
  // Yesterday Bloom predicted today's mood; today's average is about 2.2 so far (the 8 PM one has not happened).
  set('study', { since: key(11), predictions: { [key(1)]: [{ id: key(1) + ':mood', kind: 'mood', forDate: key(1), lo: 2.5, hi: 3.9, text: 'If you log a mood, it will average between 2.5 and 3.9.', basis: 'test' }, { id: key(1) + ':wake', kind: 'wake', forDate: key(1), lo: 400, hi: 460, text: 'You will first pick up your phone between 6:40 AM and 7:40 AM.', basis: 'test' }, { id: key(1) + ':slip', kind: 'slip', forDate: key(1), text: 'Old guess: a morning plan will not happen.', basis: 'test' }] } })
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await page.waitForTimeout(900)
// The older notebook is a fold on the page about you, and the dated records are a view of their own.
ok('Insights opens on the three blobs', await page.locator('[data-testid="study"]').count() === 1 && await page.getByTestId('lv-map').isVisible())
const unfold = async () => { await openView(page, 'study'); await page.evaluate(() => { document.querySelector('[data-testid="study-more"]').open = true }) }
await openView(page, 'study')
ok('the older notebook starts folded', !(await page.locator('[data-testid="study-finding"]').first().isVisible()))
await unfold()
const text = async () => page.locator('[data-testid="study"]').innerText()
const found = await page.$$eval('[data-testid="study-finding"]', e => e.map(x => x.innerText))
ok('it states your mood, with what it rests on', found.some(t => /Your mood has been okay on average lately/.test(t) && /From 12 days/.test(t)), JSON.stringify(found).slice(0, 400))
ok('and, with a week of records, when in the day it dips', found.some(t => /give your evenings the highest mood ratings and your mornings the lowest[\s\S]*good across \d+ check-ins, compared with low/.test(t)), JSON.stringify(found).slice(0, 600))
ok('does not render old task guesses', !found.some(t => /plan that slips most|of what you plan/i.test(t)) && !/Old guess/.test(await text()))
await openView(page, 'records')
const pattern = page.getByTestId('task-pattern')
ok('3 marked, excluding canceled and deferred dates and the empty one', await pattern.count() === 1 && /Breakfast.*3 of the 4 times with an answer/s.test(await pattern.innerText()), await pattern.allInnerTexts())
await pattern.locator('summary').click()
ok('shows marked, unchecked and checked-off dates separately', /Didn’t get to it: Dec 5, Dec 6, Dec 7[\s\S]*Left empty: Dec 8[\s\S]*Done: Dec 4/.test(await pattern.innerText()), await pattern.innerText())
const oneOff = page.getByTestId('task-one-offs')
await oneOff.locator('summary').click()
ok('only eligible one-off counts; paused Focus, final shifted slot, future, running, automatic and moved-out rows excluded', (await oneOff.locator('li').allInnerTexts()).join('') === 'Call back, Dec 8', await oneOff.locator('li').allTextContents())
ok('new backdated repeat did not create historical misses', !(await pattern.allInnerTexts()).some(s => /Recent repeat/.test(s)))
ok('the total keeps marked, automatic and empty apart', /4 you didn’t get to.*1 ticked by the clock.*1 left empty/.test(await page.getByTestId('task-patterns-coverage').innerText()), await page.getByTestId('task-patterns-coverage').innerText())
ok('an empty circle is not written down as anything', await page.evaluate(() => !Object.keys(JSON.parse(localStorage.getItem('vivian_day_notes') || '{}')).some(k=>k.endsWith('2026-12-08_r-b')) &&
  !('call-back' in JSON.parse(localStorage.getItem('vivian_completions') || '{}'))))
await page.getByRole('tab', { name: 'Custom…' }).click()
await page.locator('.tf-custom input').first().fill('2026-12-07')
ok('narrower dates with two misses do not show a repeated pattern', await pattern.count() === 0 && await page.getByText('Nothing repeated in this range.').isVisible())
await page.getByRole('tab', { name: '7 days' }).click()
ok('restoring the timeframe restores the evidence', await pattern.count() === 1)
ok('no horizontal overflow at phone width', await page.locator('.task-patterns').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
await unfold()
ok('tomorrow\'s predictions are written down', Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_study'))).predictions).includes('2026-12-09'))
ok('how the guesses went is on the front, and what goes together is under Synthesize: neither is here again', !/guesses landed|What tends to follow|alongside your mood/.test(await text()), await text())
await page.locator('[data-testid="study-finding"]').first().getByRole('button', { name: 'This is wrong' }).click(); await page.waitForTimeout(400)
ok('"This is wrong" is kept', Object.values(JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_study'))).feedback || {}).includes('no') && /You’ve corrected this/.test(await text()))
ok('it says what it is still learning, with no countdown', /What I’m still learning/i.test(await text()) && !/Opens after/.test(await text()))
// Ask it something, and answer what it asks.
await openAsk(page)
await page.locator('[data-testid="study-ask-input"]').fill('How was my mood the last 3 days?'); await page.locator('[data-testid="study-ask-go"]').click(); await page.waitForTimeout(400)
ok('it answers a question from the records', /Your mood the last 3 days was [a-z ]+ on average over 3 days/.test(await page.locator('[data-testid="study-answer"]').innerText().catch(() => '')), await page.locator('[data-testid="study-answer"]').innerText().catch(() => 'none'))
await page.locator('[data-testid="study-ask-input"]').fill('breakfast'); await page.locator('[data-testid="study-ask-go"]').click(); await page.waitForTimeout(400)
ok('and finds things by name, showing what it rests on', /“breakfast” appears 1 time/.test(await page.locator('[data-testid="study-answer"]').innerText()) && await page.locator('[data-testid="study-answer"] .study-ev').count() === 1, await page.locator('[data-testid="study-answer"]').innerText().catch(() => 'none'))
await unfold()
const qn = page.locator('[data-testid="study-question"]').first()
ok('Bloom asks you something', await qn.count() === 1, await text())
const asked = await qn.locator('p').innerText()
await qn.locator('.study-opts button').first().click(); await page.waitForTimeout(400)
ok('your answer is kept and shown', /things you’ve told me/i.test(await text()) && Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_study'))).answers || {}).length === 1 && !(await page.locator('[data-testid="study-question"] p').allInnerTexts()).includes(asked))
await openView(page, 'records')
// Crossing the scheduled end while this same screen remains open refreshes the outcome.
await page.clock.fastForward(13 * 60 * 1000)
const liveOneOff = page.getByTestId('task-one-offs'); await liveOneOff.evaluate(e => { e.open = true })
ok('unchecked active task becomes missed only after its scheduled end without a reload',
  (await liveOneOff.locator('li').allTextContents()).some(line => /Still in progress/.test(line)), await liveOneOff.innerText())
await page.evaluate(() => {
  const pauses = JSON.parse(localStorage.getItem('bloom_focus_pauses'))
  const key = Object.keys(pauses).find(k => k.endsWith(':paused'))
  pauses[key].closedAt = Date.now()
  localStorage.setItem('bloom_focus_pauses', JSON.stringify(pauses))
  window.dispatchEvent(new Event('bloom-day-edits'))
})
ok('closing Focus makes the elapsed unchecked task eligible without resetting its pause history',
  /2 left empty/.test(await page.getByTestId('task-patterns-coverage').innerText()))
ok('split task stays ineligible before the final shifted segment', !(await liveOneOff.locator('li').allTextContents()).some(line => /Later split slot/.test(line)))
// A second fixture: at least five distinct, past days on each side.
await page.evaluate(() => {
  const keys = Array.from({length:14}, (_, i) => {
    const d = new Date(2026, 11, 7 - i, 12)
    return (d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'))
  })
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [])
  set('recurring_exceptions', {})
  set('completions', Object.fromEntries(keys.slice(0,7).map(key => [key + '_r-b', true])))
  set('day_notes', Object.fromEntries(keys.slice(7).map(key => [key + '_r-b', { date:key, taskId:'r-b', notDone:true }])))
  // A separate, untimed Look back note is not a timed mood observation.
  set('wellness_day_recall_' + keys[0], [{ id:'recall-note', date:keys[0], mood:1, health:2, timePrecision:'unknown' }])
  set('wellness_checkins', keys.filter((key, i) => i !== 6 && i !== 13).map(key => ({
    id:key, date:key, ts:new Date(key + 'T12:00:00').toISOString(), mood:keys.indexOf(key) < 7 ? 4 : 2,
    note:'Private note must not appear in task comparison', photos:[], emotions:[],
  })))
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1000)
await page.locator('.nav-btn', { hasText:'Insights' }).first().dispatchEvent('click')
await page.waitForTimeout(600); await openView(page, 'records')
const compare = page.getByTestId('task-mood-pattern')
await page.getByRole('tab', { name:'7 days', exact:true }).click()
ok('no task/mood association in a range without enough matched days', await compare.count() === 0)
await page.getByRole('tab', { name:'30 days', exact:true }).click()
await compare.locator('summary').click()
const compared = await compare.innerText()
ok('comparison gives both logged averages and evidence coverage', /mood good on average, from 6 of 7 days/.test(compared) && /mood low on average, from 6 of 7 days/.test(compared), compared)
ok('comparison filters unchecked and automatic outcomes, shows no private notes and does not assert causation', !/Private note/.test(compared) &&
  /leaves out empty circles, ticks by the clock/.test(compared) && /doesn’t tell us whether/.test(compared))
ok('comparison fits at phone width', await compare.evaluate(el => el.scrollWidth <= el.clientWidth+1))
// The current Timeline shortened a 60-minute plan to the five observed step
// minutes; while still inside the nominal hour, Insights uses the shown end.
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const task = 'step-clock'
  set('commitments', [{ id:task, date:'2026-12-08', time:'14:45', durationMins:60,
    text:'Step-adjusted appointment' }])
  set('commitment_meta', { [task]:{ fixed:false, subtasks:[{id:'warmup', text:'Warmup'}] } })
  set('step_times', { runs:[{ task, day:'2026-12-07', step:'warmup', text:'Warmup', ms:300000, planMs:300000, at:Date.now() - 86400000 }], subs:{}, plans:{}, manualChecks:{} })
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1000)
for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
await page.locator('.nav-btn', { hasText:'Today' }).first().dispatchEvent('click')
const stepClock = await page.locator('[data-task-row="step-clock"]').innerText()
ok('Timeline renders the observed five-minute window', /2:45 – 2:50 PM \(5 min\)/.test(stepClock), stepClock)
await page.locator('.nav-btn', { hasText:'Insights' }).first().dispatchEvent('click')
await page.waitForTimeout(600); await openView(page, 'records')
// It is counted from 2:50 on, so passing 3:45, the nominal end, adds nothing.
const emptyNow = async () => (await page.getByTestId('task-patterns-coverage').innerText()).match(/(\d+) left empty/)?.[1]
const countedAt = await emptyNow()
await page.clock.fastForward(45 * 60 * 1000); await page.waitForTimeout(300)
ok('Insights uses that shortened window instead of the old nominal hour', !!countedAt && await emptyNow() === countedAt, [countedAt, await emptyNow()])
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
