// On the bus home, in a real browser against a stand-in Supabase.
//
// Work ends at 5:00. At 5:50 you leave Harborview and your phone shows you
// moving. Bloom asks once, "On your way home?", with tonight planned from when
// you'll be home until you need to be asleep for tomorrow's 5:30 AM flight
// (8 hours, your sleep setting, as there are no nights on record here).
// What doesn't fit starts unticked. Nothing moves until you tap.
//
// Builds its own copy of the app (into dist-busevening/) pointed at the stand-in.
import { openLine, seeLine } from './_offers.mjs'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-busevening')
const PORT = 4617
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000aa'
const EMAIL = 'her@example.com'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-busevening', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

const WORK = { name: 'Harborview Building', lat: 45.3936, lng: -87.8486, radius: 400, autoStart: true }
const HOME = { lat: 45.4215, lng: -87.8741 }
const iso = (d, h, m) => new Date(2026, 10, d, h, m).toISOString()
const isoDec = (d, h, m) => new Date(2026, 11, d, h, m).toISOString()

function seed({ moving = true } = {}) {
  const leftAt = null, bus = false
  const pings = []
  // Mon Nov 23 – Wed Dec 2: arrive 9:00, next check-in elsewhere at 5:45.
  for (const [mo, d] of [[10, 23], [10, 24], [10, 25], [10, 27], [10, 30], [11, 1], [11, 2]]) {
    const mk = (h, m) => new Date(2026, mo, d, h, m).toISOString()
    pings.push({ task_id: null, kind: 'ping', ...WORK, at: mk(9, 0) }, { task_id: null, kind: 'ping', ...HOME, at: mk(17, 45) })
  }
  pings.push({ task_id: null, kind: 'ping', lat: WORK.lat, lng: WORK.lng, at: isoDec(3, 9, 0) })   // today: at work
  if (moving) pings.push(
    { task_id: null, kind: 'ping', lat: WORK.lat, lng: WORK.lng, at: isoDec(3, 17, 50) },                // still at work at 5:50
    { task_id: null, kind: 'ping', lat: 45.4029, lng: -87.8567, at: isoDec(3, 17, 54) },                 // on the road
    { task_id: null, kind: 'ping', lat: 45.4129, lng: -87.8667, at: isoDec(3, 17, 58) })                 // still moving
  const rec = (id, label, cat, days = []) => ({ id, user_id: UID, type: 'today', label, cat, days, start_date: null, end_date: null, note: null, carry: false })
  return {
    place_events: pings.map(p => ({ task_id: p.task_id, kind: p.kind, lat: p.lat, lng: p.lng, at: p.at })),
    recurring_tasks: [
      rec('r-work', '9:00 AM — Work', 'career', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
      rec('r-afterwork', '5:45 PM — After Work', 'personal', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
      rec('r-walk', '6:30 PM — Walk Prince', 'personal'),
      rec('r-shower', '9:30 PM — Shower', 'health'),
      rec('r-sleep', '10:30 PM — Sleep Tight', 'sleep'),
      ...(bus ? [rec('r-bus', '5:45 PM — Bus Ride', 'personal', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'])] : []),
    ],
    commitments: [
      { id: 'c-stain', user_id: UID, text: 'Stain', date: '2026-12-03', time: '16:40:00', duration_mins: 225, cat: 'career', done: false, created_at: '2026-12-01T00:00:00Z' },
      { id: 'c-dnd', user_id: UID, text: 'DnD', date: '2026-12-03', time: '19:30:00', duration_mins: 120, cat: 'social', done: false, created_at: '2026-12-01T00:00:00Z' },
      { id: 'c-call', user_id: UID, text: 'Call Mom back', date: '2026-12-03', time: '20:00:00', duration_mins: 15, cat: 'personal', done: false, created_at: '2026-12-01T00:00:00Z' },
      { id: 'c-kitchen', user_id: UID, text: 'Clean kitchen', date: '2026-12-03', time: '21:00:00', duration_mins: 45, cat: 'personal', done: false, created_at: '2026-12-01T00:00:00Z' },
      { id: 'c-flight', user_id: UID, text: 'Flight to Denver', date: '2026-12-04', time: '05:30:00', duration_mins: 120, cat: 'personal', done: false, created_at: '2026-12-01T00:00:00Z' },
    ],
    kv_store: [
      { user_id: UID, key: 'recurring_meta', value: {
        'r-work': { block: true, durationMins: 480, location: WORK },
        'r-afterwork': { block: true, durationMins: 255, freq: 'weekly' },
        'r-walk': { routine: 'night', durationMins: 20, freq: 'daily' },
        'r-shower': { routine: 'night', durationMins: 30, freq: 'daily' },
        'r-sleep': { routine: 'night', freq: 'daily' },
        'r-bus': { durationMins: 30, freq: 'weekly' },
      } },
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
  const ctx = await browser.newContext({ viewport: { width: 430, height: 1400 }, serviceWorkers: 'block' })
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: clock })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(2500)
  return { ctx, page }
}
const startOf = async (page, id) => { const r = page.locator(`[data-task-row="${id}"]`).first(); return (await r.count()) ? Number(await r.getAttribute('data-start-mins')) : null }
const itemState = (page) => page.getByTestId('bus-evening-item').evaluateAll(els => els.map(e => e.dataset.id + ':' + e.dataset.on))
const dump = async (page) => (await page.getByTestId('bus-evening').count()) ? await page.getByTestId('bus-evening').innerText() : '(no card) ' + JSON.stringify(await page.getByTestId('off-work-item').evaluateAll(els => els.map(e => e.dataset.id)))

console.log('\n— 6:02 PM, on the road home —')
let { ctx, page } = await openAt(new Date(2026, 11, 3, 18, 2))
const callBefore = table('commitments').find(c => c.id === 'c-call')?.time ?? null
const card = page.getByTestId('bus-evening')
ok('the evening’s tasks wait for a tap', await page.getByTestId('bus-evening-item').count() === 0)
await openLine(page, 'bus-evening', 3000)
ok('it asks "On your way home?"', await card.count() === 1 && /On your way home\?/.test(await card.innerText()), await dump(page))
ok('only one card asks (no "Left work?" beside it)', await page.getByTestId('off-work').count() === 0)
ok('it gives the sleep time from tomorrow’s flight', /Asleep by 9:30 PM gives you 8 hours before Flight to Denver/.test(await dump(page)), await dump(page))
ok('it says where the 8 hours came from', /8 hours is your sleep setting/.test(await dump(page)), await dump(page))
const st = await itemState(page)
const kRow = page.locator('[data-task-row="c-kitchen"]').first()
const kInfo = (await kRow.count()) ? await kRow.evaluate(e => ({ start: e.dataset.startMins, block: e.dataset.inBlock, text: e.innerText.slice(0, 80) })) : null
ok('walk, call and shower fit; the kitchen doesn’t and starts unticked',
  JSON.stringify(st) === JSON.stringify(['r-walk:1', 'c-call:1', 'c-kitchen:0', 'r-shower:1']), JSON.stringify(st) + ' kitchen row: ' + JSON.stringify(kInfo) + ' card: ' + (await dump(page)))
ok('friends (DnD) and sleep show as staying', /DnD[\s\S]*stays/.test(await dump(page)) && /Sleep Tight[\s\S]*stays/.test(await dump(page)), await dump(page))
// (While Work ran over, the evening's one-offs already wait off the day: that
// is the earlier step. The card itself changes nothing until the tap.)
const kitchenBefore = JSON.stringify(table('commitments').find(c => c.id === 'c-kitchen'))
ok('nothing has moved before the tap: kitchen still on today, not given a new time',
  table('commitments').find(c => c.id === 'c-kitchen')?.date === '2026-12-03' && [null, '21:00:00'].includes(table('commitments').find(c => c.id === 'c-kitchen')?.time ?? null),
  JSON.stringify(table('commitments').find(c => c.id === 'c-kitchen')))
ok('nothing has moved before the tap: no time changes saved', await page.evaluate(() => localStorage.getItem('vivian_timeshift_2026-12-03')) == null)

await page.getByTestId('bus-evening-start').click(); await page.waitForTimeout(1500)
ok('the card goes away', await page.getByTestId('bus-evening').count() === 0)
ok('and the Left work card doesn’t replace it', await page.getByTestId('off-work').count() === 0)
const home = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_timeshift_2026-12-03') || '{}'))
ok('walk starts when you’re home, 6:15', home['r-walk'] === 18 * 60 + 15, JSON.stringify(home))
ok('the call follows, 6:35', table('commitments').find(c => c.id === 'c-call')?.time?.slice(0, 5) === '18:35', JSON.stringify(table('commitments').find(c => c.id === 'c-call')))
ok('shower after, 6:50, before DnD', home['r-shower'] === 18 * 60 + 50, JSON.stringify(home))
ok('the kitchen went to Saved tasks', table('commitments').find(c => c.id === 'c-kitchen')?.date === null, JSON.stringify(table('commitments').find(c => c.id === 'c-kitchen')))
ok('DnD untouched', table('commitments').find(c => c.id === 'c-dnd')?.time === '19:30:00')
ok('undo offers to take it all back', await page.getByText(/started your evening/).count() > 0)
if (await page.getByRole('button', { name: 'Undo' }).count()) {
  await page.getByRole('button', { name: 'Undo' }).last().click(); await page.waitForTimeout(1500)
  ok('undo: the kitchen is back on today', table('commitments').find(c => c.id === 'c-kitchen')?.date === '2026-12-03')
  ok('undo: the call is back where it was', (table('commitments').find(c => c.id === 'c-call')?.time ?? null) === callBefore, JSON.stringify(table('commitments').find(c => c.id === 'c-call')) + ' before: ' + callBefore)
}
await ctx.close()

console.log('\n— "Not now", then a reload —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 18, 2)))
// Tick the kitchen back on: it lines up after DnD, past bed, as you chose.
await openLine(page, 'bus-evening', 3000)
await page.locator('[data-testid="bus-evening-item"][data-id="c-kitchen"]').click(); await page.waitForTimeout(150)
ok('a tick puts the kitchen back in', (await itemState(page)).includes('c-kitchen:1'), JSON.stringify(await itemState(page)))
await page.getByTestId('bus-evening-not-now').click(); await page.waitForTimeout(600)
ok('the card goes away', await page.getByTestId('bus-evening').count() === 0)
ok('nothing moved', table('commitments').find(c => c.id === 'c-kitchen')?.date === '2026-12-03' && [null, '21:00:00'].includes(table('commitments').find(c => c.id === 'c-kitchen')?.time ?? null)
  && await page.evaluate(() => localStorage.getItem('vivian_timeshift_2026-12-03')) == null, JSON.stringify(table('commitments').find(c => c.id === 'c-kitchen')))
await page.reload(); await page.waitForTimeout(2500)
ok('it asks only once a day', await (await seeLine(page, 'bus-evening')).count() === 0)
await ctx.close()

console.log('\n— 6:02 PM, still at work (no trip) —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 18, 2), { moving: false }))
ok('no bus card', await (await seeLine(page, 'bus-evening')).count() === 0)
await ctx.close()

ok('no page errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
