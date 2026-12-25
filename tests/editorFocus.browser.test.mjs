// Focus Now in a task's editor opens Today's own focus screen for that task,
// with its steps, and what is done there is recorded. Edits are saved first.
// Where Today's screen isn't there (Calendar), the editor doesn't offer it.
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startFocus, focusStart } from './_focus.mjs'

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
  const open = async (clock, mins = 30) => {
    const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago' })
    await ctx.route(u => !['127.0.0.1', 'localhost'].includes(u.hostname), r => r.abort())
    const page = await ctx.newPage()
    page.setDefaultTimeout(8000)
    await page.clock.install({ time:new Date(`${DAY}T${clock}:00-06:00`) })
    await page.goto(url, { waitUntil:'networkidle' })
    await page.evaluate(([DAY, mins]) => {
      const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
      set('commitments', [
        { id:'c-tidy', text:'Tidy desk', date:DAY, time:'10:00', durationMins:mins, done:false },
        { id:'c-pin', text:'Dentist', date:DAY, time:'13:00', durationMins:30, done:false },
      ])
      set('commitment_meta', { 'c-tidy': { description:'', subtasks:[{ id:'t1', text:'Papers', done:false }, { id:'t2', text:'Pens', done:false }] }, 'c-pin': { fixed:true } })
      set('recurring_tasks_v2', [
        { id:'r-read', label:'10:30 AM — Read', days:[], startDate:'2026-12-01' },
        { id:'r-water', label:'11:00 AM — Water plants', days:[], startDate:'2026-12-01' },
      ])
      set('recurring_meta', { 'r-read': { freq:'daily', durationMins:30 }, 'r-water': { freq:'daily', durationMins:30 } })
      set('completions', {}); set('recurring_exceptions', {})
    }, [DAY, mins])
    await page.reload({ waitUntil:'networkidle' })
    const skip = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
    if (await skip.isVisible()) await skip.tap()
    return { ctx, page }
  }
  const settle = page => page.waitForTimeout(600)
  const row = (page, id) => page.locator(`[data-task-row="${id}"]`).first()
  const day = page => page.locator('[data-task-row]').evaluateAll(els => Object.fromEntries(els.map(e => [e.dataset.taskRow, +e.dataset.startMins]).sort()))
  const read = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
  const title = page => page.getByPlaceholder("What's happening?")
  const openEditor = async page => { await row(page, 'c-tidy').getByText('Tidy desk', { exact:true }).first().tap(); await title(page).waitFor() }
  // The editor's own button: the one that isn't on the day behind it.
  const editorFocus = page => page.locator('button:not([data-task-row] button)').filter({ hasText:/^\s*Focus Now\s*$/ })
  const screen = page => page.getByTestId('focus-steps')

  {
    const { ctx, page } = await open('10:00')
    await openEditor(page)
    await editorFocus(page).tap(); await settle(page)
    if (process.env.SHOT_DIR) await page.screenshot({ path:process.env.SHOT_DIR + '/editor-focus.png' })
    ok('it opens the focus screen with the task’s steps', await screen(page).isVisible() && await page.getByTestId('focus-step').count() === 2)
    ok('the editor is closed', await title(page).count() === 0)
    ok('nothing edited, so nothing is saved again', !JSON.stringify(await read(page, 'change_history') || []).includes('Edited'), JSON.stringify(await read(page, 'change_history')))
    ok('at its start, nothing moves', JSON.stringify(await day(page)) === JSON.stringify({ 'c-pin':780, 'c-tidy':600, 'r-read':630, 'r-water':660 }), JSON.stringify(await day(page)))
    await startFocus(page); await page.clock.fastForward(120000)
    await screen(page).getByRole('checkbox', { name:'Papers', exact:true }).tap(); await settle(page)
    const meta = await read(page, 'commitment_meta')
    ok('a step ticked there is ticked on the task', meta['c-tidy'].subtasks[0].done === true && meta['c-tidy'].subtasks[1].done === false, JSON.stringify(meta['c-tidy'].subtasks))
    ok('its time is recorded', JSON.stringify(await read(page, 'step_times') || '').includes('t1') , JSON.stringify(await read(page, 'step_times')))
    await ctx.close()
  }
  {
    // Edits: saved, then focus on the task as edited.
    const { ctx, page } = await open('10:00')
    await openEditor(page)
    await title(page).fill('Tidy the desk')
    await page.getByPlaceholder('Add subtask').fill('Cables')
    await page.getByTestId('editor-nested-add').nth(1).tap()
    await page.getByRole('textbox', { name:'New nested step for Pens' }).fill('Blue ones')
    await editorFocus(page).tap(); await settle(page)
    const c = (await read(page, 'commitments')).find(x => x.id === 'c-tidy'), m = (await read(page, 'commitment_meta'))['c-tidy']
    ok('edits are saved, with a step you’d typed but not added', c.text === 'Tidy the desk' && m.subtasks.map(s => s.text).join() === 'Papers,Pens,Cables', JSON.stringify([c.text, m.subtasks]))
    ok('and a step typed inside another', JSON.stringify(await read(page, 'step_times')).includes('Blue ones'))
    ok('focus shows the task as edited', await title(page).count() === 0 && await page.getByTestId('focus-title').innerText() === 'Tidy the desk' && await page.getByTestId('focus-list').getByText('Cables').isVisible())
    await ctx.close()
  }
  {
    // A name can't be empty, so there's nothing to save yet: the sheet stays.
    const { ctx, page } = await open('10:00')
    await openEditor(page)
    await title(page).fill('')
    ok('with an edit that can’t be saved, it doesn’t leave the editor', await editorFocus(page).isDisabled())
    await title(page).fill('Tidy desk')
    ok('put back, it can be used again', await editorFocus(page).isEnabled())
    await ctx.close()
  }
  {
    // A longer task asks about the ones after it, as Save changes does. Focus waits.
    const { ctx, page } = await open('10:00')
    await openEditor(page)
    await page.getByText(/10:00 AM\s*–\s*10:30 AM/).last().tap()
    await page.getByRole('button', { name:'45m', exact:true }).tap()
    await editorFocus(page).tap(); await settle(page)
    const ask = page.getByTestId('shift-choice')
    ok('a new length still asks about the tasks after it, first', await ask.isVisible() && !await screen(page).isVisible())
    await ask.getByRole('button', { name:'Shift none' }).tap(); await settle(page)
    ok('then focus opens', await screen(page).isVisible())
    await ctx.close()
  }
  {
    // Moved to later: it isn't happening now any more, so no Focus Now.
    const { ctx, page } = await open('10:00')
    await openEditor(page)
    await page.getByText(/10:00 AM\s*–\s*10:30 AM/).last().tap()
    const start = page.getByRole('textbox', { name:'Start time' })
    await start.fill('4:00 PM'); await start.press('Tab')
    ok('moved off now, the button goes', await editorFocus(page).count() === 0)
    await ctx.close()
  }
  {
    // Off its start, opening it moves nothing. Its Start now does exactly what
    // Today's own does.
    const before = { 'c-pin':780, 'c-tidy':600, 'r-read':630, 'r-water':660 }
    const opened = {}, after = {}
    for (const from of ['row', 'day', 'editor']) {
      const { ctx, page } = await open('10:10', 30)
      if (from === 'row') await row(page, 'c-tidy').getByRole('button', { name:/Start now/ }).tap()
      else {
        if (from === 'day') await row(page, 'c-tidy').getByRole('button', { name:'Focus Now', exact:true }).tap()
        else { await openEditor(page); await editorFocus(page).tap() }
        await settle(page)
        opened[from] = JSON.stringify(await day(page))
        await focusStart(page).tap()
      }
      const ask = page.getByTestId('shift-choice')
      ok(`${from}: it runs into Read, so it asks`, await ask.isVisible())
      await ask.getByRole('button', { name:'Shift all', exact:true }).tap()
      await settle(page)
      after[from] = JSON.stringify(await day(page))
      await ctx.close()
    }
    ok('10 minutes in, opening it moves nothing', opened.day === JSON.stringify(before) && opened.editor === opened.day, JSON.stringify(opened))
    ok('Start now there moves exactly what Today’s does', after.day === after.row && after.editor === after.row && after.row === JSON.stringify({ ...before, 'c-tidy':610, 'r-read':640, 'r-water':670 }), JSON.stringify(after))
  }
  {
    const { ctx, page } = await open('10:00')
    await page.getByText('Calendar', { exact:true }).last().tap()
    await page.locator('.cal-cell.today-cell').tap()
    await page.locator('.cal-task-row').getByText(/Tidy desk/).tap()
    await title(page).waitFor()
    ok('from Calendar, the editor has no Focus Now', await page.getByText('Focus Now', { exact:true }).count() === 0)
    await ctx.close()
  }
} finally {
  await browser?.close()
  server.close()
}
console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
