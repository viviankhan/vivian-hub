// Flexible tasks: the day's anytime tasks and the Inbox live behind the corner's
// ⋯, in one sheet, instead of a card on the day.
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

for (const width of [430, 1200]) {
  console.log(`— ${width}px wide`)
  const ctx = await browser.newContext({ viewport:{ width, height:1000 }, serviceWorkers:'block' })
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date(2026, 11, 9, 16, 39) })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [
      { id:'c-any', text:'Call the pharmacy', date:'2026-12-09', time:null, durationMins:10, cat:'', done:false },
      { id:'c-timed', text:'Lab meeting', date:'2026-12-09', time:'18:00', durationMins:60, cat:'', done:false },
      { id:'c-inbox', text:'Renew passport', date:null, time:null, cat:'', done:false, createdAt:'2026-12-01T10:00:00Z' },
    ])
    set('commitment_meta', {}); set('recurring_tasks_v2', []); set('recurring_meta', {}); set('task_templates', [])
  })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))

  ok('the anytime task is no longer a card on the day', await page.locator('[data-task-row="c-any"]').count() === 0)
  ok('the timed task is still on the timeline', await page.locator('[data-task-row="c-timed"]').count() === 1)
  await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200)
  const label = (await page.locator('[data-testid="flex-open"]').textContent()).trim()
  ok('the ⋯ menu has Flexible tasks, counting the anytime and inbox tasks', label === 'Flexible tasks (2)', label)
  await page.click('[data-testid="flex-open"]'); await page.waitForTimeout(400)
  const sheet = page.locator('[data-testid="flex-sheet"]')
  const chips = await sheet.locator('[data-testid^="flex-chip-"]').allTextContents()
  ok('two buttons at the top: Today and Anytime, with counts', JSON.stringify(chips) === JSON.stringify(['Today · 1', 'Anytime · 1']), JSON.stringify(chips))
  ok('both are on to start, and both lists show', await sheet.locator('[data-testid="flex-today"]').count() === 1 && await sheet.locator('[data-testid="flex-anytime"]').count() === 1)
  ok('Today lists the pharmacy call', await sheet.locator('[data-testid="flex-today"] [data-task-row="c-any"]').count() === 1)
  ok('Anytime lists the inbox passport', (await sheet.locator('[data-testid="flex-anytime"] [data-testid="inbox-task"]').allTextContents()).some(t => t.includes('Renew passport')))
  ok('the timed task is not in the sheet', (await sheet.textContent()).includes('Lab meeting') === false)

  await sheet.locator('[data-testid="flex-chip-anytime"]').click(); await page.waitForTimeout(200)
  ok('turning Anytime off leaves only Today', await sheet.locator('[data-testid="flex-anytime"]').count() === 0 && await sheet.locator('[data-testid="flex-today"]').count() === 1)
  await sheet.locator('[data-testid="flex-chip-today"]').click(); await page.waitForTimeout(200)
  ok('the last one on stays on', await sheet.locator('[data-testid="flex-today"]').count() === 1 && await sheet.locator('[data-testid="flex-chip-today"]').getAttribute('aria-pressed') === 'true')
  await sheet.locator('[data-testid="flex-chip-anytime"]').click(); await sheet.locator('[data-testid="flex-chip-today"]').click(); await page.waitForTimeout(200)
  ok('Anytime alone shows only the Inbox', await sheet.locator('[data-testid="flex-today"]').count() === 0 && await sheet.locator('[data-testid="flex-anytime"]').count() === 1)
  await sheet.locator('.mind-link').click(); await page.waitForTimeout(200)
  await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200); await page.click('[data-testid="flex-open"]'); await page.waitForTimeout(300)
  ok('the choice is remembered next time', await sheet.locator('[data-testid="flex-today"]').count() === 0 && await sheet.locator('[data-testid="flex-anytime"]').count() === 1)
  await sheet.locator('[data-testid="flex-chip-today"]').click(); await page.waitForTimeout(200)

  await sheet.locator('[data-testid="flex-anytime"] button[title="Put it on today"]').click(); await page.waitForTimeout(500)
  const passport = (await stored()).find(c => c.id === 'c-inbox')
  ok('"Today" puts an Anytime task on today, with no time', passport?.date === '2026-12-09' && !passport.time, JSON.stringify(passport))
  ok('…and it moves over to Today', await sheet.locator('[data-testid="flex-today"] [data-task-row="c-inbox"]').count() === 1 && await sheet.locator('[data-testid="flex-anytime"] [data-testid="inbox-task"]').count() === 0)

  await sheet.locator('[data-testid="flex-today"] [data-task-row="c-any"] > div').last().click(); await page.waitForTimeout(500)
  const deco = await sheet.locator('[data-task-row="c-any"] span').first().evaluate(e => getComputedStyle(e).textDecorationLine)
  ok('ticking a Today task marks it done, in the sheet', deco.includes('line-through'), deco)

  await sheet.locator('.mind-link').click(); await page.waitForTimeout(300)
  ok('Close shuts the sheet', await page.locator('[data-testid="flex-sheet"]').count() === 0)
  await ctx.close()
}
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
