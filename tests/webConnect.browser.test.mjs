// Settings → Connections → Websites, in real Bloom with a stand-in account:
// one key connects it, each device gets one button, and a device that went
// quiet shows even while another is still reporting.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const REPO = fileURLToPath(new URL('..', import.meta.url)), DIST = join(REPO, 'dist-web-connect')
const PORT = 4671, ORIGIN = `http://localhost:${PORT}`, BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab', EMAIL = 'fixture@example.com'
execFileSync('npx', ['vite', 'build', '--outDir', 'dist-web-connect', '--logLevel', 'error'], { cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' } })

const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.UTC(2030, 0, 1) / 1000)
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: EMAIL, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = { access_token: `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ sub: UID, aud: 'authenticated', role: 'authenticated', email: EMAIL, iat: exp - 3600, exp })}.sig`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'refresh-1', user }
const db = { web_sync_sources: [], web_visits: [] }
let asked = [], several = true
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = http.createServer((req, res) => {
  const url = new URL(req.url, ORIGIN), p = url.pathname
  let raw = ''
  req.on('data', c => { raw += c })
  req.on('end', () => {
    const json = (s, b) => { res.writeHead(s, { 'Content-Type': 'application/json', 'Content-Range': '*/0' }); res.end(JSON.stringify(b)) }
    if (p === '/functions/v1/web-connect') {
      const b = JSON.parse(raw); asked.push(b)
      if (b.apiKey === 'wrongkey99') return json(400, { error: 'NextDNS didn’t accept that key.' })
      if (several && !b.profileId) return json(200, { choose: [{ id: 'abc123', name: 'Home' }, { id: 'def456', name: 'Old' }] })
      db.web_sync_sources = [{ profile_id: b.profileId || 'abc123', last_ok: null, last_error: null }]
      return json(200, { profileId: 'abc123', logsOff: false })
    }
    if (p.startsWith('/functions/')) return json(404, {})
    if (p === '/auth/v1/user') return json(200, user)
    if (p === '/auth/v1/token') return json(200, session)
    if (p.startsWith('/auth/')) return json(200, {})
    if (p.startsWith('/rest/v1/')) {
      if (req.method !== 'GET') return json(201, [])
      let rows = [...(db[p.split('/')[3]] || [])]
      for (const [k, v] of url.searchParams) {
        if (v.startsWith('neq.')) rows = rows.filter(r => r[k] !== v.slice(4))
        if (k === 'kind') rows = rows.filter(r => r[k] === v.slice(3))
        if (v.startsWith('like.')) rows = rows.filter(r => r[k].startsWith(v.slice(5).replace(/[%*]$/, '')))
      }
      const by = /^(bucket|at)\.desc/.exec(url.searchParams.get('order') || '')?.[1]; if (by) rows.sort((a, b) => b[by].localeCompare(a[by]))
      if (url.searchParams.get('limit')) rows = rows.slice(0, +url.searchParams.get('limit'))
      return json(200, rows)
    }
    if (p === BASE + '__seed') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html>') }
    if (!p.startsWith(BASE)) { res.writeHead(404); return res.end() }
    const file = normalize(join(DIST, decodeURIComponent(p.slice(BASE.length)) || 'index.html')), there = file.startsWith(DIST) && existsSync(file) && extname(file)
    res.writeHead(200, { 'Content-Type': there ? TYPES[extname(file)] || 'application/octet-stream' : 'text/html' }); res.end(readFileSync(there ? file : join(DIST, 'index.html')))
  })
})
await new Promise(r => server.listen(PORT, r))
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const browser = await chromium.launch()
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15'
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36'
async function open(userAgent, viewport = { width: 1100, height: 900 }) {
  const ctx = await browser.newContext({ userAgent, viewport, serviceWorkers: 'block', deviceScaleFactor: process.env.SHOTS ? 2 : 1 })
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => ok('no page error', false, e.message))
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_saved_places', JSON.stringify([{ id: 'p1', name: 'Home', lat: 44.01, lng: -92.48 }, { id: 'p2', name: 'Gym', lat: 44.03, lng: -92.46 }]))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE); await page.waitForSelector('#root > *'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1200)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(300) }
  await page.locator('button[aria-label="Search"], button[title="Search"]').first().click(); await page.waitForTimeout(500)
  await page.locator('.search-bar input').fill('dns'); await page.waitForTimeout(400)
  await page.locator('[data-testid="search-row"]').first().click(); await page.waitForTimeout(800)
  return { ctx, page, box: page.getByTestId('conn-web') }
}
const shot = async (box, n) => { if (process.env.SHOTS) await box.screenshot({ path: `${process.env.SHOTS}/${n}.png` }) }
try {
  let { ctx, page, box } = await open(MAC)
  ok('not connected: a key is all it asks for', await box.locator('input').count() === 1 && /Not connected/.test(await box.innerText()))
  await shot(box, '1-start')
  ok('on a computer, location says it is set up on the phone', await page.getByTestId('hook-on-phone').isVisible() && !(await page.getByTestId('setup-location').count()) && /No reports yet/.test(await page.getByTestId('hook-location').innerText()))
  await page.getByTestId('dns-key').fill('wrongkey99'); await page.getByTestId('dns-save').click()
  await page.getByText('didn’t accept that key').waitFor(); ok('a wrong key says so', true)
  await page.getByTestId('dns-key').fill('goodkey123'); await page.getByTestId('dns-save').click()
  await page.getByTestId('dns-choose').waitFor()
  await page.getByTestId('dns-choose').getByRole('button', { name: /Home/ }).click()
  await page.getByTestId('web-this').waitFor()
  ok('with several configurations, the one picked is sent', asked.at(-1).profileId === 'abc123' && asked.at(-1).apiKey === 'goodkey123')
  ok('then it says none has reported yet', await page.getByTestId('web-devices-none').isVisible())
  const href = () => page.getByTestId('dns-profile').getAttribute('href')
  ok('a Mac gets one button', /Set up this Mac/.test(await box.innerText()) && (await href()).endsWith('/functions/v1/web-connect?id=abc123&name=Laptop'), await href())
  await page.getByTestId('dns-name').fill('My Mac'); ok('under the name typed', (await href()).endsWith('name=My%20Mac'))
  await ctx.close()

  const H = 3600000, now = Date.now()
  db.web_sync_sources = [{ profile_id: 'abc123', last_ok: new Date(now).toISOString(), last_error: null }]
  db.web_visits = [['Laptop', 0.2], ['Laptop', 3], ['', 5], ['iPhone', 12 * 24]].map(([device, h]) => ({ device, root: 'reddit.com', n: 1, bucket: new Date(now - h * H).toISOString() }))
  db.place_hook_keys = [{ key: 'key123' }]
  db.place_events = [['ping', 'x', 0.3], ['signal', 'open:YouTube', 3], ['signal', 'open:Claude', 5], ['signal', 'open:YouTube', 9], ['signal', 'awake', 1]].map(([kind, task_id, h], id) => ({ id, kind, task_id, lat: 44, lng: -92, at: new Date(now - h * H).toISOString() }))
  ;({ ctx, page, box } = await open(IPHONE, { width: 390, height: 844 }))
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  const rows = await page.getByTestId('web-device').allInnerTexts()
  ok('each device is listed once, with when it was last seen', rows.length === 3 && /Laptop[^]*Seen in the last hour/.test(rows[0]) && /Unnamed device/.test(rows[1]) && /iPhone[^]*[A-Z][a-z]{2} \d/.test(rows[2]), JSON.stringify(rows))
  ok('and the quiet one shows at the top', /No reports from iPhone for 12 days/.test(await page.getByTestId('conn-web-status').innerText()))
  ok('an iPhone gets its own button, with no key asked for again', /Set up this iPhone/.test(await box.innerText()) && !(await page.getByTestId('dns-key').isVisible()))
  ok('nothing runs off the side', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await shot(box, '2-iphone')
  // Location and phone signals, on the phone.
  const place = page.getByTestId('conn-place')
  ok('location and apps each say when they last arrived', /Last report within the hour/.test(await page.getByTestId('hook-location').innerText()) && /Last report 3 h ago/.test(await page.getByTestId('hook-apps').innerText()))
  ok('and which apps report, each once', await page.getByTestId('hook-app-names').innerText() === 'Claude, YouTube')
  const link = await page.getByTestId('owntracks-setup').getAttribute('href')
  const conf = JSON.parse(Buffer.from(link.split('inline=')[1], 'base64').toString())
  ok('one button sets up OwnTracks, saved places and all', link.startsWith('owntracks:///config?inline=') && conf.url === ORIGIN + '/functions/v1/place-hook?k=key123' && conf.waypoints.map(w => w.desc).join() === 'Home,Gym', JSON.stringify(conf))
  ok('an app’s link waits for its name', await page.getByTestId('copy-app').isDisabled())
  await page.getByTestId('app-name').fill('TikTok'); await page.getByTestId('copy-app').click(); await page.getByTestId('copy-app').getByText('Copied').waitFor()
  ok('then it is one link for opening and leaving', /Copied/.test(await page.getByTestId('copy-app').innerText()) && await page.evaluate(() => navigator.clipboard.readText()) === ORIGIN + '/functions/v1/place-hook?k=key123&s=toggle&n=TikTok')
  ok('still nothing off the side', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await shot(place, '4-place'); await ctx.close()

  ;({ ctx, page, box } = await open(WIN))
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByTestId('dns-copy').click(); await page.getByText('Copied').waitFor()
  ok('Windows copies the address for its browser', await page.evaluate(() => navigator.clipboard.readText()) === 'https://dns.nextdns.io/abc123/Laptop')
  await shot(box, '3-windows'); await ctx.close()
} finally { await browser.close(); server.close() }
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
