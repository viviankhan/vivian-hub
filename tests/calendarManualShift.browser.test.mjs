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
await new Promise(r=>server.listen(4284,r))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
try {
const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'America/Chicago'})
const p=await ctx.newPage()
await p.clock.install({time:new Date('2026-12-14T08:00:00-06:00')})
await p.goto('http://localhost:4284/bloom/',{waitUntil:'networkidle'})
await p.evaluate(()=>{
const set=(k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
set('recurring_tasks_v2',[{id:'rec',label:'09:00 — Audit Study',days:[],startDate:'2026-11-01'}])
set('recurring_meta',{rec:{freq:'daily',durationMins:30}})
set('recurring_exceptions',{});set('completions',{});set('commitment_meta',{})
set('timeshift_2026-12-14',{rec:645})
set('commitments',[
{id:'c-pivot',text:'Audit pivot',date:'2026-12-14',time:'11:30',durationMins:30},
{id:'c-fixed',text:'Audit fixed',date:'2026-12-14',time:'12:05',durationMins:30},
{id:'c-flex',text:'Audit flexible',date:'2026-12-14',time:'12:00',durationMins:30},
{id:'c-neighbor',text:'Audit neighbor',date:'2026-12-14',time:'12:30',durationMins:30},
{id:'c-done',text:'Audit done',date:'2026-12-14',time:'15:00',durationMins:30,done:true},
]);set('commitment_meta',{'c-fixed':{fixed:true},'c-pivot':{fixed:true}})
localStorage.setItem('bloom_recurring_view_filter',JSON.stringify({showDaily:true}))
})
await p.reload({waitUntil:'networkidle'})
const skip=p.locator('.mind-scrim').getByRole('button',{name:'Not today',exact:true})
if(await skip.isVisible()) await skip.tap()
console.log('TIMELINE',await p.locator('[data-task-row=rec]').innerText())
await p.getByText('Calendar',{exact:true}).last().tap()
await p.locator('.cal-cell.today-cell').tap()
console.log('CALENDAR',await p.locator('.cal-task-row').filter({hasText:'Audit Study'}).innerText())
await p.locator('.cal-task-row').filter({hasText:'Audit Study'}).tap()
await p.getByText(/10:45 AM\s*–\s*11:15 AM/).last().tap()
console.log('CALENDAR EDIT START',await p.getByRole('textbox',{name:'Start time'}).inputValue())
await p.getByRole('textbox',{name:'Start time'}).fill('10:15 AM')
await p.getByRole('textbox',{name:'Start time'}).press('Tab')
await p.getByRole('button',{name:'Save changes',exact:true}).tap()
console.log('DIALOG',await p.getByText('Save changes to…',{exact:true}).isVisible())
await p.getByRole('button',{name:/this event/i}).first().tap()
const recurringState=await p.evaluate(()=>JSON.parse(localStorage.getItem('vivian_timeshift_2026-12-14')))
if (recurringState.rec !== 615) throw Error('Recurring edit did not preserve and update occurrence override '+JSON.stringify(recurringState)) 
const first=p.getByTestId('shift-choice')
if(await first.isVisible()) await first.getByRole('button',{name:'Shift none'}).tap()
console.log('AFTER',await p.locator('.cal-task-row').filter({hasText:'Audit Study'}).innerText())
await p.locator('.cal-task-row').filter({hasText:'Audit pivot'}).tap()
await p.getByText(/11:30 AM\s*–\s*12:00 PM/).last().tap()
await p.getByRole('textbox',{name:'Start time'}).fill('12:00 PM')
await p.getByRole('textbox',{name:'Start time'}).press('Tab')
await p.getByRole('button',{name:'Save changes',exact:true}).tap()
const chooser=p.getByTestId('shift-choice')
await chooser.getByRole('button',{name:'Shift some'}).tap()
const offered=await chooser.getByRole('checkbox').count()
if(offered!==2) throw Error('Expected exactly two flexible choices, got '+offered)
await chooser.getByRole('checkbox',{name:/Audit flexible/}).check()
await chooser.getByRole('button',{name:'Shift selected (1)'}).tap()
await p.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_commitments')).find(r=>r.id==='c-flex')?.time==='12:30')
const moved=await p.evaluate(()=>Object.fromEntries(JSON.parse(localStorage.getItem('vivian_commitments')).map(r=>[r.id,r.time])))
if(moved['c-fixed']!=='12:05'||moved['c-neighbor']!=='12:30'||moved['c-done']!=='15:00'||moved['c-pivot']!=='12:00') throw Error('Unselected or protected tasks moved '+JSON.stringify(moved))
await p.getByRole('button',{name:'Undo',exact:true}).last().tap()
await p.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_commitments')).find(r=>r.id==='c-flex')?.time==='12:00')
console.log('COMMITMENTS',await p.evaluate(()=>JSON.parse(localStorage.getItem('vivian_commitments')).map(c=>[c.id,c.time,c.durationMins])))
}finally{await browser.close();server.close()}
