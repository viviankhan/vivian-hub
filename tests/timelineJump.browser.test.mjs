// Timeline navigation in a phone-width browser with a long seeded day.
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
await new Promise(r => server.listen(4267, r))
const URL_ = `http://localhost:4267${BASE}`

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

await seed(day => ({
 commitments:[day, '2026-12-12'].flatMap(date=>Array.from({length:18},(_,i)=>({id:'c-jump-'+date+'-'+i,text:'Activity '+i,date,time:String(6+i).padStart(2,'0')+':00',durationMins:45,done:i<15}))),
 commitment_meta:{}, recurring_tasks_v2:[], recurring_meta:{}, recurring_exceptions:{}, completions:{},
}))
await page.emulateMedia({reducedMotion:'reduce'})
const drawer = page.getByTestId('fab-more')
const nowButton = page.getByRole('button',{name:'Jump to now',exact:true})
const topButton = page.getByRole('button',{name:'Scroll to top',exact:true})
const backButton = page.getByRole('button',{name:'Back to where you were',exact:true})
const shortcut = page.getByTestId('jump-button')
const scroll = async (delta) => {
  await page.mouse.move(195,420)
  await page.mouse.wheel(0,delta)
}
eq('no shortcut before scrolling',await shortcut.count(),0)
await drawer.tap()
eq('More contains no navigation shortcut',await shortcut.count(),0)
await drawer.tap()
await scroll(600)
await nowButton.waitFor()
eq('scrolling down shows only Jump to now', [await nowButton.count(),await topButton.count()],[1,0])
const triggerBounds = await drawer.boundingBox(), buttonBounds = await nowButton.boundingBox()
eq('one 44px target on the right edge, above More and clear of it',
  buttonBounds.width === 44 && buttonBounds.height === 44 && buttonBounds.x + 44 > 385 && buttonBounds.y + 44 <= triggerBounds.y,true)
eq('visible disc is smaller than tap target',await shortcut.locator('span').evaluate(e=>e.getBoundingClientRect().width),30)
await nowButton.tap()
await page.waitForFunction(() => {const r=document.querySelector('[data-now-nodule]')?.getBoundingClientRect();return !!r && r.top>100 && r.top<innerHeight-120 && window.scrollY>400})
eq('jump centers the now marker',true,true)
await page.waitForTimeout(750)
eq('programmatic jump did not reveal a direction button',await shortcut.count(),0)
await scroll(-180)
await topButton.waitFor()
eq('scrolling up shows only Scroll to top',[await nowButton.count(),await topButton.count()],[0,1])
await drawer.focus()
await page.keyboard.press('Tab')
eq('revealed shortcut is keyboard reachable',await topButton.evaluate(e=>e===document.activeElement),true)
await page.waitForTimeout(1700)
eq('idle timer does not hide keyboard focus',await topButton.isVisible(),true)
await page.keyboard.press('Enter')
await page.waitForFunction(()=>window.scrollY===0)
eq('at the top the same button offers the way back, and keeps the keyboard focus',
   [await shortcut.count(),await backButton.evaluate(e=>e===document.activeElement)],[1,true])
await page.waitForTimeout(750)
await page.locator('[data-daykey="2026-12-12"]').tap()
await page.waitForFunction(()=>document.querySelector('[data-now-nodule]')===null)
await scroll(700)
await nowButton.waitFor()
await page.waitForTimeout(1700)
eq('unused shortcut disappears when scrolling stops',await shortcut.count(),0)
await scroll(240)
await nowButton.waitFor()
await nowButton.tap()
await page.waitForFunction(() => {const r=document.querySelector('[data-now-nodule]')?.getBoundingClientRect();return !!r && r.top>100 && r.top<innerHeight-120 && window.scrollY>400})
eq('Jump to now returns from yesterday and scrolls on today',true,true)
await browser.close(); server.close();
if (fail) process.exit(1)
