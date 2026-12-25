// The fixed layers handle must not trap a completion target on a short day.
// Check the real Today screen, without changing the sidebar's original look.
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
const dist = fileURLToPath(new URL('../dist', import.meta.url))
const base = '/bloom/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req,res)=>{
  const path = new URL(req.url,'http://127.0.0.1').pathname
  if (!path.startsWith(base)) { res.writeHead(404); res.end(); return }
  const target=resolve(dist,path.slice(base.length))
  const file=target.startsWith(dist+sep)&&extname(target)&&existsSync(target)?target:join(dist,'index.html')
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url=`http://127.0.0.1:${server.address().port}${base}`
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{})
try {
for (const width of [320,390,430]) {
  const height=960
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'America/Chicago'})
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort())
  const page=await context.newPage()
  await page.clock.install({time:new Date('2026-12-25T09:00:00-06:00')})
  await page.goto(url,{waitUntil:'networkidle'})
  await page.evaluate(()=>{
    const put=(k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
    put('commitments',[{id:'c-med',text:'Take vitamin',date:'2026-12-25',time:'08:00',durationMins:15,done:false,cat:'personal'}])
    put('commitment_meta',{}); put('recurring_tasks_v2',[]); put('recurring_meta',{}); put('recurring_exceptions',{}); put('completions',{})
    put('wellness_mind',{since:Date.now(),rules:{morning:false,goodnight:false,askMissed:false,askCheckins:false,askLateNights:false,askBody:false}})
    localStorage.setItem('bloom_day_layers',JSON.stringify({open:false,on:{}}))
  })
  await page.reload({waitUntil:'networkidle'})
  for(let i=0;i<4&&await page.locator('.mind-scrim').isVisible();i++) await page.locator('.mind-scrim .mind-link').last().tap()
  await page.waitForTimeout(400)
  const check=page.locator('[data-task-row="c-med"]').getByTestId('task-check')
  const arrow=page.getByTestId('layer-handle')
  const inspect=()=>page.evaluate(()=>{
    const box=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}}
    return {check:box(document.querySelector('[data-task-row="c-med"] [data-testid="task-check"]')),arrow:box(document.querySelector('[data-testid="layer-handle"]')),scroll:document.scrollingElement.scrollHeight-innerHeight, y:scrollY}
  })
  const before=await inspect();console.log(width, before)
  if(process.env.BASELINE){await context.close();continue}
  const covers=(b, point)=>point.x>=b.x&&point.x<b.x+b.width&&point.y>=b.y&&point.y<b.y+b.height
  const covered={x:before.check.x+12,y:Math.max(before.check.y,before.arrow.y)+4}
  assert.ok(covers(before.check,covered)&&covers(before.arrow,covered), 'fixture actually covers part of the tick')
  assert.equal(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.closest('[data-testid]')?.dataset.testid,covered),'layer-handle')
  assert.ok(before.scroll>=64, 'a short day has enough scroll room to reach its tick')
  const geometry=JSON.stringify(before.arrow)
  if (process.env.SHOT) await page.screenshot({path:`/tmp/bloom-sidebar-${width}-before.png`})
  await page.evaluate(()=>window.scrollBy(0,64))
  await page.waitForTimeout(200)
  const after=await inspect()
  assert.equal(JSON.stringify(after.arrow),geometry,'original fixed sidebar geometry does not change on scroll')
  assert.equal(after.check.x,before.check.x,'task position horizontally stays fixed')
  assert.equal(after.check.y+after.y,before.check.y,'task position in the document stays fixed')
  const target={x:after.check.x+after.check.width/2,y:after.check.y+after.check.height/2}
  assert.ok(!covers(after.arrow,target),'scroll moves the tick away from the handle')
  assert.equal(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.closest('[data-testid]')?.dataset.testid,target),'task-check')
  if (process.env.SHOT) await page.screenshot({path:`/tmp/bloom-sidebar-${width}-after.png`})
  await page.touchscreen.tap(target.x,target.y)
  await page.waitForTimeout(300)
  assert.equal(await check.innerText(),'✓','actual touch marks the task completed')
  await arrow.tap()
  assert.equal(await arrow.getAttribute('aria-expanded'),'true','the original sidebar handle still opens')
  const panel=page.getByTestId('layer-panel')
  const inspectPanel=()=>panel.evaluate(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,shadow:s.boxShadow,blur:s.backdropFilter,pointer:s.pointerEvents,width:e.getBoundingClientRect().width}})
  const originalPanel=await inspectPanel()
  if (process.env.SHOT) await page.screenshot({path:`/tmp/bloom-panel-${width}-${process.env.SHOT_LABEL||'candidate'}-empty.png`})
  assert.equal(originalPanel.background,'rgba(0, 0, 0, 0)','expanded empty lane underlay is transparent')
  assert.equal(originalPanel.shadow,'none','no full-column painted shadow')
  assert.equal(originalPanel.blur,'none','no full-column overlay blur')
  assert.equal(originalPanel.pointer,'none','only actual controls and marks can intercept pointer events')
  assert.ok(originalPanel.width>0,'lane layout area is unchanged')
  const tapCheck=async(expected)=>{
    const b=await check.boundingBox()
    const pt={x:b.x+b.width/2,y:b.y+b.height/2}
    assert.equal(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.closest('[data-testid]')?.dataset.testid,pt),'task-check','task circle stays the actual hit target under the open panel')
    await page.touchscreen.tap(pt.x,pt.y)
    await page.waitForTimeout(300)
    assert.equal(await check.innerText(),expected,'real mobile tap changes completion with open layers')
  }
  await tapCheck('')
  await page.getByTestId('layer-apps').tap()
  assert.equal(await page.getByTestId('layer-apps').getAttribute('aria-pressed'),'true')
  assert.equal((await inspectPanel()).pointer,'none')
  await tapCheck('✓')
  if (process.env.SHOT) await page.screenshot({path:`/tmp/bloom-panel-${width}-open.png`})
  await page.reload({waitUntil:'networkidle'})
  await page.waitForTimeout(400)
  // Fixed controls can cover this row until the user scrolls, but the large
  // blank panel can never be a hit target, even after reopening the app.
  assert.equal(await arrow.getAttribute('aria-expanded'),'true','open state is remembered')
  assert.equal(await page.getByTestId('layer-apps').getAttribute('aria-pressed'),'true')
  assert.equal(await check.innerText(),'✓','completed state persists on reload')
  await page.evaluate(()=>window.scrollTo(0,64))
  await page.waitForTimeout(200)
  await tapCheck('')
  await arrow.tap()
  assert.equal(await arrow.getAttribute('aria-expanded'),'false','the original sidebar handle still closes')
  console.log('PASS',width,'tick reached after scroll; sidebar geometry, open and close unchanged')
  await context.close()
}
} finally {await browser.close();server.close()}
