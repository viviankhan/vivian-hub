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
  const height=680   // the handle is 320px up from the bottom: here, right on the tick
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
  await arrow.tap()
  assert.equal(await arrow.getAttribute('aria-expanded'),'false','the original sidebar handle still closes')
  // Open, the sidebar is in front of the whole day: no card, circle or
  // task name shows or takes a tap over it, however far the day is scrolled.
  await page.evaluate(()=>{
    const at=(id,time)=>({id,text:'A task with quite a long name '+id,date:'2026-12-25',time,durationMins:60,done:false,cat:'personal'})
    localStorage.setItem('vivian_commitments',JSON.stringify([at('l1','08:30'),at('l2','10:30'),at('l3','13:00'),at('l4','16:00'),at('l5','19:00')]))
    localStorage.setItem('bloom_day_layers',JSON.stringify({open:true,on:{}}))
  })
  await page.reload({waitUntil:'networkidle'}); await page.waitForTimeout(400)
  // Frosted, and tinted with the theme: it changes when the theme does.
  const look=()=>page.getByTestId('layer-panel').evaluate(e=>{const s=getComputedStyle(e),c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});c.fillStyle=s.backgroundColor;c.fillRect(0,0,1,1);const [r,g,b,a]=c.getImageData(0,0,1,1).data;return {r,g,b,a:a/255,rest:[s.backdropFilter,s.boxShadow.includes('-3px 0px 16px'),[e,...e.children].some(k=>getComputedStyle(k).pointerEvents==='auto')?'auto':'none'].join('|')}})
  const theme=(teal,deep)=>page.evaluate(([a,b])=>{const r=document.documentElement.style;r.setProperty('--teal',a);r.setProperty('--forest',b)},[teal,deep]), light=c=>(c.r+c.g+c.b)/3
  const mine=await page.evaluate(()=>['--teal','--forest'].map(v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim()))
  const cool=await look(); assert.equal(cool.rest,'blur(10px)|true|auto'); assert.ok(cool.a>.88&&light(cool)>200&&cool.b>cool.r,'a pale tint of the theme, not white: '+JSON.stringify(cool))
  await theme('#E8956F','#7E4636'); const warm=await look(); assert.ok(warm.r>warm.b+8,'another theme, another tint: '+JSON.stringify(warm))
  await theme(...mine)
  assert.ok(await page.getByTestId('do-now-card').count(),'there is a card that could stick out')
  let looked=0
  for(const y of [0,120,300,500]) {
    await page.evaluate(y=>scrollTo(0,y),y); await page.waitForTimeout(150)
    const r=await page.evaluate(()=>{const el=document.querySelector('.layer-panel'),p=el.getBoundingClientRect(),out=[];let n=0
      // Where it has faded away (a past stretch with nothing in it) the day is meant to show.
      const solid=el.children.length?[...el.children].map(k=>k.getBoundingClientRect()):[p]
      for(let y=Math.max(p.top+10,80);y<Math.min(p.bottom,innerHeight-90);y+=9) if(solid.some(k=>y>=k.top&&y<k.bottom)) for(const x of [p.left+4,p.left+p.width/2,p.right-3]) {
        const e=document.elementFromPoint(x,y); n++
        if(!e?.closest('.rail-layers, .layer-bar') && !(e && (()=>{for(let k=e;k;k=k.parentElement) if(getComputedStyle(k).position==='fixed') return true})())) out.push([Math.round(x),Math.round(y),e?.outerHTML.slice(0,80)])
      } return {n,out:out.slice(0,3)}})
    looked+=r.n; assert.deepEqual(r.out,[],'something of the day is in front of the sidebar at scroll '+y)
  }
  // The jump button still comes up, and is in front of the sidebar, not under it.
  await page.mouse.move(100,400); await page.mouse.wheel(0,200); await page.waitForTimeout(260); await page.mouse.wheel(0,-60); await page.waitForTimeout(260)
  assert.ok(await page.getByTestId('jump-button').evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+22,r.y+22))}),'the jump button is in front of the open sidebar')
  const places=page.getByTestId('layer-places'); await places.tap()
  assert.equal(await places.getAttribute('aria-pressed'),'true','the sidebar buttons work')
  await arrow.tap(); await page.waitForTimeout(250)
  await page.evaluate(()=>scrollTo(0,300)); await page.waitForTimeout(150)
  const free=page.locator('[data-task-row="l3"]').getByTestId('task-check'); await free.tap(); await page.waitForTimeout(300)
  assert.equal(await free.innerText(),'✓','closed again, the circles are there to tick')
  console.log('  ',looked,'spots on the sidebar, nothing in front')
  console.log('PASS',width,'tick reached after scroll; sidebar geometry, open and close unchanged')
  await context.close()
}
} finally {await browser.close();server.close()}
