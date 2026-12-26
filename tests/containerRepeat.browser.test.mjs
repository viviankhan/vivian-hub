// A repeating block's components come back on the next day, on a phone.
// Build: VITE_SUPABASE_URL=http://localhost:4688 VITE_SUPABASE_ANON_KEY=fixture GITHUB_REPOSITORY= npx vite build --outDir dist-container-parts
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-container-parts')
const PORT = 4688
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'fixture@example.com'
const DAY = '2026-12-14'


// ── stand-in Supabase (same shape as tests/offWork.browser.test.mjs) ──
const db = { tables: {} }
let denyLayout = false, writeBarrier = null
let rejectSecondRepeatCopy = false, rejectedRepeatCopies = 0
let holdList = false, failList = false
let heldListReads = []
let heldListStartedAt = 0
const CP = 'container-parts:v2:'
const OWNER2 = 'another-bloom-user'
const alerts = []
const PK = { kv_store: ['key', 'user_id'], task_completions: ['storage_key'], scheduled_pushes: ['device_id', 'tag'] }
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
    if (op === 'eq') out = out.filter(r => String(k === 'value->>rev' ? r.value?.rev : r[k]) === raw)
    else if (op === 'like' && k === 'key') out = out.filter(r => String(r.key).startsWith(raw.replace(/[%*]$/, '')))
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
    if (wantsObject) return rows.length === 1 ? send(status, rows[0]) : send(406, { code: 'PGRST116', details: 'The result contains ' + rows.length + ' rows', message: 'JSON object requested, multiple (or no) rows returned' })
    return send(status, rows)
  }
  const rows = table(name)
  const pk = PK[name] || ['id']
  if (req.method === 'GET') {
    const listing = name === 'kv_store' && String(url.searchParams.get('key') || '').startsWith('like.' + CP)
    if (listing && holdList) { if (!heldListReads.length) heldListStartedAt=Date.now(); heldListReads.push(() => reply(200, filterRows(rows, url.searchParams))); return }
    if (listing && failList) return send(503, { code:'ZZ006',message:'Fixture did not load the container index' })
    return reply(200, filterRows(rows, url.searchParams))
  }
  if (rejectSecondRepeatCopy && name === 'commitments' && req.method === 'POST' && body?.id === copyId(DAY2, 'tpl-walk')) {
    rejectedRepeatCopies++
    return send(400, { code:'ZZ007', message:'Fixture rejected the second recipe copy' })
  }
  const partReq = name === 'kv_store' && (body?.key?.startsWith(CP) || url.searchParams.get('key')?.startsWith('eq.' + CP))
  if (partReq && writeBarrier && req.method === 'PATCH' && !req.casHeld) {
    req.casHeld = true
    writeBarrier.push(() => restApi(req,res,url,body))
    if (writeBarrier.length === 2) {
      const saved = writeBarrier
      writeBarrier = null
      for (const send of saved) send()
    }
    return
  }
  if (partReq && denyLayout) { denyLayout = false; return send(400, { code:'ZZ004', message:'Fixture rejected this layout write' }) }
  if (partReq && req.method === 'POST' && rows.some(r => r.key === body.key && r.user_id === body.user_id)) {
    return send(409, { code:'23505', message:'duplicate key violates kv_store primary key' })
  }
  if (partReq && req.method === 'PATCH' && (!url.searchParams.has('value->>rev') || url.searchParams.get('user_id') !== 'eq.' + UID)) {
    return send(400, { code:'ZZ005', message:'Layout updates must guard user and revision' })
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


const DAY2 = '2026-12-15', DAY3 = '2026-12-16'
const RECIPES = 'container-recipes:v1'
db.tables = {
  recurring_tasks: [
    { id:'r-routine-host', user_id:UID, type:'today', label:'8:00 AM — Morning routine', cat:'personal', days:[], start_date:null, end_date:null },
  ],
  commitments: [],
  kv_store: [
    { user_id:UID, key:'recurring_meta', value:{ 'r-routine-host':{ block:true, durationMins:45, freq:'daily' } } },
    { user_id:UID, key:'task_templates', value:[
      { id:'tpl-brush', text:'Brush teeth', durationMins:10, cat:'personal', subtasks:[{ text:'Floss' }, { text:'Mouthwash' }] },
      { id:'tpl-walk', text:'Walk Prince', durationMins:30, cat:'personal' },
    ] },
    { user_id:UID, key:'wellness_mind', value:{ since:Date.parse(DAY)-86400000, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false } } },
  ],
}

async function open(day) {
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, timezoneId:'America/Chicago', serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  page.on('dialog', d => { alerts.push(d.message()); d.dismiss() })
  await page.clock.install({ time:new Date(day + 'T00:45:00-06:00') })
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
const check = async (name, fn, tries = 40) => {
  for (let i = 0; i < tries && !await fn(); i++) await new Promise(r => setTimeout(r, 100))
  const got = await fn()
  ok(name, got)
  return got
}
const recipe = () => table('kv_store').find(r => r.key === RECIPES && r.user_id === UID)?.value?.['r-routine-host']
const dayLayout = day => table('kv_store').find(r => r.key === CP + day && r.user_id === UID)?.value?.blocks?.['r-routine-host']?.layout
const copyId = (day, tpl) => 'cp:' + UID + ':' + day + ':' + tpl
const meta = () => table('kv_store').find(r => r.key === 'commitment_meta')?.value || {}

try {
  // Day 1: build Morning routine from two saved tasks.
  let { ctx, page } = await open(DAY)
  const button = name => page.getByRole('button', { name, exact:true })
  const compose = async () => {
    await page.getByRole('button', { name:'Morning routine', exact:true }).first().tap()
    await page.getByRole('region', { name:'Components' }).waitFor()
  }
  await compose()
  const scope = () => page.getByRole('checkbox', {name:'Apply to this and future occurrences'})
  ok('series changes are explicitly opt in', !await scope().isChecked())
  await scope().check()
  const pickSaved = async name => {
    await button('Add a component').tap()
    await button('Existing task').tap()
    await page.getByTestId('saved-open').tap()
    await page.getByTestId('saved-row').filter({hasText:name}).tap()
  }
  await pickSaved('Brush teeth')
  await check('Brush teeth is the first component', () => dayLayout(DAY)?.parts?.length === 1)
  await pickSaved('Walk Prince')
  await check('Walk Prince follows it', () => JSON.stringify(dayLayout(DAY)?.parts?.map(p => p.start)) === '[480,490]')
  // The fixture can observe the successful upsert before the UI releases the
  // picker and shows the server-confirmed order again.
  await check('a 30-minute component can still be moved', async () =>
    await button('Move Walk Prince up').count() === 1 && await button('Move Walk Prince up').isEnabled())
  await check('the order is kept for the days after', () => JSON.stringify(recipe()?.parts?.map(p => p.key)) === '["tpl-brush","tpl-walk"]' && recipe()?.from === DAY)
  await button('Close').tap()
  await ctx.close()

  // Day 2: open Bloom; both come back on their own, in order, unticked.
  rejectSecondRepeatCopy = true
  ;({ ctx, page } = await open(DAY2))
  await check('the interrupted copy leaves the first row and no saved layout', () =>
    rejectedRepeatCopies === 1 && table('commitments').filter(c => c.date === DAY2).length === 1 && !dayLayout(DAY2))
  rejectSecondRepeatCopy = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))

  await check('the next day gets both tasks again, once each', () =>
    table('commitments').filter(c => c.date === DAY2 && c.id === copyId(DAY2, 'tpl-brush')).length === 1 &&
    table('commitments').filter(c => c.date === DAY2 && c.id === copyId(DAY2, 'tpl-walk')).length === 1)
  await check('the next day has the same order inside the block', () => JSON.stringify(dayLayout(DAY2)?.parts?.map(p => [p.id, p.start])) ===
    JSON.stringify([[copyId(DAY2, 'tpl-brush'), 480], [copyId(DAY2, 'tpl-walk'), 490]]))
  await check('the checklist comes back unticked', () => JSON.stringify((meta()[copyId(DAY2, 'tpl-brush')]?.subtasks || []).map(s => [s.text, s.done])) === '[["Floss",false],["Mouthwash",false]]')
  await check('the timeline shows them', async () => await page.locator(`[data-task-row="${copyId(DAY2, 'tpl-brush')}"]`).count() === 1 &&
    await page.locator(`[data-task-row="${copyId(DAY2, 'tpl-walk')}"]`).count() === 1)
  await page.getByText('Calendar',{exact:true}).last().tap()
  await page.locator('.cal-cell.today-cell').tap()
  await check('Calendar shows the recovered component times', async () => {
    const rows = page.locator('.cal-task-row')
    return /8:00 AM/.test(await rows.filter({hasText:'Brush teeth'}).first().innerText()) &&
      /8:10 AM/.test(await rows.filter({hasText:'Walk Prince'}).first().innerText())
  })
  await page.getByText('Timeline',{exact:true}).last().tap()
  await page.reload({ waitUntil:'networkidle' })
  await new Promise(r => setTimeout(r, 1500))
  ok('opening again does not add them twice', table('commitments').filter(c => c.date === DAY2).length === 2)

  // Taking Walk Prince out on day 2 carries to day 3.
  const button2 = name => page.getByRole('button', { name, exact:true })
  await compose()
  await scope().check()
  await button2('Remove Walk Prince from block').tap()
  await check('removing a component changes the days after', () => JSON.stringify(recipe()?.parts?.map(p => p.key)) === '["tpl-brush"]' && recipe()?.from === DAY2)
  await button2('Close').tap()
  await ctx.close()
  ;({ ctx, page } = await open(DAY3))
  await check('day 3 gets only Brush teeth', () => table('commitments').filter(c => c.date === DAY3).map(c => c.text).join('|') === 'Brush teeth' &&
    JSON.stringify(dayLayout(DAY3)?.parts?.map(p => p.start)) === '[480]')
  await ctx.close()

  // A copy with an exact stable ID can also be an existing edited task.
  // Reconnect must not attach or overwrite it.
  const DAY4 = '2026-12-17'
  const edited = { id:copyId(DAY4, 'tpl-brush'), user_id:UID, date:DAY4, time:'07:30:00', duration_mins:10, text:'A manually moved task', cat:'personal', done:false }
  table('commitments').push(edited)
  ;({ ctx, page } = await open(DAY4))
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await page.waitForLoadState('networkidle')
  await page.reload({ waitUntil:'networkidle' })
  await check('manually moved component stays separate after reconnect and reload', () => {
    const rows = table('commitments').filter(c => c.date === DAY4)
    return !dayLayout(DAY4) && rows.length === 1 && rows[0].time === edited.time && rows[0].text === edited.text
  })
  await ctx.close()
} catch (e) {
  fail++; failures.push('threw: ' + (e?.stack || e)); console.log('  FAIL threw', e?.stack || e)
} finally {
  await browser.close()
  server.close()
}
ok('no page errors', errors.length === 0, errors.join('\n'))
console.log(`\ncontainerRepeat: ${pass} passed, ${fail} failed`)
if (fail) { console.log(failures.join('\n')); process.exit(1) }
