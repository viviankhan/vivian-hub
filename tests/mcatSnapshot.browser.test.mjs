// MCAT freshness and source validation in a phone-width browser.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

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
const current={mode:'on',updated:'2026-12-14T12:00:00Z',done:12,due:11,total:150,mode_text:'Tracker verified',next:{lesson:'Practice topic'}}
try {
  await page.goto(origin+BASE)
  await page.evaluate(()=>{
    localStorage.setItem('vivian_last_tab','mcat')
    localStorage.setItem('vivian_wellness_mind',JSON.stringify({since:Date.now(),rules:{morning:false,goodnight:false,askMissed:false,askCheckins:false,askLateNights:false,askBody:false}}))
  })
  const seed=value=>page.evaluate(v=>localStorage.setItem('vivian_mcat_progress',JSON.stringify(v)),value)
  await seed({...current,mode:undefined})
  await page.reload({waitUntil:'networkidle'})
  const mcat=page.locator('.mcat-page')
  await mcat.getByText('Current pacing unavailable',{exact:true}).waitFor()
  assert.equal(await mcat.getByText('On track',{exact:true}).count(),0,'missing mode must not default to On track')
  await seed({...current,updated:'2026-12-13T23:45:00Z'})
  await mcat.getByRole('button',{name:'Refresh report'}).tap()
  await mcat.getByText('Lessons done in last snapshot',{exact:true}).waitFor()
  assert.equal(await mcat.getByText('On track',{exact:true}).count(),0,'yesterday must not sound current')
  assert.equal(await mcat.getByText('Practice topic',{exact:true}).count(),0,'old planned lesson is not the current reading')
  await seed(current)
  await mcat.getByRole('button',{name:'Refresh report'}).tap()
  await mcat.getByText('On track',{exact:true}).waitFor()
  await mcat.getByText('Practice topic',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('MCAT mobile: no false On track, old figures historical, refresh shows a valid current report')
} finally { await browser.close(); server.close() }
