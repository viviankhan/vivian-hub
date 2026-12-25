// What Insights and Ask say about medications, in the real app. All invented.
//
// Thursday Dec 10, 6 PM. Zentrol is a weekly step (Wednesday) with one old tick
// that has no line in the log; Quillet was moved from Wednesday to Friday after
// it was taken; Plovane is a weekly medication, taken on its day; Ostrin is a
// one-off nobody answered.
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
await new Promise(r => server.listen(0, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const URL_ = `http://localhost:${server.address().port}${BASE}`
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, serviceWorkers: 'block' })
const page = await ctx.newPage()
page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
await page.clock.install({ time: new Date(2026, 11, 10, 18, 0) })
await page.goto(URL_, { waitUntil: 'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [{ id: 'c-once', text: 'Ostrin', date: '2026-12-08', time: '09:00', durationMins: 5, done: false, createdAt: '2026-12-07T12:00:00Z' }]); set('commitment_meta', {}); set('recurring_exceptions', {})
  set('recurring_tasks_v2', [
    { id: 'r-set', label: '08:00 — Morning set', days: [], startDate: '2026-11-01' },
    { id: 'r-week', label: '08:30 — Plovane', days: ['wednesday'], startDate: '2026-11-01' },
  ])
  set('recurring_meta', { 'r-set': { freq: 'daily', durationMins: 5, subtasks: [{ id: 'z', text: 'Zentrol', days: ['wednesday'] }, { id: 'q', text: 'Quillet', days: ['friday'] }] }, 'r-week': { freq: 'weekly', durationMins: 5 } })
  set('med_tasks', { 'r-set': true, 'r-week': true, 'c-once': true })
  set('day_notes', {})
  set('completions', { '2026-12-09_r-set': true, '2026-12-09_r-set~z': true, '2026-12-09_r-set~q': true, '2026-12-09_r-week': true })
  set('log', ['r-set', 'r-set~q', 'r-week'].map((id, i) => ({ id: 'l' + i, date: '2026-12-09', label: 'x' + i, tag: '', ts: new Date(2026, 11, 9, 9).toISOString(), storageKey: '2026-12-09_' + id })))
  set('wellness_mind', { since: Date.now(), rules: { morning: false, askLateNights: false, goodnight: false, askCheckins: false, askApps: false, askBody: false, askLate: false, askMissed: false } })
  localStorage.setItem('vivian_last_tab', 'informatics')
})
const stored = () => page.evaluate(() => ['completions', 'day_notes', 'recurring_meta', 'recurring_tasks_v2', 'commitments', 'log', 'med_tasks'].map(k => localStorage.getItem('vivian_' + k)).join('|'))
const before = await stored()
await page.goto(URL_, { waitUntil: 'networkidle' }); await page.waitForTimeout(2000)

await openView(page, 'body')
const hp = (await page.getByTestId('hp-meds').innerText()), card = (await page.getByTestId('life-meds').innerText()).replace(/\n+/g, ' ')
ok('1. an old tick is not confirmed, and not taken', /Zentrol: recorded 0 of \d scheduled doses as taken; ticked but not confirmed Wed, Dec 9/.test(hp), hp)
ok('2. the moved dose still counts, with no Friday made up', /Quillet: 1 dose recorded as taken \(Wed, Dec 9\)$/m.test(hp), hp)
ok('3. the one-off has no answer, and isn’t missed', /Ostrin: recorded 0 of 1 scheduled doses as taken; no answer recorded Tue, Dec 8/.test(hp) && !/missed/i.test(hp + card), hp)
ok('4. the weekly one', /Plovane: recorded 1 of 1 scheduled doses as taken$/m.test(hp), hp)
ok('the medications card agrees', /Zentrol 0\/1 taken Ticked but not confirmed: Wed, Dec 9/.test(card) && /Quillet 1 taken/.test(card) && /Plovane 1\/1 taken/.test(card) && /Ostrin 0\/1 taken No answer recorded: Tue, Dec 8/.test(card), card)
for (const width of [320, 390, 430]) {
  await page.setViewportSize({ width, height: 844 })
  ok(`nothing runs off the side at ${width}`, await page.evaluate(() => ['hp-meds', 'life-meds'].every(id => { const e = document.querySelector(`[data-testid="${id}"]`); return e.scrollWidth <= e.clientWidth + 1 })))
  if (process.env.SHOTS) for (const id of ['hp-meds', 'life-meds']) await page.getByTestId(id).screenshot({ path: `${process.env.SHOTS}/${id}-${width}.png` })
}
await page.setViewportSize({ width: 390, height: 844 })
const records = await openView(page, 'records')
ok('3. task records don’t call the one-off missed', !/Ostrin/.test(await records.innerText()) && await page.getByTestId('task-one-offs').count() === 0, await records.innerText())

await page.evaluate(() => localStorage.setItem('vivian_last_tab', 'today'))
await page.goto(URL_ + '?assistant=ask', { waitUntil: 'networkidle' }); await page.waitForTimeout(1000)
if (!await page.getByRole('button', { name: 'Ask', exact: true }).count()) { await page.getByTestId('fab-more').click(); await page.getByRole('button', { name: /AI assistant/ }).click() }
await page.getByRole('button', { name: 'Ask', exact: true }).click()
await page.getByRole('textbox', { name: 'Ask about your records' }).fill('Did I take my meds?')
await page.getByRole('button', { name: 'Get answer' }).click()
await page.getByTestId('assistant-place-answer').getByText(/Plovane/).waitFor()
const said = await page.getByTestId('assistant-place-answer').innerText()
ok('Ask says the same four things', /Zentrol: recorded 0 of 1 scheduled doses as taken in the last 7 days; ticked but not confirmed yesterday\./.test(said) && /Quillet: 1 dose recorded as taken in the last 7 days \(yesterday\)\./.test(said)
  && /Ostrin: recorded 0 of 1 scheduled doses as taken in the last 7 days; no answer recorded Tuesday\./.test(said) && /Plovane: recorded 1 of 1 scheduled doses as taken in the last 7 days\./.test(said) && !/every day|missed/.test(said), said)
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ask-meds.png` })
ok('none of it changed what is saved', await stored() === before)

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
