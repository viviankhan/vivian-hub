// Set in stone, in the real app: an item with a set time AND a set place wears
// the gold ring and names its place; one with only a time, or one that waits
// for you to arrive, doesn't. Tilting the phone moves the ring's sheen.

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

const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor: 2, serviceWorkers: 'block' })
await ctx.route('https://nominatim.openstreetmap.org/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }))
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 4, 8, 0) })
await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const MAYO = { name: 'Mayo Clinic, Rochester', lat: 44.0225, lng: -92.4668 }
  set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
  set('recurring_tasks_v2', [
    { id: 'r-lab', label: '13:00 — Weyand lab meeting', days: [], startDate: '2026-12-04' },
    { id: 'r-read', label: '15:00 — Read a paper', days: [], startDate: '2026-12-04' },
    { id: 'r-work', label: '09:00 — Bench work', days: [], startDate: '2026-12-04' },
  ])
  set('recurring_meta', {
    'r-lab': { freq: 'daily', durationMins: 60, location: { ...MAYO, radius: null, autoStart: false } },
    'r-read': { freq: 'daily', durationMins: 45 },
    'r-work': { freq: 'daily', durationMins: 120, location: { ...MAYO, radius: null, autoStart: true } },
  })
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)

console.log('\n— which items wear the ring —')
const row = (title) => page.locator('div', { has: page.locator(`span:text-is("${title}")`) }).filter({ has: page.locator('[data-task-span]') }).last()
ok('the lab meeting (time + place) has it', await row('Weyand lab meeting').getByTestId('set-ring').count() === 1)
ok('and names its place', /mayo clinic/i.test(await page.getByTestId('set-place').first().innerText().catch(() => '')) && await page.getByTestId('set-place').count() === 1)
ok('reading (time, no place) does not', await row('Read a paper').getByTestId('set-ring').count() === 0)
ok('bench work (starts on arrival) does not', await row('Bench work').getByTestId('set-ring').count() === 0)
ok('one ringed item on the day', await page.getByTestId('set-ring').count() === 1)

console.log('\n— the sheen follows the phone —')
// Phones hand out orientation only after a tap: the first tap on a gold item asks.
await page.getByTestId('set-ring').first().click(); await page.waitForTimeout(400)
ok('tapping a gold item asked for motion', !!(await page.evaluate(() => localStorage.getItem('bloom_tilt_asked'))), await page.evaluate(() => localStorage.getItem('bloom_tilt_asked')))
const sheen = () => page.getByTestId('set-ring').first().evaluate(el => getComputedStyle(el, '::before').backgroundPosition)
await page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 45, gamma: 0 })))
await page.clock.runFor(300); await page.waitForTimeout(300)
const flat = await sheen()
ok('readings switch it to the phone', await page.evaluate(() => document.documentElement.classList.contains('tilt-live')))
await page.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 60, gamma: 25 })))
await page.clock.runFor(300); await page.waitForTimeout(300)
const tipped = await sheen()
ok('tilting moves it', flat === '50% 50%' && tipped !== flat, `${flat} → ${tipped}`)

console.log('\n— a block with a set time and place —')
// (the editor opened by the tap above is closed by reloading)
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const MAYO = { name: 'Mayo Clinic, Rochester', lat: 44.0225, lng: -92.4668 }
  set('commitments', [{ id: 'c-notes', text: 'Write up notes', date: '2026-12-04', time: '16:00', durationMins: 60, done: false }])
  set('recurring_tasks_v2', [
    { id: 'r-clinic', label: '10:00 — Clinic', days: [], startDate: '2026-12-04' },
    { id: 'r-rounds', label: '10:30 — Rounds', days: [], startDate: '2026-12-04' },
    { id: 'r-lab', label: '13:00 — Weyand lab meeting', days: [], startDate: '2026-12-04' },
  ])
  set('recurring_meta', {
    'r-clinic': { freq: 'daily', durationMins: 120, block: true, location: { ...MAYO, radius: null, autoStart: false } },
    'r-rounds': { freq: 'daily', durationMins: 30 },
    'r-lab': { freq: 'daily', durationMins: 60, location: { ...MAYO, radius: null, autoStart: false } },
  })
})
await page.clock.setFixedTime(new Date(2026, 11, 4, 10, 45))
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
const edges = page.getByTestId('set-ring-edge')
ok('the block is edged in gold, piece by piece', await edges.count() >= 2, String(await edges.count()))
const boxes = await edges.evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)] }))
ok('the pieces share their sides', new Set(boxes.map(b => b[0] + ':' + b[1])).size === 1, JSON.stringify(boxes))
ok('and names its place in its header', await page.getByTestId('set-place').count() >= 2)
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '-block.png'), fullPage: true })

console.log('\n— End now ends it and ticks it —')
await page.clock.setFixedTime(new Date(2026, 11, 4, 13, 30))
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
const stored = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)
await page.locator('span:text-is("Weyand lab meeting")').first().click(); await page.waitForTimeout(500)
await page.getByText('1:00 PM – 2:00 PM').last().click(); await page.waitForTimeout(400)
await page.getByTestId('end-now').click({ timeout: 3000 }); await page.waitForTimeout(800)
const occ = (await stored('commitments')).find(c => c.id === 'occ-r-lab-2026-12-04')
ok('a repeating task: today’s event ends at now (1:00–1:30)', !!occ && occ.time === '13:00' && occ.durationMins === 30, JSON.stringify(occ))
ok('and is marked complete', !!occ?.done && (await stored('completions'))?.['occ-r-lab-2026-12-04'] === true, JSON.stringify(await stored('completions')))
ok('the series is off today, so it isn’t there twice', (await stored('recurring_exceptions'))?.['r-lab:2026-12-04'] === true || Object.keys(await stored('recurring_exceptions') || {}).some(k => k.includes('r-lab')))
ok('the editor closed', await page.getByTestId('end-now').count() === 0)
await page.clock.setFixedTime(new Date(2026, 11, 4, 16, 20))
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
await page.locator('span:text-is("Write up notes")').first().click(); await page.waitForTimeout(500)
await page.getByText('4:00 PM – 5:00 PM').last().click(); await page.waitForTimeout(400)
await page.getByTestId('end-now').click({ timeout: 3000 }); await page.waitForTimeout(800)
const one = (await stored('commitments')).find(c => c.id === 'c-notes')
ok('a one-off: ends at now (4:00–4:20) and is complete', one?.durationMins === 20 && one?.done === true, JSON.stringify(one))
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true })

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
