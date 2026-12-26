// The evening when Work runs late, in a real browser against a stand-in
// Supabase, on a day built like Vivian's Thursday, Dec 10, 2026.
//
// What went wrong that day, each now a check here:
//   - the bus and drive home showed as done while she was still at work
//   - morning things she had done were taken off the day
//   - the bus home was pushed to 9:35 PM, a little more each time Bloom redrew
//   - "Walk Prince" was treated as a way home and kept its alert
//   - the After Work band sat there as an empty box
//   - an alert came for a task that had been taken off the evening
//
// Rules the checks hold Bloom to:
//   1. Before Work's planned end, nothing in the evening moves.
//   2. Still at work after it: every unpinned task after Work leaves the
//      timeline for the After work group in Saved tasks. Pinned tasks (a class,
//      a fixed event, anything with a person) stay. Done tasks stay.
//   3. Nothing before Work's planned end is touched, done or not. Repeating
//      morning tasks stay on the day with their ticks.
//   4. The way home (bus, drive) starts when Work now ends: after the stain,
//      one trip after the other. Opening Bloom again, or on a second device,
//      or letting the clock run, never pushes it further than that.
//   5. Nothing taken off the evening sends an alert.
//   6. Home: the waiting tasks come back in order, as many as fit before bed,
//      around anything pinned.
//
// Builds its own copy of the app (into dist-evening/) pointed at the stand-in.
// Run: node tests/evening.browser.test.mjs   (needs playwright and Chromium)
import { openOffer, offered } from './_offers.mjs'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-evening')
const PORT = 4631
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'her@example.com'
const DAY = '2026-12-10'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-evening', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

const WORK = { lat: 45.3939, lng: -87.8477 }
const HOME = { lat: 45.4215, lng: -87.8741 }
const at = (mo, d, h, m) => new Date(2026, mo, d, h, m).toISOString()
const hm = (h, m) => h * 60 + m

function seed({ homeAt = null } = {}) {
  const pings = []
  // The two weeks before: home at night and in the morning, work through the day.
  for (let d = 26; d <= 30; d++) pings.push({ kind: 'ping', ...HOME, at: at(10, d, 7, 0) }, { kind: 'ping', ...WORK, at: at(10, d, 9, 30) }, { kind: 'ping', ...HOME, at: at(10, d, 18, 30) }, { kind: 'ping', ...HOME, at: at(10, d, 23, 0) })
  for (let d = 1; d <= 9; d++) pings.push({ kind: 'ping', ...HOME, at: at(11, d, 7, 0) }, { kind: 'ping', ...WORK, at: at(11, d, 9, 30) }, { kind: 'ping', ...HOME, at: at(11, d, 18, 30) }, { kind: 'ping', ...HOME, at: at(11, d, 23, 0) })
  pings.push({ kind: 'ping', ...HOME, at: at(11, 10, 7, 0) }, { kind: 'ping', ...WORK, at: at(11, 10, 9, 20) })
  if (homeAt) pings.push({ kind: 'ping', ...HOME, at: at(11, 10, ...homeAt) })
  const rec = (id, label, cat) => ({ id, user_id: UID, type: 'today', label, cat, days: [], start_date: null, end_date: null, note: null, carry: false })
  const c = (id, text, time, dur, cat, extra = {}) => ({ id, user_id: UID, text, date: DAY, time: time + ':00', duration_mins: dur, cat, done: false, person: null, created_at: '2026-12-09T00:00:00Z', ...extra })
  return {
    place_events: pings.map(p => ({ task_id: null, kind: p.kind, lat: p.lat, lng: p.lng, at: p.at })),
    recurring_tasks: [
      rec('r-amwalk', '7:15 AM — Walk Prince', 'personal'),
      rec('r-breakfast', '7:35 AM — Breakfast', 'health'),
      rec('r-afterwork', '5:45 PM — After Work', 'personal'),
      rec('r-piano', '8:30 PM — Piano', 'personal'),
      rec('r-meds', '10:30 PM — Take meds', 'health'),
      rec('r-wind', '11:00 PM — Wind down', 'personal'),
    ],
    commitments: [
      c('c-ann', 'Coffee with Ann Tuma', '09:15', 40, 'social'),
      c('c-work', 'Work', '09:10', 470, 'career'),
      c('c-thaw', 'Thaw', '10:30', 124, 'career'),
      c('c-class', 'IMM 5100: Chapter 13', '14:00', 85, 'class'),
      c('c-stain', 'Stain', '16:15', 120, 'career'),
      c('c-bus', 'Bus to the lot', '17:00', 25, 'personal'),
      c('c-drive', 'Drive home', '17:25', 10, 'personal'),
      c('c-call', 'Call Mom', '17:30', 15, 'personal', { done: true }),
      c('c-mcat', 'MCAT reading: Stereochemistry', '17:45', 30, 'study'),
      c('c-walk', 'Walk Prince + MCAT night walk', '18:15', 30, 'study'),
      c('c-dinner', 'Dinner + MCAT dinner quiz', '18:45', 45, 'study'),
      c('c-imm', 'IMM 5100 prep: Chapter 15', '19:30', 45, 'class'),
    ],
    task_completions: [
      { user_id: UID, storage_key: `${DAY}_r-amwalk`, done: true },
      { user_id: UID, storage_key: `${DAY}_r-breakfast`, done: true },
      { user_id: UID, storage_key: 'c-call', done: true },
    ],
    kv_store: [
      { user_id: UID, key: 'recurring_meta', value: {
        'r-amwalk': { durationMins: 20, freq: 'daily' },
        'r-breakfast': { durationMins: 20, freq: 'daily' },
        'r-afterwork': { block: true, durationMins: 255, freq: 'daily' },
        'r-piano': { durationMins: 30, freq: 'daily' },
        'r-meds': { durationMins: 10, freq: 'daily' },
        'r-wind': { durationMins: 30, freq: 'daily' },
      } },
      { user_id: UID, key: 'commitment_meta', value: {
        'c-work': { block: true },
        'c-ann': { fixed: true },
        'c-class': { fixed: true },
        // Dinner is flexible (her setting), so the first-load guess from "quiz" doesn't pin it.
        'c-dinner': { fixed: false },
      } },
    ],
  }
}

// ── stand-in Supabase (same shape as tests/offWork.browser.test.mjs) ──
const db = { tables: {} }
const PK = { kv_store: ['key'], task_completions: ['storage_key'], scheduled_pushes: ['device_id', 'tag'] }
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
    const m = /^(eq|in|is|not\.is|gt|gte|lt|lte)\.(.*)$/s.exec(v)
    if (!m) continue
    const [, op, raw] = m
    if (op === 'eq') out = out.filter(r => String(r[k]) === raw)
    else if (op === 'in') { const set = raw.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')); out = out.filter(r => set.includes(String(r[k]))) }
    else if (op === 'is') out = out.filter(r => (r[k] ?? null) === (raw === 'null' ? null : raw === 'true'))
    else if (op === 'not.is') out = out.filter(r => (r[k] ?? null) !== null)
    else if (op === 'gt') out = out.filter(r => String(r[k]) > raw)
    else if (op === 'gte') out = out.filter(r => String(r[k]) >= raw)
    else if (op === 'lt') out = out.filter(r => String(r[k]) < raw)
    else if (op === 'lte') out = out.filter(r => String(r[k]) <= raw)
  }
  return out
}
let failInboxWalk = false, inboxWalkAttempts = 0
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
    if (name === 'commitments' && body?.text === 'Inbox test walk') {
      inboxWalkAttempts++
      if (failInboxWalk) { failInboxWalk = false; return send(400, { code: '23514', message: 'Fixture rejected first save' }) }
    }
    const list = Array.isArray(body) ? body : [body]
    const out = []
    for (const r of list) {
      const i = rows.findIndex(x => pk.every(k => x[k] === r[k]))
      if (i >= 0) { rows[i] = { ...rows[i], ...r }; out.push(rows[i]) } else { rows.push({ ...r }); out.push(r) }
    }
    return reply(201, out)
  }
  if ((req.method === 'PATCH' || req.method === 'POST') && name === 'commitments' && process.env.TRACE_TIMES) console.log('  (write)', url.searchParams.toString(), JSON.stringify(body))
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
const failures = []
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; failures.push(n); console.log('  FAIL', n, x) } }
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const errors = []

async function openAt(clock, opts, { keep = false, phone = false } = {}) {
  if (!keep) db.tables = seed(opts || {})
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 430, height: 1600 }, serviceWorkers: 'block' })
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await ctx.addInitScript(() => {
    window.__shown = []
    window.__bloomTrace = true
    const N = function (title) { window.__shown.push(String(title)) }
    N.permission = 'granted'; N.requestPermission = async () => 'granted'
    window.Notification = N
  })
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  // Anything that stops the page from starting is printed, so a failed run says why.
  page.on('console', m => { if (m.type() === 'error' || /\[Bloom\]/.test(m.text())) console.log('  (page says)', m.type(), m.text().slice(0, 300)) })
  page.on('requestfailed', r => console.log('  (request failed)', r.url().slice(0, 200), r.failure()?.errorText))
  page.on('response', r => { if (r.status() >= 400) console.log('  (response)', r.status(), r.url().slice(0, 200)) })
  await page.clock.install({ time: clock })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  if (phone) await page.addInitScript(() => {
    const wake = +new Date(2026, 11, 10, 8, 20)
    if (!localStorage.getItem('bloom_use_local')) localStorage.setItem('bloom_use_local', JSON.stringify([{ id:'inbox-wake', s:wake, e:wake+60000 }]))
  })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(3000)
  return { ctx, page }
}
const startOf = async (page, id) => { const r = page.locator(`[data-task-row="${id}"]`).first(); return (await r.count()) ? Number(await r.getAttribute('data-start-mins')) : null }
const row = id => table('commitments').find(c => c.id === id) || {}
const timeOf = id => { const t = row(id).time; return t ? hhmmToMins(t) : null }
const hhmmToMins = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m }
const meta = () => (table('kv_store').find(r => r.key === 'commitment_meta') || {}).value || {}
const parkedIds = () => Object.entries(meta()).filter(([, v]) => v && v.parked).map(([k]) => k).sort()
const doneKeys = () => table('task_completions').filter(r => r.done).map(r => r.storage_key).sort()
const snapshot = () => JSON.stringify(table('commitments').map(c => [c.id, c.time, c.date, !!c.done]).sort())
const removedToday = () => ((table('kv_store').find(r => r.key === 'day_moves') || {}).value || {})[DAY]?.removed || []
const EVENING = ['c-dinner', 'c-mcat', 'c-walk']
// Wait for writes accepted by the stand-in server, not valid-looking start
// times. A malformed final schedule still reaches the unchanged assertions.
const waitForPersisted = async (description, received) => {
  const until = Date.now() + 8000
  while (!received() && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 50))
  if (!received()) throw new Error(`Timed out waiting for ${description}: ${JSON.stringify({ parked:parkedIds(), times:EVENING.map(id => [id,timeOf(id)]) })}`)
}
const eveningParked = () => JSON.stringify(parkedIds()) === JSON.stringify(EVENING) &&
  EVENING.every(id => timeOf(id) == null)
const eveningRestored = () => parkedIds().length === 0 && EVENING.every(id => timeOf(id) != null)

// A repeating task in the evening (Piano) waits too, as itself: off today
// only, and back when you're home. Meds and Wind down stay.
// The now dot (and the mood blob that rides it) sits at the true time: below
// everything that has ended, above everything still to come, and inside
// whatever is running now.

// The mood blob on the left rail should sit level with the now dot.
async function blobOnDot(page) {
  await page.waitForTimeout(2600)   // the rail re-measures every two seconds
  const dot = page.locator('[data-now-nodule]').first(), blob = page.locator('.rail-blob').first()
  if (!(await blob.count())) return { ok: false, why: 'no blob drawn' }
  if (!(await dot.count())) return { ok: true, why: 'no dot drawn' }
  const d = await dot.boundingBox(), b = await blob.boundingBox()
  if (!d || !b) return { ok: false, why: 'dot or blob not on the page' }
  const off = Math.round((b.y + b.height / 2) - (d.y + d.height / 2))
  return { ok: Math.abs(off) <= 6, why: `blob ${off}px from the dot` }
}
async function nowDotWhere(page, nowMins) {
  const dot = page.locator('[data-now-nodule]').first()
  if (!(await dot.count())) return { ok: true, why: 'no dot drawn (a running row shows now itself)' }
  const d = await dot.boundingBox()
  if (!d) return { ok: true, why: 'dot hidden' }
  const y = d.y + d.height / 2
  const rows = await page.locator('[data-task-row][data-start-mins]').evaluateAll(els => els.map(e => {
    const r = e.getBoundingClientRect()
    // The dot can be drawn inside a row's wrapper, just above its card: the
    // row then starts below the dot.
    const m = e.querySelector('[data-now-nodule]')
    let top = r.top
    if (m) { let k = m; while (k.parentElement && k.parentElement !== e) k = k.parentElement; if (k.parentElement === e) top = k.getBoundingClientRect().bottom }
    return { id: e.dataset.taskRow, start: Number(e.dataset.startMins), top: top + window.scrollY, bottom: r.bottom + window.scrollY }
  }))
  const scrollY = await page.evaluate(() => window.scrollY)
  const yy = y + scrollY
  const bad = []
  for (const r of rows) {
    if (!Number.isFinite(r.start) || r.bottom - r.top < 4) continue
    const c = table('commitments').find(x => x.id === r.id)
    const dur = c ? (c.duration_mins || 0) : 0
    const end = r.start + dur
    if (r.start > nowMins && yy > r.top + 2) bad.push(`dot below ${r.id}, which starts later`)
    if (c && dur && end <= nowMins && yy < r.top) bad.push(`dot above ${r.id}, which has ended`)
    if (c && dur && r.start <= nowMins && nowMins < end && (yy < r.top - 2 || yy > r.bottom + 2)) bad.push(`dot outside ${r.id}, which is running`)
  }
  // On a miss, show the rows around the dot so the cause can be read from the log.
  if (bad.length) {
    const near = rows.filter(r => Math.abs(r.top - yy) < 400).sort((a, b) => a.top - b.top)
    const html = await page.locator('[data-now-nodule]').first().evaluate(el => { let p = el; for (let i = 0; i < 3 && p.parentElement; i++) p = p.parentElement; return (p.className || '') + ' | ' + (el.parentElement?.className || '') })
    bad.push(`dot y=${Math.round(yy)} in ${html}; rows: ` + near.map(r => `${r.id}@${r.start} ${Math.round(r.top)}-${Math.round(r.bottom)}`).join(', '))
  }
  return { ok: bad.length === 0, why: bad.join('; ') }
}

// ── 1. Before Work's planned end ─────────────────────────────────────────
console.log('\n— 4:30 PM, at work, before Work is due to end —')
let { ctx, page } = await openAt(new Date(2026, 11, 10, 16, 30))
if (process.env.DEBUG_EVENING || !(await page.locator('[data-task-row]').count())) {
  console.log('  (what the page shows)', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1500))
  console.log('  (rows)', JSON.stringify(await page.locator('[data-task-row]').evaluateAll(els => els.map(e => [e.dataset.taskRow, e.dataset.startMins]))))
}
ok('nothing is taken off the evening', parkedIds().length === 0, JSON.stringify(parkedIds()))
ok('MCAT reading is on the timeline at 5:45', await startOf(page, 'c-mcat') === hm(17, 45), await startOf(page, 'c-mcat'))
ok('the bus is at 5:00', timeOf('c-bus') === hm(17, 0), row('c-bus').time)
ok('the After Work band is on the day', /after work/i.test(await page.locator('body').innerText()))
await ctx.close()

// ── 2. Still at work after Work's planned end ────────────────────────────
console.log('\n— 5:49 PM, still at work, the stain runs to 6:15 —')
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 17, 49)))
await waitForPersisted('the three After work park writes', eveningParked)
ok('MCAT reading, the walk and dinner wait in Saved tasks', JSON.stringify(parkedIds()) === JSON.stringify(EVENING), JSON.stringify(parkedIds()))
ok('Piano is off the timeline while Work runs over', await startOf(page, 'r-piano') === null, await startOf(page, 'r-piano'))
ok('Piano waits with the time it was planned for, saved with the day', ((table('kv_store').find(r => r.key === 'day_moves') || {}).value || {})[DAY]?.shifts?.['aw:r-piano'] === hm(20, 30), JSON.stringify(((table('kv_store').find(r => r.key === 'day_moves') || {}).value || {})[DAY]))
ok('the repeating Piano itself is untouched', !table('commitments').some(c => /piano/i.test(c.text || '')))
ok('Take meds and Wind down stay on the day', await startOf(page, 'r-meds') === hm(22, 30) && !removedToday().some(k => /r-meds|r-wind/.test(k)), await startOf(page, 'r-meds'))
for (const id of EVENING) {
  ok(`${id} has no time and is off the timeline`, row(id).time == null && await startOf(page, id) === null, `${row(id).time} / ${await startOf(page, id)}`)
  ok(`${id} keeps its planned time to come back to`, !!meta()[id]?.parked?.time, JSON.stringify(meta()[id]))
}
ok('IMM 5100 prep (a class, pinned) stays at 7:30', timeOf('c-imm') === hm(19, 30) && await startOf(page, 'c-imm') === hm(19, 30), row('c-imm').time)
ok('Call Mom (already done) is not touched', timeOf('c-call') === hm(17, 30) && !meta()['c-call']?.parked)
ok('coffee with Ann (fixed, morning) is not touched', timeOf('c-ann') === hm(9, 15))
ok('class at 2:00 is not touched', timeOf('c-class') === hm(14, 0))
ok('the stain is not touched', timeOf('c-stain') === hm(16, 15))
ok('Work keeps its start', timeOf('c-work') === hm(9, 10))
ok('the bus is shown starting when the stain ends, 6:15', await startOf(page, 'c-bus') === hm(18, 15), await startOf(page, 'c-bus'))
ok('the bus keeps its saved time (shown moved, never rewritten)', timeOf('c-bus') === hm(17, 0), row('c-bus').time)
ok('the drive is shown after the bus, 6:40', await startOf(page, 'c-drive') === hm(18, 40), await startOf(page, 'c-drive'))
ok('the drive keeps its saved time', timeOf('c-drive') === hm(17, 25), row('c-drive').time)
ok('morning ticks are all still there', JSON.stringify(doneKeys()) === JSON.stringify(['2026-12-10_r-amwalk', '2026-12-10_r-breakfast', 'c-call']), JSON.stringify(doneKeys()))
ok('only Piano is taken off today', JSON.stringify(removedToday()) === JSON.stringify(['r-piano']), JSON.stringify(removedToday()))
ok('the morning walk is still on the timeline', await startOf(page, 'r-amwalk') === hm(7, 15), await startOf(page, 'r-amwalk'))
ok('the bus and drive are not ticked', !table('task_completions').some(r => /c-bus|c-drive/.test(r.storage_key)))
ok('no empty After Work band', !/after work\s+\d/i.test(await page.locator('body').innerText()))
{ const w = await nowDotWhere(page, hm(17, 49)); ok('the now dot sits at 5:49 on the line', w.ok, w.why) }
{ const w = await blobOnDot(page); ok('the mood blob sits on the now dot at 5:49', w.ok, w.why) }
await page.locator('.today-fab').click().catch(() => {})
await page.waitForTimeout(300)
await page.getByTestId('saved-open').click().catch(() => {})
await page.waitForTimeout(600)
const group = page.getByTestId('saved-after-work')
const groupText = (await group.count()) ? await group.innerText() : ''
ok('Saved tasks shows the After work group with all three',
  /MCAT reading/.test(groupText) && /Walk Prince/.test(groupText) && /Dinner/.test(groupText), groupText.slice(0, 200))

// The clock runs on: nothing creeps.
const before = snapshot()
await page.keyboard.press('Escape').catch(() => {})
await page.clock.runFor(10 * 60 * 1000)
await page.waitForTimeout(1500)
ok('ten minutes later (5:59), nothing has moved again', snapshot() === before, snapshot())
ok('no alert came for a task waiting in Saved tasks', !(await page.evaluate(() => window.__shown)).some(t => /MCAT|Walk Prince|Dinner/.test(t)), JSON.stringify(await page.evaluate(() => window.__shown)))
await page.reload(); await page.waitForTimeout(3000)
ok('after a reload, still nothing moved', snapshot() === before, snapshot())
await ctx.close()

// A second device opening the same account a few minutes later.
const other = await openAt(new Date(2026, 11, 10, 17, 55), null, { keep: true })
ok('a second device changes nothing', snapshot() === before, snapshot())
await other.ctx.close()

// Later still at work: the way home follows, no further than the next five minutes.
console.log('\n— 6:22 PM, still at work after the stain —')
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 18, 22)))
// Wait for the timed row itself, not for the expected minute. The placeholder
// has no start attribute while the fresh work/home evidence is loading.
const commuteStart = async id => {
  const accepted = await page.waitForFunction(taskId => {
    for (const row of document.querySelectorAll('[data-task-row][data-start-mins]')) {
      if (row.getAttribute('data-task-row') !== taskId) continue
      const value = row.getAttribute('data-start-mins')
      if (value?.trim() && Number.isFinite(Number(value))) return { minute:Number(value) }
    }
    return false
  }, id, { timeout:8000 })
  return (await accepted.jsonValue()).minute
}
const lateBus = await commuteStart('c-bus'), lateDrive = await commuteStart('c-drive')
ok('the bus is shown at the next five minutes, 6:25', lateBus === hm(18, 25), lateBus)
ok('and its saved time is untouched', timeOf('c-bus') === hm(17, 0), row('c-bus').time)
ok('the drive is shown after it, 6:50', lateDrive === hm(18, 50), lateDrive)
{ const w = await nowDotWhere(page, hm(18, 22)); ok('the now dot sits at 6:22, just before the bus', w.ok, w.why) }
{ const w = await blobOnDot(page); ok('the mood blob sits on the now dot at 6:22', w.ok, w.why) }
const s622 = snapshot()
await page.clock.runFor(2 * 60 * 1000); await page.waitForTimeout(1200)
await page.reload(); await page.waitForTimeout(3000)
ok('reloading at 6:24 does not push the bus again', snapshot() === s622, snapshot())
await ctx.close()

// On the bus: Work marked done, the bus 6:15 to 6:40, now 6:17.
console.log('\n— 6:17 PM, on the bus (Work marked done) —')
db.tables = seed({})
table('task_completions').push({ user_id: UID, storage_key: 'c-work', done: true })
table('commitments').find(c => c.id === 'c-work').duration_mins = 425
table('commitments').find(c => c.id === 'c-bus').time = '18:15:00'
table('commitments').find(c => c.id === 'c-drive').time = '18:40:00'
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 18, 17), null, { keep: true }))
ok('the bus stays at 6:15 once Work is done', timeOf('c-bus') === hm(18, 15), row('c-bus').time)
{ const w = await nowDotWhere(page, hm(18, 17)); ok('the now dot sits inside the bus at 6:17', w.ok, w.why) }
await ctx.close()

// ── 3. Home ──────────────────────────────────────────────────────────────
console.log('\n— home at 6:50, Bloom opened at 6:55 —')
// First Bloom is open at 5:49 at work (that parks them), then she gets home.
db.tables = seed({})
{
  const p1 = await openAt(new Date(2026, 11, 10, 17, 49), null, { keep: true })
  await waitForPersisted('the persisted parked plan before opening at Home', eveningParked)
  await p1.ctx.close()
  table('place_events').push({ task_id: null, kind: 'ping', ...HOME, at: at(11, 10, 18, 50) })
  ;({ ctx, page } = await openAt(new Date(2026, 11, 10, 18, 55), null, { keep: true }))
}
// The home check-in ends the *display-only* late commute. It does not
// make up an actual commute or modify either saved trip.
const homeBus = await startOf(page, 'c-bus'), homeDrive = await startOf(page, 'c-drive')
ok('the bus is not on the future timeline after the Home check-in', homeBus == null || homeBus === hm(17, 0), homeBus)
ok('Drive home is not on the future timeline after the Home check-in', homeDrive == null || homeDrive === hm(17, 25), homeDrive)
ok('Home leaves the saved commute times unchanged', timeOf('c-bus') === hm(17, 0) && timeOf('c-drive') === hm(17, 25))
await waitForPersisted('the Home restore writes', eveningRestored)
const back = EVENING.map(id => [id, timeOf(id)])
ok('all three are back on the day', back.every(([, m]) => m != null), JSON.stringify(back))
ok('none starts before you got home', back.every(([, m]) => m == null || m >= hm(18, 50)), JSON.stringify(back))
ok('in their usual order: reading, walk, dinner',
  timeOf('c-mcat') != null && timeOf('c-walk') != null && timeOf('c-dinner') != null && timeOf('c-mcat') < timeOf('c-walk') && timeOf('c-walk') < timeOf('c-dinner'), JSON.stringify(back))
const imm = [hm(19, 30), hm(20, 15)]
const lens = { 'c-mcat': 30, 'c-walk': 30, 'c-dinner': 45 }
ok('none overlaps IMM 5100 prep', back.every(([id, m]) => m == null || m + lens[id] <= imm[0] || m >= imm[1]), JSON.stringify(back))
ok('all end before bed (meds at 10:30)', back.every(([id, m]) => m == null || m + lens[id] <= hm(22, 30)), JSON.stringify(back))
{
  const p = await startOf(page, 'r-piano')
  const good = p != null && p >= hm(18, 50) && p + 30 <= hm(22, 30)
  // On a miss, show every Piano row and the day's moves, so the cause can be read from the log.
  const why = good ? '' : JSON.stringify(await page.evaluate(() => ({
    rows: [...document.querySelectorAll('[data-task-row="r-piano"]')].map(e => ({ start: e.getAttribute('data-start-mins'), block: e.getAttribute('data-in-block'), testid: e.getAttribute('data-testid'), html: e.outerHTML.slice(0, 240) })),
    shifts: localStorage.getItem('vivian_timeshift_2026-12-10'), deleted: localStorage.getItem('vivian_deleted_2026-12-10'),
  })))
  ok('Piano is back on the day too, after you got home and before bed', good, String(p) + ' ' + why)
}
ok('nothing is left waiting', parkedIds().length === 0, JSON.stringify(parkedIds()))
ok('IMM 5100 prep still at 7:30', timeOf('c-imm') === hm(19, 30))
await ctx.close()

// ── The blob through a whole day and past midnight ─────────────────────
console.log('\n— the mood blob across the day —')
for (const [h, m] of [[7, 20], [9, 30], [12, 5], [16, 30], [18, 17], [21, 45], [23, 50]]) {
  db.tables = seed({})
  ;({ ctx, page } = await openAt(new Date(2026, 11, 10, h, m)))
  const label = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  { const w = await nowDotWhere(page, hm(h, m)); ok(`the now dot is in its place at ${label}`, w.ok, w.why) }
  { const w = await blobOnDot(page); ok(`the mood blob sits on the now dot at ${label}`, w.ok, w.why) }
  await ctx.close()
}
// Tasks leave the evening while Bloom is open, so the now dot moves. The blob
// moves with it, and is never drawn away from it in between.
db.tables = seed({})
{
  const ctx = await browser.newContext({ viewport: { width: 430, height: 1600 }, serviceWorkers: 'block' }), page = await ctx.newPage()
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  await page.clock.install({ time: new Date(2026, 11, 10, 18, 17) })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE); await page.waitForSelector('.rail-blob')
  await page.evaluate(() => {
    // A frame's own clock and timer: the test's clock has replaced the page's.
    const f = document.createElement('iframe'); f.style.display = 'none'; document.body.append(f)
    const mid = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r?.height ? r.top + r.height / 2 : null }
    window.__blob = { most: 0, dots: [] }
    f.contentWindow.setInterval(() => {
      const d = mid('[data-now-nodule]'), b = mid('.rail-blob'), y = Math.round(d + scrollY)
      if (d == null || b == null) return
      window.__blob.most = Math.max(window.__blob.most, Math.round(Math.abs(b - d)))
      if (window.__blob.dots.at(-1) !== y) window.__blob.dots.push(y)
    }, 16)
  })
  await waitForPersisted('the evening to move', eveningParked); await page.waitForTimeout(2500)
  const seen = await page.evaluate(() => window.__blob)
  ok('the evening moves while Bloom is open, and the now dot with it', seen.dots.length > 1, JSON.stringify(seen))
  ok('the mood blob is never drawn away from the dot while that happens', seen.most <= 6, JSON.stringify(seen))
  await ctx.close()
}
// Left open over midnight: at 12:03 AM it is the new day, and the blob is on its dot.
db.tables = seed({})
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 23, 58)))
await page.clock.runFor(5 * 60 * 1000); await page.waitForTimeout(2000)
{ const w = await blobOnDot(page); ok('left open past midnight, the mood blob sits on the now dot', w.ok, w.why) }
await ctx.close()
db.tables = seed({})
;({ ctx, page } = await openAt(new Date(2026, 11, 11, 0, 30)))
{ const w = await blobOnDot(page); ok('opened at 12:30 AM, the mood blob sits on the now dot', w.ok, w.why) }
await ctx.close()

// Arriving at 9:20 and answering at 10:15 are different moments.
console.log('\n— a late arrival prompts about the arrival, not right now —')
db.tables = seed({})
meta()['c-work'].location = { name: 'Work', ...WORK, radius: 120 }
table('kv_store').push({ user_id: UID, key: 'wellness_mind', value: {
  since: new Date(2026, 11, 10, 0, 0).getTime(),
  rules: { morning: false, askLateNights: false, askMissed: false, askLate: true, lateGraceMins: 5,
    askApps: false, askBody: false, askCheckins: false, care: false, goodnight: false },
} })
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 10, 15), {}, { keep: true }))
const late = page.getByTestId('late-sheet')
await openOffer(page, 'late'); await late.waitFor({ timeout: 7000 })
ok('late-arrival check-in defaults to the event', await late.getByRole('button', { name: 'About this event' }).getAttribute('aria-pressed') === 'true')
await late.getByTestId('moment-details').click()
await late.getByTestId('mood-2').click()
ok('save says event check-in', await late.getByRole('button', { name: 'Save event check-in' }).isEnabled())
await late.getByRole('button', { name: 'Right now' }).click()
await late.getByTestId('mood-5').click()
await late.getByTestId('feeling-save').click()
const savedMoods = () => table('kv_store').find(r => r.key === 'wellness_checkins')?.value || []
for (let i = 0; i < 30 && savedMoods().length < 2; i++) await page.waitForTimeout(100)
const eventMoods = savedMoods()
ok('the arrival response is stored at 9:20 with the event label', eventMoods.some(c =>
  c.mood === 2 && c.via === 'late' && c.about === '10 min late to Work' && c.retrospective === true && c.ts === at(11, 10, 9, 20)),
  JSON.stringify(eventMoods))
ok('only the explicitly chosen current mood is logged at 10:15, without the event label', eventMoods.some(c =>
  c.mood === 5 && c.via === 'check-in' && !c.about && !c.retrospective && new Date(c.ts).getHours() === 10 && new Date(c.ts).getMinutes() === 15),
  JSON.stringify(eventMoods))
await page.reload()
await page.waitForTimeout(2500)
ok('the late arrival is not asked again after reload', !(await late.isVisible()))
await ctx.close()

console.log('\n— Inbox keeps a cut walk until its new time saves —')
db.tables = {
  place_events: [], task_completions: [],
  commitments: [{ id:'inbox-fixed', user_id:UID, text:'Fixed appointment', date:DAY, time:'08:30:00', duration_mins:60, cat:'', done:false }],
  recurring_tasks: [{ id:'inbox-walk', user_id:UID, type:'today', label:'7:15 AM — Inbox test walk', cat:'', days:[], start_date:'2026-11-01', end_date:null }],
  kv_store: [
    { user_id:UID, key:'commitment_meta', value:{'inbox-fixed':{fixed:true}} },
    { user_id:UID, key:'recurring_meta', value:{'inbox-walk':{freq:'daily', durationMins:30}} },
    { user_id:UID, key:'wellness_mind', value:{since:1, rules:{morning:false, askLateNights:false, askMissed:false, askLate:false, askApps:false, askBody:false, askCheckins:false, care:false, goodnight:false}} },
  ],
}
failInboxWalk = true; inboxWalkAttempts = 0
;({ ctx, page } = await openAt(new Date(2026, 11, 10, 8, 26), {}, { keep:true, phone:true }))
const savedWalk = page.getByTestId('saved-row').filter({hasText:'Inbox test walk'})
const openSavedInbox = async () => {
  await page.locator('.today-fab').click()
  await page.getByTestId('saved-open').click()
  if (await page.getByTestId('saved-inbox-chip').count()) await page.getByTestId('saved-inbox-chip').click()
}
const dismissKey = 'bloom_off_dismissed_' + DAY
const destinations = () => table('commitments').filter(r => r.text === 'Inbox test walk')
await openSavedInbox()
await savedWalk.click({timeout:7000})
const scheduler = page.getByRole('dialog', {name:'Edit task', exact:true})
const startInput = scheduler.getByRole('textbox', {name:'Start time'})
const addTime = async () => { await scheduler.getByText(/no start time/).click(); await startInput.fill('11:30') }
await addTime()
const scheduleWalk = scheduler.getByRole('button', {name:'Add to day', exact:true})
await scheduleWalk.click()
await scheduler.getByRole('alert').waitFor({timeout:7000})
ok('failed save keeps the typed start, sheet, and original occurrence', /11:30/.test(await startInput.inputValue()) &&
  !((await page.evaluate(k => localStorage.getItem(k), dismissKey)) || '').includes('inbox-walk') && destinations().length === 0)
await scheduler.getByRole('button', {name:'Close', exact:true}).click()
ok('the original Inbox row remains visible after a rejected save', await savedWalk.isVisible())
await savedWalk.click()
await addTime()
await scheduleWalk.click()
await scheduler.waitFor({state:'hidden',timeout:7000})
ok('the successful save creates only one destination after exactly two attempts', destinations().length === 1 &&
  destinations()[0].time.slice(0,5) === '11:30' && !destinations()[0].done && inboxWalkAttempts === 2)
await page.reload(); await page.waitForTimeout(2500)
await openSavedInbox()
ok('reload keeps exactly one destination and does not bring back the cut Inbox row', destinations().length === 1 && await savedWalk.count() === 0)
ok('the fixed appointment and completion history were untouched', table('commitments').find(r => r.id === 'inbox-fixed').time === '08:30:00' && table('task_completions').length === 0)
await ctx.close()

// ── A dose's time, on two devices (ChatGPT, comms #58) ─────────────────────
console.log('\n— when a dose was taken, on a second device —')
{
db.tables = seed({})
const kv = (key) => table('kv_store').find(r => r.key === key)?.value
table('kv_store').push({ user_id: UID, key: 'med_tasks', value: { 'r-meds': true } })
const night = new Date(2026, 11, 10, 23, 5)
const tickOf = (id) => table('task_completions').find(r => r.storage_key === id)?.done
const until = async (test) => { for (let i = 0; i < 40 && !test(); i++) await new Promise(r => setTimeout(r, 200)); return !!test() }
const one = await openAt(night, {}, { keep: true })
// Yesterday's dose comes first; it is left for later so today's is the one on screen.
for (let i = 0; i < 3 && /yesterday/.test(await one.page.getByTestId('med-due').innerText().catch(() => '')); i++) { await one.page.getByTestId('med-later').click(); await one.page.waitForTimeout(300) }
await one.page.getByTestId('med-took').click()
ok('Taken reaches the cloud on its own, with no time', await until(() => tickOf('2026-12-10_r-meds') === true) && !kv('day_notes')?.['2026-12-10_r-meds']?.takenAt)
await one.page.getByTestId('dose-earlier').click(); await one.page.getByTestId('dose-when').fill('2026-12-10T22:40'); await one.page.getByTestId('dose-save').click()
ok('then the time you gave', await until(() => kv('day_notes')?.['2026-12-10_r-meds']?.takenAt === new Date(2026, 11, 10, 22, 40).toISOString()))
await one.ctx.close()
const two = await openAt(night, {}, { keep: true })
const openDose = async (page) => { await page.locator('[data-task-row="r-meds"]').first().getByText('Take meds', { exact: true }).click(); await page.waitForTimeout(700) }
await openDose(two.page)
ok('the other device shows the same time', /Taken at 10:40 PM/.test(await two.page.getByTestId('dose-taken').innerText().catch(() => '')))
await two.page.reload(); await two.page.waitForTimeout(2500)
await two.page.locator('[data-task-row="r-meds"]').first().getByTestId('task-check').click()
ok('un-ticked there: the cloud has neither the tick nor the time', await until(() => tickOf('2026-12-10_r-meds') === false && !kv('day_notes')?.['2026-12-10_r-meds']?.takenAt))
await two.ctx.close()
const back = await openAt(night, {}, { keep: true })
await openDose(back.page)
ok('and the first one says nothing about taking it', await back.page.getByTestId('dose-taken').count() === 0)
await back.ctx.close()
}

ok('no page errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) console.log('Failed:\n - ' + failures.join('\n - '))
process.exit(fail ? 1 : 0)
