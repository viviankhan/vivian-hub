// Real-browser test of the pills on the Today timeline: a tap opens the task,
// pressing and holding one then dragging moves it to a new time, and a quick
// swipe that starts on a pill still scrolls the page. Also the time blocks'
// buttons: the icon opens the block, its name its actions, and each button
// takes a tap across 44px.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = (process.env.BLOOM_DIST || fileURLToPath(new URL("../dist", import.meta.url))).replace(/\/$/, "")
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
await new Promise(r => server.listen(4176, r))
const URL_ = `http://localhost:4176${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
const page = await ctx.newPage()
// A set hour, so the page is laid out the same whenever this runs. HOUR tries another.
await page.clock.install({ time: new Date(new Date().setHours(Number(process.env.HOUR || 10), 35, 0, 0)) })
const cdp = await ctx.newCDPSession(page)
const errors = []
page.on('pageerror', e => errors.push(String(e)))

const todayKey = () => page.evaluate(() => { const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })
const seed = async (build) => {
  await page.goto(URL_, { waitUntil: 'networkidle' })
  await page.evaluate((src) => {
    const today = (() => { const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
    // eslint-disable-next-line no-new-func
    const data = new Function('today', `return (${src})(today)`)(today)
    for (const [k, v] of Object.entries(data)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
    localStorage.removeItem('vivian_collapsed_blocks')
    // No question from Bloom, so the day sits in the same place.
    localStorage.setItem('vivian_wellness_mind', JSON.stringify({ since: Date.now(), rules: { morning:false, goodnight:false, askCheckins:false, askMissed:false, askLateNights:false, askLate:false, askBody:false, askApps:false, care:false } }))
  }, build.toString())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(400)
}
const day = today => ({
  commitments: [
    { id:'c-write', text:'Write', date:today, time:'13:00', durationMins:60, cat:'', done:false },
    { id:'c-gym', text:'Gym', date:today, time:'15:00', durationMins:60, cat:'', done:false },
    { id:'c-study', text:'Study', date:today, time:'17:00', durationMins:120, cat:'', done:false },
    { id:'c-snack', text:'Snack', date:today, time:'17:30', durationMins:20, cat:'', done:false },
  ],
  commitment_meta: {},
  recurring_tasks_v2: [{ id:'r-read', label:'7:00 PM — Read', days:[], startDate:null }],
  recurring_meta: { 'r-read': { freq:'daily', durationMins:30 } },
  recurring_exceptions: {}, completions: {},
})
const timeOf = (id) => page.evaluate(i => (JSON.parse(localStorage.getItem('vivian_commitments') || '[]').find(c => c.id === i) || {}).time, id)
const pill = (id) => page.locator(`[data-task-row="${id}"] [data-testid="task-pill"]`)
const editorOpen = () => page.getByRole('button', { name: 'Save changes' }).count()
const closeEditor = async () => { const b = page.locator('button[aria-label="Close"]').first(); if (await b.count()) { await b.click(); await page.waitForTimeout(300) } }
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
// Press at (x, y), wait `holdMs`, slide to y2 in steps, let go.
const pressDrag = async (x, y, y2, holdMs) => {
  await touch('touchStart', x, y); await page.waitForTimeout(holdMs)
  for (let i = 1; i <= 10; i++) { await touch('touchMove', x, y + (y2 - y) * i / 10); await page.waitForTimeout(25) }
  const label = await page.locator('[data-testid="drag-time"]').textContent().catch(() => null)
  await touch('touchEnd', x, y2); await page.waitForTimeout(400)
  return label
}

console.log('\n— a tap on a pill opens the task —')
await seed(day)
await pill('c-write').scrollIntoViewIfNeeded()
await pill('c-write').tap(); await page.waitForTimeout(400)
eq('the editor opens', await editorOpen(), 1)
await closeEditor()

console.log('\n— hold and drag a pill to a new time —')
const a = await pill('c-write').boundingBox(), g = await pill('c-gym').boundingBox()
const label = await pressDrag(a.x + a.width / 2, a.y + 10, g.y + 10, 500)
eq('while dragging it says where it will land', label, '3:00 PM – 4:00 PM')
eq('let go, it is at the new time', await timeOf('c-write'), '15:00')
eq('and nothing else moved', [await timeOf('c-gym'), await timeOf('c-study')], ['15:00', '17:00'])
eq('the drag did not open the editor', await editorOpen(), 0)
await page.keyboard.press('Control+z'); await page.waitForTimeout(400)
eq('undo puts it back', await timeOf('c-write'), '13:00')

console.log('\n— a quick swipe that starts on a pill scrolls —')
await seed(day)
await pill('c-gym').scrollIntoViewIfNeeded()
const b = await pill('c-gym').boundingBox()
const before = await page.evaluate(() => window.scrollY)
await pressDrag(b.x + b.width / 2, b.y + 40, b.y - 160, 0)
eq('the page scrolled', (await page.evaluate(() => window.scrollY)) !== before, true)
eq('the task stayed where it was', await timeOf('c-gym'), '15:00')
eq('and nothing opened', await editorOpen(), 0)

console.log('\n— a repeating task moves for this day only —')
await seed(day)
await pill('r-read').scrollIntoViewIfNeeded()
const r = await pill('r-read').boundingBox()
await pressDrag(r.x + r.width / 2, r.y + 10, r.y + 10 + 24 * 2.4 / 2, 500)   // down a little
const tk = await todayKey()
const moved = await page.evaluate(k => JSON.parse(localStorage.getItem('vivian_timeshift_' + k) || '{}')['r-read'], tk)
eq('it is moved for today, later than 7', typeof moved === 'number' && moved > 19 * 60 && moved % 5 === 0, true)
eq('the series keeps its time', (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_recurring_tasks_v2'))))[0].label, '7:00 PM — Read')

console.log('\n— a time block’s buttons —')
await seed(day)
const icon = page.locator('button[aria-label="Edit Study"]').first()
await icon.scrollIntoViewIfNeeded()
await icon.tap(); await page.waitForTimeout(400)
eq('tapping its icon opens the block', await editorOpen(), 1)
await closeEditor()
await page.locator('button[aria-label="Study — more actions"]').first().tap(); await page.waitForTimeout(300)
eq('tapping its name brings up its actions', await page.locator('[role="menuitem"]').count() > 0, true)
await page.mouse.click(10, 10); await page.waitForTimeout(300)
const sizes = await page.$$eval('button[aria-label="Edit Study"], button[aria-label="Collapse time block"]', bs => bs.map(x => { const r = x.getBoundingClientRect(); return Math.min(r.width, r.height) }))
eq('each button takes a tap across 44px', sizes.length >= 2 && sizes.every(s => s >= 44), true)

eq('no uncaught errors', errors, [])
await browser.close()
server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
