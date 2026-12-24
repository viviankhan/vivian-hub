// The portrait on Insights → You: a theory is written down and kept, words stay folded, marks are kept.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = process.env.DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4399, r))
const browser = await chromium.launch(process.env.BLOOM_CHROMIUM ? { executablePath: process.env.BLOOM_CHROMIUM } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const page = await (await browser.newContext({ viewport:{width:390,height:844}, serviceWorkers:'block', deviceScaleFactor: 2 })).newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (/portrait could not/.test(m.text())) errors.push(m.text()) })
await page.clock.install({ time: new Date(2026, 11, 20, 15, 0) })
await page.goto(`http://localhost:4399${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  const key = (i) => { const d = new Date(2026, 11, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  const checkins = [], logs = []
  for (let i = 1; i < 36; i++) {
    const gym = i % 3 === 0
    checkins.push({ id: 'm' + i, date: key(i), mood: gym ? 5 : 3, energy: 3, emotions: gym ? [] : ['anxiety'], note: i % 5 === 0 ? 'I want more freedom in how I spend my days.' : '', photos: [], ts: new Date(2026, 11, 20 - i, 20, 0).toISOString() })
    logs.push({ id: 'l' + i, date: key(i), title: gym ? 'Climbing' : 'Laundry', mins: 60, createdAt: new Date(2026, 11, 20 - i, 18, 0).toISOString() })
  }
  set('wellness_checkins', checkins); set('time_logs', logs); set('commitments', [])
})
const openYou = async () => {
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(400) }
  await page.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await page.waitForTimeout(1500)
}
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('vivian_study') || '{}'))
await openYou()
const theories = page.getByTestId('portrait-theory')
const text = (await theories.allInnerTexts()).join('\n')
ok('it writes down a theory from the records', /you logged exercise, your logged mood averaged 5\.0 of 5/.test(text), text.slice(0, 500) || await page.getByTestId('study').innerText())
ok('says when it was written and that it will be tested', /Written down Dec 19\. It will be checked only on days after that/.test(text), text.slice(0, 300))
const first = (await saved()).theories || {}
ok('the theory is kept, with its predictions beside it', Object.values(first).some(t => t.driver === 'moved' && t.foundOn === '2026-12-19') && !!(await saved()).predictions, JSON.stringify(await saved()).slice(0, 300))
ok('the first thing on the page says it is not a cause', /doesn’t show one causes the other/.test(await page.getByTestId('portrait-lead').innerText()), await page.getByTestId('portrait-lead').innerText())
ok('your words are folded', !(await page.getByText('I want more freedom in how I spend my days.').first().isVisible()))
await page.getByTestId('portrait-said').locator('summary').first().click()
const quote = page.getByTestId('portrait-said').getByText('I want more freedom in how I spend my days.')
ok('and open with a tap', await quote.isVisible())
await page.getByTestId('portrait-said').getByRole('button', { name: /Not me/ }).first().click(); await page.waitForTimeout(400)
ok('“Not me” takes a line off', await page.getByTestId('portrait-said').count() === 0)
await theories.first().getByRole('button', { name: 'Not me' }).click(); await page.waitForTimeout(300)
ok('no sideways scroll at phone width', await page.getByTestId('portrait').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
if (process.env.SHOT_DIR) await page.getByTestId('portrait').screenshot({ path: process.env.SHOT_DIR + '/portrait.png' })
await openYou()
const after = await saved()
ok('theories and marks survive a reload unchanged', JSON.stringify(after.theories) === JSON.stringify(first) && Object.values(after.feedback || {}).filter(v => v === 'no').length === 2, JSON.stringify(after.feedback))
ok('no errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
