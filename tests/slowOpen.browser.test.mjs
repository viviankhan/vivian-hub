// How long Bloom takes to open when the server is slow to answer, with a copy of
// everything already on the device. (Vivian, 2026-12-25: "Long ass loading".)
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-slow-open')
const PORT = 4697
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'fixture@example.com'
const DAY = '2026-12-10'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-slow-open', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

// ── stand-in Supabase (same shape as tests/offWork.browser.test.mjs) ──
const db = { tables: {} }; let slow = 0   // ms every answer takes
const asked = []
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
let short = ''   // a list the server says is longer than what it sends
function restApi(req, res, url, body) {
  const name = url.pathname.split('/')[3]
  const send = (status, payload) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Range': '*/' + (Array.isArray(payload) ? payload.length + (name === short ? 5000 : 0) : 0) }); res.end(payload === undefined ? '' : JSON.stringify(payload)) }
  const wantsObject = (req.headers.accept || '').includes('vnd.pgrst.object')
  const returns = (req.headers.prefer || '').includes('return=representation')
  const reply = (status, rows) => {
    if (!returns && req.method !== 'GET') return send(status)
    if (wantsObject) return rows.length === 1 ? send(status, rows[0]) : send(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' })
    return send(status, rows)
  }
  const rows = table(name)
  const pk = PK[name] || ['id']
  if (req.method === 'GET' && name === 'place_events') {   // a thousand at a time, like the real one (every time here is different)
    const after = /at\.gt\."([^"]+)"/.exec(url.searchParams.get('or') || '')?.[1]
    const all = filterRows(rows, url.searchParams).filter(r => !after || r.at > after).sort((a, b) => (a.at < b.at ? -1 : 1)), page = all.slice(0, 1000)
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Range': `0-${page.length}/${all.length}` }); return res.end(JSON.stringify(page))
  }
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
  if ((req.method === 'PATCH' || req.method === 'POST') && name === 'commitments' && process.env.TRACE_TIMES) console.log('  (write)', url.searchParams.toString(), JSON.stringify(body))
  if (req.method === 'PATCH') { const hits = filterRows(rows, url.searchParams); hits.forEach(r => Object.assign(r, body)); return reply(200, hits) }
  if (req.method === 'DELETE') { const doomed = new Set(filterRows(rows, url.searchParams)); db.tables[name] = rows.filter(r => !doomed.has(r)); return send(204) }
  send(405, {})
}
const TYPES = { '.mjs': 'text/javascript', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' }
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
    if (p.startsWith('/rest/v1/') && req.method === 'GET') asked.push(p + url.search)
    if (p.startsWith('/rest/v1/')) return slow ? setTimeout(() => restApi(req, res, url, body), slow) : restApi(req, res, url, body)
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
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
const errors = []


const at = (h, m, sec=0) => new Date(2026, 11, 10, h, m, sec)
const seed = signals => ({
  place_events: Array.from({ length: 6400 }, (_, i) => ({ id: 1000000 + i, user_id: UID, task_id: null, kind: 'ping', lat: 40 + (i % 7) / 1000, lng: -75, at: new Date(Date.now() - (6400 - i) * 180000).toISOString() })),
  commitments: [{ id: 'meeting', user_id: UID, date:'2026-12-11', text:'Design review', time:'09:00', duration_mins:60 }],
  kv_store: [{ user_id:UID, key:'wellness_mind', value: {
    since:at(0,0).getTime() - 86400000, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false },
  } }],
})
async function open(signals) {
  db.tables = seed(signals)
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(async ({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)   // let the copy be written
  return { ctx, page }
}

try {
  const { ctx, page } = await open()
  const loading = page.getByText('Connecting to cloud storage')
  const opened = async () => {
    const t = Date.now()
    await page.goto(ORIGIN + BASE, { waitUntil:'commit' })
    await page.getByTestId('fab-more').waitFor({ timeout:40000 })
    return Date.now() - t
  }
  const normal = await opened()
  console.log(`  (server answering at once: ${(normal / 1000).toFixed(1)}s)`)
  // Coming back to Bloom asks only for new check-ins, not two weeks of them again.
  asked.length = 0
  const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await back(); await page.waitForTimeout(7500)
  const n = asked.filter(p => p.includes('place_events')).length
  console.log(`  (coming back: ${n} questions about ${db.tables.place_events.length} check-ins)`)
  ok('coming back asks for new check-ins only', n > 0 && n <= 3, n)
  slow = 7000
  // Changed on another device meanwhile: it has to show up once the answer lands.
  db.tables.kv_store.push({ user_id:UID, key:'notes', value:'written elsewhere' })
  const held = await opened()
  console.log(`  (server taking 7s an answer: ${(held / 1000).toFixed(1)}s)`)
  ok('it opens in about two seconds, not two waits in a row', held < normal + 3200, held)
  ok('and isn’t still loading', await loading.count() === 0)
  const kept = () => page.evaluate(UID => new Promise(done => {
    const r = indexedDB.open('bloom-offline'); r.onsuccess = () => { const d = r.result, s = [...d.objectStoreNames].find(n => /cache/i.test(n)); if (!s) return done(null)
      const g = d.transaction(s).objectStore(s).get(UID + ':kv:notes'); g.onsuccess = () => { d.close(); done(g.result?.value ?? null) } } }), UID)
  ok('not yet read from the server', await kept() !== 'written elsewhere')
  for (let i = 0; i < 100 && await kept() !== 'written elsewhere'; i++) await page.waitForTimeout(150)
  ok('the late answer is kept when it arrives', await kept() === 'written elsewhere', await kept())
  ok('nothing was written over with old values', db.tables.kv_store.find(r => r.key === 'notes').value === 'written elsewhere')
  ok('no page exceptions', errors.length === 0, errors.join())
  await ctx.close()
} catch (e) { fail++; console.log('  FAIL', e) }
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
