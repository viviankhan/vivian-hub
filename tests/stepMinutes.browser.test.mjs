// Phone-sized regression for planned minutes and contained task time.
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
await new Promise(r => server.listen(4275, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})

try {
  const context = await browser.newContext({ viewport:{ width:390,height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  const page = await context.newPage()
  await page.clock.install({ time: new Date(2026, 11, 14, 8, 0) })
  await page.goto(`http://localhost:4275${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (key, value) => localStorage.setItem('vivian_' + key, JSON.stringify(value))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id:'r-fixture', label:'08:00 — Morning checklist', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-fixture':{ freq:'daily', durationMins:15, subtasks:[{ id:'s-root', text:'Collect papers' }] } })
    set('step_times',{ runs:[],subs:{} })
  })
  await page.reload({ waitUntil:'networkidle' })
  await page.evaluate(()=>{
    const set = (k,v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('recurring_tasks_v2', [{id:'r-fixture',label:'08:00 — Morning checklist',days:[],startDate:'2026-11-01'}])
    set('recurring_meta', {'r-fixture':{freq:'daily',durationMins:60,subtasks:[{id:'s-root',text:'Collect papers'},{id:'s-next',text:'Sort folders'}]}})
    set('commitments', [
      {id:'c-host',text:'Run errands',date:'2026-12-14',time:'10:00',durationMins:45},
      {id:'c-guest',text:'Read notes',date:'2026-12-14',time:'10:05',durationMins:10},
    ])
    set('commitment_meta', {'c-host':{during:['Read notes']}})
    set('recurring_exceptions',{}); set('completions',{}); set('step_times',{runs:[],subs:{}})
  })
  await page.reload({waitUntil:'networkidle'})
  const skip=page.locator('.mind-scrim').getByRole('button',{name:'Not today',exact:true})
  if (await skip.isVisible()) await skip.tap()
  const row=page.locator('[data-task-row="r-fixture"]')
  const chip=row.getByRole('button',{name:'Set planned minutes for Collect papers'})
  if (!(await chip.isVisible())) await row.getByTestId('checklist-toggle').tap()
  const snapshot=await page.evaluate(()=>localStorage.getItem('vivian_commitments'))
  await chip.tap()
  await row.getByRole('spinbutton',{name:'Planned minutes for Collect papers'}).fill('7')
  await row.getByTestId('step-plan-form').getByRole('button',{name:'Save',exact:true}).tap()
  if (!(await chip.innerText()).includes('7 min')) throw Error('saved plan not shown')
  if (await page.evaluate(()=>localStorage.getItem('vivian_commitments')) !== snapshot) throw Error('editing a step shifted the schedule')
  await row.getByRole('button',{name:'Focus Now',exact:true}).tap()
  const countdown=await page.getByTestId('step-countdown').innerText()
  if (!/^(7:00|6:59)$/.test(countdown)) throw Error('planned duration did not reach Focus: '+countdown)
  await page.getByRole('button',{name:'Exit focus',exact:true}).tap()
  await page.reload({waitUntil:'networkidle'})
  if (!(await chip.isVisible())) await row.getByTestId('checklist-toggle').tap()
  if (!(await chip.innerText()).includes('7 min')) throw Error('plan did not persist')
  await chip.tap()
  await row.getByTestId('step-plan-form').getByRole('button',{name:'Auto',exact:true}).tap()
  if ((await chip.innerText()).includes('7 min')) throw Error('Auto did not restore suggestion')
  await page.getByRole('button',{name:'Edit time for Read notes'}).tap()
  if (!await page.getByRole('textbox',{name:'End time'}).count()) throw Error('companion did not open full time editor')
  console.log('Planned minutes, Focus target, reload, Auto, no schedule shift, companion time editor passed')
} finally { await browser.close(); server.close() }
