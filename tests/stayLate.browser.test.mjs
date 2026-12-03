// Stay late at Work and the evening moves along with you: tasks after Work's
// planned end slide by however long you stayed. While you're still there they
// keep sliding with the clock; once you've left they settle at the real time.
// Fixed things, plans with people and sleep stay where they are.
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
await new Promise(r => server.listen(4211, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const DAY = '2026-12-03'
const fmtMins = (m) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'PM' : 'AM'}`
const at = (h, m) => new Date(2026, 11, 3, h, m).getTime()
const tasks = [
  { id:'c-walk',   text:'Walk Prince',   date:DAY, time:'17:30', durationMins:25, cat:'personal', done:false },
  { id:'c-class',  text:'Evening class', date:DAY, time:'19:35', durationMins:25, cat:'class',    done:false },
  { id:'c-friend', text:'Call Sam',      date:DAY, time:'18:30', durationMins:15, cat:'personal', person:'Sam', done:false },
  { id:'c-cook',   text:'Cook dinner',   date:DAY, time:'19:00', durationMins:30, cat:'health',   done:false },
  { id:'c-dnd',    text:'DnD',           date:DAY, time:'20:00', durationMins:60, cat:'social',   done:false },
]

// Opens Today at `clock` with Work 9:00–5:00 (a located block you arrived at
// 9:00) and, if given, a departure. Returns each task's shown start.
async function dayAt(clock, leftAt) {
  const ctx = await browser.newContext({ viewport:{width:430,height:1400}, serviceWorkers:'block' })
  const page = await ctx.newPage()
  await page.clock.install({ time: clock })
  await page.goto(`http://localhost:4211${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ tasks, DAY, arrived, leftAt }) => {
    const s = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    s('recurring_tasks_v2', [])
    s('commitments', [{ id:'c-work', text:'Work', date:DAY, time:'09:00', durationMins:480, cat:'career', done:false }, ...tasks])
    s('commitment_meta', { 'c-work': { block:true, startedAt: arrived, ...(leftAt ? { endedAt: leftAt } : {}),
      location:{ name:'Guggenheim Building', lat:44.0207, lng:-92.4669, radius:400, autoStart:true } } })
  }, { tasks, DAY, arrived: at(9, 0), leftAt })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(800)
  const shown = {}
  for (const t of tasks) {
    const row = page.locator(`[data-task-row="${t.id}"]`).first()
    const m = (await row.count()) ? await row.getAttribute('data-start-mins') : null
    shown[t.id] = m == null || m === '' ? 'missing' : fmtMins(Number(m))
  }
  const note = await page.getByText(/later: you stayed at Work/).count()
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true })
  await ctx.close()
  return { shown, note }
}

console.log('\n— left on time —')
let r = await dayAt(at(17, 5), at(17, 2))
ok('walk stays at 5:30', r.shown['c-walk'] === '5:30 PM', JSON.stringify(r.shown))
ok('no "stayed late" note', r.note === 0, r.note)

console.log('\n— still at work at 6:20 (1h 20m past 5:00) —')
r = await dayAt(at(18, 20))
ok('walk follows: 5:30 → 6:50', r.shown['c-walk'] === '6:50 PM', JSON.stringify(r.shown))
ok('dinner follows: 7:00 → 8:20', r.shown['c-cook'] === '8:20 PM', JSON.stringify(r.shown))
ok('class stays at 7:35', r.shown['c-class'] === '7:35 PM', JSON.stringify(r.shown))
ok('DnD (social) stays at 8:00', r.shown['c-dnd'] === '8:00 PM', JSON.stringify(r.shown))
ok('a call with someone stays at 6:30', r.shown['c-friend'] === '6:30 PM', JSON.stringify(r.shown))
ok('the moved tasks say why', r.note >= 2, r.note)

console.log('\n— left at 5:45, looking at 8:00 —')
r = await dayAt(at(20, 0), at(17, 45))
ok('walk settled at 6:15', r.shown['c-walk'] === '6:15 PM', JSON.stringify(r.shown))
ok('dinner settled at 7:45', r.shown['c-cook'] === '7:45 PM', JSON.stringify(r.shown))
ok('DnD still 8:00', r.shown['c-dnd'] === '8:00 PM', JSON.stringify(r.shown))

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
