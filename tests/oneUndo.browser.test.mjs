// One tap, one Undo: deleting a task (what follows it moves up) and ticking a
// task (its open steps are ticked with it) each go back whole, with one Undo.
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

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
const DAY = '2026-12-15'

try {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {})
  const open = async (extra = {}) => {
    const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago' })
    await ctx.route(u => !['127.0.0.1', 'localhost'].includes(u.hostname), r => r.abort())
    const page = await ctx.newPage()
    page.setDefaultTimeout(8000)
    await page.clock.install({ time:new Date('2026-12-15T08:00:00-06:00') })
    await page.goto(url, { waitUntil:'networkidle' })
    await page.evaluate(([DAY, extra]) => {
      const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
      set('commitments', [
        { id:'c-tidy', text:'Tidy desk', date:DAY, time:'10:00', durationMins:20, done:false },
        { id:'c-post', text:'Post card', date:DAY, time:'12:00', durationMins:15, done:false },
        { id:'c-pack', text:'Pack box', date:DAY, time:'15:00', durationMins:30, done:false },
        { id:'c-late', text:'Late thing', date:DAY, time:'20:00', durationMins:30, done:false },
      ])
      set('commitment_meta', {
        'c-tidy': { description:'Left drawer first', color:'#4A9EB5', subtasks:[{ id:'t1', text:'Papers', done:true }, { id:'t2', text:'Pens', done:false }] },
        'c-post': { fixed:false },
        'c-pack': { subtasks:[{ id:'p1', text:'Tape', done:true }, { id:'p2', text:'Fill', done:false }, { id:'p3', text:'Label', done:false }] },
      })
      set('recurring_tasks_v2', [
        { id:'r-read', label:'10:20 AM — Read', days:[], startDate:'2026-12-01' },
        { id:'r-water', label:'11:00 AM — Water plants', days:[], startDate:'2026-12-01' },
        { id:'r-sort', label:'11:30 AM — Sort mail', days:[], startDate:'2026-12-01' },
        { id:'r-list', label:'4:00 PM — Clean up', days:[], startDate:'2026-12-01' },
      ])
      set('recurring_meta', {
        'r-water': { freq:'daily', durationMins:30, color:'#6BA368', subtasks:[{ id:'w1', text:'Fern' }] },
        'r-read': { freq:'daily', durationMins:30 },
        'r-sort': { freq:'daily', durationMins:30 },
        'r-list': { freq:'daily', durationMins:30, subtasks:[{ id:'a', text:'Dishes' }, { id:'b', text:'Counter' }, { id:'c', text:'Floor', days:['friday'] }] },
      })
      set('completions', { [`${DAY}_r-list~a`]: true }); set('recurring_exceptions', {})
      for (const [k, v] of Object.entries(extra)) set(k, v)
    }, [DAY, extra])
    await page.reload({ waitUntil:'networkidle' })
    const skip = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
    if (await skip.isVisible()) await skip.tap()
    return { ctx, page }
  }
  const row = (page, id) => page.locator(`[data-task-row="${id}"]`).first()
  // Where each task on the day starts, as the day shows it.
  const day = page => page.locator('[data-task-row]').evaluateAll(els => Object.fromEntries(els.map(e => [e.dataset.taskRow, +e.dataset.startMins]).sort()))
  const read = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
  const toast = page => page.getByTestId('undo-toast')
  const undo = page => toast(page).getByRole('button', { name:'Undo', exact:true })
  const settle = page => page.waitForTimeout(500)
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const editorMenu = async (page, id, name, item) => {
    await row(page, id).getByText(name, { exact:true }).first().tap()
    await page.getByRole('button', { name:'More actions', exact:true }).tap()
    await page.getByRole('button', { name:item, exact:true }).tap()
    await settle(page)
  }
  const manage = async (page, id, ...items) => {
    await row(page, id).getByRole('button', { name:'Task actions', exact:true }).tap()
    for (const item of items) await page.getByRole('button', { name:item }).tap()
    await settle(page)
  }
  // Every way of taking a task off the day that moves the rest up.
  const ways = [
    ['a one-time task, from its editor', 'c-tidy', 'r-read', p => editorMenu(p, 'c-tidy', 'Tidy desk', 'Delete')],
    ['a one-time task, from the row’s ⋯', 'c-tidy', 'r-read', p => manage(p, 'c-tidy', /Delete & log why/, /^Delete/)],
    ['a one-time task, unscheduled', 'c-tidy', 'r-read', p => manage(p, 'c-tidy', /Unschedule/)],
    ['a repeating task for today, from its editor', 'r-water', 'r-sort', p => editorMenu(p, 'r-water', 'Water plants', 'Delete this event')],
    ['a repeating task for today, from the row’s ⋯', 'r-water', 'r-sort', p => manage(p, 'r-water', /Delete just this day/, /^Delete/)],
    ['a repeating task from today on, from its editor', 'r-water', 'r-sort', p => editorMenu(p, 'r-water', 'Water plants', 'Delete this & all future')],
    ['a repeating task from today on, from the row’s ⋯', 'r-water', 'r-sort', p => manage(p, 'r-water', /Delete this & all future/)],
    ['a repeating task on every day, from the row’s ⋯', 'r-water', 'r-sort', p => manage(p, 'r-water', /Delete every occurrence/)],
  ]
  for (const [what, id, next, remove] of ways) {
    const { ctx, page } = await open()
    try {
      const before = await day(page)
      const kept = [await read(page, 'commitments'), await read(page, 'commitment_meta'), await read(page, 'recurring_tasks_v2'), await read(page, 'recurring_meta')]
      await remove(page)
      const off = await day(page)
      ok(`${what}: it’s gone and the next one moves up`, !(id in off) && off[next] === before[id], JSON.stringify(off))
      if (process.env.SHOT_DIR && what === ways[0][0]) await page.screenshot({ path:process.env.SHOT_DIR + '/one-undo.png' })
      await undo(page).tap(); await settle(page)
      ok(`${what}: one Undo puts back the task and every time it moved`, same(await day(page), before), JSON.stringify(await day(page)))
      const by = l => Object.fromEntries((l || []).map(x => [x.id, x]))
      const now = [await read(page, 'commitments'), await read(page, 'commitment_meta'), await read(page, 'recurring_tasks_v2'), await read(page, 'recurring_meta')]
      const pick = (s, k) => [s[0], s[2]].map(l => { const x = by(l)[k]; return x ? [x.text ?? x.label, x.date, x.time, k[0] === 'c' ? x.durationMins : null, x.endDate || null] : null })
      const steps = (s, k) => [s[1][k]?.subtasks, s[1][k]?.description, s[1][k]?.color, s[3][k]]
      ok(`${what}: it comes back with its own details and steps`, same(pick(now, id), pick(kept, id)) && same(steps(now, id), steps(kept, id)), JSON.stringify([pick(now, id), steps(now, id)]))
      await page.reload({ waitUntil:'networkidle' }); await settle(page)
      ok(`${what}: still so after a reload`, same(await day(page), before), JSON.stringify(await day(page)))
    } catch (e) { ok(what, false, String(e).split('\n')[0]) }
    await ctx.close()
  }

  {
    // Undo takes back the last thing only, and the next Undo the one before it.
    const { ctx, page } = await open()
    const before = await day(page)
    await row(page, 'c-late').getByTestId('task-check').tap(); await settle(page)
    await editorMenu(page, 'c-tidy', 'Tidy desk', 'Delete')
    await undo(page).tap(); await settle(page)
    const late = async () => (await read(page, 'commitments')).find(c => c.id === 'c-late').done
    ok('undoing a delete leaves the tick you made before it', same(await day(page), before) && await late() === true)
    await page.keyboard.press('Control+z'); await settle(page)
    ok('the next Undo takes that tick back', await late() === false)
    await ctx.close()
  }
  {
    // Nothing after it to move: the same one Undo.
    const { ctx, page } = await open()
    const before = await day(page)
    await editorMenu(page, 'c-late', 'Late thing', 'Delete')
    await undo(page).tap(); await settle(page)
    ok('with nothing to move up, one Undo brings it back too', same(await day(page), before), JSON.stringify(await day(page)))
    await ctx.close()
  }

  // ── Ticking a task and its steps ──
  const steps = async page => (await read(page, 'commitment_meta'))['c-pack'].subtasks.map(s => s.done ? 1 : 0).join('')
  const done = async (page, id) => (await read(page, 'commitments')).find(c => c.id === id).done
  const ticks = async page => { const t = await read(page, 'completions'); return ['', '~a', '~b', '~c'].map(k => t[`${DAY}_r-list${k}`] ? 1 : 0).join('') }
  const tick = async (page, id) => { await row(page, id).getByTestId('task-check').tap(); await settle(page) }
  {
    const { ctx, page } = await open()
    await tick(page, 'c-pack')
    ok('ticking a one-time task ticks its open steps', await steps(page) === '111' && await done(page, 'c-pack'), await steps(page))
    await undo(page).tap(); await settle(page)
    ok('Undo un-ticks it and only the steps that tick changed', await steps(page) === '100' && !await done(page, 'c-pack'), await steps(page))
    await page.reload({ waitUntil:'networkidle' }); await settle(page)
    ok('still so after a reload', await steps(page) === '100' && !await done(page, 'c-pack'), await steps(page))
    await ctx.close()
  }
  {
    const { ctx, page } = await open()
    await tick(page, 'r-list')
    ok('ticking a repeating task ticks today’s open steps', await ticks(page) === '1110', await ticks(page))
    await undo(page).tap(); await settle(page)
    ok('Undo un-ticks it and only the steps that tick changed', await ticks(page) === '0100', await ticks(page))
    await page.reload({ waitUntil:'networkidle' }); await settle(page)
    ok('still so after a reload', await ticks(page) === '0100', await ticks(page))
    await ctx.close()
  }
  {
    // Ticking the last open step ticks the task. Undo of that leaves the steps.
    const { ctx, page } = await open()
    if (!await row(page, 'r-list').getByTestId('checklist').isVisible()) await row(page, 'r-list').getByRole('button', { name:/1\/2|steps?/i }).first().tap()
    await row(page, 'r-list').getByTestId('checklist-step').getByText('Counter', { exact:true }).tap(); await settle(page)
    ok('ticking the last step ticks the task', await ticks(page) === '1110', await ticks(page))
    await undo(page).tap(); await settle(page)
    ok('Undo of that never un-ticks a step you had ticked before', (await ticks(page)).startsWith('01'), await ticks(page))
    await ctx.close()
  }
  {
    // Un-ticking leaves the steps alone, so its Undo does too.
    const { ctx, page } = await open()
    await page.evaluate(() => {
      const c = JSON.parse(localStorage.getItem('vivian_commitments')); c.find(x => x.id === 'c-pack').done = true
      localStorage.setItem('vivian_commitments', JSON.stringify(c))
    })
    await page.reload({ waitUntil:'networkidle' }); await settle(page)
    await tick(page, 'c-pack')
    ok('un-ticking leaves its steps as they are', await steps(page) === '100' && !await done(page, 'c-pack'), await steps(page))
    await undo(page).tap(); await settle(page)
    ok('undoing that ticks the task and no steps', await steps(page) === '100' && await done(page, 'c-pack'), await steps(page))
    await ctx.close()
  }
  {
    // A very quick Undo, before the steps have been ticked.
    const { ctx, page } = await open()
    await row(page, 'r-list').getByTestId('task-check').evaluate(async el => {
      el.click()
      for (let i = 0; i < 200; i++) {
        const b = [...document.querySelectorAll('[data-testid="undo-toast"] button')][0]
        if (b) { b.click(); return }
        await Promise.resolve()
      }
    })
    await settle(page)
    if (await undo(page).isVisible()) { await undo(page).tap(); await settle(page) }
    ok('a quick Undo leaves no step ticked behind it', await ticks(page) === '0100', await ticks(page))
    await ctx.close()
  }
} finally {
  await browser?.close()
  server.close()
}
console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
