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
import { openView } from './insightsView.mjs'
import { openOffer, offered } from './_offers.mjs'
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
  await openOffer(page, 'pattern', 1500)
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
  await sheet.getByTestId('mood-2').click(); await sheet.getByTestId('pattern-save').click()
  await page.waitForTimeout(600)
  const cis = await read(page, 'wellness_checkins')
  ok('saving logs how you are, with what it was about', cis.length === 6 && cis.at(-1).mood === 2 && /Lunch: none recorded 4 of the last 5 days/.test(cis.at(-1).about), JSON.stringify(cis))
  ok('and it is not asked again this week', !(await sheet.isVisible()) && !(await offered(page, 'pattern')), JSON.stringify([await sheet.allTextContents(), (await read(page, 'wellness_mind'))?.answered]))
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  ok('not even after a reload', !(await offered(page, 'pattern')))
  await ctx.close()
}

console.log('\n— "I had it" ticks those days off —')
{
  const { ctx, page } = await open()
  ok('nothing is saved for a day until you say so', await page.getByTestId('pattern-did').count() === 0 && await page.getByTestId('pattern-had').count() === 4)
  await page.getByRole('button', { name: /Had lunch on Sun/ }).click(); await page.getByRole('button', { name: /Had lunch on Wed/ }).click()
  await page.getByTestId('pattern-did').click(); await page.waitForTimeout(500)
  const done = await read(page, 'completions')
  ok('only the days you remember are ticked, the others stay unknown', done['2026-12-06_r-lunch'] && done['2026-12-09_r-lunch'] && !('2026-12-08_r-lunch' in done) && !('2026-12-10_r-lunch' in done), JSON.stringify(done))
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
  ok('shows the same clouds and body options', await sheet.locator('.rail-moodpick').count() === 5 && await sheet.getByTestId('fx-part').isVisible())
  await page.getByTestId('pattern-had').first().click()
  await page.getByTestId('pattern-did').click(); await page.waitForTimeout(400)
  const done = await read(page, 'completions')
  ok('the day you had it is kept', Object.keys((await read(page, 'wellness_mind'))?.hadMeals || {}).length === 1, JSON.stringify((await read(page, 'wellness_mind'))?.hadMeals))
  ok('nothing was ticked', Object.keys(done || {}).length === 0, JSON.stringify(done))
  ok('and it is answered for the week', 'pattern:meal-lunch:2026-12-07' in ((await read(page, 'wellness_mind'))?.answered || {}))
  await ctx.close()
}


console.log('\n— repeating non-meal task is evidence, not a survey —')
{
  const { ctx, page } = await open({ noTask: true })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('recurring_tasks_v2', [{ id:'r-review', label:'09:00 — Review flashcards', days:[], startDate:'2026-12-01' }])
    set('recurring_meta', { 'r-review': { durationMins:30, freq:'daily' } })
    const mind = JSON.parse(localStorage.getItem('vivian_wellness_mind'))
    mind.answered = Object.fromEntries(['breakfast','lunch','dinner'].map(k => [`pattern:meal-${k}:off`, 1]))
    mind.answered['pattern:r-review:off'] = 1 // Legacy prompt mute must not hide Insights evidence.
    set('wellness_mind', mind)
  })
  await page.reload({ waitUntil:'networkidle' })
  const miss = page.getByTestId('miss-sheet')
  await openOffer(page, 'miss'); await miss.waitFor({ state:'visible', timeout:5000 })
  ok('individual missed-task question still exists', await miss.isVisible())
  // Put away without an answer: Later on the sheet, then Dismiss on the line.
  await miss.getByTestId('miss-later').click()
  await page.clock.runFor(121 * 60 * 1000); await page.waitForTimeout(600)
  if (await offered(page, 'miss')) await page.locator('[data-offer=miss]').getByTestId('offer-dismiss').click()
  await page.waitForTimeout(300)
  ok('dismissed, it isn’t asked about again', !(await offered(page, 'miss')))
  ok('no repeated non-meal survey after individual prompts', !(await offered(page, 'pattern')))
  // Three days marked; the rest stay empty, which is not evidence of anything.
  await page.evaluate(() => localStorage.setItem('vivian_day_notes', JSON.stringify(Object.fromEntries([6, 7, 8].map(d => [`2026-12-0${d}_r-review`, { taskId:'r-review', date:`2026-12-0${d}`, notDone:true }])))))
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)
  await page.locator('.nav-btn',{hasText:'Insights'}).first().dispatchEvent('click')
  await openView(page, 'records')
  const row = page.getByTestId('task-pattern').filter({ hasText:'Review flashcards' })
  await row.locator('summary').click()
  ok('shows the marked dates despite a legacy prompt mute', /Didn’t get to it: Dec 6, Dec 7, Dec 8/.test(await row.innerText()))
  await row.getByRole('button',{ name:/Review Dec .* in Timeline/ }).first().click()
  await page.getByText('Review flashcards',{exact:true}).first().waitFor({state:'visible'})
  ok('review does not tick historical occurrences', Object.keys((await read(page,'completions')) || {}).length === 0)
  await ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
