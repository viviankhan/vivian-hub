// Synthetic mobile wellness timeline regression: the existing left rail logs
// at the selected position, including scrolled and previously empty days.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json' }
const server = http.createServer((req,res) => {
  const path = decodeURIComponent(req.url.split('?')[0])
  if (!path.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  const f = normalize(join(DIST,path.slice(BASE.length) || 'index.html'))
  if (!f.startsWith(DIST) || !existsSync(f) || !extname(f)) {
    res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return
  }
  res.writeHead(200, {'Content-Type':TYPES[extname(f)] || 'application/octet-stream'}); res.end(readFileSync(f))
})
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
const APP_URL = 'http://127.0.0.1:'+server.address().port+BASE
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {})
try {
  const ctx = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'UTC'})
  await ctx.route('**/*', r => r.request().url().startsWith(APP_URL) ? r.continue() : r.abort())
  const page = await ctx.newPage()
  await page.clock.install({time:new Date('2026-12-25T17:00:00Z')})
  await page.goto(APP_URL,{waitUntil:'domcontentloaded'})
  await page.evaluate(() => {
    localStorage.setItem('vivian_commitments',JSON.stringify([
      {id:'a',text:'Early',date:'2026-12-25',time:'08:00',durationMins:60},
      {id:'b',text:'Later',date:'2026-12-25',time:'13:00',durationMins:120},
    ]))
    for (const k of ['vivian_recurring_tasks_v2','vivian_wellness_checkins','vivian_wellness_episodes']) localStorage.setItem(k,'[]')
  })
  await page.reload({waitUntil:'domcontentloaded'})
  const line = page.getByTestId('rail-record-line')
  await line.waitFor(); await page.waitForTimeout(1500)
  const title = page.locator('.rail-sheet-title')
  const tapAtTaskMiddle = async i => {
    const task = page.locator('[data-task-span]').nth(i)
    await task.scrollIntoViewIfNeeded(); await page.waitForTimeout(300)
    const r = await task.boundingBox(), l = await line.boundingBox()
    const x = l.x + l.width/2, y = r.y + r.height/2
    assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.className,[x,y]), 'rail-record-line')
    await page.touchscreen.tap(x,y); await page.waitForTimeout(450)
  }
  assert.equal(await line.evaluate(e => getComputedStyle(e,'::before').borderLeftStyle),'dashed')
  await tapAtTaskMiddle(0)
  assert.match(await title.innerText(),/8:30 AM/)
  await page.getByTestId('mood-4').tap(); await page.getByTestId('rail-log').tap(); await page.waitForTimeout(500)
  let rows = await page.evaluate(()=>JSON.parse(localStorage.getItem('vivian_wellness_checkins')))
  assert.equal(rows.at(-1).date,'2026-12-25'); assert.equal(rows.at(-1).ts,'2026-12-25T08:30:00.000Z')
  console.log('PASS exact selected mood timestamp')
  await tapAtTaskMiddle(1)
  assert.match(await title.innerText(),/2:00 PM/)
  await page.getByRole('button',{name:'In pain',exact:true}).tap(); await page.getByTestId('rail-log').tap()
  await page.waitForTimeout(500)
  const episodes = await page.evaluate(()=>JSON.parse(localStorage.getItem('vivian_wellness_episodes')))
  assert.equal(episodes.at(-1).effectId,'fx-pain'); assert.equal(episodes.at(-1).start,'2026-12-25T14:00:00.000Z')
  console.log('PASS exact selected physical condition timestamp after scrolling')
  const marker = page.locator('.rail-mark').first()
  await marker.scrollIntoViewIfNeeded(); await marker.tap({force:true}); await page.waitForTimeout(400)
  assert.equal(await page.locator('.rail-overlay').count(),1)
  await page.locator('.rail-film').tap({position:{x:360,y:80},force:true}); await page.waitForTimeout(400)
  const task = page.locator('[data-task-span]').first(); await task.scrollIntoViewIfNeeded()
  const r = await task.boundingBox()
  assert.equal(await page.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('[data-task-span]'),[r.x+r.width/2,r.y+r.height/2]),true)
  console.log('PASS existing marker detail and task hit target intact')
  await page.evaluate(()=>window.scrollTo(0,0)); await page.waitForTimeout(250)
  const l = await line.boundingBox(), x = l.x+l.width/2
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:650}]})
  for(const y of [620,570,520,470,420,360]) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]}); await page.waitForTimeout(30)
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await page.waitForTimeout(300)
  assert.ok(await page.evaluate(()=>window.scrollY)>0)
  assert.equal(await page.locator('.rail-sheet').count(),0)
  console.log('PASS scroll gesture does not log')
  const previous = page.locator('[data-daykey="2026-12-24"]')
  await previous.scrollIntoViewIfNeeded(); await previous.tap(); await page.waitForTimeout(1500)
  await line.scrollIntoViewIfNeeded()
  const e = await line.boundingBox()
  await page.touchscreen.tap(e.x+e.width/2,e.y+e.height/2); await page.waitForTimeout(450)
  assert.match(await title.innerText(),/3:00 PM/)
  await page.getByTestId('mood-3').tap(); await page.getByTestId('rail-log').tap(); await page.waitForTimeout(600)
  rows=await page.evaluate(()=>JSON.parse(localStorage.getItem('vivian_wellness_checkins')))
  assert.equal(rows.at(-1).date,'2026-12-24'); assert.equal(rows.at(-1).ts,'2026-12-24T15:00:00.000Z')
  console.log('PASS empty prior day selection persists exact date and time')
  // A coloured stretch over the line (one that ended, one still going, a mood
  // with an end time) used to swallow the tap, or end what was still going.
  await page.evaluate(()=>{
    localStorage.setItem('vivian_wellness_checkins',JSON.stringify([
      {id:'m',date:'2026-12-25',ts:'2026-12-25T08:10:00.000Z',endTs:'2026-12-25T09:00:00.000Z',mood:4,emotions:[],note:''}]))
    localStorage.setItem('vivian_wellness_episodes',JSON.stringify([
      {id:'done',effectId:'fx-pain',start:'2026-12-25T08:05:00.000Z',end:'2026-12-25T12:00:00.000Z',note:''},
      {id:'going',effectId:'fx-migraine',start:'2026-12-25T12:30:00.000Z',end:null,note:''}]))
    localStorage.setItem('bloom_fx_end_confirmed','1')
    // An opening of the app, whose small time label reaches over the line.
    const p = JSON.parse(localStorage.getItem('bloom_presence') || '{}'), at = Date.parse('2026-12-25T13:40:00Z')
    localStorage.setItem('bloom_presence',JSON.stringify({...p,visits:[[at,at+300000],...(p.visits||[])]}))
  })
  await page.reload({waitUntil:'domcontentloaded'}); await line.waitFor(); await page.waitForTimeout(1500)
  assert.equal(await page.locator('.rail-trail').count(),3)
  const before = await page.evaluate(()=>localStorage.getItem('vivian_wellness_episodes'))
  assert.ok(await page.locator('.rail-open-time').count()>=1)
  // Every point down the coloured line reaches the line, a marker or the blob.
  const odd = await page.evaluate(async () => {
    const found = {}
    for (let top = 0; ; top += 400) {
      window.scrollTo(0,top); await new Promise(r=>requestAnimationFrame(r))
      const r = document.querySelector('.rail-record-line').getBoundingClientRect(), x = r.left + r.width/2
      const nav = document.querySelector('nav')?.getBoundingClientRect().top || innerHeight
      for (let y = Math.max(120,r.top+2); y < Math.min(innerHeight-120,r.bottom-2,nav); y += 4) {
        const el = document.elementFromPoint(x,y)
        if (!el?.closest('.rail-record-line, .rail-mark, .rail-blob')) found[el?.className || el?.tagName] = Math.round(y)
      }
      if (top + innerHeight >= document.documentElement.scrollHeight) break
    }
    return found
  })
  assert.deepEqual(odd,{})
  for (const [i,time] of [[0,/8:30 AM/],[1,/2:00 PM/]]) {
    await tapAtTaskMiddle(i)
    assert.match(await title.innerText(),time)
    await page.locator('.rail-film').tap({position:{x:360,y:80},force:true}); await page.waitForTimeout(500)
  }
  assert.equal(await page.evaluate(()=>localStorage.getItem('vivian_wellness_episodes')),before)
  console.log('PASS a tap on a coloured stretch opens the sheet and ends nothing')
} finally { await browser.close(); await new Promise(resolve=>server.close(resolve)) }
