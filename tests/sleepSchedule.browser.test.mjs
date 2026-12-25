// Sleep edits in a phone-width browser against a stand-in cloud store.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-sleep-edit')
const PORT = 4671
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'fixture@example.com'
const DAY = '2026-12-14'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-sleep-edit', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

// ── stand-in Supabase (same shape as tests/offWork.browser.test.mjs) ──
const db = { tables: {} }
let denyInsert = false
const premature = []
const alerts = []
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
  if (req.method === 'POST' && name === 'commitments' && !req.sleepInsertResumed) {
    if (denyInsert) { denyInsert = false; return send(400, { code:'ZZ001', message:'Fixture rejected this save' }) }
    req.sleepInsertResumed = true
    return setTimeout(() => restApi(req, res, url, body), 350)
  }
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
  if (req.method === 'PATCH') { const hits = filterRows(rows, url.searchParams); if (name === 'commitments' && !hits.length) premature.push(url.search); hits.forEach(r => Object.assign(r, body)); return reply(200, hits) }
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


async function open() {
  db.tables = {
    recurring_tasks: [{ id:'r-sleep', user_id:UID, type:'today', label:'12:10 AM — Sleep', cat:'sleep', days:[], start_date:null, end_date:null }],
    commitments: [
      { id:'c-rise', user_id:UID, text:'Morning routine', date:DAY, time:'07:00:00', duration_mins:20, cat:'personal', done:false },
      { id:'c-fixed', user_id:UID, text:'Fixed meeting', date:DAY, time:'09:00:00', duration_mins:30, cat:'personal', done:false },
    ],
    kv_store: [
      { user_id:UID, key:'recurring_meta', value:{ 'r-sleep':{ block:true, durationMins:410, freq:'daily', color:'#7788AA', icon:'glyph:moon' } } },
      { user_id:UID, key:'commitment_meta', value:{ 'c-fixed':{ fixed:true } } },
      { user_id:UID, key:'wellness_mind', value:{ since:Date.parse(DAY)-86400000, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false } } },
    ],
  }
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  page.on('dialog', d => { alerts.push(d.message()); d.dismiss() })
  await page.clock.install({ time:new Date(DAY+'T00:45:00-06:00') })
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

async function settle(page, predicate) {
  for(let i=0;i<16 && !predicate();i++) {
    await page.clock.runFor(300)
    await new Promise(r=>setTimeout(r,100))
  }
}
async function editSleep(page, start, end) {
  await page.getByRole('button',{name:'Sleep — more actions'}).first().tap()
  await page.getByRole('menuitem',{name:'Edit block',exact:true}).tap()
  await page.getByText('12:10 AM – 7:00 AM',{exact:true}).last().tap()
  const startInput=page.getByRole('textbox',{name:'Start time',exact:true})
  const endInput=page.getByRole('textbox',{name:'End time',exact:true})
  if (start) { await startInput.fill(start); await startInput.blur() }
  if (end) { await endInput.fill(end); await endInput.blur() }
  await page.getByRole('button',{name:'Save changes',exact:true}).tap()
  await page.getByRole('button',{name:'Just this event',exact:true}).tap()
}
try {
  {
    const { ctx,page }=await open()
    denyInsert=true
    await editSleep(page,'12:40 AM','7:30 AM')
    // Said in the sheet itself, next to the edits, not in a browser alert.
    const failed = page.getByText(/Couldn’t save this task\. Your edits are still here/)
    for(let i=0;i<16 && !(await failed.isVisible());i++) { await page.clock.runFor(300); await new Promise(r=>setTimeout(r,100)) }
    ok('failed occurrence save is reported and the draft stays open',await failed.isVisible() && await page.getByRole('button',{name:'Save changes'}).isEnabled() && alerts.length===0 && await page.evaluate(()=>[...document.querySelectorAll('input')].some(i=>/^12:40 AM$/.test(i.value))))
    ok('failed occurrence insert does not remove the recurring night',!table('commitments').some(r=>r.id.startsWith('occ-r-sleep')) && !table('kv_store').some(r=>r.key==='recurring_exceptions' && Object.keys(r.value||{}).length))
    await page.getByRole('button',{name:'Save changes',exact:true}).tap()
    await page.getByRole('button',{name:'Just this event',exact:true}).tap()
    await page.getByRole('button',{name:'Shift none',exact:true}).waitFor()
    ok('all three choices are offered',await page.getByRole('button',{name:'Shift all',exact:true}).isVisible() && await page.getByRole('button',{name:'Shift some',exact:true}).isVisible())
    await page.waitForLoadState('networkidle')
    const row=table('commitments').find(r=>r.id.startsWith('occ-r-sleep'))
    ok('saved sleep has the submitted start and end, with no second PATCH',row?.time?.startsWith('00:40') && row?.duration_mins===410 && premature.length===0)
    const look=()=>table('kv_store').find(r=>r.key==='commitment_meta')?.value?.[row?.id]
    await settle(page,()=>!!look())
    const savedLook=look()
    ok('time-only edit preserves the block, color and icon', savedLook?.block && savedLook.color==='#7788AA' && savedLook.icon==='glyph:moon', JSON.stringify(savedLook))
    ok('no other event changes before a shift is accepted',table('commitments').find(r=>r.id==='c-rise').time.startsWith('07:00'))
    await page.getByRole('button',{name:'Shift none',exact:true}).tap()
    await page.reload({waitUntil:'networkidle'})
    ok('the edited night persists and Shift none leaves the morning intact',table('commitments').find(r=>r.id==='c-rise').time.startsWith('07:00') && table('commitments').filter(r=>r.id.startsWith('occ-r-sleep')).length===1)
    await ctx.close()
  }
  {
    const { ctx,page }=await open()
    await editSleep(page,'12:40 AM','7:00 AM')
    await page.getByRole('button',{name:'Save changes',exact:true}).waitFor({state:'hidden'})
    await page.waitForLoadState('networkidle')
    const row=table('commitments').find(r=>r.id.startsWith('occ-r-sleep'))
    ok('setting the original wake time offers no shift',row?.duration_mins===380 && !(await page.getByRole('button',{name:'Shift none',exact:true}).isVisible()))
    await ctx.close()
  }
  {
    const { ctx,page }=await open()
    await editSleep(page,'12:40 AM',null)
    await page.getByRole('button',{name:'Shift all',exact:true}).tap()
    await page.waitForLoadState('networkidle')
    const startOf=id=>table('commitments').find(r=>r.id===id).time
    await settle(page,()=>startOf('c-rise').startsWith('07:30'))
    ok('moving the full Sleep window can shift flexible tasks while fixed ones stay',startOf('c-rise').startsWith('07:30') && startOf('c-fixed').startsWith('09:00'), JSON.stringify(table('commitments')))
    await ctx.close()
  }
  ok('no uncaught browser errors',errors.length===0,errors.join('; '))
} finally { await browser.close(); server.close() }
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
