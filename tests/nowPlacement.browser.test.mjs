// Where things sit on the day once you get to work, in a real browser against
// a stand-in Supabase.
//
// Work is set for 8:30 and runs on where you are; today you got in at 8:34.
// What's planned inside Work rides along: comps (8:30–9:30), the flow run and
// clock-in all move 4 minutes and stay inside Work. A meeting keeps its time,
// and so does anything you move by hand. Comps used to stay at 8:30, poke out
// ahead of Work, and swallow the whole workday as if it had run over. And
// with a block folded up around "now", the now-line used to skip ahead to the
// next task still showing: tonight's walk.
//
// Builds its own copy of the app (into dist-offwork/) pointed at the stand-in.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-offwork')
const PORT = 4619
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000aa'
const EMAIL = 'her@example.com'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-offwork', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

const WORK = { name: 'Guggenheim Building', lat: 44.0207, lng: -92.4669, radius: 400, autoStart: true }
const isoDec = (d, h, m) => new Date(2026, 11, d, h, m).toISOString()
const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']

function seed({ late = false } = {}) {
  const rec = (id, label, cat, days = []) => ({ id, user_id: UID, type: 'today', label, cat, days, start_date: null, end_date: null, note: null, carry: false })
  const one = (id, text, time, mins) => ({ id, user_id: UID, text, date: '2026-12-03', time, duration_mins: mins, cat: 'career', done: false, created_at: '2026-12-01T00:00:00Z' })
  return {
    place_events: [{ task_id: null, kind: 'ping', lat: WORK.lat, lng: WORK.lng, at: isoDec(3, 8, 34) }],   // today: got to work at 8:34
    recurring_tasks: [
      rec('r-work', '8:30 AM — Work', 'career', WEEKDAYS),
      rec('r-clockin', '9:30 AM — Clock In', 'career', WEEKDAYS),
      rec('r-afterwork', '5:45 PM — After Work', 'personal', WEEKDAYS),
      rec('r-walk', '6:30 PM — Walk Prince', 'personal'),
    ],
    commitments: [one('c-comps', 'Comps', '08:30:00', 60), one('c-flow', 'Run Flow', '09:30:00', 255),
      { ...one('c-meet', 'Lab meeting', '14:00:00', 30), cat: 'meeting' },
      ...(late ? [one('c-sort', 'Sort cells', '14:40:00', 90), { ...one('c-class', 'IMM 5100: Chapter 12b', '15:00:00', 90), cat: 'class' }] : [])],
    kv_store: [
      { user_id: UID, key: 'recurring_meta', value: {
        'r-work': { block: true, durationMins: 510, location: WORK },
        'r-clockin': { durationMins: 5, freq: 'weekly' },
        'r-afterwork': { block: true, durationMins: 255, freq: 'weekly' },
        'r-walk': { durationMins: 20, freq: 'daily' },
      } },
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
  const send = (status, payload) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Range': '0-0/*' }); res.end(payload === undefined ? '' : JSON.stringify(payload)) }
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
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const errors = []

async function openAt(clock, opts) {
  db.tables = seed(opts)
  const ctx = await browser.newContext({ viewport: { width: 430, height: 1400 }, serviceWorkers: 'block' })
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: clock })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL, collapsed, pins }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
    if (collapsed) localStorage.setItem('vivian_collapsed_blocks', JSON.stringify(collapsed))
    if (pins) localStorage.setItem('bloom_ride_pins_2026-12-03', JSON.stringify(pins))
  }, { session, UID, EMAIL, collapsed: opts?.collapsed || null, pins: opts?.pins || null })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(2500)
  return { ctx, page }
}

// Top edge of the now-line's dot, of a task's row, and of a piece of text.
const yOf = async (loc) => { if (!(await loc.count())) return null; const b = await loc.first().boundingBox(); return b ? b.y : null }
const nowY = (page) => yOf(page.locator('[data-now-nodule]'))
const rowY = (page, id) => yOf(page.locator(`[data-task-row="${id}"]`))
const textY = (page, re) => yOf(page.getByText(re))

const startOf = async (page, id) => { const r = page.locator(`[data-task-row="${id}"]`).first(); return (await r.count()) ? Number(await r.getAttribute('data-start-mins')) : null }

console.log('\n— 8:34 AM, just got to work —')
let { ctx, page } = await openAt(new Date(2026, 11, 3, 8, 34))
ok('Work starts when you got there, 8:34', await page.getByText(/8:34 AM\s*[–-]\s*5:04 PM/).count() > 0)
ok('comps rides along: 8:34 – 9:34', await page.getByText(/8:34\s*[–-]\s*9:34 AM/).count() > 0)
ok('comps isn\u2019t left at 8:30', await page.getByText(/8:30\s*[–-]\s*9:30 AM/).count() === 0)
ok('the flow run follows: 9:34 – 1:49', await page.getByText(/9:34 AM\s*[–-]\s*1:49 PM/).count() > 0)
ok('clock in moves to 9:34', await startOf(page, 'r-clockin') === 9 * 60 + 34, await startOf(page, 'r-clockin'))
ok('clock in files under Run Flow, in Work', await page.locator('[data-task-row="r-clockin"]').first().getAttribute('data-in-block') === 'c-flow')
ok('the meeting keeps its time, 2:00', await startOf(page, 'c-meet') === 14 * 60, await startOf(page, 'c-meet'))
ok('tonight\u2019s walk is untouched, 6:30', await startOf(page, 'r-walk') === 18 * 60 + 30, await startOf(page, 'r-walk'))
ok('nothing is flagged as overlapping', await page.getByTestId('block-overlap').count() === 0)
ok('nothing was rewritten: comps is still saved at 8:30', String(table('commitments').find(c => c.id === 'c-comps')?.time).startsWith('08:30'))
ok('one now-line', await page.locator('[data-now-nodule]').count() === 1, await page.locator('[data-now-nodule]').count())
ok('it sits before the flow run', await nowY(page) < await textY(page, /9:34 AM\s*[–-]\s*1:49 PM/), `${await nowY(page)} vs ${await textY(page, /9:34 AM\s*[–-]\s*1:49 PM/)}`)
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-open.png', fullPage: true })
await ctx.close()

console.log('\n— 8:50, in the middle of comps —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 8, 50)))
{
  const t = await page.getByTestId('now-time').first().boundingBox()
  const f = await page.getByRole('button', { name: /Focus Now/ }).first().boundingBox()
  const clear = t && f && (t.y + t.height <= f.y || f.y + f.height <= t.y || t.x + t.width <= f.x || f.x + f.width <= t.x)
  ok('the current time reads in the task\u2019s time line', !!t && /8:50/.test(await page.getByTestId('now-time').first().innerText()))
  ok('it doesn\u2019t sit on top of Focus Now', !!clear, JSON.stringify({ t, f }))
  ok('the dot still marks the spot on the task', await page.locator('[data-now-nodule]').count() === 1)
}
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-current.png', clip: { x: 0, y: 250, width: 430, height: 330 } })
await ctx.close()

console.log('\n— two tasks booked over the same time —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 8, 50), { late: true }))
{
  const noteOf = async (id) => { const n = page.locator(`[data-task-row="${id}"]`).getByTestId('task-overlap'); return (await n.count()) ? (await n.first().innerText()).trim() : '' }
  ok('the sort (2:44–4:14) says it overlaps the class', /IMM 5100.*3:00\s*[–-]\s*4:30 PM/.test(await noteOf('c-sort')), await noteOf('c-sort'))
  ok('the class says it overlaps the sort', /Sort cells.*2:44\s*[–-]\s*4:14 PM/.test(await noteOf('c-class')), await noteOf('c-class'))
  ok('a five-minute clock-in isn\u2019t flagged', await noteOf('r-clockin') === '', await noteOf('r-clockin'))
  if (process.env.SHOT) await page.locator('[data-task-row="c-sort"]').screenshot({ path: process.env.SHOT + '-clash.png' })
}
await ctx.close()

console.log('\n— a time you set yourself stays put —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 8, 34), { pins: ['c-flow'] }))
ok('the flow run you placed stays at 9:30', await page.getByText(/9:30 AM\s*[–-]\s*1:45 PM/).count() > 0)
ok('comps still rides', await page.getByText(/8:34\s*[–-]\s*9:34 AM/).count() > 0)
await ctx.close()

console.log('\n— 9:10, with Work folded up —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 9, 10), { collapsed: { 'r-work': true } }))
ok('Work is one row', await rowY(page, 'r-clockin') === null)
ok('one now-line', await page.locator('[data-now-nodule]').count() === 1, await page.locator('[data-now-nodule]').count())
ok('the now-line sits right under Work\u2019s row', await nowY(page) > await textY(page, /8:34 AM\s*[–-]\s*5:04 PM/))
ok('above After Work', await nowY(page) < await textY(page, /5:45\s*[–-]\s*10:00 PM/), `${await nowY(page)} vs ${await textY(page, /5:45\s*[–-]\s*10:00 PM/)}`)
ok('tonight\u2019s walk doesn\u2019t offer "Start now" (clock in is next, folded away)', await page.locator('[data-task-row="r-walk"]').getByText(/Start now/).count() === 0)
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-folded.png', fullPage: true })
await ctx.close()

ok('no page errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
