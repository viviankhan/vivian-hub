// What a tap in the layers sidebar opens, on a phone, signed in against a
// stand-in Supabase: an app icon lists its apps, a long listen comes in lists of
// five songs, a place opens a map to its left, and the night says when.
//
// Builds its own copy of the app (into dist-layertaps/) pointed at the stand-in.
import { openInsights, openView } from './insightsView.mjs'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-layertaps')
const PORT = 4671
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000aa'
const EMAIL = 'her@example.com'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-layertaps', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

const WORK = { name: 'Harborview Building', lat: 45.3936, lng: -87.8486, radius: 400, autoStart: true }
const HOME = { lat: 45.4215, lng: -87.8741 }
const iso = (d, h, m) => new Date(2026, 10, d, h, m).toISOString()
const isoDec = (d, h, m) => new Date(2026, 11, d, h, m).toISOString()

function seed() {
  const pings = []
  // Mon Nov 23 – Wed Dec 2: arrive 9:00, next check-in elsewhere at 5:45.
  for (const [mo, d] of [[10, 23], [10, 24], [10, 25], [10, 27], [10, 30], [11, 1], [11, 2]]) {
    const mk = (h, m) => new Date(2026, mo, d, h, m).toISOString()
    pings.push({ task_id: null, kind: 'ping', ...WORK, at: mk(9, 0) }, { task_id: null, kind: 'ping', ...HOME, at: mk(17, 45) })
  }
  pings.push({ task_id: null, kind: 'ping', lat: WORK.lat, lng: WORK.lng, at: isoDec(3, 9, 0) })   // today: at work
  for (const [i,x] of ['Chrome','Messages','Instagram','Gmail','Spotify','Maps'].entries()) pings.push({task_id:'open:'+x,kind:'signal',at:isoDec(3,13,i*4)},{task_id:'close:'+x,kind:'signal',at:isoDec(3,13,i*4+3)})
  pings.push({task_id:null,kind:'ping',...HOME,at:isoDec(3,6,0)})
  const rec = (id, label, cat, days = []) => ({ id, user_id: UID, type: 'today', label, cat, days, start_date: null, end_date: null, note: null, carry: false })
  return {
    place_events: pings.map(p => ({ task_id: p.task_id, kind: p.kind, lat: p.lat, lng: p.lng, at: p.at })),
    recurring_tasks: [
      rec('r-work', '9:00 AM — Work', 'career', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
      rec('r-afterwork', '5:45 PM — After Work', 'personal', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
      rec('r-walk', '6:30 PM — Walk Prince', 'personal'),
      rec('r-shower', '9:30 PM — Shower', 'health'),
      rec('r-sleep', '10:30 PM — Sleep Tight', 'sleep'),
    ],
    commitments: [
      { id: 'c-stain', user_id: UID, text: 'Stain', date: '2026-12-03', time: '16:40:00', duration_mins: 225, cat: 'career', done: false, created_at: '2026-12-01T00:00:00Z' },
      { id: 'c-dnd', user_id: UID, text: 'DnD', date: '2026-12-03', time: '19:30:00', duration_mins: 120, cat: 'social', done: false, created_at: '2026-12-01T00:00:00Z' },
      { id: 'c-call', user_id: UID, text: 'Call Mom back', date: '2026-12-03', time: '20:00:00', duration_mins: 15, cat: 'personal', done: false, created_at: '2026-12-01T00:00:00Z' },
    ],
    web_sync_sources: [{ profile_id: 'abc123', last_ok: isoDec(3, 16, 20), last_error: null }],
    web_visits: ['nature.com', 'reddit.com', 'nature.com'].map((root, i) => ({ user_id: UID, root, n: 2, device: '', bucket: isoDec(3, 14, i * 5) })),
    kv_store: [
      { user_id: UID, key: 'recurring_meta', value: {
        'r-work': { block: true, durationMins: 480, location: WORK },
        'r-afterwork': { block: true, durationMins: 255, freq: 'weekly' },
        'r-walk': { routine: 'night', durationMins: 20, freq: 'daily' },
        'r-shower': { routine: 'night', durationMins: 30, freq: 'daily' },
        'r-sleep': { routine: 'night', freq: 'daily' },
      } },
      { user_id: UID, key: 'wellness_checkins', value: [[8,5,['gratitude'],4],[10.5,2,['sadness'],2],[12.5,4,['excitement'],4],[14.5,1,['anger'],1.5],[15.8,4,['contentment'],5]].map(([h,mood,emotions,health],i)=>({id:'ci-'+i,date:'2026-12-03',mood,moodFine:mood,health,emotions,note:'',photos:[],ts:new Date(2026,11,3,Math.floor(h),(h%1)*60).toISOString()})) },
      { user_id: UID, key: 'routine_groups', value: [{ id: 'morning', name: 'Morning routine', tint: '#FBE79E' }] },
    ],
  }
}

const db = { tables: {} }
const PK = { kv_store: ['key'], task_completions: ['storage_key'] }
const table = t => (db.tables[t] ||= [])
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.UTC(2030, 0, 1) / 1000)
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: EMAIL, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = { access_token: `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ sub: UID, aud: 'authenticated', role: 'authenticated', email: EMAIL, iat: exp - 3600, exp })}.sig`,
  token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'refresh-1', user }
function filterRows(rows, params) {
  let out = rows
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue
    const m = /^(eq|in|is|not\.is)\.(.*)$/s.exec(v)
    if (!m) continue
    const [, op, raw] = m
    if (op === 'eq') out = out.filter(r => String(r[k]) === raw)
    else if (op === 'in') { const set = raw.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')); out = out.filter(r => set.includes(String(r[k]))) }
    else if (op === 'is') out = out.filter(r => (r[k] ?? null) === (raw === 'null' ? null : raw === 'true'))
    else if (op === 'not.is') out = out.filter(r => (r[k] ?? null) !== null)
  }
  return out
}
function restApi(req, res, url, body) {
  const name = url.pathname.split('/')[3]
  if (name === 'place_events') table(name).forEach((r, i) => { r.id ??= 5000000 + i })   // every real one has a number
  const send = (status, payload) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Range': '*/' + (Array.isArray(payload) ? payload.length : 0) }); res.end(payload === undefined ? '' : JSON.stringify(payload)) }
  const wantsObject = (req.headers.accept || '').includes('vnd.pgrst.object')
  const returns = (req.headers.prefer || '').includes('return=representation')
  const reply = (status, rows) => {
    if (!returns && req.method !== 'GET') return send(status)
    if (wantsObject) return rows.length === 1 ? send(status, rows[0]) : send(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })
    return send(status, rows)
  }
  const rows = table(name)
  const pk = PK[name] || ['id']
  if (req.method === 'GET') return reply(200, filterRows(rows, url.searchParams))
  if (req.method === 'POST') {
    const list = Array.isArray(body) ? body : [body]
    const out = []
    for (const r of list) {
      const i = rows.findIndex(x => pk.every(k => x[k] === r[k]))
      if (i >= 0) { rows[i] = { ...rows[i], ...r }; out.push(rows[i]) } else { rows.push({ ...r }); out.push(r) }
    }
    return reply(201, out)
  }
  if (req.method === 'PATCH') { const hits = filterRows(rows, url.searchParams); hits.forEach(r => Object.assign(r, body)); return reply(200, hits) }
  if (req.method === 'DELETE') { const doomed = new Set(filterRows(rows, url.searchParams)); db.tables[name] = rows.filter(r => !doomed.has(r)); return send(204) }
  send(405, {})
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => {
  const url = new URL(req.url, ORIGIN)
  let raw = ''
  req.on('data', c => { raw += c })
  req.on('end', () => {
    let body = null
    try { body = raw ? JSON.parse(raw) : null } catch {}
    const json = (status, payload) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(payload)) }
    const p = url.pathname
    if (p === '/functions/v1/site-icon') { sitesAsked.push(url.searchParams.get('site')); return json(200, { icon: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#2a7"/></svg>').toString('base64') }) }
    if (p.startsWith('/functions/v1/')) return json(404, {})
    if (p === '/auth/v1/user') return json(200, user)
    if (p === '/auth/v1/token') return json(200, session)
    if (p.startsWith('/auth/v1/')) return json(200, { name: 'GoTrue' })
    if (p.startsWith('/rest/v1/')) return restApi(req, res, url, body)
    if (p.startsWith('/storage/v1/')) return json(200, [])
    if (p === BASE + '__seed') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>seed</title>') }
    if (!p.startsWith(BASE)) { res.writeHead(404); return res.end() }
    const rel = decodeURIComponent(p.slice(BASE.length)) || 'index.html'
    const file = normalize(join(DIST, rel))
    if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(readFileSync(join(DIST, 'index.html'))) }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' })
    res.end(readFileSync(file))
  })
})
await new Promise(r => server.listen(PORT, r))

let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const errors = [], sitesAsked = []

async function openAt(clock) {
  db.tables = seed()
  const ctx = await browser.newContext({ viewport: { width: 393, height: 854 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, serviceWorkers: 'block' })
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await ctx.route('https://tile.openstreetmap.org/**', r => { const [z,x,y]=r.request().url().match(/\d+/g); r.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#eef0e6" stroke="#cdd3c4"/><path d="M0 90H256M150 0V256M0 200L256 150" stroke="#fff" stroke-width="12"/><text x="20" y="60" font-size="15" fill="#777">${z}/${x}/${y}</text></svg>`}) })
  // Apple's search: apps by name (none called Maps), and a cover for each song.
  await ctx.route('https://itunes.apple.com/**', r => {
    const q = new URL(r.request().url()).searchParams, term = q.get('term'), app = q.get('entity') === 'software'
    r.fulfill({ contentType: 'text/javascript', body: `${q.get('callback')}(${JSON.stringify({ results: [{ trackName: term === 'Apple Maps' ? 'Mapster' : app ? term + ' - the app' : term, artworkUrl100: `https://pics.test/${app ? 'app' : 'song'}/${encodeURIComponent(term)}/100x100bb.jpg` }] })})` })
  })
  await ctx.route('https://pics.test/**', r => r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${/app/.test(r.request().url()) ? '#d4502a' : '#7a4bd0'}"/><circle cx="20" cy="20" r="9" fill="#fff"/></svg>` }))
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: clock })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    const ms=(h,m=0)=>new Date(2026,11,3,h,m).getTime()
    localStorage.setItem('bloom_use_local', JSON.stringify([{id:'u1',s:ms(0,30),e:ms(1),app:'Bloom'},{id:'u2',s:ms(7,30),e:ms(7,50),app:'Bloom'}]))
    localStorage.setItem('bloom_music_cache', JSON.stringify(Array.from({length:50},(_,i)=>({at:ms(9,30)+i*210000,track:'Song number '+(i+1),artist:'Artist '+(i%7)}))))
    localStorage.setItem('bloom_day_layers', JSON.stringify({open:true,on:{apps:true,places:true,songs:true}}))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(2500)
  return { ctx, page }
}

const { page } = await openAt(new Date(2026, 11, 3, 16, 30))
page.setDefaultTimeout(5000)
const count = (id) => page.locator(`[data-testid="${id}"]`).count(), pause = () => page.waitForTimeout(300)
const marks = (lane) => page.locator(`[data-testid="lane-${lane}"] .layer-mark`)
const bring = async (l) => { await l.evaluate(e => e.scrollIntoView({ block: 'center' })); await pause() }

const chrome = marks('apps').last(); await bring(chrome); await chrome.locator('.layer-icon').tap(); await pause()
ok('an app icon lists every app its number counts', await count('app-line') === 6 && await chrome.locator('.layer-badge').innerText() === '6', await count('app-line'))
await page.waitForTimeout(10000)   // Apple is asked for one app at a time
const icons = await page.$$eval('[data-testid="app-line"]', l => l.map(e => [e.querySelector('b').innerText, decodeURIComponent(e.querySelector('.app-art')?.src || '')]))
ok('each app shows its own icon', icons.filter(([n]) => n !== 'Maps').every(([n, u]) => u.includes(`/app/${n}/`)), JSON.stringify(icons))
ok('and keeps its letters where the store has none called that', icons.find(([n]) => n === 'Maps')?.[1] === '', JSON.stringify(icons))
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/apps.png' })
await page.locator('[data-testid="app-line"]', { hasText: 'Maps' }).getByTestId('icon-pick').tap(); await page.waitForTimeout(800)
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/choose.png' })
await page.getByTestId('icon-choice').first().tap(); await pause()
ok('tap an icon to choose it yourself, and the list is still there', await count('icon-chooser') === 0 && await count('app-line') === 6 && await page.locator('[data-testid="app-line"]', { hasText: 'Maps' }).locator('.app-art').count() === 1)
ok('the choice is saved with your settings', await page.evaluate(() => /pics\.test/.test(JSON.parse(localStorage.getItem('bloom_icon_picks')).Maps)))
await page.locator('[data-testid="app-sheet"] .rail-log').tap(); await pause()

ok('and only them, with the order they came in folded', await count('app-order') === 0)
ok('there is a clear gap between one song mark and the next', await page.evaluate(() => { const m = [...document.querySelectorAll('[data-testid="lane-songs"] .layer-icon')]; return m.every((e, i) => { const a = e.getBoundingClientRect(); return m.slice(i + 1).every(f => { const b = f.getBoundingClientRect(); return Math.hypot(a.x - b.x, a.y - b.y) >= a.width + 10 }) }) }))
const listen = marks('songs').first(); await bring(listen); await listen.locator('.layer-icon').tap(); await pause()
ok('fifty songs are five marks on the timeline, and a tap lists its ten', await marks('songs').count() === 5 && await count('song-line') === 10, `${await marks('songs').count()} ${await count('song-line')}`)
ok('the times line up', await page.evaluate(() => new Set([...document.querySelectorAll('.song-row .song-what')].map(e => Math.round(e.getBoundingClientRect().left))).size === 1))
await page.locator('[data-testid="song-sheet"] .rail-log').tap(); await pause()

const stay = marks('places').last(); await stay.evaluate(e => e.scrollIntoView({ block: 'end' })); await page.evaluate(() => scrollBy(0, 150)); await pause()
const line = await stay.boundingBox(), x = line.x + line.width / 2, tap = async (a, b) => { await page.touchscreen.tap(a, b); await pause() }
await tap(x, 560)
const card = await page.locator('[data-testid="spot-card"]').boundingBox().catch(() => null)
ok('tap anywhere on a place’s line for its map, left of the line and beside your finger', !!card && card.x >= 0 && card.x + card.width <= line.x && card.y > 100 && card.y < 560 && card.y + card.height > 560 && card.y + card.height < 754, JSON.stringify([card, line]))
ok('it says where, when and how long, with a pin', /Harborview Building\s+9:00.AM – 4:30.PM · 7h 30m/.test(await page.locator('.spot-words').innerText()) && await page.locator('.spot-pin').count() === 1 && await page.locator('.spot-map img').count() > 1, await page.locator('.spot-words').innerText())
ok('in front of everything on the left line', await page.evaluate(() => { const c = document.querySelector('.spot-card'), r = c.getBoundingClientRect(); return [.05, .2, .35, .5, .65, .8, .95].every(y => c.contains(document.elementFromPoint(r.x + 27, r.y + r.height * y))) }))
await page.locator('.spot-words').tap(); await pause()
ok('a tap on the map keeps it', await count('spot-card') === 1)
await tap(x, 600); ok('the line again closes it', await count('spot-card') === 0)
await tap(x, 560); await tap(41, 300)
ok('a tap outside closes it, and presses nothing else', await count('spot-card') === 0 && await page.locator('.rail-overlay, .rail-sheet, .rail-detail, .mind-scrim').count() === 0)

const night = page.locator('.layer-night').first(); await bring(night); await night.tap({ position: { x: 20, y: 6 } }); await pause()
const tip = page.locator('.layer-tip'), tb = await tip.boundingBox().catch(() => null), nb = await night.boundingBox()
ok('the night says when you slept, beside your finger', /Asleep 1:00.AM – 7:30.AM/.test(await tip.innerText().catch(() => '')) && Math.abs(tb.y + tb.height / 2 - (nb.y + 6)) < 16, JSON.stringify([tb, nb]))
// The websites and songs of the day, in Insights.
await openInsights(page); await openView(page, 'state')
await page.locator('[data-testid="mind-card"] .mind-card-head').click(); await pause()
await page.getByTestId('mind-details').click(); await pause()
await page.getByTestId('tile-sites').click(); await page.waitForTimeout(3500)
const rows = await page.$$eval('[data-testid="web-row"]', l => l.map(e => [e.querySelector('b').innerText, e.querySelector('.app-art')?.src.slice(0, 30) || '']))
ok('a site shows its own icon, and one with an app shows the app’s', rows.length === 2 && rows.some(([n, u]) => n === 'nature.com' && u.startsWith('data:image/png')) && rows.some(([n, u]) => n === 'Reddit' && u.startsWith('https://pics.test/app/')), JSON.stringify(rows))
ok('only the site was asked for, once, from Bloom’s server', sitesAsked.join() === 'nature.com', sitesAsked.join())
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/sites.png' })
ok('no errors', errors.length === 0, errors.join(' | '))

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
