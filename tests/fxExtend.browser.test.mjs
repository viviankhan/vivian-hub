// One-tap extend and End now on a condition's card (components/DayRail.jsx DetailPopover).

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
await new Promise(r => server.listen(4198, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS || ''
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {}) }



// A condition's card on the day: one tap makes it longer, End now stops it.
// Hungry began at 1 PM and stopped by itself at 2 PM; it is 3 PM.
const ctx = await browser.newContext({ viewport:{ width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block' })
const page = await ctx.newPage()
page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
await page.clock.install({ time: new Date(2026, 11, 9, 15, 0) })
await page.goto(`http://localhost:4198${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', []); set('recurring_tasks_v2', []); set('wellness_checkins', [])
  set('wellness_mind', { since: Date.now(), answered: { 'morning:2026-12-09': 1 }, rules: { askBody: false } })
  set('wellness_episodes', [{ id: 'ep1', effectId: 'fx-hungry', start: new Date(2026, 11, 9, 13, 0).toISOString(), end: null, note: '', photos: [] }])
})
await page.goto(`http://localhost:4198${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
const ep = async () => (await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_episodes'))))[0]
const at = (h, m = 0) => new Date(2026, 11, 9, h, m).toISOString()
const near = (iso, h, m = 0) => Math.abs(Date.parse(iso) - Date.parse(at(h, m))) < 60000   // the clock ticks on while the test runs

console.log('\n— a condition on the day: one tap longer, or end now —')
ok('it stopped by itself an hour in', (await ep()).end === at(14))
await page.locator('.rail-fx').first().click({ force: true }); await page.waitForTimeout(400)
const card = page.locator('.rail-detail')
ok('its card opens', /Hungry/.test(await card.innerText().catch(() => '')))
ok('nothing to end: it is already over', (await page.locator('[data-testid="fx-end-now"]').count()) === 0)
await shot(page, 'extend')
await page.locator('[data-testid="fx-extend-btn"]', { hasText: '+2 hours' }).click(); await page.waitForTimeout(400)
ok('+2 hours makes it 1–4 PM', (await ep()).end === at(16), (await ep()).end)
ok('the card says so', /3h/.test(await card.innerText()), await card.innerText())
ok('and now that it runs past this minute, End now is offered', await page.locator('[data-testid="fx-end-now"]').isVisible())
await page.locator('[data-testid="fx-end-now"]').click(); await page.waitForTimeout(400)
ok('End now stops it at this minute', near((await ep()).end, 15), (await ep()).end)
await page.locator('[data-testid="fx-extend-btn"]', { hasText: '+30 min' }).click(); await page.waitForTimeout(400)
ok('+30 min goes on from there', near((await ep()).end, 15, 30), (await ep()).end)
await page.clock.fastForward(2 * 3600000); await page.waitForTimeout(800)
ok('and a lengthened one is never cut back to an hour', near((await ep()).end, 15, 30), (await ep()).end)

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
