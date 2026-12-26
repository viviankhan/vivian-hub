// Real-browser test of the containers on the Today timeline — time blocks and
// routines — and the ⋯ each one now wears: can the container itself be edited
// and deleted from the band it draws, without going hunting for it in another
// tab?
//
// Sits alongside browser.test.mjs and labels.browser.test.mjs; run all three
// with `npm run test:browser`.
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
await new Promise(r => server.listen(4261, r))
const URL_ = `http://localhost:4261${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
const ctx = await browser.newContext({ viewport: { width:Number(process.env.WIDTH || 390),height:844 }, isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'America/Chicago' })
await ctx.route('**/*', r => r.request().url().startsWith(URL_) ? r.continue() : r.abort())
const page = await ctx.newPage()
// Every case is laid out on today's date; the clock sits at 7 AM so nothing in
// them has already ended (an ended block folds away) whenever this runs.
await page.clock.install({ time:new Date('2026-12-13T21:01:00-06:00') })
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
  const skip = page.locator('.mind-scrim').getByRole('button',{name:'Not today',exact:true})
  if (await skip.isVisible()) await skip.tap()
  await page.waitForTimeout(400)
}

await seed(day=>({
  commitments:[
    { id:'c-first', text:'Listening session', date:day, time:'18:41', durationMins:84, cat:'personal', done:true },
    { id:'c-ride', text:'Car ride', date:day, time:'18:42', durationMins:113, cat:'personal', done:true },
    { id:'c-music', text:'Music session', date:day, time:'20:05', durationMins:34, cat:'music', done:true },
  ],
  commitment_meta:{}, recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{},
  completions:{'c-first':true,'c-ride':true,'c-music':true},
}))
const row = id => page.locator(`[data-task-row="${id}"]`)
const layout = id => row(id).getByTestId('layered-task-pill').evaluate(e => {
  const css = getComputedStyle(e), r = e.getBoundingClientRect()
  return { left:r.left, top:r.top, bottom:r.bottom, width:r.width, height:r.height, opacity:Number(css.opacity), color:css.backgroundColor, events:css.pointerEvents }
})
eq('both original tasks remain separate rows', [await row('c-first').count(),await row('c-ride').count()],[1,1])
eq('no added rails or overlap badges',await page.locator('[data-testid="run-on"], [data-testid="run-on-pill"], [data-testid="historical-overlap"]').count(),0)
const a = await layout('c-first'), b = await layout('c-ride')
const ride = await row('c-ride').getByTestId('task-pill').boundingBox()
const music = await row('c-music').getByTestId('task-pill').boundingBox()
eq('earlier pills keep the original length and 52px lane', [a.height,b.height,a.width,b.width,a.left,b.left],[202,271,52,52,ride.x,music.x])
eq('the earlier pill reaches behind the next one, muted and noninteractive',
   a.top < ride.y && a.bottom > ride.y && b.top < music.y && b.bottom > music.y && a.opacity === 1 && a.events === 'none',true)
if (process.env.SHOT) {
  await row('c-ride').scrollIntoViewIfNeeded()
  await page.screenshot({path:process.env.SHOT})
}
eq('a checked layered pill is one color from top to bottom', a.color,
  await row('c-first').getByTestId('layered-task-pill-own').evaluate(e => getComputedStyle(e).backgroundColor))
// Vivian (2026-12-26): overlapping past events "can be transparent and mixed
// coloring where they overlap". The whole row fades, as any ticked row does.
eq('checked rows that overlap are see-through like any other checked row',
  await Promise.all(['c-first','c-ride','c-music'].map(id=>row(id).getByTestId('task-pill').evaluate(e=>Number(getComputedStyle(e.parentElement.parentElement).opacity)))),[.5,.5,.5])
eq('the ride still reads its own original time and completed state',
  /6:42.*8:35 PM/.test(await row('c-ride').innerText()) && await row('c-ride').getByTestId('task-check').innerText() === '✓', true)
eq('completed items do not show buttons to move them', await page.getByTestId('clash-fix').count(),0)
eq('timing was not changed', await page.evaluate(()=>JSON.parse(localStorage.getItem('vivian_commitments')).map(x=>[x.time,x.durationMins,x.done])),[['18:41',84,true],['18:42',113,true],['20:05',34,true]])

await seed(day=>({
  commitments:[
    {id:'c-next-a',text:'Future plan A',date:day,time:'21:30',durationMins:40,done:false},
    {id:'c-next-b',text:'Future plan B',date:day,time:'21:50',durationMins:50,done:false},
    {id:'c-stand-done',text:'Finished standalone',date:day,time:'16:00',durationMins:20,done:true},
    {id:'c-stand-open',text:'Unfinished standalone',date:day,time:'17:00',durationMins:20,done:false},
  ],
  commitment_meta:{'c-next-a':{color:'#C4728E'},'c-next-b':{color:'#E0A33E'},'c-stand-done':{color:'#C4728E'},'c-stand-open':{color:'#C4728E'}}, recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{}, completions:{'c-stand-done':true},
}))
eq('upcoming overlap still offers the original clash controls', await row('c-next-b').getByTestId('clash-keep').count(),1)
eq('an upcoming conflict is not presented as history', await page.getByTestId('historical-overlap').count(),0)
eq('the earlier plan already runs on behind the flagged one, in full color where it shows',
  await row('c-next-a').getByTestId('layered-task-pill-own').evaluate(e => Number(getComputedStyle(e).opacity)),1)
eq('the unchecked continuation remains the original category color',
  await row('c-next-a').getByTestId('layered-task-pill').evaluate(e => [Number(getComputedStyle(e).opacity),getComputedStyle(e).backgroundColor]),[1,'rgb(196, 114, 142)'])
eq('the unchecked later pill is its own category color',
  await row('c-next-b').getByTestId('task-pill').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(224, 163, 62)')
if (process.env.SHOT) {
  await row('c-next-a').evaluate(e=>e.scrollIntoView({block:'start'}))
  await page.evaluate(()=>window.scrollBy(0,-70))
  await page.screenshot({path:process.env.SHOT.replace(/\.png$/,'-upcoming.png')})
}
eq('standalone completed and open rows keep their prior state styling',
  await Promise.all(['c-stand-done','c-stand-open'].map(id=>row(id).getByTestId('task-pill').evaluate(e=>Number(getComputedStyle(e.parentElement.parentElement).opacity)))),[.5,1])
eq('standalone task pills keep original category color',
  await Promise.all(['c-stand-done','c-stand-open'].map(id=>row(id).getByTestId('task-pill').evaluate(e=>getComputedStyle(e).backgroundColor))),['rgb(196, 114, 142)','rgb(196, 114, 142)'])
const beforeKeep = await page.evaluate(() => localStorage.getItem('vivian_commitments'))
await row('c-next-b').getByTestId('clash-keep').tap()
eq('kept nearby plans use the same readable pill without rewriting the schedule',
  await row('c-next-a').getByTestId('layered-task-pill').evaluate(e => e.getBoundingClientRect().width === 52)
    && await page.evaluate(() => localStorage.getItem('vivian_commitments')) === beforeKeep, true)
eq('no uncaught errors',errors,[])
await browser.close();server.close()
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
