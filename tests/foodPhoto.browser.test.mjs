// A food photo from the tap to the log, against a stand-in server. Synthetic
// drawn pictures, a made-up account and made-up places; nothing leaves the machine.
import { openBlobMenu, tapLogFood, tapPhoto, moreHasNoFood } from './_blobMenu.mjs'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFoodEntries } from '../src/lib/foodIntake.js'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-food-photo')
const PORT = Number(process.env.FOOD_PORT || 4711)
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000ac'
const EMAIL = 'fixture@example.com'
const sent = []; let reader = {}

if (!process.env.FOOD_BUILT) execFileSync('npx', ['vite', 'build', '--outDir', 'dist-food-photo', '--logLevel', 'error'], {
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
    if (p === '/functions/v1/parse-meal') {
      if (req.method === 'GET') return json(200, { available:!reader.off })
      sent.push({ body, headers: req.headers })
      if (reader.down) return req.socket.destroy()
      return setTimeout(() => { try { json(reader.status || 200, reader.reply) } catch {} }, reader.wait || 0)
    }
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
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
const errors = []
const SHOTS = process.env.SHOT_DIR
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m)
const NOW = at(10, 13, 12)
const BOWL = { kind:'meal', name:'Chicken rice bowl', items:[], size:'meal', fits:['lunch', 'dinner'], shared:false, portion:'1 bowl', kcalLow:600, kcalHigh:850, nutrients:{ protein:35, fiber:6, carbs:80, fat:22, sodium:900, caffeine:0 }, sure:'high' }

const ping = (d, h, m, lat) => ({ user_id:UID, task_id:'', kind:'ping', lat, lng:20, at:at(d, h, m).toISOString() })
const signal = (d, h, name) => ({ user_id:UID, task_id:name, kind:'signal', lat:null, lng:null, at:at(d, h).toISOString() })
const seed = () => ({
  place_events: [signal(8, 22, 'active'), signal(9, 7, 'active'), ping(9, 12, 0, 10), ping(9, 13, 0, 10), ping(9, 14, 0, 11), signal(9, 22, 'active'), signal(10, 7, 'active'), ping(10, 12, 40, 10), ping(10, 13, 5, 10)],
  kv_store: [{ user_id:UID, key:'wellness_mind', value:{ since:at(1, 0).getTime(), rules:{ morning:false, goodnight:false, care:false, askCheckins:false, askMissed:false, askLateNights:false, askBody:false } } }],
})
async function open({ width = 390, height = 844, yes = false, off = false, scheme = 'light', data = null } = {}) {
  db.tables = { ...seed(), ...(data || {}) }; sent.length = 0; reader = { reply:BOWL, off }
  const ctx = await browser.newContext({ viewport:{ width, height }, isMobile:true, hasTouch:true, colorScheme:scheme, deviceScaleFactor:SHOTS ? 2 : 1, serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN + '/') ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time:NOW })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL, yes }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id:UID, email:EMAIL, at:Date.now() }))
    localStorage.setItem('bloom_saved_places', JSON.stringify([{ id:'p1', name:'Test Cafe', lat:10, lng:20, radius:100, kind:'food' }]))
    if (yes) localStorage.setItem('bloom_food_ai:' + UID, 'yes')
  }, { session, UID, EMAIL, yes })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *'); await page.waitForLoadState('networkidle')
  return { ctx, page, card:page.getByTestId('food-card') }
}
// A drawn plate, as a JPEG, with a camera's details put into it.
async function plate(page, { takenAt = null, gps = false, tint = '#C98B4A' } = {}) {
  const b64 = await page.evaluate((tint) => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 700
    const x = c.getContext('2d'), dot = (a, b, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill() }
    x.fillStyle = '#D9C7B0'; x.fillRect(0, 0, 900, 700); dot(450, 350, 300, '#fff'); dot(450, 350, 250, '#F4EBDD')
    for (let i = 0; i < 40; i++) dot(340 + (i * 37) % 150, 250 + (i * 53) % 200, 16, '#FFF8E7')
    for (let i = 0; i < 9; i++) dot(530 + (i * 41) % 110, 250 + (i * 29) % 120, 34, tint)
    for (let i = 0; i < 12; i++) dot(500 + (i * 31) % 130, 420 + (i * 17) % 80, 20, '#5C8F4B')
    return c.toDataURL('image/jpeg', .85).split(',')[1]
  }, tint)
  const jpg = Buffer.from(b64, 'base64')
  if (!takenAt && !gps) return jpg
  const b = Buffer.alloc(500), T = 10
  b.writeUInt16BE(0xFFE1, 0); b.writeUInt16BE(498, 2); b.write('Exif\0\0', 4, 'latin1'); b.write('II', T, 'latin1')
  const u16 = (o, n) => b.writeUInt16LE(n, T + o), u32 = (o, n) => b.writeUInt32LE(n, T + o), row = (o, t, y, n, v) => { u16(o, t); u16(o + 2, y); u32(o + 4, n); u32(o + 8, v) }
  u16(2, 42); u32(4, 8); u16(8, 2); row(10, 0x8769, 4, 1, 60); row(22, 0x8825, 4, 1, 120); u16(60, 1); row(62, 0x9003, 2, 20, 200)
  const p2 = n => String(n).padStart(2, '0'), d = takenAt || NOW
  b.write(typeof d === 'string' ? d : `${d.getFullYear()}:${p2(d.getMonth() + 1)}:${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:00`, T + 200, 'latin1')
  if (gps) { u16(120, 4); row(122, 1, 2, 2, 0); b.write('N', T + 130); row(134, 2, 5, 3, 300); row(146, 3, 2, 2, 0); b.write('E', T + 154); row(158, 4, 5, 3, 340)
    ;[[300, 10], [340, 20]].forEach(([o, g]) => [g, 0, 0].forEach((v, i) => { u32(o + i * 8, v); u32(o + i * 8 + 4, 1) })) }
  return Buffer.concat([jpg.subarray(0, 2), b, jpg.subarray(2)])
}
// Log food, then its photo button: the phone's own picker comes from that tap.
const camera = async (page) => { await tapLogFood(page); return tapPhoto(page) }
const sheetOf = (page) => page.getByRole('dialog', { name:'Log food', exact:true })
const more = (page) => page.getByTestId('food-when').click()
async function choose(page, buffer, name = 'IMG_PRIVATE_NAME.jpg') {
  await (await camera(page)).setFiles({ name, mimeType:'image/jpeg', buffer })
}
const entries = async (page) => { await page.clock.runFor(300); await page.waitForTimeout(350); return Object.values(readFoodEntries(table('kv_store').find(r => r.key === 'wellness_food_intake')?.value)) }
const state = (page, s) => page.locator(`[data-testid="food-card"][data-state="${s}"]`).waitFor()
const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path:`${SHOTS}/${name}.png` }) } }
const only = (process.env.FOOD_PART || '').split(',').filter(Boolean)
const part = async (name, group, fn) => { if (only.length && !only.includes(group)) return; console.log(`\n— ${name} —`); try { await fn() } catch (e) { ok(`${name}: ran to the end`, false, String(e?.message || e).slice(0, 700)) } }

// Clothes from a photo, in Tomorrow's outfit (components/Wardrobe.jsx): the same server reads them.
await part('a photo of clothes fills your wardrobe', 'w', async () => {
  const rules = { morning:false, wakeTime:'07:26', care:false, askCheckins:false, askMissed:false, askLate:false, askApps:false, askLateNights:false, askBody:false, parts:{ night:{ outfit:true } } }
  const { ctx, page } = await open({ data:{ kv_store:[{ user_id:UID, key:'wellness_mind', value:{ since:at(1, 0).getTime(), rules } }] } })
  const saved = async () => { await page.clock.runFor(1500); await page.waitForTimeout(350); return table('kv_store').find(r => r.key === 'wellness_mind').value }
  const more = async (name) => { await page.goto(ORIGIN + BASE); await page.waitForLoadState('networkidle'); await page.getByRole('button', { name:'Settings' }).first().click(); await page.getByRole('button', { name:'More', exact:true }).last().click(); await page.getByTestId('settings-more').getByRole('button', { name }).first().click(); await page.clock.runFor(600) }
  const night = async () => { await page.goto(ORIGIN + BASE); await page.waitForLoadState('networkidle'); await page.clock.runFor(1000); await page.getByTestId('rail-bang').click(); await page.waitForTimeout(300); if (await page.getByTestId('nudge-skip').count()) await page.getByTestId('nudge-skip').click(); for (let i = 0; i < 9 && !(await page.locator('.fl-page.in [data-testid=outfit]').count()); i++) { await page.clock.runFor(1600); await page.evaluate(() => document.querySelector('[data-testid=flow-next]')?.click()); await page.clock.runFor(1600) } }
  await page.clock.setSystemTime(at(10, 23, 0)); await night()
  if (SHOTS) await page.screenshot({ path:SHOTS + '/wd-0.png' })
  page.setDefaultTimeout(8000); const box = page.getByTestId('outfit'); await box.waitFor()
  reader.reply = { kind:'clothes', clothes:[{ kind:'sweater', color:'#3f7a5a', color2:'#f4ead2', pattern:'stripes', name:'Green sweater' }, { kind:'skirt', color:'#7d3550', color2:'#f3d9c8', pattern:'floral', name:'Rose skirt' }, { kind:'boots', color:'#6b4a35', color2:'', pattern:'plain', name:'Brown boots' }, { kind:'spaceship', color:'#000000' }] }
  await page.getByTestId('wd-add').tap(); await page.getByTestId('wd-ask').waitFor()
  ok('asked first, and nothing sent', sent.length === 0); await shot(page, 'wd-ask')
  let picker = page.waitForEvent('filechooser'); await page.getByTestId('wd-yes').tap()
  await (await picker).setFiles({ name:'IMG_PRIVATE_NAME.jpg', mimeType:'image/jpeg', buffer:await plate(page, { takenAt:NOW, gps:true }) })
  await box.getByLabel('Green sweater', { exact:true }).waitFor()
  ok('only a redrawn copy went, asked for clothes', sent.length === 1 && sent[0].body.look === 'clothes' && Object.keys(sent[0].body).sort().join() === 'image,look' && !/PRIVATE/.test(JSON.stringify(sent[0].body)) && !Buffer.from(sent[0].body.image, 'base64').includes('Exif'))
  let m = await saved(), ids = Object.keys(m.wardrobe || {})
  ok('three pieces joined the wardrobe, in their own colors', ids.length === 3 && Object.values(m.wardrobe).some(p => p.kind === 'sweater' && p.color === '#3f7a5a' && p.pattern === 'stripes'), JSON.stringify(m.wardrobe))
  ok('and they’re tomorrow’s outfit', m.outfits?.['2026-12-11']?.items.length === 3 && ids.every(i => m.outfits['2026-12-11'].items.includes(i)), JSON.stringify(m.outfits))
  ok('laid out in its real color', await page.locator('.outfit-on [data-kind=sweater] svg').evaluate(e => e.style.getPropertyValue('--gt')) === '#3f7a5a')
  ok('nothing runs off the side', await page.locator('.fl-page.in').evaluate(e => e.scrollWidth - e.clientWidth) <= 0); await page.clock.runFor(1500); await shot(page, 'wd-outfit')
  picker = page.waitForEvent('filechooser'); await page.getByTestId('wd-add').tap(); await (await picker).setFiles({ name:'b.jpg', mimeType:'image/jpeg', buffer:await plate(page) }); await page.waitForTimeout(500)
  m = await saved(); ok('the same clothes again: no copies, and no second question', sent.length === 2 && Object.keys(m.wardrobe).length === 3, Object.keys(m.wardrobe).length)
  reader.reply = { kind:'clothes', clothes:[] }; picker = page.waitForEvent('filechooser'); await page.getByTestId('wd-add').tap(); await (await picker).setFiles({ name:'c.jpg', mimeType:'image/jpeg', buffer:await plate(page) })
  ok('a photo with no clothes says so', /No clothes found/.test(await page.locator('.wd-said').innerText())); reader.status = 502; reader.reply = {}
  picker = page.waitForEvent('filechooser'); await page.getByTestId('wd-add').tap(); await (await picker).setFiles({ name:'d.jpg', mimeType:'image/jpeg', buffer:await plate(page) }); await page.getByText('couldn’t be read').waitFor(); ok('one that can’t be read says so, and changes nothing', Object.keys((await saved()).wardrobe).length === 3)
  // Settings → More → Wardrobe: change a piece, take one out, add by hand.
  await more(/^Wardrobe/)
  const w = page.getByTestId('wardrobe'); await w.waitFor(); await page.clock.runFor(800); await shot(page, 'wd-page')
  await w.getByLabel('Rose skirt').tap(); await page.getByTestId('wd-editor').waitFor(); await page.clock.runFor(600); await shot(page, 'wd-edit')
  await page.getByTestId('wd-editor').locator('[data-kind=dress]').tap(); await page.getByTestId('wd-name').fill('Rose dress'); await page.getByTestId('wd-save').tap()
  m = await saved(); ok('a piece can be corrected', Object.values(m.wardrobe).some(p => p.kind === 'dress' && p.name === 'Rose dress') && Object.keys(m.wardrobe).length === 3)
  await w.getByLabel('Brown boots').tap(); await page.getByTestId('wd-remove').tap(); m = await saved(); ok('or taken out', Object.keys(m.wardrobe).length === 2)
  await w.getByTestId('wd-hand').tap(); await page.getByTestId('wd-editor').locator('[data-kind=hat]').tap(); await page.getByTestId('wd-save').tap(); m = await saved(); ok('or added by hand', Object.values(m.wardrobe).some(p => p.kind === 'hat'))
  await w.getByTestId('wd-off').tap(); ok('reading photos can be turned off', await page.evaluate(k => localStorage.getItem(k), 'bloom_clothes_ai:' + UID) === null); await ctx.close()
})

await part('the choice comes first', 'a', async () => {
  const { ctx, page, card } = await open()
  const c = await camera(page)
  ok('the photo button opens the phone’s own picker, camera and library both', await page.locator('#food-photo-input').evaluate(e => e.accept === 'image/*' && !e.hasAttribute('capture')))
  await c.setFiles({ name:'IMG_PRIVATE_NAME.jpg', mimeType:'image/jpeg', buffer:await plate(page, { takenAt:NOW, gps:true }) })
  const ask = page.getByRole('dialog', { name:'Fill in food' }); await ask.waitFor()
  ok('nothing is sent or saved before you choose', sent.length === 0 && (await entries(page)).length === 0)
  await page.clock.runFor(1500); await shot(page, 'consent')
  ok('nothing lies over the two choices', await ask.getByRole('button').evaluateAll(bs => bs.every(b => { const r = b.getBoundingClientRect(); return [.1, .5, .9].every(k => b.contains(document.elementFromPoint(r.x + r.width * k, r.y + r.height / 2))) })))
  await ask.getByRole('button', { name:'Log without AI', exact:true }).click()
  const sheet = sheetOf(page); await sheet.getByRole('button', { name:'Change photo' }).waitFor()
  ok('without AI: the photo is on the sheet, at its own time, and nothing is sent', sent.length === 0 && /1:12 PM/.test(await page.getByTestId('food-when').innerText()), await sheet.innerText())
  ok('and nothing is saved, so it isn’t counted as a meal', (await entries(page)).length === 0)
  ok('the no isn’t kept', await page.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('bloom_food_ai:'))))
  await sheet.getByLabel('Food', { exact:true }).fill('Toast'); await more(page); await sheet.getByLabel('How much').selectOption('later')
  await sheet.getByRole('button', { name:'Save', exact:true }).click(); await sheet.waitFor({ state:'detached' })
  let e = (await entries(page))[0]
  ok('kept as not eaten yet, it doesn’t count', e.food === 'Toast' && e.eatenAt === null)
  await tapLogFood(page); await sheet.getByRole('button', { name:'Earlier', exact:true }).click(); await sheet.getByRole('button', { name:/^Toast.*not confirmed/ }).click()
  await sheet.getByRole('button', { name:'Save as eaten', exact:true }).click(); await sheet.waitFor({ state:'detached' }); e = (await entries(page))[0]
  ok('saved as eaten later, it’s logged at the photo’s time', e.food === 'Toast' && new Date(e.eatenAt).getHours() === 13 && sent.length === 0, JSON.stringify(e))
  const undo = () => page.getByTestId('undo-toast').getByRole('button', { name:'Undo', exact:true }).click()
  await undo(); ok('Undo makes it not eaten again', (await entries(page))[0].eatenAt === null)
  await tapLogFood(page); await sheet.getByRole('button', { name:'Earlier', exact:true }).click(); await sheet.getByRole('button', { name:/^Toast/ }).click()
  await sheet.getByRole('button', { name:'Delete this entry' }).click(); await sheet.waitFor({ state:'detached' })
  ok('Delete takes it out', (await entries(page)).length === 0)
  await (await camera(page)).setFiles({ name:'IMG_PRIVATE_NAME.jpg', mimeType:'image/jpeg', buffer:await plate(page, { takenAt:NOW, gps:true }) })
  await page.getByRole('button', { name:'Fill it in for me', exact:true }).click(); await state(page, 'eaten')
  ok('one copy is sent', sent.length === 1)
  const raw = Buffer.from(sent[0].body.image, 'base64'), text = raw.toString('latin1')
  ok('only the picture: no other field', Object.keys(sent[0].body).join() === 'image' && raw[0] === 0xFF && raw[1] === 0xD8)
  ok('its time, place and file name are gone', !text.includes('Exif') && !text.includes('2026:12') && !JSON.stringify(sent[0]).includes('PRIVATE_NAME'))
  await ctx.close()
})
await part('turning it off', 'a', async () => {
  const { ctx, page, card } = await open({ yes:true })
  reader.wait = 4000
  await choose(page, await plate(page, { takenAt:at(10, 12, 50) })); await state(page, 'reading')
  ok('while it reads, it says who reads it', /Uses Gemma on Cloudflare/.test(await card.innerText()))
  await page.waitForTimeout(300)
  await page.evaluate((UID) => { localStorage.removeItem('bloom_food_ai:' + UID); window.dispatchEvent(new CustomEvent('bloom-food-ai')) }, UID)
  await state(page, 'unread')
  ok('turned off mid-way: the answer isn’t used', (await entries(page))[0].foodNameMissing)
  await card.getByRole('button', { name:'Close' }).click()
  await page.reload({ waitUntil:'networkidle' }); await page.clock.runFor(60000)
  ok('and the photo is never sent again by itself', sent.length === 1)
  await ctx.close()
})
await part('a clear meal', 'b', async () => {
  const { ctx, page, card } = await open({ yes:true })
  await choose(page, await plate(page, { takenAt:NOW }))
  await state(page, 'eaten')
  const t = await card.innerText()
  ok('name, meal, time and place', /Chicken rice bowl\s+Lunch · 1:12 PM · Test Cafe\s+About 600–850 kcal · 35 g protein · 6 g fiber\s+Estimated for 1 bowl/.test(t), t)
  let e = await entries(page)
  ok('one entry, marked as worked out', e.length === 1 && e[0].inferred && e[0].slot === 'lunch' && !e[0].amount && e[0].servings === null, JSON.stringify(e))
  await card.getByRole('button', { name:'Close' }).click()
  await choose(page, await plate(page, { takenAt:NOW }))
  const sheet = sheetOf(page)
  await sheet.getByText('Already in your food log').waitFor()
  ok('the same photo again is the same entry, and isn’t sent again', (await entries(page)).length === 1 && sent.length === 1 && await sheet.getByLabel('Food', { exact:true }).inputValue() === 'Chicken rice bowl')
  ok('the sheet shows it all, with nothing to fill in', /About 600–850 kcal · 35 g protein · 6 g fiber\s+80 g carbs · 22 g fat · 900 mg sodium · Estimated for 1 bowl/.test(await sheet.getByTestId('food-facts').innerText()), await sheet.innerText())
  await more(page)
  await sheet.getByLabel('Food', { exact:true }).fill('Burrito bowl'); await sheet.getByLabel('How much').selectOption('half'); await sheet.getByRole('button', { name:'Save', exact:true }).click()
  await sheet.waitFor({ state:'detached' }); const f = (await entries(page))[0]
  ok('a correction changes only that', f.food === 'Burrito bowl' && f.amount === 'half' && f.eatenAt === e[0].eatenAt && f.slot === 'lunch' && f.checked.join() === 'food,amount' && f.id === e[0].id, JSON.stringify(f))
  await state(page, 'eaten'); await card.getByRole('button', { name:'Close' }).click()
  await choose(page, await plate(page, { takenAt:at(9, 12, 30), tint:'#A0522D' })); await state(page, 'eaten')
  const u = await card.innerText()
  ok('an older photo: its own day, its own place, your name for it', /Burrito bowl\s+Lunch · Dec 9, 12:30 PM · Test Cafe/.test(u), u)
  await card.getByRole('button', { name:'Undo', exact:true }).click(); await card.waitFor({ state:'detached' })
  ok('Undo takes out only that one', (await entries(page)).map(x => x.food).join() === 'Burrito bowl')
  await tapLogFood(page)
  await page.getByRole('button', { name:'Earlier', exact:true }).click(); await page.locator('.food-sheet').getByRole('button', { name:/^Burrito bowl/ }).click()
  ok('it opens again from the list', await sheet.getByLabel('Food', { exact:true }).inputValue() === 'Burrito bowl')
  await more(page); const was = await sheet.getByLabel('Where').inputValue()
  await sheet.getByLabel('Time', { exact:true }).fill('8:00 AM')
  ok('a new time moves the meal and the place with it', await page.getByTestId('food-when').innerText() === 'Breakfast · 8:00 AM' && was === 'Test Cafe' && await sheet.getByLabel('Where').inputValue() === '', await page.getByTestId('food-when').innerText())
  await ctx.close()
})
await part('a word', 'b', async () => {
  const { ctx, page, card } = await open()
  const sheet = sheetOf(page), type = async w => { await tapLogFood(page); await sheet.getByLabel('Food', { exact:true }).fill(w); await sheet.getByRole('button', { name:'Save', exact:true }).click(); await sheet.waitFor({ state:'detached' }) }
  reader.reply = { ...BOWL, name:'Lentil soup', kcalLow:180, kcalHigh:260, nutrients:{ protein:12, fiber:9 } }
  await type('Lentil soup')
  const ask = page.getByRole('dialog', { name:'Fill in food' }); await ask.waitFor()
  ok('it asks once first: saved already, nothing sent', sent.length === 0 && (await entries(page)).length === 1)
  await ask.getByRole('button', { name:'Log without AI' }).click()
  await type('Crackers'); await page.waitForTimeout(500)
  ok('a no isn’t asked about again, and nothing is sent', !await ask.count() && sent.length === 0 && (await entries(page)).length === 2)
  await page.evaluate(UID => localStorage.setItem('bloom_food_ai:' + UID, 'yes'), UID)
  await type('Lentil  stew'); await state(page, 'eaten'); await card.getByTestId('food-facts').waitFor()
  ok('one word in, everything else filled in', /Lentil\s+stew\s+Lunch · 1:1\d PM.*\s+About 180–260 kcal · 12 g protein · 9 g fiber\s+Estimated for 1 bowl/.test(await card.innerText()), await card.innerText()); await shot(page, 'typed')
  ok('only the word was sent', sent.length === 1 && Object.keys(sent[0].body).join() === 'food')
  const stew = (await entries(page)).find(e => /stew/.test(e.food))
  ok('and it’s kept with the entry', stew.nutrition?.protein === 12 && stew.nutrition.portion === '1 bowl', JSON.stringify(stew))
  await card.getByRole('button', { name:'Close' }).click()
  await type('Lentil  stew'); await page.waitForTimeout(300)
  ok('the same food again uses what’s known, and sends nothing', sent.length === 1 && (await entries(page)).filter(e => e.nutrition).length === 2)
  reader.reply = { ...BOWL, name:'Half a bagel', portion:'half a bagel', kcalLow:120, kcalHigh:180, nutrients:{} }
  await tapLogFood(page); await sheet.getByRole('button', { name:'Earlier', exact:true }).click(); await sheet.getByRole('button', { name:/^Lentil/ }).first().click()
  await sheet.getByLabel('Food', { exact:true }).fill('Half a bagel')
  ok('changing the food drops the old numbers', !await sheet.getByTestId('food-facts').count())
  await sheet.getByRole('button', { name:'Save', exact:true }).click(); await card.getByText('Estimated for half a bagel').waitFor()
  await card.getByRole('button', { name:'Undo', exact:true }).click(); await card.waitFor({ state:'detached' })
  const back = await entries(page)
  ok('Undo puts back the food and its numbers', back.length === 4 && !back.some(e => e.food === 'Half a bagel') && back.filter(e => e.nutrition?.protein === 12).length === 2, JSON.stringify(back.map(e => e.food)))
  reader.down = true; await type('Mystery'); await card.getByText('Saved. Bloom couldn’t estimate this one.').waitFor()
  ok('when it can’t be read it’s still logged', (await entries(page)).some(e => e.food === 'Mystery' && e.eatenAt))
  await ctx.close()
})
await part('times that can’t be trusted', 'b', async () => {
  const { ctx, page, card } = await open({ yes:true })
  for (const [name, o] of [['no time in the photo', { tint:'#111111' }], ['a time still to come', { takenAt:at(12, 9), tint:'#222222' }], ['a broken time', { takenAt:'0000:00:00 00:00:00', tint:'#333333' }]]) {
    await choose(page, await plate(page, o)); await state(page, 'when')
    const t = await card.innerText(), e = (await entries(page))[0]
    ok(`${name}: “Photo added”, no place, not counted`, /Photo added at 1:1\d PM/.test(t) && !/Test Cafe|Lunch/.test(t) && e.eatenAt === null && !e.place, t)
    if (name === 'a broken time') {
      await card.getByRole('button', { name:'Just now', exact:true }).click(); await state(page, 'eaten')
      const j = (await entries(page))[0]
      ok('“Just now” counts it at this time', j.timeFrom === 'you' && Math.abs(j.eatenAt - NOW) < 600000 && j.checked.includes('when'))
    }
    await card.getByRole('button', { name:'Undo', exact:true }).click(); await card.waitFor({ state:'detached' })
  }
  await ctx.close()
})
await part('two different shots in the same second', 'b', async () => {
  const { ctx, page, card } = await open({ yes:true })
  for (const tint of ['#123456', '#654321']) { await choose(page, await plate(page, { takenAt:NOW, tint })); await state(page, 'eaten'); await card.getByRole('button', { name:'Close' }).click() }
  ok('are two entries', (await entries(page)).length === 2)
  await ctx.close()
})
await part('not clearly eaten', 'c', async () => {
  const { ctx, page, card } = await open({ yes:true })
  let n = 0
  for (const [name, more] of [['a closed package', { kind:'package' }], ['a menu', { kind:'menu' }], ['a screenshot', { kind:'screenshot' }], ['one it isn’t sure of', { sure:'low' }], ['shared dishes', { shared:true, name:'Dumplings and noodles' }]]) {
    reader.reply = { ...BOWL, ...more }
    await choose(page, await plate(page, { takenAt:at(10, 13, n), tint:`#${n}${n}8844` })); n++
    await state(page, 'ask')
    const e = (await entries(page)).find(x => x.eatenAt === null && !x.answer)
    ok(`${name}: asks, counts nothing, no calories shown`, await card.getByText('Did you eat or drink this?').isVisible() && e && !/kcal/.test(await card.innerText()))
    const answer = ['Yes', 'Not yet', 'No, just a photo', 'Not yet', 'Yes'][n - 1]
    await card.getByRole('button', { name:answer, exact:true }).click(); await state(page, ['eaten', 'notyet', 'no', 'notyet', 'eaten'][n - 1])
    ok(`“${answer}” ${answer === 'Yes' ? 'counts it' : 'doesn’t count it'}`, ((await entries(page)).find(x => x.id === e.id).eatenAt !== null) === (answer === 'Yes'))
    await card.getByRole('button', { name:'Close' }).click()
  }
  reader.reply = { ...BOWL, kind:'package' }
  const before = (await entries(page)).length
  await choose(page, await plate(page, { takenAt:at(10, 13, 9), tint:'#0a0a0a' })); await state(page, 'ask'); await card.getByRole('button', { name:'Close' }).click()
  ok('closing the question keeps the photo, still not counted', (await entries(page)).filter(e => e.eatenAt === null && !e.answer).length === 1 && (await entries(page)).length === before + 1)
  await choose(page, await plate(page, { takenAt:at(10, 13, 9), tint:'#0a0a0a' })); await sheetOf(page).getByText('Already in your food log.').waitFor()
  ok('the same photo again opens that entry, still not counted', await sheetOf(page).getByRole('button', { name:'Save as eaten', exact:true }).isVisible() && (await entries(page)).length === before + 1)
  await page.getByRole('button', { name:'Delete this entry' }).click(); await sheetOf(page).waitFor({ state:'detached' })
  ok('Delete takes it out', (await entries(page)).length === before)
  await choose(page, await plate(page, { takenAt:at(10, 13, 10), tint:'#0b0b0b' })); await state(page, 'ask')
  await card.getByRole('button', { name:'Remove photo', exact:true }).click(); await card.waitFor({ state:'detached' })
  ok('Remove photo on the question takes it out', (await entries(page)).length === before)
  await ctx.close()
})
await part('no signal, and a reader that fails', 'c', async () => {
  const { ctx, page, card } = await open({ yes:true })
  for (const [name, r] of [['no answer', { down:true }], ['busy', { status:503, reply:{ error:'x' } }], ['no count to check', { status:429, reply:{ status:'quota' } }], ['nonsense', { reply:{ hello:1 } }], ['no food', { reply:{ ...BOWL, kind:'none', name:'' } }]]) {
    reader = r
    await choose(page, await plate(page, { takenAt:at(10, 13, 1) })); await state(page, 'unread')
    ok(`${name}: saved, and says it couldn’t tell`, /Food photo saved\s+Bloom couldn’t identify the food yet\./.test(await card.innerText()) && (await entries(page))[0].eatenAt === null)
    await card.getByRole('button', { name:'Undo', exact:true }).click(); await card.waitFor({ state:'detached' })
  }
  const before = sent.length
  await ctx.setOffline(true)
  await choose(page, await plate(page, { takenAt:at(10, 13, 1) })); await state(page, 'unread')
  ok('offline: says it is saved', /Food photo saved/.test(await card.innerText()))
  await ctx.setOffline(false); await page.clock.runFor(120000); await page.waitForTimeout(500)
  ok('back online: the entry syncs, the photo isn’t sent without you', sent.length === before && (await entries(page)).length === 1, `${sent.length} ${before} ${(await entries(page)).length}`)
  await ctx.close()
})
await part('beside what was already logged', 'd', async () => {
  const bare = { id:'food-ate-1', food:'Lunch', foodNameMissing:true, slot:'lunch', recordedAt:1, updatedAt:at(10, 13).getTime(), photoAt:null, photoSource:null, eatenAt:at(10, 13).getTime(), servings:null, labelKcal:null, servingSize:'', labelSource:null }
  const s = seed(); s.kv_store.push({ user_id:UID, key:'wellness_food_intake', value:{ [bare.id]:JSON.stringify(bare) } })
  const { ctx, page, card } = await open({ yes:true, data:s })
  const take = async (o) => (await camera(page)).setFiles({ name:'a.jpg', mimeType:'image/jpeg', buffer:await plate(page, o) })
  const same = (x) => x?.foodNameMissing && x.eatenAt === bare.eatenAt && !x.guess && x.slot === 'lunch'
  const mine = async () => (await entries(page)).find(x => x.id === bare.id)
  reader.reply = { ...BOWL, kind:'menu', name:'Sandwich menu' }
  await take({ takenAt:at(10, 13, 5), tint:'#777777' }); await state(page, 'ask')
  ok('a menu photo leaves an “I ate” alone', same(await mine()) && (await entries(page)).length === 2)
  await card.getByRole('button', { name:'Remove photo' }).click(); await card.waitFor({ state:'detached' })
  reader.reply = BOWL
  await take({ takenAt:at(10, 13, 5) }); await state(page, 'same')
  let e = await entries(page)
  ok('a meal photo near it asks, and counts once meanwhile', /Is this the meal you logged at 1:00 PM\?/.test(await card.innerText()) && same(await mine()) && e.filter(x => x.eatenAt !== null).length === 1)
  await card.getByRole('button', { name:'Same meal', exact:true }).click(); await state(page, 'eaten'); e = await entries(page)
  ok('Same meal: one entry, at the time and meal you said', e.length === 1 && e[0].id === bare.id && e[0].food === 'Chicken rice bowl' && e[0].eatenAt === bare.eatenAt && e[0].slot === 'lunch', JSON.stringify(e))
  await card.getByRole('button', { name:'Undo', exact:true }).click(); await card.waitFor({ state:'detached' }); e = await entries(page)
  ok('Undo leaves your “I ate”', e.length === 1 && same(e[0]), JSON.stringify(e))
  await take({ takenAt:at(10, 13, 5) }); await state(page, 'same')
  await card.getByRole('button', { name:'Separate meal', exact:true }).click(); await state(page, 'eaten'); e = await entries(page)
  ok('Separate meal: two entries', e.length === 2 && e.every(x => x.eatenAt !== null) && same(await mine()))
  await ctx.close()
})
await part('recognition not available', 'd', async () => {
  const { ctx, page, card } = await open({ off:true })
  const c = await camera(page), sheet = sheetOf(page)
  await c.setFiles({ name:'a.jpg', mimeType:'image/jpeg', buffer:await plate(page, { takenAt:at(10, 12, 50) }) })
  await sheet.getByText('Bloom can’t name food from a photo yet.').waitFor()
  ok('no choice is offered, and nothing is sent or saved', sent.length === 0 && await page.getByRole('dialog', { name:'Fill in food' }).count() === 0 && (await entries(page)).length === 0)
  await shot(page, 'manual-1photo')
  await sheet.getByLabel('Food', { exact:true }).fill('Soup'); await page.clock.runFor(300); await shot(page, 'manual-2name')
  await sheet.getByRole('button', { name:'Save as eaten', exact:true }).click(); await sheet.waitFor({ state:'detached' })
  const e = (await entries(page))[0]
  ok('typed and saved as eaten, at the photo’s own time and place', e.food === 'Soup' && e.eatenAt === at(10, 12, 50).getTime() && e.slot === 'lunch' && e.place === 'Test Cafe', JSON.stringify(e))
  ok('with no card on top of Undo', await card.count() === 0 && await page.getByTestId('undo-toast').getByRole('button', { name:'Undo' }).isVisible())
  await shot(page, 'manual-3eaten')
  // A photo close to an "I ate" of another meal is asked about, never joined by itself.
  const bare = { id:'food-ate-1', food:'Snack', foodNameMissing:true, slot:'snack', recordedAt:1, updatedAt:at(10, 11, 40).getTime(), photoAt:null, photoSource:null, eatenAt:at(10, 11, 40).getTime(), servings:null, labelKcal:null, servingSize:'', labelSource:null }
  await ctx.close()
  const data = seed(); data.kv_store.push({ user_id:UID, key:'wellness_food_intake', value:{ [bare.id]:JSON.stringify(bare) } })
  const n = await open({ off:true, data })
  await choose(n.page, await plate(n.page, { takenAt:at(10, 11, 50) })); await sheetOf(n.page).getByRole('button', { name:'Change photo' }).waitFor()
  await sheetOf(n.page).getByRole('button', { name:'Save as eaten', exact:true }).click(); await state(n.page, 'same')
  ok('near an “I ate” it asks if it’s the same meal, and counts once meanwhile', (await entries(n.page)).filter(x => x.eatenAt !== null).length === 1)
  await n.card.getByRole('button', { name:'Same meal', exact:true }).click(); await state(n.page, 'eaten')
  const j = await entries(n.page); ok('Same meal: one entry, with the photo', j.length === 1 && j[0].id === bare.id && !!j[0].guess, JSON.stringify(j))
  await n.ctx.close()
  const c45 = await open({ yes:true })
  await choose(c45.page, await plate(c45.page, { takenAt:NOW })); await state(c45.page, 'eaten')
  await c45.page.clock.runFor(40000); ok('a finished card is still there at 40 seconds', await c45.card.count() === 1)
  await c45.page.clock.runFor(7000); ok('and goes by itself after 45', await c45.card.count() === 0)
  await c45.ctx.close()
  const s = await open({ off:true, yes:true })
  await choose(s.page, await plate(s.page, { takenAt:at(10, 12, 50) })); await sheetOf(s.page).getByRole('button', { name:'Change photo' }).waitFor()
  ok('an earlier yes sends nothing while it’s off', sent.length === 0)
  await s.ctx.close()
})
await part('settings', 'd', async () => {
  const { ctx, page } = await open()
  await page.locator('.hamburger-btn').click(); await page.locator('.mobile-nav-settings-row .mobile-nav-item-main').click()
  await page.getByRole('button', { name:'More', exact:true }).click(); await page.getByRole('button', { name:/^Food\b/ }).click()
  const sw = page.getByRole('switch', { name:'Fill in food for me' })
  await sw.waitFor(); await page.waitForFunction(() => !document.querySelector('[role=switch]').disabled)
  await sw.click()
  const ask = page.getByRole('dialog', { name:'Fill in food' })
  const says = await ask.innerText()
  ok('turning it on shows the same choice first', /Gemma/.test(says) && /Cloudflare/.test(says) && /the food you typed, is sent/.test(says) && /doesn’t train AI/.test(says) && !(await sw.isChecked()) && await page.evaluate((UID) => localStorage.getItem('bloom_food_ai:' + UID), UID) === null)
  await ask.getByRole('button', { name:'Keep it off', exact:true }).click(); ok('Keep it off keeps it off', !(await sw.isChecked()))
  await sw.click(); await ask.getByRole('button', { name:'Fill it in for me', exact:true }).click()
  ok('on after a yes', await sw.isChecked()); await page.clock.runFor(1000); await shot(page, 'settings')
  await sw.click()
  ok('off removes the yes', !(await sw.isChecked()) && await page.evaluate((UID) => localStorage.getItem('bloom_food_ai:' + UID), UID) === null)
  await ctx.close()
})
for (const [i, width] of [320, 390, 430].entries()) for (const scheme of i === 1 ? ['light', 'dark'] : ['light']) await part(`${width} px, ${scheme}`, 'e' + i, async () => {
  const { ctx, page, card } = await open({ width, yes:true, scheme })
  const fits = async (what) => {
    const bad = await page.evaluate(() => {
      const box = document.querySelector('.food-sheet, .food-consent, .food-card'), out = []
      for (const b of box.querySelectorAll('button, summary, .food-rows input, .food-rows select')) {
        if (!b.checkVisibility({ contentVisibilityAuto:true })) continue
        b.scrollIntoView({ block:'nearest' }); const r = (b.type === 'checkbox' ? b.closest('label') : b).getBoundingClientRect()
        if (r.height < 43.5 || r.width < 43.5) out.push(`${b.textContent || b.type} ${r.width}x${r.height}`)
        const n = document.querySelector('.bloom-undo-toast')?.getBoundingClientRect()
        if (n && n.bottom > r.top && n.top < r.bottom && box.className.includes('food-card')) out.push('note over ' + b.textContent)
        // The clock button sits in the right of the time's own box.
        if (![r.x + 6, r.x + r.width / 2, ...(b.closest('.food-time') ? [] : [r.right - 6])].every(x => { const e = document.elementFromPoint(x, r.y + r.height / 2); return b.contains(e) })) out.push('covered: ' + (b.textContent || b.type))
      }
      const hs = [...box.querySelectorAll('.food-btns .food-btn')].map(b => Math.round(b.getBoundingClientRect().height))
      if (new Set(hs).size > 1 && !box.querySelector('[data-three]')) out.push('heights ' + hs)
      if (box.scrollWidth > box.clientWidth || document.documentElement.scrollWidth > innerWidth) out.push('runs off sideways')
      return out
    })
    ok(`${what}: 44 px or more, nothing covered or cut off`, !bad.length, bad.join(' | '))
  }
  const tag = `${scheme}-${width}`
  ok('the ⋯ menu has no Log food', await moreHasNoFood(page))
  // The blob in the middle of the screen, then low down, just above the bottom bar.
  // (This day is too short to scroll, so the screen is cut short under the blob.)
  const middle = () => page.locator('.rail-blob-btn').evaluate(b => Math.round(b.getBoundingClientRect().top + 27))
  for (const where of ['mid-screen', 'near the foot']) {
    const low = where !== 'mid-screen'
    if (low) { await page.setViewportSize({ width, height:await middle() + 90 }); await page.waitForTimeout(300) }
    await openBlobMenu(page); await page.clock.runFor(600); await page.waitForTimeout(500)
    const bad = await page.getByTestId('log-food').evaluate(b => {
      const r = b.getBoundingClientRect(), out = []
      if (r.width < 44 || r.height < 44) out.push(`${r.width}x${r.height}`)
      if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) out.push(`off screen ${r.left},${r.top},${r.right},${r.bottom}`)
      if (![[.5, .15], [.5, .5], [.15, .5], [.85, .5]].every(([x, y]) => b.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)))) out.push('covered')
      for (const o of document.querySelectorAll('.rail-bub, .rail-anchor-blob')) if (o !== b) {
        const q = o.getBoundingClientRect()
        if (Math.hypot(q.x + q.width / 2 - r.x - r.width / 2, q.y + q.height / 2 - r.y - r.height / 2) < (q.width + r.width) / 2) out.push('touches ' + o.className)
      }
      if (document.documentElement.scrollWidth > innerWidth) out.push('runs off sideways')
      return out
    })
    const blobAt = await page.evaluate(() => innerHeight) - await middle()
    ok(`the blob’s menu, ${where} (${blobAt} px up): food is 44 px or more, whole and clear`, !bad.length && low === blobAt < 130, bad.join(' | '))
    await shot(page, `${tag}-0menu-${low ? 'low' : 'mid'}`)
    await page.locator('.rail-film').click({ position:{ x:width - 10, y:10 } })
    if (low) await page.setViewportSize({ width, height:844 })
  }
  await page.locator('[data-daykey="2026-12-09"]').click(); await page.locator('.rail-blob-btn').click(); await page.clock.runFor(600); await page.waitForTimeout(500)
  await shot(page, `${tag}-0menu-past`)
  await page.getByRole('button', { name:'Log food', exact:true }).click()
  { const n = sent.length, count = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('vivian_food_log') || '{}')).length), had = await count()
    await sheetOf(page).waitFor()
    ok('from a past day, Log food is set to that day', /yesterday|Dec 9/i.test(await sheetOf(page).innerText()), await sheetOf(page).innerText())
    await (await tapPhoto(page)).setFiles({ name:'now.jpg', mimeType:'image/jpeg', buffer:await plate(page, { takenAt:NOW, tint:'#336699' }) })
    await page.waitForTimeout(1200)
    ok('a photo taken now joins it, still that day, and logs nothing by itself', /yesterday|Dec 9/i.test(await sheetOf(page).innerText()) && sent.length === n && await count() === had, await sheetOf(page).innerText())
    await shot(page, `${tag}-0past-photo`)
    await more(page); await sheetOf(page).getByRole('button', { name:/remove photo/i }).click()
    await sheetOf(page).getByRole('button', { name:'Close' }).click() }
  await page.locator('[data-daykey="2026-12-10"]').click()
  await choose(page, await plate(page, { takenAt:NOW })); await state(page, 'eaten'); await fits('the card'); await shot(page, `${tag}-1meal`)
  const img = await card.locator('img').boundingBox(); ok('a 56–64 px picture', img.width >= 56 && img.width <= 64 && img.height === img.width)
  await card.getByRole('button', { name:'Change', exact:true }).click(); await more(page); await fits('Change'); await shot(page, `${tag}-2change`)
  await sheetOf(page).getByRole('button', { name:'Close' }).click()
  reader.reply = { ...BOWL, kind:'package', name:'Oat and honey granola bars with dark chocolate pieces' }
  await choose(page, await plate(page, { takenAt:at(10, 13, 1), tint:'#884422' })); await state(page, 'ask'); await fits('the question'); await shot(page, `${tag}-3ask`)
  await card.getByRole('button', { name:'Close' }).click()
  reader.status = 503
  await choose(page, await plate(page, { takenAt:at(10, 13, 2), tint:'#448822' })); await state(page, 'unread'); await fits('not identified'); await shot(page, `${tag}-4unread`)
  await card.getByRole('button', { name:'Close' }).click()
  reader.status = 200; reader.reply = BOWL
  await choose(page, await plate(page, { takenAt:at(9, 12, 30), tint:'#A0522D' })); await state(page, 'eaten'); await shot(page, `${tag}-5older`)
  await card.getByRole('button', { name:'Close' }).click()
  await tapLogFood(page); await page.clock.runFor(500); await shot(page, `${tag}-6log`)
  await ctx.close()
})
ok('no page errors', errors.length === 0, errors.join(' | '))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
