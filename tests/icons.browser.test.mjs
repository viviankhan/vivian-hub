// The icon library: searching an icon picker also looks through the whole
// filled Material set ("More icons"), fetched the first time you search; a
// task with one of those icons shows it.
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
await new Promise(r => server.listen(4208, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' })
const page = await ctx.newPage()
page.on('dialog', d => d.accept())
// Which files the page fetched: the whole set must not load until it's needed.
const fetched = []
page.on('request', r => fetched.push(r.url()))
await page.clock.install({ time: new Date(2026, 11, 9, 10, 0) })
await page.goto(`http://localhost:4208${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [{ id:'c-a', text:'Plain task', date:'2026-12-09', time:'15:00', durationMins:60, cat:'', done:false }])
  set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const allSet = () => fetched.some(u => /mdi-all/.test(u))
ok('the whole set isn’t loaded at start', !allSet())

console.log('\n— search a picker —')
await page.locator('.today-fab').click(); await page.waitForTimeout(400)
await page.getByRole('button', { name: 'Choose color and icon' }).first().click(); await page.waitForTimeout(300)
await page.getByPlaceholder('Search icons').fill('carabiner'); await page.waitForTimeout(1500)
const more = page.getByTestId('more-icons')
ok('"More icons" shows matches from the whole set', await more.isVisible() && await more.locator('button[title="mdi:carabiner"]').count() === 1)
ok('it was fetched when you searched', allSet())
await page.getByPlaceholder('Search icons').fill('kettlebell'); await page.waitForTimeout(300)
ok('another search finds it at once', await more.locator('button[title="mdi:kettlebell"]').count() === 1)
await page.getByPlaceholder('Search icons').fill('zzqqxx'); await page.waitForTimeout(300)
ok('no match says so', /No icons match/.test(await page.locator('body').innerText()))

console.log('\n— a task with one of them —')
const ctx2 = await browser.newContext({ viewport:{ width:390, height:844 }, serviceWorkers:'block' })
const p2 = await ctx2.newPage()
await p2.clock.install({ time: new Date(2026, 11, 9, 10, 0) })
await p2.goto(`http://localhost:4208${BASE}`, { waitUntil:'networkidle' })
await p2.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [{ id:'c-climb', text:'Climbing', date:'2026-12-09', time:'15:00', durationMins:60, cat:'', done:false }])
  set('commitment_meta', { 'c-climb': { icon: 'glyph:mdi:carabiner' } }); set('recurring_tasks_v2', []); set('recurring_meta', {})
})
await p2.reload({ waitUntil:'networkidle' }); await p2.waitForTimeout(2500)
// The carabiner's path, as the set has it, shows somewhere on the page.
const want = JSON.parse(readFileSync(new URL('../node_modules/@iconify-json/mdi/icons.json', import.meta.url))).icons.carabiner.body.match(/d="([^"]+)"/)[1]
ok('the task shows its icon', await p2.evaluate((w) => [...document.querySelectorAll('svg path')].some(p => p.getAttribute('d') === w), want))

await ctx.close(); await ctx2.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
