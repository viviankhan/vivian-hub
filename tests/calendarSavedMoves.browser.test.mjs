// Phone-sized regression for planned minutes and contained task time.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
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
await new Promise(r=>server.listen(4285,r))
const browser=await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {})
try {
const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'America/Chicago'})
const p=await ctx.newPage()
await p.clock.install({time:new Date('2026-12-14T08:00:00-06:00')})
await p.goto('http://localhost:4285/bloom/',{waitUntil:'networkidle'})
await p.evaluate(()=>{
const set=(k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
set('recurring_tasks_v2',[{id:'rec',label:'09:00 — Audit Study',days:[],startDate:'2026-11-01'}])
set('recurring_meta',{rec:{freq:'daily',durationMins:30}})
set('recurring_exceptions',{});set('completions',{});set('commitment_meta',{})
set('timeshift_2026-12-14',{rec:645})
set('commitments',[
{id:'c-pivot',text:'Audit pivot',date:'2026-12-14',time:'11:30',durationMins:30},
{id:'c-fixed',text:'Audit fixed',date:'2026-12-14',time:'12:05',durationMins:30},
{id:'c-flex',text:'Audit flexible',date:'2026-12-14',time:'13:00',durationMins:30},
]);set('commitment_meta',{'c-fixed':{fixed:true}})
localStorage.setItem('bloom_recurring_view_filter',JSON.stringify({showDaily:true}))
})
await p.reload({waitUntil:'networkidle'})
const skip=p.locator('.mind-scrim').getByRole('button',{name:'Not today',exact:true})
if(await skip.isVisible()) await skip.tap()
assert.match(await p.locator('[data-task-row=rec]').innerText(),/10:45/)
await p.getByText('Calendar',{exact:true}).last().tap()
await p.locator('.cal-cell.today-cell').tap()
assert.match(await p.locator('.cal-task-row').filter({hasText:'Audit Study'}).innerText(),/10:45/)
await p.locator('.cal-task-row').filter({hasText:'Audit Study'}).tap()
await p.getByText(/10:45 AM\s*–\s*11:15 AM/).last().tap()
assert.match(await p.getByRole('textbox',{name:'Start time'}).inputValue(),/10:45/)
await p.getByRole('textbox',{name:'Start time'}).fill('10:15 AM')
await p.getByRole('textbox',{name:'Start time'}).press('Tab')
await p.getByRole('button',{name:'Save changes',exact:true}).tap()
console.log('DIALOG',await p.getByText('Save changes to…',{exact:true}).isVisible())
await p.getByRole('button',{name:/this event/i}).first().tap()
// A new time on the same day is kept as that day's move of the repeat, not as a copy of it.
await p.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_timeshift_2026-12-14')||'{}').rec===615)
assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('vivian_commitments')).some(c=>c.id.startsWith('occ-rec'))),false)
assert.match(await p.locator('.cal-task-row').filter({hasText:'Audit Study'}).innerText(),/10:15/)
await p.reload({waitUntil:'networkidle'})
await p.getByText('Timeline',{exact:true}).last().tap()
assert.match(await p.locator('[data-task-row=rec]').innerText(),/10:15/)
assert.match(await p.evaluate(()=>JSON.parse(localStorage.getItem('vivian_recurring_tasks_v2')).find(t=>t.id==='rec').label),/9:00/)
console.log('Calendar and Timeline agree on saved recurring times; Calendar can edit the occurrence.')
}finally{await browser.close();server.close()}
