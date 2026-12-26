// The layers bar on the right edge, the lanes it switches on, the cloud's
// weather, and a collapsed block holding the blob where its hours are.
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
await new Promise(r => server.listen(4196, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const ctx = await browser.newContext({ viewport:{width:430,height:1100}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 7, 11, 30) })
// The cover catalogue, as it answers a script-tag request.
await page.route('https://itunes.apple.com/**', route => {
  const u = new URL(route.request().url())
  route.fulfill({ contentType: 'text/javascript', body: `${u.searchParams.get('callback')}(${JSON.stringify({ results: [{ artworkUrl100: 'https://covers.test/' + encodeURIComponent(u.searchParams.get('term')) + '/100x100bb.jpg' }] })})` })
})
await page.route('https://covers.test/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="#c33"/></svg>' }))
await page.goto(`http://localhost:4196${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const at = (h, m = 0) => new Date(2026, 11, 7, h, m).toISOString(), ms = (h, m = 0) => new Date(2026, 11, 7, h, m).getTime()
  set('commitments', [
    { id:'c-w', text:'Work', date:'2026-12-07', time:'09:00', durationMins:240, cat:'', done:false },
    { id:'c-1', text:'Check email', date:'2026-12-07', time:'09:30', durationMins:30, cat:'', done:false },
    { id:'c-2', text:'Thaw', date:'2026-12-07', time:'10:30', durationMins:90, cat:'', done:false },
    { id:'c-3', text:'Lunch', date:'2026-12-07', time:'13:30', durationMins:45, cat:'', done:false },
  ])
  set('commitment_meta', { 'c-w': { block:true, color:'#D9C7EE' } })
  set('recurring_tasks_v2', []); set('recurring_meta', {})
  set('wellness_checkins', [
    { id:'ci-1', date:'2026-12-07', mood:5, moodFine:4.8, health:4.6, emotions:['gratitude'], note:'', photos:[], ts: at(9, 10) },
    { id:'ci-2', date:'2026-12-07', mood:1, moodFine:1.4, health:1.3, emotions:['sadness'], note:'', photos:[], ts: at(11, 0) },
  ])
  localStorage.setItem('bloom_music_cache', JSON.stringify([{ at: ms(9, 40), track:'Speed Drive', artist:'Charli XCX' }, { at: ms(9, 44), track:'360', artist:'Charli XCX' }]))
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
const clearAsks = async () => { for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) } }
await page.waitForTimeout(800); await clearAsks()

console.log('— the bar —')
ok('only its handle shows at first', await page.locator('[data-testid="layer-handle"]').count() === 1 && await page.locator('.layer-btn').count() === 0)
ok('and no layer is drawn', await page.locator('.layer-lane').count() === 0)
ok('the old left lane and the chips are gone', await page.locator('.rail-media').count() === 0 && !/Spotify \d+m|♪ Speed/.test(await page.evaluate(() => document.body.innerText)))
await page.locator('[data-testid="layer-handle"]').click(); await page.waitForTimeout(250)
ok('the handle slides it out: three layers', await page.locator('.layer-btn').count() === 3)
await page.locator('[data-testid="layer-songs"]').click(); await page.waitForTimeout(300)
ok('songs: one stretch for two close songs', await page.locator('[data-testid="lane-songs"] .layer-mark').count() === 1)
await page.locator('[data-testid="lane-songs"] .layer-mark').first().click(); await page.waitForTimeout(200)
ok('tap it for the popup: each song, when, and for how long', await page.locator('[data-testid="song-sheet"]').count() === 1 && await page.locator('[data-testid="song-line"]').count() === 2 && /Speed Drive/.test(await page.locator('[data-testid="song-sheet"]').innerText()) && /min/.test(await page.locator('[data-testid="song-sheet"]').innerText()), await page.locator('[data-testid="song-sheet"]').innerText().catch(() => 'no sheet'))
await page.waitForTimeout(4200)
ok('a song with no cover has one found online', await page.$$eval('[data-testid="song-sheet"] .song-cover img', im => im.map(i => i.src)).then(a => a.length === 2 && a.every(u => /covers\.test\/Charli.*200x200bb\.jpg$/.test(u))), JSON.stringify(await page.$$eval('[data-testid="song-sheet"] .song-cover img', im => im.map(i => i.src))))
await page.locator('[data-testid="song-sheet"] .rail-log').click(); await page.waitForTimeout(200)
// Someone who had the old mood layer switched on keeps that in their saved choice.
await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('bloom_day_layers')); v.on.mood = true; localStorage.setItem('bloom_day_layers', JSON.stringify(v)); window.dispatchEvent(new Event('bloom-day-layers')) }); await page.waitForTimeout(300)
ok('mood has no lane or button in the sidebar, even if they were switched on before', await page.locator('[data-testid="layer-mood"], [data-testid="lane-mood"]').count() === 0 && await page.locator('.layer-lane').count() === 1)
ok('they colour its background, behind the lanes, and take no taps', await page.evaluate(() => { const m = document.querySelector('[data-testid="layer-moods"]'), p = document.querySelector('.layer-panel').getBoundingClientRect(); return !!m && m.querySelectorAll('path').length === 1 && (s => s.length > 3 && +s[0].getAttribute('stop-opacity') < .02 && +s[s.length - 1].getAttribute('stop-opacity') < .02)([...m.querySelectorAll('stop')]) && Math.abs(m.getBoundingClientRect().width - p.width) < 1 && getComputedStyle(m).pointerEvents === 'none' }))
ok('they are on the left line', await page.locator('.rail-mood').count() === 2)
await page.locator('[data-testid="layer-apps"]').click(); await page.waitForTimeout(300)
ok('a layer with nothing recorded says so, once', /nothing recorded for apps/.test(await page.locator('[data-testid="layer-none"]').innerText().catch(() => '')))
ok('the lanes sit inside the tab\'s own panel', await page.evaluate(() => { const p = document.querySelector('[data-testid="layer-panel"]')?.getBoundingClientRect(); return !!p && [...document.querySelectorAll('.layer-mark')].every(m => { const r = m.getBoundingClientRect(); return r.left >= p.left - 1 && r.right <= p.right + 1 }) }))
ok('and no button sits on top of a mark', await page.evaluate(() => { const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; const btns = [...document.querySelectorAll('.layer-btn, .layer-handle')].map(e => e.getBoundingClientRect()); return [...document.querySelectorAll('.layer-mark, .layer-tip')].every(m => { const r = m.getBoundingClientRect(); return btns.every(b => !hit(r, b)) }) }))
await page.locator('[data-testid="layer-handle"]').click(); await page.waitForTimeout(250)
ok('closing the tab clears the day', await page.locator('.layer-btn').count() === 0 && await page.locator('.layer-lane').count() === 0 && await page.locator('[data-testid="layer-panel"]').count() === 0)
await page.locator('[data-testid="layer-handle"]').click(); await page.waitForTimeout(250)
ok('opening it again brings back what was switched on', await page.locator('[data-testid="lane-songs"]').count() === 1)
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(2300); await clearAsks()
ok('and it is remembered', await page.locator('.layer-lane').count() === 1 && await page.locator('[data-testid="lane-songs"]').count() === 1)

console.log('— clouds —')
const clouds = await page.$$eval('.rail-mood svg', e => e.map(x => [x.dataset.cloudWeather, x.dataset.cloudFill]))
ok('a grateful one glimmers, a sad one rains', clouds.some(c => c[0] === 'glimmer') && clouds.some(c => c[0] === 'rain'), JSON.stringify(clouds))
ok('healthy is lighter than sick', (() => { const lum = h => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16); const g = clouds.find(c => c[0] === 'glimmer'), r = clouds.find(c => c[0] === 'rain'); return g && r && lum(g[1]) > lum(r[1]) })(), JSON.stringify(clouds))

console.log('— a collapsed block keeps its hours —')
const where = async () => page.evaluate(() => {
  const mid = (e) => { const r = e?.getBoundingClientRect(); return r ? r.top + r.height / 2 : null }
  const row = [...document.querySelectorAll('[data-time-span]')].find(e => e.dataset.smin === '540' && e.dataset.emin === '780')?.getBoundingClientRect()
  const marks = [...document.querySelectorAll('.rail-mood')].map(mid)
  return row ? { top: Math.round(row.top), bottom: Math.round(row.bottom), marks: marks.map(Math.round), blob: Math.round(mid(document.querySelector('.rail-blob-btn'))), now: Math.round(mid(document.querySelector('[data-now-nodule]'))) } : null
})
if (await page.locator('.layer-btn').count()) { await page.locator('[data-testid="layer-handle"]').click(); await page.waitForTimeout(250) }   // the open tab covers the right edge
await page.locator('button[aria-label="Collapse time block"]').first().click(); await page.waitForTimeout(2600)
const pos = await where()
ok('folded up, the check-ins made inside it stay on its row', !!pos && pos.marks.length === 2 && pos.marks.every(y => y >= pos.top - 20 && y <= pos.bottom + 20), JSON.stringify(pos))
ok('the "now" dot is on the folded Work row, not below it', !!pos && pos.now >= pos.top - 2 && pos.now <= pos.bottom + 2 && await page.locator('[data-testid="now-in-collapsed"]').count() === 1, JSON.stringify(pos))
ok('and the blob stays with the timeline\'s own "now" dot', !!pos && Math.abs(pos.blob - pos.now) <= 20, JSON.stringify(pos))

console.log('— easy to tap —')
await page.evaluate(() => localStorage.setItem('bloom_day_layers', JSON.stringify({ open:true, on:{ songs:true } })))
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500); await clearAsks()
const room = await page.evaluate(() => { const m = document.querySelector('.layer-mark'); m.scrollIntoView({ block:'center' }); const i = m.querySelector('.layer-icon').getBoundingClientRect(), x = i.x + i.width / 2, y = i.y + i.height / 2
  const on = (dx, dy) => m.contains(document.elementFromPoint(x + dx, y + dy)); return { all:[on(0, 0), on(-18, 0), on(18, 0), on(0, -20), on(0, 20)], gap:document.querySelector('.layer-btns').getBoundingClientRect().left - i.right } })
ok('an icon can be tapped a little way off it, on every side', room.all.every(Boolean), JSON.stringify(room))
ok('and it is well clear of the buttons on the right', room.gap >= 24, room.gap)

console.log('— the night —')
await page.evaluate(() => {
  const ms = (h, m = 0) => new Date(2026, 11, 7, h, m).getTime()
  localStorage.setItem('bloom_use_local', JSON.stringify([{ id:'u1', s: ms(0, 30), e: ms(1) }, { id:'u2', s: ms(7, 30), e: ms(7, 50) }]))
  localStorage.setItem('bloom_day_layers', JSON.stringify({ open:true, on:{ songs:true } }))
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(2300); await clearAsks()
const night = page.locator('[data-testid="layer-night"]')
ok('the night is one shading across the sidebar, with no lane or button of its own', await night.count() === 1 && await page.locator('.layer-lane').count() === 1 && await page.locator('.layer-btn').count() === 3
  && await page.evaluate(() => { const w = s => document.querySelector(s).getBoundingClientRect(), n = w('.layer-night'), p = w('.layer-panel'); return Math.abs(n.width - p.width) < 1 && Math.abs(n.left - p.left) < 1 }))
await night.scrollIntoViewIfNeeded()
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/night.png' })
await night.click({ position: { x: 54, y: 10 } }); await page.waitForTimeout(200)
ok('tap it for when you slept', /Asleep 1:00.AM – 7:30.AM · 6h 30m/.test(await page.locator('.layer-tip').innerText().catch(() => '')))
ok('and the moon that was up, which is the one drawn', /Waning crescent moon, \d+% lit/.test(await page.locator('.layer-tip').innerText()) && await page.locator('[data-testid="night-moon"]').getAttribute('data-moon') === 'Waning crescent', await page.locator('.layer-tip').innerText())
ok('what it says is on the screen, with nothing over it', await page.evaluate(() => { const t = document.querySelector('.layer-tip'), r = t.getBoundingClientRect(); return r.left >= 0 && [.03, .1, .2, .5, .9].every(x => [.15, .5, .85].every(y => t.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)))) }))
ok('no meteors on a night without a shower', await page.locator('[data-testid="night-meteors"]').count() === 0)
await page.locator('[data-testid="layer-handle"]').click(); await page.waitForTimeout(250)
ok('closed, there is no shading on the day', await night.count() === 0)

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
