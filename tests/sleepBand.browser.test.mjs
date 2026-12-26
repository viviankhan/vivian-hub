import { chromium } from "playwright"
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
await new Promise(r => server.listen(4217, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
import assert from 'node:assert/strict'
try {
 const ctx = await browser.newContext({viewport:{width:390,height:667}, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago'})
 const page = await ctx.newPage()
 await page.clock.install({time:new Date('2026-12-14T00:46:00-06:00')})
 const url = 'http://localhost:4217/bloom/'
 await page.goto(url)
 await page.evaluate(() => {
  const put=(k,v)=>localStorage.setItem('vivian_'+k,JSON.stringify(v))
  put('commitments', [{id:'sleep', text:'Sleep', date:'2026-12-14', time:'00:10', durationMins:410}])
  put('commitment_meta',{sleep:{block:true}})
  put('wellness_mind',{since:Date.now(),rules:{wakeTime:'07:00',askMissed:false,askCheckins:false,askLate:false,askBody:false,askApps:false,askLateNights:false,morning:false}})
 })
 await page.reload({waitUntil:'networkidle'})
 const note = page.getByTestId('sleep-band-record')
 await note.waitFor({timeout:5000})
 assert.equal(await note.innerText(),'No sleep times logged')
 await page.getByTestId('rail-bang').click()
 await page.getByTestId('nudge-skip').click()
 for (let i = 0; i < 6 && !(await page.getByTestId('goodnight-go').count()); i++) { await page.getByTestId('flow-next').click(); await page.waitForTimeout(120) }
 await page.getByTestId('goodnight-go').click()
 await page.getByTestId('goodnight-close').click()
 assert.equal(await note.innerText(),'Goodnight saved 12:46 AM · no sleep times logged')
 // The band follows Goodnight: it starts when Goodnight was saved, and keeps
 // its planned wake-up (Vivian: "the night block didn't adjust").
 // The Sleep band, open or folded: the block that holds the note.
 const sleepBand = () => page.locator('[data-time-span]').filter({ has: page.getByTestId('sleep-band-record') }).first()
 { const head = await sleepBand().innerText()
   assert.match(head,/12:46.*7:00 AM/i); assert.doesNotMatch(head,/Plan ·/) }
 await page.evaluate(() => {
   const k='vivian_wellness_mind', m=JSON.parse(localStorage.getItem(k))
   m.nightFix={'2026-12-13':{bed:'01:06',wake:'07:35'}}
   localStorage.setItem(k,JSON.stringify(m))
 })
 await page.clock.setFixedTime(new Date('2026-12-14T09:00:00-06:00'))
 await page.reload({waitUntil:'networkidle'})
 assert.equal(await note.innerText(),'Bedtime logged 1:06 AM · Wake-up logged 7:35 AM')
 assert.match(await sleepBand().innerText(),/1:06.*7:35 AM/i)
 console.log('Passed: phone-size Goodnight, band follows what was recorded, manual records replace saved notice')
} finally { await browser.close(); server.close() }
