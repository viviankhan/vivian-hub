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
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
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
    // Taken off the evening while still at work: it waits under After work.
    { id:'c-dh', text:'Drive Home', date:'2026-12-09', time:null, durationMins:5, cats:[], done:false },
  ])
  // A task's colour, notes and steps live in commitment_meta, not on the task row.
  set('commitment_meta', { 'c-flow': { color:'#5B7DB1', description:'Aurora', subtasks:[{ id:'s1', text:'Thaw', done:true }] }, 'c-dh': { parked:{ date:'2026-12-09', time:'17:25', at:'2026-12-09T17:00:00.000Z' } } }); set('recurring_tasks_v2', []); set('recurring_meta', {})
  set('task_templates', tpls)
}, tpls)
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_task_templates')))
const openTask = async (id) => { const p = page.locator(`[data-task-row="${id}"] [data-testid="task-pill"]`).first(); await p.scrollIntoViewIfNeeded(); await p.click(); await page.waitForTimeout(400) }
const closeEditor = async () => { await page.locator('button[aria-label="Close"]').first().click(); await page.waitForTimeout(300) }
const openSaved = async () => { await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(400) }
// The field is behind the round button; Back puts the list back.
const search = async (q) => { if (!await page.getByTestId('saved-search').count()) await page.getByTestId('saved-search-icon').click(); await page.getByTestId('saved-search').fill(q) }
const back = async () => { await page.getByRole('button', { name: 'Back', exact: true }).click(); await page.waitForTimeout(100) }
const names = () => page.$$eval('[data-testid="saved-row"] .saved-name', e => e.map(x => x.textContent))

console.log('\n— save a task from the day —')
await openTask('c-flow')
await page.click('button[aria-label="More actions"]'); await page.waitForTimeout(200)
const row = page.getByText('Save to Saved tasks', { exact: true })
ok('the ⋯ menu offers Save to Saved tasks', await row.count() === 1)
await row.click(); await page.waitForTimeout(400)
ok('the sheet says it was added, and stays open', (await page.locator('[data-testid="saved-note"]').textContent()) === 'Added to Saved tasks' && await page.locator('button[aria-label="More actions"]').count() === 1)
const flow = (await saved()).find(t => t.text === 'Run flow')
ok('it is saved with its length, look, notes and unticked steps, no day or time', !!flow && flow.durationMins === 90 && flow.color === '#5B7DB1' && flow.description === 'Aurora' && JSON.stringify(flow.subtasks) === '[{"text":"Thaw"}]' && !flow.date && !flow.time, JSON.stringify(flow))
ok('the task on the day is unchanged', (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))).length === 3)
await closeEditor()
await openTask('c-lunch')
await page.click('button[aria-label="More actions"]'); await page.waitForTimeout(200)
await page.getByText('Save to Saved tasks', { exact: true }).click(); await page.waitForTimeout(300)
ok('a name already saved is not saved twice', (await page.locator('[data-testid="saved-note"]').textContent()) === 'Already in Saved tasks' && (await saved()).filter(t => t.text.toLowerCase() === 'lunch').length === 1)
await closeEditor()

console.log('\n— search and folders on the Saved tasks sheet —')
await openSaved()
ok('the new one is on the list', (await names()).includes('Run flow'), JSON.stringify(await names()))
ok('search is a round button until it is tapped', await page.getByTestId('saved-search').count() === 0 && await page.getByTestId('saved-search-icon').isVisible())
ok('no folders yet, so no folder row', await page.locator('.saved-folders').count() === 0)
await search('din')
ok('search narrows the list', JSON.stringify(await names()) === '["Eat Dinner"]', JSON.stringify(await names()))
await search('drive')
const found = await page.$$eval('[data-testid="saved-row"]', e => e.map(x => [x.querySelector('.saved-name')?.textContent, x.querySelector('[data-testid="saved-where"]')?.textContent || '']))
ok('search finds a task waiting under After work, tagged with where it is', found.some(([n, w]) => n === 'Drive Home' && w === 'After work'), JSON.stringify(found))
ok('…and the saved Drive Home, with no tag', found.some(([n, w]) => n === 'Drive Home' && w === ''), JSON.stringify(found))
await search('aurora')
ok('search looks at notes too', JSON.stringify(await names()) === '["Run flow"]', JSON.stringify(await names()))
await back()
await page.locator('[data-testid="saved-row"]', { hasText: 'Run flow' }).click(); await page.waitForTimeout(200)
const editor = page.getByRole('dialog', {name:'Edit task', exact:true})
await editor.getByLabel('Saved task folder').fill('Lab')
await editor.getByRole('button', {name:'Save changes', exact:true}).click()
await page.waitForTimeout(300)
ok('a saved task can go in a new folder without creating a dated copy', (await saved()).find(t => t.text === 'Run flow').folder === 'Lab')
await page.locator('[data-testid="saved-row"]', { hasText: 'Run flow' }).click()
ok('the task shows its saved folder', await editor.getByLabel('Saved task folder').inputValue() === 'Lab')
await editor.getByRole('button', {name:'Close', exact:true}).click()
ok('a folder row shows: All and Lab', JSON.stringify(await page.$$eval('.saved-chip', e => e.map(x => x.textContent.trim()))) === '["All","Lab"]')
// On an iPhone-wide screen the chips show whole, at a size a finger can tap.
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200)
const chipFit = await page.evaluate(() => {
  const row = document.querySelector('.saved-folders').getBoundingClientRect()
  return [...document.querySelectorAll('.saved-chip')].map(c => c.getBoundingClientRect()).every(c => c.height >= 32 && c.top >= row.top && c.bottom <= row.bottom)
})
ok('at 390 px wide every folder chip is whole and at least 32 px tall', chipFit)
await page.setViewportSize({ width: 430, height: 1000 }); await page.waitForTimeout(200)
// Simulate the visual viewport changing while the layout viewport stays put.
await page.evaluate(() => {
  Object.defineProperty(window.visualViewport, 'height', { configurable: true, value: 310 })
  Object.defineProperty(window.visualViewport, 'offsetTop', { configurable: true, value: 100 })
  window.visualViewport.dispatchEvent(new Event('resize'))
})
await search('')
await page.locator('[data-testid="saved-search"]').focus()
const fit = await page.evaluate(() => {
  const search = document.querySelector('.saved-search').getBoundingClientRect()
  const folder = document.querySelector('.saved-chip').getBoundingClientRect()
  const folders = document.querySelector('.saved-folders').getBoundingClientRect()
  const list = document.querySelector('.saved-rows').getBoundingClientRect()
  return search.top >= 100 && search.bottom <= 410 && folder.bottom <= folders.bottom && folders.bottom <= list.top
})
ok('search and folder tabs stay visible above the keyboard', fit)
await page.evaluate(() => {
  delete window.visualViewport.height
  delete window.visualViewport.offsetTop
  window.visualViewport.dispatchEvent(new Event('resize'))
})
await back()
await page.click('[data-testid="saved-folder"]'); await page.waitForTimeout(200)
ok('tapping a folder shows just its tasks', JSON.stringify(await names()) === '["Run flow"]', JSON.stringify(await names()))
await search('gym')
ok('a search stays in the open folder and says so', (await names()).length === 0 && /No saved task matches “gym” in Lab\./.test(await page.getByTestId('saved-tasks').innerText()), await page.getByTestId('saved-tasks').innerText())
await page.getByRole('button', { name: '1 match in other folders' }).click()
ok('what is in other folders is one tap away, with the search kept', JSON.stringify(await names()) === '["Gym"]' && await page.getByTestId('saved-search').inputValue() === 'gym', JSON.stringify(await names()))
await back()
await page.getByRole('tab', { name: 'All' }).click(); await page.waitForTimeout(200)
const all = await names()
ok('All shows the After work group, then loose tasks, then each folder', all.length === 10 && all[0] === 'Drive Home' && all[9] === 'Run flow' && all[1] === 'Bus Ride', JSON.stringify(all))

console.log('\n— fix a saved task\'s length —')
await page.locator('[data-testid="saved-row"]', { hasText: 'Drive Home' }).filter({ hasNot: page.locator('[data-testid="saved-where"]') }).last().click()  // the saved one, not its copy under After work; await page.waitForTimeout(200)
await editor.getByText(/^30m$|^30 min$/).click()
await page.getByPlaceholder('Or type a duration — 90, 1h30, 45 min').fill('5'); await page.waitForTimeout(100)
await page.getByRole('button', { name: 'Save changes', exact: true }).click(); await page.waitForTimeout(300)
ok('Edit saved task changes its length and keeps its name', (await saved()).find(t => t.text === 'Drive Home')?.durationMins === 5, JSON.stringify((await saved()).find(t => t.text === 'Drive Home')))
ok('saving returns to the list without opening a scheduling sheet', await page.getByTestId('saved-tasks').isVisible() && !await page.getByTestId('task-schedule').count())

console.log('\n— remove a saved task —')
await page.locator('[data-testid="saved-row"]', { hasText: 'Laundry' }).click(); await page.waitForTimeout(200)
await editor.getByRole('button', {name:'More actions',exact:true}).click(); await editor.getByText('Remove from saved tasks',{exact:true}).click(); await page.waitForTimeout(300)
ok('Remove takes it off the saved list', !(await saved()).some(t => t.text === 'Laundry') && !(await names()).includes('Laundry'))
await page.locator('[data-testid="saved-row"]', { hasText: 'Run flow' }).click(); await page.waitForTimeout(200)
await page.getByTestId('saved-schedule-copy').click(); await page.getByRole('button', { name: 'Start now', exact: true }).click();
await editor.getByRole('button', {name:'Add copy to day',exact:true}).click(); await page.waitForTimeout(500)
const placed = (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))).filter(c => c.text === 'Run flow')
ok('a filed saved task still goes onto the day', placed.length === 2 && placed.some(c => /^11:00/.test(c.time)), JSON.stringify(placed))
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
