// Completion badges through the real Timeline on a phone-size viewport.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = process.env.BLOOM_DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, '')
const BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json' }

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'
  const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) {
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})

await new Promise(r=>server.listen(0,'127.0.0.1',r))
const origin=`http://127.0.0.1:${server.address().port}`
const browser=await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']} : {})
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'America/Chicago',serviceWorkers:'block'})
await context.route('**/*',r=>r.request().url().startsWith(origin) ? r.continue() : r.abort())
const page=await context.newPage()
page.setDefaultTimeout(8000)
const errors=[]; page.on('pageerror',e=>errors.push(String(e)))
await page.clock.install({time:new Date('2026-12-14T10:00:00-06:00')})


try {
  await page.goto(origin+BASE)
  await page.evaluate(()=>{
    const put=(k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
    put('wellness_mind',{since:Date.now(),rules:{morning:false,goodnight:false,askMissed:false,askCheckins:false,askLateNights:false,askBody:false}})
    put('commitments',[])
    put('recurring_tasks_v2',[{id:'r-fixture',label:'10:00 — Study fixture',days:[],startDate:null}])
    put('recurring_meta',{'r-fixture':{freq:'daily',durationMins:30,subtasks:[{id:'s-one',text:'Read sample'},{id:'s-two',text:'Check notes'}]}})
    put('completions',{'2026-12-14_r-fixture~s-one':true})
    put('step_times',{runs:[{task:'r-fixture',step:'s-one',ms:90000,at:Date.now()-30000,day:'2026-12-14'}],subs:{}})
    localStorage.setItem('bloom_focus_steps_2026-12-14:r-fixture',JSON.stringify({acc:{'s-one':30000},done:{'s-one':30000},doneAt:{'s-one':Date.now()-60000}}))
  })
  const row=page.locator('[data-task-row="r-fixture"]').getByTestId('checklist-step').filter({hasText:'Read sample'})
  const badge=row.getByTestId('checklist-elapsed')
  await page.reload({waitUntil:'networkidle'})
  for (let i=0;i<4&&await page.locator('.mind-scrim').isVisible();i++) await page.locator('.mind-scrim .mind-link').last().tap()
  await badge.waitFor()
  const synced = await badge.textContent()
  await row.getByText('Read sample',{exact:true}).tap()
  await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('vivian_completions')||'{}')['2026-12-14_r-fixture~s-one'])
  await badge.waitFor({state:'hidden'})
  await row.getByText('Read sample',{exact:true}).tap()
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_completions')||'{}')['2026-12-14_r-fixture~s-one']===true)
  await page.reload({waitUntil:'networkidle'})
  await row.waitFor()
  const manual = await badge.allTextContents()
  const history = await page.evaluate(()=>JSON.parse(localStorage.getItem('vivian_step_times')||'{}').runs.map(r=>r.ms))
  console.log({synced,manual,history})
  assert.deepEqual([synced,manual,history],['1:30',[],[90000]])
  assert.deepEqual(errors,[])
} finally { await browser.close(); server.close() }
