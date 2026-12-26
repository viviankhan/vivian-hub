// Insights → Places: the globe, the street map it opens into, the list of places
// and routes under it, and the questions Ask can answer from them. Signed in, on
// a made-up account. Every request is answered here; nothing leaves the machine.
import { chromium } from 'playwright'
import { listAnswer } from './rest.mjs'
import http from 'node:http'
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url)), DIST = mkdtempSync(join(tmpdir(), 'travel-map-')), BASE = '/bloom/', API = 'http://supabase.test'
execFileSync('npx', ['vite', 'build', '--outDir', DIST, '--emptyOutDir', '--logLevel', 'error'], { cwd: REPO, stdio: 'inherit', env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: API, VITE_SUPABASE_ANON_KEY: 'anon-key' } })
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]).slice(BASE.length) || 'index.html', file = normalize(join(DIST, p))
  if (p === '__seed') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>seed</title>') }
  const real = file.startsWith(DIST) && existsSync(file) && extname(file)
  res.writeHead(200, { 'Content-Type': real ? TYPES[extname(file)] || 'application/octet-stream' : 'text/html' }); res.end(readFileSync(real ? file : join(DIST, 'index.html')))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const ORIGIN = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch(process.env.BLOOM_CHROMIUM ? { executablePath: process.env.BLOOM_CHROMIUM } : {})
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const errors = []

const UID = '00000000-0000-4000-8000-0000000000ad', EMAIL = 'fixture@example.com', b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Date.UTC(2030, 0, 1) / 1000
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: EMAIL, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp })}.sig`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user }
const NOW = new Date(2026, 11, 20, 21, 30)
const HOME = [45.3941, -87.8429], LAB = [45.4900, -87.9500], GYM = [45.4300, -87.7300], CABIN = [48.1012, -91.2043]
// Two weeks of a phone checking in: weekdays driven to the lab and back, two
// climbs, and a weekend at a cabin a long way off.
const events = [], ping = (d, h, m, at) => events.push({ id: events.length + 1, task_id: '', kind: 'ping', lat: at[0], lng: at[1], at: new Date(2026, 11, d, h, m).toISOString() })
const sit = (d, a, b, at) => { for (let h = a; h < b; h++) { ping(d, h, 0, at); ping(d, h, 30, at) } }
const go = (d, h, m, a, b, n = 4) => { for (let i = 0; i <= n; i++) ping(d, h, m + i * 5, [a[0] + (b[0] - a[0]) * i / n + (i && i < n ? .004 : 0), a[1] + (b[1] - a[1]) * i / n]) }
for (let d = 7; d <= 20; d++) {
  if (d === 12 || d === 13) { sit(d, 0, 24, CABIN); continue }
  if ([19, 20].includes(d)) { sit(d, 0, d === 20 ? 21 : 24, HOME); continue }
  sit(d, 0, 8, HOME); go(d, 8, 5, HOME, LAB); sit(d, 9, 17, LAB); go(d, 17, 5, LAB, HOME); sit(d, 18, 19, HOME)
  if (d === 8 || d === 15) { go(d, 19, 5, HOME, GYM); sit(d, 20, 21, GYM); go(d, 21, 5, GYM, HOME) } else sit(d, 19, 21, HOME)
  sit(d, 22, 24, HOME)
}
const checkins = [8, 9, 10, 14, 15].flatMap(d => [[12, 2, 3], [22, 4, 4]].map(([h, mood, health]) => ({ id: `c${d}${h}`, date: `2026-12-${String(d).padStart(2, '0')}`, mood, moodFine: mood, health, emotions: [], note: '', photos: [], ts: new Date(2026, 11, d, h, 45).toISOString() })))
const commitments = [8, 15].map(d => ({ id: 'climb' + d, user_id: UID, text: 'Climbing', date: `2026-12-${String(d).padStart(2, '0')}`, time: '20:00:00', duration_mins: 45, cat: 'health', done: true, created_at: '2026-12-01T00:00:00Z' }))
const TILE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#eef0e6" stroke="#d3d8ca"/><path d="M0 90H256M150 0V256M0 210L256 150" stroke="#fff" stroke-width="10"/></svg>'
const open = async (w, h, events) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' }), asked = [], tiles = []
  await ctx.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === ORIGIN) return route.continue()
    if (url.hostname === 'tile.openstreetmap.org') { tiles.push(url.pathname); return route.fulfill({ contentType: 'image/svg+xml', body: TILE }) }
    if (url.origin !== API) return route.abort()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, json = (status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors })
    if (url.pathname === '/auth/v1/user') return json(200, user)
    if (url.pathname === '/auth/v1/token') return json(200, session)
    if (url.pathname === '/rest/v1/place_events') { const by = url.searchParams.getAll('at'); asked.push(by)
      const a = listAnswer(url, req.headers(), events); return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json', ...a.headers }, body: JSON.stringify(a.body) }) }
    if (url.pathname === '/rest/v1/commitments') return json(200, commitments)
    if (url.pathname === '/rest/v1/kv_store' && !(req.headers().accept || '').includes('pgrst.object')) return json(200, [{ user_id: UID, key: 'wellness_checkins', value: checkins }])
    if (url.pathname.startsWith('/rest/v1/')) return (req.headers().accept || '').includes('pgrst.object') ? json(406, { code: 'PGRST116', message: 'no rows' }) : json(200, [])
    return json(404, {})
  })
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.clock.install({ time: NOW }); await p.goto(ORIGIN + BASE + '__seed')
  await p.evaluate(({ session, UID, EMAIL, spot }) => {
    localStorage.setItem('sb-supabase-auth-token', JSON.stringify(session)); localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
    localStorage.setItem('bloom_saved_places', JSON.stringify(spot.map(([name, at]) => ({ id: name, name, lat: at[0], lng: at[1], radius: 150 }))))
    localStorage.setItem('bloom_timeframe', JSON.stringify({ id: 'fortnight' }))
  }, { session, UID, EMAIL, spot: [['Home', HOME], ['Chem Lab', LAB], ['Vertical Gym', GYM], ['Cabin', CABIN]] })
  await p.goto(ORIGIN + BASE); await p.waitForSelector('.nav-btn', { state: 'attached' }); await p.waitForTimeout(2500)
  await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.getByTestId('lv-go-goals').waitFor()
  await p.waitForTimeout(2500)
  return { p, tiles }
}

for (const [w, hh] of [[320, 640], [393, 854]]) {
  const { p, tiles } = await open(w, hh, events)
  p.setDefaultTimeout(6000)
  const pause = (t = 350) => p.waitForTimeout(t), n = (id) => p.getByTestId(id).count(), shot = async (name) => { if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${w}.png` }) }
  const drawn = () => p.evaluate(() => [...document.querySelectorAll('.area-map img')].filter(i => i.complete && i.naturalWidth).length)
  const still = await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  if (still) { ok(`${w}px: set to less motion, the little globe holds still`, await p.getByTestId('lv-places').locator('canvas').getAttribute('data-turn') === null); await p.emulateMedia({ reducedMotion: 'no-preference' }); await p.getByTestId('lv-go-body').click(); await pause(); await p.getByTestId('ins-back').click(); await pause(600) }
  const title = await p.locator('.lv-top').boundingBox()
  const globe = p.getByTestId('lv-places'), g0 = await globe.boundingBox(), turn = () => globe.locator('canvas').evaluate(e => Number(e.dataset.turn)), t0 = await turn()
  await shot('front'); await pause(700)
  ok(`${w}px: a little globe at the top right of Insights, below the title line`, g0.x + g0.width > w - 40 && g0.y >= title.y + title.height && g0.y < 260 && g0.width >= 44, JSON.stringify(g0))
  ok(`${w}px: always turning`, await turn() < t0 - 4, `${t0} ${await turn()}`)
  await p.emulateMedia({ reducedMotion: still ? 'reduce' : null })
  await p.getByTestId('lv-go-goals').click(); await pause(); if (await n('ins-more')) await p.getByTestId('ins-more').click(); await pause()
  ok(`${w}px: and it is no longer under Goals`, await n('ins-view-places') === 0 && await n('ins-view-time') === 1)
  await p.getByTestId('ins-back').click(); await pause()
  await globe.click(); await pause()
  ok(`${w}px: tap it and Places opens`, await n('lv-part-places') === 1)
  await p.getByTestId('globe').waitFor(); await p.getByTestId('globe').evaluate(e => e.scrollIntoView({ block: 'center' })); await pause(1500)
  ok(`${w}px: where you are is marked on it`, await p.locator('.globe-spot.here').count() === 1)
  ok(`${w}px: no map picture is asked for until you open one`, tiles.length === 0)
  ok(`${w}px: a globe, with a glow for each part of the world`, await n('globe-spot') === 1 && /Home/.test(await p.getByTestId('globe').innerText()), await p.getByTestId('globe').innerText())
  await shot('globe')
  await p.getByTestId('globe-map').click(); await pause()
  ok(`${w}px: Map opens the road map of where you are, and Globe comes back`, await n('area-map') === 1 && await p.locator('.area-spot.here').count() === 1 && await drawn() > 1)
  await p.getByTestId('area-back').click(); await pause(1500)
  const g = await p.getByTestId('globe').boundingBox(), hx = async () => (await p.getByTestId('globe-spot').first().boundingBox())?.x, was = await hx()
  await p.mouse.move(g.x + g.width * .3, g.y + 250); await p.mouse.down(); await p.mouse.move(g.x + g.width * .3 + 60, g.y + 250, { steps: 6 }); await p.mouse.up(); await pause()
  ok(`${w}px: it turns under your finger, and opens nothing`, await hx() > was + 15 && await n('area-map') === 0, `${was} ${await hx()}`)
  ok(`${w}px: places, most time first`, (await p.getByTestId('place-row').allInnerTexts()).map(x => x.split('\n')[0]).join() === 'Home,Chem Lab,Cabin,Vertical Gym', (await p.getByTestId('place-row').allInnerTexts()).join('|'))
  await p.getByRole('button', { name: /Open the map around Home/ }).click(); await pause(600)
  ok(`${w}px: tap the glow and it opens into a street map, with a circle for each place there`, await n('area-map') === 1 && await n('area-spot') === 3 && await drawn() > 1, `${await n('area-spot')} ${tiles.length}`)
  ok(`${w}px: every circle is on it`, await p.evaluate(() => { const m = document.querySelector('.area-map').getBoundingClientRect(); return [...document.querySelectorAll('.area-spot i')].every(e => { const r = e.getBoundingClientRect(); return r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom }) }))
  await shot('area')
  // Far enough out, the lab, the gym and home are one spot: the first tap goes in closer.
  for (let i = 0; i < 5; i++) await p.getByRole('button', { name: 'Further out' }).click()
  await pause()
  ok(`${w}px: further out, the cabin is on it too`, await n('area-spot') === 4)
  const apart = () => p.evaluate(() => { const [a, b] = ['Home', 'Chem Lab'].map(n => document.querySelector(`.area-spot[aria-label="${n}"]`).getBoundingClientRect()); return Math.hypot(a.x - b.x, a.y - b.y) }), close = await apart()
  await p.locator('.area-spot[aria-label="Vertical Gym"]').dispatchEvent('click'); await pause()
  ok(`${w}px: circles on top of each other spread out at a tap`, close < 24 && await apart() > 44 && await n('place-about') === 0, `${close} ${await apart()}`)
  await shot('closer')
  await p.locator('.area-spot[aria-label="Chem Lab"]').click(); await pause()
  const about = await p.getByTestId('place-about').innerText()
  ok(`${w}px: tap a circle for what goes with it, beside everywhere else`, /Mood\s+low\s+5 check-ins · elsewhere good/.test(about) && /Body\s+okay\s+5 check-ins · elsewhere good/.test(about), about)
  await shot('place')
  await p.getByTestId('place-row').filter({ hasText: 'Vertical Gym' }).click(); await pause()
  ok(`${w}px: and what you did there`, /Did\s+Climbing ×2/.test(await p.getByTestId('place-about').innerText()), await p.getByTestId('place-about').innerText())
  await p.getByTestId('tr-routes').click(); await pause()
  const routes = (await p.getByTestId('route-row').allInnerTexts()).map(x => x.replace(/\n/g, ' '))
  ok(`${w}px: routes, most trips first, with how you went`, /Home ↔ Chem Lab\s+20 trips/.test(routes[0]) && /20 drives/.test(routes[0]) && /Vertical Gym/.test(routes[1]), routes.join(' | '))
  await p.getByTestId('route-row').first().click(); await pause()
  ok(`${w}px: tap one to see it on the map`, await p.locator('.area-route.on').count() === 1)
  await shot('route')
  ok(`${w}px: it fits`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.getByTestId('area-back').click(); await pause(); ok(`${w}px: and back to the globe`, await n('globe') === 1)
  if (w === 393) {
    await p.getByTestId('lv-search').click().catch(() => p.locator('.lv-top button').last().click()); await pause()
    const ask = async (q) => { await p.getByTestId('study-ask-input').fill(q); await p.getByTestId('study-ask-go').click(); await pause(); return p.getByTestId('study-answer').innerText().catch(() => '') }
    for (const [q, re] of [['Which routes do I drive the most?', /drove most.*Home ↔ Chem Lab, 20 times/], ['Where do I spend the most time?', /most time at Home/], ['Where is my mood lowest?', /mood was lowest at Chem Lab \(low/], ['Where do I go climbing most?', /most often at Vertical Gym \(2 times\)/]]) { const a = await ask(q); ok(`Ask: ${q}`, re.test(a), a) }
    await shot('ask')
  }
  await p.context().close()
}
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close(); rmSync(DIST, { recursive: true, force: true })
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
