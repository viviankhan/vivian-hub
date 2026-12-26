// Hold to delete, in every list that has it (components/PickerRemove.jsx).
// Holding does what the row's own delete does: where that asks first, the hold
// asks the same thing; where it doesn't, the hold only shows ×s, and × has Undo.
// The blob's chips and the steps on Today have suites of their own, and the
// Saved and Inbox lists are held in inboxTasks.browser.test.mjs.
// Papers live on the server, so that part runs a second copy of the app
// (dist-hold-papers/) against made-up answers.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const REPO = fileURLToPath(new URL('..', import.meta.url)), BASE = '/bloom/'
const SHOTS = process.env.SHOTS_DIR
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const serve = async (dist, port = 0) => {
  const DIST = join(REPO, dist)
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
    p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
    if (!existsSync(file) || !extname(file)) { res.writeHead(200, { 'Content-Type':'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
  })
  await new Promise(r => server.listen(port, r))
  return { server, url: `http://localhost:${server.address().port}${BASE}` }
}
const { server, url: URL_ } = await serve('dist')
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const at = '2026-12-01T10:00:00.000Z'
const SEED = {
  commitments: [], commitment_meta: {}, categories: [{ id:'personal', label:'Personal', color:'#4A9EB5', icon:'' }],
  recurring_tasks_v2: [
    { id:'r-1', type:'today', label:'9:00 AM — Water the ferns', cat:'personal', days:['wednesday'] },
    { id:'r-2', type:'today', label:'10:00 AM — Vitamin tablet', cat:'personal', days:['wednesday'] },
  ],
  recurring_meta: { 'r-1': { durationMins:20, icon:'🌿', subtasks:[{ id:'s-1', text:'Fill the can' }] } },
  events: [{ id:'ev-1', label:'Garden show', startDate:'2026-12-20', endDate:'2026-12-21', allDay:true, color:'#7C9CBF', icon:'' }],
  vacations: [{ id:'v-1', label:'Lake trip', startDate:'2026-12-27', endDate:'2026-12-28' }, { id:'v-2', label:'Snow day', startDate:'2026-12-30', endDate:'2026-12-30' }],
  thoughts: [
    { id:'th-1', text:'Paint the shed', createdAt:'2026-12-01T15:00:00.000Z', x:5, y:5, rot:0, color:'#FEF3B0', scheduled:false },
    { id:'th-2', text:'Try the new bakery', createdAt:'2026-12-02T15:00:00.000Z', x:50, y:40, rot:0, color:'#C9E7F7', scheduled:false },
    { id:'th-3', text:'Filed note', folderId:'fo-1', createdAt:'2026-12-02T16:00:00.000Z', x:5, y:5, rot:0, color:'#C9E7F7', scheduled:false },
  ],
  thought_folders: [{ id:'fo-1', name:'Garden', x:60, y:60 }],
  journal: [{ id:'j-1', at, text:'Quiet morning' }, { id:'j-2', at, text:'Long walk' }],
  time_logs: [{ id:'tl-1', title:'Knitting', date:'2026-12-08', mins:40, createdAt:at }, { id:'tl-2', title:'Sketching', date:'2026-12-08', mins:30, createdAt:at }],
  'wellness_day_recall_2026-12-09': [{ id:'dr-1', kind:'day-reflection', date:'2026-12-09', note:'Sat by the window', recordedAt:at }],
  external_calendars: [{ id:'cal-1', name:'Club calendar', url:'https://example.com/a.ics', color:'#4A9EB5', enabled:false }],
  tracker_folders: [{ id:'f-1', name:'Bake sale', icon:'bed', color:'#4A9EB5', currency:'$', createdAt:at,
    categories:[{ id:'ct-1', name:'Flour', kind:'expense', color:'#C6A15B' }], fixedCosts:[{ id:'fc-1', label:'Stall', amount:20, categoryId:'ct-1' }, { id:'fc-2', label:'Permit', amount:5, categoryId:'ct-1' }] }],
  tracker_people: [{ id:'p-1', folderId:'f-1', name:'Robin', role:'', color:'#C6A15B' }],
  tracker_entries: [{ id:'e-1', folderId:'f-1', categoryId:'ct-1', amount:12, date:'2026-12-08', note:'Two bags', createdAt:at }, { id:'e-2', folderId:'f-1', categoryId:'ct-1', amount:3, date:'2026-12-07', note:'Yeast', createdAt:at }],
}
const PLACES = [{ id:'pl-1', name:'Library', lat:40.1, lng:-90.1 }, { id:'pl-2', name:'Pool', lat:40.2, lng:-90.2 }]

const errors = []
async function open(tab, width = 390) {
  const ctx = await browser.newContext({ viewport:{ width, height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort())   // nothing leaves the machine
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(e.message))
  page.asked = []; page.answer = false; page.setDefaultTimeout(8000)
  page.on('dialog', d => { page.asked.push(d.message()); page.answer ? d.accept() : d.dismiss() })
  await page.clock.install({ time: new Date(2026, 11, 9, 11, 0) })   // Wednesday
  await page.goto(URL_, { waitUntil:'networkidle' })
  await page.evaluate(({ seed, tab, places }) => {
    for (const [k, v] of Object.entries(seed)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
    localStorage.setItem('bloom_saved_places', JSON.stringify(places))
    localStorage.setItem('vivian_last_tab', tab)
    localStorage.setItem('bloom_insights_open', 'time')
  }, { seed:SEED, tab, places:PLACES })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  page.cdp = await ctx.newCDPSession(page)
  page.store = k => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k.startsWith('bloom_') ? k : 'vivian_' + k)
  return page
}
// A real finger: down on `spot` of the row, optionally moving, then up.
async function press(page, row, { ms = 650, move = 0, spot = null } = {}) {
  await row.evaluate(el => el.scrollIntoView({ block:'center' }))
  await page.waitForTimeout(150)
  const b = await row.boundingBox()
  const x = b.x + (spot ? spot[0] : b.width * .4), y = b.y + (spot ? spot[1] : b.height / 2)
  const send = (type, pts) => page.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts })
  await send('touchStart', [{ x, y }])
  if (move) for (let i = 1; i <= 4; i++) await send('touchMove', [{ x, y: y - move * i / 4 }])
  await page.waitForTimeout(ms)
  await send('touchEnd', [])
  await page.waitForTimeout(250)
}
const bar = page => page.getByTestId('picker-remove-bar')
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const undo = async page => { await page.getByTestId('undo-toast').getByRole('button', { name:'Undo' }).click(); await page.waitForTimeout(500) }
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }) }

// A list whose own delete doesn't ask: the hold shows ×s, × deletes, Undo restores.
async function reveals(page, name, { rows, first, key, tapped = async () => false, id, plain = v => v }) {
  const before = await page.store(key), had = await rows.count()
  await press(page, first, { move:40 })
  ok(`${name}: a finger that moves is not a hold`, await bar(page).count() === 0 && same(await page.store(key), before) && !await tapped())
  await press(page, first)
  const xs = page.locator('.picker-remove-action[data-revealed="true"]')
  ok(`${name}: a hold shows a × on every row, deletes nothing and doesn't tap`, await bar(page).count() === 1 && await xs.count() === had && same(await page.store(key), before) && !await tapped(), `${await xs.count()} of ${had}`)
  const box = await xs.first().boundingBox()
  ok(`${name}: the × is a full tap target and nothing runs off the side`, box.width >= 44 && box.height >= 44 && box.x + box.width <= page.viewportSize().width && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), JSON.stringify(box))
  await shot(page, 'x-' + name.replace(/\W+/g, '-').toLowerCase())
  await page.getByTestId('picker-remove-done').click()
  ok(`${name}: Done puts the list back`, await xs.count() === 0 && await rows.count() === had)
  await press(page, first)
  await first.locator('.picker-remove-action').click(); await page.waitForTimeout(400)
  const after = await page.store(key)
  ok(`${name}: × deletes that one and only that one`, await rows.count() === had - 1 && !JSON.stringify(after).includes(`"${id}"`), JSON.stringify(after).slice(0, 200))
  await undo(page)
  ok(`${name}: one Undo puts it back as it was`, await rows.count() === had && same(plain(await page.store(key)), plain(before)), JSON.stringify(await page.store(key)).slice(0, 300))
}
// A list whose own delete asks inside the row.
async function asks(page, name, { row, key, question, no, yes, gone }) {
  const before = await page.store(key)
  await press(page, row, { move:40 })
  ok(`${name}: a finger that moves is not a hold`, !await row.getByRole('button', { name:question, exact:true }).count())
  await press(page, row)
  ok(`${name}: a hold asks what its own delete asks, and deletes nothing`, await row.getByRole('button', { name:question, exact:true }).isVisible() && same(await page.store(key), before))
  await row.getByRole('button', { name:no, exact:true }).click()
  ok(`${name}: ${no} leaves it`, same(await page.store(key), before) && await row.isVisible())
  await press(page, row)
  await row.getByRole('button', { name:yes, exact:true }).click(); await page.waitForTimeout(400)
  ok(`${name}: ${yes} deletes it`, gone(await page.store(key)))
}
// A list whose own delete asks in the phone's own box.
async function confirms(page, name, { row, key, question, tapped = async () => false, gone }) {
  const before = await page.store(key)
  await press(page, row, { move:40 })
  ok(`${name}: a finger that moves is not a hold`, page.asked.length === 0)
  await press(page, row)
  ok(`${name}: a hold asks once, and saying no changes nothing and opens nothing`, page.asked.length === 1 && question.test(page.asked[0]) && same(await page.store(key), before) && !await tapped(), JSON.stringify(page.asked))
  page.asked.length = 0; page.answer = true
  await press(page, row)
  ok(`${name}: saying yes deletes it`, page.asked.length === 1 && gone(await page.store(key)))
  page.asked.length = 0; page.answer = false
}

for (const width of [320, 390, 430]) {
  console.log(`\n— Recurring at ${width} —`)
  const page = await open('recurring', width)
  const rows = page.getByTestId('recurring-row')
  const first = rows.filter({ hasText:'Water the ferns' })
  await reveals(page, `recurring ${width}`, { rows, first, key:'recurring_tasks_v2', id:'r-1',
    // Put back the way Today's Undo does it: same id and rule. Its steps and settings are checked below.
    plain: v => v.map(({ id, type, label, cat, days }) => ({ id, type, label, cat, days })).sort((a, b) => a.id.localeCompare(b.id)),
    tapped: () => page.locator('.add-title-input').isVisible() }).catch(e => ok('recurring ran', false, e.message))
  await page.context().close()
}
{
  console.log('\n— Recurring: what comes back —')
  const page = await open('recurring')
  const row = t => page.getByTestId('recurring-row').filter({ hasText:t })
  await press(page, row('Water the ferns'))
  await row('Vitamin tablet').click({ position:{ x:40, y:12 } }); await page.waitForTimeout(300)
  ok('a tap on a row while the ×s show puts the list back and opens nothing', await bar(page).count() === 0 && !await page.locator('.add-title-input').isVisible())
  await press(page, row('Water the ferns'))
  await page.keyboard.press('Escape')
  ok('so does Escape', await bar(page).count() === 0)
  await press(page, row('Water the ferns')); await row('Water the ferns').locator('.picker-remove-action').click(); await page.waitForTimeout(400)
  ok('its steps and settings go with it', !(await page.store('recurring_meta'))['r-1'])
  await undo(page)
  const meta = (await page.store('recurring_meta'))['r-1'], back = (await page.store('recurring_tasks_v2')).find(t => t.id === 'r-1')
  ok('and Undo brings them back', !!back && meta?.durationMins === 20 && meta?.icon === '🌿' && meta?.subtasks?.[0]?.text === 'Fill the can', JSON.stringify(meta))
  await page.getByTestId('picker-remove-done').click()
  await row('Water the ferns').click({ position:{ x:40, y:12 } }); await page.waitForTimeout(400)
  ok('a plain tap still opens the task', await page.locator('.add-title-input').isVisible())
  await page.getByRole('button', { name:'More actions' }).click(); await page.waitForTimeout(200)
  await page.getByText('Delete', { exact:true }).click(); await page.waitForTimeout(400)
  ok('Delete in its own menu has the same Undo', await row('Water the ferns').count() === 0 && /every day/.test(await page.getByTestId('undo-toast').innerText()))
  await page.context().close()
}
{
  console.log('\n— Events and time off —')
  const page = await open('events')
  const vac = page.getByTestId('vacation-row')
  await reveals(page, 'time off', { rows:vac, first:vac.filter({ hasText:'Snow day' }), key:'vacations', id:'v-2' })
  await asks(page, 'events', { row:page.getByTestId('event-row'), key:'events', question:'Yes', no:'No', yes:'Yes', gone:v => v.length === 0 })
  await page.getByRole('button', { name:'Undo' }).first().click(); await page.waitForTimeout(400)
  ok('events: its own Undo still brings it back', (await page.store('events'))[0]?.label === 'Garden show')
  await page.context().close()
}
{
  console.log('\n— Thoughts —')
  const page = await open('thoughts')
  const board = page.locator('div', { hasText:/^Paint the shed$/ }).last()
  await press(page, board)
  ok('on the board a hold only picks a note up', await bar(page).count() === 0 && (await page.store('thoughts')).length === 3)
  await page.getByRole('button', { name:/List$/ }).click(); await page.waitForTimeout(300)
  const rows = page.getByTestId('thought-row')
  await reveals(page, 'thoughts', { rows, first:rows.filter({ hasText:'Paint the shed' }), key:'thoughts', id:'th-1' })
  await page.getByTestId('picker-remove-done').click()
  // A press that starts on a button in the note is that button's.
  await press(page, rows.first().getByRole('button', { name:'Edit thought' }))
  ok('holding a button inside a note is not a hold on the note', await bar(page).count() === 0)
  await page.context().close()
  const p2 = await open('thoughts')
  await p2.getByRole('button', { name:/List$/ }).click(); await p2.waitForTimeout(300)
  await confirms(p2, 'folders', { row:p2.getByRole('button', { name:'Open folder Garden' }), key:'thought_folders', question:/Delete the "Garden" folder\? Its note goes back on the board/,
    tapped: () => p2.getByText('← Board').isVisible(), gone:v => v.length === 0 })
  ok('its note goes back on the board', (await p2.store('thoughts')).some(t => t.id === 'th-3' && !t.folderId))
  await p2.context().close()
}
{
  console.log('\n— Thought journal and Look back —')
  const page = await open('today')
  await page.getByRole('button', { name:'Look back' }).first().tap(); await page.waitForTimeout(500)
  const note = page.locator('.recall-saved article')
  await asks(page, 'look back', { row:note, key:'wellness_day_recall_2026-12-09', question:'Confirm removal', no:'Cancel', yes:'Confirm removal', gone:v => v.length === 0 })
  await page.getByTestId('fab-more').click()
  await page.getByRole('button', { name:'Thought journal' }).click(); await page.waitForTimeout(500)
  await asks(page, 'journal', { row:page.getByTestId('journal-entry').filter({ hasText:'Long walk' }), key:'journal', question:'Delete', no:'Keep', yes:'Delete', gone:v => v.length === 1 && v[0].id === 'j-1' })
  await page.context().close()
}
{
  console.log('\n— Time you logged —')
  const page = await open('informatics')
  const rows = page.getByTestId('time-log-row')
  await rows.first().waitFor({ timeout:5000 }).catch(() => {})
  await reveals(page, 'time logs', { rows, first:rows.filter({ hasText:'Knitting' }), key:'time_logs', id:'tl-1' })
  await page.context().close()
}
{
  console.log('\n— Records —')
  const page = await open('records')
  await page.getByTestId('tracker-card').click(); await page.waitForTimeout(300)
  await page.getByRole('button', { name:'Entries', exact:true }).click(); await page.waitForTimeout(300)
  const rows = page.getByTestId('record-entry')
  await reveals(page, 'records', { rows, first:rows.filter({ hasText:'Two bags' }), key:'tracker_entries', id:'e-1' })
  await page.getByRole('button', { name:'Setup', exact:true }).click(); await page.waitForTimeout(300)
  const costs = page.getByTestId('record-cost')
  await reveals(page, 'fixed costs', { rows:costs, first:costs.filter({ hasText:'Stall' }), key:'tracker_folders', id:'fc-1' })
  await confirms(page, 'record people', { row:page.getByTestId('record-person'), key:'tracker_people', question:/Remove Robin\?/, gone:v => v.length === 0 })
  await confirms(page, 'record categories', { row:page.getByTestId('record-category'), key:'tracker_folders', question:/Delete "Flour"\?/, gone:v => v[0].categories.length === 0 })
  await page.getByRole('button', { name:'Back' }).first().click(); await page.waitForTimeout(300)
  await confirms(page, 'trackers', { row:page.getByTestId('tracker-card'), key:'tracker_folders', question:/Delete the "Bake sale" tracker and all its entries\?/,
    tapped: async () => !await page.getByTestId('tracker-card').isVisible(), gone:v => v.length === 0 })
  await page.context().close()
}
{
  console.log('\n— Settings —')
  const page = await open('today')
  await page.locator('[aria-label="Settings"]:visible').first().click(); await page.waitForTimeout(400)
  await page.getByTestId('settings-list').locator('b', { hasText: 'Reminders' }).click(); await page.waitForTimeout(400)
  const rows = page.getByTestId('saved-place')
  await reveals(page, 'saved places', { rows, first:rows.filter({ hasText:'Library' }), key:'bloom_saved_places', id:'pl-1' })
  await page.getByTestId('settings-back').click(); await page.getByTestId('settings-list').locator('b', { hasText: 'Calendars' }).click(); await page.waitForTimeout(400)
  await asks(page, 'subscribed calendars', { row:page.getByTestId('ext-calendar-row'), key:'external_calendars', question:'Remove', no:'No', yes:'Remove', gone:v => v.length === 0 })
  await page.context().close()
}
{
  console.log('\n— With a mouse —')
  const ctx = await browser.newContext({ viewport:{ width:1100, height:844 }, serviceWorkers:'block' })
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort())
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message))
  await page.goto(URL_, { waitUntil:'networkidle' })
  await page.evaluate(seed => { for (const [k, v] of Object.entries(seed)) localStorage.setItem('vivian_' + k, JSON.stringify(v)); localStorage.setItem('vivian_last_tab', 'thoughts') }, SEED)
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)
  await page.getByRole('button', { name:/List$/ }).click()
  const words = page.getByText('Try the new bakery'), b = await words.boundingBox()
  await page.mouse.move(b.x + 2, b.y + 8); await page.mouse.down(); await page.mouse.move(b.x + 80, b.y + 8, { steps:5 }); await page.waitForTimeout(700); await page.mouse.up()
  ok('dragging over a note’s words selects them and is not a hold', (await page.evaluate(() => getSelection().toString())).length > 3 && await bar(page).count() === 0)
  await ctx.close()
}

console.log('\n— Papers —')
{
  const SUPA = 'http://localhost:4643'   // never listened on: every answer is made up below
  execFileSync('npx', ['vite', 'build', '--outDir', 'dist-hold-papers', '--logLevel', 'error'], { cwd:REPO, stdio:'inherit',
    env:{ ...process.env, GITHUB_REPOSITORY:'', VITE_SUPABASE_URL:SUPA, VITE_SUPABASE_ANON_KEY:'anon-key' } })
  const two = await serve('dist-hold-papers')
  const UID = '00000000-0000-4000-8000-0000000000aa', EMAIL = 'someone@example.com', exp = Math.floor(Date.UTC(2030, 0, 1) / 1000)
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')
  const user = { id:UID, aud:'authenticated', role:'authenticated', email:EMAIL, app_metadata:{}, user_metadata:{}, created_at:at }
  const session = { access_token:`${b64({ alg:'HS256', typ:'JWT' })}.${b64({ sub:UID, role:'authenticated', exp })}.sig`, token_type:'bearer', expires_in:3600, expires_at:exp, refresh_token:'r', user }
  let papers = ['Ferns in shade', 'Bakery yeast'].map((title, i) => ({ id:'pa-' + i, title, authors:'A. Writer', section_count:2, created_at:at, updated_at:at, sections:[] }))
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  const deletes = []
  await ctx.route(u => u.origin !== new URL(two.url).origin, r => {
    const q = r.request(), u = new URL(q.url())
    if (u.origin !== SUPA) return r.abort()
    const json = (b, status = 200) => r.fulfill({ status, contentType:'application/json', headers:{ 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'*', 'Access-Control-Allow-Methods':'*' }, body:JSON.stringify(b) })
    if (q.method() === 'OPTIONS') return json({})
    if (u.pathname === '/auth/v1/user') return json(user)
    if (u.pathname.startsWith('/auth/')) return json(session)
    if (u.pathname === '/rest/v1/papers') {
      if (q.method() === 'DELETE') { const id = u.searchParams.get('id').replace('eq.', ''); deletes.push(id); papers = papers.filter(p => p.id !== id); return json([]) }
      return json(papers)
    }
    return json([])
  })
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message))
  page.asked = []; page.answer = false; page.setDefaultTimeout(8000)
  page.on('dialog', d => { page.asked.push(d.message()); page.answer ? d.accept() : d.dismiss() })
  await page.addInitScript(({ session, UID, EMAIL }) => {
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(session))
    localStorage.setItem('bloom_last_account', JSON.stringify({ id:UID, email:EMAIL, at:Date.now() }))
    localStorage.setItem('vivian_last_tab', 'papers')
  }, { session, UID, EMAIL })
  await page.goto(two.url); await page.waitForTimeout(2500)
  page.cdp = await ctx.newCDPSession(page); page.store = async () => papers
  await confirms(page, 'papers', { row:page.locator('.papers-card').filter({ hasText:'Bakery yeast' }), question:/Delete “Bakery yeast”\? Its audio and figures go too/,
    tapped: async () => !await page.locator('.papers-card').first().isVisible(), gone:v => v.length === 1 && v[0].id === 'pa-0' })
  await page.waitForTimeout(400)
  ok('papers: only that one leaves the shelf', same(deletes, ['pa-1']) && await page.locator('.papers-card').count() === 1)
  await ctx.close(); two.server.close()
}

ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close(); process.exit(fail ? 1 : 0)
