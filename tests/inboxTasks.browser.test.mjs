// Inbox tasks: a task with no date waits in the inbox. It is the first bubble
// in the add sheet (pick one → it is scheduled, not copied) and it has a
// dropdown of its own on the Thoughts page.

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
await new Promise(r => server.listen(4231, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS

const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, serviceWorkers: 'block' })
const page = await ctx.newPage()
const errors = []; page.on('pageerror', e => errors.push(String(e)))
await page.clock.install({ time: new Date(2026, 10, 4, 9, 0) })       // Wed 4 Nov 2026
await page.goto(`http://localhost:4231${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('recurring_tasks_v2', [])
  set('thoughts', [])
  set('task_templates', ['Bus Ride', 'Eat Dinner', 'Tidy up', 'Write an unusually long task preset name for the narrow screen'].map((text,i)=>({id:'tpl-'+i,text,durationMins:30})))
  set('commitments', [
    { id:'c-1', text:'Email the core facility', date:null, time:null, durationMins:30, cat:'', done:false, createdAt:'2026-11-01T10:00:00.000Z' },
    { id:'c-2', text:'Order antibodies', date:null, time:null, durationMins:null, cat:'', done:false, createdAt:'2026-11-02T10:00:00.000Z' },
    { id:'c-3', text:'Renew parking pass', date:null, time:null, durationMins:null, cat:'', done:false, createdAt:'2026-11-03T10:00:00.000Z' },
    { id:'c-4', text:'Already dated', date:'2026-11-04', time:'10:00', durationMins:30, cat:'', done:false, createdAt:'2026-11-01T10:00:00.000Z' },
    { id:'c-5', text:'Finished long ago', date:null, time:null, durationMins:null, cat:'', done:true, createdAt:'2026-10-01T10:00:00.000Z' },
  ])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)
const store = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const task = async (id) => (await store('commitments')).find(c => c.id === id)

console.log('\n— the first bubble in the add sheet —')
{
  await page.locator('.today-fab').click(); await page.waitForTimeout(400)
  const bubble = page.getByTestId('inbox-bubble')
  ok('the add sheet has an Inbox tasks bubble', await bubble.isVisible())
  ok('it counts the undated, unfinished tasks', /Inbox tasks\s*3/.test((await bubble.innerText()).replace(/\n/g, ' ')), await bubble.innerText())
  ok('it is the first bubble in its row', await bubble.evaluate(el => el.parentElement.firstElementChild === el))
  const presets = page.getByTestId('task-menu-presets')
  const showAll = page.getByRole('button', {name:'Show all presets'})
  const inBounds = el => {
    const r = el.getBoundingClientRect()
    return el.scrollWidth === el.clientWidth && Array.from(el.children).every(child => {
      const b = child.getBoundingClientRect()
      return b.left >= r.left - 1 && b.right <= r.right + 1 && b.height >= 44
    })
  }
  ok('quick presets wrap inside the card with 44px targets and no horizontal overflow', await presets.evaluate(inBounds))
  const longPreset = presets.getByTitle('Write an unusually long task preset name for the narrow screen', {exact:true})
  ok('extra presets stay behind a labeled button', await longPreset.count() === 0)
  await showAll.click()
  ok('expansion reveals even long presets without a horizontal scroll strip', await longPreset.isVisible() && await presets.evaluate(inBounds))
  await longPreset.click()
  ok('choosing an expanded preset still fills the task', /unusually long task preset/.test(await page.getByPlaceholder("What's happening?").inputValue()))
  await page.getByRole('button', {name:'Show fewer presets'}).click()
  ok('the selected preset stays visible when the menu is collapsed', await longPreset.isVisible() && await presets.evaluate(inBounds))
  await bubble.click(); await page.waitForTimeout(300)
  const menu = page.getByRole('dialog', { name: 'Inbox tasks' })
  const rows = await menu.getByTestId('inbox-task').allInnerTexts()
  ok('it opens a menu of the unscheduled tasks', rows.length === 3 && rows.some(r => /Order antibodies/.test(r)), JSON.stringify(rows))
  ok('dated and finished tasks are not in it', !rows.some(r => /Already dated|Finished long ago/.test(r)))
  ok('newest first', /Renew parking pass/.test(rows[0]), rows[0])
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/inbox-menu.png` })
  await menu.getByText('Order antibodies').click(); await page.waitForTimeout(400)
  const editor = page.getByRole('dialog', {name:'Edit task',exact:true})
  ok('picking one opens the same normal task editor without a scheduling sheet', await editor.locator('.add-title-input').inputValue() === 'Order antibodies' && !(await page.getByTestId('task-schedule').count()))
  await editor.getByRole('button', {name:'Close', exact:true}).click()
  ok('closing the adopted task returns to the original draft without placing the Inbox task',
    /unusually long task preset/.test(await page.getByPlaceholder("What's happening?").inputValue()) && !(await task('c-2')).date)
  await bubble.click()
  await menu.getByText('Order antibodies').click()
  await editor.getByPlaceholder('Add notes, details, anything to remember…').fill('Save this detail too')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/inbox-picked.png` })
  await editor.getByRole('button', { name: 'Save changes' }).click(); await page.waitForTimeout(600)
  const all = await store('commitments')
  ok('saving puts that task on the day you were adding to', (await task('c-2')).date === '2026-11-04', JSON.stringify(await task('c-2')))
  ok('and preserves the edited details with the original ID', (await store('commitment_meta'))['c-2']?.description === 'Save this detail too')
  ok('and does not make a copy', all.length === 5 && all.filter(c => c.text === 'Order antibodies').length === 1, String(all.length))
}

console.log('\n— the dropdown in Thoughts —')
{
  await page.locator('button:visible', { hasText: /^Thoughts$/ }).first().click(); await page.waitForTimeout(500)
  const panel = page.getByTestId('inbox-tasks-panel')
  ok('Thoughts has an Inbox tasks dropdown', await panel.isVisible() && /Inbox tasks\s*2/.test((await panel.innerText()).replace(/\n/g, ' ')), await panel.innerText())
  ok('closed until you open it', await panel.getByTestId('inbox-task').count() === 0)
  await panel.getByRole('button', { name: /Inbox tasks/ }).click(); await page.waitForTimeout(300)
  ok('opening it lists the tasks', await panel.getByTestId('inbox-task').count() === 2)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/inbox-thoughts.png` })
  const row = (t) => panel.getByTestId('inbox-task').filter({ hasText: t })
  await row('Renew parking pass').getByRole('button', {name:'Open Renew parking pass'}).click()
  const normal = page.getByRole('dialog', {name:'Edit task',exact:true})
  ok('Thoughts gives the same editor on row tap; there is no second edit button',
    await normal.locator('.add-title-input').inputValue() === 'Renew parking pass' && !await page.getByTestId('task-schedule').count() && !await row('Renew parking pass').getByTitle('Edit task').count())
  await normal.getByRole('button', {name:'Close',exact:true}).click()
  await row('Renew parking pass').getByTitle('Put it on today').click(); await page.waitForTimeout(500)
  ok('Today puts a task on today', (await task('c-3')).date === '2026-11-04' && await panel.getByTestId('inbox-task').count() === 1)
  await row('Email the core facility').getByTitle('Mark done').click(); await page.waitForTimeout(600)
  const done = await task('c-1')
  ok('✓ finishes it, on today', done.done === true && done.date === '2026-11-04', JSON.stringify(done))
  ok('the inbox is then empty', /Inbox tasks\s*0/.test((await panel.innerText()).replace(/\n/g, ' ')) && /No tasks waiting/.test(await panel.innerText()))
}

console.log('\n— clearing a date sends a task to the inbox —')
{
  await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('vivian_commitments')).map(x => x.id === 'c-4' ? { ...x, date: null, time: null } : x)
    localStorage.setItem('vivian_commitments', JSON.stringify(c))
  })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)
  await page.locator('button:visible', { hasText: /^Timeline$/ }).first().click(); await page.waitForTimeout(500)
  await page.locator('.today-fab').click(); await page.waitForTimeout(400)
  ok('the bubble counts it', /Inbox tasks\s*1/.test((await page.getByTestId('inbox-bubble').innerText()).replace(/\n/g, ' ')))
}

console.log('remove without opening a task')
{
  const cdp = await ctx.newCDPSession(page)
  const touch = async (target, drag = false) => {
    await target.scrollIntoViewIfNeeded()
    const b = await target.boundingBox()
    const x = b.x + b.width / 2, y = b.y + b.height / 2
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x, y }] })
    if (drag) await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x, y:y-30 }] })
    await page.waitForTimeout(600)
    await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] })
  }
  const before = (await store('commitments')).length
  // Every press event the page sees during the hold, printed if the hold fails.
  await page.evaluate(() => {
    window.__holdLog = []
    for (const k of ['pointerdown','pointerup','pointercancel','pointerleave','touchstart','touchend','touchcancel','contextmenu','click'])
      document.addEventListener(k, e => window.__holdLog.push(k + ':' + (e.target?.title || e.target?.tagName || '') + (e.pointerType ? ':' + e.pointerType : '') + (e.defaultPrevented ? ':prevented' : '')), true)
  })
  const holdTarget = page.getByTitle('Tidy up', {exact:true})
  const holdInfo = { matches: await holdTarget.count(), cls: await holdTarget.first().getAttribute('class') }
  await touch(holdTarget)
  const removePreset = page.getByRole('button', {name:'Remove Tidy up', exact:true})
  const revealed = await removePreset.isVisible()
  if (!revealed) console.log('  (hold log)', JSON.stringify({ ...holdInfo, events: await page.evaluate(() => window.__holdLog), bar: await page.getByTestId('picker-remove-bar').count() }))
  ok('holding a preset reveals its X without applying it', revealed && !(await page.getByPlaceholder("What's happening?").inputValue()))
  ok('holding one preset shows the X on every preset', await page.getByTestId('task-menu-presets').getByRole('button', { name:/^Remove / }).count() > 1)
  // With the menu shown, the released click can land on a different row's X.
  // Drive the same held gesture to its threshold, then model that hit target.
  await holdTarget.scrollIntoViewIfNeeded()
  const heldBox = await holdTarget.boundingBox()
  const releaseOn = page.getByRole('button', { name:'Remove Bus Ride', exact:true })
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x:heldBox.x + heldBox.width / 2, y:heldBox.y + heldBox.height / 2 }] })
  await page.clock.runFor(550)
  await releaseOn.dispatchEvent('click', { detail:1 })
  await cdp.send('Input.dispatchTouchEvent', { type:'touchCancel', touchPoints:[] })
  ok('a retargeted release on another X cannot delete or open anything',
    (await store('task_templates')).some(x => x.id === 'tpl-0') &&
    (await store('task_templates')).some(x => x.id === 'tpl-2') &&
    !(await page.getByPlaceholder("What's happening?").inputValue()) && await removePreset.isVisible())
  await removePreset.click()
  ok('X deletes a preset straight away and leaves tasks on days and in Inbox alone', !(await store('task_templates')).some(x => x.id === 'tpl-2') && (await store('commitments')).length === before)
  ok('deleting a preset offers Undo', /Tidy up/.test(await page.getByTestId('undo-toast').innerText()))
  await page.getByTestId('picker-remove-done').click()
  ok('Done puts the presets back', await page.getByTestId('task-menu-presets').getByRole('button', { name:/^Remove / }).count() === 0)
  await page.getByTestId('inbox-bubble').click()
  const menu = page.getByRole('dialog', { name:'Inbox tasks' })
  const taskButton = menu.getByRole('button', { name:'Open Already dated' })
  await touch(taskButton, true)
  ok('moving a finger cancels a pending hold', await menu.getByRole('button', { name:'Remove Already dated', exact:true }).count() === 0)
  await touch(taskButton)
  const removeTask = menu.getByRole('button', { name:'Remove Already dated', exact:true })
  ok('holding an Inbox row reveals its X without scheduling it', await removeTask.isVisible() && await page.getByTestId('task-schedule').count() === 0)
  await taskButton.click()
  ok('a tap on a row while the Xs show puts the list back without opening it', await removeTask.count() === 0 && await page.getByTestId('task-schedule').count() === 0 && !!await task('c-4'))
  await touch(taskButton)
  const externallySetDate = date => page.evaluate(date => {
    const key = 'vivian_commitments'
    const rows = JSON.parse(localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify(rows.map(r => r.id === 'c-4' ? { ...r, date } : r)))
  }, date)
  await externallySetDate('2026-11-05')
  const declineMessages = []
  const recordAlert = async d => { declineMessages.push(d.message()); await d.dismiss() }
  page.on('dialog', recordAlert)
  await removeTask.click()
  await page.waitForTimeout(100)
  page.off('dialog', recordAlert)
  ok('a stale picker cannot delete a task since scheduled elsewhere', (await task('c-4'))?.date === '2026-11-05' && declineMessages.length === 1 && await menu.isVisible())
  await externallySetDate(null)
  await removeTask.click()
  await page.waitForTimeout(200)
  ok('X deletes just that Inbox task without asking, keeping the picker open', await menu.isVisible() && !(await task('c-4')) && (await store('commitments')).length === before - 1)
  ok('deleting an Inbox task offers Undo above the menu', await page.getByTestId('undo-toast').getByRole('button').isVisible())
  await menu.getByRole('button', {name:'Close',exact:true}).click()
}
ok('no page errors', errors.length === 0, errors.join('\n'))
console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
