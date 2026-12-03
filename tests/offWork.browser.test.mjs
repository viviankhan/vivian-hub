// The Off work card, in a real browser against a stand-in Supabase.
//
// Check-ins say you usually leave work around 5:45. At 6:10 PM Today offers to
// start After Work; tapping it puts an "After Work" block on the day
// from now and lines up Walk Prince and Shower back to back inside it. Sleep
// keeps its own time. Before 5:45 there's no card.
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
const PORT = 4613
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000aa'
const EMAIL = 'her@example.com'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-offwork', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

const WORK = { name: 'Guggenheim Building', lat: 44.0207, lng: -92.4669, radius: 400, autoStart: true }
const HOME = { lat: 44.0486, lng: -92.4924 }
const iso = (d, h, m) => new Date(2026, 10, d, h, m).toISOString()
const isoDec = (d, h, m) => new Date(2026, 11, d, h, m).toISOString()

function seed() {
  const pings = []
  // Mon Nov 23 – Wed Dec 2: arrive 9:00, next check-in elsewhere at 5:45.
  for (const [mo, d] of [[10, 23], [10, 24], [10, 25], [10, 27], [10, 30], [11, 1], [11, 2]]) {
    const mk = (h, m) => new Date(2026, mo, d, h, m).toISOString()
    pings.push({ task_id: null, kind: 'ping', ...WORK, at: mk(9, 0) }, { task_id: null, kind: 'ping', ...HOME, at: mk(17, 45) })
  }
  pings.push({ task_id: null, kind: 'ping', lat: WORK.lat, lng: WORK.lng, at: isoDec(3, 9, 0) })   // today: still at work
  const rec = (id, label, cat, days = []) => ({ id, user_id: UID, type: 'today', label, cat, days, start_date: null, end_date: null, note: null, carry: false })
  return {
    place_events: pings.map(p => ({ task_id: p.task_id, kind: p.kind, lat: p.lat, lng: p.lng, at: p.at })),
    recurring_tasks: [
      rec('r-work', '9:00 AM — Work', 'career', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
      rec('r-walk', '6:30 PM — Walk Prince', 'personal'),
      rec('r-shower', '9:30 PM — Shower', 'health'),
      rec('r-sleep', '10:30 PM — Sleep Tight', 'sleep'),
    ],
    kv_store: [
      { user_id: UID, key: 'recurring_meta', value: {
        'r-work': { block: true, durationMins: 480, location: WORK },
        'r-walk': { routine: 'night', durationMins: 20, freq: 'daily' },
        'r-shower': { routine: 'night', durationMins: 30, freq: 'daily' },
        'r-sleep': { routine: 'night', freq: 'daily' },
      } },
      { user_id: UID, key: 'routine_groups', value: [{ id: 'morning', name: 'Morning routine', tint: '#FBE79E' }, { id: 'night', name: 'After Work', tint: '#BBD5F0' }] },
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

async function openAt(clock) {
  db.tables = seed()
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

console.log('\n— 5:00 PM, before you usually leave —')
let { ctx, page } = await openAt(new Date(2026, 11, 3, 17, 0))
ok('no card yet', await page.getByTestId('off-work').count() === 0)
await ctx.close()

console.log('\n— 6:10 PM, still at work —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 18, 10)))
const card = page.getByTestId('off-work')
ok('the card is offered', await card.count() === 1)
const text = (await card.count()) ? await card.innerText() : ''
ok('it says when you usually leave', /usually leave around 5:45 PM/.test(text), text)
ok('it names what it brings in', /Walk Prince/.test(text) && /Shower/.test(text), text)
ok('sleep isn’t part of it', !/Sleep/.test(text), text)
ok('walk is at its usual 6:30 before tapping', await startOf(page, 'r-walk') === 18 * 60 + 30, await startOf(page, 'r-walk'))
if (await card.count()) await page.getByTestId('off-work-start').click()
await page.waitForTimeout(1200)
ok('the card goes away', await page.getByTestId('off-work').count() === 0)
ok('walk now starts at 6:10', await startOf(page, 'r-walk') === 18 * 60 + 10, await startOf(page, 'r-walk'))
ok('shower follows at 6:30', await startOf(page, 'r-shower') === 18 * 60 + 30, await startOf(page, 'r-shower'))
ok('sleep keeps 10:30', await startOf(page, 'r-sleep') === 22 * 60 + 30, await startOf(page, 'r-sleep'))
const blk = table('commitments').find(c => /^c-night-/.test(c.id))
ok('an After Work block was saved for today', blk && blk.text === 'After Work' && blk.date === '2026-12-03' && blk.time === '18:10' && blk.duration_mins === 50, JSON.stringify(blk))
const meta = table('kv_store').find(r => r.key === 'commitment_meta')?.value || {}
ok('…as a block in the After Work group', blk && meta[blk.id]?.block === true && meta[blk.id]?.routine === 'night', JSON.stringify(blk && meta[blk.id]))
ok('it shows on the timeline', await page.getByText('After Work', { exact: false }).count() > 0)
ok('undo offers to take the whole thing back', await page.getByText(/started After Work/).count() > 0)
if (await page.getByRole('button', { name: 'Undo' }).count()) {
  await page.getByRole('button', { name: 'Undo' }).last().click(); await page.waitForTimeout(1200)
  ok('undo: walk back at 6:30', await startOf(page, 'r-walk') === 18 * 60 + 30, await startOf(page, 'r-walk'))
  ok('undo: the block is gone', !table('commitments').some(c => /^c-night-/.test(c.id)))
  ok('undo: the card is back', await page.getByTestId('off-work').count() === 1)
  await page.getByTestId('off-work-start').click(); await page.waitForTimeout(1200)
}
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true })
console.log('\n— moving After Work to start later —')
await page.locator('button[title="Edit routine"]').first().click(); await page.waitForTimeout(400)
if (await page.getByTestId('routine-start').count() === 0 && await page.getByText('Edit routine', { exact: true }).count()) {
  await page.getByText('Edit routine', { exact: true }).last().click(); await page.waitForTimeout(400)
}
ok('the routine editor shows today\u2019s start', await page.getByTestId('routine-start').count() === 1)
const startInput = page.getByTestId('routine-start').locator('input')
ok('…prefilled with 6:10 PM', /6:10\s*PM/i.test(await startInput.inputValue()), await startInput.inputValue())
await startInput.fill('7:00 PM'); await startInput.blur(); await page.waitForTimeout(200)
await page.getByRole('button', { name: 'Save changes' }).click(); await page.waitForTimeout(1500)
ok('walk moved to 7:00', await startOf(page, 'r-walk') === 19 * 60, await startOf(page, 'r-walk'))
ok('shower kept its spacing: 7:20', await startOf(page, 'r-shower') === 19 * 60 + 20, await startOf(page, 'r-shower'))
ok('sleep kept 10:30', await startOf(page, 'r-sleep') === 22 * 60 + 30, await startOf(page, 'r-sleep'))
const moved = table('commitments').find(c => /^c-night-/.test(c.id))
ok('the After Work block moved to 7:00', moved && moved.time === '19:00', JSON.stringify(moved))
await page.reload(); await page.waitForTimeout(2500)
ok('after a reload: no card (already started today)', await page.getByTestId('off-work').count() === 0)
ok('after a reload: walk still at 7:00', await startOf(page, 'r-walk') === 19 * 60, await startOf(page, 'r-walk'))
await ctx.close()

ok('no page errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
