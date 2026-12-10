// Lunch that keeps not happening, in the real app (lib/meals.js, Mind.jsx).
//
// Thursday Dec 10, 4 PM. Lunch is at 12:30 every day inside Work (9–5), so
// the timeline ticks it by the clock. Vivian ticked it herself only on Dec 7,
// and checked in on each of the last five days. Bloom asks once: no lunch
// recorded on 4 of the last 5 days, the clock did the ticking, and "Hungry"
// was logged on two of those days. "I had it" ticks them off; "Don't ask"
// stops it for good.
//
// Then with no Lunch task at all: lunch is still asked about.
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
await new Promise(r => server.listen(4194, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

async function open({ noTask = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: new Date(2026, 11, 10, 16, 0) })
  await page.goto(`http://localhost:4194${BASE}`, { waitUntil: 'networkidle' })
  await page.evaluate(({ noTask }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).toISOString()
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {})
    set('recurring_tasks_v2', [
      { id: 'r-work', label: '09:00 — Work', days: [], startDate: '2026-12-01' },
      ...(noTask ? [] : [{ id: 'r-lunch', label: '12:30 — Lunch', days: [], startDate: '2026-12-01' }]),
    ])
    set('recurring_meta', { 'r-work': { block: true, durationMins: 480, freq: 'daily' }, 'r-lunch': { durationMins: 30, freq: 'daily' } })
    set('completions', noTask ? {} : { '2026-12-07_r-lunch': true })
    // A check-in every evening: these are days Bloom was used.
    set('wellness_checkins', [6, 7, 8, 9, 10].map(d => ({ id: 'ci' + d, date: `2026-12-${String(d).padStart(2, '0')}`, mood: 3, ts: t(d, d === 10 ? 15 : 19), emotions: [], note: '', photos: [] })))
    set('wellness_episodes', [
      { id: 'ep1', effectId: 'fx-hungry', start: t(8, 15), end: t(8, 16), note: '', photos: [] },
      { id: 'ep2', effectId: 'fx-hungry', start: t(9, 15), end: t(9, 16), note: '', photos: [] },
    ])
    set('wellness_effects', [{ id: 'fx-hungry', name: 'Hungry', kind: 'physical', color: '#E2A04A', icon: 'sparkle' }])
    // Breakfast was never logged here either; it is switched off so lunch is what's asked.
    set('wellness_mind', { since: new Date(2026, 11, 1).getTime(), answered: { 'pattern:meal-breakfast:off': 1 },
      rules: { morning: false, askLateNights: false, goodnight: false, askCheckins: false, askApps: false, askBody: false, askLate: false } })
  }, { noTask })
  await page.goto(`http://localhost:4194${BASE}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  // Today's own missed things are asked about first, in their own sheet.
  for (let i = 0; i < 3 && await page.getByTestId('miss-sheet').isVisible(); i++) { await page.getByTestId('feeling-never').click(); await page.waitForTimeout(300) }
  return { ctx, page }
}
const read = (page, k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)

console.log('\n— lunch, ticked only by the clock —')
{
  const { ctx, page } = await open()
  const sheet = page.getByTestId('pattern-sheet')
  ok('Bloom asks about it', await sheet.isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 300)))
  const text = await sheet.innerText().catch(() => '')
  ok('saying how many of its days', /No lunch recorded on 4 of your last 5 days\./.test(text), text)
  ok('listing them', (await page.getByTestId('pattern-days').locator('li').count()) === 4)
  ok('that the clock ticked them', /ticked it by the clock on all of those days/.test(await page.getByTestId('pattern-clock').innerText().catch(() => '')))
  ok('and what else was logged those days', /Hungry \(Tue, Wed\)/.test(await page.getByTestId('pattern-conditions').innerText().catch(() => '')), await page.getByTestId('pattern-conditions').innerText().catch(() => ''))
  await page.getByTestId('pattern-skipping').click(); await page.waitForTimeout(200)
  await sheet.getByTestId('mood-2').click(); await page.waitForTimeout(200)
  await page.getByTestId('pattern-save').click(); await page.waitForTimeout(400)
  const cis = await read(page, 'wellness_checkins')
  ok('"skipping it" logs how you are, with what it was about', cis.length === 6 && cis.at(-1).mood === 2 && /Lunch: none recorded 4 of the last 5 days/.test(cis.at(-1).about), JSON.stringify(cis))
  ok('and it is not asked again this week', !(await sheet.isVisible()), JSON.stringify([await sheet.innerText().catch(() => ''), (await read(page, 'wellness_mind'))?.answered]))
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  for (let i = 0; i < 3 && await page.getByTestId('miss-sheet').isVisible(); i++) { await page.getByTestId('feeling-never').click(); await page.waitForTimeout(300) }
  ok('not even after a reload', !(await sheet.isVisible()))
  await ctx.close()
}

console.log('\n— "I had it" ticks those days off —')
{
  const { ctx, page } = await open()
  await page.getByTestId('pattern-did').click(); await page.waitForTimeout(500)
  const done = await read(page, 'completions')
  ok('each of the four days is ticked', ['2026-12-06', '2026-12-08', '2026-12-09', '2026-12-10'].every(d => done[`${d}_r-lunch`]), JSON.stringify(done))
  await ctx.close()
}

console.log('\n— "Don’t ask about Lunch" —')
{
  const { ctx, page } = await open()
  await page.getByTestId('pattern-never').click(); await page.waitForTimeout(400)
  ok('it is turned off for good', 'pattern:meal-lunch:off' in ((await read(page, 'wellness_mind'))?.answered || {}))
  await ctx.close()
}

console.log('\n— no Lunch task at all —')
{
  const { ctx, page } = await open({ noTask: true })
  const sheet = page.getByTestId('pattern-sheet')
  const text = await sheet.innerText().catch(() => '')
  ok('lunch is still asked about', /No lunch recorded on 4 of your last 4 days\./.test(text), text)   // Mon–Thu: with no task, Sunday isn't counted
  ok('it says what counts as a meal', /when your places log eating out, or when you write that you had it/.test(text), text)
  ok('"yes" doesn’t pretend to tick anything', /Yes, I didn’t log it/.test(text), text)
  await page.getByTestId('pattern-did').click(); await page.waitForTimeout(400)
  const done = await read(page, 'completions')
  ok('nothing was ticked', Object.keys(done || {}).length === 0, JSON.stringify(done))
  ok('and it is answered for the week', 'pattern:meal-lunch:2026-12-07' in ((await read(page, 'wellness_mind'))?.answered || {}))
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
