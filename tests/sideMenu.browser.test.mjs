// The side menu on a phone: what it lists, swiping it in and out, holding a
// page to drag it to the bottom bar, and the way to the pages it left out.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const SHOTS = process.env.SHOTS_DIR
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, r))
const URL_ = `http://localhost:${server.address().port}${BASE}`
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const errors = []

for (const [width, height] of [[320, 568], [402, 874]]) {
  console.log(`\n${width} px`)
  const ctx = await browser.newContext({ viewport:{ width, height }, hasTouch:true, isMobile:true, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers:'block' })
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort())   // nothing leaves the machine
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(URL_, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('recurring_tasks_v2', []); localStorage.setItem('vivian_last_tab', 'calendar')
  })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(300) }
  const cdp = await ctx.newCDPSession(page)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  // Slow unless told otherwise, so only the distance counts.
  const swipe = async (x0, y0, x1, y1, { step = 25, lift = true } = {}) => {
    await touch('touchStart', x0, y0)
    for (let i = 1; i <= 10; i++) { await page.waitForTimeout(step); await touch('touchMove', x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10) }
    if (lift) { await touch('touchEnd'); await page.waitForTimeout(450) }
  }
  const nav = page.locator('.mobile-nav')
  const left = () => nav.evaluate(el => Math.round(el.getBoundingClientRect().left))
  const isOpen = async () => await left() === 0 && await nav.getAttribute('aria-hidden') === 'false'
  const shut = async () => await left() < -200 && await nav.getAttribute('aria-hidden') === 'true'
  const bar = () => page.$$eval('.bottom-nav-label', e => e.map(x => x.textContent))
  const mid = height / 2

  await swipe(10, mid, width * .8, mid)
  ok('a swipe right brings the menu in', await isOpen(), await left())
  const rows = await page.$$eval('.mobile-nav-label', e => e.map(x => x.textContent))
  ok('it lists these pages and no others', JSON.stringify(rows) === JSON.stringify(['Today', 'Calendar', 'Thoughts', 'Wellness', 'Insights', 'Papers', 'MCAT', 'Settings']), JSON.stringify(rows))
  if (SHOTS) await page.screenshot({ path: join(SHOTS, `menu-${width}.png`) })
  await swipe(width * .7, 200, width * .1, 200)
  ok('a swipe left that starts on a page’s row puts it away', await shut(), await left())
  ok('…without opening that page', await page.locator('.bottom-nav-btn.active').innerText().then(t => /Calendar/.test(t)))

  // The touches carry their own times, 20 ms apart, so a busy machine can't slow the flick.
  const t0 = Date.now() / 1000
  for (const [i, x] of [10, 35, 60, 90].entries()) await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', timestamp: t0 + i * .02, touchPoints:[{ x, y: mid }] })
  await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', timestamp: t0 + .08, touchPoints:[] }); await page.waitForTimeout(450)
  ok('a short flick is enough', await isOpen(), await left())
  await swipe(width - 10, mid, width * .4, mid)
  ok('swiping left on the dimmed page puts it away too', await shut(), await left())

  await swipe(10, mid, 60, mid, { step: 60 })
  ok('let go early and slowly, it goes back', await shut(), await left())
  await swipe(20, mid, 60, mid - 150)
  ok('a scroll from the edge is not a swipe', await shut(), await left())
  await swipe(width * .4, mid, width * .95, mid)
  ok('a swipe can start in the middle of the page', await isOpen(), await left())
  await swipe(width * .7, mid, width * .1, mid)
  await touch('touchStart', width * .4, mid); await page.waitForTimeout(400)
  await touch('touchMove', width * .7, mid); await touch('touchMove', width * .9, mid); await touch('touchEnd'); await page.waitForTimeout(450)
  ok('a finger that rests first is a hold, not a swipe', await shut(), await left())
  const fab = await page.locator('.bottom-nav').boundingBox()
  await swipe(30, fab.y + 20, width * .9, fab.y + 20)
  ok('nor does a swipe along the bottom bar open it', await shut(), await left())
  ok('closed, nothing in it can be reached', !await page.locator('.mobile-nav-close').isVisible())

  await swipe(10, mid, 150, mid, { lift: false })
  ok('it follows the finger', Math.abs(await left() + await nav.evaluate(el => el.offsetWidth) - 140) < 4, await left())
  await touch('touchEnd'); await page.waitForTimeout(450)
  if (!await isOpen()) await swipe(10, mid, width * .8, mid)

  // Hold Papers and carry it down to the bar.
  const box = await page.locator('.mobile-nav-item-main', { hasText:'Papers' }).boundingBox()
  await touch('touchStart', box.x + 60, box.y + 20); await page.waitForTimeout(450)
  for (let i = 1; i <= 10; i++) { await touch('touchMove', box.x + 60 - i * 3, box.y + 20 + (height - 30 - box.y - 20) * i / 10); await page.waitForTimeout(16) }
  await touch('touchEnd'); await page.waitForTimeout(450)
  ok('holding a page and dragging it down puts it on the bottom bar', (await bar()).includes('Papers') && (await bar()).length === 4, JSON.stringify(await bar()))
  ok('…and the menu did not slide or open the page', await isOpen() && await page.locator('.bottom-nav-btn.active').innerText().then(t => /Calendar/.test(t)), await left())

  await page.locator('.mobile-nav-item-main', { hasText:'Wellness' }).tap(); await page.waitForTimeout(450)
  ok('a tap still opens a page and closes the menu', await shut() && await page.evaluate(() => localStorage.getItem('vivian_last_tab')) === 'wellness')

  for (const [name, id] of [['Recurring', 'recurring'], ['Events', 'events'], ['Records', 'records']]) {
    await page.getByRole('button', { name:'Settings', exact:true }).first().click()
    if (SHOTS && id === 'recurring') await page.screenshot({ path: join(SHOTS, `more-${width}.png`) })
    await swipe(10, mid, width * .8, mid)
    ok('no swipe through Settings', await shut())
    await page.getByTestId('settings-list').locator('button').filter({ hasText: name }).first().click(); await page.waitForTimeout(300)
    ok(`${name} opens from Settings`, await page.locator('.page-title', { hasText: name }).first().isVisible() && await page.getByTestId('settings-list').count() === 0 && await page.evaluate(() => localStorage.getItem('vivian_last_tab')) === id)
  }

  // What already moves sideways under the finger keeps that touch.
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v)), d = new Date(), key = t => { const x = new Date(t); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}` }
    set('commitments', [{ id:'c-1', text:'Write', date:key(d), time:'12:00', durationMins:120, cat:'', done:false }])
    set('wellness_checkins', Array.from({ length: 12 }, (_, i) => { const t = d.getTime() - i * 86400000; return { id:'w' + i, ts:new Date(t).toISOString(), date:key(t), mood:1 + i % 5, emotions:[] } }))
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(300) }
  const wheel = page.locator('.day-wheel').first(); await wheel.evaluate(el => { el.style.scrollBehavior = 'auto'; el.scrollLeft = 0 }); await page.waitForTimeout(200)
  const wb = await wheel.boundingBox()
  await swipe(width * .2, wb.y + wb.height / 2, width * .9, wb.y + wb.height / 2)
  ok('a swipe on the dates never brings the menu in, even at their start', await shut(), await left())
  const task = page.locator('[data-task-row="c-1"]').first(); await task.scrollIntoViewIfNeeded(); await page.waitForTimeout(300)
  const tb = await task.boundingBox(), ty = Math.min(tb.y + 20, height - 120)
  await touch('touchStart', width * .4, ty); await page.waitForTimeout(600)
  for (let i = 1; i <= 8; i++) { await touch('touchMove', width * .4 + i * width * .06, ty); await page.waitForTimeout(16) }
  await touch('touchEnd'); await page.waitForTimeout(450)
  ok('nor does a task that is held and dragged sideways', await shut(), await left())
  await page.evaluate(() => { localStorage.setItem('vivian_last_tab', 'wellness') }); await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  await page.getByRole('group', { name:'Wellness view' }).or(page.getByRole('tablist', { name:'Wellness view' })).getByText('Past days').first().click(); await page.waitForTimeout(500)
  await page.getByTestId('wl-to-insights').click(); await page.waitForTimeout(900)
  const chart = page.locator('.mc-svg').first()
  ok('the mood chart is there to try', await chart.count() === 1)
  if (await chart.count()) {
    await chart.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); const cb = await chart.boundingBox()
    await swipe(cb.x + cb.width * .2, cb.y + cb.height / 2, cb.x + cb.width * .95, cb.y + cb.height / 2)
    ok('nor does a finger moved along the mood chart', await shut(), await left())
  }
  await ctx.close()
}
ok('no errors', !errors.length, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
