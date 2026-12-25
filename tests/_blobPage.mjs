// The built app on a made-up day (Dec 10, 1:12 PM) and the day before it, for the
// tests of the blob's menu and of one-tap moods. SHOTS=<dir> also takes pictures.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json' }
export const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'
  const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) { res.writeHead(200, { 'Content-Type':'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return }
  res.writeHead(200, { 'Content-Type':TYPES[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
export const URL_ = `http://127.0.0.1:${server.address().port}${BASE}`, SHOTS = process.env.SHOTS || ''

let pass = 0, fail = 0
export const finish = async () => {
  ok('no errors on the page', !errors.length, errors.join(' | '))
  await browser.close(); server.close()
  console.log(`\n${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}
export const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
export const errors = []
export const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {})
export const shot = async (page, name) => { if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path:`${SHOTS}/${name}.png` }) } }

export const DAY = '2026-12-10', PAST = '2026-12-09'
const task = (id, text, date, time, durationMins, done = false) => ({ id, text, date, time, durationMins, done, cat:'' })
const TASKS = [
  task('c-1', 'Breakfast', DAY, '08:00', 30, true), task('c-2', 'Reading group', DAY, '09:30', 60, true),
  task('c-3', 'Laundry', DAY, '12:30', 90), task('c-4', 'Walk', DAY, '15:00', 45), task('c-5', 'Dinner', DAY, '18:30', 60),
  task('p-1', 'Breakfast', PAST, '08:00', 30, true), task('p-2', 'Library', PAST, '10:00', 120, true), task('p-3', 'Dinner', PAST, '18:00', 60, true),
]
const MIND = { morning:false, goodnight:true, care:false, askCheckins:false, askMissed:false, askLate:false, askLateNights:false, askBody:false, askApps:false }
export async function open({ width = 390, height = 844, checkins = [], episodes = [], mind = {}, tasks = TASKS } = {}) {
  const ctx = await browser.newContext({ viewport:{ width, height }, isMobile:true, hasTouch:true, deviceScaleFactor:SHOTS ? 2 : 1, serviceWorkers:'block' })
  await ctx.route('**/*', r => r.request().url().startsWith(URL_) ? r.continue() : r.abort())
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time:new Date(2026, 11, 10, 13, 12) })
  await page.addInitScript(({ TASKS, MIND, checkins, episodes, mind }) => {
    if (localStorage.getItem('__seeded')) return
    localStorage.setItem('__seeded', '1')
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', TASKS); set('wellness_checkins', checkins); set('wellness_episodes', episodes)
    set('wellness_mind', { since:Date.now(), rules:MIND, ...mind })
  }, { TASKS:tasks, MIND, checkins, episodes, mind })
  await page.goto(URL_, { waitUntil:'networkidle' })
  await page.waitForSelector('.rail-blob', { timeout:30000 }); await page.waitForTimeout(1200)
  return { ctx, page }
}
export const settle = async (page) => { await page.clock.runFor(600); await page.waitForTimeout(400) }
export const toPast = async (page) => { await page.locator(`[data-daykey="${PAST}"]`).click(); await settle(page) }
export const middle = (page) => page.locator('.rail-blob-btn').evaluate(b => { const r = b.getBoundingClientRect(); return Math.round(r.top + r.height / 2) })
