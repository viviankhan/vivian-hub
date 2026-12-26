// The ⋯ in a task's sheet is the one menu for what can be done to a task
// (the rows on Today have none of their own). For each kind of task: which
// actions it lists, and that each still does its job and can be undone. Then
// the keyboard, and the size of what you tap.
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

const DAY = '2026-12-16', YESTERDAY = '2026-12-15'
const seed = {
  commitments: [
    { id:'c-one', text:'Email the lab', date:DAY, time:'14:00', durationMins:20, cat:'', done:false },
    { id:'c-next', text:'Sort samples', date:DAY, time:'14:20', durationMins:20, cat:'', done:false },
    { id:'c-any', text:'Buy stamps', date:DAY, time:null, durationMins:10, cat:'', done:false },
    { id:'c-fixed', text:'Dentist', date:DAY, time:'17:00', durationMins:30, cat:'', done:false },
    { id:'c-timer', text:'Sketching', date:DAY, time:'11:40', durationMins:null, cat:'', done:false },
    { id:'c-marked', text:'Stretch', date:DAY, time:'09:00', durationMins:10, cat:'', done:false },
    { id:'c-ticked', text:'Water plants', date:DAY, time:'09:20', durationMins:10, cat:'', done:true },
    { id:'c-block', text:'Deep focus', date:DAY, time:'20:00', durationMins:60, cat:'', done:false },
    { id:'c-past', text:'Read a chapter', date:YESTERDAY, time:'10:00', durationMins:30, cat:'', done:false },
    { id:'imp-1', text:'Seminar', date:DAY, time:'16:00', durationMins:30, cat:'', done:false },
  ],
  commitment_meta: { 'c-fixed':{ fixed:true }, 'c-block':{ block:true }, 'imp-1':{ description:'From Campus' },
    'c-timer':{ openEndedTimer:{ date:DAY, time:'11:40', startAt:new Date(2026, 11, 16, 11, 40).getTime(), endAt:null } } },
  recurring_tasks_v2: [
    { id:'r-pack', label:'18:00 — Pack bag', days:[], startDate:null },
    { id:'r-auto', label:'18:40 — Tidy desk', days:[], startDate:null },
    { id:'r-med', label:'19:10 — Vitamin D', days:[], startDate:null },
    { id:'r-block', label:'21:30 — Wind down', days:[], startDate:null },
  ],
  recurring_meta: {
    'r-pack':{ freq:'daily', durationMins:20, subtasks:[{ id:'s1', text:'Badge' }, { id:'s2', text:'Lunch' }] },
    'r-auto':{ freq:'daily', durationMins:15, routine:'rt-eve', autoComplete:true },
    'r-med':{ freq:'daily', durationMins:5 }, 'r-block':{ freq:'daily', durationMins:45, block:true },
  },
  routines: [{ id:'rt-eve', name:'Evening', tint:'#93B3D6' }],
  recurring_exceptions: {}, completions: { 'c-ticked':true }, day_notes: { [`${DAY}_c-marked`]:{ notDone:true, title:'Stretch' } }, log: [],
  med_tasks: { 'r-med':true },
  wellness_mind: { since:Date.now(), rules:{ morning:false, goodnight:false, askMissed:false, askCheckins:false, askLateNights:false, askBody:false } },
}
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' })
await ctx.route('**/*', r => r.request().url().startsWith(URL_) ? r.continue() : r.abort())
const page = await ctx.newPage()
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', e => errors.push(String(e)))
await page.clock.install({ time: new Date(2026, 11, 16, 12, 0) })
await page.goto(URL_, { waitUntil:'networkidle' })
// Every case starts from the same day.
const fresh = async (day = DAY) => {
  await page.evaluate(([s, DAY]) => {
    localStorage.clear()
    for (const [k, v] of Object.entries(s)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
    localStorage.setItem('vivian_custom_' + DAY, JSON.stringify([{ id:'old-1', label:'4:40 PM — Old local task', tag:'personal' }]))
  }, [seed, DAY])
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(500)
  for (let i = 0; i < 4 && await page.locator('.mind-scrim').isVisible(); i++) await page.locator('.mind-scrim .mind-link').last().click()
  if (day !== DAY) { await page.locator(`[data-daykey="${day}"]`).first().click(); await page.waitForTimeout(500) }
}
const read = (k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const row = (id) => page.locator(`[data-task-row="${id}"]`)
const sheet = page.getByRole('dialog', { name:'Edit task', exact:true })
const menu = page.getByTestId('task-menu')
const open = async (id, title) => {
  if (id.endsWith('-block')) {
    await page.getByRole('button', { name:`${title} — more actions` }).first().click()
    await page.getByRole('menuitem', { name:'Edit block', exact:true }).click()
  } else await row(id).first().getByRole('button', { name:title, exact:true }).click()
  await sheet.getByRole('button', { name:'More actions', exact:true }).click()
  await menu.waitFor()
}
const pick = async (name) => { await menu.getByRole('button', { name, exact:true }).click(); await page.waitForTimeout(400) }
const undo = async () => { await page.getByTestId('undo-toast').getByRole('button', { name:'Undo', exact:true }).click(); await page.waitForTimeout(400) }
// Undo, once more if closing the gap a deleted task leaves was its own step.
const undoUntil = async (back) => {
  for (let i = 0; i < 2 && !await back(); i++) { await page.keyboard.press('Control+z'); await page.waitForTimeout(400) }
  return back()
}
const find = async (id) => (await read('commitments')).find(c => c.id === id)

console.log('\n— what each kind of task lists —')
const KEEP = ['Duplicate', 'Move to Thoughts', 'Save to Saved tasks'], MISSED = 'Missed task', CANCEL = 'Cancel task', INBOX = 'Move to Inbox tasks'
const GONE = ['Delete', 'Delete & log why']
const SERIES = ['Delete this event', 'Delete this event & log why', 'Delete this & all future', 'Delete all events']
const CASES = [
  ['one-off', 'c-one', 'Email the lab', [...KEEP, MISSED, CANCEL, INBOX, ...GONE]],
  ['no time', 'c-any', 'Buy stamps', [...KEEP, INBOX, ...GONE]],
  ['fixed', 'c-fixed', 'Dentist', [...KEEP, MISSED, CANCEL, INBOX, ...GONE]],
  ['added from a calendar', 'imp-1', 'Seminar', [...KEEP, MISSED, CANCEL, INBOX, ...GONE]],
  ['running without an end', 'c-timer', 'Sketching', [...KEEP, INBOX, ...GONE]],
  ['marked “Didn’t get to it”', 'c-marked', 'Stretch', [...KEEP, 'Take off “Missed”', INBOX, ...GONE]],
  ['ticked', 'c-ticked', 'Water plants', [...KEEP, ...GONE]],
  ['one-off block', 'c-block', 'Deep focus', [...KEEP, 'Delete']],
  ['repeating', 'r-pack', 'Pack bag', ['Save to Saved tasks', MISSED, CANCEL, ...SERIES]],
  ['routine part that ticks itself', 'r-auto', 'Tidy desk', ['Save to Saved tasks', MISSED, CANCEL, ...SERIES]],
  ['medication', 'r-med', 'Vitamin D', ['Save to Saved tasks', MISSED, ...SERIES]],
  ['repeating block', 'r-block', 'Wind down', ['Save to Saved tasks', 'Delete this event', 'Delete this & all future', 'Delete all events']],
  ['only on this device', 'old-1', 'Old local task', ['Duplicate', 'Save to Saved tasks', MISSED, CANCEL, ...GONE]],
  ['past day', 'c-past', 'Read a chapter', [...KEEP, MISSED, CANCEL, INBOX, ...GONE], YESTERDAY],
]
await fresh()
ok('no row on Today has a menu of its own', await page.getByRole('button', { name:'Task actions' }).count() === 0)
const before = await read('commitments')
for (const [kind, id, title, want, day] of CASES) {
  if (day) await fresh(day)
  await open(id, title)
  same(kind, (await menu.getByRole('button').allInnerTexts()).map(x => x.trim()), want)
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
}
same('looking at the menus changes nothing', await read('commitments'), before)

console.log('\n— each one works, and Undo puts it back —')
await fresh()
await open('c-one', 'Email the lab'); await pick(MISSED)
ok('didn’t get to it: kept for the day', (await read('day_notes'))[`${DAY}_c-one`]?.notDone === true)
await undo()
ok('…and undone', !(await read('day_notes'))[`${DAY}_c-one`]?.notDone)

await open('c-one', 'Email the lab'); await pick(INBOX)
let c = await find('c-one')
ok('Inbox tasks: no day or time, same task and length', c && !c.date && !c.time && c.durationMins === 20, JSON.stringify(c))
ok('…what follows moves up into its time', /^14:00/.test((await find('c-next')).time), (await find('c-next')).time)
await undo()
c = await find('c-one')
ok('…one Undo puts back the task and what followed', c.date === DAY && /^14:00/.test(c.time) && /^14:20/.test((await find('c-next')).time), JSON.stringify(c))

await open('c-timer', 'Sketching'); await pick(INBOX); await undo()
ok('a running task comes back still running from its own start', (await read('commitment_meta'))['c-timer'].openEndedTimer?.startAt === seed.commitment_meta['c-timer'].openEndedTimer.startAt && (await find('c-timer')).date === DAY)

await open('c-fixed', 'Dentist'); await pick('Delete')
ok('delete: gone', !(await find('c-fixed')))
ok('…and back', await undoUntil(async () => (await find('c-fixed'))?.date === DAY), JSON.stringify([await find('c-fixed'), await read('commitment_meta')]))
await fresh()

await open('c-fixed', 'Dentist'); await pick('Delete & log why')
await menu.getByRole('button', { name:'Back', exact:true }).click()
ok('delete and say why: Back goes back to the menu and deletes nothing', await menu.getByRole('button', { name:'Duplicate', exact:true }).isVisible() && !!(await find('c-fixed')))
await pick('Delete & log why')
await menu.getByRole('textbox', { name:'Reason for deleting' }).fill('They moved it')
await pick('Delete')
ok('…gone, with the reason in the day’s log', !(await find('c-fixed')) && (await read('log')).some(e => e.date === DAY && /Dentist.*They moved it/.test(e.label)), JSON.stringify(await read('log')))
ok('…and Undo brings the task back', await undoUntil(async () => !!(await find('c-fixed'))))
await fresh()

const skipped = async () => Object.keys(await read('recurring_exceptions') || {})
await open('r-pack', 'Pack bag'); await pick('Delete this event')
same('repeating, this day: only this day is skipped', await skipped(), [`r-pack@${DAY}`])
ok('…and back', await undoUntil(async () => await row('r-pack').count() === 1))
await fresh()
await open('r-pack', 'Pack bag'); await pick('Delete this event & log why')
await menu.getByRole('textbox', { name:'Reason for deleting' }).fill('Packed already')
await pick('Delete this event')
ok('…with why: only this day, and the reason is kept', await row('r-pack').count() === 0 && (await read('recurring_tasks_v2')).some(t => t.id === 'r-pack') && (await read('log')).some(e => /Skipped.*Pack bag.*Packed already/.test(e.label)))
ok('…and back', await undoUntil(async () => await row('r-pack').count() === 1))
await fresh()
await open('r-auto', 'Tidy desk'); await pick('Delete this & all future')
ok('this and later days: the series ends the day before', (await read('recurring_meta'))['r-auto']?.endDate === YESTERDAY || (await read('recurring_tasks_v2')).find(t => t.id === 'r-auto')?.endDate === YESTERDAY)
ok('…and the day’s log says so', (await read('log')).some(e => /Ended recurring.*Tidy desk/.test(e.label)))
await open('r-med', 'Vitamin D'); await pick('Delete all events')
ok('all days: the series is gone, and no other one', JSON.stringify((await read('recurring_tasks_v2')).map(t => t.id)) === JSON.stringify(['r-pack', 'r-auto', 'r-block']))

console.log('\n— moving a task in its sheet —')
const move = async (from, to) => {
  await sheet.getByRole('button', { name:from }).click()
  const start = sheet.getByRole('textbox', { name:'Start time', exact:true })
  await start.fill(to); await start.blur()
  await sheet.getByRole('button', { name:'Save changes', exact:true }).click()
}
await fresh()
await row('r-pack').first().getByRole('button', { name:'Pack bag', exact:true }).click()
await move(/6:00 PM – 6:20 PM/, '6:10 PM')
await page.getByRole('button', { name:'Just this event', exact:true }).click(); await page.waitForTimeout(400)
ok('a repeating task with steps moves for the day and stays in its series', (await page.evaluate(d => JSON.parse(localStorage.getItem('vivian_timeshift_' + d) || '{}'), DAY))['r-pack'] === 18 * 60 + 10 && !(await skipped()).length && (await read('commitments')).length === seed.commitments.length)
await undo()
ok('…and Undo puts its time back', (await page.evaluate(d => JSON.parse(localStorage.getItem('vivian_timeshift_' + d) || '{}'), DAY))['r-pack'] === undefined)

await fresh()
await row('old-1').first().getByRole('button', { name:'Old local task', exact:true }).click()
await move(/4:40 PM/, '4:50 PM'); await page.waitForTimeout(500)
const made = (await read('commitments')).filter(x => x.text === 'Old local task')
ok('a task only on this device is saved as a normal one, once', made.length === 1 && /^16:50/.test(made[0].time) && await row('old-1').count() === 0, JSON.stringify(made))
await undo()
ok('…and one Undo puts the old one back', !(await read('commitments')).some(x => x.text === 'Old local task') && await row('old-1').count() === 1)
await open('old-1', 'Old local task'); await pick('Delete')
ok('…and it can be deleted', await row('old-1').count() === 0)

console.log('\n— keyboard —')
await fresh()
const name = row('c-one').getByRole('button', { name:'Email the lab', exact:true })
await name.focus(); await page.keyboard.press('Enter')
ok('Enter on the task opens its sheet, with the keyboard in it', await sheet.isVisible() && await sheet.evaluate(el => el.contains(document.activeElement)))
await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter')
ok('two Tabs and Enter open the ⋯ menu', await menu.isVisible())
await page.keyboard.press('Tab')
ok('Tab goes to its first action', await menu.getByRole('button').first().evaluate(el => el === document.activeElement))
await page.keyboard.press('Escape')
ok('Escape closes the menu and leaves the sheet', !(await menu.count()) && await sheet.isVisible())
const time = sheet.getByRole('button', { name:/2:00 PM – 2:20 PM/ })
await time.focus(); await page.keyboard.press('Enter')
await sheet.getByRole('textbox', { name:'Start time', exact:true }).focus()
await page.keyboard.press('Escape')
ok('Escape in a field only leaves the field', await sheet.isVisible())
await page.keyboard.press('Escape')
ok('then Escape closes the sheet and goes back to the task', !(await sheet.count()) && await name.evaluate(el => el === document.activeElement))

console.log('\n— size of what you tap —')
for (const width of [320, 390, 430]) {
  await page.setViewportSize({ width, height:844 })
  for (const [id, title] of [['c-one', 'Email the lab'], ['c-any', 'Buy stamps'], ['r-pack', 'Pack bag']]) {
    await open(id, title)
    const boxes = [await sheet.getByRole('button', { name:'More actions' }).boundingBox(), await sheet.getByRole('button', { name:'Close', exact:true }).boundingBox()]
    for (const b of await menu.getByRole('button').all()) boxes.push(await b.boundingBox())
    ok(`${width}: ${title}: every target is at least 44px and on screen`, boxes.every(b => b.width >= 43.9 && b.height >= 43.9 && b.x >= 0 && b.x + b.width <= width), JSON.stringify(boxes))
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape')
    const r = await row(id).locator('button', { hasText:title }).first().evaluate(el => { const b = el.closest('[style*="min-height: 44px"]').getBoundingClientRect(); return [b.width, b.height] })
    ok(`${width}: ${title}: so is the row itself`, r[0] >= 44 && r[1] >= 44, r.join())
  }
}
ok('nothing threw', errors.length === 0, errors.join('\n'))
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
