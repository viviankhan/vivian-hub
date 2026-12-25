// A thought being written survives closing the sheet and a reload.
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
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:430,height:900}, serviceWorkers:'block' })
const page = await ctx.newPage()
const clearAsks = async () => { for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) } }
const open = async () => { await clearAsks(); await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200); await page.click('button[aria-label="Thought journal"]'); await page.waitForTimeout(400) }
await page.goto(`http://localhost:4194${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1200)
await open()
const box = page.locator('[data-testid="journal-sheet"] textarea')
await box.fill('T cell subsets figure: Tfh Bcl-6, Th2 Gata3'); await page.waitForTimeout(300)
await page.locator('[data-testid="journal-sheet"] button[aria-label="Close"]').click(); await page.waitForTimeout(300)
await open()
ok('closing the sheet keeps what was typed', (await box.inputValue()) === 'T cell subsets figure: Tfh Bcl-6, Th2 Gata3', await box.inputValue())
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
await open()
ok('so does a reload (an app update, a crash)', (await box.inputValue()) === 'T cell subsets figure: Tfh Bcl-6, Th2 Gata3', await box.inputValue())
await page.getByRole('button', { name: 'Save thought' }).click(); await page.waitForTimeout(800)
ok('saving it clears the draft', (await box.inputValue()) === '' && await page.evaluate(() => localStorage.getItem('bloom_journal_draft')) === null)
ok('and the thought is in the list', /T cell subsets figure/.test(await page.locator('[data-testid="journal-sheet"]').innerText()))
// …and it can be found again by what is in it.
await page.locator('[data-testid="journal-sheet"] button[aria-label="Close"]').click(); await page.waitForTimeout(300)
await page.locator('button[aria-label="Search"], button[title="Search"]').first().click(); await page.waitForTimeout(700)
await page.locator('.search-bar input').fill('gata3 tfh'); await page.waitForTimeout(500)
const rowsFound = await page.$$eval('[data-testid="search-row"]', r => r.map(x => x.innerText))
ok('search finds the thought by words inside it', rowsFound.length === 1 && /Thought journal/i.test(rowsFound[0]) && /Bcl-6/.test(rowsFound[0]), JSON.stringify(rowsFound))
await page.locator('[data-testid="search-row"]').first().click(); await page.waitForTimeout(200)
ok('tapping it shows the whole thing', /T cell subsets figure: Tfh Bcl-6, Th2 Gata3/.test(await page.locator('[data-testid="search-full"]').innerText().catch(() => '')))
// The app itself is searchable: "dns" opens where the NextDNS key goes.
await page.locator('.search-bar input').fill('dns'); await page.waitForTimeout(400)
const dnsRows = await page.$$eval('[data-testid="search-row"]', r => r.map(x => x.textContent))
ok('typing "dns" finds the Websites connection, with where it lives', /Setting/i.test(dnsRows[0] || '') && /Websites \(NextDNS\)/.test(dnsRows[0] || '') && /Settings → Connections → Websites/.test(dnsRows[0] || ''), JSON.stringify(dnsRows.slice(0, 2)))
await page.locator('[data-testid="search-row"]').first().click(); await page.waitForTimeout(600)
ok('one tap opens Settings → Connections, on Websites', await page.getByTestId('connections').isVisible() && await page.getByTestId('conn-web').isVisible() && !(await page.locator('.search-overlay').count()))
ok('with music and the phone’s signals in the same place', await page.getByTestId('conn-music').isVisible() && await page.getByTestId('conn-place').isVisible())
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
await page.getByRole('button', { name: 'Close settings' }).click(); await page.waitForTimeout(300)
await page.locator('button[aria-label="Search"], button[title="Search"]').first().click(); await page.waitForTimeout(600)
await page.locator('.search-bar input').fill('font'); await page.waitForTimeout(400)
await page.locator('[data-testid="search-row"]').first().click(); await page.waitForTimeout(500)
ok('"font" opens Settings → Look', /Look/.test(await page.locator('body').innerText()) && !(await page.getByTestId('connections').count()) && !(await page.locator('.search-overlay').count()))
await page.getByRole('button', { name: 'Close settings' }).click(); await page.waitForTimeout(300)
await page.locator('button[aria-label="Search"], button[title="Search"]').first().click(); await page.waitForTimeout(600)
await page.locator('.search-bar input').fill('phone screen time'); await page.waitForTimeout(400)
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '-search.png') })
await page.locator('[data-testid="search-row"]', { hasText: 'Insights → Phone' }).first().click(); await page.waitForTimeout(700)
ok('a view inside Insights opens on that view', await page.locator('#lv-part-screen .lv-part-in').isVisible() && await page.locator('#lv-part-screen').evaluate(e => { const r = e.getBoundingClientRect(); return r.top < innerHeight / 2 && r.bottom > 0 }))
ok('and only that view is open', await page.locator('.lv-part-in').count() === 1)
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
