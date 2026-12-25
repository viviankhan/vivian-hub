// Flexible things making room on Today (lib/fitDay.js), in a real browser:
// what moves, what doesn't, See changes, Undo, a second device, and no room.
import { seeLine } from './_offers.mjs'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const base = '/bloom/'
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png' }
const server = http.createServer((req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname
  if (!path.startsWith(base)) { res.writeHead(404); res.end(); return }
  const target = resolve(dist, path.slice(base.length))
  const file = target.startsWith(dist + sep) && extname(target) && existsSync(target) ? target : join(dist, 'index.html')
  res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}${base}`
const launch = process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {}
let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : x) }
const until = async (f) => { for (let i = 0; i < 40; i++) { if (await f().catch(() => false)) return true; await new Promise(r => setTimeout(r, 150)) } return false }
const day = '2026-12-15', iso = (h, m = 0, d = 15) => new Date(2026, 11, d, h, m).toISOString()
const browser = await chromium.launch(launch)
const REPEATS = { 'r-walk': ['10:00 — Stretch', 20], 'r-meds': ['10:15 — Take meds', 5], 'r-mail': ['11:00 — Check email', 30] }
const DENTIST = { id: 'c-dentist', text: 'Dentist', date: day, time: '10:00', durationMins: 60, cat: 'meeting', done: false, createdAt: iso(8) }
async function open({ commitments = [DENTIST], repeats = REPEATS, meta = {}, completions = {}, carry = null, at = [8, 30], width = 390 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2 })
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  const errors = []; page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: new Date(2026, 11, 15, ...at) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(({ commitments, repeats, meta, completions, carry }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitment_meta', meta); set('recurring_exceptions', {}); set('completions', completions); set('commitments', commitments)
    set('recurring_tasks_v2', Object.entries(repeats).map(([id, [label]]) => ({ id, label, days: [], startDate: null })))
    set('recurring_meta', Object.fromEntries(Object.entries(repeats).map(([id, [, d]]) => [id, { freq: 'daily', durationMins: d }])))
    set('wellness_mind', { rules: { care: false } })
    for (const [k, v] of Object.entries(carry || {})) localStorage.setItem(k, v)
  }, { commitments, repeats, meta, completions, carry })
  await page.reload({ waitUntil: 'networkidle' })
  const skip = page.locator('.mind-scrim').getByRole('button', { name: 'Not today', exact: true })
  if (await skip.isVisible()) await skip.tap()
  return { ctx, page, errors }
}
const row = (page, id) => page.locator(`[data-task-row="${id}"]`).first().getAttribute('data-start-mins')
const note = (page) => page.getByTestId('fit-note'), ask = (page) => page.getByTestId('fit-ask')

console.log('— a dentist appointment lands on the stretch —')
{
  const { ctx, page, errors } = await open()
  await note(page).waitFor().catch(() => {})
  const t = await note(page).innerText().catch(async () => 'none: ' + (await page.locator('main, #root').first().innerText()).slice(0, 700))
  ok('says what moved and why, in one line', /Dentist is at 10:00 AM, so I moved Stretch to 11:30 AM\./.test(t), t)
  ok('to the first time that is really free', await until(async () => await row(page, 'r-walk') === '690'), await row(page, 'r-walk').catch(() => ''))
  ok('the dose, the appointment and the rest stay', await row(page, 'c-dentist').catch(() => '600') === '600' && await row(page, 'r-mail') === '660' && !(await page.evaluate(d => /r-meds/.test(localStorage.getItem('vivian_timeshift_' + d) || ''), day)))
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, 'fit.png') })
  await note(page).getByRole('button', { name: 'See changes' }).tap()
  ok('See changes shows from and to', /Stretch: 10:00 AM → 11:30 AM/.test(await note(page).innerText()))
  ok('no page-wide overflow', await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
  await page.waitForTimeout(900)
  const moves = async () => page.evaluate(d => JSON.parse(localStorage.getItem('vivian_timeshift_' + d) || '{}'), day)
  const before = JSON.stringify(await moves())
  await page.reload({ waitUntil: 'networkidle' }); await note(page).waitFor(); await page.waitForTimeout(900)
  ok('opening it again moves nothing more', JSON.stringify(await moves()) === before, before + JSON.stringify(await moves()))
  // Another device gets the day's moves from the account, not this phone's own copy.
  const synced = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /^vivian_day_moves$/.test(k))))
  const two = await open({ carry: synced })
  await note(two.page).waitFor().catch(() => {})
  ok('another device shows the same move', Object.keys(synced).length === 1 && await until(async () => await row(two.page, 'r-walk') === '690'), JSON.stringify(synced))
  await note(two.page).getByRole('button', { name: 'Undo' }).tap()
  const back = two.page.getByTestId('fit-back')
  ok('Undo says what is at the old time now, and moves nothing yet', /Dentist is still at 10:00 AM\. Put Stretch back at 10:00 AM\?/.test(await back.innerText()) && await row(two.page, 'r-walk') === '690', await back.innerText().catch(() => 'none'))
  if (process.env.SHOT_DIR) await two.page.screenshot({ path: join(process.env.SHOT_DIR, 'fit-back.png') })
  await back.getByRole('button', { name: 'Put it back' }).tap()
  ok('Dentist hasn’t moved', await row(two.page, 'c-dentist').catch(() => '600') === '600')
  ok('Put it back does, and only that', await until(async () => await row(two.page, 'r-walk').catch(() => '600') !== '690') && await note(two.page).count() === 0)
  await two.page.waitForTimeout(900); await two.page.reload({ waitUntil: 'networkidle' }); await two.page.waitForTimeout(1200)
  ok('and it isn’t moved again', await note(two.page).count() === 0 && Object.keys(await two.page.evaluate(d => JSON.parse(localStorage.getItem('vivian_timeshift_' + d) || '{}'), day)).join() === 'fitno:r-walk')
  ok('no page errors', !errors.length && !two.errors.length, errors.concat(two.errors).join())
  await two.ctx.close(); await ctx.close()
}
console.log('— what is left alone —')
await Promise.all([
  ['two things you put together yourself', { commitments: [{ ...DENTIST, createdAt: iso(8) }, { id: 'c-call', text: 'Call Mom', date: day, time: '10:30', durationMins: 15, cat: 'personal', done: false, createdAt: iso(8, 10) }], repeats: {} }],
  ['a stretch already ticked', { completions: { [day + '_r-walk']: true } }],
  ['one with a step already done', { commitments: [DENTIST, { id: 'c-pack', text: 'Pack', date: day, time: '10:30', durationMins: 20, cat: 'personal', done: false, createdAt: iso(7) }], repeats: {}, meta: { 'c-pack': { subtasks: [{ id: 's1', text: 'Bag', done: true }, { id: 's2', text: 'Charger', done: false }] } } }],
  ['a bus', { repeats: { 'r-bus': ['10:10 — Bus Ride', 20] } }],
].map(async ([name, o]) => {
  const { ctx, page } = await open(o); await page.waitForTimeout(1500)
  ok(name, await note(page).count() === 0 && await ask(page).count() === 0 && !(await page.evaluate(d => /fit/.test(localStorage.getItem('vivian_timeshift_' + d) || ''), day)))
  await ctx.close()
}))
console.log('— no room —')
{
  const full = { commitments: [{ ...DENTIST, durationMins: 210 }, { id: 'c-call', text: 'Call Mom', date: day, time: '10:15', durationMins: 15, cat: 'personal', done: false, createdAt: iso(7) }], repeats: {} }
  const a = await open(full)
  await ask(a.page).waitFor().catch(() => {})
  const t = await ask(a.page).innerText().catch(() => 'none')
  ok('one question, and nothing moved', /Dentist at 10:00 AM overlaps Call Mom\. I couldn’t find a nearby opening today\./.test(t) && await note(a.page).count() === 0, t)
  if (process.env.SHOT_DIR) await a.page.screenshot({ path: join(process.env.SHOT_DIR, 'fit-ask.png') })
  await ask(a.page).getByRole('button', { name: 'Leave it here' }).tap()
  await a.page.waitForTimeout(900); await a.page.reload({ waitUntil: 'networkidle' }); await a.page.waitForTimeout(1200)
  ok('Leave as is is remembered', await ask(a.page).count() === 0)
  await a.ctx.close()
  const b = await open(full)
  await ask(b.page).getByRole('button', { name: 'Tomorrow instead' }).tap()
  ok('Move to tomorrow moves it, and drops nothing', await until(async () => b.page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).find(c => c.id === 'c-call')?.date === '2026-12-16')))
  ok('at the same time, which is free', await b.page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).find(c => c.id === 'c-call').time?.slice(0, 5)) === '10:15')
  await b.ctx.close()
  const c = await open({ ...full, commitments: [...full.commitments, { id: 'c-class', text: 'Seminar', date: '2026-12-16', time: '10:00', durationMins: 60, cat: 'class', done: false, createdAt: iso(7) }] })
  await ask(c.page).getByRole('button', { name: 'Tomorrow instead' }).tap()
  ok('taken tomorrow too: it goes on the list with no time', await until(async () => c.page.evaluate(() => { const t = JSON.parse(localStorage.getItem('vivian_commitments')).find(c => c.id === 'c-call'); return t.date === '2026-12-16' && !t.time })))
  await c.ctx.close()
}
console.log('— undo touches only what’s on screen —')
{
  const { ctx, page } = await open()
  await note(page).getByRole('button', { name: 'Okay' }).tap(); await page.waitForTimeout(900)
  // A second appointment lands on the email later that day.
  await page.evaluate(d => { const k = 'vivian_commitments', list = JSON.parse(localStorage.getItem(k)); list.push({ id: 'c-visit', text: 'Visit', date: d, time: '13:00', durationMins: 60, cat: 'meeting', done: false, createdAt: new Date(2026, 11, 15, 8, 20).toISOString() }); localStorage.setItem(k, JSON.stringify(list))
    const r = JSON.parse(localStorage.getItem('vivian_recurring_tasks_v2')); r.push({ id: 'r-tidy', label: '13:15 — Tidy', days: [], startDate: null }); localStorage.setItem('vivian_recurring_tasks_v2', JSON.stringify(r))
    const m = JSON.parse(localStorage.getItem('vivian_recurring_meta')); m['r-tidy'] = { freq: 'daily', durationMins: 20 }; localStorage.setItem('vivian_recurring_meta', JSON.stringify(m)) }, day)
  await page.reload({ waitUntil: 'networkidle' }); await note(page).waitFor(); await page.waitForTimeout(900)
  ok('the second move is the one shown', /Visit is at 1:00 PM, so I moved Tidy to 2:00 PM\./.test(await note(page).innerText()), await note(page).innerText())
  await note(page).getByRole('button', { name: 'Undo' }).tap(); await page.getByTestId('fit-back').getByRole('button', { name: 'Put it back' }).tap(); await page.waitForTimeout(300)
  const kept = await page.evaluate(d => JSON.parse(localStorage.getItem('vivian_timeshift_' + d) || '{}'), day)
  ok('the first, already okayed, stays (ChatGPT, comms #56)', kept['r-walk'] === 690 && kept['r-tidy'] === undefined, JSON.stringify(kept))
  await ctx.close()
}
console.log('— what Bloom moved today, after Okay —')
{
  const { ctx, page, errors } = await open()
  const hist = page.getByTestId('move-history'), list = page.getByTestId('move-list'), back = page.getByTestId('fit-back')
  await note(page).getByRole('button', { name: 'Okay' }).tap(); await page.waitForTimeout(900)
  await page.reload({ waitUntil: 'networkidle' }); await seeLine(page, 'move-history', 8000)
  ok('one small line, closed', /Changes Bloom made \(1\)/.test(await hist.innerText()) && await list.count() === 0 && await note(page).count() === 0)
  await (await seeLine(page, 'move-history', 8000)).tap()
  ok('it says what moved and why', /Moved Stretch from 10:00 AM to 11:30 AM · made room for Dentist/.test(await list.innerText()), await list.innerText())
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, 'fit-history.png') })
  await list.getByRole('button', { name: 'Undo' }).tap()
  ok('Undo there asks about Dentist too', /Dentist is still at 10:00 AM/.test(await back.innerText()))
  await back.getByRole('button', { name: 'Keep current time' }).tap(); await page.waitForTimeout(500)
  ok('Keep current time keeps it', await row(page, 'r-walk') === '690' && await back.count() === 0 && await (await seeLine(page, 'move-history')).count() === 1)
  // The appointment is cancelled. The dose at 10:15 was always there, and it is still said.
  await page.evaluate(() => localStorage.setItem('vivian_commitments', '[]')); await page.reload({ waitUntil: 'networkidle' }); await seeLine(page, 'move-history', 8000); await (await seeLine(page, 'move-history', 8000)).tap()
  await list.getByRole('button', { name: 'Undo' }).tap()
  ok('anything else in that time is said too', /Take meds is at 10:15 AM and overlaps the old time\. Put Stretch back at 10:00 AM\?/.test(await back.innerText()), await back.innerText().catch(() => 'none'))
  await back.getByRole('button', { name: 'Keep current time' }).tap(); await page.waitForTimeout(400)
  await page.evaluate(() => localStorage.setItem('vivian_recurring_tasks_v2', JSON.stringify(JSON.parse(localStorage.getItem('vivian_recurring_tasks_v2')).filter(t => t.id !== 'r-meds')))); await page.reload({ waitUntil: 'networkidle' }); await seeLine(page, 'move-history', 8000); await (await seeLine(page, 'move-history', 8000)).tap()
  await list.getByRole('button', { name: 'Undo' }).tap()
  ok('a free time goes straight back', await back.count() === 0 && await until(async () => await row(page, 'r-walk') === '600') && await (await seeLine(page, 'move-history')).count() === 0)
  ok('no page errors', !errors.length, errors.join()); await ctx.close()
}
{
  const { ctx, page } = await open()
  await note(page).getByRole('button', { name: 'Okay' }).tap(); await page.waitForTimeout(900)
  await page.evaluate(d => localStorage.setItem('vivian_completions', JSON.stringify({ [d + '_r-walk']: true })), day)
  await page.reload({ waitUntil: 'networkidle' }); await (await seeLine(page, 'move-history', 8000)).tap()
  ok('once it’s ticked it stays in the list, with nothing to undo', /Moved Stretch/.test(await page.getByTestId('move-list').innerText()) && await page.getByTestId('move-list').getByRole('button').count() === 0)
  await ctx.close()
}
const okay = async (page) => { await note(page).getByRole('button', { name: 'Okay' }).tap(); await page.waitForTimeout(900) }
const edit = (page, k, f) => page.evaluate(([k, f]) => localStorage.setItem('vivian_' + k, JSON.stringify(eval(f)(JSON.parse(localStorage.getItem('vivian_' + k) || 'null')))), [k, String(f)])
const again = (page) => page.reload({ waitUntil: 'networkidle' })
const FREE = { 'r-walk': REPEATS['r-walk'] }
await Promise.all([
  async () => {
    // The appointment goes and a different one lands at the same time.
    const { ctx, page } = await open({ repeats: FREE }); await okay(page)
    await edit(page, 'commitments', () => [{ id: 'c-other', text: 'Haircut', date: '2026-12-15', time: '10:00', durationMins: 60, cat: 'meeting', done: false, createdAt: '2026-12-15T08:20:00.000Z' }]); await again(page)
    await (await seeLine(page, 'move-history', 8000)).tap()
    ok('a different event at the same time is never named as the cause', /made room for Dentist/.test(await page.getByTestId('move-list').innerText()), await page.getByTestId('move-list').innerText())
    await page.getByTestId('move-list').getByRole('button', { name: 'Undo' }).tap()
    ok('nor called “still” there', /Haircut is at 10:00 AM and overlaps the old time\. Put Stretch back at 10:00 AM\?/.test(await page.getByTestId('fit-back').innerText()), await page.getByTestId('fit-back').innerText())
    await ctx.close()
  },
  async () => {
    // Its old start has gone by, though its old end hasn't.
    const { ctx, page } = await open({ repeats: { 'r-walk': ['10:00 — Stretch', 30] } }); await note(page).waitFor(); await page.waitForTimeout(900)
    ok('Undo is there while the old start is ahead', await note(page).getByRole('button', { name: 'Undo' }).count() === 1)
    const to = await row(page, 'r-walk')
    await page.clock.setFixedTime(new Date(2026, 11, 15, 10, 10)); await note(page).getByRole('button', { name: 'Undo' }).tap(); await page.waitForTimeout(500)
    ok('tapped just after it passed: nothing goes back', await row(page, 'r-walk') === to && await page.getByTestId('fit-back').count() === 0)
    await again(page); await note(page).waitFor()
    ok('and Undo is gone', await note(page).getByRole('button', { name: 'Undo' }).count() === 0 && await row(page, 'r-walk') === to)
    // Its new time comes before you tap Okay, then it's taken off for good.
    await page.clock.setFixedTime(new Date(2026, 11, 15, 11, 5)); await again(page); await seeLine(page, 'move-history', 8000)
    ok('its new time came before Okay: it is in the list, once', await note(page).count() === 0 && /\(1\)/.test(await page.getByTestId('move-history').innerText()))
    await edit(page, 'recurring_tasks_v2', () => []); await edit(page, 'commitments', () => []); await again(page); await (await seeLine(page, 'move-history', 8000)).tap()
    const t = await page.getByTestId('move-list').innerText()
    ok('and still there, by name, after both are gone', /Moved Stretch from 10:00 AM to 11:00 AM · made room for Dentist/.test(t) && await page.getByTestId('move-list').getByRole('button').count() === 0, t)
    await ctx.close()
  },
  async () => {
    // Two moved for one long appointment, which then gets shorter: only the
    // later old time is clear.
    const { ctx, page } = await open({ commitments: [{ ...DENTIST, durationMins: 90 }], repeats: { ...FREE, 'r-read': ['11:00 — Read', 20] } }); await note(page).waitFor(); await page.waitForTimeout(900)
    ok('two moved together', /I moved two flexible things/.test(await note(page).innerText()), await note(page).innerText())
    const was = await row(page, 'r-walk')
    await edit(page, 'commitments', l => l.map(c => ({ ...c, durationMins: 45 }))); await again(page); await note(page).waitFor(); await page.waitForTimeout(500)
    await note(page).getByRole('button', { name: 'Undo' }).tap()
    ok('the clear one goes back', await until(async () => await row(page, 'r-read') === '660'), await row(page, 'r-read'))
    ok('the other is asked about and stays', /Dentist is still at 10:00 AM\. Put Stretch back/.test(await page.getByTestId('fit-back').innerText()) && await row(page, 'r-walk') === was)
    await page.getByTestId('fit-back').getByRole('button', { name: 'Put it back' }).tap()
    ok('Put it back puts back that one only', await until(async () => await row(page, 'r-walk').catch(() => '600') === '600') && await row(page, 'r-read') === '660' && await page.getByTestId('fit-back').count() === 0)
    await ctx.close()
  },
  async () => {
    // An event on a subscribed calendar takes the old time.
    const { ctx, page } = await open({ repeats: FREE }); await page.route('https://cal.example.invalid/**', r => r.abort()); await okay(page)
    await edit(page, 'commitments', () => [])
    await page.evaluate(d => { localStorage.setItem('vivian_external_calendars', JSON.stringify([{ id: 'uni', name: 'Uni', url: 'https://cal.example.invalid/feed.ics', color: '#C2410C', enabled: true }]))
      localStorage.setItem('bloom_extcal_uni', JSON.stringify({ fetchedAt: Date.now(), events: [{ uid: 's1', summary: 'Seminar', startDate: d, endDate: d, allDay: false, startTime: '09:45', endTime: '10:15' }] })) }, day)
    await again(page); const h = page.getByTestId('move-history'), back = page.getByTestId('fit-back'); await (await seeLine(page, 'move-history', 8000)).tap()
    const undo = page.getByTestId('move-list').getByRole('button', { name: 'Undo' }); await undo.tap()
    ok('a subscribed calendar’s event is seen, by name', /Seminar is at 9:45 AM and overlaps the old time\. Put Stretch back at 10:00 AM\?/.test(await back.innerText()), await back.innerText().catch(() => 'none'))
    await back.getByRole('button', { name: 'Keep current time' }).tap(); await page.waitForTimeout(300)
    ok('Keep current time keeps it', await row(page, 'r-walk') === '660' && await back.count() === 0)
    await undo.tap(); await back.getByRole('button', { name: 'Put it back' }).tap()
    ok('Put it back puts it back', await until(async () => await row(page, 'r-walk').catch(() => '600') === '600') && await h.count() === 0)
    await ctx.close()
  },
].map(f => f()))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
