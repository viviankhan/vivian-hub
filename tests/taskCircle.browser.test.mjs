// The circle on a task (TaskCheck.jsx), on a phone: one tap is done, two taps
// are "Didn't get to it", empty says nothing. The same on every row of Today,
// on the Calendar and for a medication, with one Undo, and kept after a reload.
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
await new Promise(r => server.listen(0, '127.0.0.1', r))
const URL_ = `http://127.0.0.1:${server.address().port}${BASE}`
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const same = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), `\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`)

const DAY = '2026-12-16', YESTERDAY = '2026-12-15', TOMORROW = '2026-12-17'
const task = (id, text, date, time, o = {}) => ({ id, text, date, time, durationMins:20, cat:'', done:false, ...o })
const seed = {
  commitments: [task('c-a', 'Email the lab', DAY, '14:00'), task('c-done', 'Water plants', DAY, '09:20', { done:true }), task('c-any', 'Buy stamps', DAY, null), task('c-old', 'Read a chapter', YESTERDAY, '10:00'), task('c-big', 'Conference', YESTERDAY, '13:00', { durationMins:180 }), task('c-in1', 'Poster talk', YESTERDAY, '13:30'), task('c-in2', 'Panel', YESTERDAY, '14:40'), task('c-list', 'Get ready', DAY, '15:00'), task('c-next', 'Pack slides', TOMORROW, '10:00')],
  commitment_meta: { 'c-list':{ subtasks:[{ id:'p', text:'Pyjamas', done:true }, { id:'f', text:'Face', done:false }] } }, recurring_tasks_v2: [{ id:'r-wind', label:'20:00 — Wind down', days:[], startDate:null }, { id:'r-walk', label:'18:00 — Walk', days:[], startDate:null }, { id:'r-med', label:'19:10 — Vitamin D', days:[], startDate:null }],
  recurring_meta: { 'r-wind':{ freq:'daily', durationMins:30, subtasks:[{ id:'t', text:'Brush teeth' }, { id:'w', text:'Wash up' }, { id:'c', text:'Clothes' }] }, 'r-walk':{ freq:'daily', durationMins:20 }, 'r-med':{ freq:'daily', durationMins:5 } },
  recurring_exceptions: {}, step_times: { runs:[], subs:{ 'r-wind':{ t:[{ id:'fl', text:'Floss' }] } } }, completions: { 'c-done':true }, log: [], med_tasks: { 'r-med':true },
  day_notes: { [`${YESTERDAY}_r-walk`]:{ notDone:true, didntHappen:true, title:'Walk', date:YESTERDAY, taskId:'r-walk' } },
  wellness_mind: { since:Date.now(), rules:{ morning:false, goodnight:false, care:false, askMissed:false, askCheckins:false, askLateNights:false, askBody:false } },
}
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
await ctx.route('**/*', r => r.request().url().startsWith(URL_) ? r.continue() : r.abort())
const page = await ctx.newPage(); page.setDefaultTimeout(8000)
const errors = []; page.on('pageerror', e => errors.push(String(e)))
await page.clock.install({ time: new Date(2026, 11, 16, 12, 0) })
await page.goto(URL_, { waitUntil:'networkidle' })
await page.evaluate(s => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem('vivian_' + k, JSON.stringify(v)) }, seed)
const load = async (day) => {
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(500)
  if (day) { await page.locator(`[data-daykey="${day}"]`).first().click(); await page.waitForTimeout(500) }
}
await load()
const read = (k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const circle = (id) => page.locator(`[data-task-row="${id}"]`).first().locator('.task-check').first()
const state = (id) => circle(id).getAttribute('data-state')
const hit = async (c, times) => { await c.evaluate(el => el.scrollIntoView({ block:'center' })); await page.waitForTimeout(150); for (let i = 0; i < times; i++) await c.tap(); await page.waitForTimeout(700) }
const undo = async () => { await page.getByTestId('undo-toast').getByRole('button', { name:'Undo', exact:true }).tap(); await page.waitForTimeout(600) }
const note = async (id, day = DAY) => (await read('day_notes'))?.[`${day}_${id}`] || null
const ticked = async (id) => (await read('commitments')).find(c => c.id === id).done
const SHOTS = process.env.SHOTS

console.log('\n— a task with a time —')
ok('starts empty', await state('c-a') === 'empty')
await hit(circle('c-a'), 1)
ok('one tap: done', await state('c-a') === 'done' && await ticked('c-a') === true)
await hit(circle('c-a'), 1)
ok('again: empty', await state('c-a') === 'empty' && await ticked('c-a') === false)
const logs = (await read('log')).length
await hit(circle('c-a'), 2)
ok('two taps: didn’t get to it', await state('c-a') === 'missed' && (await note('c-a'))?.notDone === true, JSON.stringify(await note('c-a')))
ok('…never ticked on the way', await ticked('c-a') === false && (await read('log')).length === logs)
ok('…and says so in those words', /Didn’t get to it/.test(await page.locator('[data-task-row="c-a"]').first().innerText()))
await undo()
ok('one Undo: empty again', await state('c-a') === 'empty' && !(await note('c-a'))?.notDone)
await hit(circle('c-a'), 2); await hit(circle('c-a'), 1)
ok('from there, one tap: done, and the other is gone', await state('c-a') === 'done' && !(await note('c-a'))?.notDone)
await hit(circle('c-a'), 2)
ok('two taps on a done one: not ticked, didn’t get to it', await state('c-a') === 'missed' && await ticked('c-a') === false)
await undo()
ok('one Undo: done again', await state('c-a') === 'done' && await ticked('c-a') === true && !(await note('c-a'))?.notDone)
await hit(circle('c-a'), 2); await hit(circle('c-a'), 2)
ok('two taps twice: empty', await state('c-a') === 'empty' && !(await note('c-a'))?.notDone)

console.log('\n— no time, repeating, a medication —')
for (const id of ['c-any', 'r-walk']) {
  await hit(circle(id), 2)
  ok(`${id}: two taps`, await state(id) === 'missed' && (await note(id))?.notDone === true)
}
await hit(circle('r-med'), 2)
ok('a dose: the same circle, kept as the dose’s own answer', await state('r-med') === 'missed' && (await note('r-med'))?.skipped === true, JSON.stringify(await note('r-med')))
ok('…and nothing pops up to ask about it', !(await page.getByTestId('med-unticked').isVisible()) && !(await page.locator('.mind-scrim').isVisible()))
if (SHOTS) { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path:SHOTS + '/circles.png', fullPage:true }) }
await hit(circle('r-med'), 1)
ok('taken after all', await state('r-med') === 'done' && (await note('r-med'))?.skipped !== true)
await circle('c-a').evaluate(el => el.scrollIntoView({ block:'center' })); await circle('c-a').tap(); await load()
ok('a tap just before leaving is kept', await state('c-a') === 'done')
ok('kept after a reload', await state('c-any') === 'missed' && await state('r-walk') === 'missed')

console.log('\n— steps, and what is below —')
const boxes = (id) => page.locator(`[data-task-row="${id}"]`).first().locator('.step-box').evaluateAll(l => l.map(x => x.dataset.state).join())
const line = async (id, text, n) => { const r = page.locator(`[data-task-row="${id}"]`).first().locator('.step-tap').filter({ hasText:text }).first(); await r.evaluate(el => el.scrollIntoView({ block:'center' })); for (let i = 0; i < n; i++) await r.getByText(text, { exact:true }).tap(); await page.waitForTimeout(700) }
same('they start empty', await boxes('r-wind'), 'empty,empty,empty,empty')
await line('r-wind', 'Clothes', 1)
same('one tap on a step: done', await boxes('r-wind'), 'empty,empty,empty,done')
await line('r-wind', 'Brush teeth', 2)
same('two taps on a step: the minus, and on the step inside it', await boxes('r-wind'), 'missed,missed,empty,done')
ok('…kept for that step', (await note('r-wind~t'))?.notDone === true && await state('r-wind') === 'empty')
await undo()
same('one Undo', await boxes('r-wind'), 'empty,empty,empty,done')
await hit(circle('r-wind'), 2)
same('two taps on the task: everything not ticked', await boxes('r-wind'), 'missed,missed,missed,done')
if (SHOTS) await page.screenshot({ path:SHOTS + '/steps.png' })
await line('r-wind', 'Wash up', 1)
same('a tap on one of those: done', await boxes('r-wind'), 'missed,missed,done,done')
await hit(circle('r-wind'), 2)
same('taken off the task, off those too', await boxes('r-wind'), 'empty,empty,done,done')
await line('r-wind', 'Wash up', 2)
same('two taps on a ticked step', await boxes('r-wind'), 'empty,empty,missed,done')
await line('r-wind', 'Wash up', 1); await line('r-wind', 'Wash up', 1)
ok('ticked, then un-ticked: nothing said', await boxes('r-wind') === 'empty,empty,empty,done' && !(await note('r-wind~w')))
await line('c-list', 'Pyjamas', 2)
same('a one-off’s ticked step', await boxes('c-list'), 'missed,empty')
ok('…is un-ticked where it is kept', (await read('commitment_meta'))['c-list'].subtasks[0].done === false)
await undo()
same('one Undo puts both back', await boxes('c-list'), 'done,empty')
await hit(circle('c-list'), 2)
same('the task', await boxes('c-list'), 'done,missed')
await load()
same('kept after a reload', await boxes('c-list'), 'done,missed')
await page.locator('[data-task-row="c-list"]').first().getByText('Get ready', { exact:true }).tap(); await page.waitForTimeout(700)
const sheet = page.locator('.subtask-editor-row .step-box')
same('its sheet shows the same', await sheet.evaluateAll(l => l.map(x => x.dataset.state).join()), 'done,missed')
await sheet.first().tap(); await sheet.first().tap(); await page.waitForTimeout(700)
ok('two taps count there too', await sheet.first().getAttribute('data-state') === 'missed' && (await note('c-list~p'))?.notDone === true)
await load()

console.log('\n— other days —')
await load(YESTERDAY)
ok('a past one nobody answered is only empty', await state('c-old') === 'empty' && !/didn’t get|missed/i.test(await page.locator('[data-task-row="c-old"]').first().innerText()))
ok('an old “Cancel task” reads the same as the rest', await state('r-walk') === 'missed' && /Didn’t get to it/.test(await page.locator('[data-task-row="r-walk"]').first().innerText()))
const band = page.getByTestId('band-check').first()
await hit(band, 2)
ok('two taps on an event holding others: they get it too', await band.getAttribute('data-state') === 'missed' && await state('c-in1') === 'missed' && await state('c-in2') === 'missed' && !(await note('c-in1', YESTERDAY)))
await hit(circle('c-in1'), 1)
ok('…one of them can still be ticked', await state('c-in1') === 'done' && await state('c-in2') === 'missed')
await hit(band, 2)
ok('…and it comes off with it', await state('c-in2') !== 'missed')
await load(TOMORROW)
await hit(circle('c-next'), 1)
ok('a day that hasn’t come has only the one tap', await state('c-next') === 'done')

console.log('\n— the Calendar, and the theme’s own icon —')
await load()
await page.evaluate(() => { localStorage.setItem('vivian_tab', 'calendar') })
await page.locator('.nav-btn', { hasText:'Calendar' }).first().dispatchEvent('click'); await page.waitForTimeout(700)
await page.locator('.cal-day, .cal-cell').filter({ hasText:/^16/ }).first().click(); await page.waitForTimeout(500)
const cal = page.locator('.task-check[aria-label^="Email the lab"]').first()
same('and its steps', await page.locator('.step-box').evaluateAll(l => l.map(x => x.dataset.state).join()), 'missed,missed')
ok('the Calendar shows the same', await cal.getAttribute('data-state') === 'done')
await hit(cal, 2)
ok('and two taps there count everywhere', await cal.getAttribute('data-state') === 'missed' && (await note('c-a'))?.notDone === true && await ticked('c-a') === false)
const today = async () => { await page.locator('.bottom-nav-btn', { hasText:'Timeline' }).first().tap(); await page.waitForTimeout(500) }
const look = async (theme, icon) => {
  await page.getByRole('button', { name:'Settings', exact:true }).first().tap(); await page.getByTestId('settings-list').locator('b', { hasText:/^Look$/ }).tap()
  await page.getByRole('button', { name:new RegExp('^' + theme) }).first().tap()
  if (icon) await page.getByTestId('done-picks').getByRole('button', { name:icon, exact:true }).tap()
  await page.waitForTimeout(400)
  if (SHOTS) await page.screenshot({ path:`${SHOTS}/look-${theme}.png` })
  await page.getByRole('button', { name:'Close settings' }).tap(); await today()
}
await today()
await look('Winter', 'Snowflake')
ok('Winter has its own done icon', await circle('c-done').locator('svg').count() === 1)
if (SHOTS) { await circle('c-done').evaluate(el => el.scrollIntoView({ block:'center' })); await page.waitForTimeout(300); await page.screenshot({ path:SHOTS + '/winter.png' }) }
await look('Spring')
ok('Spring still has the check mark', (await circle('c-done').innerText()).trim() === '✓')
await look('Winter')
ok('and Winter kept its own', await circle('c-done').locator('svg').count() === 1)
same('no errors', errors, [])
console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close(); process.exit(fail ? 1 : 0)
