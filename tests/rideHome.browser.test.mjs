// Home from work, in a real browser against a stand-in Supabase. Her evening
// of Dec 10, as it was at 8:56 PM.
//
// Work was planned 9:10 to 5:00 and never marked done, and no "left work"
// came from her location. She took the 6:15 bus to the lot and drove home:
// her check-ins logged that drive as "Car ride" at 6:36. At 8:10 she walked
// Prince, logged as "Walk". The evening (MCAT reading, the night walk, the
// dinner quiz) was still planned.
//
// Before: Work ran on all evening, so Bloom drew "Bus to the lot" again at
// 9:00 PM, and taking the evening off the day ("still at work") kept
// happening, so the MCAT items went missing. The walk read "Walk".
// Now: the logged ride says she left at 6:15. Nothing is taken off the day,
// the bus stays at 6:15, and the walk is "Walk Prince".
//
// Builds its own copy of the app (into dist-ridehome/) pointed at the stand-in.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-ridehome')
const PORT = Number(process.env.RIDE_HOME_TEST_PORT || 4619)
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'her@example.com'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-ridehome', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

const D = '2026-12-10'
function seed({ ride = true, eveningOnly = false, endedAt = null, eveningMeta = {}, recordedEvening = false } = {}) {
  const c = (id, text, time, mins, cat, done = false) => ({ id, user_id: UID, text, date: D, time: time ? time + ':00' : null, duration_mins: mins, cat, done, created_at: '2026-12-09T00:00:00Z' })
  const rec = (id, label, cat, days = []) => ({ id, user_id: UID, type: 'today', label, cat, days, start_date: null, end_date: null, note: null, carry: false })
  return {
    recurring_tasks: [
      rec('r-walkam', '7:15 AM — Walk Prince', 'personal', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
      rec('r-sleep', '11:45 PM — Sleep Tight', 'sleep'),
      ...(eveningOnly && !recordedEvening ? [rec('r-afterwork', '5:00 PM — After Work', 'personal')] : []),
    ],
    commitments: [
      c('c-work', 'Work', '09:10', 470, 'career'),
      ...(recordedEvening ? [c('c-evening', 'After Work', '17:00', 240, 'personal')] : []),
      ...(!eveningOnly ? [
      c('c-bus2', 'Bus to the lot', '18:15', 25, 'personal'),
      ...(ride ? [c('c-pl-car', 'Car ride', '18:36', 8, '', true)] : []),
      c('c-drh', 'Drive home', '18:40', 10, 'personal'),
      c('c-pl-walk', 'Walk', '20:10', 11, '', true),
      c('c-nwlk', 'Walk Prince + MCAT night walk', '21:00', 30, 'study'),
      c('c-read', 'MCAT reading: Stereochemistry', '21:35', 30, 'study'),
      c('c-dinq', 'Dinner + MCAT dinner quiz', '22:10', 45, 'study'),
      ] : []),
    ],
    kv_store: [
      { user_id: UID, key: 'commitment_meta', value: { 'c-work': { block: true, ...(endedAt ? { endedAt: new Date(2026, 11, 10, ...endedAt).toISOString() } : {}) }, ...(recordedEvening ? { 'c-evening': { block: true, startedAt: new Date(2026, 11, 10, 16, 50).toISOString() } } : {}) } },
      { user_id: UID, key: 'recurring_meta', value: { 'r-walkam': { durationMins: 15, freq: 'weekly' }, 'r-sleep': { routine: 'night', freq: 'daily' }, 'r-afterwork': { block: true, durationMins: 240, freq: 'daily', ...eveningMeta } } },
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
const errors = []

async function openAt(clock, opts, { keep = false } = {}) {
  if (!keep) db.tables = seed(opts)   // keep: a second device on the same account
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(e.stack || String(e)))
  await page.clock.install({ time: clock })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL, manual }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
    if (manual) localStorage.setItem('vivian_timeshift_2026-12-10', JSON.stringify({ 'r-afterwork': manual }))
  }, { session, UID, EMAIL, manual: opts?.manual })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(3500)
  return { ctx, page }
}
const startOf = async (page, id) => { const r = page.locator(`[data-task-row="${id}"]`).first(); return (await r.count()) ? Number(await r.getAttribute('data-start-mins')) : null }
const itemState = (page) => page.getByTestId('bus-evening-item').evaluateAll(els => els.map(e => e.dataset.id + ':' + e.dataset.on))
const dump = async (page) => (await page.getByTestId('bus-evening').count()) ? await page.getByTestId('bus-evening').innerText() : '(no card) ' + JSON.stringify(await page.getByTestId('off-work-item').evaluateAll(els => els.map(e => e.dataset.id)))

const row = (id) => table('commitments').find(c => c.id === id)

console.log('\n— 8:56 PM, home since 6:50, Work never marked done —')
let { ctx, page } = await openAt(new Date(2026, 11, 10, 20, 56))
await page.waitForTimeout(1500)
for (const id of ['c-nwlk', 'c-read', 'c-dinq'])
  ok(`${row(id)?.text} is still on tonight at its time`, row(id)?.date === D && row(id)?.time != null, JSON.stringify(row(id)))
ok('the bus to the lot stays at 6:15, not redrawn after now', await startOf(page, 'c-bus2') === 18 * 60 + 15, String(await startOf(page, 'c-bus2')))
ok('the drive home stays at 6:40', await startOf(page, 'c-drh') === 18 * 60 + 40, String(await startOf(page, 'c-drh')))
ok('the logged walk is named Walk Prince', row('c-pl-walk')?.text === 'Walk Prince', JSON.stringify(row('c-pl-walk')))
ok('the reading row shows on the timeline', await page.locator('[data-task-row="c-read"]').count() > 0)
await ctx.close()

console.log('\n— Same evening with no ride logged: still at work as far as Bloom knows —')
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 20, 56), { ride: false }))
await page.waitForTimeout(1500)
ok('without a ride, the evening waits in Saved tasks as before', row('c-read')?.time == null, JSON.stringify(row('c-read')))
await ctx.close()

console.log('\n— A late-imported ride arrives while the same Timeline is open —')
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 20, 56), { ride:false }))
const imported = seed().commitments.find(c => c.id === 'c-pl-car')
ok('the upcoming evening waits before the late import', row('c-read')?.time == null)
table('commitments').push({ ...imported, created_at:new Date(2026, 11, 10, 20, 57).toISOString() })
await page.clock.fastForward(16000)
await page.evaluate(() => window.dispatchEvent(new Event('focus')))
await page.locator('[data-task-row="c-pl-car"]').first().waitFor({timeout:12000})
ok('the new ride appears at the recorded time after returning to the app', await startOf(page, 'c-pl-car') === 18 * 60 + 36)
const refillDeadline = Date.now() + 7000
while (!row('c-read')?.time && Date.now() < refillDeadline) await new Promise(r => setTimeout(r, 100))
ok('late arrival refills a waiting task that fits, with no duplicate', !!row('c-read')?.time && table('commitments').filter(c => c.id === 'c-read').length === 1)
ok('the automatic late-return fix does not move the actual ride or invent a bus', row('c-pl-car')?.time === '18:36:00' && table('commitments').filter(c => c.done && /^(bus|car) ride$/i.test(c.text)).length === 1)
await ctx.close()

console.log('\n— Late same-day import recalculates the automatic After Work band —')
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 21, 32), { eveningOnly:true }))
ok('the automatic band is waiting before import', await page.getByText(/5:00\s*[–-]\s*9:00 PM/).count() === 0)
table('commitments').push({ ...imported, time:'20:30:00', created_at:new Date(2026, 11, 10, 21, 33).toISOString() })
await page.clock.fastForward(62000)
await page.evaluate(() => window.dispatchEvent(new Event('focus')))
await page.getByText(/8:30\s*[–-]\s*9:00 PM/).first().waitFor({timeout:12000})
ok('the band starts at the late-arriving ride time, not the import time', await page.getByText(/8:30\s*[–-]\s*9:00 PM/).count() > 0)
ok('recalculation preserves the observed ride and original Work plan', row('c-pl-car')?.time === '20:30:00' &&
  row('c-work')?.time === '09:10:00' && table('commitments').length === 2)
await ctx.close()

console.log('\n— Work and After Work alone, no transit or other evening tasks —')
const noTransit = async (test, clock, options) => {
  const { ctx, page } = await openAt(new Date(2026, 11, 10, ...clock), { eveningOnly: true, ...options })
  await test(page)
  ok('no transit commitment fabricated', table('commitments').map(c => c.id).join(',') === (options.recordedEvening ? 'c-work,c-evening' : 'c-work'))
  if (!options.recordedEvening) ok('the planned recurring start is unchanged', table('recurring_tasks').some(t => t.id === 'r-afterwork' && t.label === '5:00 PM — After Work'))
  await ctx.close()
}
await noTransit(async page => {
  ok('the unstarted automatic band waits even when there is nothing else to park', await page.getByText(/5:00\s*[–-]\s*9:00 PM/).count() === 0)
}, [18, 30], {})
await noTransit(async page => {
  ok('a recorded Work end anchors After Work exactly, even 3 minutes later', await page.getByText(/5:03\s*[–-]\s*9:00 PM/).count() > 0)
}, [18, 30], { endedAt: [17, 3] })
await noTransit(async page => {
  ok('fixed After Work remains visible during overrun', await page.getByText(/5:00\s*[–-]\s*9:00 PM/).count() > 0)
}, [18, 30], { eveningMeta: { fixed: true } })
await noTransit(async page => {
  ok('After Work follows a confirmed, later departure without transit', await page.getByText(/6:37\s*[–-]\s*9:00 PM/).count() > 0)
}, [19, 0], { endedAt: [18, 37] })
await noTransit(async page => {
  ok('a manually moved After Work remains at its new time', await page.getByText(/5:15\s*[–-]\s*9:15 PM/).count() > 0)
}, [18, 30], { manual: 17 * 60 + 15, endedAt: [17, 34] })
await noTransit(async page => {
  ok('an observed After Work start is not hidden by automatic waiting', await page.getByText(/4:50\s*[–-]\s*8:50 PM/).count() > 0)
}, [18, 30], { recordedEvening: true })
ok('no page errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
