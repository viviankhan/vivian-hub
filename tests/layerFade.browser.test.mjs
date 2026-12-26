// The empty parts of the layers sidebar fade away where the day is past, and
// the day under them can be seen and tapped. A song shows a cover.
// SHOTS=dir keeps a picture.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png' }
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]).slice(BASE.length) || 'index.html', file = normalize(join(DIST, p))
  const f = existsSync(file) && extname(file) ? file : join(DIST, 'index.html')
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
let fail = 0
const ok = (n, c, x = '') => { if (!c) fail++; console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : x) }
const browser = await chromium.launch()
try {
  const ctx = await browser.newContext({ viewport: { width: 430, height: 930 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date(2026, 11, 7, 20, 0) })
  const svg = (c) => ({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${c}"/><circle cx="20" cy="20" r="9" fill="#fff"/></svg>` })
  await page.route('https://itunes.apple.com/**', route => {
    const q = new URL(route.request().url()).searchParams, app = q.get('entity') === 'software'
    route.fulfill({ contentType: 'text/javascript', body: `${q.get('callback')}(${JSON.stringify({ results: [{ trackName: q.get('term') + (app ? ': the app' : ''), artworkUrl100: `https://pics.test/${app ? 'app' : 'song'}/100x100bb.jpg` }] })})` })
  })
  await page.route('https://pics.test/**', r => r.fulfill(svg(r.request().url().includes('/app/') ? '#d4502a' : '#7a4bd0')))
  await page.route('https://gone.test/**', r => r.fulfill({ status: 404, body: '' }))
  const url = `http://localhost:${server.address().port}${BASE}`
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v)), ms = (h, m = 0) => new Date(2026, 11, 7, h, m).getTime()
    const at = (id, text, time) => ({ id, text, date: '2026-12-07', time, durationMins: 60, cat: '', done: false })
    set('commitments', [at('a', 'Breakfast', '08:30'), at('b', 'Reading for the lab meeting', '11:00'), at('c', 'Lunch', '13:00'), at('d', 'Gel and imaging', '15:00'), at('e', 'Groceries', '17:00'), at('f', 'Call home', '21:00')])
    set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {}); set('wellness_checkins', [])
    set('wellness_mind', { since: Date.now(), rules: { morning: false, goodnight: false, askMissed: false, askCheckins: false, askLateNights: false, askBody: false } })
    localStorage.setItem('bloom_use_local', JSON.stringify([{ id: 'u1', s: ms(0, 30), e: ms(1) }, { id: 'u2', s: ms(8), e: ms(8, 40) }, { id: 'u3', s: ms(18, 30), e: ms(19) }]))
    localStorage.setItem('bloom_music_cache', JSON.stringify([{ at: ms(8, 10), track: 'Speed Drive', artist: 'Charli XCX', cover: 'https://gone.test/x.jpg' }]))
    localStorage.setItem('bloom_day_layers', JSON.stringify({ open: true, on: { apps: true, songs: true } }))
  })
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(300) }
  await page.waitForTimeout(3000)
  const seen = await page.evaluate(() => {
    const p = document.querySelector('.layer-panel'), b = p.getBoundingClientRect(), stops = [...getComputedStyle(p).maskImage.matchAll(/rgba?\(0, 0, 0(?:, ([\d.]+))?\) (\d+)px/g)].map(m => [+m[2], m[1] == null ? 1 : +m[1]])
    const alpha = (y) => { let a = stops[0]; for (const s of stops) { if (s[0] > y) return a[1] + (s[1] - a[1]) * Math.max(0, (y - a[0]) / (s[0] - a[0] || 1)); a = s } return a[1] }
    const mid = (e) => { const r = e.getBoundingClientRect(); return alpha(r.top + r.height / 2 - b.top) }
    const row = (id) => mid(document.querySelector(`[data-task-row="${id}"]`))
    return { stops: stops.length, day: row('d'), later: row('f'), marks: [...document.querySelectorAll('.layer-mark, .layer-night')].map(mid), night: document.querySelectorAll('.layer-night').length }
  })
  ok('where nothing was recorded, the panel is gone', seen.day < .05, JSON.stringify(seen))
  ok('it is solid behind the night and everything recorded', seen.night === 1 && seen.marks.every(a => a > .95), JSON.stringify(seen))
  ok('and for what is still to come', seen.later > .95, JSON.stringify(seen))
  const hit = (id) => page.evaluate((id) => { const e = document.querySelector(`[data-task-row="${id}"]`); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), p = document.querySelector('.layer-panel').getBoundingClientRect(); return !document.elementFromPoint(p.left + 6, r.top + r.height / 2)?.closest('.rail-layers') }, id)
  ok('a tap there reaches the day', await hit('d'))
  ok('a tap on the solid part does not', !await hit('f'))
  ok('Bloom’s own time shows Bloom’s icon', await page.$$eval('[data-testid="lane-apps"] .app-art', i => i.length > 0 && i.every(x => /apple-touch-icon/.test(x.src) && x.naturalWidth > 0)))
  ok('a cover that no longer loads is replaced by one found', await page.$$eval('[data-testid="lane-songs"] img', i => i.map(x => x.src)).then(a => a.length === 1 && /pics\.test\/song/.test(a[0])))
  if (process.env.SHOTS) for (const [n, id] of [['a', 'a'], ['b', 'd'], ['c', 'f']]) { await page.evaluate(id => document.querySelector(`[data-task-row="${id}"]`).scrollIntoView({ block: 'center' }), id); await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/fade-${n}.png` }) }
} finally { await browser.close(); server.close() }
console.log(fail ? `${fail} failed` : 'all passed'); process.exit(fail ? 1 : 0)
