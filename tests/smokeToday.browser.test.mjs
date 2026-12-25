// A walk through Today at three phone widths, with made-up records (ChatGPT,
// comms #60): questions stay quiet lines beside a dose that is due, a drag is
// safe, a change Bloom made can be opened and undone, a dose's time can be
// changed and removed, midnight passes, and Insights opens with nothing over it.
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
let pass = 0, fail = 0
const day = '2026-12-15', iso = (h, m = 0) => new Date(2026, 11, 15, h, m).toISOString()
const until = async (f) => { for (let i = 0; i < 40; i++) { if (await f().catch(() => false)) return true; await new Promise(r => setTimeout(r, 150)) } return false }
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})

async function walk(width) {
  const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok  ' : '  FAIL', `${width}: ${n}`, c ? '' : x) }
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2 })
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  const errors = []; page.on('pageerror', e => errors.push(String(e)))
  const shot = async (n) => { if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, `smoke-${width}-${n}.png`) }) }
  await page.clock.install({ time: new Date(2026, 11, 15, 8, 30) })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(({ day, at }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {}); set('day_notes', {})
    set('commitments', [
      { id: 'c-dentist', text: 'Dentist', date: day, time: '10:00', durationMins: 60, cat: 'meeting', done: false, createdAt: at },
      { id: 'c-draw', text: 'Sketching', date: day, time: '14:00', durationMins: 30, cat: 'personal', done: false, createdAt: at },
      { id: 'c-exam', text: 'MCAT practice exam', date: '2026-12-14', time: '09:00', durationMins: 240, cat: 'study', done: false, createdAt: '2026-12-10T12:00:00.000Z' }])
    set('recurring_tasks_v2', [
      { id: 'r-walk', label: '10:00 — Stretch', days: [], startDate: null }, { id: 'r-med', label: '08:00 — Morning meds', days: [], startDate: day },
      { id: 'r-read', label: '07:00 — MCAT practice', days: [], startDate: '2026-12-08' }])
    set('recurring_meta', { 'r-walk': { freq: 'daily', durationMins: 20 }, 'r-med': { freq: 'daily', durationMins: 5 }, 'r-read': { freq: 'daily', durationMins: 30 } })
    set('med_tasks', { 'r-med': true })
    // Up in the night, on the phone: with the missed practice, two questions.
    const t = (d, h, m) => new Date(2026, 11, d, h, m).getTime(), seen = t(15, 8, 29)
    set('wellness_mind', { since: t(1, 0, 0) })
    const presence = { seen, handled: 'gap-' + Math.floor(seen / 60000), handledAt: seen, visits: [[t(14, 23, 30), t(15, 0, 15)], [t(15, 2, 40), t(15, 3, 5)], [t(15, 8, 28), seen]] }
    localStorage.setItem('bloom_presence', JSON.stringify(presence)); set('wellness_presence', presence)
  }, { day, at: iso(8) })
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  const covered = () => page.evaluate(() => [...document.querySelectorAll('.mind-scrim, .modal, [aria-modal="true"]')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' }).map(e => e.className).join())
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  const row = (id) => page.locator(`[data-task-row="${id}"]`).first().getAttribute('data-start-mins')
  const saved = (k) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
  const step = async (name, f) => { try { await f() } catch (e) { ok(name, false, String(e).split('\n').slice(0, 4).join(' ')); await shot('stuck') } }

  await step('Today', async () => {
    await page.getByTestId('med-due').waitFor()
    await shot('today')
    ok('nothing opened by itself, with a dose due', !(await covered()), await covered())
    ok('one line, and it’s what Bloom moved', await page.locator('[data-offer]').count() === 1 && await page.getByTestId('fit-note').isVisible(), await page.locator('[data-offer]').allInnerTexts())
    ok('nothing runs off the side', await wide() <= 0, String(await wide()))
  })
  await step('the dose', async () => {
    await page.getByTestId('med-took').tap(); await page.getByTestId('dose-earlier').tap()
    ok('the time box starts empty', await page.getByTestId('dose-when').inputValue() === '')
    await page.getByTestId('dose-when').fill(day + 'T08:05'); await page.getByTestId('dose-save').tap()
    const at = async () => (await saved('day_notes'))?.[day + '_r-med']?.takenAt || null
    ok('the time given is kept', await until(async () => await at() === iso(8, 5)), String(await at()))
    await page.locator('[data-task-row="r-med"]').first().getByText('Morning meds', { exact: true }).tap()
    await page.getByTestId('dose-edit').tap(); await page.getByTestId('dose-earlier').tap()
    await page.getByTestId('dose-when').fill(day + 'T08:15'); await page.getByTestId('dose-save').tap()
    ok('it can be changed', await until(async () => await at() === iso(8, 15)), String(await at()))
    await shot('dose'); await page.getByTestId('dose-clear').tap()
    ok('and removed, with the tick kept', await until(async () => await at() === null) && (await saved('completions'))[day + '_r-med'] === true)
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200)
  })
  await step('the change', async () => {
    const note = page.getByTestId('fit-note'), hist = page.getByTestId('move-history'), list = page.getByTestId('move-list')
    ok('Bloom says what it moved', /Dentist is at 10:00 AM, so I moved Stretch to 11:00 AM\./.test(await note.innerText()), await note.innerText())
    await note.getByRole('button', { name: 'Okay' }).tap(); await seeLine(page, 'move-history'); await hist.tap()
    ok('then keeps it in the list', /Moved Stretch from 10:00 AM to 11:00 AM · made room for Dentist/.test(await list.innerText()))
    await shot('changes'); await list.getByRole('button', { name: 'Undo' }).tap()
    ok('Undo asks first', /Dentist is still at 10:00 AM/.test(await page.getByTestId('fit-back').innerText()))
    await page.getByTestId('fit-back').getByRole('button', { name: 'Keep current time' }).tap()
    ok('and keeping it changes nothing', await row('r-walk') === '660'); if (await hist.isVisible()) await hist.tap()
    if (await page.getByTestId('offer-more').getAttribute('aria-expanded') === 'true') await page.getByTestId('offer-more').tap()
  })
  await step('the questions', async () => {
    await until(async () => await page.locator('[data-offer]').count() > 0)
    ok('questions are lines, one shown at a time', await page.locator('[data-offer]').count() === 1, String(await page.locator('[data-offer]').count()))
    ok('and nothing opened by itself', !(await covered()), await covered())
  })
  await step('a drag', async () => {
    const cdp = await ctx.newCDPSession(page), pill = page.locator('[data-task-row="c-draw"] [data-testid="task-pill"]')
    await pill.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400)
    const b = await pill.boundingBox(), x = b.x + b.width / 2, y = b.y + 10
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    await touch('touchStart', y); await page.waitForTimeout(500)
    for (let i = 1; i <= 10; i++) { await touch('touchMove', y + 8 * i); await page.waitForTimeout(25) }
    const said = await page.locator('[data-testid="drag-time"]').textContent().catch(() => '')
    await touch('touchEnd', y + 80); await page.waitForTimeout(700)
    const t = (await saved('commitments')).find(c => c.id === 'c-draw').time.slice(0, 5), h = +t.slice(0, 2)
    ok('it lands where the drag said', t !== '14:00' && said.startsWith(`${h % 12 || 12}:${t.slice(3)}`), `${said} / ${t}`)
    ok('and only it moved', (await saved('commitments')).find(c => c.id === 'c-dentist').time.slice(0, 5) === '10:00' && await row('r-walk') === '660')
    const box = page.locator('.shift-choices, [data-testid="shift-choices"]')
    if (await box.count()) await box.getByRole('button').last().tap()
  })
  await step('Insights', async () => {
    await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await page.getByTestId('study').waitFor()
    ok('Insights opens with nothing over it', !(await covered()) && await wide() <= 0, `${await covered()} ${await wide()}`); await shot('insights')
    await page.locator('.nav-btn', { hasText: 'Today' }).first().dispatchEvent('click'); await page.locator('[data-task-row]').first().waitFor()
  })
  await step('midnight', async () => {
    await page.clock.setSystemTime(new Date(2026, 11, 15, 23, 59, 40)); await page.clock.runFor(1500); await page.waitForTimeout(500)
    await page.clock.setSystemTime(new Date(2026, 11, 16, 0, 0, 20)); await page.clock.runFor(61000); await page.waitForTimeout(800)
    ok('the open app goes on to the 16th', await until(async () => /December 16/.test((await page.locator('#root').innerText()).replace(/\s+/g, ' '))))
    ok('yesterday’s change isn’t shown as today’s', await page.getByTestId('move-history').count() === 0 && await page.getByTestId('fit-note').count() === 0)
    ok('and nothing opened by itself', !(await covered()), await covered()); await shot('midnight')
    ok('one question shown', await page.locator('[data-offer]').count() === 1)
    const more = page.getByTestId('offer-more')
    ok('with the rest behind one line', await more.count() === 1)
    if (await more.count()) { await more.tap(); ok('which opens to them', await page.locator('[data-offer]').count() > 1, String(await page.locator('[data-offer]').count())); await shot('offers'); await more.tap() }
  })
  ok('no page errors', !errors.length, errors.join()); await ctx.close()
}
await Promise.all([320, 390, 430].map(walk))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
