// Saved tasks: tap one, then shared date and time sheet.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = process.env.BLOOM_TEST_DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4190, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 9, 16, 39) })
await page.goto(`http://localhost:4190${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [
    { id:'c-u', text:'Call the pharmacy', date:'2026-12-09', time:null, durationMins:10, cat:'', done:false },
    { id:'c-move', text:'Call the clinic', date:'2026-12-09', time:'18:00', durationMins:10, cat:'', done:false },
  ])
  set('commitment_meta', { 'c-move': { description: 'Ask about the refill', fixed: true } }); set('recurring_tasks_v2', []); set('recurring_meta', {})
  set('tracker_entries', [{ id:'e-c-u', taskId:'c-u', title:'Existing observation', notes:'Keep the recorded note' }])
  set('task_templates', [{ id:'tpl-bus', text:'Bus ride', durationMins:25, color:'#7FA8C9', description:'Bring the card', person:'Fixture', subtasks:[{ id:'original-step', text:'tap card', days:['Tue'] }] }, { id:'tpl-gym', text:'Climbing', durationMins:60 }])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
ok('the corner is the + and one more button, not a row of them', await page.locator('.today-fab').count() === 1 && await page.locator('[data-testid="fab-more"]').count() === 1 && await page.locator('[data-testid="saved-open"]').count() === 0)
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))
await page.click('.today-fab'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(400)
const names = await page.$$eval('[data-testid="saved-row"] .saved-name', e => e.map(x => x.textContent))
const dayRow = page.locator('[data-testid="saved-row"][data-kind="task"]', { hasText:'Call the pharmacy' })
const ordinaryActions = page.getByRole('button', { name:'Actions for Bus ride', exact:true })
await ordinaryActions.click()
const removalOfDay = page.getByRole('button', { name:'Remove Call the pharmacy', exact:true })
const exposed = await removalOfDay.count()
if (exposed && process.env.BLOOM_REPRO_UNSAFE === '1') {
  await removalOfDay.click()
  await page.waitForTimeout(250)
}
ok('a real Today commitment never gets Remove even when preset removal mode is open',
  await dayRow.isVisible() && exposed === 0)
ok('the original commitment and its linked record remain intact',
  (await stored()).some(c => c.id==='c-u' && c.date==='2026-12-09') &&
  await page.evaluate(() => (JSON.parse(localStorage.getItem('vivian_tracker_entries') || '[]')).some(e => e.id==='e-c-u' && e.notes==='Keep the recorded note')))
if (process.env.BLOOM_REPRO_UNSAFE === '1') {
  await ctx.close(); await browser.close(); server.close()
  process.exit(fail ? 1 : 0)
}
await page.getByRole('button', { name:'Done', exact:true }).click()

ok('the button lists your saved tasks, and what on today has no time yet', JSON.stringify(names) === JSON.stringify(['Bus ride', 'Climbing', 'Call the pharmacy']), JSON.stringify(names))
const editBus = async () => { await ordinaryActions.click(); await page.getByRole('button', { name:'Edit Bus ride', exact:true }).click(); await page.waitForTimeout(300) }
await editBus()
const scheduler = page.getByTestId('task-schedule')
const editor = page.getByRole('dialog', {name:'Edit task', exact:true})
const standardEditor = page.locator('.add-title-input:visible').last()
const adder = page.getByRole('dialog', {name:'Add to Today', exact:true})
const templates = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_task_templates')))
const beforeCopy = await templates()
ok('Edit opens the saved task in the standard editor, with no scheduler or start fields', await editor.isVisible() && await standardEditor.inputValue() === 'Bus ride' && !(await scheduler.count()) && !(await page.getByRole('textbox', {name:'Start time'}).count()))
await standardEditor.fill('An unsaved draft')
await editor.getByRole('button', {name:'Close', exact:true}).click()
ok('closing discards the draft and does not schedule anything', (await stored()).length === 2 && JSON.stringify(await templates()) === JSON.stringify(beforeCopy) && await page.getByTestId('saved-row').count() === 3)
await page.getByTestId('saved-row').first().click()
ok('tapping a saved task fills in the new task and adds nothing yet', await page.getByTestId('saved-tasks').count() === 0 && await standardEditor.inputValue() === 'Bus ride' && (await stored()).length === 2)
await adder.getByText(/no start time/).click()
ok('only the time is left, in the same sheet', await adder.isVisible() && await page.getByRole('textbox', {name:'Start time'}).isVisible() && !(await scheduler.count()))
await page.locator('.task-clock-action', { hasText: 'Start now' }).click()
await adder.getByRole('button', { name: 'Add to today', exact:true }).click()
await page.waitForTimeout(600)
const bus = (await stored()).find(c => c.text === 'Bus ride')
ok('Start now adds a copy today at this minute, with its length', !!bus && bus.date === '2026-12-09' && /^16:39/.test(bus.time) && bus.durationMins === 25 && !bus.done, JSON.stringify(bus))
ok('the scheduled copy leaves the reusable original untouched', JSON.stringify(await templates()) === JSON.stringify(beforeCopy))
const busMeta = await page.evaluate(id => JSON.parse(localStorage.getItem('vivian_commitment_meta'))[id], bus?.id)
ok('a copy inherits note, person, color and checklist without reusing a step id', bus?.person === 'Fixture' && busMeta?.description === 'Bring the card' && busMeta.color === '#7FA8C9' && busMeta.subtasks[0].text === 'tap card' && busMeta.subtasks[0].id !== 'original-step' && busMeta.subtasks[0].done === false, JSON.stringify(busMeta))
await page.click('.today-fab'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(300)
await page.getByTestId('saved-row').nth(1).click()
await adder.getByText(/no start time/).click()
await page.getByRole('textbox', { name: 'Start time' }).fill('19:15')
await adder.getByRole('button', { name: 'Add to today', exact:true }).click()
await page.waitForTimeout(600)
const gym = (await stored()).find(c => c.text === 'Climbing')
ok('scheduling a copy uses the time you give', !!gym && /^19:15/.test(gym.time) && gym.durationMins === 60, JSON.stringify(gym))
await page.click('.today-fab'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(300)
await page.locator('[data-testid="saved-row"]', { hasText: 'Call the pharmacy' }).click()
ok('a real task still opens the same editor from Saved tasks', await standardEditor.inputValue() === 'Call the pharmacy' && await page.getByRole('button', {name:'Save changes'}).isVisible() && !(await scheduler.count()) && !(await adder.count()))
ok('opening the editor does not schedule or duplicate the task', (await stored()).filter(c=>c.id==='c-u').length === 1 && (await stored()).find(c=>c.id==='c-u')?.time == null)
await page.getByText(/10m.*no start time|10 min.*no start time/).click()
await page.locator('.task-clock-action', { hasText: 'Start now' }).click()
await page.getByRole('button', {name:'Save changes',exact:true}).click()
await page.waitForTimeout(600)
const call = (await stored()).find(c => c.id === 'c-u')
ok('an unscheduled task is given its time, not copied', /^16:39/.test(call.time || '') && (await stored()).filter(c => c.text === 'Call the pharmacy').length === 1, JSON.stringify(call))
// Making a saved task from the sheet itself.
await page.click('.today-fab'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(300)
ok('the sheet has a + New saved task button', await page.locator('[data-testid="saved-new"]').count() === 1)
await page.click('[data-testid="saved-new"]'); await page.waitForTimeout(300)
ok('a new preset opens the shared editor with only preset fields', await editor.locator('.add-title-input').count() === 1 && !(await editor.getByText('Add a date',{exact:true}).count()) && !(await editor.getByText('Add a time',{exact:true}).count()))
await page.locator('input[placeholder="Name this task"]').fill('Water the plants')
await page.locator('button', { hasText: 'Add to Saved tasks' }).click(); await page.waitForTimeout(500)
const tpls = JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_task_templates')))
ok('it is saved, with no day or time', tpls.length === 3 && tpls.some(t => t.text === 'Water the plants' && !t.date && !t.time), JSON.stringify(tpls))
const after = await page.$$eval('[data-testid="saved-row"] .saved-name', e => e.map(x => x.textContent))
ok('the sheet comes back with it in the list', after.includes('Water the plants'), JSON.stringify(after))
const actions = page.getByRole('button', { name:'Actions for Bus ride', exact:true })
await actions.focus()
await page.keyboard.press('Enter')
const remove = page.getByRole('button', { name:'Remove Bus ride', exact:true })
ok('keyboard opens the same safe remove action without navigating to the scheduler', await remove.isVisible() && !await scheduler.isVisible())
ok('every saved task shows its X at once', await page.getByRole('button', { name:'Remove Water the plants', exact:true }).isVisible())
await page.keyboard.press('Enter')
await page.waitForTimeout(200)
ok('removing the template keeps the already scheduled copy', !(await page.getByTestId('saved-row').filter({hasText:'Bus ride'}).count()) &&
  (await stored()).some(c => c.id === bus?.id))
ok('removing a saved task offers Undo', /Bus ride/.test(await page.getByTestId('undo-toast').innerText()))
await page.getByTestId('undo-toast').getByRole('button').click()
await page.waitForTimeout(200)
ok('Undo puts the saved task back', JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_task_templates'))).some(t => t.text === 'Bus ride'))
await page.keyboard.press('Escape')

await page.getByTestId('saved-tasks').getByRole('button', { name: 'Close', exact: true }).click()
ok('closing the list goes back to the new task', await adder.isVisible() && await standardEditor.inputValue() === '')
await adder.getByRole('button', { name: 'Close', exact: true }).click()
await page.getByTestId('fab-more').click()
const inMenu = (await page.locator('.today-fab-item').allInnerTexts()).map(x => x.trim())
ok('the ⋯ menu has the Thought journal and the Assistant, and no saved or inbox tasks', inMenu.includes('Thought journal') && inMenu.includes('Assistant') && !/Saved|Inbox/.test(inMenu.join()), inMenu.join())
await page.getByRole('button', { name:'AI assistant', exact:true }).click()
ok('with no account the Assistant opens and says what planning needs', /isn’t connected to one/.test(await page.getByTestId('assistant-setup').innerText()) && !await page.getByRole('textbox', { name:'Plan a task or event' }).count())
await page.getByRole('button', { name:'Ask', exact:true }).click()
ok('and Ask is still there', await page.getByRole('textbox', { name:'Ask about your records' }).isVisible())
await page.getByRole('button', { name:'Close', exact:true }).last().click()
await page.locator('[data-task-row="c-move"]').getByText('Call the clinic', { exact: true }).click()
const taskSheet = page.getByRole('dialog', { name: 'Edit task', exact: true })
await taskSheet.getByText('6:00 PM – 6:10 PM', { exact: true }).last().click()
const startField = taskSheet.getByRole('textbox', { name: 'Start time', exact: true })
ok('a timeline task moves in its own sheet, which opens with the current time, and no second scheduler', /^6:00 PM$/.test(await startField.inputValue()) && !(await scheduler.count()))
await startField.fill('17:00'); await startField.blur()
await taskSheet.getByRole('button', { name: /Wednesday, December 9/ }).click()
await taskSheet.getByPlaceholder('MM/DD/YYYY').fill('12102026')
await taskSheet.getByRole('button', { name: 'Save changes', exact: true }).click()
await page.waitForTimeout(600)
const moved = (await stored()).find(c => c.id === 'c-move')
const meta = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitment_meta')))
ok('rescheduling keeps the same task, duration, notes and pin', moved.date === '2026-12-10' && /^17:00/.test(moved.time) && moved.durationMins === 10 && meta['c-move'].description === 'Ask about the refill' && meta['c-move'].fixed === true)
await page.clock.setSystemTime(new Date(2026, 11, 11, 10, 0))
await page.evaluate(() => {
  localStorage.setItem('bloom_repair_fri1211_v1', 'already repaired')
  localStorage.setItem('vivian_commitments', JSON.stringify([
    { id: 'c-seminar', text: 'From Academia to Industry — A Seminar', date: '2026-12-11', time: null, durationMins: 60 },
    { id: 'c-1796763422469-y9bs', text: 'Lunch & Special Q&A session', date: '2026-12-11', time: '12:00', durationMins: 90 },
  ]))
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForFunction(() => {
  const meta = JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}')
  return meta['c-seminar']?.fixed === true && meta['c-1796763422469-y9bs']?.fixed === true
})
const friday = await stored()
ok('both Friday events are pinned even if the earlier repair ran, and the missing time is restored', friday.some(c => c.id === 'c-seminar' && /^11:00/.test(c.time)) && friday.some(c => c.id === 'c-1796763422469-y9bs' && /^12:00/.test(c.time)))
await page.evaluate(() => {
  const rows = JSON.parse(localStorage.getItem('vivian_commitments'))
  localStorage.setItem('vivian_commitments', JSON.stringify([...rows, {id:'c-shop',text:'Shopping',date:null,time:null,durationMins:45,cat:'',done:false}]))
  const meta = JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}')
  localStorage.setItem('vivian_commitment_meta', JSON.stringify({...meta,'c-shop':{description:'Bring reusable bags',subtasks:[{id:'a',text:'Buy groceries',done:false}]}}))
})
await page.reload({waitUntil:'networkidle'})
await page.waitForTimeout(800)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
await page.locator('.today-fab').click()
await page.getByTestId('inbox-open').click()
await page.getByTestId('saved-row').filter({hasText:'Shopping'}).click()
ok('Shopping in Inbox opens the same editable task, with its notes and checklist', await standardEditor.inputValue() === 'Shopping' && await editor.getByPlaceholder('Add notes, details, anything to remember…').inputValue() === 'Bring reusable bags' && await page.locator('textarea,input').filter({visible:true}).evaluateAll(els=>els.some(e=>e.value==='Buy groceries')) && !(await scheduler.count()))
await page.getByRole('button', {name:'More actions'}).click()
ok('an Inbox task still offers Already done as an explicit action', await page.getByText('Already done',{exact:true}).isVisible() && (await stored()).find(c=>c.id==='c-shop')?.done === false)
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
