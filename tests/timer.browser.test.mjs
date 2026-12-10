// A task started as a timer: it goes on today at this minute, its pill grows
// as the clock runs, Focus counts up, and Stop sets its length and ticks it.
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
await new Promise(r => server.listen(4196, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:430,height:1000}, serviceWorkers:'block' })
const page = await ctx.newPage()
page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
await page.clock.install({ time: new Date(2026, 11, 9, 16, 39) })
await page.goto(`http://localhost:4196${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('commitments', [{ id:'c-mcat', text:'MCAT study', date:'2026-12-09', time:'17:00', durationMins:45, cat:'', done:false }]); set('commitment_meta', { 'c-mcat': { description:'Start with the flashcards' } });
  set('mcat_progress', { next: { lesson:'Ch. 4 Thermodynamics', planned:'2026-12-09', reading:'https://example.org/thermo', text:'Do the practice set after' } }); set('recurring_tasks_v2', []); set('recurring_meta', {})
  set('task_templates', [{ id:'tpl-read', text:'Reading', durationMins:45 }])
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')))
const timers = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_task_timers') || '{}'))
await page.click('[data-testid="fab-more"]'); await page.waitForTimeout(200); await page.click('[data-testid="saved-open"]'); await page.waitForTimeout(400)
await page.locator('[data-testid="saved-row"]').first().click(); await page.waitForTimeout(300)
ok('a saved task offers Start timer', await page.locator('[data-testid="saved-timer"]').count() === 1)
await page.click('[data-testid="saved-timer"]'); await page.waitForTimeout(600)
const read = (await stored()).find(c => c.text === 'Reading')
ok('it goes on today at this minute', !!read && /^16:39/.test(read.time) && !read.done, JSON.stringify(read))
ok('and its timer is running', !!(await timers())[read?.id])
const row = page.locator(`[data-task-row="${read.id}"]`)
ok('the row says it is running', /running/.test(await row.innerText()), await row.innerText())
await page.clock.runFor(23 * 60000); await page.waitForTimeout(800)
ok('23 minutes later it has grown with the clock', /running \(2[34] min\)|running 2[34]/.test(await row.innerText()), await row.innerText())
ok('the row has Stop timer and Focus Now', await row.locator('[data-testid="timer-stop"]').count() === 1 && await row.locator('button', { hasText: 'Focus Now' }).count() === 1)
await row.locator('button', { hasText: 'Focus Now' }).click(); await page.waitForTimeout(800)
const focus = page.getByTestId('focus-mode')
ok('Focus opens on it, counting up', await focus.isVisible() && /focusing/.test(await focus.innerText()), await focus.innerText().catch(() => ''))
ok('it shows what is happening inside it now', (await page.getByTestId('focus-inner').innerText().catch(() => '')) === 'MCAT study')
ok('with that task’s notes', /Start with the flashcards/.test(await page.getByTestId('focus-notes').innerText().catch(() => '')))
const mcat = await page.getByTestId('focus-mcat').innerText().catch(() => '')
ok('and the MCAT tracker’s next reading, to begin', /Ch\. 4 Thermodynamics/.test(mcat) && /example\.org\/thermo/.test(mcat), mcat)
await focus.locator('button', { hasText: 'Mark done' }).click(); await page.waitForTimeout(600)
ok('Mark done in Focus closes it', !(await focus.isVisible()))
const after = (await stored()).find(c => c.id === read.id)
ok('and stops the timer, setting its length to the time it ran', after.durationMins >= 23 && after.durationMins <= 24, JSON.stringify(after))
const done = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_completions') || '{}'))
ok('and ticks it off', !!(after.done || done[read.id]), JSON.stringify(done))
ok('and the timer is gone', !(await timers())[read.id])
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
