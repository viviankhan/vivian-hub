// Focus Now is only a look until you tap Start now: nothing moves, nothing is
// recorded, no time counts. Start now there is Today's own Start now: it asks
// what else should move when it runs into something, and one Undo puts it back.
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { focusStart, startFocus } from './_focus.mjs'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const base = '/bloom/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png' }
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  if (!path.startsWith(base)) { res.writeHead(404); res.end(); return }
  const target = resolve(dist, path.slice(base.length))
  const file = target.startsWith(dist + sep) && extname(target) && existsSync(target) ? target : join(dist, 'index.html')
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}${base}`
let browser, passed = 0, failed = 0
const ok = (name, good, seen = '') => { console.log(`${good ? 'ok' : 'FAIL'} ${name}${good ? '' : ' ' + seen}`); if (good) passed++; else failed++ }
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} not ${JSON.stringify(b)}`)
const DAY = '2026-12-15'
const SHOTS = process.env.SHOT_DIR || ''
const SIZES = [[320, 568], [390, 844], [430, 932]]

const one = (id, text, time, durationMins, meta = null, more = {}) => ({ c:{ id, text, date:DAY, time, durationMins, done:false, ...more }, meta })
const rep = (id, text, time, durationMins, meta = {}) => ({ r:{ id, label:`${time} — ${text}`, days:[], startDate:'2026-12-01' }, meta:{ freq:'daily', durationMins, ...meta } })
const steps = (...names) => ({ description:'', subtasks:names.map((text, i) => ({ id:'t' + (i + 1), text, done:false })) })
// Tidy desk (with steps) at 10:00, then Read right after it, a fixed Dentist, and Water plants after that.
const DAYPLAN = [one('c-tidy', 'Tidy desk', '10:00', 30, steps('Papers', 'Pens')), rep('r-read', 'Read', '10:30 AM', 30), one('c-pin', 'Dentist', '11:15', 30, { fixed:true }), rep('r-water', 'Water plants', '11:45 AM', 15)]

try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {})
  const open = async (clock, items, { size = SIZES[1], store = {}, query = '' } = {}) => {
    const ctx = await browser.newContext({ viewport:{ width:size[0], height:size[1] }, deviceScaleFactor:2, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago' })
    await ctx.route(u => !['127.0.0.1', 'localhost'].includes(u.hostname), r => r.abort())
    const page = await ctx.newPage()
    page.setDefaultTimeout(10000)
    await page.clock.install({ time:new Date(`${DAY}T${clock}:00-06:00`) })
    await page.goto(url, { waitUntil:'networkidle' })
    await page.evaluate(([items, store]) => {
      const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
      set('commitments', items.filter(x => x.c).map(x => x.c))
      set('commitment_meta', Object.fromEntries(items.filter(x => x.c && x.meta).map(x => [x.c.id, x.meta])))
      set('recurring_tasks_v2', items.filter(x => x.r).map(x => x.r))
      set('recurring_meta', Object.fromEntries(items.filter(x => x.r).map(x => [x.r.id, x.meta])))
      set('completions', {}); set('recurring_exceptions', {})
      set('wellness_mind', { since:Date.now(), rules:{ morning:false, goodnight:false, askMissed:false, askCheckins:false, askLateNights:false, askBody:false } })
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, JSON.stringify(v))
    }, [items, store])
    await page.goto(url + query, { waitUntil:'networkidle' })
    if (query) await page.reload({ waitUntil:'networkidle' })
    const skip = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
    if (await skip.isVisible()) await skip.tap()
    return { ctx, page }
  }
  const settle = page => page.waitForTimeout(500)
  const row = (page, id) => page.locator(`[data-task-row="${id}"]`).first()
  const focusNow = (page, id) => row(page, id).getByRole('button', { name:'Focus Now', exact:true })
  const day = page => page.locator('[data-task-row]').evaluateAll(els => Object.fromEntries(els.map(e => [e.dataset.taskRow, +e.dataset.startMins]).sort()))
  const screen = page => page.getByTestId('focus-steps').or(page.getByTestId('focus-plain'))
  const running = page => screen(page).getByRole('button', { name:/Pause/ })
  const exit = async page => { await page.getByRole('button', { name:'Exit focus', exact:true }).tap(); await screen(page).waitFor({ state:'detached' }) }
  const chooser = page => page.getByTestId('shift-choice')
  const undo = async page => { await page.getByTestId('undo-toast').getByRole('button', { name:'Undo', exact:true }).tap(); await settle(page) }
  // Everything the app keeps on this device, but for its record of how long
  // Bloom itself was open and an empty settings entry it makes by itself.
  const dump = page => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => !['bloom_presence', 'vivian_wellness_presence', 'bloom_use_local', 'vivian_bloom_use', 'vivian_ui_prefs'].includes(k)).sort().map(k => [k, localStorage.getItem(k)])))
  const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]).map(k => `${k}: ${a[k]} -> ${b[k]}`)
  const started = (page, id) => page.evaluate(k => JSON.parse(localStorage.getItem('bloom_focus_pauses') || '{}')[k]?.startedAt ?? null, `${DAY}:${id}`)
  const clockText = page => page.getByTestId('step-countdown').or(page.getByTestId('focus-task-clock')).innerText()

  console.log('\n— looking changes nothing, from every way in —')
  const late = [one('c-tidy', 'Tidy desk', '09:00', 25, steps('Papers', 'Pens')), one('c-plain', 'Clear inbox', '09:30', 20)]
  const routes = [
    ['a task whose time is now', '10:10', DAYPLAN, async p => focusNow(p, 'c-tidy').tap()],
    ['an overdue task', '10:10', late, async p => focusNow(p, 'c-tidy').tap()],
    ['an overdue task with no steps', '10:10', late, async p => focusNow(p, 'c-plain').tap()],
    ['the next task, before its time', '09:40', DAYPLAN, async p => focusNow(p, 'c-tidy').tap()],
    ['its editor', '10:10', DAYPLAN, async p => { await row(p, 'c-tidy').getByText('Tidy desk', { exact:true }).first().tap(); await p.locator('button:not([data-task-row] button)').filter({ hasText:/^\s*Focus Now\s*$/ }).tap() }],
    ['the ?now=1 link', '10:10', DAYPLAN, null],
    ['Do this now', '10:10', DAYPLAN, async p => p.getByTestId('do-now-card').tap()],
  ]
  for (const size of SIZES) for (const [name, clock, items, go] of routes) {
    const { ctx, page } = await open(clock, items, { size })
    if (name === 'Do this now' && !await page.getByTestId('do-now-card').count()) { console.log(`     ${size[0]}: the Do this now card is not on the day`); await ctx.close(); continue }
    await settle(page)
    const before = await dump(page), was = await day(page)
    if (go) await go(page)
    else await page.goto(url + '?now=1', { waitUntil:'networkidle' })
    await focusStart(page).waitFor(); await settle(page)
    const at = await clockText(page)
    await page.clock.runFor(3 * 60000)
    ok(`${size[0]} ${name}: opens with one Start now, and the clock waits`, await focusStart(page).count() === 1 && await running(page).count() === 0 && await clockText(page) === at, at + ' ' + await clockText(page))
    const b = await focusStart(page).boundingBox()
    ok(`${size[0]} ${name}: Start now is 44px and on the screen`, b.height >= 44 && b.x >= 0 && b.x + b.width <= size[0] && b.y >= 0 && b.y + b.height <= size[1], JSON.stringify(b))
    if (SHOTS && name === 'a task whose time is now') await page.screenshot({ path:`${SHOTS}/preview-${size[0]}.png` })
    if (SHOTS && name === 'an overdue task with no steps') await page.screenshot({ path:`${SHOTS}/preview-plain-${size[0]}.png` })
    await exit(page); await settle(page)
    eq(`${size[0]} ${name}: closed, everything stored is as it was`, diff(before, await dump(page)), [])
    eq(`${size[0]} ${name}: and so is the day`, await day(page), was)
    await ctx.close()
  }

  console.log('\n— Start now with nothing in the way —')
  for (const size of SIZES) {
    const { ctx, page } = await open('10:10', [one('c-tidy', 'Tidy desk', '10:00', 25, steps('Papers', 'Pens')), rep('r-later', 'Read', '2:00 PM', 30)], { size })
    await focusNow(page, 'c-tidy').tap()
    await focusStart(page).tap(); await settle(page)
    ok(`${size[0]} it starts with no question`, await chooser(page).count() === 0 && await running(page).isVisible())
    eq(`${size[0]} it moves to now, and nothing else does`, await day(page), { 'c-tidy':610, 'r-later':840 })
    const at = await started(page, 'c-tidy')
    ok(`${size[0]} when it began is kept apart from the plan`, Math.abs(at - Date.parse(`${DAY}T10:10:00-06:00`)) < 60000, String(at))
    await page.clock.runFor(60000)
    ok(`${size[0]} the clock counts`, /^(1:0\d|0:59)$/.test(await clockText(page)), await clockText(page))
    if (SHOTS) await page.screenshot({ path:`${SHOTS}/running-${size[0]}.png` })
    await ctx.close()
  }
  {
    // At its time there is nothing to move, whatever comes after it.
    const { ctx, page } = await open('10:00', DAYPLAN)
    await focusNow(page, 'c-tidy').tap(); const was = await day(page)
    await startFocus(page); await settle(page)
    ok('at its own time it just starts', await chooser(page).count() === 0 && await running(page).isVisible())
    eq('and nothing moves', await day(page), was)
    await ctx.close()
  }
  {
    // Early: it comes forward by itself, and leaves the rest.
    const { ctx, page } = await open('09:40', DAYPLAN)
    await focusNow(page, 'c-tidy').tap(); await startFocus(page); await settle(page)
    eq('started early, only it moves', await day(page), { 'c-pin':675, 'c-tidy':580, 'r-read':630, 'r-water':705 })
    await ctx.close()
  }

  console.log('\n— Start now with something in the way —')
  const before = { 'c-pin':675, 'c-tidy':600, 'r-read':630, 'r-water':705 }
  const wants = {
    // Read, 20 minutes later, would run into the dentist: it goes just after, and Water plants after that.
    'Shift all':{ 'c-pin':675, 'c-tidy':620, 'r-read':705, 'r-water':735 },
    'Shift some':{ 'c-pin':675, 'c-tidy':620, 'r-read':630, 'r-water':735 },
    'Leave times as they are':{ 'c-pin':675, 'c-tidy':620, 'r-read':630, 'r-water':705 },
  }
  for (const size of SIZES) for (const [choice, want] of Object.entries(wants)) {
    const { ctx, page } = await open('10:20', DAYPLAN, { size })
    await focusNow(page, 'c-tidy').tap()
    const stored = await dump(page)
    await focusStart(page).tap()
    const ask = chooser(page); await ask.waitFor()
    ok(`${size[0]} ${choice}: the three choices, over the focus screen`, (await ask.getByRole('button').allInnerTexts()).join('|') === 'Shift all|Shift some|Leave times as they are'
      && await ask.evaluate(d => [...d.querySelectorAll('button')].every(b => { const r = b.getBoundingClientRect(); return r.height >= 44 && r.left >= 0 && r.right <= innerWidth && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) })))
    ok(`${size[0]} ${choice}: nothing has moved or started yet`, !diff(stored, await dump(page)).length && await running(page).count() === 0, diff(stored, await dump(page)).join())
    if (SHOTS && choice === 'Shift all') await page.screenshot({ path:`${SHOTS}/chooser-${size[0]}.png` })
    await ask.getByRole('button', { name:choice, exact:true }).tap()
    if (choice === 'Shift some') {
      ok(`${size[0]} the fixed appointment isn’t offered`, await ask.getByRole('checkbox').count() === 2 && !(await ask.innerText()).includes('Dentist'))
      await ask.getByRole('checkbox', { name:/Water plants/ }).check()
      await ask.getByRole('button', { name:'Shift selected (1)', exact:true }).tap()
    }
    await settle(page)
    ok(`${size[0]} ${choice}: then it is running`, await running(page).isVisible() && await started(page, 'c-tidy') != null)
    eq(`${size[0]} ${choice}: does what it says, and the dentist stays`, await day(page), want)
    if (SHOTS && choice === 'Shift all') await page.screenshot({ path:`${SHOTS}/running-after-${size[0]}.png` })
    await undo(page)
    ok(`${size[0]} ${choice}: Undo stops it being started`, await focusStart(page).isVisible() && await started(page, 'c-tidy') == null)
    eq(`${size[0]} ${choice}: and puts every time back`, await day(page), before)
    await exit(page)
    await ctx.close()
  }
  {
    const { ctx, page } = await open('10:20', DAYPLAN)
    await focusNow(page, 'c-tidy').tap(); const stored = await dump(page)
    await focusStart(page).tap(); await chooser(page).waitFor()
    await page.keyboard.press('Escape'); await settle(page)
    ok('Escape from the question starts nothing', await focusStart(page).isVisible() && !diff(stored, await dump(page)).length, diff(stored, await dump(page)).join())
    await ctx.close()
  }

  console.log('\n— one tap, once —')
  {
    const { ctx, page } = await open('10:10', [one('c-tidy', 'Tidy desk', '10:00', 25, steps('Papers', 'Pens')), one('c-plain', 'Clear inbox', '09:30', 20)])
    for (const id of ['c-tidy', 'c-plain']) {
      await focusNow(page, id).tap(); await settle(page)
      const b = await focusStart(page).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
      await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); await settle(page)
      if (await chooser(page).count()) await chooser(page).getByRole('button', { name:'Leave times as they are' }).tap()
      await settle(page)
      ok(`${id}: a double tap starts it, and neither pauses nor finishes it`, await running(page).isVisible() && await started(page, id) != null)
      await exit(page)
    }
    await ctx.close()
  }
  {
    // The second tap lands on the question, and doesn't answer or close it.
    const { ctx, page } = await open('10:20', DAYPLAN)
    await focusNow(page, 'c-tidy').tap(); await settle(page)
    const b = await focusStart(page).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
    await page.touchscreen.tap(x, y); await page.touchscreen.tap(x, y); await settle(page)
    ok('a double tap leaves the question up, unanswered', await chooser(page).isVisible() && await started(page, 'c-tidy') == null)
    await ctx.close()
  }

  console.log('\n— what keeps its time —')
  for (const [name, item, id] of [['fixed', one('c-fix', 'Dentist', '10:00', 40, { fixed:true }), 'c-fix'], ['a medication', rep('r-pill', 'Take pill', '10:00 AM', 30), 'r-pill']]) {
    const { ctx, page } = await open('10:10', [item, rep('r-read', 'Read', '10:40 AM', 30)], { store:{ vivian_med_tasks:{ 'r-pill':true } } })
    if (!await focusNow(page, id).count()) { ok(`${name}: has Focus Now`, false); await ctx.close(); continue }
    const was = await day(page)
    await focusNow(page, id).tap(); await startFocus(page); await settle(page)
    ok(`${name}: starts, and asks nothing`, await running(page).isVisible() && await chooser(page).count() === 0)
    eq(`${name}: and nothing moves`, await day(page), was)
    await ctx.close()
  }

  console.log('\n— late at night —')
  {
    const { ctx, page } = await open('23:40', [one('c-tidy', 'Tidy desk', '23:20', 25, steps('Papers')), one('c-dish', 'Dishes', '23:45', 10), rep('r-book', 'Book', '11:50 PM', 5)])
    const was = await day(page)
    await focusNow(page, 'c-tidy').tap(); await focusStart(page).tap(); await chooser(page).waitFor()
    await chooser(page).getByRole('button', { name:'Shift all', exact:true }).tap(); await settle(page)
    const c = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).map(x => [x.id, x.date, x.time?.slice(0, 5) ?? null]))
    ok('what would start after midnight goes to tomorrow, not onto this day again', JSON.stringify(c.slice(0, 2)) === JSON.stringify([['c-tidy', DAY, '23:40'], ['c-dish', '2026-12-16', null]]), JSON.stringify(c))
    ok('and it is running', await running(page).isVisible())
    await undo(page)
    const back = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).map(x => [x.id, x.date, x.time?.slice(0, 5) ?? null]))
    eq('Undo brings it all back to tonight', back, [['c-tidy', DAY, '23:20'], ['c-dish', DAY, '23:45']])
    eq('with every time as it was', await day(page), was)
    eq('and nothing left moved or taken off tonight', await page.evaluate(d => ['timeshift_', 'deleted_'].map(k => localStorage.getItem('vivian_' + k + d)), DAY), ['{}', '[]'])
    await ctx.close()
  }

  console.log('\n— a repeating task —')
  {
    const { ctx, page } = await open('10:10', [rep('r-tidy', 'Tidy desk', '10:00 AM', 25, steps('Papers', 'Pens')), rep('r-later', 'Read', '2:00 PM', 30)])
    await focusNow(page, 'r-tidy').tap(); await startFocus(page); await settle(page)
    eq('today’s moves', await day(page), { 'r-later':840, 'r-tidy':610 })
    ok('the series keeps its time', await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_recurring_tasks_v2'))[0].label.startsWith('10:00 AM')))
    await undo(page)
    eq('Undo puts today’s back', await day(page), { 'r-later':840, 'r-tidy':600 })
    await ctx.close()
  }

  console.log('\n— a task inside a block —')
  {
    const { ctx, page } = await open('10:10', [one('c-block', 'Admin', '09:45', 75, { block:true }), one('c-mail', 'Email', '10:00', 15), one('c-file', 'Filing', '10:15', 15)])
    const was = await day(page), stored = await dump(page)
    await focusNow(page, 'c-mail').tap(); await settle(page)
    eq('looking leaves it all', [await day(page), diff(stored, await dump(page))], [was, []])
    await focusStart(page).tap(); await chooser(page).getByRole('button', { name:'Shift all', exact:true }).tap(); await settle(page)
    const times = () => page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('vivian_commitments')).map(c => [c.id, c.time.slice(0, 5)])))
    eq('started, the next one inside follows it and the block stays', await times(), { 'c-block':'09:45', 'c-mail':'10:10', 'c-file':'10:25' })
    await undo(page)
    eq('Undo puts them back', await times(), { 'c-block':'09:45', 'c-mail':'10:00', 'c-file':'10:15' })
    await ctx.close()
  }

  console.log('\n— already started —')
  {
    const { ctx, page } = await open('10:20', DAYPLAN)
    await row(page, 'c-tidy').getByRole('button', { name:/Start now/ }).tap()
    await chooser(page).getByRole('button', { name:'Leave times as they are' }).tap(); await settle(page)
    await focusNow(page, 'c-tidy').tap(); await settle(page)
    ok('started from the day, Focus Now carries on', await running(page).isVisible() && await focusStart(page).count() === 0)
    await page.clock.runFor(65000)
    await running(page).tap(); await page.clock.runFor(120000); await settle(page)
    const held = await clockText(page)
    await exit(page); await focusNow(page, 'c-tidy').tap(); await settle(page)
    ok('paused, it opens paused where it was', await screen(page).getByRole('button', { name:'Resume', exact:true }).isVisible() && await clockText(page) === held, held)
    await screen(page).getByRole('button', { name:'Resume', exact:true }).tap(); await page.clock.runFor(5000)
    ok('and Resume carries on', await running(page).isVisible() && await clockText(page) !== held)
    const at = await started(page, 'c-tidy'), was = await day(page)
    await page.reload({ waitUntil:'networkidle' }); await focusNow(page, 'c-tidy').tap(); await settle(page)
    ok('after a reload it is still running, from the same start', await running(page).isVisible() && await started(page, 'c-tidy') === at)
    eq('and nothing moved', await day(page), was)
    await ctx.close()
  }
  {
    // Sessions from before there was a Start now: timed, or paused, today.
    const k = `${DAY}:c-tidy`
    for (const [name, store] of [['timed', { [`bloom_focus_steps_${k}`]:{ acc:{ t1:90000 }, done:{}, cur:'t1', since:null, synced:true } }], ['paused', { bloom_focus_pauses:{ [k]:{ pauses:[], pausedAt:Date.parse(`${DAY}T10:05:00-06:00`) } } }]]) {
      const { ctx, page } = await open('10:20', DAYPLAN, { store })
      await focusNow(page, 'c-tidy').tap(); await settle(page)
      ok(`an older session already ${name} isn’t asked to start again`, await focusStart(page).count() === 0 && await screen(page).getByRole('button', { name:/Pause|Resume/ }).isVisible())
      await ctx.close()
    }
  }

  console.log('\n— ticking before it is started —')
  {
    const { ctx, page } = await open('10:20', DAYPLAN)
    await focusNow(page, 'c-tidy').tap()
    await screen(page).getByRole('checkbox', { name:'Papers', exact:true }).tap(); await settle(page)
    const done = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitment_meta'))['c-tidy'].subtasks.map(s => s.done))
    eq('the box ticks on the task', await done(), [true, false])
    ok('it goes on to the next step, still not started', await page.getByTestId('focus-current-name').innerText() === 'Pens' && await focusStart(page).isVisible() && await started(page, 'c-tidy') == null)
    ok('no time is recorded for it', !JSON.stringify(await page.evaluate(() => localStorage.getItem('vivian_step_times')) || '').includes('Papers'))
    await page.clock.runFor(1500)
    await screen(page).getByRole('checkbox', { name:'Papers', exact:true }).tap(); await settle(page)
    eq('and opens again', await done(), [false, false])
    await ctx.close()
  }

  console.log('\n— by keyboard —')
  {
    const { ctx, page } = await open('10:20', DAYPLAN)
    await focusNow(page, 'c-tidy').focus(); await page.keyboard.press('Enter'); await focusStart(page).waitFor()
    const tabTo = async (target) => { for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); if (await target.evaluate(el => el === document.activeElement)) return i + 1 } return 0 }
    ok('Tab reaches Start now', await tabTo(focusStart(page)) > 0)
    await page.keyboard.press('Enter'); await chooser(page).waitFor()
    const all = chooser(page).getByRole('button', { name:'Shift all', exact:true })
    ok('and then the choices, first', await tabTo(all) === 1)
    await page.keyboard.press('Escape'); await chooser(page).waitFor({ state:'detached' })
    ok('Escape goes back to Start now', await focusStart(page).evaluate(el => el === document.activeElement))
    await page.keyboard.press('Enter'); await chooser(page).waitFor(); await tabTo(all); await page.keyboard.press('Enter'); await settle(page)
    ok('Enter answers it, and it runs', await running(page).isVisible())
    ok('the keyboard stays on the focus screen', await tabTo(running(page)) > 0)
    await ctx.close()
  }
} finally {
  await browser?.close()
  server.close()
}
console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
