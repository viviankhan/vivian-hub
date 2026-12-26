// Off work, in a real browser against a stand-in Supabase.
//
// Check-ins say you usually leave work around 5:45, and today you're still at
// work. From 5:00 (Work's planned end) the evening's flexible tasks come off
// the timeline and wait in the Off work card; work, friends and sleep stay.
// "I'm off work" lines up the checked ones from now in an After Work block and
// takes the unchecked ones off today. Undo puts it all back.
//
// Builds its own copy of the app (into dist-offwork/) pointed at the stand-in.
import { openLine, seeLine } from './_offers.mjs'
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(REPO, 'dist-offwork')
const PORT = 4613
const ORIGIN = `http://localhost:${PORT}`
const BASE = '/bloom/'
const UID = '00000000-0000-4000-8000-0000000000aa'
const EMAIL = 'her@example.com'

execFileSync('npx', ['vite', 'build', '--outDir', 'dist-offwork', '--logLevel', 'error'], {
  cwd: REPO, stdio: 'inherit',
  env: { ...process.env, GITHUB_REPOSITORY: '', VITE_SUPABASE_URL: ORIGIN, VITE_SUPABASE_ANON_KEY: 'anon-key' },
})

const WORK = { name: 'Harborview Building', lat: 45.3936, lng: -87.8486, radius: 400, autoStart: true }
const HOME = { lat: 45.4215, lng: -87.8741 }
const iso = (d, h, m) => new Date(2026, 10, d, h, m).toISOString()
const isoDec = (d, h, m) => new Date(2026, 11, d, h, m).toISOString()

function seed({ leftAt = null, bus = false, noWork = false } = {}) {
  const pings = []
  // Mon Nov 23 – Wed Dec 2: arrive 9:00, next check-in elsewhere at 5:45.
  for (const [mo, d] of [[10, 23], [10, 24], [10, 25], [10, 27], [10, 30], [11, 1], [11, 2]]) {
    const mk = (h, m) => new Date(2026, mo, d, h, m).toISOString()
    pings.push({ task_id: null, kind: 'ping', ...WORK, at: mk(9, 0) }, { task_id: null, kind: 'ping', ...HOME, at: mk(17, 45) })
  }
  if (!noWork) pings.push({ task_id: null, kind: 'ping', lat: WORK.lat, lng: WORK.lng, at: isoDec(3, 9, 0) })   // today: at work
  if (leftAt) pings.push({ task_id: null, kind: 'ping', ...HOME, at: isoDec(3, ...leftAt) })        // …and left
  const rec = (id, label, cat, days = []) => ({ id, user_id: UID, type: 'today', label, cat, days, start_date: null, end_date: null, note: null, carry: false })
  return {
    place_events: pings.map(p => ({ task_id: p.task_id, kind: p.kind, lat: p.lat, lng: p.lng, at: p.at })),
    recurring_tasks: [
      rec('r-work', '9:00 AM — Work', 'career', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
      rec('r-afterwork', '5:45 PM — After Work', 'personal', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']),
      rec('r-walk', '6:30 PM — Walk Prince', 'personal'),
      rec('r-shower', '9:30 PM — Shower', 'health'),
      rec('r-sleep', '10:30 PM — Sleep Tight', 'sleep'),
      ...(bus ? [rec('r-bus', '5:45 PM — Bus Ride', 'personal', ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'])] : []),
    ],
    commitments: [
      { id: 'c-stain', user_id: UID, text: 'Stain', date: '2026-12-03', time: '16:40:00', duration_mins: 225, cat: 'career', done: false, created_at: '2026-12-01T00:00:00Z' },
      { id: 'c-dnd', user_id: UID, text: 'DnD', date: '2026-12-03', time: '19:30:00', duration_mins: 120, cat: 'social', done: false, created_at: '2026-12-01T00:00:00Z' },
      { id: 'c-call', user_id: UID, text: 'Call Mom back', date: '2026-12-03', time: '20:00:00', duration_mins: 15, cat: 'personal', done: false, created_at: '2026-12-01T00:00:00Z' },
    ],
    kv_store: [
      { user_id: UID, key: 'recurring_meta', value: {
        'r-work': { block: true, durationMins: 480, location: WORK },
        'r-afterwork': { block: true, durationMins: 255, freq: 'weekly' },
        'r-walk': { routine: 'night', durationMins: 20, freq: 'daily' },
        'r-shower': { routine: 'night', durationMins: 30, freq: 'daily' },
        'r-sleep': { routine: 'night', freq: 'daily' },
        'r-bus': { durationMins: 30, freq: 'weekly' },
      } },
      { user_id: UID, key: 'routine_groups', value: [{ id: 'morning', name: 'Morning routine', tint: '#FBE79E' }] },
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
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const errors = []

async function openAt(clock, opts, { keep = false } = {}) {
  if (!keep) db.tables = seed(opts)   // keep: a second device on the same account
  const ctx = await browser.newContext({ viewport: { width: 430, height: 1400 }, serviceWorkers: 'block' })
  await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: clock })
  await page.goto(ORIGIN + BASE + '__seed')
  await page.evaluate(({ session, UID, EMAIL, notYet }) => {
    if (notYet) localStorage.setItem('bloom_offwork_hidden_2026-12-03', String(notYet))   // “Not yet”, tapped earlier
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id: UID, email: EMAIL, at: Date.now() }))
  }, { session, UID, EMAIL, notYet: opts?.notYet || null })
  await page.goto(ORIGIN + BASE)
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(2500)
  return { ctx, page }
}
const startOf = async (page, id) => { const r = page.locator(`[data-task-row="${id}"]`).first(); return (await r.count()) ? Number(await r.getAttribute('data-start-mins')) : null }

console.log('\n— 4:30 PM, still working hours —')
let { ctx, page } = await openAt(new Date(2026, 11, 3, 16, 30))
ok('no card yet', await (await seeLine(page, 'off-work')).count() === 0)
ok('walk is on the timeline at 6:30', await startOf(page, 'r-walk') === 18 * 60 + 30, await startOf(page, 'r-walk'))
ok('the After Work block is on the day, 5:45 – 10:00 PM', await page.getByText(/5:45\s*[–-]\s*10:00 PM/).count() > 0)
await ctx.close()

console.log('\n— 6:10 PM, still at work —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 18, 10)))
const card = await openLine(page, 'off-work', 3000)
ok('the card is up', await card.count() === 1)
ok('it asks "Left work?" and shows your evening', /Left work\?/.test((await card.count()) ? await card.innerText() : '') && /your evening from/.test(await card.innerText().catch(() => '')))
const items = await page.getByTestId('off-work-item').evaluateAll(els => els.map(e => e.dataset.id))
ok('waiting: walk, call and shower (in order)', JSON.stringify(items) === JSON.stringify(['r-walk', 'c-call', 'r-shower']), JSON.stringify(items))
ok('walk is off the timeline while it waits', await startOf(page, 'r-walk') === null, await startOf(page, 'r-walk'))
ok('work (staining) stays', await page.getByText(/4:40\s*[–-]\s*8:25 PM/).count() > 0)
// Work runs to now, or to the end of the stain still running inside it.
ok('Work runs on while you\u2019re still there (not \u201cdone\u201d)', await page.getByText(/9:00 AM\s*[–-]\s*(6:10|8:25) PM/).count() > 0)
ok('friends (DnD) stay at 7:30', await page.getByText(/7:30\s*[–-]\s*9:30 PM/).count() > 0)
ok('sleep stays', await startOf(page, 'r-sleep') === 22 * 60 + 30, await startOf(page, 'r-sleep'))

// Keep walk and shower; let the call go.
await page.locator('[data-testid="off-work-item"][data-id="c-call"]').click(); await page.waitForTimeout(150)
await page.getByTestId('off-work-start').click(); await page.waitForTimeout(1500)
ok('the card goes away', await page.getByTestId('off-work').count() === 0)
ok('walk starts now, 6:10', await startOf(page, 'r-walk') === 18 * 60 + 10, await startOf(page, 'r-walk'))
ok('shower right after, 6:30', await startOf(page, 'r-shower') === 18 * 60 + 30, await startOf(page, 'r-shower'))
ok('your After Work block moved to start at 6:10', await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_timeshift_2026-12-03') || '{}')['r-afterwork']) === 18 * 60 + 10, JSON.stringify(await page.evaluate(() => Object.entries(localStorage).filter(([k]) => /timeshift/.test(k)))))
ok('no second After Work block was made', !table('commitments').some(c => /^c-afterwork-/.test(c.id)))
ok('walk nests in After Work, which the staining swallows',
  await page.locator('[data-task-row="r-walk"]').first().getAttribute('data-in-block') === 'r-afterwork')
ok('the unchecked one-off went to Inbox tasks (no date)', table('commitments').find(c => c.id === 'c-call')?.date === null, JSON.stringify(table('commitments').find(c => c.id === 'c-call')))
ok('DnD untouched', await page.getByText(/7:30\s*[–-]\s*9:30 PM/).count() > 0)
ok('undo offers to take it all back', await page.getByText(/started After Work/).count() > 0)
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true })
if (await page.getByRole('button', { name: 'Undo' }).count()) {
  await page.getByRole('button', { name: 'Undo' }).last().click(); await page.waitForTimeout(1500)
  // Back to how it was before the tap: your After Work block's move is taken
  // back. (Its band stays off the day while the call waits in Saved tasks.)
  ok('undo: After Work back at 5:45', await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_timeshift_2026-12-03') || '{}')['r-afterwork']) == null,
    JSON.stringify(await page.evaluate(() => localStorage.getItem('vivian_timeshift_2026-12-03'))))
  ok('undo: the call is back on today', table('commitments').find(c => c.id === 'c-call')?.date === '2026-12-03')
  ok('undo: the card is back (still at work)', await (await openLine(page, 'off-work', 3000)).count() === 1)
  await page.getByTestId('off-work-start').click(); await page.waitForTimeout(1500)
}
await page.reload(); await page.waitForTimeout(2500)
ok('after a reload: no card (After Work already started)', await (await seeLine(page, 'off-work')).count() === 0)
ok('after a reload: walk still at 6:10', await startOf(page, 'r-walk') === 18 * 60 + 10, await startOf(page, 'r-walk'))
await ctx.close()

console.log('\n— "Not yet" —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 18, 10)))
ok('the card asks "Left work?"', /Left work\?/.test(await (await openLine(page, 'off-work', 3000)).innerText()))
ok('plans with friends show as staying, with nothing to untick', (await page.getByTestId('off-work-pinned').count()) > 0 && /stays/.test(await page.getByTestId('off-work-pinned').first().innerText()))
await page.getByTestId('off-work-not-yet').click(); await page.waitForTimeout(600)
ok('the card goes away', await page.getByTestId('off-work').count() === 0)
ok('walk is back at 6:30', await startOf(page, 'r-walk') === 18 * 60 + 30, await startOf(page, 'r-walk'))
await page.clock.runFor(65 * 60 * 1000); await page.waitForTimeout(1500)
ok('still at work an hour later, it doesn’t ask again', await (await seeLine(page, 'off-work', 1000)).count() === 0)
await ctx.close()

console.log('\n— "Not yet", then your phone sees you leave —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 19, 5), { leftAt: [18, 40], notYet: 18 * 60 + 10 }))
ok('it offers the evening, from when you left', /Review your evening from 6:40 PM/.test(await (await seeLine(page, 'off-work', 3000)).innerText().catch(() => '')))
await ctx.close()

console.log('\n— no check-in at work today: "Not yet" comes back once —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 18, 50), { noWork: true }))
ok('it asks', await (await openLine(page, 'off-work', 3000)).count() === 1)
await page.getByTestId('off-work-not-yet').click(); await page.waitForTimeout(600)
ok('it goes away', await page.getByTestId('off-work').count() === 0)
await page.clock.runFor(31 * 60 * 1000); await page.waitForTimeout(1500)
ok('it asks once more, half an hour on', await (await openLine(page, 'off-work', 3000)).count() === 1)
await page.getByTestId('off-work-not-yet').click(); await page.waitForTimeout(600)
await page.clock.runFor(40 * 60 * 1000); await page.waitForTimeout(1500)
ok('and not a third time', await (await seeLine(page, 'off-work', 1000)).count() === 0)
await ctx.close()

console.log('\n— left Harborview at 6:40, opened Bloom at 7:05 —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 19, 5), { leftAt: [18, 40], bus: true }))
{
  const it = await seeLine(page, 'off-work', 3000), was = await startOf(page, 'r-walk')
  ok('it says you’re home, and offers the evening to look at', /You’re home\. Review your evening from 6:40 PM\?/.test(await it.innerText()), await it.innerText())
  await it.getByTestId('offer-open').click(); await page.waitForTimeout(300)
  ok('Review evening opens the plan and moves nothing', await page.getByTestId('off-work-item').count() > 0 && await startOf(page, 'r-walk') === was)
  ok('the plan has its times and a way out', /Use these times/.test(await it.innerText()) && /Cancel/.test(await it.innerText()), await it.innerText())
  await page.getByTestId('off-work-cancel').click(); await page.waitForTimeout(300)
  ok('Cancel folds it back up, nothing moved', await it.getByTestId('offer-open').innerText() === 'Review evening' && await startOf(page, 'r-walk') === was)
}
ok('the card is up', await (await openLine(page, 'off-work', 3000)).count() === 1)
ok('when you left is recorded, so it isn’t asked', !/Left work\?|I’ve left/.test(await page.getByTestId('off-work').innerText()), await page.getByTestId('off-work').innerText())
ok('it starts from when you left, 6:40', /from 6:40 PM/.test(await page.getByTestId('off-work').innerText()), await page.getByTestId('off-work').innerText())
await page.getByTestId('off-work-start').click(); await page.waitForTimeout(1500)
ok('the bus starts when you left, 6:40', await startOf(page, 'r-bus') === 18 * 60 + 40, await startOf(page, 'r-bus'))
ok('walk after the bus, 7:10', await startOf(page, 'r-walk') === 19 * 60 + 10, await startOf(page, 'r-walk'))
await ctx.close()

console.log('\n— "Not now" to that offer —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 19, 5), { leftAt: [18, 40], bus: true }))
await (await seeLine(page, 'off-work', 3000)).getByTestId('offer-no').click(); await page.waitForTimeout(500)
ok('it goes away', await page.getByTestId('off-work').count() === 0)
await page.clock.runFor(45 * 60 * 1000); await page.waitForTimeout(1200)
ok('and isn’t offered again that day', await (await seeLine(page, 'off-work', 1000)).count() === 0)
await ctx.close()

console.log('\n— unchecked on the phone, gone on the computer too —')
;({ ctx, page } = await openAt(new Date(2026, 11, 3, 18, 10)))
await openLine(page, 'off-work', 3000)
await page.locator('[data-testid="off-work-item"][data-id="r-shower"]').click(); await page.waitForTimeout(150)
await page.getByTestId('off-work-start').click(); await page.waitForTimeout(2000)
ok('phone: shower is off today', await startOf(page, 'r-shower') === null, await startOf(page, 'r-shower'))
const saved = table('kv_store').find(r => r.key === 'day_moves')?.value?.['2026-12-03']
ok('it is saved to your account with the day', (saved?.removed || []).includes('r-shower'), JSON.stringify(saved))
const other = await openAt(new Date(2026, 11, 3, 18, 12), null, { keep: true })
ok('computer: shower is not on the timeline', await startOf(other.page, 'r-shower') === null, await startOf(other.page, 'r-shower'))
await openLine(other.page, 'off-work')
const otherItems = await other.page.getByTestId('off-work-item').evaluateAll(els => els.map(e => e.dataset.id))
ok('computer: nor waiting in an off-work card', !otherItems.includes('r-shower'), JSON.stringify(otherItems))
ok('computer: walk is where the phone put it, 6:10', await startOf(other.page, 'r-walk') === 18 * 60 + 10, await startOf(other.page, 'r-walk'))
await other.ctx.close()
await ctx.close()

ok('no page errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
