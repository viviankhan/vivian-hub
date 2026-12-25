// "Did you take your meds?" in the real app, and Insights → Places.
//
// A daily 8:00 med with no answer: opening Bloom at 9:00 asks about
// yesterday's dose, then today's. "Yes" ticks it; "No" → "Taking them now"
// ticks it with the time; "No" → "Skip meds" marks it skipped without the
// how-are-you sheet. Answered doses aren't asked again.

import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4197, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

async function open(width = 430) {
  const ctx = await browser.newContext({ viewport:{ width, height:900 }, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date(2026, 10, 6, 9, 0) })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {})
    set('recurring_tasks_v2', [{ id:'r-med', label:'08:00 — Morning meds', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-med': { freq:'daily' } })
    set('med_tasks', { 'r-med': true })
    set('completions', {}); set('day_notes', {})
  })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  return { ctx, page }
}
const read = (page, k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
const sheet = (page) => page.getByTestId('med-due')

const when = (page) => page.getByTestId('med-when')
const noteOf = async (page, day) => (await read(page, 'day_notes'))?.[`${day}_r-med`] || null
const reload = async (page) => { await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200) }
// The dose's own details, for today's dose.
const details = async (page) => { await page.getByText('Morning meds', { exact: true }).first().click(); await page.waitForTimeout(500) }

console.log('\n— taken, with no time given —')
{
  const { ctx, page } = await open()
  ok('asks about yesterday first', await sheet(page).isVisible() && /Yesterday at 8:00/i.test(await sheet(page).innerText()), await sheet(page).innerText().catch(() => ''))
  ok('and says there are two', /1 of 2/i.test(await sheet(page).innerText()))
  await page.getByTestId('med-took').click(); await page.waitForTimeout(300)
  ok('the answer is saved at once', (await read(page, 'completions'))['2026-11-05_r-med'] === true)
  ok('then the same card asks when', /Taken ✓\. Want to add when\?/.test(await when(page).innerText()) && !(await sheet(page).isVisible()))
  ok('with no time saved', !(await noteOf(page, '2026-11-05'))?.takenAt)
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/dose-when.png' : '/dev/null' }).catch(() => {})
  await page.getByTestId('dose-done').click(); await page.waitForTimeout(300)
  ok('then today', /Today at 8:00/i.test(await sheet(page).innerText()))
  ok('the day stays open underneath', await page.locator('.nav-btn').first().isEnabled())
  await page.getByTestId('med-took').click(); await page.waitForTimeout(300); await page.getByTestId('dose-done').click(); await page.waitForTimeout(300)
  ok('both cards go away', !(await sheet(page).isVisible()) && !(await when(page).isVisible()))
  ok('Done leaves both times unknown', !(await noteOf(page, '2026-11-05'))?.takenAt && !(await noteOf(page, '2026-11-06'))?.takenAt)
  await reload(page)
  ok('answered doses are not asked again', !(await sheet(page).isVisible()) && !(await when(page).isVisible()))
  await details(page)
  ok('its details say the time isn’t recorded', /Taken · time not recorded/.test(await page.getByTestId('dose-taken').innerText()))
  await page.getByTestId('dose-edit').click(); await page.getByTestId('dose-earlier').click()
  await page.getByTestId('dose-when').fill('2026-11-06T08:42'); await page.getByTestId('dose-save').click(); await page.waitForTimeout(300)
  ok('and it can be added there later', /Taken at 8:42 AM/.test(await page.getByTestId('dose-taken').innerText()))
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/dose-details.png' : '/dev/null' }).catch(() => {})
  await page.getByTestId('dose-clear').click(); await page.waitForTimeout(300)
  ok('and taken off again, with the dose still ticked', /time not recorded/.test(await page.getByTestId('dose-taken').innerText()) && (await read(page, 'completions'))['2026-11-06_r-med'] === true)
  await ctx.close()
}

console.log('\n— just now, and earlier on another day —')
{
  const { ctx, page } = await open()
  await page.getByTestId('med-took').click(); await page.getByTestId('dose-earlier').click()
  ok('the box starts empty, and an empty one can’t be saved', await page.getByTestId('dose-when').inputValue() === '' && await page.getByTestId('dose-save').isDisabled())
  await page.getByTestId('dose-when').fill('2026-11-06T11:00')
  ok('nor can a time still to come', await page.getByTestId('dose-save').isDisabled() && /hasn’t happened yet/.test(await when(page).innerText()))
  await page.getByTestId('dose-when').fill('2026-11-05T21:15'); await page.getByTestId('dose-save').click(); await page.waitForTimeout(400)
  ok('yesterday’s dose keeps the day and time you gave', new Date((await noteOf(page, '2026-11-05')).takenAt).getTime() === new Date(2026, 10, 5, 21, 15).getTime())
  await page.getByTestId('med-took').click(); await page.getByTestId('dose-now').click(); await page.waitForTimeout(400)
  const at = Date.parse((await noteOf(page, '2026-11-06')).takenAt)
  ok('“Just now” is the time you tapped it', at >= new Date(2026, 10, 6, 9, 0).getTime() && at < new Date(2026, 10, 6, 9, 2).getTime(), new Date(at).toString())
  ok('and it says so', /^Taken at 9:0\d AM$/.test((await page.getByTestId('med-said').innerText()).trim()))
  await reload(page); await details(page)
  ok('still there after a reload', /Taken at 9:0\d AM/.test(await page.getByTestId('dose-taken').innerText()))
  await ctx.close()
}

console.log('\n— a dose un-ticked by mistake, and one that was skipped —')
{
  const { ctx, page } = await open()
  await page.getByTestId('med-took').click(); await page.getByTestId('dose-earlier').click()
  await page.getByTestId('dose-when').fill('2026-11-05T08:10'); await page.getByTestId('dose-save').click(); await page.waitForTimeout(400)
  await page.getByTestId('med-took').click(); await page.getByTestId('dose-now').click(); await page.waitForTimeout(400)
  const check = () => page.locator('[data-task-row="r-med"]').first().getByTestId('task-check').click().then(() => page.waitForTimeout(500))
  await check()
  ok('un-ticking takes the time off with it', (await read(page, 'completions'))['2026-11-06_r-med'] === false && !(await noteOf(page, '2026-11-06'))?.takenAt)
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo', exact: true }).click(); await page.waitForTimeout(500)
  ok('Undo puts the tick and the time back', (await read(page, 'completions'))['2026-11-06_r-med'] === true && !!(await noteOf(page, '2026-11-06'))?.takenAt)
  await check()
  await page.getByTestId('med-unticked-skip').click(); await page.waitForTimeout(400)
  const n = await noteOf(page, '2026-11-06')
  ok('skipped: marked so, with no time left on it', n?.skipped === true && !n.takenAt, JSON.stringify(n))
  ok('the day before keeps its own time', !!(await noteOf(page, '2026-11-05'))?.takenAt)
  await reload(page); await check()
  ok('ticked again: no longer skipped, and no old time comes back', (await noteOf(page, '2026-11-06'))?.skipped !== true && !(await noteOf(page, '2026-11-06'))?.takenAt)
  await ctx.close()
}

console.log('\n— skip —')
{
  const { ctx, page } = await open()
  await page.getByTestId('med-took').click(); await page.getByTestId('dose-done').click(); await page.waitForTimeout(300)
  await page.getByTestId('med-skip').click(); await page.waitForTimeout(500)
  const done = await read(page, 'completions')
  ok('a skipped dose is recorded as not taken', done['2026-11-06_r-med'] === false, JSON.stringify(done))
  ok('and marked skipped', (await read(page, 'day_notes'))?.['2026-11-06_r-med']?.skipped === true)
  ok('no second "how are you" sheet', !(await page.getByTestId('med-skip-sheet').isVisible()))
  ok('nothing left to ask', !(await sheet(page).isVisible()) && !(await when(page).isVisible()))
  await ctx.close()
}

console.log('\n— ask me later —')
{
  const { ctx, page } = await open()
  await page.getByTestId('med-later').click(); await page.waitForTimeout(300)
  ok('moves on to the next dose', /Today at 8:00/i.test(await sheet(page).innerText()))
  await page.getByTestId('med-later').click(); await page.waitForTimeout(300)
  ok('then leaves you be', !(await sheet(page).isVisible()))
  await page.clock.runFor(61 * 60 * 1000); await page.waitForTimeout(500)
  ok('and asks again an hour later', await sheet(page).isVisible())
  await ctx.close()
}

console.log('\n— Insights → Places —')
{
  const { ctx, page } = await open(375)
  await page.getByTestId('med-later').click(); await page.getByTestId('med-later').click()
  await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await page.waitForTimeout(500)
  await page.locator('button:visible', { hasText: /^Places$/ }).first().click(); await page.waitForTimeout(400)
  ok('the Places view opens', await page.getByTestId('places-empty').isVisible())
  // The tile with the most time moved in with the other records, under Study.
  await page.evaluate(() => localStorage.setItem('bloom_insights_view2', 'study')); await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(900)
  await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await page.waitForTimeout(500)
  await page.getByText('Dates, tasks and time', { exact: true }).click(); await page.waitForTimeout(300)
  ok('“Most time at” is with the records', await page.getByText('Most time at').isVisible())
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  ok('no sideways scroll at phone width', wide <= 0, `${wide}px`)
  await page.screenshot({ path: process.env.SHOT || '/dev/null', fullPage: false }).catch(() => {})
  await ctx.close()
}

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
