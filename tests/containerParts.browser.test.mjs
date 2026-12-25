// Real block menu and saved component placement on a phone.
// Build: VITE_SUPABASE_URL=http://localhost:4688 VITE_SUPABASE_ANON_KEY=fixture GITHUB_REPOSITORY= npx vite build --outDir dist-container-parts
import { openView } from './insightsView.mjs'
import { chromium } from 'playwright'
import { startFocus, focusStart } from './_focus.mjs'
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
let holdList = false, failList = false
let heldListReads = []
// Bloom holds a reload while a save is still on its way. Stay, and try again
// once it has gone, as a person would.
let stays = 0
async function reloaded(page) {
  for (let i = 0; i < 20; i++) {
    const before = stays
    let over = false
    const done = page.reload({ waitUntil:'domcontentloaded' }).then(() => { over = true; return 'loaded' }, e => { over = true; return e })
    const stayed = (async () => { while (!over && stays === before) await new Promise(r => setTimeout(r, 50)); return over ? done : 'stayed' })()
    const how = await Promise.race([done, stayed])
    if (how === 'loaded') return
    if (how !== 'stayed' && stays === before) throw how
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error('a save never finished, so the page would not reload')
}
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


async function open(seed = true, waitForNetwork = true) {
  if (seed) db.tables = {
    recurring_tasks: [
      { id:'r-routine-host', user_id:UID, type:'today', label:'8:00 AM — Morning routine', cat:'personal', days:[], start_date:null, end_date:null },
      { id:'r-third-host', user_id:UID, type:'today', label:'5:00 PM — Evening reset', cat:'personal', days:[], start_date:null, end_date:null },
      { id:'r-second-host', user_id:UID, type:'today', label:'2:00 PM — Afternoon reset', cat:'personal', days:[], start_date:null, end_date:null },
      { id:'r-commitment-review', user_id:UID, type:'today', label:'10:00 AM — File receipts', cat:'personal', days:[], start_date:null, end_date:null },
    ],
    commitments: [
      { id:'c-rise', user_id:UID, text:'Brush teeth', date:DAY, time:'08:02:00', duration_mins:10, cat:'personal', done:false },
      { id:'c-journal', user_id:UID, text:'Journal a line', date:DAY, time:'10:40:00', duration_mins:20, cat:'personal', done:false },
      { id:'c-shared', user_id:UID, text:'Shared flexible review', date:DAY, time:'16:00:00', duration_mins:5, cat:'personal', done:false },
      { id:'c-noon', user_id:UID, text:'Afternoon list', date:DAY, time:'14:03:00', duration_mins:10, cat:'personal', done:false },
      { id:'c-pm', user_id:UID, text:'Pack the bag', date:DAY, time:'15:15:00', duration_mins:15, cat:'personal', done:false },
      { id:'c-recorded', user_id:UID, text:'Recorded task', date:DAY, time:'06:30:00', duration_mins:20, cat:'personal', done:true },
      { id:'c-pl-observed', user_id:UID, text:'Observed drive', date:DAY, time:'06:50:00', duration_mins:20, cat:'personal', done:true },
      { id:'c-split', user_id:UID, text:'Split task', date:DAY, time:'12:30:00', duration_mins:20, cat:'personal', done:false },
      { id:'c-fixed', user_id:UID, text:'Fixed meeting', date:DAY, time:'08:46:00', duration_mins:30, cat:'personal', done:false },
    ],
    kv_store: [
      { user_id:UID, key:'recurring_meta', value:{ 'r-routine-host':{ block:true, durationMins:16, freq:'daily', color:'#7788AA', icon:'glyph:moon' }, 'r-second-host':{ block:true, durationMins:20, freq:'daily' }, 'r-third-host':{ block:true, durationMins:20, freq:'daily' }, 'r-commitment-review':{ durationMins:30, freq:'daily' } } },
      { user_id:OWNER2, key:CP + DAY, value:{ rev:'someone-elses-rev',blocks:{'r-routine-host':{rev:'other-part',layout:{ start:600,parts:[{ id:'c-rise',start:600,dur:10,baseTime:'08:02' }] }}} } },
      { user_id:UID, key:'commitment_meta', value:{ 'c-fixed':{ fixed:true }, 'c-journal':{ description:'Keep this note',subtasks:[{id:'s1',text:'Original step',done:false}] }, 'c-split':{extraSlots:[{time:'13:30',durationMins:15}]} } },
      { user_id:UID, key:'block_parts', value:{blocks:{'r-routine-host':[{id:'legacy',text:'Historical layout',from:'c-fixed',durationMins:30}]}} },
      { user_id:UID, key:'task_templates', value:[{id:'tpl-long',text:'A very long task',durationMins:100,cat:'personal'}] },
      { user_id:UID, key:'saved-repeat:r-tea', value:{source:'r-tea',status:'saved',template:{id:'tpl-auto-repeat-r-tea',sourceRecurringId:'r-tea',automaticSavedRepeat:true,text:'Make tea',durationMins:15,cat:'personal',description:'Steep for four minutes'}} },
      { user_id:UID, key:'wellness_mind', value:{ since:Date.parse(DAY)-86400000, rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false } } },
    ],
  }
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true, timezoneId:'America/Chicago', serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  page.on('dialog', d => { if (d.type() === 'beforeunload') stays++; else alerts.push(d.message()); d.dismiss() })
  await page.clock.install({ time:new Date(DAY+'T00:45:00-06:00') })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  if (waitForNetwork) await page.waitForLoadState('networkidle')
  return { ctx, page }
}


try {
  const { ctx, page } = await open()
  const compose = async (target = page, name = 'Morning routine') => {
    await target.getByRole('button', { name, exact:true }).first().tap()
    await target.getByRole('dialog', { name:'Edit task' }).getByRole('region', { name:'Components' }).waitFor()
  }
  const pickMode = async (p, saved = false) => {
    await p.getByRole('button', {name:'Add a component',exact:true}).tap()
    await p.getByRole('button', {name:'Existing task',exact:true}).tap()
    if (saved) {
      await p.getByTestId('saved-open').tap()
      if (await p.getByTestId('saved-inbox-chip').count()) throw new Error('an Inbox task was offered as a component')
      await p.getByTestId('saved-search-icon').tap()   // searching first, the same list picks a component
      await p.getByRole('button', {name:'Back',exact:true}).tap()
    }
  }
  const pickDay = async (p, name) => {
    await pickMode(p)
    await p.getByRole('button',{name:'Add '+name,exact:true}).tap()
  }
  const pickSaved = async (p, name) => {
    await pickMode(p, true)
    await p.getByTestId('saved-row').filter({hasText:name}).tap()
  }
  const entries = p => p.getByRole('region',{name:'Components'}).locator('ol').first().locator('li')

  await compose()
  const row = (user_id = UID) => table('kv_store').find(r => r.key === CP + DAY && r.user_id === user_id)
  const own = (id = 'r-routine-host') => row()?.value?.blocks?.[id]
  const layout = id => own(id)?.layout
  const check = async (name, fn, tries = 25) => {
    for (let i=0; i<tries && !await fn(); i++) await new Promise(resolve => setTimeout(resolve, 100))
    ok(name, await fn())
  }
  const button = name => page.getByRole('button', { name, exact:true })
  const columns = page.locator('.routine-editor-columns')
  const boxes = await columns.locator('h3').evaluateAll(nodes => nodes.map(n=>n.getBoundingClientRect().left))
  ok('normal editor has Subtasks left and Components right', boxes.length === 2 && boxes[0] < boxes[1])
  const draft = page.locator('.add-title-input:visible').first()
  await draft.fill('Unsaved routine draft')
  await pickMode(page)
  ok('Saved tasks pulses in timeline selection', await page.getByTestId('saved-open').evaluate(n=>n.classList.contains('component-pulse')))
  ok('fixed, recorded, location, split, and preexisting legacy sources are not offered', (await Promise.all(
    ['Fixed meeting','Recorded task','Observed drive','Split task','Historical layout'].map(n=>button('Add '+n).count())
  )).every(n=>n===0))
  await button('Add Brush teeth').tap()
  await check('returning from timeline selection retains the editor draft', async () => await draft.inputValue() === 'Unsaved routine draft')
  await draft.fill('Morning routine')
  await pickDay(page, 'Journal a line')
  await check('existing task IDs packed after the current component', () => JSON.stringify(layout()?.parts?.map(p=>[p.id,p.start])) === JSON.stringify([['c-rise',480],['c-journal',490]]))
  denyLayout = true
  await button('Move Journal a line up').tap()
  await check('a rejected layout write keeps the saved order', async () => await page.getByRole('alert').getByText(/layout could not be saved/).count() === 1 && layout()?.parts?.[0]?.id === 'c-rise')
  await button('Move Journal a line up').tap()
  await check('reordering moves the same task IDs without rewriting them', () => layout()?.parts?.[0]?.id === 'c-journal' && table('commitments').find(p=>p.id==='c-journal').time === '10:40:00' && table('kv_store').find(p=>p.key==='commitment_meta').value['c-journal'].description === 'Keep this note')
  denyLayout = true
  await pickSaved(page, 'Make tea')
  await check('a failed link leaves one unscheduled copy to pick, not a duplicate', async () =>
    await page.getByRole('alert').getByText(/copied here without a time/).count() === 1 &&
    await page.getByRole('region',{name:'Components'}).isVisible() &&
    layout()?.parts?.length === 2 &&
    table('commitments').filter(r=>r.text==='Make tea' && !r.time).length === 1)
  await pickDay(page, 'Make tea')
  await check('generated Saved repeat copies only once; its template and manual templates remain', () => layout()?.parts?.length === 3 && table('commitments').filter(p=>p.text==='Make tea').length === 1 && table('kv_store').find(p=>p.key==='task_templates')?.value?.length === 1 && table('kv_store').find(p=>p.key==='saved-repeat:r-tea')?.value?.status === 'saved')
  await pickSaved(page, 'A very long task')
  await check('overlap leaves fixed meeting and proposed saved task untouched', async () => await page.getByRole('alert').getByText(/Fixed meeting/).count() === 1 && !table('commitments').some(p=>p.text==='A very long task') && table('commitments').find(p=>p.id==='c-fixed').time==='08:46:00')
  await button('Close').tap()
  await reloaded(page)
  await check('reopened timeline shows each component once', async () => await page.locator('[data-task-row="c-rise"]').count() === 1 && await page.locator('[data-task-row="cp:'+UID+':'+DAY+':tpl-auto-repeat-r-tea"]').count()===1)
  // A component's time belongs to its block, so its ⋯ doesn't offer to take it off the day.
  await page.locator('[data-task-row="c-rise"]').getByRole('button',{name:/Brush teeth/}).first().tap()
  await button('More actions').tap()
  const partMenu = (await page.getByTestId('task-menu').getByRole('button').allInnerTexts()).map(x=>x.trim())
  ok('a component’s ⋯ has what applies to it and not Move to Inbox tasks', partMenu.includes('Duplicate') && partMenu.includes('Delete') && !partMenu.includes('Move to Inbox tasks'), partMenu.join())
  await page.keyboard.press('Escape')
  await button('Close').tap()
  await compose()
  await check('same ordered components reload from the durable layout', async () => (await entries(page).allTextContents()).map(t=>t.replace(/\s/g,'')).join('|').startsWith('Journala'))
  await button('Close').tap()
  await check('container band wraps to the last part', async () => await page.locator('[data-emin="525"]').count() > 0)
  await page.getByText('Calendar',{exact:true}).last().tap()
  await page.locator('.cal-cell.today-cell').tap()
  await check('Calendar reads the same composed times', async () => {
    const dated = page.locator('.cal-task-row')
    return /8:00 AM/.test(await dated.filter({ hasText:'Journal a line' }).first().innerText()) &&
      /8:20 AM/.test(await dated.filter({ hasText:'Brush teeth' }).first().innerText()) &&
      /8:30 AM/.test(await dated.filter({ hasText:'Make tea' }).first().innerText())
  })
  await page.locator('.cal-cell').filter({has:page.locator('.cal-day-num').getByText('15',{exact:true})}).tap()
  await check('next date gets no components just because the block repeats', async () => await page.locator('.cal-task-row').filter({ hasText:'Make tea' }).count() === 0)

  const a = await open(false), b = await open(false)
  await Promise.all([compose(a.page), compose(b.page, 'Afternoon reset')])
  const on = (p, name) => p.getByRole('button', { name, exact:true })
  await pickDay(b.page, 'Afternoon list')
  await Promise.all([on(a.page, 'Move Brush teeth up').tap(), pickDay(b.page, 'Pack the bag')])
  await check('separate same-day containers survive overlapping owner saves', () => layout()?.parts[0]?.id === 'c-rise' &&
    layout('r-second-host')?.parts.map(p => p.id).join(',') === 'c-noon,c-pm')
  ok('same key for another account is left untouched', row(OWNER2).value.rev === 'someone-elses-rev')
  await on(b.page, 'Close').tap()
  await reloaded(b.page)
  await compose(b.page)
  const rev = own().rev
  await on(a.page, 'Move Journal a line up').tap()
  await check('fresher same-layout edit is committed', () => own().rev !== rev && layout()?.parts[0]?.id === 'c-journal')
  const winner = own().rev
  await on(b.page, 'Move Brush teeth down').tap()
  await check('stale same-layout edit leaves winner and shows the losing order for review', async () =>
    await b.page.getByRole('alert').getByText(/changed on another screen/).count() === 1 &&
    await b.page.getByText('Your unsaved order',{exact:true}).count() === 1 &&
    own().rev === winner && layout()?.parts[0]?.id === 'c-journal')
  await check('stale editor has refreshed to winner, not stale prediction', async () =>
    (await entries(b.page).first().innerText()).includes('Journal a line'))
  await on(a.page,'Close').tap()
  await on(b.page,'Close').tap()
  await Promise.all([reloaded(a.page),reloaded(b.page)])
  await Promise.all([compose(a.page,'Afternoon reset'),compose(b.page,'Evening reset')])
  writeBarrier = []
  await Promise.all([pickDay(a.page,'Shared flexible review'),pickDay(b.page,'Shared flexible review')])
  await check('different blocks cannot reserve the same task concurrently', async () => {
    const holders = Object.values(row()?.value?.blocks || {}).filter(x => x?.layout?.parts?.some(p=>p.id==='c-shared'))
    return holders.length === 1 && (await a.page.getByRole('alert').getByText(/already uses/).count() + await b.page.getByRole('alert').getByText(/already uses/).count()) === 1
  })
  ok('the preexisting older layout was kept byte-for-byte', table('kv_store').find(r=>r.key==='block_parts')?.value?.blocks?.['r-routine-host'][0]?.from === 'c-fixed')
  let proof = await open(false)
  const proofRow = () => proof.page.locator('[data-task-row="c-rise"]')
  const pristine = JSON.stringify(row().value)
  table('commitments').push({id:'c-late-fixed',user_id:UID,text:'New fixed appointment',date:DAY,time:'08:27:00',duration_mins:5,cat:'meeting',done:false})
  await reloaded(proof.page)
  await check('a newly added fixed appointment suspends the composition without editing the saved order', async () =>
    await proofRow().getAttribute('data-start-mins')==='482' && JSON.stringify(row().value)===pristine)
  await proof.page.getByText('Calendar',{exact:true}).last().tap()
  await proof.page.locator('.cal-cell.today-cell').tap()
  await check('Calendar uses the same original-time fallback', async ()=>
    /8:02 AM/.test(await proof.page.locator('.cal-task-row').filter({hasText:'Brush teeth'}).first().innerText()))
  db.tables.commitments = table('commitments').filter(x => x.id !== 'c-late-fixed')
  const fixed = table('commitments').find(c=>c.id==='c-fixed')
  fixed.time='08:28:00'
  await proof.ctx.close()
  proof = await open(false)
  await check('a later edit to an existing fixed appointment also suspends the composition', async () =>
    await proofRow().getAttribute('data-start-mins')==='482' && JSON.stringify(row().value)===pristine)
  fixed.time='08:46:00'
  const host = table('recurring_tasks').find(o=>o.id==='r-routine-host')
  host.label='08:10 AM — Morning routine'
  await reloaded(proof.page)
  // Wait for the actual saved layout editor, not other optional network calls.
  await compose(proof.page)
  await check('an edited recurring host cannot leave children packed around its old time', async () =>
    await proofRow().getAttribute('data-start-mins')==='482' && JSON.stringify(row().value)===pristine)
  await check('the inactive saved order explains why it is not applied', async () =>
    await proof.page.getByRole('dialog').getByText(/scheduled start changed/).count() === 1)
  host.label='8:00 AM — Morning routine'
  await proof.ctx.close()

  // Learning longer steps cannot privately expand a composed slot on Today
  // while anchored Calendar/reminders still use the reserved interval.
  table('kv_store').push({ user_id:UID, key:'step_times', value:{
    runs:[{task:'c-journal',step:'s1',day:'2026-12-13',text:'Original step',ms:2400000,at:1}], plans:{}, subs:{},
  }})
  const fresh = await open(false)
  await check('a longer learned step does not resize the reserved container placement', async () =>
    /8:00 – 8:20 AM \(20 min\)/.test(await fresh.page.locator('[data-task-row="c-journal"]').innerText()) &&
    await fresh.page.locator('[data-task-row="c-rise"]').getAttribute('data-start-mins')==='500' &&
    await fresh.page.locator('[data-emin="525"]').count() > 0 && JSON.stringify(row().value)===pristine)
  const journal = fresh.page.locator('[data-task-row="c-journal"]')
  // Started from Focus Now before its time: it holds its place in the container.
  {
    const p = fresh.page, starts = () => p.locator('[data-task-row]').evaluateAll(els => JSON.stringify(els.map(e => [e.dataset.taskRow, e.dataset.startMins]).sort()))
    const was = await starts()
    await journal.getByRole('button', { name:'Focus Now', exact:true }).tap()
    await focusStart(p).waitFor()
    await check('looking at a component in Focus Now moves nothing', async () => await starts() === was)
    await startFocus(p)
    await check('starting it runs it where it is, with no question and nothing moved', async () =>
      await p.getByTestId('focus-steps').getByRole('button', { name:'Pause', exact:true }).isVisible() && await p.getByTestId('shift-choice').count() === 0 &&
      await starts() === was && JSON.stringify(row().value) === pristine && table('commitments').find(c => c.id === 'c-journal').time.startsWith('10:40'))
    await p.getByRole('button', { name:'Exit focus', exact:true }).tap()
  }
  await journal.getByTestId('task-check').first().tap()
  await check('ticking the composed row saves the original completion ID, not a synthetic part', () =>
    table('task_completions').some(r=>r.storage_key==='c-journal' && r.done===true) &&
    !table('task_completions').some(r=>String(r.storage_key||'').includes('part~')), 120)
  table('commitments').find(c=>c.id==='c-journal').time='11:20:00'
  await reloaded(fresh.page)
  await check('an external raw schedule edit cannot be hidden by an older placement', async ()=>
    await journal.count()===1 && await journal.getAttribute('data-start-mins')==='680')
  await fresh.page.getByText('Calendar',{exact:true}).last().tap()
  await fresh.page.locator('.cal-cell.today-cell').tap()
  await check('Calendar and Today expose the same changed original task time', async ()=>
    /11:20 AM/.test(await fresh.page.locator('.cal-task-row').filter({hasText:'Journal a line'}).first().innerText()))
  // Keep this case independent of the earlier write/rejection/concurrency
  // fixtures: those intentionally mutate completions and their subtask logs.
  await fresh.ctx.close()
  await a.ctx.close(); await b.ctx.close(); await ctx.close()
  const { ctx:seedContext } = await open()
  await seedContext.close()
  const extraPart = {id:'c-insight-copy',user_id:UID,text:'Template-based component',date:DAY,time:null,duration_mins:15,cat:'personal',done:false}
  table('commitments').push(extraPart, {id:'c-other-band',user_id:UID,text:'Unrelated late addition',date:DAY,time:'08:42:00',duration_mins:2,cat:'personal',done:false})
  table('task_completions').push({storage_key:'c-journal',done:false})
  const insightLayout = { rev:'container-for-insights', blocks:{'r-routine-host':{rev:'morning-for-insights',layout:{start:480,parts:[
    {id:'c-journal',start:480,dur:20,baseTime:'10:40'},
    {id:'c-rise',start:500,dur:10,baseTime:'08:02'},
    {id:extraPart.id,start:510,dur:15,baseTime:null},
  ]}}} }
  table('kv_store').push({user_id:UID,key:CP+DAY,value:insightLayout})
  const combined = await open(false)
  // An explicit unchecked component follows the reserved end. A late-added
  // ordinary task under the enlarged decorative band is not marked assumed.
  const setAt = text => combined.page.clock.setSystemTime(new Date(DAY+'T'+text+'-06:00'))
  const openInsights = async () => {
    await combined.page.locator('.nav-btn',{hasText:'Insights'}).first().dispatchEvent('click')
    await openView(combined.page, 'records')
  }
  const listed = async (title) => (await combined.page.getByTestId('task-one-offs').locator('li').allTextContents()).some(x=>x.includes(title))
  await setAt('08:12:00')
  await openInsights()
  await check('Insights does not infer a composed miss while its slot is still active', async ()=>!await listed('Journal a line'))
  await combined.page.clock.fastForward(33 * 60 * 1000)
  await combined.page.evaluate(() => window.dispatchEvent(new Event('bloom-day-edits')))
  await check('Insights uses the composed end and does not auto-check unrelated items in the stretched band', async () =>
    await listed('Journal a line') && await listed('Unrelated late addition'))
  table('commitments').push({id:'c-fixed-after-insights',user_id:UID,text:'Fixed insertion',date:DAY,time:'08:08:00',duration_mins:7,cat:'meeting',done:false})
  await reloaded(combined.page)
  await openInsights()
  await check('Insights reverts to the original uneclipsed start and end after a fixed conflict', async () =>
    await listed('Unrelated late addition') && !await listed('Journal a line') && JSON.stringify(row().value)===JSON.stringify(insightLayout))
  await combined.ctx.close()
  // A delayed list must not hold core hydration or offer edits with unknown
  // revisions. A later authenticated list can re-enable the already saved plan.
  const hydrationRow = p => p.locator('[data-task-row="c-journal"]')
  const canCompose = async p => {
    await p.getByRole('button',{name:'Morning routine',exact:true}).first().tap()
    await p.getByRole('dialog',{name:'Edit task'}).waitFor()
    const yes = await p.getByRole('button',{name:'Add a component',exact:true}).count()
    await p.getByRole('button',{name:'Close',exact:true}).first().tap()
    return yes > 0
  }
  db.tables.commitments = table('commitments').filter(x=>x.id!=='c-fixed-after-insights')
  holdList = true
  let held = await open(false,false)
  await check('Today renders the original source clock while the cloud layout index is still delayed', async () =>
    heldListReads.length > 0 && await hydrationRow(held.page).getAttribute('data-start-mins')==='640' && Date.now()-heldListStartedAt < 4000)
  ok('composition actions stay closed while the revision is unknown', !await canCompose(held.page))
  holdList = false
  for (const release of heldListReads.splice(0)) release()
  await check('the first timely authenticated read safely activates the same saved layout', async () =>
    await hydrationRow(held.page).getAttribute('data-start-mins')==='480')
  await held.ctx.close()

  holdList = true
  held = await open(false,false)
  await check('original time is visible before a hung index read times out', async () =>
    heldListReads.length > 0 && await hydrationRow(held.page).getAttribute('data-start-mins')==='640')
  await held.page.clock.fastForward(5500)
  holdList = false
  for (const release of heldListReads.splice(0)) release()
  await held.page.waitForTimeout(250)
  ok('a timed-out response cannot activate its late layout or erase the saved order',
    await hydrationRow(held.page).getAttribute('data-start-mins')==='640' && JSON.stringify(row().value)===JSON.stringify(insightLayout))
  await held.ctx.close()

  failList = true
  held = await open(false)
  await check('a failed list leaves Today usable at the original source clock', async () =>
    await hydrationRow(held.page).getAttribute('data-start-mins')==='640')
  failList = false
  await held.page.evaluate(() => window.dispatchEvent(new Event('online')))
  await check('a fresh owner-matched retry projects the prior layout without any write', async () =>
    await hydrationRow(held.page).getAttribute('data-start-mins')==='480' && JSON.stringify(row().value)===JSON.stringify(insightLayout), 100)
  await held.ctx.close()


  // Exercise the full creation workflow against real UI and durable fixture writes.
  const create = await open()
  const cp = create.page
  const cb = name => cp.getByRole('button',{ name, exact:true })
  const normal = cp.getByRole('dialog', {name:'Edit task'})
  const creation = cp.getByRole('dialog', {name:'New component'})
  const creationHost = 'c-component-create-host'
  table('commitments').push({id:creationHost,user_id:UID,text:'Evening practice',date:DAY,time:'20:00:00',duration_mins:60,cat:'personal',done:false})
  table('kv_store').find(x=>x.key==='commitment_meta').value[creationHost] = {block:true}
  await reloaded(cp)
  await compose(cp, 'Evening practice')
  await cb('Add a component').tap()
  await cb('New component').tap()
  await creation.getByPlaceholder("What's happening?").fill('Direct practice')
  await creation.getByPlaceholder(/Or type a duration/).fill('12')
  ok('new component uses normal task creation without requiring a start time', await creation.getByPlaceholder('Add subtask').count() === 1)
  await creation.getByRole('button', {name:/Add to today|New component/i}).tap()
  await check('direct creation returns to the original editor and persists one component', async () =>
    await normal.isVisible() && layout(creationHost)?.parts?.length === 1 &&
    table('commitments').filter(c=>c.text==='Direct practice').length === 1)
  await pickMode(cp, true)
  await cp.getByTestId('saved-new').tap()
  await cp.getByPlaceholder('Name this task').fill('Saved practice')
  await cp.getByText('Add duration', {exact:true}).tap()
  await cp.getByPlaceholder(/Or type a duration/).fill('13')
  await cb('Add to Saved tasks').tap()
  const savedPractice = cp.getByTestId('saved-row').filter({hasText:'Saved practice'})
  await check('new saved task rejoins highlighted choices without attaching automatically', async () =>
    await savedPractice.count() === 1 && await savedPractice.evaluate(n=>n.classList.contains('component-pulse')) && layout(creationHost)?.parts?.length === 1)
  await savedPractice.tap()
  await check('selecting the new saved row attaches exactly one copy', async () =>
    await normal.isVisible() && layout(creationHost)?.parts?.length === 2 &&
    table('commitments').filter(c=>c.text==='Saved practice').length === 1)
  await pickMode(cp, true)
  await cp.getByTestId('saved-new').tap()
  await cp.getByPlaceholder('Name this task').fill('Preset without length')
  await cb('Add to Saved tasks').tap()
  await cp.getByTestId('saved-row').filter({hasText:'Preset without length'}).tap()
  ok('a saved task without a duration opens prefilled normal creation', await creation.getByPlaceholder("What's happening?").inputValue() === 'Preset without length')
  await creation.getByPlaceholder(/Or type a duration/).fill('9')
  await creation.getByRole('button', {name:/Add to today|New component/i}).tap()
  await check('adding a duration places a single copy of the preset', async () =>
    await normal.isVisible() && layout(creationHost)?.parts?.length === 3 &&
    table('commitments').filter(c=>c.text==='Preset without length').length === 1)
  const beforeDetails = JSON.stringify(layout(creationHost))
  await normal.locator('.add-title-input').fill('Renamed evening practice')
  await cb('Save changes').tap()
  await check('ordinary title edits save without changing the composed schedule', async () =>
    !await normal.isVisible() && JSON.stringify(layout(creationHost))===beforeDetails &&
    table('commitments').find(c=>c.id===creationHost)?.text === 'Renamed evening practice')
  await cp.clock.fastForward(9 * 60 * 60 * 1000)
  await compose(cp)
  const futureButton = cb('Open next occurrence')
  ok('started repeating routine offers the next occurrence but cannot change its past layout', await futureButton.isVisible() && await cb('Add a component').count() === 0)
  await futureButton.tap()
  ok('next occurrence opens an editable routine', await cb('Add a component').isVisible())
  await create.ctx.close()

} finally { await browser.close(); server.close() }
if (errors.length || fail) { console.error(errors, failures); process.exitCode = 1 }
console.log(pass + ' container checks passed')
