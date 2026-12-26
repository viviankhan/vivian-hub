// Made-up days for the one line above Today's timeline (lib/oneLine.js), used
// by tests/oneLine.browser.test.mjs and for its screenshots.
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const DAY = '2026-12-15'
const base = '/bloom/', mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }
export async function serve(dist = fileURLToPath(new URL('../dist', import.meta.url))) {
  const server = http.createServer((req, res) => {
    const path = new URL(req.url, 'http://127.0.0.1').pathname
    if (!path.startsWith(base)) { res.writeHead(404); res.end(); return }
    const target = resolve(dist, path.slice(base.length))
    const file = target.startsWith(dist + sep) && extname(target) && existsSync(target) ? target : join(dist, 'index.html')
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}${base}`, close: () => server.close() }
}

// what: 'stacked'  a dose due, two that need a new time, something Bloom moved, a medication
//                  problem written down, an inbox, a task taken off, a missed exam, and a late night
//       'focus'    the same day with a task with no end time running
//       'empty'    nothing planned and nothing recorded
export async function openDay(browser, url, what, { width = 390, height = 844, query = '', now = new Date(2026, 11, 15, 9, 43) } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2 })
  // Nothing leaves this machine.
  await ctx.route('**/*', r => r.request().url().startsWith(new URL(url).origin) ? r.continue() : r.abort())
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  const errors = []; page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: now })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(({ what, DAY }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), iso = (...a) => new Date(t(...a)).toISOString()
    localStorage.clear()
    for (const k of ['commitment_meta', 'recurring_exceptions', 'completions', 'day_notes', 'recurring_meta']) set(k, {})
    set('commitments', []); set('recurring_tasks_v2', [])
    // Bloom was open a minute ago, so coming back isn't asked about.
    const presence = { seen: t(15, 9, 42), handled: null, handledAt: 0, visits: [[t(15, 9, 0), t(15, 9, 42)]] }
    localStorage.setItem('bloom_presence', JSON.stringify(presence)); set('wellness_presence', presence)
    // Good morning was already opened today.
    set('wellness_mind', { since: t(what === 'empty' ? 15 : 1, 9), rules: {}, mornings: { '2026-12-15': { at: t(15, 8), done: true } } })
    if (what === 'empty') return
    localStorage.setItem('bloom_use_local', JSON.stringify([{ id: 'night', app: 'YouTube', s: t(14, 23, 30), e: t(15, 2, 10) }, { id: 'woke', s: t(15, 9, 0), e: t(15, 9, 1) }]))
    set('recurring_tasks_v2', [
      { id: 'r-med', label: '08:00 — Morning meds', days: [], startDate: DAY },
      { id: 'morning', label: '06:55 — Morning routine', days: [], startDate: DAY },
      { id: 'rise', label: '07:00 — Rise and Shine', days: [], startDate: DAY },
      { id: 'walk', label: '07:20 — Walk Prince', days: [], startDate: DAY },
      { id: 'stretch', label: '13:00 — Stretch', days: [], startDate: DAY },
      { id: 'tidy', label: '17:00 — Tidy desk', days: [], startDate: DAY }])
    set('recurring_meta', { 'r-med': { freq: 'daily', durationMins: 5 }, morning: { freq: 'daily', block: true, durationMins: 75 },
      rise: { freq: 'daily', durationMins: 20 }, walk: { freq: 'daily', durationMins: 25 }, stretch: { freq: 'daily', durationMins: 20 }, tidy: { freq: 'daily', durationMins: 15 } })
    set('med_tasks', { 'r-med': true })
    set('commitments', [
      ...(what === 'focus' ? [] : [{ id: 'fixed', text: 'Bank appointment', date: DAY, time: '09:20', durationMins: 60, done: false, createdAt: iso(10, 8) }]),
      { id: 'read', text: 'Read', date: DAY, time: '05:30', durationMins: 20, done: false, createdAt: iso(10, 8) },
      { id: 'dentist', text: 'Dentist', date: DAY, time: '13:00', durationMins: 60, cat: 'meeting', done: false, createdAt: iso(15, 8) },
      { id: 'exam', text: 'Practice exam', date: '2026-12-14', time: '09:00', durationMins: 120, cat: 'study', done: false, createdAt: iso(10, 8) },
      ...(what === 'focus' ? [{ id: 'write', text: 'Write report', date: DAY, time: '09:30', done: false, createdAt: iso(15, 8) }] : [])])
    set('commitment_meta', { fixed: { fixed: true }, ...(what === 'focus' ? { write: { openEndedTimer: { date: DAY, time: '09:30', startAt: t(15, 9, 30) } } } : {}) })
    set('day_notes', { '2026-12-14_r-med': { taskId: 'r-med', date: '2026-12-14', title: 'Morning meds', text: 'Ran out of my morning meds, need a refill', at: iso(14, 9), updatedAt: iso(14, 9) },
      // Two you said you didn't get to. An empty circle isn't counted as missed.
      ...Object.fromEntries([['read', 'Read'], ['rise', 'Rise and Shine']].map(([id, title]) => [`${DAY}_${id}`, { taskId: id, date: DAY, title, notDone: true, at: iso(15, 9), updatedAt: iso(15, 9) }])) })
    set('missed_inbox', { items: [{ id: 'ib1', key: '2026-12-12_lab', kind: 'commitment', taskId: 'lab', date: '2026-12-12', time: '14:00', time12: '2:00 PM', title: 'Return library books', place: { name: 'Library' }, reason: 'said-no' }], decided: {} })
    localStorage.setItem('vivian_deleted_' + DAY, JSON.stringify(['tidy']))
  }, { what, DAY })
  await page.goto(url + query, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page, errors }
}
