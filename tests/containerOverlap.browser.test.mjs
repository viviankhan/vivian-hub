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
await new Promise(r => server.listen(4287, r))
const URL_ = `http://localhost:4287${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
const ctx = await browser.newContext({ viewport: { width:390,height:844 }, isMobile:true,hasTouch:true,serviceWorkers:'block',timezoneId:'America/Chicago' })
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
  await page.waitForTimeout(250)
}


const snap = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))
const menu = () => page.getByRole('button',{name:'After Work — more actions',exact:true}).first()
const getPills = () => page.getByTestId('layered-task-pill').evaluateAll(els => els.map(el => ({
  pointer:getComputedStyle(el).pointerEvents, opacity:Number(getComputedStyle(el).opacity),
  z:Number(getComputedStyle(el).zIndex), width:el.getBoundingClientRect().width, height:el.getBoundingClientRect().height,
  top:el.getBoundingClientRect().top, bottom:el.getBoundingClientRect().bottom,
})))
const keptStyle = p => p.width === 52 && p.height === 288 && p.opacity === 1 && p.pointer === 'none'
const completedRoutine = day=>({
  commitments:[
    { id:'c-drive', text:'Drive Home', date:day, time:'18:00', durationMins:120, cat:'personal', done:true },
    { id:'c-after', text:'After Work', date:day, time:'18:15', durationMins:255, cat:'', done:false },
    { id:'c-unpack', text:'Put things away', date:day, time:'19:00', durationMins:25, cat:'', done:true },
    { id:'c-read', text:'Read', date:day, time:'19:25', durationMins:50, cat:'', done:false },
  ],
  commitment_meta:{'c-drive':{ color:'#D88762', routine:'r-commute' },'c-after':{block:true,color:'#93B3D6'}},
  routine_groups:[{id:'r-commute',name:'On the way',tint:'#E8BD9C'}],
  recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{}, completions:{'c-drive':true,'c-unpack':true},
})
await seed(completedRoutine)
const before=await snap()
let pills=await getPills()
eq('completed former task still reaches behind the named container after automatic grouping',pills.length === 1,true)
eq('container continuation is a broad opaque status-colored pill under the film and cannot intercept taps',pills.length > 0 && pills.every(keptStyle),true)
eq('overlap stops within the block rather than following it to 10:30',pills[0]?.height === 288,true)
if (process.env.SHOT) await page.screenshot({path:process.env.SHOT})
await menu().tap()
eq('visually layered container still opens the actual edit actions',await page.getByRole('menuitem',{name:'Edit block',exact:true}).isVisible(),true)
await page.keyboard.press('Escape')
await page.getByRole('button',{name:'Collapse time block',exact:true}).first().tap()
pills=await getPills()
eq('collapsed container still draws the pill',pills.length === 1 && keptStyle(pills[0]),true)
eq('expanding works normally',await page.getByRole('button',{name:'Expand time block',exact:true}).first().isVisible(),true)
eq('visual layering leaves exact saved times and done flags alone',await snap(),before)

await page.clock.setFixedTime(new Date('2026-12-13T17:40:00-06:00'))
await seed(day=>({
  commitments:[
    {id:'c-drive',text:'Drive Home',date:day,time:'18:00',durationMins:120,done:false},
    {id:'c-after',text:'After Work',date:day,time:'18:15',durationMins:255,done:false},
    {id:'c-unpack',text:'Put things away',date:day,time:'19:00',durationMins:85,done:false},
  ], commitment_meta:{'c-drive':{color:'#D88762'},'c-after':{block:true,color:'#93B3D6'}},
  routine_groups:[], recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{}, completions:{},
}))
pills=await getPills()
eq('upcoming source remains an ordinary task row', await page.locator('[data-task-row="c-drive"]').count(),1)
eq('upcoming ordinary source also uses the broad pill',pills.length > 0 && pills.every(keptStyle),true)

// A task that holds another is a block and nothing else, even where it runs
// into a separate block. Vivian (2026-12-26): "Either driving is a container
// block or a pill. Not both." The one inside is see-through once it's ticked.
await page.evaluate(() => localStorage.setItem('bloom_effects', 'off'))
const rgbAt = async (x, y) => page.evaluate(async ({ png, x, y }) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode()
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
  const g = c.getContext('2d'); g.drawImage(img, 0, 0)
  return [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3)
}, { png:(await page.screenshot()).toString('base64'), x, y })
const near = (p, q) => p.every((v, i) => Math.abs(v - q[i]) <= 4)
for (const width of [320, 390, 430]) {
  await page.setViewportSize({ width, height:1100 })
  const looks = {}
  for (const [holder, inside] of [[false, false], [true, false], [false, true], [true, true]]) {
    await seed(new Function('day', `return {
      commitments:[
        {id:'c-drive',text:'Drive Home',date:day,time:'18:00',durationMins:120,done:${holder}},
        {id:'c-call',text:'Fold laundry',date:day,time:'18:10',durationMins:10,done:${inside}},
        {id:'c-after',text:'After Work',date:day,time:'18:40',durationMins:240,done:false},
      ], commitment_meta:{'c-drive':{color:'#D88762'},'c-call':{color:'#4A9EB5'},'c-after':{block:true,color:'#93B3D6'}},
      routine_groups:[], recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{}, completions:{},
    }`))
    const tag = `${width}: holder ${holder ? 'ticked' : 'open'}, inside ${inside ? 'ticked' : 'open'}`
    if (process.env.SHOTS) await page.screenshot({ path:`${process.env.SHOTS}/${width}-${holder ? 'ticked' : 'open'}-${inside ? 'ticked' : 'open'}.png` })
    eq(`${tag}: the holder is a block`, await page.getByRole('button', { name:'Drive Home — more actions', exact:true }).count(), 1)
    eq(`${tag}: and not a pill too`, [await page.getByTestId('layered-task-pill').count(), await page.locator('[data-task-row="c-drive"]').count()], [0, 0])
    eq(`${tag}: its whole time still shows`, /6:00 – 8:00 PM/.test(await page.getByTestId('band-head').first().innerText()), true)
    const box = await page.locator('[data-task-row="c-call"]').getByTestId('task-pill').boundingBox()
    const seen = await rgbAt(box.x + 6, box.y + 30)
    const want = inside ? [161, 201, 211] : [74, 158, 181]
    eq(`${tag}: the one inside is ${inside ? 'see-through' : 'only its own colour'} ${seen}`, near(seen, want), true)
    looks[tag] = [box.x, box.width, box.height]
    await page.getByRole('button', { name:'Collapse time block', exact:true }).first().tap()
    eq(`${tag}: folded, it is still only a block`, await page.getByTestId('layered-task-pill').count(), 0)
  }
  eq(`${width}: ticking changes no pill’s place or size`, new Set(Object.values(looks).map(x => JSON.stringify(x))).size, 1)
}
eq('no browser errors',errors,[])
await browser.close(); server.close()
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
