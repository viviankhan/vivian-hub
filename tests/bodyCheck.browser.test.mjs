// "How is your body feeling?" in the real app (components/Mind.jsx BodySheet).
//
// A low mood was logged twenty minutes ago, so Bloom asks about the body. The
// saved list of conditions predates Hungry and Tired: they are offered anyway.
// What none of the choices say can be typed, and is kept as a condition.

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
const SHOTS = process.env.SHOTS || ''
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {}) }


const ctx = await browser.newContext({ viewport:{ width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block' })
const page = await ctx.newPage()
page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
await page.clock.install({ time: new Date(2026, 11, 9, 15, 0) })
await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
  set('commitments', []); set('commitment_meta', {}); set('recurring_tasks_v2', []); set('completions', {})
  set('wellness_checkins', [{ date: '2026-12-09', mood: 2, energy: 2, note: '', ts: new Date(t(9, 14, 40)).toISOString() }])
  set('wellness_episodes', [])
  set('wellness_effects', [
    { id: 'fx-migraine', name: 'Migraine', icon: 'brain', color: '#B5838D', kind: 'physical' },
    { id: 'fx-fatigue', name: 'Fatigued', icon: 'battery', color: '#9A8FB0', kind: 'physical' },
    { id: 'fx-anxious', name: 'Anxious', icon: 'storm', color: '#8896B0', kind: 'mental', hidden: true },
    { id: 'fx-mine1', name: 'Sleepy', icon: 'moon', color: '#8896B0', kind: 'physical' },
  ])
  set('wellness_mind', { since: t(1, 0), answered: { 'morning:2026-12-09': 1 } })
  const visits = [[t(8, 22, 0), t(8, 22, 30)], [t(9, 8, 0), t(9, 14, 45)]]
  const seen = visits[1][1]
  const presence = { seen, handled: 'gap-' + Math.floor(seen / 60000), handledAt: seen, visits }
  localStorage.setItem('bloom_presence', JSON.stringify(presence)); set('wellness_presence', presence)
})
await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
const read = (k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)

console.log('\n— the body check takes your own words —')
const sheet = page.locator('[data-testid="body-sheet"]')
ok('Bloom asks about the body', await sheet.isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 300)))
const names = async () => (await sheet.locator('[data-testid="body-chip"]').allInnerTexts()).map(s => s.trim())
let n = await names()
ok('Hungry and Tired are offered though the saved list predates them', n.includes('Hungry') && n.includes('Tired') && n.includes('Anxious after eating'), n.join(' | '))
ok('yours are still there, and a removed one stays removed', n.includes('Sleepy') && n.includes('Migraine') && !n.includes('Anxious'), n.join(' | '))
await sheet.locator('[data-testid="body-chip"]', { hasText: 'Hungry' }).click()
await sheet.locator('[data-testid="body-own"]').fill('bloated')
await sheet.locator('[data-testid="body-own-add"]').click()
n = await names()
ok('what you typed is a choice, already picked', n.includes('Bloated') && (await sheet.locator('[data-testid="body-chip"][aria-pressed="true"]').count()) === 2, n.join(' | '))
ok('and is a condition of yours at once', (await read('wellness_effects')).some(f => f.name === 'Bloated'))
await sheet.locator('[data-testid="body-own"]').fill('hungry'); await sheet.locator('[data-testid="body-own"]').press('Enter')
ok('typing one that exists does not make a second', (await names()).filter(x => /^hungry$/i.test(x)).length === 1)
await shot(page, 'body-own')

console.log('\n— and removes them, as on the blob —')
ok('no ✕ marks until you ask for them', (await sheet.locator('[data-testid="body-del"]').count()) === 0 && (await sheet.locator('[data-testid="body-edit"]').count()) === 0)
{
  const box = await sheet.locator('[data-testid="body-chip"]', { hasText: 'Sleepy' }).boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down()
  await page.clock.fastForward(600); await page.waitForTimeout(200); await page.mouse.up()
}
ok('press and hold puts a ✕ on each, and picks nothing', (await sheet.locator('[data-testid="body-del"]').count()) === (await names()).length && (await sheet.locator('[data-testid="body-chip"][aria-pressed="true"]').count()) === 2)
await shot(page, 'body-edit')
await sheet.locator('.rail-emo-wrap', { hasText: 'Migraine' }).locator('[data-testid="body-del"]').click()
await sheet.locator('.rail-emo-wrap', { hasText: 'Tired' }).locator('[data-testid="body-del"]').click()
n = await names()
ok('the removed ones are gone from the choices', !n.includes('Migraine') && !n.includes('Tired') && n.includes('Hungry'), n.join(' | '))
await sheet.locator('[data-testid="body-edit"]').click()
let fx = await read('wellness_effects')
ok('removed means hidden, so what was logged with it still reads', fx.find(f => f.id === 'fx-migraine')?.hidden === true && fx.find(f => f.id === 'fx-tired')?.hidden === true)
await sheet.locator('[data-testid="body-own"]').fill('Migraine'); await sheet.locator('[data-testid="body-own-add"]').click()
fx = await read('wellness_effects')
ok('adding a removed one by name brings it back, not a second', fx.filter(f => f.name === 'Migraine').length === 1 && !fx.find(f => f.id === 'fx-migraine').hidden)
await sheet.locator('[data-testid="body-chip"]', { hasText: 'Migraine' }).click()   // unpick it again

ok('the button says what it will do', /Log these/.test(await sheet.locator('[data-testid="body-save"]').innerText()))
await sheet.locator('[data-testid="body-save"]').click(); await page.waitForTimeout(600)
let eps = await read('wellness_episodes')
const mine = fx.find(f => f.name === 'Bloated')
ok('both are running now', eps.length === 2 && eps.every(e => !e.end) && eps.some(e => e.effectId === 'fx-hungry') && eps.some(e => e.effectId === mine?.id), JSON.stringify(eps))
ok('the sheet is gone', !(await sheet.isVisible()))

console.log('\n— a physical state stops by itself after an hour —')
await page.clock.fastForward(70 * 60000); await page.waitForTimeout(800)
eps = await read('wellness_episodes')
const started = Date.parse(eps[0].start)
ok('seventy minutes on, both have ended at one hour', eps.every(e => e.end && Date.parse(e.end) - Date.parse(e.start) === 3600000), JSON.stringify(eps))

await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
