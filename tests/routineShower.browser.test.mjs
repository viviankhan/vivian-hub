// "Why is take shower on here, why can't I delete it, and why does it say it's
// 2 minutes? I'm not drinking water while I make my bed and take a shower."
// (Vivian, Dec 25.) Made-up records only. On a routine on Today:
//   a step nobody timed or gave minutes shows none, not a slice of the routine;
//   every step can be removed right there, for today or from now on, with one Undo;
//   only the step you're on is marked as now, never the one it sits in as well;
//   another task is not pulled into a routine because their times touch.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { startFocus } from './_focus.mjs'
const DIST = process.env.DIST_DIR || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, r))
const PORT = server.address().port
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (name, yes, got = '') => { yes ? pass++ : fail++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${name}${yes ? '' : '  ' + got}`) }

const STEPS = [['water', 'Drink water'], ['shower', 'Take shower'], ['dress', 'Get dressed'], ['teeth', 'Brush teeth'], ['bag', 'Pack bag']].map(([id, text]) => ({ id, text }))
const timed = (step, text, mins, times) => Array.from({ length:times }, (_, i) => ({ task:'r-rise', step, parent:null, text, ms:mins * 60000, at:i + 1, day:`2026-12-1${i}` }))
const open = async (width, { mins = 10, steps = STEPS, runs = [], subs = {}, more = [], moreMeta = {}, commitments = [], meta = {}, at = [8, 2] } = {}) => {
  const ctx = await browser.newContext({ viewport:{ width, height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  const page = await ctx.newPage()
  page.on('pageerror', e => ok('no page error', false, e.message))
  await page.clock.install({ time: new Date(2026, 11, 16, ...at) })
  await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate((d) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', d.commitments); set('commitment_meta', d.meta); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id:'r-rise', label:'08:00 — Rise and Shine', days:[], startDate:'2026-11-01' }, ...d.more])
    set('recurring_meta', { 'r-rise':{ freq:'daily', durationMins:d.mins, subtasks:d.steps }, ...d.moreMeta })
    set('step_times', { runs:d.runs, subs:d.subs })
  }, { mins, steps, runs, subs, more, moreMeta, commitments, meta })
  await page.reload({ waitUntil:'networkidle' })
  const no = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
  if (await no.isVisible()) await no.tap()
  const row = page.locator('[data-task-row="r-rise"]')
  await row.waitFor({ timeout:8000 }).catch(async e => { await page.screenshot({ path:(process.env.SHOT_DIR || '.') + '/stuck.png' }); throw e })
  return { ctx, page, row }
}
const read = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k)), k)
const step = (row, t) => row.getByTestId('checklist-step').filter({ hasText:t })
const sub = (row, t) => row.getByTestId('checklist-substep').filter({ hasText:t })
const names = (row) => row.getByTestId('checklist-step').evaluateAll(els => els.map(e => e.children[1].textContent))
const undo = (page) => page.getByRole('button', { name:'Undo', exact:true }).last().tap()
const shot = async (page, name) => { if (process.env.SHOT_DIR) { await page.waitForTimeout(500); await page.screenshot({ path:`${process.env.SHOT_DIR}/${name}.png` }) } }
const nextDay = async (page, row, day) => { await page.clock.setSystemTime(new Date(2026, 11, day, 8, 2)); await page.reload({ waitUntil:'networkidle' }); await row.waitFor() }

const ROW_HEIGHT = { 320:91, 390:62, 430:62 }
// Scrolls until none of a step's buttons is under anything that floats.
const uncovered = (row, t) => step(row, t).evaluate(e => [...e.querySelectorAll('button')].every(b => { const r = b.getBoundingClientRect(); return [[4, .5], [r.width - 4, .5], [r.width / 2, .5]].every(([x, y]) => b.contains(document.elementFromPoint(r.x + x, r.y + r.height * y))) }))
// How much of a step's ⋯ a finger can reach at the best place to scroll to, and
// where that part is. A short day must scroll far enough to clear
// the entire menu target from the floating Today buttons.
const reach = async (page, row, t) => {
  let best = { part:0 }
  for (let y = 0; y < 1600; y += 20) {
    await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(40)
    const at = await step(row, t).getByTestId('nested-step-more').evaluate(b => {
      const r = b.getBoundingClientRect(), hit = []
      for (let x = .05; x < 1; x += .1) for (let q = .05; q < 1; q += .1) { const p = [r.x + r.width * x, r.y + r.height * q]; if (b.contains(document.elementFromPoint(...p))) hit.push(p) }
      const mid = [0, 1].map(k => hit.reduce((n, p) => n + p[k], 0) / hit.length)
      return { part:hit.length, x:mid[0], y:mid[1] }
    })
    if (at.part > best.part) best = { ...at, scroll:y }
    if (best.part === 100) break
  }
  await page.evaluate(y => window.scrollTo(0, y), best.scroll); await page.waitForTimeout(100)
  if (best.part < 100) console.log(`OPEN ${t}: only ${best.part}% of its ⋯ can be scrolled clear on this short day`)
  return best
}
const middle = (row, t) => step(row, t).evaluate(e => e.scrollIntoView({ block:'center' }))
const clear = async (page, row, t) => {
  await page.evaluate(() => window.scrollTo(0, 0))
  for (let y = 0; y < 3000; y += 40) { await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(60); if (await uncovered(row, t)) return true }
  return false
}

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width} px —`)
  const { ctx, page, row } = await open(width, { subs:{ 'r-rise':{ water:[{ id:'ss-bed', text:'Make bed' }] } } })
  await step(row, 'Take shower').waitFor()
  // The heights rows had before a step could be removed on the row (commit
  // 0830a1c, same steps). The step you're on has a border 1 px thicker all round.
  const rows = await row.getByTestId('checklist-step').evaluateAll(e => e.map(x => [Math.round(x.getBoundingClientRect().height) - (x.dataset.now ? 2 : 0), x.querySelectorAll('button').length]))
  ok('no row is taller or has more buttons than it had', rows.length === 5 && rows.every(([h, n]) => h <= ROW_HEIGHT[width] && n === 2), JSON.stringify(rows))
  await middle(row, 'Take shower')
  await shot(page, `before-${width}`)
  // Ten minutes over five steps used to read "2 min" on each.
  ok('no step nobody timed shows minutes', !/\d+ min/.test(await row.getByTestId('checklist').innerText()), (await row.getByTestId('checklist').innerText()).replace(/\s+/g, ' '))
  ok('the routine keeps the length it was given', /\(10 min\)/.test(await row.innerText()), (await row.innerText()).slice(0, 90))
  ok('Make bed is marked as now, and Drink water around it is not', await sub(row, 'Make bed').getAttribute('data-now') === '1' && await step(row, 'Drink water').getAttribute('data-now') === null && !/Now/.test(await step(row, 'Drink water').innerText()))

  const before = await read(page, 'recurring_meta')
  const dots = step(row, 'Take shower').getByTestId('nested-step-more')
  ok('Take shower has its own ⋯', await dots.count() === 1)
  if (await dots.count()) {
    const b = await dots.boundingBox()
    ok('44 px, on screen', b.width >= 44 && b.height >= 44 && b.x + b.width <= width, JSON.stringify(b))
    ok('no step is wider than the screen', await row.getByTestId('checklist').evaluate(e => Math.max(...[...e.querySelectorAll('*')].map(x => x.getBoundingClientRect().right))) <= width)
    await dots.tap()
    await shot(page, `menu-${width}`)
    const menu = page.getByTestId('nested-step-menu')
    ok('it has Add a step inside and Remove; Set time stays on the row', await step(row, 'Take shower').getByTestId('step-plan-minutes').isVisible() && (await menu.getByRole('button').allInnerTexts()).join('|') === 'Add a step inside|Remove', (await menu.getByRole('button').allInnerTexts()).join('|'))
    await menu.getByRole('button', { name:'Remove', exact:true }).tap()
    await shot(page, `remove-${width}`)
    ok('it asks which days', (await menu.getByRole('button').allInnerTexts()).join('|') === 'Cancel|Just today|Today and later days')
    ok('and nothing is removed yet', (await names(row)).length === 5)
    await menu.getByRole('button', { name:'Just today', exact:true }).tap()
    await step(row, 'Take shower').waitFor({ state:'detached' })
    ok('the others stay, in order', (await names(row)).join('|') === 'Drink water|Get dressed|Brush teeth|Pack bag', (await names(row)).join('|'))
    ok('the note says what and when', (await page.getByTestId('undo-toast').innerText()).includes('Removed Take shower. Just today.'), await page.getByTestId('undo-toast').innerText())
    await undo(page)
    await step(row, 'Take shower').waitFor()
    await page.clock.runFor(500)
    ok('one Undo puts the routine back exactly', JSON.stringify(await read(page, 'recurring_meta')) === JSON.stringify(before), JSON.stringify(await read(page, 'recurring_meta')))
    await dots.tap(); await menu.getByRole('button', { name:'Remove', exact:true }).tap(); await menu.getByRole('button', { name:'Just today', exact:true }).tap()
    await step(row, 'Take shower').waitFor({ state:'detached' })
    await page.clock.runFor(500)
    await nextDay(page, row, 17)
    ok('Just today: it is back tomorrow, in its place', (await names(row)).join('|') === 'Drink water|Take shower|Get dressed|Brush teeth|Pack bag', (await names(row)).join('|'))
    await dots.tap(); await menu.getByRole('button', { name:'Remove', exact:true }).tap(); await menu.getByRole('button', { name:'Today and later days', exact:true }).tap()
    await step(row, 'Take shower').waitFor({ state:'detached' })
    await page.clock.runFor(500)
    await nextDay(page, row, 18)
    ok('Today and later days: it stays gone', (await names(row)).join('|') === 'Drink water|Get dressed|Brush teeth|Pack bag', (await names(row)).join('|'))
    ok('the other steps keep their ids and order', (await read(page, 'recurring_meta'))['r-rise'].subtasks.map(s => s.id).join() === 'water,shower,dress,teeth,bag')
    await page.locator('[data-daykey="2026-12-15"]').first().tap()
    await step(row, 'Take shower').waitFor({ timeout:5000 }).catch(() => {})
    await shot(page, `earlier-${width}`)
    ok('and the days before still have it', (await names(row)).join('|') === 'Drink water|Take shower|Get dressed|Brush teeth|Pack bag', (await names(row)).join('|'))
  }
  await ctx.close()
}

console.log('\n— Make bed, saved inside Drink water, moved out with its own ⋯ —')
for (const width of [320, 390, 430]) {
  const { ctx, page, row } = await open(width, { subs:{ 'r-rise':{ water:[{ id:'ss-bed', text:'Make bed' }] } } })
  const now = async () => (await page.getByRole('button', { name:/Do this now/ }).first().innerText()).split('\n').map(s => s.trim()).filter(Boolean).join('|')
  const saved = [await read(page, 'recurring_meta'), await read(page, 'step_times')]
  await sub(row, 'Make bed').waitFor()
  ok(`${width}: opening the day changes nothing saved: it is still inside`, await sub(row, 'Make bed').count() === 1 && (await names(row)).length === 5 && saved[1].subs['r-rise'].water.length === 1 && saved[0]['r-rise'].subtasks.length === 5)
  await clear(page, row, 'Drink water')
  await sub(row, 'Make bed').getByTestId('nested-step-more').tap()
  const menu = page.getByTestId('nested-step-menu')
  await shot(page, `moveout-menu-${width}`)
  await menu.getByRole('button', { name:'Move Make bed out of Drink water' }).tap()
  await menu.getByRole('button', { name:'Today and later days', exact:true }).tap()
  await sub(row, 'Make bed').waitFor({ state:'detached' })
  await page.clock.runFor(500)
  ok('they are plain steps, one after another', (await names(row)).join('|') === 'Drink water|Make bed|Take shower|Get dressed|Brush teeth|Pack bag' && await row.getByTestId('checklist-substep').count() === 0, (await names(row)).join('|'))
  const box = await row.getByTestId('checklist-step').evaluateAll(e => e.map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.width), Math.round(r.height) - (x.dataset.now ? 2 : 0)] }))
  ok('none is indented or taller', box.every(b => b[0] === box[0][0] && b[1] === box[0][1] && b[2] <= ROW_HEIGHT[width]), JSON.stringify(box))
  ok('no minutes made up', !/\d+ min/.test(await row.getByTestId('checklist').innerText()))
  ok('one step is now, the first', await row.locator('[data-now="1"]').count() === 1 && await step(row, 'Drink water').getAttribute('data-now') === '1')
  ok('Do this now names just that step', await now() === 'Do this now|Drink water|Rise and Shine · step 1 of 6|›', await now())
  await page.clock.runFor(15000)   // the Undo note goes
  await middle(row, 'Take shower')
  await shot(page, `after-moveout-${width}`)
  await step(row, 'Take shower').getByTestId('nested-step-more').tap()
  await shot(page, `after-moveout-menu-${width}`)
  await page.getByTestId('nested-step-menu').getByRole('button', { name:'Add a step inside', exact:true }).waitFor()
  await page.keyboard.press('Escape')
  await clear(page, row, 'Drink water')
  await step(row, 'Drink water').locator('span').first().tap()
  await page.clock.runFor(500)
  ok('ticking it goes on to Make bed, by itself', await row.locator('[data-now="1"]').count() === 1 && await step(row, 'Make bed').getAttribute('data-now') === '1' && await now() === 'Do this now|Make bed|Rise and Shine · step 2 of 6|›', await now())
  const last = await reach(page, row, 'Pack bag')
  ok('the entire last routine step menu is reachable', last.part === 100, String(last.part))
  if (last.part === 100) {
    await page.touchscreen.tap(last.x, last.y)
    ok('an actual tap opens the last step’s own menu', await step(row, 'Pack bag').getByTestId('nested-step-menu').getByRole('button', {name:'Remove',exact:true}).isVisible())
    await page.keyboard.press('Escape')
  }
  await ctx.close()
}

console.log('\n— a routine with nothing inside a step —')
{
  const { ctx, page, row } = await open(390)
  await step(row, 'Take shower').waitFor()
  const card = (await page.getByRole('button', { name:/Do this now/ }).first().innerText()).replace(/\s+/g, ' ')
  ok('nothing is nested, and Do this now names only the step', await row.getByTestId('checklist-substep').count() === 0 && card.startsWith('Do this now Drink water Rise and Shine · step 1 of 5'), card)
  await ctx.close()
}

console.log('\n— a time of its own —')
{
  const { ctx, page, row } = await open(390, { mins:40, runs:[...timed('shower', 'Take shower', 12, 3), ...timed('teeth', 'Brush teeth', 2, 1)] })
  await step(row, 'Take shower').waitFor()
  ok('timed three times, it shows what those say', /12 min/.test(await step(row, 'Take shower').innerText()), await step(row, 'Take shower').innerText())
  ok('timed once, it doesn’t yet', !/\d+ min/.test(await step(row, 'Brush teeth').innerText()), await step(row, 'Brush teeth').innerText())
  // Three steps with no time used to count as 5 minutes each.
  ok('and the routine keeps its 40 minutes while some steps have no time', /\(40 min\)/.test(await row.innerText()), (await row.innerText()).slice(0, 90))
  await ctx.close()
}

console.log('\n— another task at about that time —')
const shower = (at) => ({ more:[{ id:'r-shower', label:`${at} — Take shower`, days:[], startDate:'2026-11-01' }], moreMeta:{ 'r-shower':{ freq:'daily', durationMins:10 } } })
const inside = (page, id) => page.evaluate(id => [...document.querySelectorAll(`[data-task-row="${id}"]`)].some(e => e.parentElement.closest('[data-task-row="r-rise"]')), id)
{
  // Set for 8:00 to 8:10, but guessed at 28 minutes, so the 8:12 shower was drawn inside it.
  const { ctx, page, row } = await open(390, { runs:timed('water', 'Drink water', 8, 3), ...shower('08:12') })
  await page.locator('[data-task-row="r-shower"]').first().waitFor()
  await shot(page, 'after-routine')
  ok('a shower set for after the routine isn’t pulled into it', !(await inside(page, 'r-shower')) && !/meanwhile/.test(await row.innerText()))
  await ctx.close()
}
{
  const { ctx, page, row } = await open(390, { mins:30, ...shower('08:10') })
  await page.locator('[data-task-row="r-shower"]').first().waitFor()
  await shot(page, 'overlap')
  ok('nor is one whose time touches it: it has its own row', !(await inside(page, 'r-shower')) && !/meanwhile/.test(await row.innerText()))
  await ctx.close()
}
{
  const o = shower('08:10')
  o.moreMeta['r-rise'] = { freq:'daily', durationMins:30, subtasks:STEPS, during:['Take shower'] }
  const { ctx, page, row } = await open(390, o)
  await row.getByTestId('companion').waitFor()
  ok('one you put inside it yourself stays inside', /Take shower[\s\S]*during this/.test(await row.getByTestId('companions').innerText()))
  await ctx.close()
}

console.log('\n— the same in Focus Now, and on a task for one day —')
{
  const { ctx, page, row } = await open(320)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await startFocus(page)
  const f = page.getByTestId('focus-step').filter({ hasText:'Take shower' })
  const before = await read(page, 'recurring_meta')
  await f.getByTestId('nested-step-more').tap()
  const menu = page.getByTestId('nested-step-menu')
  ok('only Remove', (await menu.getByRole('button').allInnerTexts()).join('|') === 'Remove')
  await menu.getByRole('button', { name:'Remove', exact:true }).tap()
  await shot(page, 'focus-320')
  await menu.getByRole('button', { name:'Today and later days', exact:true }).tap()
  await f.waitFor({ state:'detached' })
  await undo(page)
  await f.waitFor()
  await page.clock.runFor(500)
  ok('Undo puts it back', JSON.stringify(await read(page, 'recurring_meta')) === JSON.stringify(before))
  await ctx.close()
}
{
  const one = STEPS.slice(0, 3).map((s, i) => ({ ...s, done:i === 0 }))
  const { ctx, page } = await open(390, { commitments:[{ id:'c-trip', text:'Get ready for the trip', date:'2026-12-16', time:'09:00', durationMins:6 }], meta:{ 'c-trip':{ subtasks:one } } })
  const trip = page.locator('[data-task-row="c-trip"]')
  await step(trip, 'Take shower').waitFor()
  const last = await reach(page, trip, 'Get dressed')
  ok('the entire last one-off step menu is reachable', last.part === 100, String(last.part))
  if (last.part === 100) {
    await page.touchscreen.tap(last.x, last.y)
    ok('an actual tap opens the one-off step’s own menu', await step(trip, 'Get dressed').getByTestId('nested-step-menu').getByRole('button', {name:'Remove',exact:true}).isVisible())
    await page.keyboard.press('Escape')
  }
  const at = await reach(page, trip, 'Take shower')
  ok('the entire menu above it is reachable too', at.part === 100, String(at.part))
  await shot(page, 'trip')
  await page.touchscreen.tap(at.x, at.y)
  await page.getByTestId('nested-step-menu').getByRole('button', { name:'Remove', exact:true }).tap()
  await step(trip, 'Take shower').waitFor({ state:'detached' })
  await page.clock.runFor(500)
  ok('a one-day task doesn’t ask which days', (await read(page, 'commitment_meta'))['c-trip'].subtasks.map(s => s.id).join() === 'water,dress')
  await undo(page)
  await step(trip, 'Take shower').waitFor()
  await page.clock.runFor(500)
  ok('Undo puts it back where it was, ticks too', JSON.stringify((await read(page, 'commitment_meta'))['c-trip'].subtasks) === JSON.stringify(one), JSON.stringify((await read(page, 'commitment_meta'))['c-trip'].subtasks))
  await ctx.close()
}
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
