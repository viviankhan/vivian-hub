// Checking a task off checks off its subtasks too — a one-off's checklist and
// a repeating task's checklist for that day (only the steps that apply on that
// weekday). Unchecking the task leaves the subtasks as they are.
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
await new Promise(r => server.listen(4217, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const ctx = await browser.newContext({ viewport:{width:430,height:1400}, serviceWorkers:'block' })
const page = await ctx.newPage()
await page.clock.install({ time: new Date(2026, 11, 3, 16, 0) })   // Thu 3 Dec 2026, 4 PM
await page.goto(`http://localhost:4217${BASE}`, { waitUntil:'networkidle' })
await page.evaluate(() => {
  const s = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
  s('commitments', [{ id:'c-cd34', text:'Thaw BM & isolate CD34+', date:'2026-12-03', time:'10:00', durationMins:120, cat:'career', done:false }])
  s('commitment_meta', { 'c-cd34': { description:'', subtasks:[
    { id:'s1', text:'Thaw 2 healthy BM - 5 min', done:true },
    { id:'s2', text:'CD34 protocol (1 hr + 15 min per extra sample)', done:false },
    { id:'s3', text:'Count isolated cells', done:false } ] } })
  s('recurring_tasks_v2', [{ id:'r-meds', label:'8:00 AM — Take meds', cat:'health', days:[] }])
  s('recurring_meta', { 'r-meds': { freq:'daily', subtasks:[
    { id:'a', text:'Sulfasalazine' }, { id:'b', text:'Hydroxychloroquine' }, { id:'c', text:'Methotrexate', days:['friday'] } ] } })
})
await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)

const read = () => page.evaluate(() => ({
  meta: JSON.parse(localStorage.getItem('vivian_commitment_meta') || '{}'),
  ticks: JSON.parse(localStorage.getItem('vivian_completions') || '{}'),
}))
await page.locator('[data-task-row="c-cd34"] [data-testid="task-check"]').first().click(); await page.waitForTimeout(600)
let r = await read()
ok('one-off: every subtask is checked off', (r.meta['c-cd34']?.subtasks || []).every(s => s.done), JSON.stringify(r.meta['c-cd34']?.subtasks))
ok('one-off: the subtask text is kept', (r.meta['c-cd34']?.subtasks || []).map(s => s.text).join('|') === 'Thaw 2 healthy BM - 5 min|CD34 protocol (1 hr + 15 min per extra sample)|Count isolated cells')

await page.locator('[data-task-row="c-cd34"] [data-testid="task-check"]').first().click(); await page.waitForTimeout(600)
r = await read()
ok('unchecking the task leaves its subtasks checked', (r.meta['c-cd34']?.subtasks || []).every(s => s.done), JSON.stringify(r.meta['c-cd34']?.subtasks))

await page.locator('[data-task-row="r-meds"] [data-testid="task-check"]').first().click(); await page.waitForTimeout(600)
r = await read()
ok('repeating: today’s steps are ticked for today', r.ticks['2026-12-03_r-meds~a'] === true && r.ticks['2026-12-03_r-meds~b'] === true, JSON.stringify(r.ticks))
ok('repeating: a Friday-only step isn’t ticked on a Thursday', !r.ticks['2026-12-03_r-meds~c'], JSON.stringify(r.ticks))
ok('repeating: the task itself is ticked', r.ticks['2026-12-03_r-meds'] === true, JSON.stringify(r.ticks))

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
