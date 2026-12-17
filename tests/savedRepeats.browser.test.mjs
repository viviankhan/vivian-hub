// Saved tasks: tap one, then shared date and time sheet.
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
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const ctx = await browser.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 9, 16, 39) })
page.setDefaultTimeout(8000)
await page.goto(`http://localhost:4196${BASE}`, { waitUntil:'networkidle' })

await page.evaluate(() => {
  const set = (k,v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  set('categories', [{ id:'writing', label:'Writing', color:'#52AB78' }])
  set('task_templates', [{ id:'tpl-write', text:'Write a letter', cats:['writing'] }, { id:'tpl-custom', text:'Paint', cat:'writing', color:'#123456' }])
  set('recurring_tasks_v2', [{ id:'r-journal', label:'7:15 PM — Journal', cat:'writing', startDate:'2026-11-01' }, { id:'r-stretch', label:'7:30 PM — Stretch' }])
  set('recurring_meta', { 'r-journal':{ freq:'daily', durationMins:10 }, 'r-stretch':{ freq:'daily', autoComplete:true } })
  set('completions', { '2026-12-07_r-journal':true, '2026-12-08_r-journal':true, '2026-12-09_r-journal':true, '2026-12-10_r-stretch':false, '2026-12-10_r-stretch~step':true })
})
await page.reload({ waitUntil:'domcontentloaded' })
await page.getByTestId('fab-more').waitFor({ timeout:8000 })
for (let i = 0; i < 4 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) {
  await page.locator('.mind-scrim .mind-link').last().click({ timeout:1500 }).catch(() => {})
}
await page.getByTestId('fab-more').click()
await page.getByTestId('saved-open').click()
const badge = name => page.getByTestId('saved-row').filter({ hasText:name }).locator('.saved-ico')
ok('Saved task badges use their current label color and preserve custom colors', await badge('Write a letter').evaluate(e=>getComputedStyle(e).backgroundColor) === 'rgb(82, 171, 120)' && await badge('Paint').evaluate(e=>getComputedStyle(e).backgroundColor) === 'rgb(18, 52, 86)')
await badge('Journal').waitFor()
const readEvidence = () => page.evaluate(() => ({
  manual:JSON.parse(localStorage.getItem('vivian_task_templates')),
  generated:JSON.parse(localStorage.getItem('vivian_repeat_saved_rows')),
  series:JSON.parse(localStorage.getItem('vivian_recurring_tasks_v2')),
  ticks:JSON.parse(localStorage.getItem('vivian_completions'))
}))
const evidence = await readEvidence()
const journal = evidence.generated.filter(t => t.template?.text === 'Journal')
ok('only explicit repeat is copied without rewriting the seeded presets, the original repeat, or checks',
  journal.length===1 && journal[0].template.durationMins===10 && !journal[0].template.time && !journal[0].template.date &&
  evidence.manual.length===2 && evidence.series.some(t=>t.id==='r-journal') && evidence.ticks['2026-12-09_r-journal']===true)
await page.reload({ waitUntil:'domcontentloaded' })
await page.getByTestId('fab-more').waitFor({ timeout:8000 })
for (let i = 0; i < 4 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) {
  await page.locator('.mind-scrim .mind-link').last().click({ timeout:1500 }).catch(() => {})
}
await page.getByTestId('fab-more').click()
await page.getByTestId('saved-open').click()
ok('automatically saved template and its category color survive reload; no duplicate', await badge('Journal').evaluate(e=>getComputedStyle(e).backgroundColor) === 'rgb(82, 171, 120)' && (await readEvidence()).generated.length === 1)
await ctx.close(); await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
