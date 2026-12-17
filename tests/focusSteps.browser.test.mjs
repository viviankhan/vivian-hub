// Two morning tasks that overlap (Rise and Shine 8:26–8:56 with five steps,
// Walk Prince from 8:36), seen at 8:37: "now" is drawn once and doesn't sit on
// any title. Then Focus Now on Rise and Shine: the steps are timed one at a
// time, a step can hold steps of its own, and the times are kept.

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
await new Promise(r => server.listen(4219, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS || ''

const ctx = await browser.newContext({ viewport:{ width:430, height:900 }, serviceWorkers: 'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 9, 8, 37) })
await page.goto(`http://localhost:4219${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
  set('recurring_tasks_v2', [
    { id:'r-rise', label:'08:26 — Rise and Shine', days:[], startDate:'2026-11-01' },
    { id:'r-walk', label:'08:36 — Walk Prince', days:[], startDate:'2026-11-01' },
  ])
  set('recurring_meta', {
    'r-rise': { freq:'daily', durationMins:30, subtasks: [
      { id:'s-water', text:'Drink water' }, { id:'s-teeth', text:'Brush teeth' }, { id:'s-face', text:'Wash face' },
      { id:'s-deo', text:'Deodorant applied' }, { id:'s-dress', text:'Get dressed' },
    ] },
    'r-walk': { freq:'daily', durationMins:30 },
  })
  set('step_times', { runs: [
    { task:'r-rise', step:'s-teeth', text:'Brush teeth', ms: 3 * 60000, at: 1 },
    { task:'r-rise', step:'s-teeth', text:'Brush teeth', ms: 3 * 60000, at: 2 },
  ], subs: {} })
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)

console.log('\n— now, once —')
const nods = await page.evaluate(() => document.querySelectorAll('[data-now-nodule]').length)
ok('one now dot on the timeline', nods === 1, `got ${nods}`)
const inTask = await page.locator('[data-testid="now-in-task"]').allInnerTexts()
ok('the time is in the task’s time line, once', inTask.length === 1 && /8:37/.test(inTask[0]), JSON.stringify(inTask))
ok('both titles are whole', await page.getByText('Rise and Shine', { exact: true }).isVisible() && await page.getByText('Walk Prince', { exact: true }).isVisible())
if (SHOTS) await page.screenshot({ path: SHOTS + '/timeline.png' })

console.log('\n— Focus Now with steps —')
await page.getByRole('button', { name: /Focus Now/ }).first().click(); await page.waitForTimeout(600)
const stepNames = await page.locator('[data-testid="focus-step"]').allInnerTexts()
ok('the five steps are headers', stepNames.length === 5, JSON.stringify(stepNames))
const ringSegs = await page.locator('[data-testid="ring-seg"]').count()
ok('the ring has a segment per step', ringSegs === 5, `got ${ringSegs}`)
const cur = await page.locator('[data-testid="focus-step"][data-current="1"]').innerText()
ok('the first step is being timed', /Drink water/.test(cur), cur)
// Brush teeth has been timed twice at 3 min; the other four, never timed, get 5 min each.
ok('a step with a record gets its usual time', /Brush teeth\s*3 min/.test(stepNames[1]), stepNames[1])
if (SHOTS) await page.screenshot({ path: SHOTS + '/focus-start.png' })

await page.clock.runFor(60 * 1000)
await page.locator('[data-testid="focus-step-done"]').first().click(); await page.waitForTimeout(300)
ok('one minute of a 5-minute step: early', /finished early/.test(await page.locator('[data-testid="focus-word"]').innerText()))
const after = await page.locator('[data-testid="focus-step"][data-current="1"]').innerText()
ok('on to the next step', /Brush teeth/.test(after), after)
const brushStartedAt = await page.evaluate(() => JSON.parse(localStorage.getItem('bloom_focus_steps_2026-12-09:r-rise') || '{}').since)
let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_step_times') || '{}'))
const run = (saved.runs || []).find(r => r.step === 's-water')
ok('its time is kept', run && Math.abs(run.ms / 1000 - 60) < 3 && run.task === 'r-rise' && run.day === '2026-12-09', JSON.stringify(run))
let done = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_completions') || '{}'))
ok('and the step is ticked on the task', done['2026-12-09_r-rise~s-water'] === true, JSON.stringify(done))

console.log('\n— a countdown can cross zero before the parent task ends —')
{
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' })
  const p = await context.newPage()
  await p.clock.install({ time: new Date(2026, 11, 14, 8, 0) })
  await p.goto(`http://localhost:4219${BASE}`, { waitUntil:'networkidle' })
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id:'r-short', label:'08:00 — Quick tidy', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-short':{ freq:'daily', durationMins:1, subtasks:[
      { id:'s-first', text:'Put papers away' }, { id:'s-next', text:'Close drawer' },
    ] } })
  })
  await p.reload({ waitUntil:'networkidle' })
  await p.locator('[data-task-row="r-short"]').getByRole('button', { name:'Focus Now', exact:true }).click()
  const timer = p.getByTestId('step-countdown')
  const start = await timer.innerText()
  ok('the step starts with a countdown', /^0:(2[5-9]|30)$/.test(start), start)
  await p.clock.runFor(35000)
  const over = await timer.innerText()
  ok('the step counts up without waiting for the parent task to end', /^\+0:0[4-9]$/.test(over), over)
  await context.close()
}

console.log('\n— steps inside a step —')
await page.locator('[data-testid="focus-substep-add"]').click()
await page.locator('[data-testid="focus-substep-input"]').fill('Floss'); await page.keyboard.press('Enter'); await page.waitForTimeout(200)
await page.locator('[data-testid="focus-substep-add"]').click()
await page.locator('[data-testid="focus-substep-input"]').fill('Brush'); await page.keyboard.press('Enter'); await page.waitForTimeout(300)
ok('two sub-steps under Brush teeth', await page.locator('[data-testid="focus-substep"]').count() === 2)
await page.clock.runFor(30 * 1000)
// Ticking Brush teeth itself lumps both sub-steps into one time.
await page.locator('[data-testid="focus-step-done"]').first().click(); await page.waitForTimeout(300)
saved = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_step_times') || '{}'))
const teeth = (saved.runs || []).filter(r => r.step === 's-teeth' && r.day)
ok('ticking the step records one time for all of it', teeth.length === 1 && Number.isFinite(brushStartedAt) && teeth[0].ms >= 30000 && Math.abs(teeth[0].ms - (teeth[0].at - brushStartedAt)) < 500, JSON.stringify(teeth))
ok('the sub-steps are kept for next time', (saved.subs?.['r-rise']?.['s-teeth'] || []).map(c => c.text).join(',') === 'Floss,Brush', JSON.stringify(saved.subs))
// Wash face keeps its own 5 min, whatever time was saved before it.
await page.clock.runFor(12 * 60 * 1000)
await page.locator('[data-testid="focus-step-done"]').first().click(); await page.waitForTimeout(300)
const w = await page.locator('[data-testid="focus-word"]').innerText()
ok('over its share: completed', /^Completed, good job!$/.test(w), w)
if (SHOTS) await page.screenshot({ path: SHOTS + '/focus-mid.png' })
for (let i = 0; i < 2; i++) { await page.clock.runFor(20 * 1000); await page.locator('[data-testid="focus-step-done"]').first().click(); await page.waitForTimeout(300) }
ok('all done: the ring is whole', await page.locator('[data-testid="ring-whole"]').count() === 1)
done = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_completions') || '{}'))
ok('the last step ticks the task', done['2026-12-09_r-rise'] === true, JSON.stringify(done))
if (SHOTS) await page.screenshot({ path: SHOTS + '/focus-done.png' })

console.log('\n— what the steps usually take —')
{
  const c2 = await browser.newContext({ viewport:{ width:430, height:900 }, serviceWorkers: 'block' })
  const p2 = await c2.newPage()
  await p2.clock.install({ time: new Date(2026, 11, 10, 7, 0) })
  await p2.goto(`http://localhost:4219${BASE}`, { waitUntil:'networkidle' })
  await p2.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id:'r-rise', label:'08:26 — Rise and Shine', days:[], startDate:'2026-11-01' }])
    const steps = [['s-water', 'Drink water', 1], ['s-teeth', 'Brush teeth', 3], ['s-face', 'Wash face', 4]]
    set('recurring_meta', { 'r-rise': { freq:'daily', durationMins:30, subtasks: steps.map(([id, text]) => ({ id, text })) } })
    set('step_times', { runs: steps.flatMap(([step, text, m]) => [1, 2].map(at => ({ task:'r-rise', step, text, ms: m * 60000, at }))), subs: {} })
  })
  await p2.reload({ waitUntil:'networkidle' }); await p2.waitForTimeout(1500)
  const tip = await p2.locator('[data-testid="usual-steps"]').innerText().catch(() => '')
  ok('the task says what its steps usually take', /usually take 8 min/.test(tip) && /Use 8 min/.test(tip), tip)
  await p2.getByRole('button', { name: 'Use 8 min' }).click(); await p2.waitForTimeout(500)
  ok('tapping it sets the task to 8 min', await p2.evaluate(() => document.body.innerText.includes('8:26 – 8:34 AM (8 min)')))
  ok('and the suggestion goes', await p2.locator('[data-testid="usual-steps"]').count() === 0)
  await c2.close()
}

console.log('\n— overdue task on a phone-sized timeline —')
{
  const mobile = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:'block' })
  const p = await mobile.newPage()
  await p.clock.install({ time: new Date(2026, 11, 14, 8, 49) })
  await p.goto(`http://localhost:4219${BASE}`, { waitUntil:'networkidle' })
  await p.evaluate(() => {
    const set = (key, value) => localStorage.setItem('vivian_' + key, JSON.stringify(value))
    for (const key of ['commitment_meta', 'recurring_exceptions', 'completions']) set(key, {})
    set('commitments', [{ id:'c-plain', text:'Clear desk', date:'2026-12-14', time:'07:00', durationMins:15, done:false }])
    set('recurring_tasks_v2', [
      { id:'r-early', label:'08:00 — Morning routine', days:[], startDate:'2026-11-01' },
      { id:'r-later', label:'10:00 — Read notes', days:[], startDate:'2026-11-01' },
    ])
    set('recurring_meta', {
      'r-early':{ freq:'daily', durationMins:30, subtasks:[
        { id:'s-done', text:'Order notes' }, { id:'s-first', text:'Read checklist' }, { id:'s-next', text:'Pack notes' },
      ] },
      'r-later':{ freq:'daily', durationMins:30 },
    })
    set('completions', { '2026-12-14_r-early~s-done':true })
    set('step_times', {
      runs:[{ task:'r-early', step:'s-done', day:'2026-12-14', text:'Order notes', ms:90000, at:1 }],
      subs:{ 'r-early':{ 's-first':[{ id:'s-child', text:'Check first item' }] } },
    })
  })
  await p.reload({ waitUntil:'networkidle' })
  const prompt = p.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
  if (await prompt.isVisible()) await prompt.tap()
  const row = p.locator('[data-task-row="r-early"]')
  const focus = row.getByRole('button', { name:'Focus Now', exact:true })
  const snapshot = () => p.evaluate(() => ({
    shifts: localStorage.getItem('vivian_timeshift_2026-12-14'),
    started: localStorage.getItem('vivian_focusstart_2026-12-14'),
    commitments: localStorage.getItem('vivian_commitments'),
  }))
  const before = await snapshot()
  const planned = row.getByTestId('checklist-step').filter({ hasText:'Pack notes' })
  const completed = row.getByTestId('checklist-step').filter({ hasText:'Order notes' })
  ok('expired planned time does not leave a stray zero', await planned.getByText('Pack notes', { exact:true }).isVisible() && !(await planned.getByText('0', { exact:true }).count()))
  ok('the timeline shows recorded time for a completed step', (await completed.getByTestId('checklist-elapsed').innerText()) === '1:30')
  const visible = await focus.isVisible()
  ok('the overdue row offers Focus Now', visible)
  ok('shifting the rest remains a separate action', await row.getByRole('button', { name:/Start now.*shift the rest/ }).isVisible())
  if (visible) {
    await focus.tap()
    const started = p.getByTestId('focus-step').filter({ hasText:'Read checklist' })
    await started.waitFor()
    ok('Focus opens the overdue task’s checklist', await started.getAttribute('data-current') === '1')
    ok('opening overdue Focus does not reschedule any tasks', JSON.stringify(await snapshot()) === JSON.stringify(before))
    await p.clock.runFor(12000)
    const child = p.getByTestId('focus-substep').filter({ hasText:'Check first item' })
    // Dec 17: a step keeps its own time even when the task's slot has gone by
    // (Read checklist, never timed, 5 min); the task's end moves instead.
    ok('the overdue nested timer counts down from its step\'s own time', /4:4[789]/.test(await child.innerText()))
    ok('the main clock matches the nested countdown', /4:4[789]/.test(await p.getByTestId('step-countdown').innerText()))
    ok('Focus has no add-time buttons', await p.getByRole('button', { name:/^\+(5|10|15)m$/ }).count() === 0)
    await child.getByTestId('focus-substep-done').tap()
    ok('ticking a sub-step keeps its actual elapsed time', /✓ 0:1[123]/.test(await child.innerText()))
    ok('timing and ticking do not move the scheduled window', JSON.stringify(await snapshot()) === JSON.stringify(before))
  }
  await p.getByRole('button', { name:'Exit focus', exact:true }).click()
  await p.locator('[data-task-row="c-plain"]').getByRole('button', { name:'Focus Now', exact:true }).tap()
  ok('a one-off task also shows overtime', /^\+/.test(await p.getByTestId('focus-task-clock').innerText()))
  ok('a one-off task no longer offers manual extra time', await p.getByRole('button', { name:/^\+(5|10|15)m$/ }).count() === 0)
  await mobile.close()
}

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
