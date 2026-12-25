import assert from 'node:assert/strict'
// A late-wake occurrence opens the normal editor from the Saved and Thoughts Inbox lists.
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
await new Promise(r => server.listen(4327, r))
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH })
try {
const ctx = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, serviceWorkers:'block' })
const page = await ctx.newPage()
const origin = 'http://localhost:4327' + BASE
await page.clock.install({ time:new Date(2026,11,15,9,43) })
await page.goto(origin, { waitUntil:'networkidle' })
const seed = () => page.evaluate(() => {
  localStorage.clear()
  const set = (k,v) => localStorage.setItem('vivian_'+k, JSON.stringify(v))
  const wake = +new Date(2026,11,15,9,0)
  localStorage.setItem('bloom_use_local', JSON.stringify([{id:'morning-fixture',s:wake,e:wake+60000}]))
  set('recurring_tasks_v2', [
    {id:'morning', label:'06:55 — Morning routine', days:[], startDate:'2026-12-01'},
    {id:'rise',label:'07:00 — Rise and Shine',days:[], startDate:'2026-12-01'},
    {id:'walk',label:'07:20 — Walk Prince',days:[], startDate:'2026-12-01'},
  ])
  set('recurring_meta', {morning:{freq:"daily",block:true,durationMins:75},rise:{freq:"daily",durationMins:20},walk:{freq:"daily",durationMins:25,note:'Bring a leash',subtasks:[{id:'lead',text:'Find the lead'}]}})
  set('commitments', [{id:'fixed',text:'Fixed appointment',date:'2026-12-15',time:'09:20',durationMins:60,done:false}])
  set('commitment_meta', {fixed:{fixed:true}})
})
const reload = async () => {
  await page.reload({ waitUntil:'networkidle' })
  for(let i=0;i<6 && await page.locator('.mind-scrim:not([data-testid])').isVisible();i++) await page.locator('.mind-scrim .mind-link').last().click()
}
await seed()
await reload()
page.setDefaultTimeout(7000)

const sourceCopyId = 'occ-walk-2026-12-15'
const expectedName = 'Walk Prince'
const openSavedInbox = async () => {
  await page.locator('.today-fab').click()
  await page.getByTestId('saved-open').click()
  await page.getByTestId('saved-inbox-chip').click()
  await page.getByTestId('saved-row').filter({hasText:expectedName}).click()
}
const editor = page.getByRole('dialog', { name:'Edit task', exact:true })
const stored = async () => page.evaluate(() => ({
  rows: JSON.parse(localStorage.getItem('vivian_commitments') || '[]'),
  meta: JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}'),
  series: JSON.parse(localStorage.getItem('vivian_recurring_tasks_v2') || '[]'),
  history: JSON.parse(localStorage.getItem('vivian_completions') || '{}'),
}))
const start = await stored()
await openSavedInbox()
assert.equal(await editor.locator('.add-title-input').inputValue(), expectedName)
assert.equal(await editor.getByPlaceholder('Add notes, details, anything to remember…').inputValue(), 'Bring a leash')
assert.equal(await page.getByTestId('task-schedule').count(),0)
assert.deepEqual(await stored(),start)
await editor.getByRole('button',{name:'Close',exact:true}).click()
await page.getByTestId('saved-row').filter({hasText:expectedName}).click()
await editor.getByText(/no start time/).click()
await editor.getByRole('textbox',{name:'Start time'}).fill('11:30')
await editor.getByPlaceholder('Add notes, details, anything to remember…').fill('Bring a leash and water')
await editor.getByRole('button',{name:'Add to day',exact:true}).click()
await editor.waitFor({state:'hidden'})
const replacement = (await stored()).rows.find(c=>c.id===sourceCopyId)
assert.equal(replacement?.time.slice(0,5),'11:30')
assert.equal(replacement.date,'2026-12-15')
assert.equal((await stored()).rows.filter(c=>c.text===expectedName).length,1)
assert.equal((await stored()).meta[sourceCopyId].description,'Bring a leash and water')
assert.equal((await stored()).meta[sourceCopyId].subtasks[0].text,'Find the lead')
assert.deepEqual((await stored()).series,start.series)
assert.deepEqual((await stored()).history,start.history)
assert.equal(await page.locator('[data-task-row="walk"]').count(),0)
await page.getByTestId('undo-toast').getByRole('button').click()
await page.getByTestId('cut-behind').waitFor()
assert.equal((await stored()).rows.some(c=>c.id===sourceCopyId),false)
assert.deepEqual((await stored()).series,start.series)
await openSavedInbox()
await editor.getByRole('button',{name:'More actions',exact:true}).click()
await editor.getByText('Put back where it was',{exact:true}).click()
await editor.waitFor({state:'hidden'})
await page.getByRole('dialog',{name:'Inbox tasks'}).getByRole('button',{name:'Close',exact:true}).click()
await page.getByRole('dialog',{name:'Add to Today'}).getByRole('button',{name:'Close',exact:true}).click()
assert.equal((await stored()).rows.some(c=>c.id===sourceCopyId),false)
assert.equal((await stored()).history['2026-12-15_walk'],undefined)
assert.deepEqual((await stored()).series,start.series)

await seed()
await reload()
// The Thoughts list shares this same editor and completion acts on the
// recurring occurrence, not on a new copied task or the entire series.
await page.getByText('Thoughts',{exact:true}).last().click()
const panel = page.getByTestId('inbox-tasks-panel')
await panel.getByRole('button',{name:/Inbox tasks/}).click()
await panel.getByRole('button',{name:'Open Walk Prince',exact:true}).click()
assert.equal(await editor.locator('.add-title-input').inputValue(),expectedName)
await editor.getByRole('button',{name:'More actions',exact:true}).click()
await editor.getByText('Already done',{exact:true}).click()
await editor.waitFor({state:'hidden'})
await page.waitForFunction(() => JSON.parse(localStorage.getItem('vivian_completions') || '{}')['2026-12-15_walk'] === true)
assert.equal((await stored()).rows.some(c=>c.id===sourceCopyId),false)
assert.deepEqual((await stored()).series,start.series)
console.log('Detached Inbox editor: preview/cancel, one replacement with details, no source rewrite, Undo, Put back, and completion of the original.')
} finally { await browser.close(); server.close() }
