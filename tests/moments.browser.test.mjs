// The two offers on Today (lib/moments.js), in a real browser: a shorter first
// block after low energy, and an earlier time for tomorrow. Made-up records.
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
async function open({ commitments = [DENTIST], repeats = REPEATS, meta = {}, completions = {}, checkins = [], carry = null, at = [8, 30], width = 390 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2 })
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  const errors = []; page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: new Date(2026, 11, 15, ...at) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(({ commitments, repeats, meta, completions, checkins, carry }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitment_meta', meta); set('recurring_exceptions', {}); set('completions', completions); set('commitments', commitments)
    set('recurring_tasks_v2', Object.entries(repeats).map(([id, [label]]) => ({ id, label, days: [], startDate: null })))
    set('recurring_meta', Object.fromEntries(Object.entries(repeats).map(([id, [, d]]) => [id, { freq: 'daily', durationMins: d }])))
    set('wellness_checkins', checkins)
    // The past ones left undone were marked: an empty circle isn't evidence.
    set('day_notes', Object.fromEntries(commitments.filter(c => /^c-p\d+$/.test(c.id) && !c.done).map(c => [`${c.date}_${c.id}`, { taskId: c.id, date: c.date, notDone: true }])))
    set('wellness_mind', { since: Date.now(), rules: { care: false, morning: false, goodnight: false, askMissed: false, askCheckins: false, askLateNights: false, askBody: false, askPatterns: false } })
    for (const [k, v] of Object.entries(carry || {})) localStorage.setItem(k, v)
  }, { commitments, repeats, meta, completions, checkins, carry })
  await page.reload({ waitUntil: 'networkidle' })
  const skip = page.locator('.mind-scrim').getByRole('button', { name: 'Not today', exact: true })
  if (await skip.isVisible()) await skip.tap()
  return { ctx, page, errors }
}
const row = (page, id) => page.locator(`[data-task-row="${id}"]`).first().getAttribute('data-start-mins')
const note = (page) => page.getByTestId('fit-note'), ask = (page) => page.getByTestId('fit-ask')

const report = { id: 'c-report', text: 'Write report', date: day, time: '14:30', durationMins: 90, cat: 'work', done: false, createdAt: iso(8) }
const checkin = (h, energy, id) => ({ id, date: day, ts: iso(h), mood: 3, energy, energyPicked: true })
const text = (l) => l.innerText().catch(() => 'none')
console.log('— low energy, and a long one next —')
{
  const o = { commitments: [report], repeats: {}, checkins: [checkin(13, 2, 'k1')], at: [14, 0] }
  const { ctx, page, errors } = await open(o)
  const ask = page.getByTestId('shorter-ask'); await ask.waitFor().catch(() => {})
  ok('one question, from what was logged', /You rated your energy low earlier\. You’ve got 90 minutes set aside for Write report\. Shorten today’s block to 25\?/.test(await text(ask)), await text(ask))
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, 'shorter.png') })
  await ask.getByRole('button', { name: 'Shorten to 25 min' }).tap()
  const made = page.getByTestId('shorter-done')
  ok('today only: the task keeps its own 90 minutes', /I’ve set aside 25 minutes for Write report today instead of 90\. You can keep going if you feel up to it\./.test(await text(made)) && await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments'))[0].durationMins === 90), await text(made))
  ok('the timeline shows 2:30 to 2:55', await until(async () => /2:55 PM/.test(await page.locator('[data-task-row="c-report"]').first().innerText())))
  // Something lands in the minutes that came free.
  const put = (list) => page.evaluate(x => { const k = 'vivian_commitments', l = JSON.parse(localStorage.getItem(k)).filter(c => c.id !== 'c-call'); localStorage.setItem(k, JSON.stringify([...l, ...x])) }, list)
  await page.waitForTimeout(1000); await put([{ id: 'c-call', text: 'Call Mom', date: day, time: '15:00', durationMins: 30, cat: 'personal', done: false, createdAt: iso(14, 1) }])
  await page.reload({ waitUntil: 'networkidle' }); await made.waitFor()
  ok('it is still 25 minutes with something else in the time that came free', /2:30 – 2:55 PM/.test(await page.locator('[data-task-row="c-report"]').first().innerText()), await page.locator('[data-task-row="c-report"]').first().innerText())
  await made.getByRole('button', { name: 'Undo' }).tap()
  ok('Undo asks when something runs into the freed time', /Call Mom is in that time now/.test(await text(made)), await text(made))
  await made.getByRole('button', { name: 'Keep 25 min' }).tap()
  await put([]); await page.reload({ waitUntil: 'networkidle' }); await made.waitFor()
  await made.getByRole('button', { name: 'Undo' }).tap(); await page.waitForTimeout(800); await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(900)
  ok('Undo brings it back, and it doesn’t ask again', !/2:55 PM/.test(await page.locator('[data-task-row="c-report"]').first().innerText()) && await ask.count() === 0 && await made.count() === 0)
  ok('no page errors', !errors.length, errors.join()); await ctx.close()
  await Promise.all([['a later check-in with more energy answers it', { ...o, checkins: [checkin(13, 2, 'k1'), checkin(13.5, 4, 'k2')] }], ['nothing logged: nothing asked', { ...o, checkins: [] }], ['a fixed one is left alone', { ...o, meta: { 'c-report': { fixed: true } } }]].map(async ([n, x]) => {
    const b = await open({ ...x, checkins: x.checkins.map(c => c.id === 'k2' ? { ...c, ts: iso(13, 40) } : c) }); await b.page.waitForTimeout(1200)
    ok(n, await b.page.getByTestId('shorter-ask').count() === 0); await b.ctx.close()
  }))
}
console.log('— earlier tomorrow —')
{
  const past = Array.from({ length: 20 }, (_, i) => { const d = new Date(2026, 10, 20 + i); const late = i % 2
    return { id: 'c-p' + i, text: 'Sketching', date: `2026-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, time: late ? '18:00' : '10:00', durationMins: 30, cat: 'personal', done: late ? i % 10 === 1 : i % 10 !== 0, createdAt: new Date(2026, 10, 1).toISOString() } })
  const o = { commitments: [...past, { id: 'c-next', text: 'Sketching', date: '2026-12-16', time: '18:00', durationMins: 30, cat: 'personal', done: false, createdAt: iso(8) }], repeats: {}, at: [19, 30] }
  const { ctx, page, errors } = await open(o)
  const ask = page.getByTestId('earlier-ask'); await ask.waitFor().catch(() => {})
  const t = await text(ask)
  ok('the counts, and one offer', /You tended to check off Sketching more often when it was planned earlier: 8 of 10 times before 6:00 PM, compared with 2 of 10 later\. You’ve got it at 6:00 PM tomorrow\. Want to try 10:00 AM instead\?/.test(t), t)
  await ask.getByRole('button', { name: 'See evidence' }).tap()
  ok('the days behind it are there', /Dec 9, 6:00 PM: didn’t get to it/.test(await text(ask)) && /and 8 earlier/.test(await text(ask)) && /Older days: 4 of 5 earlier, 1 of 5 later\. Newer days: 4 of 5 earlier, 1 of 5 later\./.test(await text(ask)), await text(ask))
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, 'earlier.png') })
  const time = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).find(c => c.id === 'c-next').time.slice(0, 5))
  await ask.getByRole('button', { name: 'Try it' }).tap()
  ok('Try it moves tomorrow’s', await until(async () => await time() === '10:00'), await time())
  // Something lands on its old time tomorrow, starting earlier and running into it.
  await page.waitForTimeout(700)
  const put = (list) => page.evaluate(x => { const k = 'vivian_commitments', l = JSON.parse(localStorage.getItem(k)).filter(c => c.id !== 'c-seminar'); localStorage.setItem(k, JSON.stringify([...l, ...x])) }, list)
  await put([{ id: 'c-seminar', text: 'Seminar', date: '2026-12-16', time: '17:15', durationMins: 60, cat: 'meeting', done: false, createdAt: iso(19, 31) }])
  await page.reload({ waitUntil: 'networkidle' }); const doneNote = page.getByTestId('earlier-done'); await doneNote.waitFor()
  await doneNote.getByRole('button', { name: 'Undo' }).tap()
  ok('Undo says what is at its old time tomorrow, and waits', /Seminar is at 5:15 PM tomorrow and runs into Sketching’s old time\. Put Sketching back at 6:00 PM\?/.test(await text(doneNote)) && await time() === '10:00', await text(doneNote))
  await doneNote.getByRole('button', { name: 'Keep current time' }).tap()
  ok('Keep current time keeps it', await time() === '10:00')
  await put([]); await page.reload({ waitUntil: 'networkidle' }); await doneNote.waitFor()
  await page.getByTestId('earlier-done').getByRole('button', { name: 'Undo' }).tap()
  ok('Undo puts it back', await until(async () => await time() === '18:00') && await until(async () => await ask.count() === 0), await time())
  ok('no page errors', !errors.length, errors.join()); await ctx.close()
  const b = await open(o); await b.page.getByTestId('earlier-ask').getByRole('button', { name: 'Not a pattern' }).tap(); await b.page.waitForTimeout(600); await b.page.reload({ waitUntil: 'networkidle' }); await b.page.waitForTimeout(1200)
  ok('“Not a pattern” is remembered', await b.page.getByTestId('earlier-ask').count() === 0); await b.ctx.close()
  const w = await open({ ...o, commitments: [...o.commitments, { id: 'c-work', text: 'Work', date: '2026-12-16', time: '09:00', durationMins: 480, cat: 'career', done: false, createdAt: iso(8) }], meta: { 'c-work': { block: true } } }); await w.page.waitForTimeout(1200)
  ok('never into a Work block it isn’t part of (ChatGPT, comms #56)', await w.page.getByTestId('earlier-ask').count() === 0); await w.ctx.close()
  const c = await open({ ...o, at: [9, 0] }); await c.page.waitForTimeout(1000)
  ok('only in the evening', await c.page.getByTestId('earlier-ask').count() === 0); await c.ctx.close()
}
console.log('— earlier tomorrow, for a repeating one —')
{
  const past = Array.from({ length: 20 }, (_, i) => { const d = new Date(2026, 10, 20 + i), late = i % 2
    return { id: 'c-p' + i, text: 'Sketching', date: `2026-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, time: late ? '18:00' : '10:00', durationMins: 30, cat: 'personal', done: late ? i % 10 === 1 : i % 10 !== 0, createdAt: new Date(2026, 10, 1).toISOString() } })
  const K = 'vivian_timeshift_2026-12-16'
  const run = async (carry) => {
    const o = await open({ commitments: past, repeats: { 'r-next': ['18:00 — Sketching', 30] }, at: [19, 30], carry }), { page } = o
    const at = () => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}')['r-next'] ?? null, K)
    await page.getByTestId('earlier-ask').getByRole('button', { name: 'Try it' }).tap()
    await page.getByTestId('earlier-done').waitFor(); await page.waitForTimeout(600)
    return { ...o, at, tried: await at() }
  }
  await Promise.all([
    async () => {
      const { ctx, page, at, tried } = await run({ [K]: JSON.stringify({ 'r-next': 1110 }) })
      await page.reload({ waitUntil: 'networkidle' }); await page.getByTestId('earlier-done').getByRole('button', { name: 'Undo' }).tap()
      ok('Undo goes back to the time you had moved it to', tried === 600 && await until(async () => await at() === 1110), `${tried} ${await at()}`); await ctx.close()
    },
    async () => {
      const { ctx, page, at, tried } = await run()
      await page.getByTestId('earlier-done').getByRole('button', { name: 'Undo' }).tap()
      ok('with none, it goes back to its own time', tried === 600 && await until(async () => await at() === null), `${tried} ${await at()}`); await ctx.close()
    },
    async () => {
      const { ctx, page, at } = await run()
      // Moved by hand on another device, and carried here.
      await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('vivian_day_moves')); m['2026-12-16'] = { ...m['2026-12-16'], shifts: { 'r-next': 900 }, at: Date.now() + 5000 }; localStorage.setItem('vivian_day_moves', JSON.stringify(m)) })
      await page.reload({ waitUntil: 'networkidle' }); const m = page.getByTestId('earlier-moved'); await m.waitFor()
      ok('moved by you since: it says so and leaves it', /You’ve already moved Sketching, so I left it where it is\./.test(await text(m)) && await m.getByRole('button', { name: 'Undo' }).count() === 0 && await at() === 900, `${await text(m)} ${await at()}`)
      await m.getByRole('button', { name: 'Okay' }).tap(); ok('and goes on Okay', await until(async () => await m.count() === 0) && await at() === 900); await ctx.close()
    },
  ].map(f => f()))
}
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
