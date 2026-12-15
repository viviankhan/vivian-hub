// "I didn't get to it": the task's Manage menu records that a planned task
// didn't happen (lib/notDone.js); the row then says so, ticking it takes the
// mark off, and an unticked task on a past day carries the same words.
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
await new Promise(r => server.listen(4197, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 15, 16, 0) })
await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [
    { id:'c-read', text:'Read the paper', date:'2026-12-15', time:'14:00', durationMins:30, cat:'', done:false },
    { id:'c-call', text:'Call the clinic', date:'2026-12-15', time:'18:00', durationMins:15, cat:'', done:false },
    { id:'c-old', text:'Write the summary', date:'2026-12-14', time:'10:00', durationMins:30, cat:'', done:false },
    { id:'c-old-done', text:'Email the lab', date:'2026-12-14', time:'11:00', durationMins:10, cat:'', done:true },
  ])
  set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {}); set('completions', { 'c-old-done': true }); set('day_notes', {}); set('log', [{date:'2026-12-12',dateLabel:'Saturday, December 12',label:'2:00 PM — Read the paper',storageKey:'old-same-title',ts:'2026-12-12T14:30:00Z'}])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const chip = (id) => page.locator(`[data-task-row="${id}"] [data-testid="not-done-chip"]`)
const read = (k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)

ok('a task still to come has no "Didn’t get to it"', await chip('c-call').count() === 0)
ok('nor does one only past its time that you haven’t touched', await chip('c-read').count() === 0)

await page.locator('[data-task-row="c-read"]').getByRole('button', { name: 'Task actions' }).click()
const mark = page.getByTestId('mark-not-done')
ok('the Manage menu offers “I didn’t get to it”', await mark.isVisible() && /I didn’t get to it/.test(await mark.textContent()))
await mark.click(); await page.waitForTimeout(600)
const notes = await read('day_notes')
ok('it is recorded for that day, with the time it was planned for', notes?.['2026-12-15_c-read']?.notDone === true && notes['2026-12-15_c-read'].title === 'Read the paper' && notes['2026-12-15_c-read'].time === '14:00', JSON.stringify(notes))
ok('the row now says “Didn’t get to it”', await chip('c-read').count() === 1 && /Didn’t get to it/i.test(await chip('c-read').textContent()))
ok('a same-title past activity entry survives the missed mark', (await read('log'))?.some(e => e.storageKey === 'old-same-title'))
const comps = await read('completions')
ok('marking missed does not create a completion override', !('c-read' in comps), JSON.stringify(comps))
ok('the row no longer says overdue', await page.locator('[data-task-row="c-read"]', { hasText: 'OVERDUE' }).count() === 0)

await page.getByRole('button', { name:'Undo', exact:true }).last().click()
await page.waitForFunction(() => !('c-read' in JSON.parse(localStorage.getItem('vivian_completions'))) &&
  !JSON.parse(localStorage.getItem('vivian_day_notes'))?.['2026-12-15_c-read']?.notDone, null, {timeout:5000})
ok('one Undo restores the original unchecked record and clears the missed mark', await chip('c-read').count() === 0)
await page.locator('[data-task-row="c-read"]').getByRole('button', { name: 'Task actions' }).click()
await page.getByTestId('mark-not-done').click()
await page.waitForTimeout(500)

await page.locator('[data-task-row="c-read"]').getByRole('button', { name: 'Task actions' }).click()
ok('the menu then offers to take it off', /Take off/.test(await page.getByTestId('mark-not-done').textContent()))
await page.getByRole('button', { name: 'Cancel', exact: true }).click()
await page.reload({ waitUntil:'networkidle' })
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
await page.locator('[data-task-row="c-read"]').getByRole('button', {name:'Task actions'}).click()
await page.getByTestId('mark-not-done').click()
await chip('c-read').waitFor({state:'hidden'})
ok('Take off still works after reload without leaving a false completion override', !('c-read' in await read('completions')))
await page.locator('[data-task-row="c-read"]').getByRole('button', {name:'Task actions'}).click()
await page.getByTestId('mark-not-done').click()
await chip('c-read').waitFor({state:'visible'})

await page.locator('[data-task-row="c-read"] [data-testid="task-check"]').click(); await page.waitForTimeout(800)
ok('ticking it after all takes the mark off', !(await read('day_notes'))?.['2026-12-15_c-read']?.notDone && await chip('c-read').count() === 0)

await page.locator('[data-task-row="c-read"]').getByText('Read the paper', {exact:true}).click()
await page.getByRole('button', { name:'More actions', exact:true }).click()
ok('a task checked off by hand has no missed action in the editor', await page.getByText('I didn’t get to it', {exact:true}).count() === 0)

// Yesterday: what wasn't ticked carries the same words; what was ticked doesn't.
await page.clock.setSystemTime(new Date(2026, 11, 15, 16, 5))
await page.evaluate(() => { localStorage.setItem('vivian_completions', JSON.stringify({ 'c-old-done': true, 'c-read': true })) })
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
await page.locator('[data-daykey="2026-12-14"]').first().click(); await page.waitForTimeout(800)
const onYesterday = await page.locator('[data-task-row="c-old"]').count()
ok(`yesterday’s rows are shown (${onYesterday})`, onYesterday === 1)
ok('an unticked task on a past day says “Didn’t get to it”', await chip('c-old').count() === 1 && await chip('c-old').getAttribute('data-kind') === 'unchecked')
ok('a ticked one on that day does not', await chip('c-old-done').count() === 0)

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
