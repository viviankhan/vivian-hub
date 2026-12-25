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
const filled = (b) => b.evaluate(e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' || e.textContent.trim() !== '')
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
  await page.getByRole('button', { name:'Make it its own step', exact:true }).tap()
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
  ok('its record and its tick are saved', kept.runs === 1 && kept.ticks['2026-12-16_r-am~ss-bed'] === true && kept.ticks['2026-12-16_r-am~water/ss-bed'] === true, JSON.stringify(kept))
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
  await page.getByRole('button', { name:'Make it its own step', exact:true }).tap()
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
  await page.getByTestId('focus-nextstep-input').press('Enter')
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
