// "Did you take your meds?" in the real app, and Insights → Places.
//
// A daily 8:00 med with no answer: opening Bloom at 9:00 asks about
// yesterday's dose, then today's. "Yes" ticks it; "No" → "Taking them now"
// ticks it with the time; "No" → "Skip meds" marks it skipped without the
// how-are-you sheet. Answered doses aren't asked again. Then a weekly dose kept
// as a step, "Can't take it", and a dose taken days late. SHOT_DIR=dir keeps pictures.

import { openView } from './insightsView.mjs'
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
// KNOWN BUG, still open: on a day too short to scroll, the sidebar's arrow can sit right on a circle and take its tap.
// Here the screen is a taller phone, where the arrow sits lower than the circle.
const tapCircle = async (c) => {
  const page = c.page(), size = page.viewportSize()
  await page.setViewportSize({ width: size.width, height: 1200 }); await page.waitForTimeout(200)
  await c.click(); await page.setViewportSize(size)
}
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
  const check = () => tapCircle(page.locator('[data-task-row="r-med"]').first().getByTestId('task-check')).then(() => page.waitForTimeout(500))
  await check()
  ok('un-ticking takes the time off with it', (await read(page, 'completions'))['2026-11-06_r-med'] === false && !(await noteOf(page, '2026-11-06'))?.takenAt)
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo', exact: true }).click(); await page.waitForTimeout(500)
  ok('Undo puts the tick and the time back', (await read(page, 'completions'))['2026-11-06_r-med'] === true && !!(await noteOf(page, '2026-11-06'))?.takenAt)
  await check()
  await page.getByTestId('med-unticked-skip').click(); await page.waitForTimeout(400)
  ok('un-ticked and missed: the same card asks why, with no time to move it to', await page.getByTestId('med-why').isVisible() && await page.getByTestId('med-missed-move').count() === 0 && await page.locator('.med-due:visible').count() === 1)
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/unticked-why.png` })
  await page.getByTestId('med-why').fill('Ran out'); await page.getByTestId('med-missed-done').click(); await page.waitForTimeout(400)
  ok('what you wrote is kept on that day', (await noteOf(page, '2026-11-06'))?.text === 'Ran out' && !(await page.getByTestId('med-missed').isVisible()))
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
  await page.getByTestId('med-missed-done').click()
  ok('nothing left to ask', !(await sheet(page).isVisible()) && !(await when(page).isVisible()))
  await ctx.close()
}

console.log('\n— reminded when home, moved to when Bloom is opened, and the name the blob asks for —')
{
  const { ctx, page } = await open()
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('recurring_tasks_v2', [{ id:'r-med', label:'08:00 — Morning meds', days:[], startDate:'2026-11-06' }])
    set('recurring_meta', { 'r-med': { freq:'daily', location: { lat: 40, lng: -90, name:'Home', radius: 100, remindOnArrival: true } } })
  })
  await reload(page)
  const moved = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_timeshift_2026-11-06') || '{}')['r-med'])
  ok('asked the same day, and moved to now', /Please take your meds\./.test(await sheet(page).innerText()) && /planned today at 8:00 AM, moved to 9:0\d AM/i.test(await sheet(page).innerText()) && await moved() >= 540, await sheet(page).innerText().catch(() => ''))
  await page.getByTestId('rail-name').click(); await page.getByTestId('call-nick').fill('Ro'); await page.getByTestId('name-done').click(); await page.waitForTimeout(300)
  ok('with the name you gave the blob, which asks once', /Please take your meds, Ro\./.test(await sheet(page).innerText()) && !(await page.getByTestId('rail-name').count()))
  await page.getByTestId('med-put-back').click(); await page.waitForTimeout(300)
  ok('put back', await moved() === 480 && !/moved to/.test(await sheet(page).innerText()))
  await reload(page)
  ok('and not moved again that day', await moved() === 480 && await sheet(page).isVisible())
  await ctx.close()
}

console.log('\n— start now, and reschedule —')
{
  const { ctx, page } = await open()
  await sheet(page).waitFor()
  const buttons = async () => (await sheet(page).locator('.med-answers button').allInnerTexts()).join()
  ok('yesterday’s, with today’s already due, can’t be started or moved', await buttons() === 'Taken,Missed', await buttons())
  await page.getByTestId('med-skip').click(); await page.waitForTimeout(400); await page.getByTestId('med-missed-done').click(); await page.waitForTimeout(400)
  ok('Taken, Missed, Start now, Reschedule', await buttons() === 'Taken,Missed,Start now,Reschedule', await buttons())
  await page.getByTestId('med-start').click(); await page.waitForTimeout(400)
  ok('it is started, and still asked about', /today.*started at 9:0\d/i.test(await sheet(page).innerText()) && !!(await noteOf(page, '2026-11-06')).startedAt, await sheet(page).innerText())
  ok('starting it doesn’t say it was taken', !((await read(page, 'completions')) || {})['2026-11-06_r-med'])
  await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo', exact: true }).click(); await page.waitForTimeout(400)
  ok('Undo takes the start back', !(await noteOf(page, '2026-11-06'))?.startedAt && await page.getByTestId('med-start').isVisible())
  await page.getByTestId('med-move-open').click()
  await page.getByTestId('med-move-time').fill('2026-11-06T08:30')
  ok('not to a time gone by', await page.getByTestId('med-move-save').isDisabled())
  await page.getByTestId('med-move-time').fill('2026-11-07T09:00')
  ok('nor past the next one', await page.getByTestId('med-move-save').isDisabled() && /up to tomorrow at 7:59/i.test(await sheet(page).innerText()), await sheet(page).innerText())
  await page.getByTestId('med-move-time').fill('2026-11-06T11:00'); await page.getByTestId('med-move-save').click(); await page.waitForTimeout(400)
  ok('moved: the card goes', !(await sheet(page).isVisible()) && new Date((await noteOf(page, '2026-11-06')).movedTo).getTime() === new Date(2026, 10, 6, 11, 0).getTime())
  await reload(page); ok('and stays away after a reload', !(await sheet(page).isVisible()))
  await page.clock.runFor(125 * 60 * 1000); await page.waitForTimeout(500)
  ok('it comes back at the new time', /planned today at 8:00.*moved to 11:00/i.test(await sheet(page).innerText().catch(() => '')))
  await page.getByTestId('med-took').click(); await page.waitForTimeout(400)
  ok('and it is still that day’s dose', (await read(page, 'completions'))['2026-11-06_r-med'] === true)
  await ctx.close()
}

// ── A weekly dose kept as a step, and "Can't take it" ─────────
// "Zentrol" is invented. Nov 4 2026 is the open day; the medication starts then.
const NOTIFY = () => {
  window.__shown = []
  const N = function (title) { window.__shown.push(title) }
  N.permission = 'granted'; N.requestPermission = async () => 'granted'
  window.Notification = N
}
async function weekly({ width = 390, ticks = {}, notes = {}, hour = 9, minute = 0, scale = 1, seed = {} } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height:900 }, deviceScaleFactor: scale, permissions:['notifications'], serviceWorkers: 'block' })
  await ctx.addInitScript(NOTIFY)
  const page = await ctx.newPage(); page.on('pageerror', e => ok('no error on the page', false, e.message))
  await page.clock.install({ time: new Date(2026, 10, 4, hour, minute) })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ ticks, notes, seed }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {})
    set('recurring_tasks_v2', [{ id:'r-med', label:'08:00 — Morning meds', days:[], startDate:'2026-11-04' }])
    set('recurring_meta', { 'r-med': { freq:'daily', durationMins: 5, subtasks: [{ id:'v', text:'Vitamin' }, { id:'z', text:'Zentrol', days:['wednesday'] }] } })
    set('med_tasks', { 'r-med': true })
    set('completions', ticks); set('day_notes', notes)
    localStorage.setItem('vivian_notif_settings', JSON.stringify({ enabled: true }))
    localStorage.setItem('bloom_default_alerts', JSON.stringify([5]))
    for (const [k, v] of Object.entries(seed)) set(k, v)
  }, { ticks, notes, seed })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  return { ctx, page }
}
const ZEN = '2026-11-04_r-med~z'
const cardText = (page) => page.getByTestId('med-due').innerText({ timeout: 800 }).catch(() => '')
const asked = async (page) => /Zentrol/.test(await cardText(page))
const zenNote = async (page) => (await read(page, 'day_notes'))?.[ZEN] || null
const undo = async (page) => { await page.getByTestId('undo-toast').getByRole('button', { name: 'Undo', exact: true }).click(); await page.waitForTimeout(500) }
const tap = async (page, id) => { await page.getByTestId(id).click(); await page.waitForTimeout(350) }
const goTo = async (page, y, m, d, h = 9) => { await page.clock.setSystemTime(new Date(y, m, d, h, 0)); await reload(page) }
// The first dose's own details, opened from a later day.
const rowDetails = async (page) => { await page.locator('[data-task-row="r-med"]').first().getByText('Morning meds', { exact: true }).click(); await page.waitForTimeout(600) }
const firstDetails = async (page) => { await page.locator('[data-daykey="2026-11-04"]').first().click(); await page.waitForTimeout(500); await rowDetails(page) }

console.log('\n— a weekly dose that is a step —')
{
  const { ctx, page } = await weekly()
  ok('the medication first, then the weekly dose', /Morning meds.*1 of 2/s.test(await cardText(page)), await cardText(page))
  await tap(page, 'med-took'); await tap(page, 'dose-done')
  let done = await read(page, 'completions')
  ok('ticking the medication ticks its everyday step, not the weekly one', done['2026-11-04_r-med~v'] === true && !(ZEN in done), JSON.stringify(done))
  ok('so the weekly one is asked about by itself', /Zentrol\s+planned today at 8:00/i.test(await cardText(page)) && !/of 2/.test(await cardText(page)), await cardText(page))
  await tap(page, 'med-took'); await tap(page, 'dose-earlier')
  await page.getByTestId('dose-when').fill('2026-11-04T08:20'); await tap(page, 'dose-save')
  ok('Taken is kept on the step, with its own time', (await read(page, 'completions'))[ZEN] === true && new Date((await zenNote(page)).takenAt).getTime() === new Date(2026, 10, 4, 8, 20).getTime())
  ok('and nothing else is asked', !(await sheet(page).isVisible()))
  await reload(page); await rowDetails(page)
  ok('its details list both doses', /Morning meds: Taken · time not recorded/.test(await page.getByTestId('dose-taken').first().innerText()) && /Zentrol: Taken at 8:20 AM/.test(await page.getByTestId('dose-taken').nth(1).innerText()))
  await ctx.close()
}
{
  const { ctx, page } = await weekly({ ticks: { '2026-11-04_r-med': true } })
  await tap(page, 'med-move-open'); await page.getByTestId('med-move-time').fill('2026-11-04T10:00'); await tap(page, 'med-move-save')
  ok('Reschedule puts it away', !(await asked(page)))
  await rowDetails(page)
  ok('details say where it moved', /Zentrol: You moved this dose to Wed, Nov 4,? .*10:00 AM\./.test(await page.getByTestId('dose-open').innerText()), await page.getByTestId('dose-open').innerText().catch(() => 'none'))
  await page.clock.runFor(61 * 60000); await page.waitForTimeout(400)
  ok('it reminds at the new time', (await page.evaluate(() => window.__shown)).some(t => /Time for Zentrol/.test(t)), JSON.stringify(await page.evaluate(() => window.__shown)))
  await ctx.close()
}
{
  const { ctx, page } = await weekly({ ticks: { '2026-11-04_r-med': true } })
  await tap(page, 'med-skip')
  ok('Skipped is the step’s own', (await zenNote(page))?.skipped === true && !(await read(page, 'day_notes'))['2026-11-04_r-med'])
  await rowDetails(page)
  ok('details say you marked it skipped', /Zentrol: Didn’t get to it\./.test(await page.getByTestId('dose-skipped').innerText().catch(() => '')))
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  await undo(page)
  ok('Undo takes the skip off and it is asked again', !(await zenNote(page)) && !(ZEN in await read(page, 'completions')) && await asked(page))
  await ctx.close()
}

// "Can't take it" is in the dose's own details; Zentrol is the second dose there.
const cant = async (page) => { await rowDetails(page); await tap(page, 'dose-cant-take') }
const shut = async (page) => { await page.keyboard.press('Escape'); await page.waitForTimeout(400) }
console.log('\n— missed, because it isn’t with you —')
{
  const { ctx, page } = await weekly({ ticks: { '2026-11-04_r-med': true } })
  await tap(page, 'med-skip'); await tap(page, 'med-couldnt'); await tap(page, 'med-not-with-me')
  let n = await zenNote(page)
  ok('kept as not with you, and no longer missed', n.unavailable === true && n.unavailableReason === 'notWithMe' && !n.skipped, JSON.stringify(n))
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/away.png` })
  await tap(page, 'med-missed-move'); await page.getByTestId('med-move-time').fill('2026-11-05T19:00'); await tap(page, 'med-move-save')
  n = await zenNote(page)
  ok('moved to when you’ll have it, with the reason kept', !n.unavailable && !n.skipped && n.unavailableReason === 'notWithMe' && !!n.movedTo && !(await asked(page)), JSON.stringify(n))
  await undo(page)
  ok('Undo puts back not with you', (await zenNote(page)).unavailable === true && !(await zenNote(page)).movedTo)
  await ctx.close()
}
{
  const { ctx, page } = await weekly({ ticks: { '2026-11-04_r-med': true } })
  await tap(page, 'med-skip'); await tap(page, 'med-couldnt'); await tap(page, 'med-not-with-me'); await tap(page, 'med-missed-move')
  await page.getByTestId('med-move-time').fill('2026-11-06T19:00'); await tap(page, 'med-move-save')
  await goTo(page, 2026, 10, 6, 20)
  ok('two days on, at the new time, it’s asked about', /Zentrol\s+planned Wed, Nov 4 at 8:00.*moved to 7:00/i.test(await cardText(page)), await cardText(page))
  await ctx.close()
}

console.log('\n— why it was missed —')
{
  const wrote = { text: 'Pharmacy still has not renewed my Zentrol', id: 'j-1', at: '2026-11-02T18:00:00.000Z', photos: [] }
  const { ctx, page } = await weekly({ ticks: { '2026-11-04_r-med': true }, seed: { journal: [wrote] } })
  await tap(page, 'med-skip')
  let n = await zenNote(page)
  ok('missed is saved without a reason', n.skipped === true && !n.saidSkipped && !n.text)
  ok('what you wrote is shown, with its day', /On Mon, Nov 2 you wrote: “Pharmacy still has not renewed my Zentrol”/.test(await page.getByTestId('med-clue').innerText()))
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/why.png` })
  await tap(page, 'med-clue-yes'); await tap(page, 'med-couldnt')
  n = await zenNote(page)
  ok('That’s why keeps your words', n.text === wrote.text && n.unavailable === true, JSON.stringify(n))
  await tap(page, 'med-said-skipped')
  await page.getByTestId('med-why').fill('felt sick'); await tap(page, 'med-missed-done')
  n = await zenNote(page)
  ok('Skipped, in your own words', n.skipped === true && n.saidSkipped === true && !n.unavailable && n.text === 'felt sick', JSON.stringify(n))
  await rowDetails(page)
  ok('and its details say both', /Didn’t get to it: skipped/.test(await page.getByTestId('dose-skipped').innerText()) && /felt sick/.test(await page.getByTestId('dose-why').innerText()))
  await ctx.close()
}

console.log('\n— can’t take it —')
for (const width of [320, 390, 430]) {
  const { ctx, page } = await weekly({ width, scale: 2, ticks: { '2026-11-04_r-med': true } })
  const shot = (n) => process.env.SHOT_DIR ? page.screenshot({ path: `${process.env.SHOT_DIR}/${width}-${n}.png` }) : null
  await page.waitForTimeout(400)
  const boxes = await page.locator('[data-testid=med-due] button').evaluateAll(bs => bs.map(b => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, over: b.scrollWidth > b.clientWidth + 1 } }))
  ok(`${width}px: four answers, each at least 44px tall, none cut off`, boxes.length === 4 && boxes.every(b => b.h >= 44 && b.h < 50 && b.w >= 44 && !b.over), JSON.stringify(boxes))
  ok(`${width}px: no reason is asked before it’s needed`, await page.getByTestId('dose-why-notWithMe').count() === 0)
  await shot('1-due')
  await cant(page)
  let n = await zenNote(page)
  ok('saved at once, with no reason needed', n?.unavailable === true && !n.unavailableReason && !n.skipped && !n.takenAt, JSON.stringify(n))
  ok('neither ticked nor un-ticked', !(ZEN in await read(page, 'completions')))
  ok('and said once, plainly', /Zentrol is scheduled today\. You marked it unavailable\./.test(await page.getByTestId('dose-cant').innerText()) && !(await sheet(page).isVisible()))
  await shot('2-cant')
  await tap(page, 'dose-why-notWithMe'); await page.waitForTimeout(4500)
  ok('the reason is added', (await zenNote(page)).unavailableReason === 'notWithMe' && await page.getByTestId('dose-why-notWithMe').first().getAttribute('aria-pressed') === 'true')
  ok('one line about who to ask', /If you’re unsure about this dose, ask your pharmacist or doctor\./.test(await page.getByTestId('dose-cant').innerText()))
  await shot('3-said')
  ok(`${width}px: no sideways scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await shut(page)
  ok('Done, and nothing is left', !(await page.getByTestId('dose-cant').isVisible()) && !(await sheet(page).isVisible()))
  await reload(page)
  ok('not asked again', !(await sheet(page).isVisible()) && !(await page.getByTestId('dose-cant').isVisible()))
  await rowDetails(page); await page.getByTestId('dose-cant').scrollIntoViewIfNeeded()
  ok('its details keep it in sight', /Zentrol is scheduled today\. You marked it unavailable\./.test(await page.getByTestId('dose-cant').innerText()) && await page.getByTestId('dose-why-notWithMe').getAttribute('aria-pressed') === 'true')
  await shot('4-details')
  await tap(page, 'dose-unanswer')
  ok('one tap clears it', !(await zenNote(page)) && /Zentrol: No answer yet/.test(await page.getByTestId('dose-open').innerText()))
  await shot('5-cleared')
  await reload(page)
  ok('and then it can be asked about again', await asked(page))
  await ctx.close()
}
{
  const { ctx, page } = await weekly({ ticks: { '2026-11-04_r-med': true } })
  await cant(page); await undo(page)
  ok('Undo right after: as if it was never said', !(await zenNote(page)) && await asked(page) && !(await page.getByTestId('dose-cant').isVisible()))
  await ctx.close()
}

console.log('\n— taken three days later —')
{
  const old = { '2026-10-30_r-med': { taskId:'r-med', date:'2026-10-30', title:'Morning meds', skipped:true, text:'old note', at:'2026-10-30T13:00:00.000Z', updatedAt:'2026-10-30T13:00:00.000Z' } }
  const { ctx, page } = await weekly({ ticks: { '2026-11-04_r-med': true }, notes: old })
  await cant(page); await tap(page, 'dose-why-notWithMe'); await shut(page)
  await goTo(page, 2026, 10, 7)
  ok('three days on, still not asked about', !(await asked(page)))
  await firstDetails(page)
  ok('Wednesday’s dose still says why', /Zentrol was scheduled Wed, Nov 4\. You marked it unavailable\./.test(await page.getByTestId('dose-cant').innerText()), await page.getByTestId('dose-cant').innerText())
  await tap(page, 'dose-took'); await tap(page, 'dose-earlier'); await page.getByTestId('dose-when').fill('2026-11-07T07:30'); await tap(page, 'dose-save')
  const n = await zenNote(page)
  ok('it is Wednesday’s dose, with Saturday’s real time', (await read(page, 'completions'))[ZEN] === true && new Date(n.takenAt).getTime() === new Date(2026, 10, 7, 7, 30).getTime() && n.unavailable === false && n.unavailableReason === 'notWithMe', JSON.stringify(n))
  ok('and the day is always shown', /Zentrol: Taken at 7:30 AM on Sat, Nov 7/.test((await page.getByTestId('dose-taken').allInnerTexts()).join('\n')))
  ok('no other day got a dose', Object.keys(await read(page, 'completions')).filter(k => k.endsWith('~z')).join() === ZEN)
  ok('old notes are exactly as they were', JSON.stringify((await read(page, 'day_notes'))['2026-10-30_r-med']) === JSON.stringify(old['2026-10-30_r-med']))
  await goTo(page, 2026, 10, 11)
  ok('next Wednesday’s dose keeps its day', (await read(page, 'recurring_meta'))['r-med'].subtasks[1].days.join() === 'wednesday')
  await ctx.close()
}

console.log('\n— still open when the next one is due —')
{
  const { ctx, page } = await weekly({ ticks: { '2026-11-04_r-med': true, '2026-11-10_r-med': true, '2026-11-11_r-med': true } })
  await cant(page); await shut(page)
  await goTo(page, 2026, 10, 11)
  ok('only the one due now is asked about', /Zentrol\s+planned today at 8:00/i.test(await cardText(page)) && !/1 of/.test(await cardText(page)), await cardText(page))
  ok('nothing on screen says to catch up, double or move it', !/catch up|double|both|make up|instead/i.test(await page.locator('.med-due').innerText()))
  await firstDetails(page)
  await tap(page, 'dose-took'); await tap(page, 'dose-now')
  ok('the older one can still be recorded, on its own day', (await read(page, 'completions'))[ZEN] === true && !('2026-11-11_r-med~z' in await read(page, 'completions')))
  await undo(page)
  const n = await zenNote(page)
  ok('Undo leaves it open again', (await read(page, 'completions'))[ZEN] !== true && n?.unavailable === true && !n.takenAt && await page.getByTestId('dose-cant').isVisible(), JSON.stringify(n))
  await ctx.close()
}

console.log('\n— the whole medication, reminders, and what counts it —')
{
  const { ctx, page } = await weekly({ hour: 7, minute: 50 })
  await page.clock.runFor(45 * 60000); await page.waitForTimeout(400)
  const shown = await page.evaluate(() => window.__shown)
  ok('control: with no answer it reminds, then asks', shown.some(t => /Morning meds in 5 min/.test(t)) && shown.some(t => /Did you take Morning meds\?/.test(t)), JSON.stringify(shown))
  await ctx.close()
}
{
  const { ctx, page } = await weekly({ hour: 7, minute: 50 })
  await rowDetails(page); await page.getByTestId('dose-cant-take').first().click(); await page.waitForTimeout(400)
  ok('it can be said before it’s due, in the details', (await read(page, 'day_notes'))['2026-11-04_r-med']?.unavailable === true)
  await reload(page); await page.clock.runFor(45 * 60000); await page.waitForTimeout(400)
  const shown = await page.evaluate(() => window.__shown)
  ok('then neither reminder comes', !shown.some(t => /Morning meds/.test(t)), JSON.stringify(shown))
  const row = page.locator('[data-task-row="r-med"]').first()
  ok('it stays on the day, marked, not overdue', /Can’t take it/i.test(await row.innerText()) && !/overdue|missed/i.test(await row.innerText()), await row.innerText())
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/390-6-day.png` })
  await tapCircle(row.getByTestId('task-check')); await page.waitForTimeout(500)
  ok('ticking it is an answer too', (await read(page, 'completions'))['2026-11-04_r-med'] === true && !(await read(page, 'day_notes'))['2026-11-04_r-med']?.unavailable)
  await undo(page)
  ok('and Undo goes back to can’t take it', (await read(page, 'day_notes'))['2026-11-04_r-med']?.unavailable === true && !(await page.getByTestId('med-unticked').isVisible()))
  await ctx.close()
}
console.log('\n— Insights → Places —')
{
  const { ctx, page } = await open(375)
  for (let i = 0; i < 2; i++) { await tap(page, 'med-skip'); await tap(page, 'med-missed-done') }
  await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await page.waitForTimeout(500)
  await openView(page, 'places')
  ok('the Places view opens', await page.getByTestId('places-empty').isVisible())
  // How long at each place is on the Places view; the records don't repeat it.
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(900)
  await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await page.waitForTimeout(500)
  await openView(page, 'records')
  ok('the task records don’t repeat the other views', await page.getByText('What you didn’t get to').isVisible() && await page.getByText('Most time at').count() === 0)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  ok('no sideways scroll at phone width', wide <= 0, `${wide}px`)
  await page.screenshot({ path: process.env.SHOT || '/dev/null', fullPage: false }).catch(() => {})
  await ctx.close()
}

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
