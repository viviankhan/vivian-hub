// A task on the day can be saved into Saved tasks; saved tasks can go in folders and be searched.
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
await new Promise(r => server.listen(4191, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:430,height:1000}, serviceWorkers:'block' })
const page = await ctx.newPage()
page.on('dialog', d => d.accept())
await page.clock.install({ time: new Date(2026, 11, 9, 11, 0) })
await page.goto(`http://localhost:4191${BASE}`, { waitUntil:'networkidle' })
const tpls = ['Bus Ride', 'Eat Dinner', 'Drive Home', 'Lunch', 'Gym', 'Piano', 'Read', 'Laundry'].map((text, i) => ({ id: 'tpl-' + i, text, durationMins: 30 }))
await page.evaluate((tpls) => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [
    { id:'c-flow', text:'Run flow', date:'2026-12-09', time:'12:00', durationMins:90, cats:[], done:false },
    { id:'c-lunch', text:'lunch', date:'2026-12-09', time:'13:30', durationMins:30, cat:'', done:false },
  ])
  // Colour, notes and steps live in the meta store, as the app keeps them (ChatGPT, thread #17).
  set('commitment_meta', { 'c-flow': { color:'#5B7DB1', description:'Aurora', subtasks:[{ id:'s1', text:'Thaw', done:true }] } }); set('recurring_tasks_v2', []); set('recurring_meta', {})
  set('task_templates', tpls)
}, tpls)
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_task_templates')))
const openTask = async (id) => { const p = page.locator(`[data-task-row="${id}"] [data-testid="task-pill"]`).first(); await p.scrollIntoViewIfNeeded(); await p.click(); await page.waitForTimeout(400) }
const closeEditor = async () => { await page.locator('button[aria-label="Close"]').first().click(); await page.waitForTimeout(300) }
const openSaved = async () => { await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(400) }
const names = () => page.$$eval('[data-testid="saved-row"] .saved-name', e => e.map(x => x.textContent))

console.log('\n— save a task from the day —')
await openTask('c-flow')
await page.click('button[aria-label="More actions"]'); await page.waitForTimeout(200)
const row = page.getByText('Save a reusable copy', { exact: true })
ok('More actions offers “Save a reusable copy”', await row.count() === 1)
await row.click(); await page.waitForTimeout(400)
ok('the sheet says it was added, and stays open', (await page.locator('[data-testid="saved-note"]').textContent()) === 'Saved to Saved tasks.' && await page.locator('button[aria-label="More actions"]').count() === 1)
const flow = (await saved()).find(t => t.text === 'Run flow')
ok('it is saved with its length, look, notes and unticked steps, no day or time', !!flow && flow.durationMins === 90 && flow.color === '#5B7DB1' && flow.description === 'Aurora' && JSON.stringify(flow.subtasks) === '[{"text":"Thaw"}]' && !flow.date && !flow.time, JSON.stringify(flow))
ok('the task on the day is unchanged', (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))).length === 2)
await closeEditor()
await openTask('c-lunch')
await page.click('button[aria-label="More actions"]'); await page.waitForTimeout(200)
await page.getByText('Save a reusable copy', { exact: true }).click(); await page.waitForTimeout(300)
ok('a name already saved is not saved twice', (await page.locator('[data-testid="saved-note"]').textContent()) === 'A saved task already uses this name.' && (await saved()).filter(t => t.text.toLowerCase() === 'lunch').length === 1)
// Under another name it can be kept: the copy takes the name shown in the editor, and the day's task is not changed.
await page.fill('input[placeholder="What\'s happening?"]', 'Lunch with Sam')
await page.click('button[aria-label="More actions"]'); await page.waitForTimeout(200)
await page.getByText('Save a reusable copy', { exact: true }).click(); await page.waitForTimeout(300)
ok('the copy uses the name shown in the editor', (await page.locator('[data-testid="saved-note"]').textContent()) === 'Saved to Saved tasks.' && (await saved()).some(t => t.text === 'Lunch with Sam'), JSON.stringify((await saved()).map(t => t.text)))
ok('and the task on the day keeps its name until you save it', (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))).find(c => c.id === 'c-lunch')?.text === 'lunch')
await closeEditor()

console.log('\n— search and folders on the Saved tasks sheet —')
await openSaved()
ok('the new one is on the list', (await names()).includes('Run flow'), JSON.stringify(await names()))
ok('a search box shows', await page.locator('[data-testid="saved-search"]').count() === 1)
// The Inbox is always reachable (ChatGPT, #20), so the row is there with no folders of yours.
ok('no folders yet: the row is All, Inbox and Saved', JSON.stringify(await page.$$eval('.saved-chip', e => e.map(x => x.textContent))) === '["All","📥 Inbox","📋 Saved"]', JSON.stringify(await page.$$eval('.saved-chip', e => e.map(x => x.textContent))))
await page.fill('[data-testid="saved-search"]', 'din')
ok('search narrows the list', JSON.stringify(await names()) === '["Eat Dinner"]', JSON.stringify(await names()))
await page.fill('[data-testid="saved-search"]', 'aurora')
ok('search looks at notes too', JSON.stringify(await names()) === '["Run flow"]', JSON.stringify(await names()))
await page.fill('[data-testid="saved-search"]', '')
await page.locator('[data-testid="saved-row"]', { hasText: 'Run flow' }).click(); await page.waitForTimeout(200)
await page.click('[data-testid="saved-file"]'); await page.waitForTimeout(200)
await page.fill('[data-testid="saved-new-folder"]', 'Lab'); await page.click('[data-testid="saved-new-folder-add"]'); await page.waitForTimeout(300)
ok('a saved task can go in a new folder', (await saved()).find(t => t.text === 'Run flow').folder === 'Lab')
ok('filed, the action reads “Move to a folder”', /Move to a folder/.test(await page.locator('[data-testid="saved-file"]').textContent()))
await page.click('[data-testid="saved-cancel"]'); await page.waitForTimeout(200)
ok('a folder row shows: All, Inbox, Saved and Lab', JSON.stringify(await page.$$eval('.saved-chip', e => e.map(x => x.textContent))) === '["All","📥 Inbox","📋 Saved","📁 Lab"]', JSON.stringify(await page.$$eval('.saved-chip', e => e.map(x => x.textContent))))
await page.click('[data-testid="saved-folder"]'); await page.waitForTimeout(200)
ok('tapping a folder shows just its tasks', JSON.stringify(await names()) === '["Run flow"]', JSON.stringify(await names()))
await page.fill('[data-testid="saved-search"]', 'gym')
ok('a search looks in every folder, and says so', JSON.stringify(await names()) === '["Gym"]' && (await page.getByTestId('saved-searching-all').textContent()) === 'Searching all folders', JSON.stringify(await names()))
await page.fill('[data-testid="saved-search"]', '')
await page.getByRole('tab', { name: 'All' }).click(); await page.waitForTimeout(200)
const all = await names()
ok('All shows loose tasks first, then each folder', all.length === 10 && all[9] === 'Run flow' && all[0] === 'Bus Ride', JSON.stringify(all))

console.log('\n— remove a saved task —')
await page.locator('[data-testid="saved-row"]', { hasText: 'Laundry' }).click(); await page.waitForTimeout(200)
await page.click('[data-testid="saved-remove"]'); await page.waitForTimeout(300)
ok('Remove takes it off the saved list', !(await saved()).some(t => t.text === 'Laundry') && !(await names()).includes('Laundry'))
await page.locator('[data-testid="saved-row"]', { hasText: 'Run flow' }).click(); await page.waitForTimeout(200)
await page.click('[data-testid="saved-now"]'); await page.waitForTimeout(500)
const placed = (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))).filter(c => c.text === 'Run flow')
ok('a filed saved task still goes onto the day', placed.length === 2 && placed.some(c => /^11:00/.test(c.time)), JSON.stringify(placed))
const copy = placed.find(c => c.id !== 'c-flow'), meta = (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitment_meta'))))?.[copy?.id] || {}
ok('the placed copy brings its colour, notes and unticked steps', meta.color === '#5B7DB1' && meta.description === 'Aurora' && Array.isArray(meta.subtasks) && meta.subtasks.length === 1 && meta.subtasks[0].text === 'Thaw' && !meta.subtasks[0].done, JSON.stringify(meta))
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
