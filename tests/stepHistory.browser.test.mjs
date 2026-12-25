// Verify that Focus estimates affect today's open plan only, not recorded spans.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { startFocus } from './_focus.mjs'

const DIST = process.env.BLOOM_TEST_DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, '')
const BASE = '/bloom/'
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  if (!p.startsWith(BASE)) { res.writeHead(404); return res.end() }
  p = p.slice(BASE.length) || 'index.html'
  const file = normalize(join(DIST,p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); return res.end(readFileSync(join(DIST,'index.html'))) }
  res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream'})
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(4491,r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (name, cond, text='') => { if (cond) { pass++; console.log('  ok  ',name) } else { fail++; console.log('  FAIL',name,text) } }
try {
  const context = await browser.newContext({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time:new Date(2026,11,17,7,56) })
  await page.goto(`http://localhost:4491${BASE}`,{waitUntil:'networkidle'})
  await page.evaluate(() => {
    const set = (k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
    const rows = [
      {id:'c-open',text:'Open plan',date:'2026-12-17',time:'07:55',durationMins:30,done:false},
      {id:'c-checked',text:'Completed plan',date:'2026-12-17',time:'06:45',durationMins:30,done:true},
      {id:'c-observed',text:'Observed task',date:'2026-12-17',time:'06:10',durationMins:30,done:false},
      {id:'c-older',text:'Prior plan',date:'2026-12-14',time:'07:55',durationMins:30,done:false},
    ]
    set('commitments',rows)
    set('commitment_meta',Object.fromEntries(rows.map(t=>[t.id,{
      subtasks:[{id:'step',text:'One step',done:t.done}],
      ...(t.id==='c-observed'?{startedAt:new Date(2026,11,17,6,10).toISOString()}:{}),
    }])))
    set('completions',{'c-checked':true})
    set('recurring_tasks_v2',[]);set('recurring_meta',{})
    set('wellness_mind',{since:Date.now()-86400000,rules:{morning:false,goodnight:false,care:false,askCheckins:false,askMissed:false,askLateNights:false,askBody:false}})
    set('step_times',{runs:rows.map((t,i)=>({task:t.id,day:'2026-12-16',step:'step',text:'One step',ms:120000,planMs:1800000,at:i+1})),subs:{},plans:{},manualChecks:{}})
  })
  await page.reload({waitUntil:'networkidle'});await page.waitForTimeout(500)
  const row = id=>page.locator(`[data-task-row="${id}"]`)
  const open = await row('c-open').innerText()
  const checked = await row('c-checked').innerText()
  const observed = await row('c-observed').innerText()
  ok("today's open flexible task follows its two-minute Focus estimate",/7:55 – 7:57 AM \(2 min\)/.test(open),open.slice(0,130))
  ok('an explicitly completed window keeps its original duration',/6:45 – 7:15 AM \(30 min\)/.test(checked),checked.slice(0,130))
  ok('an observed start retains its original duration',/6:10 – 6:40 AM \(30 min\)/.test(observed),observed.slice(0,130))
  await row('c-open').getByRole('button',{name:'Focus Now',exact:true}).tap()
  await startFocus(page)
  const countdown = await page.getByTestId('step-countdown').innerText()
  // Dec 25 (ChatGPT): one time is history, not yet a usual time to count down from.
  ok('timed only once, Focus counts up',/^0:0\d$/.test(countdown)&&await page.getByTestId('step-clock-word').innerText()==='so far',countdown)
  await page.getByRole('button',{name:'Exit focus',exact:true}).tap()
  await page.locator('[data-daykey="2026-12-14"]').tap()
  const past = await row('c-older').innerText()
  ok('viewing a past task preserves the original 30-minute span',/7:55 – 8:25 AM \(30 min\)/.test(past),past.slice(0,130))
  ok('the underlying calendar rows remain unchanged',await page.evaluate(()=>{
    const rows=JSON.parse(localStorage.getItem('vivian_commitments')||'[]')
    return rows.length===4 && rows.every(c=>c.durationMins===30) && rows.some(c=>c.id==='c-observed'&&c.time==='06:10')
  }))
  ok('no uncaught page errors',errors.length===0,errors.join(' | '))
  await context.close()
} finally {
  await browser.close();server.close()
}
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail?1:0)
