// Pictures of the Today timeline at iPhone size, for checking how overlapping
// tasks, a task that runs into a time block, and a task with no end time look.
// Not a test: it saves PNGs to shots/ for a person (or Claude) to look at.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../../dist', import.meta.url)).replace(/\/$/, '')
const OUT = fileURLToPath(new URL('../../shots', import.meta.url))
mkdirSync(OUT, { recursive: true })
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
await new Promise(r => server.listen(4291, r))
const URL_ = `http://localhost:4291${BASE}`

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
const errors = []
async function shot(name, clock, build, scrollTo, act = null) {
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:2, isMobile:true, hasTouch:true, serviceWorkers:'block', timezoneId:'America/Chicago' })
  await ctx.route('**/*', r => r.request().url().startsWith(URL_) ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(name + ': ' + e))
  await page.clock.install({ time:new Date(clock) })
  await page.goto(URL_, { waitUntil:'networkidle' })
  await page.evaluate((src) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
    const data = new Function('today', `return (${src})(today)`)(today)
    for (const [k, v] of Object.entries(data)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
  }, build.toString())
  await page.reload({ waitUntil:'networkidle' })
  await page.waitForSelector('#root > *')
  const skip = page.locator('.mind-scrim').getByRole('button', { name:'Not today', exact:true })
  if (await skip.isVisible().catch(() => false)) await skip.tap()
  await page.waitForTimeout(400)
  if (act) { await act(page); await page.waitForTimeout(400) }
  if (scrollTo) {
    const el = page.locator(scrollTo).first()
    if (await el.count()) await el.evaluate(e => e.scrollIntoView({ block:'start' }))
    await page.evaluate(() => window.scrollBy(0, -120))
    await page.waitForTimeout(300)
  }
  await page.screenshot({ path: join(OUT, name + '.png') })
  await ctx.close()
}

const empty = { recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{} }

// Her Dec 13 evening: three finished tasks that overlap.
await shot('1-done-overlap', '2026-12-13T21:01:00-06:00', day => ({
  commitments:[
    { id:'c-job', text:'Dead End Job', date:day, time:'18:41', durationMins:84, cat:'personal', done:true },
    { id:'c-ride', text:'Car ride', date:day, time:'18:42', durationMins:113, cat:'personal', done:true },
    { id:'c-music', text:'Listening to music', date:day, time:'20:05', durationMins:34, cat:'music', done:true },
  ],
  commitment_meta:{}, completions:{ 'c-job':true, 'c-ride':true, 'c-music':true },
  recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{},
}), '[data-task-row="c-job"]')

// The same three, still to come, kept as overlapping.
await shot('2-upcoming-overlap', '2026-12-13T17:00:00-06:00', day => ({
  commitments:[
    { id:'c-a', text:'Study', date:day, time:'18:00', durationMins:60, cat:'personal', done:false },
    { id:'c-b', text:'Laundry', date:day, time:'18:30', durationMins:60, cat:'personal', done:false },
    { id:'c-c', text:'Call Mom', date:day, time:'19:40', durationMins:30, cat:'personal', done:false },
  ],
  commitment_meta:{}, completions:{},
  recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{},
}), '[data-task-row="c-a"]', async page => {
  const keep = page.locator('[data-task-row="c-b"]').getByTestId('clash-keep')
  if (await keep.count()) await keep.tap()
})

// A task that runs into the next time block.
await shot('3-into-block', '2026-12-13T17:40:00-06:00', day => ({
  commitments:[
    { id:'c-drive', text:'Drive Home', date:day, time:'18:00', durationMins:120, done:false },
    { id:'c-after', text:'After Work', date:day, time:'18:15', durationMins:255, done:false },
    { id:'c-unpack', text:'Put things away', date:day, time:'19:00', durationMins:25, done:false },
    { id:'c-read', text:'Read', date:day, time:'19:30', durationMins:45, done:false },
  ],
  commitment_meta:{ 'c-drive':{ color:'#D88762' }, 'c-after':{ block:true, color:'#93B3D6' } },
  routine_groups:[], completions:{},
  recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{},
}), '[data-task-row="c-drive"]')

// The same, when the drive sits in a routine of its own.
await shot('4-routine-into-block', '2026-12-13T21:00:00-06:00', day => ({
  commitments:[
    { id:'c-drive', text:'Drive Home', date:day, time:'18:00', durationMins:120, cat:'personal', done:true },
    { id:'c-after', text:'After Work', date:day, time:'18:15', durationMins:255, cat:'', done:false },
    { id:'c-unpack', text:'Put things away', date:day, time:'19:00', durationMins:25, cat:'', done:true },
    { id:'c-read', text:'Read', date:day, time:'19:25', durationMins:50, cat:'', done:false },
  ],
  commitment_meta:{ 'c-drive':{ color:'#D88762', routine:'r-commute' }, 'c-after':{ block:true, color:'#93B3D6' } },
  routine_groups:[{ id:'r-commute', name:'On the way', tint:'#E8BD9C' }],
  completions:{ 'c-drive':true, 'c-unpack':true },
  recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{},
}), '[data-task-row="c-drive"]')

// A task with no end time: before its start, and running after it.
const openDay = day => ({
  commitments:[
    { id:'c-dinner', text:'Dinner', date:day, time:'21:00', durationMins:30, done:false },
    { id:'c-mcat', text:'MCAT study', date:day, time:'21:40', durationMins:null, done:false },
    { id:'c-wind', text:'Wind down', date:day, time:'23:30', durationMins:30, done:false },
  ],
  commitment_meta:{ 'c-mcat':{ openEndedTimer:{ date:day, time:'21:40', startAt:new Date(day + 'T21:40:00').valueOf() } } },
  completions:{}, recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{},
})
await shot('5-open-before', '2026-12-13T21:20:00-06:00', openDay, '[data-task-row="c-dinner"]')
await shot('6-open-running', '2026-12-13T23:03:00-06:00', openDay, '[data-task-row="c-mcat"]')

// A meeting inside a folded study block stays in view.
await shot('7-fixed-in-folded', '2026-12-14T09:00:00-06:00', day => ({
  commitments:[
    { id:'c-study', text:'Study', date:day, time:'10:00', durationMins:180, cat:'personal', done:false },
    { id:'c-read', text:'Read notes', date:day, time:'10:00', durationMins:45, cat:'personal', done:false },
    { id:'c-meet', text:'Meeting with Jacob', date:day, time:'11:00', durationMins:30, cat:'career', done:false, fixed:true },
    { id:'c-loose', text:'Buy stamps', date:day, time:null, durationMins:15, cat:'personal', done:false },
  ],
  commitment_meta:{ 'c-study':{ block:true, color:'#4A9EB5' }, 'c-meet':{ fixed:true } }, completions:{},
  collapsed_blocks:{ 'c-study': true },
  recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{},
}), '[data-task-row="c-study"]')

// A long day: the Now and Top buttons.
await shot('8-long-day-jump', '2026-12-14T15:10:00-06:00', day => ({
  commitments: Array.from({ length: 12 }, (_, i) => ({ id:'c-l' + i, text:'Task ' + (i + 1), date:day,
    time: String(8 + i).padStart(2, '0') + ':00', durationMins:45, cat:'personal', done: i < 6 })),
  commitment_meta:{}, completions:{},
  recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{},
}), null)

console.log(errors.length ? 'page errors:\n' + errors.join('\n') : 'no page errors')
await browser.close(); server.close()
