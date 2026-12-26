// Real Assistant opened from Today, with synthetic records and a fake Supabase account.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-assistant-questions')
const PORT = 4692
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ab'
const EMAIL = 'fixture@example.com'
const DAY = '2026-12-10'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-assistant-questions', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

// ── stand-in Supabase (same shape as tests/offWork.browser.test.mjs) ──
const db = { tables: {} }; let planCalls = 0, planBody = null
const partsAsked = [], partsRead = []; let holdParts = true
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
    if (p === '/functions/v1/parse-event' && body?.read) {
      partsAsked.push(body)
      if (partsRead.length >= 3 && holdParts) return   // never answered: the app gets closed here
      partsRead.push(body.read)
      return setTimeout(() => json(200, { notes: [`note from ${body.read}`] }), 150)
    }
    if (p === '/functions/v1/parse-event') { planCalls++; planBody = body; return json(200, { summary: 'Example plan', actions: [] }) }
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
const tick = at(14, 7, 10)
const seed = signals => ({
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
  await page.clock.install({ time:tick })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(async ({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('bloom-assistant-queue', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('items', { keyPath:'id' })
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const tx = request.result.transaction('items', 'readwrite')
        tx.objectStore('items').put({ id:'failed-question', createdAt:Date.now(), today:'2026-12-10',
          command:'What’s my availability?', status:'error', error:'No action',
          photos:[{ id:'fixture-photo', url:'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' }] })
        tx.oncomplete = () => { request.result.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
    })
  }, { session, UID, EMAIL })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForLoadState('networkidle')
  return { ctx, page }
}

try {
  const { ctx, page } = await open([])
  await page.getByTestId('fab-more').click()
  const inMenu = await page.locator('.today-fab-item').allInnerTexts()
  ok('the ⋯ menu is the Thought journal and the Assistant', inMenu.map(x => x.trim()).join() === 'Thought journal,Assistant', inMenu.join())
  if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/today-menu.png' })
  await page.getByRole('button', { name:/AI assistant/ }).click()
  const plan = page.getByRole('button', { name:'Plan', exact:true })
  const ask = page.getByRole('button', { name:'Ask', exact:true })
  const queue = page.getByTestId('assistant-queue-tab')
  const answer = page.getByTestId('assistant-place-answer')
  await page.getByRole('textbox', { name:'Plan a task or event' }).fill('Add a test task')
  await queue.click()
  await page.getByRole('button', { name:'Open in Ask' }).click()
  await answer.getByText(/Paste the offered times/).waitFor()
  ok('original failed availability question opens in Ask with reference image', await page.getByRole('img', { name:'Reference photo 1' }).isVisible())
  ok('opening Ask never retries the planning request', planCalls === 0)
  await page.getByRole('textbox', { name:'Ask about your records' }).fill('2026-12-11 9:15 AM – 9:30 AM\n2026-12-11 10:00 AM – 10:30 AM')
  await page.getByRole('button', { name:'Get answer' }).click()
  await answer.getByText('Design review', { exact:true }).waitFor()
  ok('checks two proposed windows with correct adjacent boundary', await answer.getByText('No overlap found in Bloom').isVisible())
  ok('availability makes no plan or data change', planCalls === 0 && table('commitments').length === 1)
  await plan.click()
  ok('switching tabs keeps the Plan draft separate', await page.getByRole('textbox', { name:'Plan a task or event' }).inputValue() === 'Add a test task')
  const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')
  await page.locator('input[type=file][accept="image/*"]').last().setInputFiles({ name:'email.gif', mimeType:'image/gif', buffer:gif })
  await page.getByAltText('Attached').waitFor()
  await page.getByRole('textbox', { name:'Plan a task or event' }).fill('What’s my availability?')
  await page.getByRole('button', { name:'Plan it', exact:true }).click()
  await answer.getByText(/Paste the offered times/).waitFor()
  ok('new photo availability request routes to Ask without invoking planner', await ask.getAttribute('aria-pressed') === 'true' && planCalls === 0)
  await page.getByRole('textbox', { name:'Ask about your records' }).fill('How did jogging feel yesterday?')
  await page.getByRole('button', { name:'Get answer' }).click()
  await answer.getByText(/Checked on this device/).waitFor()
  ok('general record questions stay read-only', planCalls === 0)
  const partly = answer.getByText(/Some records haven’t loaded yet, so this may leave something out\./)
  ok('nothing about missing records when everything loaded', await partly.count() === 0)
  short = 'log_entries'
  await page.getByRole('textbox', { name:'Ask about your records' }).fill('How did kayaking feel yesterday?')
  await page.getByRole('button', { name:'Get answer' }).click()
  await answer.getByText(/kayaking feel/).waitFor()
  ok('an answer from a list that was cut short says so', await partly.waitFor({ timeout: 8000 }).then(() => true, () => false), await answer.innerText())
  if (process.env.SHOT_DIR) await answer.screenshot({ path: process.env.SHOT_DIR + '/ask-partly.png' })
  short = ''
  const screenshot = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1120; canvas.height = 340
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#111'; ctx.font = '38px sans-serif'
    ctx.fillText('Proposed meeting slots', 48, 78)
    ctx.fillText('2026-12-11 09:15 AM - 09:30 AM', 48, 157)
    ctx.fillText('2026-12-11 10:00 AM - 10:30 AM', 48, 225)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.getByTestId('ask-photo-input').setInputFiles({name:'synthetic-schedule.png', mimeType:'image/png', buffer:Buffer.from(screenshot,'base64')})
  await page.getByRole('img',{ name:'Reference photo 1' }).waitFor()
  await page.getByRole('button',{name:'Read dates on this device'}).click()
  try { await page.getByText('Review the proposed times').waitFor({timeout:55000}) }
  catch (e) { console.log('Fixture read result:', await page.getByText(/Couldn’t read the text|couldn’t identify complete|Reading the photo/).first().textContent({timeout:1000}).catch(()=>'no status')); throw e }
  ok('real OCR returns both proposed slots for review, without asking the planner', await page.getByRole('listitem').filter({ hasText:'2026-12-11' }).count() === 2 && planCalls === 0)
  await page.getByRole('button',{ name:'Use these times' }).click()
  ok('suggestions still require confirmation before comparing', (await page.getByRole('textbox',{name:'Ask about your records'}).inputValue()).includes('10:30 AM') && !(await answer.getByText('Design review',{exact:true}).isVisible()))
  await page.getByRole('button',{name:'Get answer'}).click()
  await answer.getByText('Design review',{exact:true}).waitFor()
  ok('reviewed screenshot times can be compared without changing any record', await answer.getByText('No overlap found in Bloom').isVisible() && table('commitments').length === 1 && planCalls === 0)
  await plan.click()
  ok('Plan still retains the original attachment', await page.getByAltText('Attached').isVisible())
  await queue.click()
  ok('original failed screenshot is not deleted or duplicated', await page.getByTestId('assistant-queue-item').count() === 1)
  // A scanned PDF has no words in it, so its pages go as pictures.
  await plan.click()
  await page.getByRole('button', { name:'Remove photo' }).click()
  const attach = page.getByTestId('assistant-doc-input'), sent = () => { const b = typeof planBody === 'string' ? JSON.parse(planBody) : planBody; return b.job || b }
  const upright = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'
  await attach.setInputFiles({ name:'blank.pdf', mimeType:'application/pdf', buffer:Buffer.from(upright) })
  ok('a blank PDF says it looks empty', await page.getByText('“blank.pdf” looks empty.').waitFor({ timeout:20000 }).then(() => true, () => false))
  await attach.setInputFiles(join(REPO, 'tests/fixtures/scanned-syllabus.pdf'))
  await page.getByRole('button', { name:'Remove scanned-syllabus.pdf' }).waitFor({ timeout:30000 })
  ok('a scanned PDF is added like any other file', await page.getByText('1 file added').isVisible() && await page.getByAltText('Attached').count() === 0)
  if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/scan-added.png' })
  await page.getByRole('textbox', { name:'Plan a task or event' }).fill('')
  await page.getByRole('button', { name:'Plan it', exact:true }).click()
  for (let i = 0; i < 100 && !planCalls; i++) await page.waitForTimeout(100)
  const job = planBody ? sent() : {}
  if (process.env.SCAN_OUT) (await import('node:fs')).writeFileSync(process.env.SCAN_OUT, JSON.stringify(job))
  ok('both pages go as pictures, two halves each', job.images?.length === 4 && job.images.every(i => i.data.startsWith('/9j/') && i.data.length < 600_000), job.images?.map(i => i.data.length).join())
  ok('and the request says which picture is which page', /picture 1: page 1, top half; .*picture 4: page 2, bottom half/.test(job.documents?.[0]?.text || '') && !job.documents[0].data, job.documents?.[0]?.text)
  // A long scan is read a few pages at a time, and closing Bloom halfway loses nothing.
  const PAGES = Number(process.env.LONG_PAGES || 24)
  const { mkdtempSync } = await import('node:fs'), { tmpdir } = await import('node:os')
  const long = join(mkdtempSync(join(tmpdir(), 'scan-')), 'handbook.pdf'), maker = await browser.newPage({ viewport:{ width:816, height:1056 }, deviceScaleFactor:1.5 })
  const printed = { 1:'<h1>CHEM 330 Laboratory Handbook, Spring 2027</h1><p>Lab meets Thursdays 1:30–4:20 pm in Tolliver Hall 207, from January 14 to April 22.</p>',
    9:'<p><b>Safety form</b> due Friday January 22 at the front desk.</p>', 13:'<p><b>Site visit</b> to the water plant: Saturday February 20, 9:15 am. Meet at the north gate.</p>', 14:'<p>There is no lab on Thursday March 18 (spring break).</p>', 22:'<p><b>Final notebook</b> due Wednesday April 28 by 5:00 pm, 25% of the grade.</p>' }
  const filler = 'Rinse all glassware with deionized water before use and record the mass of each sample to the nearest milligram. Keep solutions labeled and covered. Report spills to the instructor and follow the written procedure in order. '
  const shots = []
  for (let n = 1; n <= PAGES; n++) {
    await maker.setContent(`<body style="margin:0;padding:70px 80px;font:15px/1.5 serif;background:#f5f2ea">${printed[n] || ''}<h3>Section ${n}</h3>${`<p>${filler.repeat(2)}</p>`.repeat(6)}<p style="text-align:center">${n}</p>`)
    shots.push((await maker.screenshot({ type:'jpeg', quality:50 })).toString('base64'))
  }
  await maker.setContent(`<style>@page{size:816px 1056px;margin:0}body{margin:0}img{width:816px;height:1056px;display:block}</style>${shots.map(i => `<img src="data:image/jpeg;base64,${i}">`).join('')}`)
  await maker.pdf({ path: long, width:'816px', height:'1056px', printBackground:true }); await maker.close()
  planCalls = 0; planBody = null
  await plan.click()
  const began = Date.now()
  await attach.setInputFiles(long)
  ok('it counts the pages while it opens a long file', await page.getByText(new RegExp(`Reading the file… Page \\d+ of ${PAGES}`)).waitFor({ timeout:20000 }).then(() => true, () => false))
  await page.getByRole('button', { name:'Remove handbook.pdf' }).waitFor({ timeout:60000 })
  console.log(`  (${PAGES} pages opened in ${((Date.now() - began) / 1000).toFixed(1)}s)`)
  await page.getByRole('button', { name:'Plan it', exact:true }).click()
  const all = Math.ceil(PAGES / 5)
  ok('the queue says how far it is', await page.getByText(`Read 3 of ${all} parts`).waitFor({ timeout:20000 }).then(() => true, () => false))
  ok('and says to keep Bloom open for it, not that it can be closed', await page.getByText('Keep Bloom open until the parts are read.').isVisible() && await page.getByText(/Feel free to close|You can close this/).count() === 0)
  if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/long-scan.png' })
  await page.waitForTimeout(500)
  const first = partsRead.slice(); holdParts = false
  if (process.env.PARTS_OUT) (await import('node:fs')).writeFileSync(process.env.PARTS_OUT, JSON.stringify(partsAsked))
  await page.reload(); await page.waitForSelector('#root > *')
  for (let i = 0; i < 200 && !planCalls; i++) await page.waitForTimeout(100)
  const text = planBody ? sent().documents?.[0]?.text || '' : ''
  ok('after reopening it reads only what was left', partsRead.length === all && new Set(partsRead).size === all && first.length === 3, partsRead.join())
  ok('then makes one plan from every part, with no pictures left to send', planCalls === 1 && (text.match(/note from pages/g) || []).length === all && !sent().images?.length, text.slice(0, 300))
  ok('no page exceptions', errors.length === 0, errors.join(' '))
  await ctx.close()
} finally {
  await browser.close()
  await new Promise(r => server.close(r))
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exitCode = 1
