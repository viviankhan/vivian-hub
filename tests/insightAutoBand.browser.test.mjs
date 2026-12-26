// The study page: findings from the records, predictions written down, scored, and your marks kept.
import { openView } from './insightsView.mjs'
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = process.env.BLOOM_DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4199, r))
const browser = await chromium.launch(process.env.BLOOM_CHROMIUM ? { executablePath: process.env.BLOOM_CHROMIUM, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' })
const page = await ctx.newPage()

try {
  await page.clock.install({ time: new Date(2026, 11, 17, 15, 0) })
  await page.goto('http://localhost:4199'+BASE, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k,v) => localStorage.setItem('vivian_'+k,JSON.stringify(v))
    const date='2026-12-17'
    const one=(id,text,time,durationMins)=>({ id,text,date,time,durationMins,done:false,cat:'social' })
    set('recurring_tasks_v2',[]); set('recurring_meta',{})
    set('commitments',[
      one('outer','Community afternoon','09:15',240),
      one('inner','Volunteer reception','10:00',120),
      one('agenda','Welcome remarks','10:30',15),
      one('control','Return library book','08:15',20),
      one('done','Checked event','07:30',20),
    ])
    set('commitment_meta',{}); set('completions',{done:true})
    set('wellness_checkins',[]); set('day_notes',{'2026-12-17_control':{notDone:true}})
  })
  await page.reload({waitUntil:'networkidle'})
  const outer = page.getByText('COMMUNITY AFTERNOON',{exact:true}).first()
  await outer.locator('xpath=ancestor::*[@title="Expand time block"][1]').click()
  const band = page.getByText('VOLUNTEER RECEPTION',{exact:true}).first()
  await band.waitFor({state:'visible',timeout:5000})
  ok('nested event is rendered as a completed Timeline block', await band.evaluate(el => {
    const region=el.closest('[data-time-span]')
    return !!region && [...region.querySelectorAll('[title]')].some(x=>x.title==='Mark not done' && x.getAttribute('aria-checked')==='true') && el.style.textDecoration==='line-through'
  }), await band.evaluate(el=>el.closest('[data-time-span]')?.innerText))
  await page.locator('.nav-btn',{hasText:'Insights'}).first().dispatchEvent('click')
  await openView(page, 'records')
  const oneOff=page.getByTestId('task-one-offs')
  await oneOff.waitFor({state:'attached'})
  const entries=await oneOff.locator('li').allTextContents()
  ok('checked nested event is not listed as missed', !entries.some(s=>s.includes('Volunteer reception')), entries)
  ok('one she marked still counts', entries.some(s=>/Return library book/.test(s)),entries)
  ok('explicitly completed event still does not count', !entries.some(s=>s.includes('Checked event')),entries)
  ok('auto check did not fabricate a saved completion', await page.evaluate(()=>{
    const ticks=JSON.parse(localStorage.getItem('vivian_completions')||'{}')
    const rows=JSON.parse(localStorage.getItem('vivian_commitments')||'[]')
    return !('inner' in ticks) && rows.find(x=>x.id==='inner')?.done===false
  }))
} finally {
  await browser.close()
  server.close()
}
console.log(pass+' passed, '+fail+' failed')
if(fail) process.exitCode=1
