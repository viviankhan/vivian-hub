// Real-browser test of the free-time offers (lib/heyBloom.js): a to-do with a
// day but no time is offered in a free stretch, unless the newest mood
// check-in of the day is low.
import { chromium } from 'playwright'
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
await new Promise(r => server.listen(4190, r))
const URL_ = `http://localhost:4190${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } })
const page = await ctx.newPage()
// A fixed morning, so the free stretch under test is always still ahead.
const nine = new Date(); nine.setHours(9, 0, 0, 0)
await page.clock.setFixedTime(nine)
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()) })

// ── Seeding ────────────────────────────────────────────────────
// Without Supabase configured every store is just localStorage under a
// `vivian_` prefix, so a day can be laid out from the outside and the app
// simply reads it on the next load.
const seed = async (build) => {
  await page.goto(URL_, { waitUntil: 'networkidle' })
  await page.evaluate((src) => {
    const today = (() => { const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
    // eslint-disable-next-line no-new-func
    const data = new Function('today', `return (${src})(today)`)(today)
    for (const [k, v] of Object.entries(data)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
    // Per-day UI state that would otherwise carry over between cases — unless
    // the case pins it itself.
    if (!('collapsed_blocks' in data)) localStorage.removeItem('vivian_collapsed_blocks')
  }, build.toString())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(250)
}
const store = (key) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), key)

const day = (extra = '{}') => new Function('today', `return { commitments:[
  { id:'c-a', text:'Bench work', date:today, time:'10:00', durationMins:30, cat:'', done:false },
  { id:'c-b', text:'Lab meeting', date:today, time:'12:00', durationMins:30, cat:'', done:false },
  { id:'c-say-1', text:'Buy paper towels', date:today, time:null, cat:'', done:false },
], commitment_meta:{}, recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{}, completions:{}, ...(${extra})(today) }`)
const offers = () => page.$$eval('[data-testid="gap-offer"]', ns => ns.map(n => n.textContent))

console.log('\n— a free stretch offers the to-do that has no time —')
await seed(day('() => ({ wellness_checkins: [] })'))
eq('offered in the free time', [...new Set(await offers())], ['Buy paper towels here?'])

console.log('\n— a low mood check-in holds the offer back —')
await seed(day('(today) => ({ wellness_checkins: [{ id:"ci-1", date: today, ts: today + "T08:30:00.000Z", mood: 2, energy: 3 }] })'))
eq('nothing offered', await offers(), [])

console.log('\n— an okay check-in after it brings the offer back, and a tap takes the time —')
await seed(day('(today) => ({ wellness_checkins: [{ id:"ci-1", date: today, ts: today + "T08:30:00.000Z", mood: 2, energy: 3 }, { id:"ci-2", date: today, ts: today + "T08:50:00.000Z", mood: 3, energy: 3 }] })'))
eq('offered again', (await offers()).length > 0, true)
// Clicked directly: with check-ins seeded, a Mind prompt can be sitting over the page.
await page.$$eval('[data-testid="gap-offer"]', ns => ns[ns.length - 1].click())
await page.waitForTimeout(300)
const t = ((await store('commitments')) || []).find(c => c.id === 'c-say-1')
eq('it has a time inside the free stretch', !!t?.time && t.time >= '09:00' && t.time < '12:00', true)
eq('and is no longer offered', await offers(), [])

eq('no page errors', errors, [])
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
