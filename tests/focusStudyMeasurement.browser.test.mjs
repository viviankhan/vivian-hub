// Focus measurement provenance through the real Timeline on a phone-size viewport.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startFocus } from './_focus.mjs'

const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, '')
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
const errors=[]; page.on('pageerror',e=>errors.push(String(e)))
await page.clock.install({time:new Date('2026-12-14T10:00:00-06:00')})

try {
  await page.goto(origin+BASE)
  await page.evaluate(()=>{
    const put=(k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
    put('wellness_mind',{since:Date.now(),rules:{morning:false,goodnight:false,askMissed:false,askCheckins:false,askLateNights:false,askBody:false}})
    put('commitments',[{id:'c-lesson',text:'Practice reading',date:'2026-12-14',time:'10:00',durationMins:30,cat:'study',done:false}])
    put('recurring_tasks_v2',[{id:'r-host',label:'10:00 — Morning walk fixture',days:[],startDate:null}])
    put('recurring_meta',{'r-host':{freq:'daily',durationMins:95,during:['Practice reading']}})
    put('completions',{})
    put('study_times',{})
  })
  await page.reload({waitUntil:'networkidle'})
  for (let i=0;i<4&&await page.locator('.mind-scrim').isVisible();i++) await page.locator('.mind-scrim .mind-link').last().tap()
  await page.locator('[data-task-row="r-host"]').getByRole('button',{name:'Focus Now',exact:true}).tap()
  await startFocus(page)
  const done=page.locator('.fs-check').and(page.getByRole('checkbox',{name:'Practice reading',exact:true}))
  await done.waitFor()
  await page.clock.fastForward(10*60000)
  await page.getByRole('button',{name:/Pause/}).tap()
  await page.clock.fastForward(20*60000)
  await page.getByRole('button',{name:/Resume/}).tap()
  await page.clock.fastForward(10*60000)
  await done.tap()
  const entries=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('vivian_study_times')||'{}')['2026-12-14']||[])
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_study_times')||'{}')['2026-12-14']?.length===1)
  const first=(await entries())[0]
  assert.deepEqual([first.start,first.end,first.mins],['10:00','10:40',20])
  // On purpose, a second later: sooner counts as a double tap and is ignored.
  await page.clock.fastForward(1000)
  await done.tap()
  await page.clock.fastForward(2*60000)
  await done.tap()
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('vivian_study_times')||'{}')['2026-12-14']?.[0]?.mins===22)
  const final=await entries()
  assert.deepEqual(final.map(r=>[r.start,r.end,r.mins]),[['10:00','10:42',22]])
  assert.deepEqual(errors,[])
  console.log('Focus mobile: actual start survives pause, active time excludes break, cumulative re-finish stays one record.')
} finally { await browser.close(); server.close() }
