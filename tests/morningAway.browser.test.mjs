import assert from 'node:assert/strict'
// Dec 26: at Mom's, up on the phone at 7:10, Bloom first opened at 8:49. Rise and
// Shine (set to Home) stays on the day and starts then, and one that had already
// been sent to the inbox comes back.
import { chromium } from 'playwright'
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
await new Promise(r => server.listen(4391, r))
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH })
try {
const ctx = await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block' })
const page = await ctx.newPage()
const url = 'http://localhost:4391' + BASE
await page.clock.install({ time:new Date(2026,11,26,8,49) })
await page.goto(url, { waitUntil:'networkidle' })
for (const taken of [false, true]) {
  await page.evaluate((taken) => {
    localStorage.clear()
    const set = (k,v) => localStorage.setItem('vivian_'+k, JSON.stringify(v))
    const HOME = {name:'Home',lat:45.4217,lng:-87.8744,radius:100,autoStart:false}, at = (h,m) => +new Date(2026,11,26,h,m)
    set('recurring_tasks_v2', [
      {id:'morning', label:'7:00 AM — Morning routine', days:[], startDate:'2026-12-01'},
      {id:'rise', label:'7:00 AM — Rise and Shine', days:[], startDate:'2026-12-01'},
    ])
    set('recurring_meta', {morning:{freq:'daily',block:true,durationMins:90},rise:{freq:'daily',durationMins:30,location:HOME,subtasks:[{id:'w',text:'Drink water'}]}})
    set('commitments', []); set('commitment_meta', {})
    set('recurring_exceptions', taken ? {'rise@2026-12-26':true} : {})
    if (taken) set('missed_inbox', {items:[{id:'ib-1',key:'2026-12-26_rise',kind:'recurring',taskId:'rise',date:'2026-12-26',time:'07:00',title:'Rise and Shine',place:HOME,reason:'elsewhere',at:new Date(at(8,49)).toISOString()}],decided:{'2026-12-26_rise':'inbox'}})
    localStorage.setItem('bloom_visits', JSON.stringify([{id:'v',name:'Mom’s Place',lat:45.9,lng:-88.4,start:at(6,45),end:at(8,48),fixes:4}]))
  }, taken)
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(2500)
  const rise = page.locator('[data-task-row="rise"]')
  assert.equal(await rise.count(), 1, 'Rise and Shine is on the day' + (taken ? ' again' : ''))
  assert.equal(await rise.getAttribute('data-start-mins'), '530')
  assert.equal(await rise.getAttribute('data-in-block'), 'morning')
  const kept = await page.evaluate(() => [localStorage.getItem('vivian_missed_inbox'), localStorage.getItem('vivian_recurring_exceptions')])
  assert.equal(JSON.parse(kept[0] || '{}').items?.length || 0, 0)
  assert.equal(kept[1].includes('rise'), false)
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/away-${taken}.png` })
}
console.log('morning away from home: ok')
} finally { await browser.close(); server.close() }
process.exit(0)
