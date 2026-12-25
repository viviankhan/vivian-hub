// Tasks Bloom cut from today to catch up (slept in, something fixed ahead)
// wait in Inbox tasks with a way back (lib/inboxTasks.js, Today.jsx).
import { seeLine } from './_offers.mjs'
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
await new Promise(r => server.listen(4199, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:430,height:1000}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 15, 8, 26) })
await page.goto(`http://localhost:4199${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [{ id:'c-lab', text:'Lab meeting', date:'2026-12-15', time:'08:30', durationMins:60, cat:'', done:false }])
  set('commitment_meta', { 'c-lab': { fixed:true } })
  set('recurring_tasks_v2', [{ id:'r-walk', label:'07:15 — Walk Prince', days:[], startDate:'2026-11-01' }])
  set('recurring_meta', { 'r-walk': { freq:'daily', durationMins:30 } }); set('completions', {}); set('day_notes', {})
  // Slept in: Bloom was first opened at 8:20, so the morning slides onto the 8:30 meeting.
  const s = new Date(2026, 11, 15, 8, 20).getTime()
  localStorage.setItem('bloom_use_local', JSON.stringify([{ id:'w1', s, e: s + 5 * 60000 }]))
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }

const walkStart = await page.locator('[data-task-row="r-walk"]').first().getAttribute('data-start-mins').catch(() => 'none')
ok('waking at 8:20 cuts Walk Prince to catch up', await (await seeLine(page, 'cut-behind')).count() === 1 && /Walk Prince/.test(await page.getByTestId('cut-behind').textContent()), 'walk row at ' + walkStart)
// The inbox list is shown on the Thoughts page; open it there.
await page.locator('button:visible', { hasText: /^Thoughts$/ }).first().click(); await page.waitForTimeout(800)
const panel = page.getByTestId('inbox-tasks-panel')
ok('the Inbox tasks count includes it', /Inbox tasks\s*1/.test((await panel.innerText()).replace(/\n/g, ' ')), await panel.innerText())
await panel.getByRole('button', { name: /Inbox tasks/ }).click(); await page.waitForTimeout(400)
const offRow = page.locator('[data-taken-off="true"]')
ok('Walk Prince waits in Inbox tasks', await offRow.count() === 1 && /Walk Prince/.test(await offRow.textContent()))
ok('it says it needs a new time today', /Needs a new time today/.test(await offRow.textContent().catch(() => '')))
ok('only the cut task is listed', await page.locator('[data-testid="inbox-task"]').count() === 1)
await offRow.getByTestId('off-put-back').click(); await page.waitForTimeout(600)
const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('bloom_keep_2026-12-15') || '[]'))
ok('Put back keeps it on today', kept.includes('r-walk'), JSON.stringify(kept))
ok('and it leaves Inbox tasks', await page.locator('[data-taken-off="true"]').count() === 0)

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
