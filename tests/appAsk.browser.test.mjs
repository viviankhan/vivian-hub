// Real Bloom with a fake Supabase account and only synthetic phone signals.
import { openOffer, offered } from './_offers.mjs'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-app-ask')
const PORT = 4637
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'fixture@example.com'
const DAY = '2026-12-10'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-app-ask', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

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
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
const errors = []


const at = (h, m, sec=0) => new Date(2026, 11, 10, h, m, sec)
const signal = (task_id, when) => ({ task_id, kind:'signal', user_id:UID, at:when.toISOString() })
const watch = (name, duration=7, close = true) => [
  signal('open:'+name, at(14, 0)), ...(close ? [signal('close:'+name, at(14, duration))] : []),
]
const tick = at(14, 7, 10)
const seed = (signals, appLabels) => ({
  place_events: signals,
  kv_store: [{ user_id:UID, key:'wellness_mind', value: {
    since:at(0,0).getTime() - 86400000, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false }, ...(appLabels ? { appLabels } : {}),
  } }],
})
async function open(signals, appLabels) {
  db.tables = seed(signals, appLabels)
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time:tick })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForLoadState('networkidle')
  return { ctx, page }
}
try {
  for (const app of ['Claude','ChatGPT','WhatsApp']) {
    const {ctx,page} = await open(watch(app))
    const ask = page.getByTestId('app-ask')
    ok(app + ' never opens by itself', !(await ask.isVisible()))
    const visible = await openOffer(page, 'app')
    ok(app + ' shows the phone-reported app prompt on return', visible)
    if (visible) {
      ok(app + ' wording is app use, never assumed call', (await ask.innerText()).includes('7m in '+app) && !/call ended/i.test(await ask.innerText()))
      await ask.getByTestId('app-ask-input').fill('Fixture activity')
      await ask.getByTestId('app-ask-save').click()
      // The page went idle long ago, so waiting for "networkidle" returns at
      // once. Wait for the row itself; the checks below say if it is right.
      const row = () => table('commitments').find(x => x.text === 'Fixture activity')
      for (let i = 0; i < 80 && !row(); i++) { await page.clock.runFor(100); await new Promise(r => setTimeout(r, 50)) }
      const found = row()
      ok(app + ' logs confirmed label and measured start/duration', found?.done === true && found?.duration_mins === 7 && found?.time?.startsWith('14:00'), JSON.stringify(found))
      for (let i = 0; i < 8 && !Object.keys(table('kv_store').find(x => x.key === 'wellness_mind')?.value?.answered || {}).length; i++) {
        await page.clock.runFor(200)
        await new Promise(r => setTimeout(r, 100))
      }
      const keys = Object.keys(table('kv_store').find(x => x.key === 'wellness_mind')?.value?.answered || {})
      ok(app + ' answer reached durable storage', keys.some(k => k.includes(':'+app+':')), JSON.stringify(keys))
      await page.reload()
      await page.waitForLoadState('networkidle')
      ok(app + ' is not asked again after answer', !(await offered(page, 'app')))
    }
    await ctx.close()
  }
  {
    const {ctx,page} = await open(watch('Claude', 7, false))
    const ask = page.getByTestId('app-ask')
    ok('an opening alone does not fabricate a prompt', !(await offered(page, 'app')))
    const matchRead = r => r.status() === 200 && r.url().includes('/rest/v1/place_events?')
    await Promise.all([page.waitForResponse(matchRead, {timeout:10000}), page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))])
    db.tables.place_events.push(signal('close:Claude', at(14,7)))
    await Promise.all([page.waitForResponse(matchRead, {timeout:10000}), page.clock.runFor(6500)])
    await page.waitForLoadState('networkidle')
    ok('the short retry finds a close that arrived after Bloom opened', await openOffer(page, 'app', 4000))
    await ctx.close()
  }
  {
    const {ctx,page} = await open([])
    ok('no call or app evidence means no prompt', !(await offered(page, 'app')))
    await ctx.close()
  }
  {
    const {ctx,page} = await open(watch('Claude'), { Claude: { 'Bloom dev': 3, 'Work': 2, 'A long sentence about one bad afternoon': 2, 'Once': 1 } })
    await openOffer(page, 'app')
    const chips = page.getByTestId('app-ask-chip')
    ok('only short names used more than once are offered', JSON.stringify(await chips.allInnerTexts()) === JSON.stringify(['Bloom dev', 'Work']), JSON.stringify(await chips.allInnerTexts()))
    await chips.first().dispatchEvent('contextmenu')
    await page.getByRole('button', { name: 'Remove Work' }).click()
    ok('hold and × takes a name off without logging it', (await chips.allInnerTexts()).join() === 'Bloom dev' && !table('commitments').length && await page.getByTestId('app-ask').isVisible())
    if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/app-ask.png' })
    await ctx.close()
  }
  ok('no uncaught browser errors', errors.length === 0, errors.join('; '))
} finally {
  await browser.close(); server.close()
}
console.log(`
${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
