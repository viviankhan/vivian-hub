// A step sitting inside another (Take shower under Drink water, Dec 25): it can
// be taken off or made its own step, it isn't given a made-up time, and only a
// finished step looks ticked. Made-up records only.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/', PORT = 4391
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(PORT, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (name, yes, got = '') => { yes ? pass++ : fail++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${name}${yes ? '' : '  ' + got}`) }

const open = async (width) => {
  const ctx = await browser.newContext({ viewport:{ width, height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  const page = await ctx.newPage()
  page.on('pageerror', e => ok('no page error', false, e.message))
  await page.clock.install({ time: new Date(2026, 11, 16, 8, 10) })
  await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id:'r-am', label:'08:10 — Morning steps', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-am':{ freq:'daily', durationMins:27, subtasks:[{ id:'water', text:'Drink water' }, { id:'teeth', text:'Brush teeth' }] } })
    set('step_times', {
      runs:[1, 2, 3].map(i => ({ task:'r-am', step:'water', parent:null, text:'Drink water', ms:120000, at:i, day:`2026-12-1${i}` })),
      subs:{
        'r-am':{ water:[{ id:'ss-bed', text:'Make bed' }, { id:'ss-shower', text:'Take shower', day:'2026-12-12', reuse:'pending' }] },
        'occ-r-am-2026-12-13':{ water:[{ id:'ss-bed2', text:'Make bed', day:'2026-12-13', reuse:'task' }] },
      },
    })
  })
  await page.reload({ waitUntil:'networkidle' })
  const no = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
  if (await no.isVisible()) await no.tap()
  const row = page.locator('[data-task-row="r-am"]')
  await row.waitFor()
  return { ctx, page, row }
}
const subRow = (page, text) => page.getByTestId('focus-substep').filter({ hasText:text })
const filled = (b) => b.evaluate(e => e.textContent.trim() === '✓')
const white = (b) => b.evaluate(e => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)')
const dim = (b) => b.evaluate(e => { let o = 1; for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o < 1 })
const own = async (page, when = null) => {
  await page.getByRole('button', { name:'Make it its own step', exact:true }).tap()
  if (when) await page.getByRole('button', { name:when, exact:true }).tap()
}
const saved = (page) => page.evaluate(() => ({
  subs: JSON.parse(localStorage.getItem('vivian_step_times')).subs,
  steps: JSON.parse(localStorage.getItem('vivian_recurring_meta'))['r-am'].subtasks.map(s => s.text),
}))
const undo = (page) => page.getByRole('button', { name:'Undo', exact:true }).last().tap()

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width} px —`)
  const { ctx, page, row } = await open(width)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await subRow(page, 'Take shower').waitFor()
  ok('a shower never timed shows no minutes', !/min|\d:\d/.test(await subRow(page, 'Take shower').innerText()), await subRow(page, 'Take shower').innerText())
  await page.clock.runFor(16000)
  await page.getByRole('button', { name:'Make bed done', exact:true }).tap()
  await page.clock.runFor(1000)
  ok('the finished one looks ticked', await filled(page.getByRole('button', { name:'Open Make bed again', exact:true }).last()))
  for (const n of ['Take shower', 'Drink water', 'Brush teeth'])
    ok(`${n} doesn’t look ticked`, !(await filled(page.getByRole('button', { name:`${n} done`, exact:true }))))
  ok('the one you’re on is white, the others aren’t', await white(page.getByRole('button', { name:'Take shower done', exact:true })) && !(await white(page.getByRole('button', { name:'Brush teeth done', exact:true }))))
  ok('the finished one stays white and bright', await white(page.getByRole('button', { name:'Open Make bed again', exact:true }).last()) && !(await dim(page.getByRole('button', { name:'Open Make bed again', exact:true }).last())))
  ok('the shower’s clock counts up, with no limit', /0:0\d\s*so far/.test(await subRow(page, 'Take shower').innerText()), await subRow(page, 'Take shower').innerText())
  const more = subRow(page, 'Take shower').getByTestId('nested-step-more')
  const box = await more.boundingBox()
  ok('its ⋯ is 44 px and on screen', box.width >= 44 && box.height >= 44 && box.x + box.width <= width, JSON.stringify(box))
  ok('nothing runs off the side', await page.getByTestId('focus-steps').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
  if (process.env.SHOT_DIR && width === 390) { await more.tap(); await page.screenshot({ path:`${process.env.SHOT_DIR}/nestedRemove.png`, fullPage:false }); await more.tap() }

  await more.tap()
  await page.getByTestId('nested-step-menu').getByRole('button', { name:'Remove', exact:true }).tap()
  await subRow(page, 'Take shower').waitFor({ state:'detached' })
  ok('Remove takes it off, and the clock goes on to Drink water', /Drink water/.test(await page.getByTestId('focus-current-name').innerText()))
  await undo(page)
  await subRow(page, 'Take shower').waitFor()
  ok('Undo brings it back', !(await saved(page)).subs['r-am'].water.some(c => c.gone))

  await subRow(page, 'Take shower').getByRole('button').first().tap()
  await page.clock.runFor(20000)
  await subRow(page, 'Take shower').getByTestId('nested-step-more').tap()
  await own(page, 'Today and later days')   // never settled before, so it asks
  await page.getByTestId('focus-step').filter({ hasText:'Take shower' }).filter({ hasNotText:'Drink water' }).waitFor()
  await page.clock.runFor(500)
  ok('it comes right after Drink water', (await saved(page)).steps.join('|') === 'Drink water|Take shower|Brush teeth', JSON.stringify((await saved(page)).steps))
  ok('its clock carries on where it was', /Take shower/.test(await page.getByTestId('focus-current-name').innerText()) && await page.evaluate(() => {
    const k = Object.keys(localStorage).find(x => x.startsWith('bloom_focus_steps_')); const s = JSON.parse(localStorage.getItem(k)); return s.cur === 'ss-shower' && s.acc['ss-shower'] >= 19000
  }))
  ok('and it isn’t left inside too', await subRow(page, 'Take shower').count() === 0)
  await undo(page)
  await subRow(page, 'Take shower').waitFor()
  await page.clock.runFor(500)
  ok('Undo puts it back inside', (await saved(page)).steps.join('|') === 'Drink water|Brush teeth')
  await page.getByRole('button', { name:'Exit focus', exact:true }).tap()

  // The same two choices on the Timeline.
  const line = (t) => row.getByTestId('checklist-substep').filter({ hasText:t })
  await line('Take shower').getByTestId('nested-step-more').tap()
  // Today's round buttons float at the right edge: one used to take this tap.
  ok('the round buttons step aside', !(await page.locator('.today-fab-more').isVisible()) && !(await page.locator('.today-fab').isVisible()))
  const sizes = await page.getByTestId('nested-step-menu').getByRole('button').evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] }))
  ok('the choices are all one size, one line each', sizes.length === 3 && sizes.every(([w, h]) => w === sizes[0][0] && h <= 46 && h >= 44), JSON.stringify(sizes))
  if (process.env.SHOT_DIR) { await page.waitForTimeout(700); await page.screenshot({ path:`${process.env.SHOT_DIR}/line${width}.png` }) }
  const wide = await row.getByTestId('checklist').evaluate(e => Math.max(...[...e.querySelectorAll('*')].map(x => x.getBoundingClientRect().right)))
  const covered = await row.getByTestId('checklist-step').evaluateAll(els => els.some(e => { const [, words, next] = e.children; const r = document.createRange(); r.selectNodeContents(words); const a = r.getBoundingClientRect(), b = next.getBoundingClientRect(); return a.right > b.left + 1 && a.bottom > b.top && b.bottom > a.top }))
  ok('no step’s words sit under its buttons', !covered)
  ok('the steps fit the screen', wide <= width, `${wide}`)
  await page.getByRole('button', { name:'Remove', exact:true }).tap()
  await line('Take shower').waitFor({ state:'detached' })
  // Another copy of the task has its own Make bed: that must not take its place.
  await line('Make bed').getByTestId('nested-step-more').tap()
  await page.getByRole('button', { name:'Remove', exact:true }).tap()
  await line('Make bed').waitFor({ state:'detached' })
  await page.clock.setSystemTime(new Date(2026, 11, 17, 8, 10))
  await page.reload({ waitUntil:'networkidle' })
  await row.waitFor()
  ok('both stay gone the next day', await row.getByTestId('checklist-step').count() === 2 && await row.getByTestId('checklist-substep').count() === 0)
  await ctx.close()
}
{
  console.log('\n— ticks, times and another device —')
  const { ctx, page, row } = await open(390)
  const store = (fn, arg) => page.evaluate(fn, arg)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await page.clock.runFor(16000)
  await page.getByRole('button', { name:'Make bed done', exact:true }).tap()
  await page.clock.runFor(500)
  const before = await saved(page)
  const loggedAt = await store(() => JSON.parse(localStorage.getItem('vivian_log') || '[]').find(e => e.label === 'Make bed')?.ts)
  await subRow(page, 'Take shower').getByTestId('nested-step-more').tap()
  await page.getByRole('button', { name:'Remove', exact:true }).tap()
  await subRow(page, 'Take shower').waitFor({ state:'detached' })
  await undo(page)
  await subRow(page, 'Take shower').waitFor()
  await page.clock.runFor(500)
  ok('Remove then Undo leaves every id, day and answer as it was', JSON.stringify((await saved(page)).subs) === JSON.stringify(before.subs))
  await subRow(page, 'Make bed').getByTestId('nested-step-more').tap()
  await page.getByRole('button', { name:'Make it its own step', exact:true }).tap()
  const bed = page.getByTestId('focus-step').filter({ hasText:'Make bed' }).filter({ hasNotText:'Drink water' })
  await bed.waitFor()
  await page.clock.runFor(500)
  ok('a ticked one stays ticked, with its time', /✓ 0:16/.test(await bed.innerText()), await bed.innerText())
  const kept = await store(() => ({ runs: JSON.parse(localStorage.getItem('vivian_step_times')).runs.filter(r => r.step === 'ss-bed').length, ticks: JSON.parse(localStorage.getItem('vivian_completions')) }))
  ok('its record is kept and its tick moved, not doubled', kept.runs === 1 && kept.ticks['2026-12-16_r-am~ss-bed'] === true && !kept.ticks['2026-12-16_r-am~water/ss-bed'], JSON.stringify(kept))
  const lines = () => store(() => JSON.parse(localStorage.getItem('vivian_log') || '[]').filter(e => e.label === 'Make bed').map(e => [e.storageKey, e.ts]))
  const moved = await lines()
  ok('the log has it once, at the time it was ticked', moved.length === 1 && moved[0][0] === '2026-12-16_r-am~ss-bed' && moved[0][1] === loggedAt, JSON.stringify([loggedAt, moved]))
  await undo(page)
  await subRow(page, 'Make bed').waitFor()
  await page.clock.runFor(500)
  const undone = await lines()
  ok('Undo puts the tick, time and log line back, once', /✓ 0:16/.test(await subRow(page, 'Make bed').innerText()) && undone.length === 1 && undone[0][0] === '2026-12-16_r-am~water/ss-bed' && undone[0][1] === loggedAt
    && (await saved(page)).steps.join('|') === 'Drink water|Brush teeth', JSON.stringify(undone) + await subRow(page, 'Make bed').innerText())
  await subRow(page, 'Make bed').getByTestId('nested-step-more').tap()
  await own(page)
  await bed.waitFor()
  await page.clock.runFor(500)
  await page.getByRole('button', { name:'Exit focus', exact:true }).tap()
  const bedRow = row.getByTestId('checklist-step').filter({ hasText:'Make bed' })
  ok('Today shows the same time', /0:16/.test(await bedRow.innerText()), await bedRow.innerText())
  // Another device moved the shower out, but its nested copy hasn't been cleared here yet.
  await store(() => {
    const k = 'vivian_recurring_meta', m = JSON.parse(localStorage.getItem(k))
    m['r-am'].subtasks.splice(1, 0, { id:'ss-shower', text:'Take shower' }); localStorage.setItem(k, JSON.stringify(m))
  })
  await page.reload({ waitUntil:'networkidle' })
  await row.waitFor()
  await row.getByTestId('checklist-substep').filter({ hasText:'Take shower' }).getByTestId('nested-step-more').tap()
  await own(page, 'Today and later days')
  await row.getByTestId('checklist-substep').filter({ hasText:'Take shower' }).waitFor({ state:'detached' })
  ok('moved on two devices, it is there once', (await saved(page)).steps.filter(t => t === 'Take shower').length === 1, JSON.stringify((await saved(page)).steps))
  await ctx.close()
}
{
  console.log('\n— adding in Focus —')
  const { ctx, page, row } = await open(320)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  const inside = page.getByTestId('focus-substep-add')
  ok('the inside button names the step', (await inside.innerText()).trim() === '+ Add step inside Drink water', await inside.innerText())
  await page.getByTestId('focus-nextstep-add').tap()
  await page.getByTestId('focus-nextstep-input').fill('Open blinds')
  ok('it asks which days first', await page.getByRole('button', { name:'Just today', exact:true }).isVisible() && await page.getByRole('button', { name:'Today and later days', exact:true }).isVisible())
  await page.getByRole('button', { name:'Just today', exact:true }).tap()
  await page.getByTestId('focus-step').filter({ hasText:'Open blinds' }).waitFor()
  await page.clock.runFor(500)
  ok('Add next step puts it after, not inside', (await saved(page)).steps.join('|') === 'Drink water|Open blinds|Brush teeth' && await subRow(page, 'Open blinds').count() === 0)
  ok('the step you’re on doesn’t change', await page.getByTestId('focus-step').first().getAttribute('data-current') === '1')
  await undo(page)
  await page.getByTestId('focus-step').filter({ hasText:'Open blinds' }).waitFor({ state:'detached' })
  ok('and Undo takes it away', true)
  await ctx.close()
}
{
  console.log('\n— ticking twice by accident —')
  const { ctx, page, row } = await open(390)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await page.clock.runFor(16000)
  const teeth = page.getByRole('button', { name:'Brush teeth done', exact:true })
  await teeth.scrollIntoViewIfNeeded()
  const at = await teeth.boundingBox()
  const x = at.x + at.width / 2, y = at.y + at.height / 2
  await page.touchscreen.tap(x, y); await page.clock.runFor(200)
  const now = await page.getByRole('button', { name:'Open Brush teeth again', exact:true }).boundingBox()
  ok('the list stays put when the message shows', Math.abs(now.y - at.y) < 1, `${at.y} → ${now.y}`)
  await page.touchscreen.tap(x, y); await page.clock.runFor(300)
  const ticked = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_completions'))['2026-12-16_r-am~teeth'] === true)
  ok('a double tap leaves it ticked', await ticked())
  await page.clock.runFor(5000)
  ok('and it is still in place once the message goes', Math.abs((await page.getByRole('button', { name:'Open Brush teeth again', exact:true }).boundingBox()).y - at.y) < 1 && await ticked())
  await page.touchscreen.tap(x, y); await page.clock.runFor(300)
  ok('a later tap still unticks it on purpose', !(await ticked()))
  await ctx.close()
}
{
  console.log('\n— which days —')
  const { ctx, page, row } = await open(390)
  const steps = async () => (await row.getByTestId('checklist-step').allInnerTexts()).map(x => x.split('\n')[0])
  const add = async (name, when) => {
    await page.getByTestId('focus-nextstep-add').first().tap()
    await page.getByTestId('focus-nextstep-input').fill(name)
    await page.getByRole('button', { name:when, exact:true }).tap()
    await page.getByTestId('focus-step').filter({ hasText:name }).waitFor()
  }
  // Tomorrow was edited on its own, so it is a separate copy with its own steps.
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [{ id:'occ-r-am-2026-12-17', text:'Morning steps', date:'2026-12-17', time:'08:10', durationMins:27, done:false }])
    set('commitment_meta', { 'occ-r-am-2026-12-17':{ subtasks:[{ id:'water', text:'Drink cold water', done:false }, { id:'teeth', text:'Brush teeth', done:false }] } })
    set('recurring_exceptions', { 'r-am':['2026-12-17'] })
  })
  await page.reload({ waitUntil:'networkidle' })
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await add('Open blinds', 'Just today')
  await add('Feed cat', 'Today and later days')
  await page.getByRole('button', { name:'Exit focus', exact:true }).tap()
  ok('today has both', (await steps()).join('|') === 'Drink water|Feed cat|Open blinds|Brush teeth', JSON.stringify(await steps()))
  const at = async (d) => { await page.clock.setSystemTime(new Date(2026, 11, d, 8, 10)); await page.reload({ waitUntil:'networkidle' }) }
  await at(15); await row.waitFor()
  ok('the day before has neither', (await steps()).join('|') === 'Drink water|Brush teeth', JSON.stringify(await steps()))
  await at(18); await row.waitFor()
  ok('a later day has only the one for later days', (await steps()).join('|') === 'Drink water|Feed cat|Brush teeth', JSON.stringify(await steps()))
  const copy = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitment_meta'))['occ-r-am-2026-12-17'].subtasks.map(s => s.text).join('|'))
  ok('tomorrow keeps its own wording and gets the later-days one', copy === 'Drink cold water|Feed cat|Brush teeth', copy)
  await ctx.close()
}
{
  console.log('\n— its own step, just today —')
  const { ctx, page, row } = await open(390)
  const inside = row.getByTestId('checklist-substep').filter({ hasText:'Take shower' })
  const top = row.getByTestId('checklist-step').filter({ hasText:'Take shower' })
  await inside.getByTestId('nested-step-more').tap()
  await own(page, 'Just today')
  await top.waitFor()
  await inside.waitFor({ state:'detached' })
  await page.clock.setSystemTime(new Date(2026, 11, 17, 8, 10)); await page.reload({ waitUntil:'networkidle' }); await inside.waitFor()
  ok('tomorrow it is inside again, and not twice', await top.count() === 0 && await inside.count() === 1)
  await ctx.close()
}
{
  console.log('\n— three things written as one step —')
  const { ctx, page, row } = await open(320)
  const line = (t) => row.getByTestId('checklist-substep').filter({ hasText:t })
  const LONG = 'Floss and mouthwash and tongue scrape'
  const seed = (ticked) => page.evaluate(([LONG, ticked]) => {
    const v = JSON.parse(localStorage.getItem('vivian_step_times')); v.subs = { 'r-am':{ teeth:[{ id:'ss-f', text:LONG }] } }
    localStorage.setItem('vivian_step_times', JSON.stringify(v))
    localStorage.setItem('vivian_completions', JSON.stringify(ticked ? { '2026-12-16_r-am~teeth/ss-f':true } : {}))
  }, [LONG, ticked])
  await seed(true); await page.reload({ waitUntil:'networkidle' }); await line(LONG).waitFor()
  ok('ticked today: left alone today', await row.getByTestId('checklist-substep').count() === 1)
  await seed(false); await page.reload({ waitUntil:'networkidle' }); await line('Tongue scrape').waitFor()
  ok('it becomes three', (await row.getByTestId('checklist-substep').allInnerTexts()).map(x => x.split('\n')[0]).join('|') === 'Floss|Mouthwash|Tongue scrape')
  await undo(page); await line(LONG).waitFor()
  await page.reload({ waitUntil:'networkidle' }); await line(LONG).waitFor()
  ok('Undo keeps it as one, for good', await row.getByTestId('checklist-substep').count() === 1)
  await ctx.close()
}
{
  console.log('\n— the editor —')
  const { ctx, page, row } = await open(390)
  await row.getByText('Morning steps', { exact:true }).first().tap()
  await page.getByRole('button', { name:'Remove Take shower from Drink water', exact:true }).tap()
  await page.getByTestId('editor-nested-item').filter({ hasText:'Take shower' }).waitFor({ state:'detached' })
  ok('it can be taken off in the editor', !!(await saved(page)).subs['r-am'].water.find(c => c.id === 'ss-shower').gone)
  await ctx.close()
}
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
