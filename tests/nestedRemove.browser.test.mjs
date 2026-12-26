// A step sitting inside another (Take shower under Drink water, Dec 25): it can
// be taken off or made its own step, it isn't given a made-up time, and only a
// finished step looks ticked. Made-up records only.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { startFocus } from './_focus.mjs'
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
const box = (page, name) => page.getByRole('checkbox', { name, exact:true })
const ticked = async (b) => await b.getAttribute('aria-checked') === 'true' && (await b.innerText()).trim() === '✓'
const white = (b) => b.locator('[data-circle]').evaluate(e => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)')
const dim = (b) => b.evaluate(e => { let o = 1; for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o < 1 })
const own = async (page, when = null) => {
  await page.getByTestId('nested-step-menu').getByRole('button', { name:/^Move .+ out of .+/ }).tap()
  if (when) await page.getByRole('button', { name:when, exact:true }).tap()
}
const saved = (page) => page.evaluate(() => ({
  subs: JSON.parse(localStorage.getItem('vivian_step_times')).subs,
  steps: JSON.parse(localStorage.getItem('vivian_recurring_meta'))['r-am'].subtasks.map(s => s.text),
}))
// The ⋯ beside each step shows while editing.
const edit = (page) => page.getByTestId('focus-edit').tap()
const undo = (page) => page.getByRole('button', { name:'Undo', exact:true }).last().tap()

for (const width of [320, 390, 430]) {
  console.log(`\n— ${width} px —`)
  const { ctx, page, row } = await open(width)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await startFocus(page)
  await subRow(page, 'Take shower').waitFor()
  ok('a shower never timed shows no minutes', !/min|\d:\d/.test(await subRow(page, 'Take shower').innerText()), await subRow(page, 'Take shower').innerText())
  await page.clock.runFor(16000)
  // Where every circle is, how big, and what is on top of its whole 44 px.
  const spots = () => page.locator('.fs').getByRole('checkbox').evaluateAll(bs => bs.map(b => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join() }))
  const before = await spots()
  ok('every circle has room for a tap, on screen', before.length === 4 && before.every(b => { const [x, , w, h] = b.split(',').map(Number); return w >= 40 && h >= 32 && x + w <= width }), before.join(' '))
  // The whole 44 px, not only its middle, is the circle's own.
  ok('nothing lies over any of them', await page.locator('.fs').getByRole('checkbox').evaluateAll(bs => bs.every(b => { b.scrollIntoView({ block:'center' }); const r = b.getBoundingClientRect(), w = r.width, h = r.height; return [[3, 3], [w - 3, 3], [3, h - 3], [w - 3, h - 3], [w / 2, h / 2]].every(([x, y]) => b.contains(document.elementFromPoint(r.x + x, r.y + y))) })))
  await page.locator('.fs-screen').evaluate(e => e.scrollTo(0, 0))
  await box(page, 'Make bed').tap()
  await page.clock.runFor(1000)
  await page.locator('.fs-screen').evaluate(e => e.scrollTo(0, 0))
  ok('ticking moves nothing', (await spots()).join(' ') === before.join(' '), `${before.join(' ')} → ${(await spots()).join(' ')}`)
  const struck = (n) => page.getByTestId('focus-row').filter({ has:box(page, n) }).locator('.fs-label > span').evaluate(e => getComputedStyle(e).textDecorationLine === 'line-through')
  ok('the finished one is ticked, crossed out and faded', await ticked(box(page, 'Make bed')) && await struck('Make bed') && await dim(box(page, 'Make bed')))
  for (const n of ['Take shower', 'Drink water', 'Brush teeth'])
    ok(`${n} isn’t`, await box(page, n).getAttribute('aria-checked') === 'false' && !(await struck(n)) && !(await dim(box(page, n))))
  ok('the one you’re on is white, the others aren’t', await white(box(page, 'Take shower')) && !(await white(box(page, 'Brush teeth'))) && /so far/.test(await subRow(page, 'Take shower').innerText()))
  ok('the shower’s clock counts up, with no limit', /^0:0\d$/.test(await page.getByTestId('step-countdown').innerText()) && await page.getByTestId('step-clock-word').innerText() === 'so far')
  ok('no praise, and no made-up minutes', !/good job|\d min est/i.test(await page.getByTestId('focus-steps').innerText()))
  ok('no ⋯ until Edit', await page.locator('.fs').getByTestId('nested-step-more').count() === 0)
  await edit(page)
  const more = subRow(page, 'Take shower').getByTestId('nested-step-more')
  const dots = await more.boundingBox()
  ok('its ⋯ is 44 px and on screen', dots.width >= 44 && dots.height >= 44 && dots.x + dots.width <= width, JSON.stringify(dots))
  ok('nothing runs off the side', await page.getByTestId('focus-steps').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
  if (process.env.SHOT_DIR && width === 390) { await more.tap(); await page.screenshot({ path:`${process.env.SHOT_DIR}/nestedRemove.png`, fullPage:false }); await page.touchscreen.tap(width / 2, 60) }

  // A tap elsewhere only closes the menu, even right on a circle.
  await more.scrollIntoViewIfNeeded()
  const open0 = await spots()
  await more.tap()
  const menuUp = page.getByTestId('nested-step-menu')
  const now = await spots()
  ok('opening it moves no circle above it', new Set(now.slice(0, 3).map((x, i) => x.split(',')[1] - open0[i].split(',')[1])).size === 1, `${open0.join(' ')} → ${now.join(' ')}`)
  const hit = await menuUp.evaluate(m => { const a = m.getBoundingClientRect(); return [...document.querySelectorAll('.fs-check, .fs-label, .fs .nested-step-more, .fs-add > button, .fs-main')].filter(x => { const b = x.getBoundingClientRect(); return !(b.right <= a.left || b.left >= a.right || b.bottom <= a.top + 1 || b.top >= a.bottom - 1) }).map(x => x.className + x.getAttribute('aria-label') + x.getBoundingClientRect().bottom + ' ' + a.top) })
  ok('it lies over nothing', !hit.length, hit.join())
  ok('Move out and Remove, matching rows', (await menuUp.getByRole('button').allInnerTexts()).join('|') === 'Move out|Remove' && new Set(await menuUp.getByRole('button').evaluateAll(b => b.map(x => { const q = x.getBoundingClientRect(); return [q.x, q.width].map(Math.round).join() + getComputedStyle(x).font }))).size === 1)
  const at = (await spots())[0].split(',').map(Number)
  await page.touchscreen.tap(at[0] + 22, at[1] + 22)
  await menuUp.waitFor({ state:'detached' })
  ok('a tap outside closes it and does nothing else', !(await ticked(box(page, 'Drink water'))) && await subRow(page, 'Take shower').count() === 1)
  await more.tap()
  await page.getByTestId('nested-step-menu').getByRole('button', { name:'Remove', exact:true }).tap()
  await subRow(page, 'Take shower').waitFor({ state:'detached' })
  ok('Remove takes it off, and the clock goes on to Drink water', /Drink water/.test(await page.getByTestId('focus-current-name').innerText()))
  const note = page.getByTestId('undo-toast')
  ok('the note says what happened, for which days', (await note.innerText()).includes('Removed Take shower. Today and later days.'), await note.innerText())
  ok('the page scrolls clear of it', await note.evaluate(n => { const p = document.querySelector('.fs-screen'), was = p.scrollTop; p.scrollTo(0, 99999); const clear = n.getBoundingClientRect().top >= document.querySelector('.fs-buttons').getBoundingClientRect().bottom && n.scrollWidth <= n.clientWidth; p.scrollTo(0, was); return clear }))
  await undo(page)
  await subRow(page, 'Take shower').waitFor()
  ok('Undo brings it back', !(await saved(page)).subs['r-am'].water.some(c => c.gone))

  await subRow(page, 'Take shower').getByRole('button').first().tap()
  await page.clock.runFor(20000)
  await subRow(page, 'Take shower').getByTestId('nested-step-more').tap()
  await page.getByRole('button', { name:'Move Take shower out of Drink water', exact:true }).tap()
  ok('moving it asks which days', await page.getByText('Change this routine?', { exact:true }).isVisible())
  await page.getByTestId('nested-step-menu').getByRole('button', { name:'Cancel', exact:true }).tap()
  ok('Cancel changes nothing', await subRow(page, 'Take shower').count() === 1)
  await subRow(page, 'Take shower').getByTestId('nested-step-more').tap()
  await own(page, 'Today and later days')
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
  ok('the round buttons and the blob step aside', await page.locator('.today-fab-more, .today-fab, .rail-blob').evaluateAll(b => b.length > 0 && b.every(x => getComputedStyle(x).visibility === 'hidden')))
  const menu = page.getByTestId('nested-step-menu')
  const sizes = await menu.getByRole('button').evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(), s = getComputedStyle(x); return [Math.round(r.width), Math.round(r.height), s.fontSize, s.fontWeight, s.paddingLeft, s.textAlign].join() }))
  ok('three rows of exactly one size, 48 px high', new Set(sizes.map(s => s.split(',')[1])).size === 1 && sizes[0].split(',')[1] === '48', JSON.stringify(sizes))
  ok('three matching rows, 48 px or more', sizes.length === 3 && new Set(sizes.map(s => s.split(',').filter((_, k) => k !== 1).join())).size === 1 && sizes.every(s => Number(s.split(',')[1]) >= 48), JSON.stringify(sizes))
  ok('Set time, Move out, Remove', (await menu.getByRole('button').allInnerTexts()).join('|') === 'Set time|Move out|Remove')
  const mb = await menu.boundingBox()
  ok('the menu is all on screen', mb.x >= 0 && mb.x + mb.width <= width && mb.y >= 0 && mb.y + mb.height <= 844, JSON.stringify(mb))
  ok('nothing floats over its rows', await menu.getByRole('button').evaluateAll(bs => bs.every(b => { const r = b.getBoundingClientRect(); const n = document.querySelector('.bloom-undo-toast')?.getBoundingClientRect()
    return [8, r.width / 2, r.width - 8].every(x => b.contains(document.elementFromPoint(r.x + x, r.y + r.height / 2))) && (!n || n.top >= r.bottom || n.bottom <= r.top) })))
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
  await startFocus(page)
  await page.clock.runFor(16000)
  await page.getByRole('checkbox', { name:'Make bed', exact:true }).tap()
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
  await own(page, 'Today and later days')
  const bed = page.getByTestId('focus-step').filter({ hasText:'Make bed' }).filter({ hasNotText:'Drink water' })
  await bed.waitFor()
  await page.clock.runFor(500)
  ok('a ticked one stays ticked, with its time', /0:16[\s⋯]*✓/.test(await bed.innerText()), await bed.innerText())
  const kept = await store(() => ({ runs: JSON.parse(localStorage.getItem('vivian_step_times')).runs.filter(r => r.step === 'ss-bed').length, ticks: JSON.parse(localStorage.getItem('vivian_completions')) }))
  ok('its record is kept and its tick moved, not doubled', kept.runs === 1 && kept.ticks['2026-12-16_r-am~ss-bed'] === true && !kept.ticks['2026-12-16_r-am~water/ss-bed'], JSON.stringify(kept))
  const lines = () => store(() => JSON.parse(localStorage.getItem('vivian_log') || '[]').filter(e => e.label === 'Make bed').map(e => [e.storageKey, e.ts]))
  const moved = await lines()
  ok('the log has it once, at the time it was ticked', moved.length === 1 && moved[0][0] === '2026-12-16_r-am~ss-bed' && moved[0][1] === loggedAt, JSON.stringify([loggedAt, moved]))
  await undo(page)
  await subRow(page, 'Make bed').waitFor()
  await page.clock.runFor(500)
  const undone = await lines()
  ok('Undo puts the tick, time and log line back, once', /0:16[\s⋯]*✓/.test(await subRow(page, 'Make bed').innerText()) && undone.length === 1 && undone[0][0] === '2026-12-16_r-am~water/ss-bed' && undone[0][1] === loggedAt
    && (await saved(page)).steps.join('|') === 'Drink water|Brush teeth', JSON.stringify(undone) + await subRow(page, 'Make bed').innerText())
  await subRow(page, 'Make bed').getByTestId('nested-step-more').tap()
  await own(page, 'Today and later days')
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
  await startFocus(page)
  ok('one quiet + Add step', await page.getByTestId('focus-steps').getByRole('button', { name:/add/i }).count() === 1)
  await page.getByTestId('focus-add-step').tap()
  const panel = page.getByTestId('focus-add')
  ok('it asks where, naming the step', (await panel.getByRole('button').allInnerTexts()).join('|') === 'After Drink water|Inside Drink water|Cancel')
  await panel.getByRole('button', { name:'After Drink water', exact:true }).tap()
  await page.getByTestId('focus-add-name').fill('Open blinds')
  await panel.getByRole('button', { name:'Add', exact:true }).tap()
  ok('then which days', await panel.getByText('Add this step to your routine?', { exact:true }).isVisible())
  ok('and nothing is added yet', (await saved(page)).steps.length === 2)
  await panel.getByRole('button', { name:'Just today', exact:true }).tap()
  await page.getByTestId('focus-step').filter({ hasText:'Open blinds' }).waitFor()
  await page.clock.runFor(500)
  ok('After puts it after, not inside', (await saved(page)).steps.join('|') === 'Drink water|Open blinds|Brush teeth' && await subRow(page, 'Open blinds').count() === 0)
  ok('the step you’re on doesn’t change', await page.getByTestId('focus-step').first().getAttribute('data-current') === '1')
  ok('the note says so', (await page.getByTestId('undo-toast').innerText()).includes('Added Open blinds.'))
  await undo(page)
  await page.getByTestId('focus-step').filter({ hasText:'Open blinds' }).waitFor({ state:'detached' })
  ok('and Undo takes it away', true)
  const was = await page.getByTestId('focus-current-name').innerText()
  await page.getByTestId('focus-add-step').tap()
  await panel.getByRole('button', { name:'Inside Drink water', exact:true }).tap()
  await page.getByTestId('focus-add-name').fill('Take vitamins')
  await panel.getByRole('button', { name:'Add', exact:true }).tap()
  await panel.getByRole('button', { name:'Today and later days', exact:true }).tap()
  await subRow(page, 'Take vitamins').waitFor()
  ok('one added inside doesn’t start by itself', await page.getByTestId('focus-current-name').innerText() === was)
  await page.getByRole('button', { name:'Exit focus', exact:true }).tap()
  ok('leaving Focus asks nothing', await page.getByRole('dialog').count() === 0)
  await ctx.close()
}
// A pale task colour and a deep one, with the phone set to light and to dark.
// Bloom has no dark theme, so the second must look the same as the first.
for (const [name, color, scheme] of [['pale', '#F6E27A', 'light'], ['deep', '#1E2A44', 'dark'], ['purple', '#8B3FD9', 'dark']]) {
  console.log(`\n— a ${name} task, phone set to ${scheme}, to the end —`)
  const { ctx, page, row } = await open(320)
  await page.emulateMedia({ colorScheme:scheme })
  await page.evaluate((color) => { const k = 'vivian_recurring_meta', m = JSON.parse(localStorage.getItem(k)); m['r-am'].color = color; localStorage.setItem(k, JSON.stringify(m)) }, color)
  await page.reload({ waitUntil:'networkidle' })
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await startFocus(page)
  await page.clock.runFor(6000)
  await box(page, 'Make bed').tap(); await page.clock.runFor(1200)
  const seen = await page.locator('.fs-screen').evaluate(root => {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently:true })
    const px = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data] }
    const lum = (v) => { const [r, g, b] = v.slice(0, 3).map(n => { n /= 255; return n <= .03928 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
    const base = px(getComputedStyle(root).getPropertyValue('--fb'))
    const under = (e) => { const over = []; for (let x = e; x && x !== root; x = x.parentElement) { const v = px(getComputedStyle(x).backgroundColor); if (v[3] === 255) return v; if (v[3]) over.push(v) } return over.reverse().reduce((b, v) => b.map((c, i) => i < 3 ? c + (v[i] - c) * v[3] / 255 : 255), base) }
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05) }
    const words = [...root.querySelectorAll('.fs-title, .fs-parent, .fs-name, .fs-time, .fs-word, .fs-planned, .fs-buttons button, .fs-label > span, .fs-side, .fs-add > button')].filter(e => e.textContent.trim() && getComputedStyle(e).visibility !== 'hidden')
      .map(e => [ratio(px(getComputedStyle(e).color), under(e)), e.className])
    const rings = [...root.querySelectorAll('[data-circle]')].map(e => ratio(px(getComputedStyle(e).borderTopColor), under(e.parentElement)))
    return { words:words.sort((a, b) => a[0] - b[0])[0], rings:Math.min(...rings), bg:px(getComputedStyle(root).backgroundColor).slice(0, 3).join() }
  })
  // The step you're on is on a lighter card (Vivian's design): 3 or more there.
  ok('every word reads on what is behind it', seen.words[0] >= 3, JSON.stringify(seen))
  ok('every circle’s outline shows (3 or more)', seen.rings >= 3, JSON.stringify(seen))
  const look = (n) => box(page, n).locator('[data-circle]').evaluate(e => [getComputedStyle(e).backgroundColor, !!e.closest('[data-done]')].join())
  ok('current, done and not started all differ', new Set([await look('Take shower'), await look('Make bed'), await look('Brush teeth')]).size === 3)
  for (const n of ['Take shower', 'Drink water', 'Brush teeth']) { await page.clock.runFor(1200); await box(page, n).tap() }
  await page.clock.runFor(1000)
  ok('at the end: the whole ring, All done', await page.getByTestId('focus-current-name').innerText() === 'All done' && await page.getByTestId('ring-whole').count() === 1)
  await page.getByRole('button', { name:'Exit', exact:true }).tap()
  await page.getByTestId('focus-steps').waitFor({ state:'detached' })
  ok('and back to Today', true)
  await ctx.close()
}
{
  console.log('\n— stopping early —')
  const { ctx, page, row } = await open(320)
  const done = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_completions') || '{}'))
  const sess = () => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('bloom_focus_steps_')))))
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await startFocus(page)
  await page.clock.runFor(16000)
  await page.getByRole('button', { name:'Exit', exact:true }).tap()
  await page.getByTestId('focus-steps').waitFor({ state:'detached' })
  ok('Exit ticks nothing and keeps the time', !Object.values(await done()).some(Boolean) && (await sess()).acc['water/ss-bed'] >= 15000, JSON.stringify([await done(), await sess()]))
  await page.clock.runFor(60000)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  ok('the minute away isn’t counted', /^0:1[5-8]$/.test(await page.getByTestId('step-countdown').innerText()), await page.getByTestId('step-countdown').innerText())
  await page.getByRole('button', { name:'Mark done', exact:true }).tap()
  await page.getByTestId('focus-steps').waitFor({ state:'detached' })
  await page.clock.runFor(500)
  const after = Object.entries(await done()).filter(([, v]) => v).map(([k]) => k)
  ok('then only the routine is ticked, no step', after.join() === '2026-12-16_r-am', after.join())
  ok('it says finished, not complete, with the count', (await page.getByTestId('undo-toast').innerText()).includes('Routine finished. 0 of 4 steps ticked.'), await page.getByTestId('undo-toast').innerText())
  await undo(page); await page.clock.runFor(500)
  ok('and Undo opens it again', !Object.values(await done()).some(Boolean))
  // Both steps ticked, but only one of the two inside: three of four rows.
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  for (const n of ['Make bed', 'Drink water', 'Brush teeth']) { await page.clock.runFor(1200); await box(page, n).tap() }
  await page.clock.runFor(500)
  const shown = await page.locator('.fs').getByRole('checkbox', { checked:true }).count()
  ok('one left open inside: Routine finished, 3 of 4, as shown', await page.getByTestId('focus-current-name').innerText() === 'Routine finished' && await page.getByTestId('focus-parent-label').innerText() === `${shown} of 4 steps ticked` && shown === 3, await page.getByTestId('focus-top').innerText())
  await box(page, 'Take shower').tap(); await page.clock.runFor(500)
  ok('the last one ticked: All done', await page.getByTestId('focus-current-name').innerText() === 'All done' && await page.locator('.fs').getByRole('checkbox', { checked:true }).count() === 4)
  await ctx.close()
}
for (const [w, h] of [[320, 420], [390, 460], [430, 480]]) {
  // As small as the screen gets with a keyboard up.
  console.log(`\n— the Undo note on a short screen, ${w} × ${h} —`)
  const { ctx, page, row } = await open(w)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await startFocus(page)
  await page.setViewportSize({ width:w, height:h })
  await edit(page)
  await subRow(page, 'Take shower').getByTestId('nested-step-more').tap()
  await page.getByRole('button', { name:'Remove', exact:true }).tap()
  const clear = () => page.evaluate(() => { const n = document.querySelector('.bloom-undo-toast')?.getBoundingClientRect(); return !!n && n.bottom <= innerHeight })
  ok('it is there, on screen', await clear())
  const reach = async (l) => { return l.evaluate(b => { b.scrollIntoView({ block:'center' }); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }) }
  ok('the last circle and + Add step can still be reached', await reach(box(page, 'Brush teeth')) && await reach(page.getByTestId('focus-add-step')))
  await page.getByTestId('focus-add-step').tap()
  await page.getByRole('button', { name:'After Drink water', exact:true }).tap()
  ok('so can the name field and its buttons', await clear() && await reach(page.getByTestId('focus-add-name')) && await reach(page.getByTestId('focus-add').getByRole('button', { name:'Cancel', exact:true })))
  await ctx.close()
}
{
  console.log('\n— when a step counts down —')
  const { ctx, page, row } = await open(390)
  const clock = async (runs, plans = {}) => {
    await page.evaluate(([runs, plans]) => {
      const v = JSON.parse(localStorage.getItem('vivian_step_times')); v.subs = {}; v.plans = plans
      v.runs = Array.from({ length:runs }, (_, i) => ({ task:'r-am', step:'water', parent:null, text:'Drink water', ms:120000, at:i + 1, day:`2026-12-1${i + 1}` }))
      localStorage.setItem('vivian_step_times', JSON.stringify(v))
      for (const k of Object.keys(localStorage)) if (k.startsWith('bloom_focus_')) localStorage.removeItem(k)
    }, [runs, plans])
    await page.reload({ waitUntil:'networkidle' }); await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
    await startFocus(page)
    await page.clock.runFor(5000)
    const got = [await page.getByTestId('step-countdown').innerText(), await page.getByTestId('step-clock-word').innerText()]
    await page.getByRole('button', { name:'Exit focus', exact:true }).tap()
    return got
  }
  const up = ([t, w]) => /^0:0\d$/.test(t) && w === 'so far'
  const down = ([t, w]) => /^1:5\d$/.test(t) && w === 'left'
  let g = await clock(0); ok('never timed: up', up(g), g.join())
  g = await clock(1); ok('timed once: still up', up(g), g.join())
  g = await clock(2); ok('timed twice: down from that', down(g), g.join())
  await clock(0)
  await row.getByTestId('checklist-step').filter({ hasText:'Drink water' }).getByTestId('step-plan-minutes').tap()
  await page.getByRole('spinbutton').fill('2'); await page.getByRole('button', { name:'Save', exact:true }).tap()
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  g = [await page.getByTestId('step-countdown').innerText(), await page.getByTestId('step-clock-word').innerText()]
  ok('minutes you set: always down', down(g), g.join())
  await ctx.close()
}
{
  console.log('\n— moved from Today —')
  const { ctx, page, row } = await open(390)
  await row.getByTestId('checklist-substep').filter({ hasText:'Take shower' }).getByTestId('nested-step-more').tap()
  await own(page, 'Today and later days')
  await row.getByTestId('checklist-step').filter({ hasText:'Take shower' }).waitFor()
  ok('Today says it moved', (await page.getByTestId('undo-toast').innerText()).includes('Moved Take shower after Drink water.'))
  await ctx.close()
}
{
  console.log('\n— ticking twice by accident —')
  const { ctx, page, row } = await open(390)
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await startFocus(page)
  await page.clock.runFor(16000)
  const teeth = box(page, 'Brush teeth')
  await teeth.scrollIntoViewIfNeeded()
  const at = await teeth.boundingBox()
  const x = at.x + at.width / 2, y = at.y + at.height / 2
  await page.touchscreen.tap(x, y); await page.clock.runFor(200)
  const now = await teeth.boundingBox()
  ok('the list stays put on a tick', Math.abs(now.y - at.y) < 1, `${at.y} → ${now.y}`)
  await page.touchscreen.tap(x, y); await page.clock.runFor(300)
  const isTicked = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_completions'))['2026-12-16_r-am~teeth'] === true)
  ok('a double tap leaves it ticked', await isTicked())
  await page.clock.runFor(5000)
  ok('and it is still in place five seconds later', Math.abs((await teeth.boundingBox()).y - at.y) < 1 && await isTicked())
  await page.touchscreen.tap(x, y); await page.clock.runFor(300)
  ok('a later tap still unticks it on purpose', !(await isTicked()))
  await ctx.close()
}
{
  console.log('\n— which days —')
  const { ctx, page, row } = await open(390)
  const steps = async () => (await row.getByTestId('checklist-step').allInnerTexts()).map(x => x.split('\n')[0])
  const add = async (name, when) => {
    await page.getByTestId('focus-add-step').tap()
    await page.getByRole('button', { name:'After Drink water', exact:true }).tap()
    await page.getByTestId('focus-add-name').fill(name)
    await page.getByTestId('focus-add').getByRole('button', { name:'Add', exact:true }).tap()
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
  await startFocus(page)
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
  ok('ticked today: not offered', await page.getByTestId('split-offer').count() === 0)
  await seed(false); await page.reload({ waitUntil:'networkidle' }); await line(LONG).waitFor()
  const offer = page.getByTestId('split-offer')
  ok('it offers, and has changed nothing', /Split this into 3 steps\?\s*Floss\s*Mouthwash\s*Tongue scrape/.test(await offer.innerText()) && await row.getByTestId('checklist-substep').count() === 1, await offer.innerText())
  // Wherever it is scrolled to, no floating button lies on its choices.
  for (const y of [560, 640, 700]) {
    await offer.getByRole('button', { name:'Keep together', exact:true }).evaluate((b, y) => window.scrollBy(0, b.getBoundingClientRect().top - y), y)
    await page.waitForTimeout(300)
    const top = await offer.getByRole('button').evaluateAll(bs => bs.map(b => { const r = b.getBoundingClientRect(); return [8, r.width / 2, r.width - 8].every(x => b.contains(document.elementFromPoint(r.x + x, r.y + r.height / 2))) }))
    ok(`no round button covers them (at ${y})`, top.every(Boolean), top.join())
  }
  if (process.env.SHOT_DIR) { await page.screenshot({ path:`${process.env.SHOT_DIR}/split.png` }) }
  await offer.getByRole('button', { name:'Split', exact:true }).tap()
  await line('Tongue scrape').waitFor()
  ok('Split makes three', (await row.getByTestId('checklist-substep').allInnerTexts()).map(x => x.split('\n')[0]).join('|') === 'Floss|Mouthwash|Tongue scrape')
  await undo(page); await line(LONG).waitFor()
  await seed(false); await page.reload({ waitUntil:'networkidle' }); await line(LONG).waitFor()
  await offer.getByRole('button', { name:'Keep together', exact:true }).tap()
  await offer.waitFor({ state:'detached' })
  await page.reload({ waitUntil:'networkidle' }); await line(LONG).waitFor()
  ok('Keep together is not asked again', await offer.count() === 0 && await row.getByTestId('checklist-substep').count() === 1)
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
