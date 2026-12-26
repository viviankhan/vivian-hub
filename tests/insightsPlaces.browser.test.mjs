// The map's count of days with a place recorded, signed in, from a made-up
// account's own check-ins: four weeks of them, though the rest of Bloom reads two.
// Every request to the stand-in server is answered here; nothing leaves the machine.
import { chromium } from 'playwright'
import { listAnswer } from './rest.mjs'
import http from 'node:http'
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url)), DIST = mkdtempSync(join(tmpdir(), 'insights-places-')), BASE = '/bloom/', API = 'http://supabase.test'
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
const NOW = new Date(2026, 11, 20, 23, 30), spot = { home: [45.3941, -87.8429], work: [45.4263, -87.8751] }
// An hour apart, day and night. `where(d, h)` is a place, or null for no check-in.
const pings = (where) => { const out = []; for (let i = 27; i >= 0; i--) for (let h = 0; h < 24; h++) { const d = new Date(2026, 11, 20 - i, h), at = where(d, h, i); if (at) out.push({ id: out.length + 1, task_id: '', kind: 'ping', lat: spot[at][0], lng: spot[at][1], at: d.toISOString() }) } return out }
const open = async (w, h, events, cut = () => false) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' }), asked = [], saved = []
  await ctx.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === ORIGIN) return route.continue()
    if (url.origin !== API) return route.abort()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, json = (status, body) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors })
    if (url.pathname === '/auth/v1/user') return json(200, user)
    if (url.pathname === '/auth/v1/token') return json(200, session)
    if (url.pathname === '/rest/v1/place_events') { const by = url.searchParams.getAll('at'); asked.push(by)
      if (cut(url)) return json(503, { message: 'busy' })
      const a = listAnswer(url, req.headers(), events); return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json', ...a.headers }, body: JSON.stringify(a.body) }) }
    if (req.method() !== 'GET') saved.push(req.postData() || '')
    if (url.pathname.startsWith('/rest/v1/')) return (req.headers().accept || '').includes('pgrst.object') ? json(406, { code: 'PGRST116', message: 'no rows' }) : json(200, [])
    return json(404, {})
  })
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message))
  await p.clock.install({ time: NOW }); await p.goto(ORIGIN + BASE + '__seed')
  await p.evaluate(({ session, UID, EMAIL, spot }) => {
    localStorage.setItem('sb-supabase-auth-token', JSON.stringify(session)); localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
    localStorage.setItem('bloom_saved_places', JSON.stringify([{ id: 'a', name: 'Home', lat: spot.home[0], lng: spot.home[1], radius: 100 }]))
  }, { session, UID, EMAIL, spot })
  await p.goto(ORIGIN + BASE); await p.waitForSelector('.nav-btn', { state: 'attached' }); await p.waitForTimeout(2500)
  await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.getByTestId('lv-go-goals').waitFor()
  await p.waitForTimeout(2500)
  return { p, asked, saved, says: () => p.getByTestId('lv-go-goals').getAttribute('aria-label'), dots: () => p.locator('.bl-blob.goals .speck').count() }
}
const weekday = (d) => ![0, 6].includes(d.getDay())
for (const [w, h] of [[320, 640], [390, 844], [430, 932]]) {
  // Work isn't a saved place here, so half of every weekday is somewhere with no name.
  const a = await open(w, h, pings((d, hr) => (weekday(d) && hr > 8 && hr < 17 ? 'work' : 'home')))
  ok(`${w}px: hourly check-ins for 28 days are 28 of 28 days`, /28 of 28 days recorded/.test(await a.says()) && await a.dots() === 28, `${await a.says()} ${await a.dots()} ${JSON.stringify(a.asked)}`)
  const page = await a.p.getByTestId('study').evaluate(e => e.outerHTML.replace(/<svg.*?<\/svg>/gs, ''))
  ok(`${w}px: no position is on the page`, !Object.values(spot).flat().some(n => page.includes(String(Math.abs(n)).slice(0, 5))))
  if (process.env.SHOT_DIR) await a.p.screenshot({ path: `${process.env.SHOT_DIR}/places-${w}.png` })
  await a.p.context().close()
}
const g = await open(390, 844, pings((d, hr, i) => ([5, 6, 20].includes(i) ? null : 'home')))
ok('three days with no check-in are three gaps', /25 of 28 days recorded/.test(await g.says()) && await g.dots() === 25, await g.says())
await g.p.context().close()
// Four check-ins an hour: more than one page. The second page never comes.
const many = pings(() => 'home').flatMap(e => [0, 15, 30, 45].map(m => ({ ...e, id: e.id * 100 + m, at: new Date(Date.parse(e.at) + m * 60000).toISOString() }))).filter(e => Date.parse(e.at) < NOW)
const later = (url) => url.searchParams.has('or')
const c = await open(320, 640, many, later), CUT = /^\s*Some records haven’t loaded yet\.\s+Bloom will wait before looking for patterns\.\s*$/
ok('a history that was cut off: Insights says so and names no pattern', await c.p.getByTestId('cut-off').count() > 0 && CUT.test(await c.p.getByTestId('ins-first').innerText()) && !/\d/.test(await c.p.getByTestId('lv-map').innerText()), `${await c.p.getByTestId('ins-first').innerText()} ${await c.p.getByTestId('lv-map').innerText()}`)
ok('and nothing about it is saved to the account', !c.saved.some(x => /"key":"study"/.test(x)), c.saved.filter(x => /study/.test(x))[0])
ok('it fits at 320 px', await c.p.evaluate(() => document.documentElement.scrollWidth <= 320))
if (process.env.SHOT_DIR) await c.p.screenshot({ path: `${process.env.SHOT_DIR}/cut-off-320.png` })
for (const [go, page] of [['lv-go-body', 'ins-body'], ['lv-go-mind', 'ins-mind'], ['lv-go-goals', 'ins-goals'], ['lv-synth', 'ins-links']]) {
  await c.p.getByTestId(go).click()
  const says = await c.p.getByTestId(page).locator('.bl-list').innerText()
  ok(`${page} says so too, and nothing else`, CUT.test(says), says)
  await c.p.getByTestId('ins-back').click(); await c.p.getByTestId('lv-map').waitFor()
}
await c.p.context().close()
const d = await open(390, 844, many)
ok('the same history whole: 28 of 28 days, and no such line', /28 of 28 days recorded/.test(await d.says()) && await d.p.getByTestId('cut-off').count() === 0, await d.says())
await d.p.context().close()
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close(); rmSync(DIST, { recursive: true, force: true })
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
