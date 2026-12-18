import assert from 'node:assert/strict'
// Late-wake morning routine and its explicit Inbox recovery.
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
await new Promise(r => server.listen(4319, r))
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH })
try {
const ctx = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' })
const page = await ctx.newPage()
const origin = 'http://localhost:4319' + BASE
await page.clock.install({ time:new Date(2026,11,15,9,43) })
await page.goto(origin, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k,v) => localStorage.setItem('vivian_'+k, JSON.stringify(v))
  const wake = +new Date(2026,11,15,9,0)
  localStorage.setItem('bloom_use_local', JSON.stringify([{id:'morning-fixture',s:wake,e:wake+60000}]))
  set('recurring_tasks_v2', [
    {id:'morning', label:'06:55 — Morning routine', days:[], startDate:'2026-12-01'},
    {id:'rise',label:'07:00 — Rise and Shine',days:[], startDate:'2026-12-01'},
    {id:'walk',label:'07:20 — Walk Prince',days:[], startDate:'2026-12-01'},
  ])
  set('recurring_meta', {morning:{freq:"daily",block:true,durationMins:75},rise:{freq:"daily",durationMins:20},walk:{freq:"daily",durationMins:25,note:'Bring a leash'}})
  set('commitments', [{id:'fixed',text:'Fixed appointment',date:'2026-12-15',time:'09:20',durationMins:60,done:false}])
  set('commitment_meta', {fixed:{fixed:true}})
})
const reload = async () => {
  await page.reload({ waitUntil:'networkidle' })
  for(let i=0;i<6 && await page.locator('.mind-scrim:not([data-testid])').isVisible();i++) await page.locator('.mind-scrim .mind-link').last().click()
}
await reload()
page.setDefaultTimeout(7000)
const rise = page.locator('[data-task-row="rise"]')
assert.equal(await rise.getAttribute('data-start-mins'), '540')
assert.equal(await rise.getAttribute('data-in-block'), 'morning')
const fixed = page.locator('[data-task-row="fixed"]')
assert.equal(await fixed.getAttribute('data-start-mins'), '560')
const cut = page.getByTestId('cut-behind')
assert.match(await cut.innerText(), /Walk Prince/)
await cut.getByTestId('cut-to-inbox').click()
const openInbox = async () => {
  await page.getByTestId('fab-more').click()
  await page.getByTestId('saved-open').click()
  if (await page.getByTestId('saved-inbox-chip').count()) await page.getByTestId('saved-inbox-chip').click()
}
await reload()
assert.equal(await page.locator('[data-task-row="walk"]').count(),0)
assert.equal(await page.getByTestId('cut-behind').count(),0)
await openInbox()
const item = page.getByTestId('saved-row').filter({hasText:'Walk Prince'})
await item.waitFor()
assert.equal(await item.count(),1)
await item.click()
if (await page.locator('.add-title-input').count()) {
  const addDate = page.getByText('Add a date', {exact:true})
  if (await addDate.count()) {
    await addDate.click()
    await page.getByPlaceholder('MM/DD/YYYY').fill('12152026')
  }
  await page.getByText(/no start time|Add a time/).click()
  await page.getByRole('textbox',{name:'Start time'}).fill('11:30')
  await page.getByRole('button',{name:'Save changes',exact:true}).click()
} else {
  await page.getByRole('textbox',{name:'Start time'}).fill('11:30')
  await page.getByTestId('task-schedule').getByRole('button',{name:'Schedule',exact:true}).click()
}
await reload()
const actual = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).filter(r=>r.text==='Walk Prince'))
assert.equal(actual.length,1)
assert.equal(actual[0].date,'2026-12-15')
assert.equal(actual[0].time.slice(0,5),'11:30')
assert.equal(actual[0].done,false)
assert.equal(await page.locator('[data-task-row="walk"]').count(),0)
await page.getByText('Calendar',{exact:true}).last().click()
await page.locator('.cal-cell.today-cell').click()
const calendarWalk = page.locator('.cal-task-row').filter({hasText:'Walk Prince'})
await calendarWalk.waitFor()
assert.equal(await calendarWalk.count(),1)
assert.match(await calendarWalk.innerText(), /11:30/)
await page.getByText('Timeline',{exact:true}).last().click()
await openInbox()
assert.equal(await item.count(),0)
console.log('Late wake keeps Rise and Shine inside Morning routine; Walk Prince stays findable, moves to Saved tasks Inbox, survives reload, and schedules once.')
} finally { await browser.close(); server.close() }
