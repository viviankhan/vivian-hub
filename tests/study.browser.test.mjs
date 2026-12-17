// The study page: findings from the records, predictions written down, scored, and your marks kept.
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
  set('day_notes', notes)
  set('recurring_exceptions', { ['r-b@' + key(5)]: true })
  set('commitments', [{ id: 'deferred:' + key(6) + ':r-b', text: 'Deferred meal', date: '2026-12-09', time: '07:35', durationMins: 15 }])
  // Yesterday Bloom predicted today's mood; today's average is about 2.2 so far (the 8 PM one has not happened).
  set('study', { since: key(11), predictions: { [key(1)]: [{ id: key(1) + ':mood', kind: 'mood', forDate: key(1), lo: 2.5, hi: 3.9, text: 'If you log a mood, it will average between 2.5 and 3.9.', basis: 'test' }, { id: key(1) + ':wake', kind: 'wake', forDate: key(1), lo: 400, hi: 460, text: 'You will first pick up your phone between 6:40 AM and 7:40 AM.', basis: 'test' }, { id: key(1) + ':slip', kind: 'slip', forDate: key(1), text: 'Old guess: a morning plan will not happen.', basis: 'test' }] } })
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await page.waitForTimeout(900)
const text = async () => page.locator('[data-testid="study"]').innerText()
ok('Insights opens on the study of you', await page.locator('[data-testid="study"]').count() === 1 && /Day 12 of observation/.test(await text()), (await text().catch(() => 'none')).slice(0, 200))
const found = await page.$$eval('[data-testid="study-finding"]', e => e.map(x => x.innerText))
ok('it states your mood, with what it rests on', found.some(t => /Your logged mood averages 3\.\d of 5/.test(t) && /from 12 days/.test(t)), JSON.stringify(found).slice(0, 400))
ok('and, with a week of records, when in the day it dips', found.some(t => /lowest in the mornings \(2\.2\) and highest in the evenings \(4\.1\)/.test(t)), JSON.stringify(found).slice(0, 600))
ok('does not render old task guesses', !found.some(t => /plan that slips most|of what you plan/i.test(t)) && !/Old guess/.test(await text()))
const pattern = page.getByTestId('task-pattern')
ok('3 distinct explicit misses, denominator 4 excludes unknown/canceled/deferred', await pattern.count() === 1 && /Breakfast.*3 of 4 recorded outcomes marked missed/s.test(await pattern.innerText()), await pattern.allInnerTexts())
await pattern.locator('summary').click()
ok('expand reports three dates, confirmed done and unknown separately', /Marked missed: Dec 5, Dec 6, Dec 7[\s\S]*Recorded done: Dec 4[\s\S]*Without a confirmed outcome: Dec 8/.test(await pattern.innerText()), await pattern.innerText())
await page.getByRole('tab', { name: 'Custom…' }).click()
await page.locator('.tf-custom input').first().fill('2026-12-07')
ok('narrower dates with only one miss do not show a report', await pattern.count() === 0 && await page.getByText('No repeated misses recorded in this range yet.').isVisible())
await page.getByRole('tab', { name: '7 days' }).click()
ok('restoring the timeframe restores the evidence', await pattern.count() === 1)
ok('no horizontal overflow at phone width', await page.locator('.task-patterns').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
ok('tomorrow\'s predictions are written down', await page.locator('[data-testid="study-prediction"]').count() >= 1 && Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_study'))).predictions).includes('2026-12-09'))
ok('yesterday\'s were checked: the mood one came true, the wake one had nothing to check', /1 of 1 predictions came true/.test(await text()) && /nothing recorded to check it against/.test(await text()), (await page.locator('[data-testid="study-score"]').innerText().catch(() => 'no score')))
await page.locator('[data-testid="study-finding"]').first().getByRole('button', { name: 'Not me' }).click(); await page.waitForTimeout(400)
ok('"Not me" is kept', Object.values(JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_study'))).feedback || {}).includes('no') && /You said this isn’t you/.test(await text()))
ok('it says what more days will open', /still out of reach/i.test(await text()) && /what follows what/i.test(await text()))
// Ask it something, and answer what it asks.
await page.locator('[data-testid="study-ask-input"]').fill('How was my mood the last 3 days?'); await page.locator('[data-testid="study-ask-go"]').click(); await page.waitForTimeout(400)
ok('it answers a question from the records', /Your mood the last 3 days averaged 3\.\d of 5 over 3 days/.test(await page.locator('[data-testid="study-answer"]').innerText().catch(() => '')), await page.locator('[data-testid="study-answer"]').innerText().catch(() => 'none'))
await page.locator('[data-testid="study-ask-input"]').fill('breakfast'); await page.locator('[data-testid="study-ask-go"]').click(); await page.waitForTimeout(400)
ok('and finds things by name, showing what it rests on', /“breakfast” appears 1 time/.test(await page.locator('[data-testid="study-answer"]').innerText()) && await page.locator('[data-testid="study-answer"] .study-ev').count() === 1, await page.locator('[data-testid="study-answer"]').innerText().catch(() => 'none'))
const qn = page.locator('[data-testid="study-question"]').first()
ok('Bloom asks you something', await qn.count() === 1, await text())
const asked = await qn.locator('p').innerText()
await qn.locator('.study-opts button').first().click(); await page.waitForTimeout(400)
ok('your answer is kept and shown', /what you have told it/i.test(await text()) && Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_study'))).answers || {}).length === 1 && !(await page.locator('[data-testid="study-question"] p').allInnerTexts()).includes(asked))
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
const compare = page.getByTestId('task-mood-pattern')
await page.getByRole('tab', { name:'7 days', exact:true }).click()
ok('no task/mood association in a range without enough matched days', await compare.count() === 0)
await page.getByRole('tab', { name:'30 days', exact:true }).click()
await compare.locator('summary').click()
const compared = await compare.innerText()
ok('comparison gives both logged averages and evidence coverage', /4.0\/5 average mood, from 6 of 7 days/.test(compared) && /2.0\/5 average mood, from 6 of 7 days/.test(compared), compared)
ok('comparison shows no private notes, and does not assert which caused the other', !/Private note/.test(compared) && /doesn’t tell us whether/.test(compared))
ok('comparison fits at phone width', await compare.evaluate(el => el.scrollWidth <= el.clientWidth+1))
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
