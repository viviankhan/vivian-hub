// Days off work, in a real browser against a stand-in Supabase: a holiday at
// home takes Work off by itself, and other workdays you weren't there are asked about once.
// Builds its own copy of the app (into dist-timeoff/) pointed at the stand-in.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-timeoff')
const PORT = 4402
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000aa'
const EMAIL = 'her@example.com'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-timeoff', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

const WORK = { name: 'Harborview Building', lat: 45.3936, lng: -87.8486, radius: 400, autoStart: true }
const HOME = { name: 'Home', lat: 45.4215, lng: -87.8741 }
const isoDec = (d, h, m) => new Date(2026, 11, d, h, m).toISOString()

function seed({ lastDays = [14, 15, 16, 17, 18, 21, 22], away = null, mail = null, visit = false } = {}) {
  const use = (d, h, m, mins) => [{ task_id: 'open:Outlook', kind: 'signal', at: isoDec(d, h, m) }, { task_id: 'close:Outlook', kind: 'signal', at: isoDec(d, h, m + mins) }]
  const WD = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
  const rec = (id, label, cat, days = []) => ({ id, user_id: UID, type: 'today', label, cat, days, start_date: '2026-12-01', end_date: null, note: null, carry: false })
  const ping = (p, d, h, m = 0) => ({ task_id: null, kind: 'ping', lat: p.lat, lng: p.lng, at: isoDec(d, h, m) })
  return {
    // At work through the last of these days, then home, or away.
    place_events: [...lastDays.flatMap(d => [ping(WORK, d, 8, 55), ping(HOME, d, 17, 45)]), ...(away ? [ping(away, lastDays.at(-1), 21, 40)] : []),
      ...lastDays.flatMap(d => use(d, 9, 30, 40)), ...(mail ? use(mail, 9, 30, 40) : [])],
    recurring_tasks: [rec('r-work', '9:00 AM — Work', 'career', WD), rec('r-bus', '5:15 PM — Bus Ride', 'personal', WD), rec('r-walk', '6:30 PM — Walk Prince', 'personal'), ...(visit ? [rec('r-stretch', '11:15 AM — Stretch', 'personal')] : [])],
    commitments: visit ? [{ id: 'c-visit', user_id: UID, text: 'Dentist', date: '2026-12-25', time: '11:00', duration_mins: 60, cat: 'meeting', done: false, created_at: isoDec(25, 9, 0) }] : [], vacations: [], events: [],
    kv_store: [
      { user_id: UID, key: 'recurring_meta', value: { 'r-work': { block: true, durationMins: 480, location: WORK }, 'r-bus': { durationMins: 30, freq: 'weekly' }, 'r-walk': { durationMins: 20, freq: 'daily' }, ...(visit ? { 'r-stretch': { durationMins: 20, freq: 'daily' } } : {}) } },
      { user_id: UID, key: 'routine_groups', value: [] },
      { user_id: UID, key: 'wellness_mind', value: { rules: { care: false } } },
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
const browser = await chromium.launch()
const shot = (page, name) => process.env.SHOT_DIR && page.screenshot({ path: join(process.env.SHOT_DIR, name + '.png') })
async function open(day, h, m = 0, opts) {
  db.tables = seed(opts)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  page.on('pageerror', e => ok('no page error', false, e.message))
  await page.clock.install({ time: new Date(2026, 11, day, h, m) })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(([s]) => { localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)) }, [session])
  await page.goto(ORIGIN + BASE)
  await page.getByText('Walk Prince').first().waitFor({ timeout: 20000 })
  return { ctx, page }
}
const ask = (p) => p.getByTestId('work-off-ask'), note = (p) => p.getByTestId('work-off')
const saved = (k) => table('kv_store').find(r => r.key === k)?.value || {}
const until = async (fn) => { for (let i = 0; i < 40; i++) { if (await fn()) return true; await new Promise(r => setTimeout(r, 150)) } return false }

const EARLIER = { lastDays: [11, 14, 15] }   // home on Wed 16 and Thu 17, and nothing says why
console.log('\n— two workdays at home that nothing explains —')
{
  const { ctx, page } = await open(17, 12, 45, EARLIER)
  await ask(page).waitFor({ timeout: 8000 })
  const t = await ask(page).innerText()
  ok('one question covers both days', /Were these days off, remote, or at work: Wed, Dec 16 and today\?/.test(t), t)
  ok('Work stays until it is answered', await page.getByText('Bus Ride').count() > 0)
  await shot(page, 'ask')
  await ask(page).getByRole('button', { name: 'Day off' }).click()
  await ask(page).getByRole('button', { name: 'Skip' }).click()
  ok('saved as one stretch', await until(() => table('vacations').length === 1 && table('vacations')[0].label === 'Time off'), JSON.stringify(table('vacations')))
  await note(page).waitFor({ timeout: 5000 })
  ok('Work and the bus are off today, the dog walk stays', await page.getByText('Bus Ride').count() === 0 && await page.getByText('Walk Prince').count() > 0)
  ok('and it stops asking', await ask(page).count() === 0)
  await note(page).getByRole('button', { name: 'I worked remotely' }).click()
  ok('corrected to remote: Work is back, the bus is not', await until(async () => /remote work(day)?\. The commute is off and Work stays/.test(await note(page).innerText())) && await page.locator('[data-task-row="r-bus"]').count() === 0 && await page.getByText(/9:00 AM\s*[–-]\s*5:00 PM/).count() > 0)
  await ctx.close()
}
console.log('\n— I was at work —')
{
  const { ctx, page } = await open(17, 12, 45, EARLIER)
  await ask(page).getByRole('button', { name: 'At work' }).click()
  ok('I was at work is saved for both days', await until(() => saved('recurring_exceptions')['r-work@2026-12-16'] === false && saved('recurring_exceptions')['r-work@2026-12-17'] === false))
  await page.reload(); await page.getByText('Walk Prince').first().waitFor()
  await page.waitForTimeout(1200)
  ok('Work stays and it does not ask again', await ask(page).count() === 0 && await page.getByText('Bus Ride').count() > 0)
  await ctx.close()
}
console.log('\n— out of town since the 22nd, Christmas Eve —')
{
  const { ctx, page } = await open(24, 12, 45, { away: { lat: 45.0, lng: -93.4 } })
  await note(page).waitFor({ timeout: 8000 })
  const t = await note(page).innerText()
  ok('logged without a question, with why', /It looks like you might be off today for Christmas Eve\. Your phone was far from work when I checked, so I’ve set Work aside for now\./.test(t) && await ask(page).count() === 0, t)
  ok('Work and the bus are off', await page.getByText('Bus Ride').count() === 0)
  await shot(page, 'off')
  await note(page).getByRole('button', { name: 'At work' }).click()
  ok('At work brings it back', await until(async () => await page.getByText('Bus Ride').count() > 0) && await note(page).count() === 0)
  await ctx.close()
}
console.log('\n— out of town but working —')
{
  const { ctx, page } = await open(23, 12, 45, { away: { lat: 45.0, lng: -93.4 }, mail: 23 })
  await note(page).waitFor({ timeout: 8000 })
  const t = await note(page).innerText()
  ok('a remote day, worked out without asking', /remote work(day)?\. The commute is off and Work stays/.test(t) && await ask(page).count() === 0, t)
  ok('Work stays and the bus goes', await page.getByText('Bus Ride').count() === 0 && await page.getByText(/9:00 AM\s*[–-]\s*5:00 PM/).count() > 0)
  await shot(page, 'remote')
  await ctx.close()
}
console.log('\n— Christmas —')
{
  const early = await open(25, 8, 0)
  await early.page.waitForTimeout(1200)
  ok('first thing in the morning Work is still there', await note(early.page).count() === 0 && await early.page.getByText('Bus Ride').count() > 0)
  await early.ctx.close()
  const { ctx, page } = await open(25, 10, 15)
  await note(page).waitFor({ timeout: 8000 })
  ok('an hour into Work, still home: off without a question', /It looks like you might be off today for Christmas\. Your phone was away from work|It looks like you might be off today for Christmas\. Your phone was at Home/.test(await note(page).innerText()) && await page.getByText('Bus Ride').count() === 0)
  ok('one card about work at a time', await ask(page).count() === 0)
  await shot(page, 'christmas')
  await note(page).getByRole('button', { name: 'Day off' }).click()
  ok('one tap settles it', await until(async () => /You marked this day off\. Work is off your schedule for today\. Christmas\./.test(await note(page).innerText())))
  await ctx.close()
}
console.log('\n— Work set aside is still taken —')
{
  const { ctx, page } = await open(25, 10, 15, { visit: true })
  await note(page).waitFor({ timeout: 8000 }); await page.waitForTimeout(1500)
  ok('nothing is moved into Work’s hours while the day isn’t settled (ChatGPT, comms #54)', await page.getByTestId('fit-note').count() === 0)
  await note(page).getByRole('button', { name: 'Day off' }).click()
  ok('once it’s a day off, they are free', await until(async () => /Dentist is at 11:00 AM, so I moved Stretch to 12:00 PM/.test(await page.getByTestId('fit-note').innerText().catch(() => ''))), await page.getByTestId('fit-note').innerText().catch(() => 'none'))
  await ctx.close()
}
console.log('\n— too early to ask —')
{
  const { ctx, page } = await open(16, 10, 0, EARLIER)
  await page.waitForTimeout(1200)
  ok('an hour in, nothing is asked', await ask(page).count() === 0 && await note(page).count() === 0)
  await ctx.close()
}
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
