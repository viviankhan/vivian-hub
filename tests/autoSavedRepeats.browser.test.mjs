// Owner-scoped automatic saved repeat receipts in a phone-width browser.
// Makes its own build, pointed at a pretend server.
import { execFileSync } from 'child_process'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-auto-repeats')
execFileSync('npx', ['vite', 'build', '--outDir', 'dist-auto-repeats', '--logLevel', 'error'], { cwd: REPO, stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: 'http://localhost:4698', VITE_SUPABASE_ANON_KEY: 'fixture', GITHUB_REPOSITORY: '' } })
const PORT = 4698
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'fixture@example.com'
const DAY = '2026-12-14'


// ── stand-in Supabase (same shape as tests/offWork.browser.test.mjs) ──
const db = { tables: {} }
let held = null, holdFirst = true, autoWrites = 0, wrongOwner = 0
const FOREIGN = "00000000-0000-4000-8000-0000000000bb"
const premature = []
const alerts = []
let declineNextRemoval = false
let failCopy = false
const copyAttempts = []
const PK = { kv_store: ['user_id','key'], task_completions: ['storage_key'], scheduled_pushes: ['device_id', 'tag'] }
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
    const m = /^(eq|in|is|not\.is|gt|gte|lt|lte|like)\.(.*)$/s.exec(v)
    if (!m) continue
    const [, op, raw] = m
    if (op === 'like') out = out.filter(r => String(r[k]).startsWith(raw.replace(/%$/, '')))
    if (op === 'eq') out = out.filter(r => String(k === 'value->>status' ? r.value?.status : r[k]) === raw)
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
  if (req.method === 'POST' && name === 'commitments') {
    const row = Array.isArray(body) ? body[0] : body
    if (row?.text === 'Evening journal') {
      copyAttempts.push(row)
      if (failCopy) return send(400, {code:'22001',message:'Fixture rejected insert'})
    }
  }
  if (req.method === 'POST' && name === 'kv_store') {
    const list = Array.isArray(body) ? body : [body]
    if (list.some(r => r?.key?.startsWith('saved-repeat:'))) {
      if (list.some(r => r.user_id !== UID)) { wrongOwner++; return send(403, {}) }
      if (list.some(r => r.value.status === 'saved') && !req.autoCounted) {
        req.autoCounted = true
        autoWrites++
        if (holdFirst) { holdFirst = false; held = () => restApi(req, res, url, body); return }
      }
    }
  }
  if (req.method === 'POST') {
    const list = Array.isArray(body) ? body : [body]
    const out = []
    for (const r of list) {
      const i = rows.findIndex(x => pk.every(k => x[k] === r[k]))
      if (i >= 0) { if (!(req.headers.prefer || '').includes('resolution=ignore-duplicates')) rows[i] = { ...rows[i], ...r }; out.push(rows[i]) } else { rows.push({ ...r }); out.push(r) }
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


const rec = (id, title) => ({ id, user_id:UID, type:'today', label:'10:00 AM — ' + title, cat:'personal', days:[], start_date:'2026-11-01' })
const seed = [
  rec('r-journal','Journal'), rec('r-docker','Already saved'), rec('r-muted','Dismissed earlier'), rec('r-thin','One actual check'), rec('r-race','Concurrent deletion'),
]
const ticks = ['r-journal','r-docker','r-muted','r-race'].flatMap(id => [7, 8, 9].map(day => ({ user_id:UID, storage_key:`2026-12-0${day}_${id}`, done:true })))
const manualTemplate = { id:'tpl-manual', text:'Already saved', cat:'personal', color:'#345678' }
db.tables = {
  recurring_tasks:seed,
  task_completions:[...ticks, {user_id:UID,storage_key:'2026-12-08_r-thin',done:true}],
  kv_store:[
    { user_id:UID, key:'recurring_meta', value:Object.fromEntries(seed.map(r=>[r.id,{durationMins:20,freq:'daily'}])) },
    { user_id:UID, key:'task_templates', value:[manualTemplate] },
    { user_id:UID, key:'saved-repeat:r-muted', value:{ source:'r-muted',status:'dismissed' } },
    { user_id:FOREIGN, key:'saved-repeat:r-journal', value:{ source:'r-journal',status:'saved',template:{id:'tpl-other',text:'Other account task'} } },
    { user_id:UID, key:'wellness_mind', value:{ since:Date.parse(DAY)-86400000, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false } } },
  ],
}
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, timezoneId:'America/Chicago', serviceWorkers:'block' })
try {
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', e => errors.push(String(e)))
  page.on('dialog', d => {
    alerts.push(d.message())
    if (d.type() === 'confirm' && declineNextRemoval) { declineNextRemoval = false; return d.dismiss() }
    return d.type() === 'confirm' ? d.accept() : d.dismiss()
  })
  await page.clock.install({ time:new Date(DAY+'T12:45:00-06:00') })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE, { waitUntil:'domcontentloaded' })
  const saved = page.getByTestId('saved-tasks')
  const names = () => saved.locator('.saved-name').allTextContents()
  const openSaved = async () => { await page.locator('.today-fab').click(); await page.getByTestId('saved-open').click() }
  await openSaved()
  ok('never shows a generated template before the save is acknowledged', (await names()).join() === 'Already saved', JSON.stringify(await names()))
  for(let attempt=0; !held && attempt<30; attempt++) await new Promise(r=>setTimeout(r,100))
  if (!held) throw Error('No pending auto-save request')
  table('kv_store').push({ user_id:UID, key:'saved-repeat:r-race', value:{ source:'r-race', status:'dismissed' } })
  held()
  await saved.getByText('Journal',{exact:true}).waitFor()
  const own = () => table('kv_store').find(r=>r.user_id===UID && r.key==='saved-repeat:r-journal')?.value
  ok('after acknowledgment only eligible checked repeat is copied; other owner stays private', (await names()).sort().join() === 'Already saved,Journal' && own()?.template.durationMins === 20 && wrongOwner===0 && table('kv_store').find(r=>r.key==='saved-repeat:r-race')?.value.status==='dismissed')
  ok('generated preset does not modify original series, explicit history or user template blob', JSON.stringify(table('recurring_tasks'))===JSON.stringify(seed) && table('task_completions').length===13 && JSON.stringify(table('kv_store').find(r=>r.key==='task_templates').value)===JSON.stringify([manualTemplate]))
  await saved.getByRole('button',{name:'Actions for Journal',exact:true}).click()
  await saved.getByRole('button',{name:'Edit Journal',exact:true}).click()
  const editor = page.getByRole('dialog',{name:'Edit task',exact:true})
  ok('the confirmed generated template can be edited in the normal editor', await editor.getByLabel('Saved task folder').isVisible())
  const adder = page.getByRole('dialog',{name:'Add to Today',exact:true})
  await editor.locator('.add-title-input').fill('Evening journal')
  await page.getByRole('button',{name:'Save changes',exact:true}).click()
  await saved.waitFor()
  ok('editing the generated template persists to its row and does not change the recurring title', own()?.template.text==='Evening journal' && table('recurring_tasks')[0].label.endsWith('Journal'))
  await page.reload({ waitUntil:'networkidle' })
  await openSaved()
  await saved.getByText('Evening journal',{exact:true}).waitFor()
  await saved.getByText('Evening journal',{exact:true}).click()
  // Use a future date with no start time. Neither editor opening nor the failed write may produce a task.
  await adder.getByText('Monday, December 14', { exact:true }).click()
  await adder.getByPlaceholder('MM/DD/YYYY').fill('12152026')
  failCopy = true
  await adder.getByRole('button',{name:/^Add to/}).last().click()
  await adder.getByRole('alert').getByText(/Couldn’t save this task/).waitFor()
  ok('rejected copy keeps the draft and date without touching the original', copyAttempts.length === 1 && table('commitments').length === 0 && own()?.template.text === 'Evening journal' && await adder.locator('.add-title-input').inputValue() === 'Evening journal')
  failCopy = false
  await adder.getByRole('button',{name:/^Add to/}).last().click()
  await adder.waitFor({state:'hidden'})
  const copies = table('commitments').filter(r => r.text === 'Evening journal')
  ok('retry adds one future untimed copy with the same ID and retains the generated original', copies.length === 1 && copies[0].date === '2026-12-15' && !copies[0].time && copyAttempts.length === 2 && copyAttempts[0].id === copyAttempts[1].id && own()?.status === 'saved')
  await openSaved()
  await saved.getByRole('button',{name:'Actions for Evening journal',exact:true}).click()
  await saved.getByRole('button',{name:'Edit Evening journal',exact:true}).click()
  // Browser reports offline; user must still see the saved item and retry.
  await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable:true, get:() => false }))
  await editor.getByRole('button',{name:'More actions',exact:true}).click()
  await editor.getByText('Remove from saved tasks',{exact:true}).click()
  for (let i=0; i<12 && !alerts.some(a=>a.includes('Connect to save changes')); i++) await new Promise(r=>setTimeout(r,100))
  ok('offline removal is rejected clearly; saved row and suppression remain unchanged', own()?.status==='saved' && alerts.some(a=>a.includes('Connect to save changes')))
  await page.evaluate(() => { delete navigator.onLine; window.dispatchEvent(new Event('online')) })
  await editor.getByRole('button',{name:'Close',exact:true}).click()
  await saved.getByRole('button',{name:'Actions for Evening journal',exact:true}).click()
  const removePreset = saved.getByRole('button',{name:'Remove Evening journal',exact:true})
  declineNextRemoval = true
  await removePreset.click()
  ok('canceling removal preserves the generated row', own()?.status === 'saved' && await removePreset.isVisible())
  await removePreset.click()
  await saved.getByText('Evening journal',{exact:true}).waitFor({state:'hidden'})
  ok('generated removal does not offer an unguarded remote-overwriting Undo',
    !(await page.getByTestId('undo-toast').getByText(/removed .*Evening journal/).count()))
  ok('confirmed picker deletion stores tombstone instead of deleting the key', own()?.status==='dismissed' && (await names()).join()==='Already saved')
  await page.reload({ waitUntil:'networkidle' })
  await openSaved()
  ok('full reload does not recreate a removed or previously dismissed repeat', (await names()).join()==='Already saved' && own()?.status==='dismissed' && autoWrites===1)
  ok('no uncaught errors', errors.length===0, errors.join(' | '))
} finally { await ctx.close(); await browser.close(); server.close() }
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
