// An event that runs past midnight: the daily "Wind down" starts at 11:00 PM
// and ends at 12:10 AM. Typing 12:10 AM as the end reads as the next day
// (70 minutes), not as an error; the duration buttons roll past midnight too.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4199, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const DAY = '2026-12-10'

async function open() {
  const ctx = await browser.newContext({ viewport:{ width:430, height:900 }, serviceWorkers:'block' })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: new Date(2026, 11, 10, 18, 0) })   // Thu Dec 10, 6 PM
  await page.goto(`http://localhost:4199${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id:'r-wind', label:'23:00 — Wind down', days:[], startDate:null }])
    set('recurring_meta', { 'r-wind': { freq:'daily', durationMins:30 } })
  })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)
  await page.getByText('Wind down', { exact:true }).first().click(); await page.waitForTimeout(300)
  await page.getByText(/^11:00 PM\s*[–-]\s*11:30 PM$/).last().click(); await page.waitForTimeout(200)
  return { ctx, page, errors }
}
const endField = (page) => page.locator('input[placeholder="e.g. 9:30 AM"]').nth(1)
const save = async (page) => {
  await page.getByRole('button', { name:'Save changes' }).click(); await page.waitForTimeout(200)
  const all = page.getByRole('button', { name:'Apply to all events' })
  if (await all.count()) { await all.click(); await page.waitForTimeout(500) }
}

console.log('— type 12:10 AM as the end —')
{
  const { ctx, page, errors } = await open()
  const f = endField(page)
  await f.fill('12:10 AM'); await f.press('Tab'); await page.waitForTimeout(200)
  const body = await page.evaluate(() => document.body.innerText)
  ok('no error about the end time', !/End time must be after|same as the start/.test(body))
  ok('says it ends the next day', /ends 12:10 AM the next day/.test(body), (body.match(/.*long.*/)||[''])[0])
  ok('the summary reads 11:00 PM – 12:10 AM', /11:00 PM\s*[–-]\s*12:10 AM/.test(body))
  if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/overnight-sheet.png' })
  await save(page)
  const meta = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_recurring_meta') || '{}'))
  ok('the series saves 70 minutes', meta['r-wind']?.durationMins === 70, JSON.stringify(meta['r-wind']))
  const after = await page.evaluate(() => document.body.innerText)
  ok('the timeline shows 11:00 PM – 12:10 AM', /11:00 PM\s*[–-]\s*12:10 AM/.test(after) || /11:00 PM – 12:10 AM/.test(after), (after.match(/.*12:10.*/)||['(none)'])[0])
  if (process.env.SHOT_DIR) await page.screenshot({ path: process.env.SHOT_DIR + '/overnight-timeline.png' })
  ok('no page errors', errors.length === 0, errors.join(' | '))
  await ctx.close()
}

console.log('— tap the 2h duration —')
{
  const { ctx, page } = await open()
  await page.getByRole('button', { name:'2h', exact:true }).click(); await page.waitForTimeout(200)
  ok('the end moves to 1:00 AM', await endField(page).inputValue() === '1:00 AM', await endField(page).inputValue())
  const body = await page.evaluate(() => document.body.innerText)
  ok('no error', !/End time must be after|same as the start/.test(body))
  await save(page)
  const meta = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_recurring_meta') || '{}'))
  ok('the series saves 120 minutes', meta['r-wind']?.durationMins === 120, JSON.stringify(meta['r-wind']))
  await ctx.close()
}

console.log('— the same time as the start is still turned down —')
{
  const { ctx, page } = await open()
  const f = endField(page)
  await f.fill('11:00 PM'); await f.press('Tab'); await page.waitForTimeout(200)
  const body = await page.evaluate(() => document.body.innerText)
  ok('says the end is the same as the start', /End time is the same as the start time/.test(body))
  await ctx.close()
}

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
if (fail) process.exit(1)
