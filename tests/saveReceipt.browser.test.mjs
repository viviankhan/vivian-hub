// Task and label save acknowledgments in a phone-width browser.
// Makes its own build, pointed at a pretend server.
import { execFileSync } from 'child_process'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-save-receipt')
execFileSync('npx', ['vite', 'build', '--outDir', 'dist-save-receipt', '--logLevel', 'error'], { cwd: REPO, stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: 'http://localhost:4687', VITE_SUPABASE_ANON_KEY: 'fixture', GITHUB_REPOSITORY: '' } })
const PORT = 4687
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'fixture@example.com'
const DAY = '2026-12-14'


// ── stand-in Supabase (same shape as tests/offWork.browser.test.mjs) ──
const db = { tables: {} }
let denyInsert = false, denyTask = false, denyNewTask = false, occurrenceInsertCount = 0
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
  if (req.method === 'POST' && name === 'categories' && !Array.isArray(body) && !req.labelInsertResumed) {
    if (denyInsert) { denyInsert = false; return send(400, { code:'ZZ001', message:'Fixture rejected this save' }) }
    // Production can have a key the device didn't see in its last read.
    if (body.id === 'education') return send(409, { code:'23505', message:'duplicate key value violates unique constraint "categories_pkey"' })
    req.labelInsertResumed = true
    return setTimeout(() => restApi(req, res, url, body), 350)
  }
  if (req.method === 'POST' && name === 'commitments' && !Array.isArray(body) && body?.id?.startsWith('occ-')) {
    occurrenceInsertCount++
    if (denyNewTask) { denyNewTask = false; return send(400, { code:'ZZ003', message:'Fixture rejected this occurrence save' }) }
    if (rows.some(r => r.id === body.id)) {
      return send(409, { code:'23505', message:'duplicate key value violates unique constraint "commitments_pkey"' })
    }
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
  if (denyTask && req.method === 'PATCH' && name === 'commitments') {
    denyTask = false
    return send(400, { code:'ZZ002', message:'Fixture rejected this task save' })
  }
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
    recurring_tasks: [
      { id:'r-sleep', user_id:UID, type:'today', label:'12:10 AM — Sleep', cat:'sleep', days:[], start_date:null, end_date:null },
      { id:'r-commitment-review', user_id:UID, type:'today', label:'10:00 AM — File receipts', cat:'personal', days:[], start_date:null, end_date:null },
    ],
    commitments: [
      { id:'c-rise', user_id:UID, text:'Morning routine', date:DAY, time:'07:00:00', duration_mins:20, cat:'personal', done:false },
      { id:'c-fixed', user_id:UID, text:'Fixed meeting', date:DAY, time:'09:00:00', duration_mins:30, cat:'personal', done:false },
    ],
    kv_store: [
      { user_id:UID, key:'recurring_meta', value:{ 'r-sleep':{ block:true, durationMins:410, freq:'daily', color:'#7788AA', icon:'glyph:moon' }, 'r-commitment-review':{ durationMins:30, freq:'daily' } } },
      { user_id:UID, key:'commitment_meta', value:{ 'c-fixed':{ fixed:true } } },
      { user_id:UID, key:'wellness_mind', value:{ since:Date.parse(DAY)-86400000, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false } } },
    ],
  }
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, timezoneId:'America/Chicago', serviceWorkers:'block' })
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
try {
  const {ctx,page}=await open()
  await page.getByText('Fixed meeting',{exact:true}).first().tap({timeout:8000})
  await page.getByText('Personal',{exact:true}).last().tap()
  await page.getByRole('button',{name:/New label/}).tap()
  const name = page.getByPlaceholder(/Name the label/)
  await name.fill('Education')
  denyInsert = true
  await page.getByRole('button',{name:'Add label',exact:true}).tap()
  await page.getByText(/Your draft is still here/).waitFor()
  ok('failed write retains the new name',await name.inputValue()==='Education')
  ok('failed write does not create a category or show a blocking alert', !table('categories').some(x=>x.id==='education') && !alerts.length)
  await page.getByRole('button',{name:'Add label',exact:true}).tap()
  await page.clock.runFor(1000)
  await page.getByText('Personal, Education',{exact:true}).waitFor()
  ok('retry creates exactly one category and adds it beside the existing label', table('categories').filter(x=>x.label==='Education').length===1)
  const savedLabelId = table('categories').find(x=>x.label==='Education')?.id
  ok('the label does not reuse the conflicting name-derived ID', /^cat-[0-9a-f-]{36}$/.test(savedLabelId || ''))
  await page.getByRole('button',{name:'Save changes',exact:true}).tap()
  const hasSavedLabel = () => !!savedLabelId && table('kv_store').some(x=>x.key==='commitment_meta' && x.value?.['c-fixed']?.cats?.includes(savedLabelId))
  await settle(page,hasSavedLabel)
  ok('saving the task persists the actual label ID beside its previous label',hasSavedLabel())
  await page.getByText('Fixed meeting',{exact:true}).first().tap()
  await page.getByText('Monday, December 14',{exact:true}).last().tap()
  await page.getByRole('button',{name:'15',exact:true}).last().tap()
  await page.getByText('Tuesday, December 15',{exact:true}).waitFor()
  denyTask = true
  await page.getByRole('button',{name:'Save changes',exact:true}).tap()
  await page.getByText(/Couldn’t save this task|didn’t save|draft is still here/i).last().waitFor()
  ok('failed save retains original task and destination draft',table('commitments').find(x=>x.id==='c-fixed').date===DAY && await page.getByText('Tuesday, December 15',{exact:true}).isVisible())
  await page.getByRole('button',{name:'Save changes',exact:true}).tap()
  await settle(page,()=>table('commitments').find(x=>x.id==='c-fixed').date==='2026-12-15')
  await page.locator('[data-task-row="c-fixed"]').waitFor()
  ok('retry updates the one task and opens its destination instead of losing it',table('commitments').filter(x=>x.id==='c-fixed').length===1 && table('commitments').find(x=>x.id==='c-fixed').date==='2026-12-15')
  await ctx.close()

  const occurrence = await open()
  const { page: edit } = occurrence
  const source = 'r-commitment-review'
  const detached = 'occ-' + source + '-' + DAY
  const originalTitle = 'File receipts'
  const titleInput = edit.getByPlaceholder("What's happening?")
  await edit.getByText(originalTitle,{exact:true}).first().tap({timeout:8000})
  await titleInput.fill('Unsaved receipts title')
  const submit = () => edit.getByRole('button',{name:'Save changes',exact:true}).tap()
  const justThis = () => edit.getByRole('button',{name:'Just this event',exact:true})
  denyNewTask = true
  await submit()
  await justThis().tap()
  await edit.getByText('Couldn’t save this task. Your edits are still here. Try again.').waitFor()
  ok('a rejected insert leaves source visible and retains the draft', await titleInput.inputValue() === 'Unsaved receipts title' &&
    !table('commitments').some(x => x.id === detached) &&
    !table('kv_store').some(x => x.key === 'recurring_exceptions' && x.value?.[source+'@'+DAY]))
  // Mimics another phone saving the occurrence while this editor is open.
  const savedCopy = { id:detached, user_id:UID, text:'Existing detached receipts', date:'2026-12-15', time:'11:00:00', duration_mins:30, cat:'personal', done:true }
  table('commitments').push({ ...savedCopy })
  const attempts = occurrenceInsertCount
  await submit()
  await justThis().evaluate(button => { button.click(); button.click() })
  await edit.getByText(/This occurrence already has a saved copy/).waitFor()
  ok('two immediate taps issue one insert; the database conflict is shown inline', occurrenceInsertCount === attempts+1 && !alerts.some(x => x.includes('commitments_pkey')))
  ok('collision preserves the existing row and the user’s draft', JSON.stringify(table('commitments').find(x => x.id === detached)) === JSON.stringify(savedCopy) &&
    await titleInput.inputValue() === 'Unsaved receipts title')
  ok('collision neither writes skip metadata nor creates a second detached copy', table('commitments').filter(x => x.id === detached).length === 1 &&
    !table('kv_store').some(x => x.key === 'recurring_exceptions' && x.value?.[source+'@'+DAY]))
  await edit.reload({waitUntil:'networkidle'})
  await edit.getByText('Fixed meeting',{exact:true}).first().waitFor()
  ok('reopening hides the replaced source even without a stored skip', await edit.getByText(originalTitle,{exact:true}).count() === 0)
  // The copy moved tomorrow; the normal Tuesday occurrence is still there.
  await edit.locator('[data-daykey="2026-12-15"]').tap({timeout:8000})
  await edit.getByText('Existing detached receipts',{exact:true}).first().waitFor()
  ok('the destination shows the saved copy and its independent recurring instance', await edit.getByText(originalTitle,{exact:true}).count() > 0)
  await occurrence.ctx.close()
} finally {
  await browser.close(); server.close();
}
console.log(pass,'passed',fail,'failed')
process.exitCode=fail?1:0
