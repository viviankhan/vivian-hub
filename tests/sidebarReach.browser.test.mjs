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
  // A finger touches a spot on the screen; what is drawn there should answer.
  const touch=async(id)=>{const b=await page.getByTestId(id).boundingBox();await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await page.waitForTimeout(250)}
  const inspect=()=>page.evaluate(()=>{
    const box=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}}
    return {check:box(document.querySelector('[data-task-row="c-med"] [data-testid="task-check"]')),arrow:box(document.querySelector('[data-testid="layer-handle"]')),scroll:document.scrollingElement.scrollHeight-innerHeight, y:scrollY}
  })
  const before=await inspect();console.log(width, before)
  if(process.env.BASELINE){await context.close();continue}
  const covers=(b, point)=>point.x>=b.x&&point.x<b.x+b.width&&point.y>=b.y&&point.y<b.y+b.height
  const covered={x:before.check.x+12,y:Math.max(before.check.y,before.arrow.y)+4}
  assert.ok(covers(before.check,covered)&&covers(before.arrow,covered), 'fixture actually covers part of the tick')
  assert.equal(await page.evaluate(p=>document.elementFromPoint(p.x,p.y)?.closest('[data-testid]')?.dataset.testid,covered),'task-check','the tick is in front of the arrow, not behind it')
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
  await touch('layer-handle')
  assert.equal(await arrow.getAttribute('aria-expanded'),'true','the original sidebar handle still opens')
  const panel=page.getByTestId('layer-panel')
  const inspectPanel=()=>panel.evaluate(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,shadow:s.boxShadow,blur:s.backdropFilter,pointer:s.pointerEvents,width:e.getBoundingClientRect().width}})
  const originalPanel=await inspectPanel()
  if (process.env.SHOT) await page.screenshot({path:`/tmp/bloom-panel-${width}-${process.env.SHOT_LABEL||'candidate'}-empty.png`})
  assert.equal(originalPanel.background,'rgba(252, 251, 249, 0.9)','the panel keeps its frosted white backing')
  assert.ok(originalPanel.shadow.includes('-3px 0px 16px'),'and its soft edge')
  assert.equal(originalPanel.blur,'blur(10px)','and its blur')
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
  await touch('layer-apps')
  assert.equal(await page.getByTestId('layer-apps').getAttribute('aria-pressed'),'true')
  await tapCheck('✓')
  if (process.env.SHOT) await page.screenshot({path:`/tmp/bloom-panel-${width}-open.png`})
  await page.reload({waitUntil:'networkidle'})
  await page.waitForTimeout(400)
  assert.equal(await arrow.getAttribute('aria-expanded'),'true','open state is remembered')
  assert.equal(await page.getByTestId('layer-apps').getAttribute('aria-pressed'),'true')
  assert.equal(await check.innerText(),'✓','completed state persists on reload')
  await page.evaluate(()=>window.scrollTo(0,64))
  await page.waitForTimeout(200)
  await tapCheck('')
  await touch('layer-handle')
  assert.equal(await arrow.getAttribute('aria-expanded'),'false','the original sidebar handle still closes')
  // A long day: put a circle exactly over a sidebar button, then a card.
  await page.evaluate(()=>{
    const at=(id,time)=>({id,text:'Task '+id,date:'2026-12-25',time,durationMins:60,done:false,cat:'personal'})
    localStorage.setItem('vivian_commitments',JSON.stringify([at('l1','08:00'),at('l2','10:30'),at('l3','13:00'),at('l4','16:00'),at('l5','19:00')]))
    localStorage.setItem('bloom_day_layers',JSON.stringify({open:true,on:{}}))
  })
  await page.reload({waitUntil:'networkidle'}); await page.waitForTimeout(400)
  const tick=page.locator('[data-task-row="l3"]').getByTestId('task-check'), button=page.getByTestId('layer-places')
  const fixed=JSON.stringify(await button.boundingBox())
  const over=async(loc)=>{const a=await loc.boundingBox(),b=await button.boundingBox();await page.evaluate(y=>scrollBy(0,y),a.y+a.height/2-b.y-b.height/2);await page.waitForTimeout(250);return [await loc.boundingBox(),await button.boundingBox()]}
  let [c,s]=await over(tick)
  assert.ok(c.x<s.x+s.width-4&&Math.abs(c.y+c.height/2-s.y-s.height/2)<2,'the circle really is over the button')
  assert.equal(await tick.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)','no icon shows through the circle')
  if (process.env.SHOT) await page.screenshot({path:`/tmp/bloom-overlap-${width}.png`})
  await page.touchscreen.tap(Math.min(c.x+c.width/2,s.x+s.width-2),c.y+c.height/2); await page.waitForTimeout(300)
  assert.equal(await tick.innerText(),'✓','touching the circle ticks the task')
  assert.equal(await button.getAttribute('aria-pressed'),'false','and leaves the layer alone')
  ;[c,s]=await over(tick)
  await page.touchscreen.tap(s.x+4,s.y+s.height/2); await page.waitForTimeout(300)
  assert.equal(await button.getAttribute('aria-pressed'),'true','touching the part of the button that shows switches the layer')
  assert.equal(await tick.innerText(),'✓','and leaves the task alone')
  const card=page.getByTestId('do-now-card')
  if (await card.count()) {
    ;[c,s]=await over(card)
    if (Math.abs(c.y+c.height/2-s.y-s.height/2)<c.height/2) {
      assert.ok(await page.evaluate(p=>!!document.elementFromPoint(p.x,p.y)?.closest('[data-testid="do-now-card"]'),{x:s.x+6,y:s.y+s.height/2}),'a card is in front of the button')
      console.log('  card checked over the button')
    }
  }
  assert.equal(JSON.stringify(await button.boundingBox()),fixed,'the sidebar never moved')
  console.log('PASS',width,'tick reached after scroll; sidebar geometry, open and close unchanged')
  await context.close()
}
} finally {await browser.close();server.close()}
