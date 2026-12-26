// The health profile in the real app (Insights → Mind & body).
//
// Thursday Dec 10, 6 PM. Hungry was logged twice this week in the afternoon,
// once with Vivian's own words; Lunch (inside Work) was ticked by hand only on
// Monday; Tuesday's dose was skipped; the journal mentions folic acid.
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
await new Promise(r => server.listen(4195, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, serviceWorkers: 'block' })
const page = await ctx.newPage()
page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
await page.clock.install({ time: new Date(2026, 11, 10, 18, 0) })
await page.goto(`http://localhost:4195${BASE}`, { waitUntil: 'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const iso = (d, h, m = 0) => new Date(2026, 11, d, h, m).toISOString()
  set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {})
  set('recurring_tasks_v2', [
    { id: 'r-lunch', label: '12:30 — Lunch', days: [], startDate: '2026-12-01' },
    { id: 'r-meds', label: '21:00 — Take meds', days: [], startDate: '2026-12-01' },
  ])
  set('recurring_meta', { 'r-lunch': { freq: 'daily', durationMins: 30 },
    'r-meds': { freq: 'daily', durationMins: 5, subtasks: [{ id: 's1', text: 'Calovan' }, { id: 's3', text: 'Folic Acid' }] } })
  set('med_tasks', { 'r-meds': true })
  set('day_notes', { '2026-12-08_r-meds': { taskId: 'r-meds', date: '2026-12-08', title: 'Take meds', skipped: true, at: iso(8, 21, 5) } })   // an un-tick alone isn't a skip
  set('completions', { '2026-12-07_r-lunch': true, '2026-12-07_r-meds': true, '2026-12-08_r-meds': false, '2026-12-09_r-meds': true })
  set('wellness_effects', [
    { id: 'fx-hungry', name: 'Hungry', kind: 'physical', color: '#E2A04A', icon: 'sparkle' },
    { id: 'fx-anxious', name: 'Anxious', kind: 'mental', color: '#8896B0', icon: 'storm' },
  ])
  set('wellness_episodes', [
    { id: 'e1', effectId: 'fx-hungry', start: iso(8, 15), end: iso(8, 16), note: 'Sweaty, rock in my stomach, heartbeat in my stomach, shaky', intensity: 6, photos: [] },
    { id: 'e2', effectId: 'fx-hungry', start: iso(9, 15, 30), end: iso(9, 16), note: '', intensity: 4, photos: [] },
    { id: 'e3', effectId: 'fx-anxious', start: iso(9, 10), end: iso(9, 11), note: 'Before lab meeting', photos: [] },
  ])
  set('wellness_checkins', [{ id: 'c1', date: '2026-12-09', mood: 2, ts: iso(9, 17), emotions: [], note: 'Long day', photos: [] }])
  set('journal', [{ id: 'j1', at: iso(8, 21), text: 'Started folic acid today', photos: [] }, { id: 'j2', at: iso(9, 22), text: 'Lab all day', photos: [] },
    { id: 'j3', at: iso(9, 18), text: 'I took prednisone again this morning', photos: [] }])
  set('wellness_mind', { since: Date.now(), rules: { morning: false, askLateNights: false, goodnight: false, askCheckins: false, askApps: false, askBody: false, askLate: false, askMissed: false } })
  localStorage.setItem('vivian_last_tab', 'informatics')
})
await page.goto(`http://localhost:4195${BASE}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(2000)

await openView(page, 'body')
const hp = page.getByTestId('health-profile')
ok('the health profile is on Mind & body', await hp.isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 300)))
for (const b of await hp.locator('.hp-row-head, summary').all()) await b.click()
const body = await page.getByTestId('hp-body').innerText().catch(() => '')
ok('Hungry is under Body, with how often', /Hungry/.test(body) && /2 times/.test(body), body)
ok('usually in the afternoon', /Usually in the afternoon/.test(body), body)
ok('its strength', /Strength 5\/10 on average, up to 6/.test(body), body)
ok('the words written about it', /Sweaty, rock in my stomach, heartbeat in my stomach, shaky/.test(body), body)
ok('what came with it: lunch', /No lunch was recorded that day on 2 of the 2 times\./.test(body), body)
ok('and the skipped dose', /You didn’t get to a dose that day or the day before on 2 of the 2 times\./.test(body), body)
const mind = await page.getByTestId('hp-mind').innerText().catch(() => '')
ok('Anxious is under Mind, kept apart', /Anxious/.test(mind) && !/Anxious/.test(body), mind)
const meds = await page.getByTestId('hp-meds').innerText().catch(() => '')
ok('the medication and its skipped day', /Take meds/.test(meds) && /didn’t get to it Tue, Dec 8/i.test(meds), meds)
ok('the journal entry about folic acid', /Started folic acid today/.test(meds) && !/Lab all day/.test(meds), meds)
ok('a medicine written about that isn’t on the list', /Written about, not on your med list/.test(meds) && /Prednisone: Wed, Dec 9/.test(meds) && /I took prednisone again this morning/.test(meds), meds)
const meals = await page.getByTestId('hp-food').innerText().catch(() => '')
ok('lunch, counted by what says you had it', /Lunch: recorded on \w+, Dec \d+/.test(meals), meals)
if (process.env.SHOTS) { await hp.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.SHOTS}/health-profile.png`, fullPage: true }) }

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
