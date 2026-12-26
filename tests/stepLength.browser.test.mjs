// Dec 17, Rise and Shine as a one-day copy at 7:55 (set to 30 min), with her
// real step times from Dec 10, 11, 14 and 17. The pill is as long as the
// steps take (about 17 min, not 30), each step's minutes are its usual time,
// and the steps inside steps (Floss under Brush teeth, Make bed under Drink
// water) are on the checklist and in the editor, and tick there.
// The arithmetic is tested in tests/stepTimer.test.mjs and nestedSteps.test.mjs.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { startFocus } from './_focus.mjs'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4337, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const SER = 'r-1796277592646', C14 = 'occ-r-1796277592646-2026-12-14', C17 = 'occ-r-1796277592646-2026-12-17'
const STEPS = [
  { id:'s-water', text:'Drink water' }, { id:'s-teeth', text:'Brush teeth' }, { id:'s-face', text:'Wash face' },
  { id:'s-deo', text:'Deodorant applied' }, { id:'s-dress', text:'Get dressed' }, { id:'s-hair', text:'Brush hair' },
]
const FLOSS = 'Floss and mouthwash and tongue scrape'

try {
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  const page = await context.newPage()
  const errors = []; page.on('pageerror', e => errors.push(String(e)))
  await page.clock.install({ time: new Date(2026, 11, 17, 7, 56) })
  await page.goto(`http://localhost:4337${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ SER, C14, C17, STEPS, FLOSS }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('recurring_tasks_v2', [{ id:SER, label:'07:55 — Rise and Shine', days:[], startDate:'2026-12-01' }])
    set('recurring_meta', { [SER]: { freq:'daily', durationMins:30, subtasks:STEPS } })
    set('recurring_exceptions', {}); set('completions', {})
    // A one-day copy keeps its steps in commitment_meta, as the app saves them.
    set('commitment_meta', { [C17]: { subtasks:STEPS.map(s => ({ ...s, done:false })) } })
    set('commitments', [{ id:C17, text:'Rise and Shine', date:'2026-12-17', time:'07:55', durationMins:30, done:false, subtasks:STEPS.map(s => ({ ...s, done:false })) }])
    let at = 0
    const run = (task, day, step, secs, plan, parent = null) => ({ task, day, step, parent, text: (STEPS.find(x => x.id === step) || {}).text || 'Make bed', ms:secs * 1000, planMs:plan * 1000, at: ++at })
    set('step_times', {
      runs: [
        run(SER, '2026-12-10', 's-water', 148, 360), run(SER, '2026-12-10', 's-teeth', 415, 450), run(SER, '2026-12-10', 's-face', 178, 600),
        run(SER, '2026-12-10', 's-deo', 30, 810), run(SER, '2026-12-10', 's-dress', 243, 1026),
        run(SER, '2026-12-11', 's-water', 39, 148), run(SER, '2026-12-11', 's-teeth', 129, 415), run(SER, '2026-12-11', 's-teeth', 175, 415),
        run(SER, '2026-12-11', 's-face', 125, 178), run(SER, '2026-12-11', 's-dress', 746, 1812), run(SER, '2026-12-11', 's-deo', 6, 1299),
        run(C14, '2026-12-14', 's-water', 10, 94), run(C14, '2026-12-14', 's-teeth', 323, 175), run(C14, '2026-12-14', 's-face', 79, 152),
        run(C14, '2026-12-14', 's-deo', 56, 18), run(C14, '2026-12-14', 's-dress', 154, 495),
        run(C17, '2026-12-17', 'ss-mxhmc6ka', 8, 39, 's-water'),
      ],
      subs: {
        [SER]: { 's-water':[{ id:'ss-mxhmc6ka', text:'Make bed' }], 's-teeth':[{ id:'ss-mxhmk6xm', text:FLOSS, whole:true }] },
        [C14]: { 's-teeth':[{ id:'ss-mxhmk6xm', text:FLOSS, whole:true, day:'2026-12-14', reuse:'task' }] },
        [C17]: { 's-water':[{ id:'ss-mxhmc6ka', text:'Make bed', day:'2026-12-17', reuse:'task' }] },
      },
      plans: {}, manualChecks: {},
    })
  }, { SER, C14, C17, STEPS, FLOSS })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  for (let i = 0; i < 4 && await page.locator('.mind-scrim').isVisible(); i++) await page.locator('.mind-scrim .mind-link').last().tap()
  const row = page.locator(`[data-task-row="${C17}"]`)

  console.log('\n— the pill follows the steps —')
  const text = await row.innerText()
  // The median of each step's seeded runs: 16 min here (17 with all of her real runs).
  ok('7:55 to 8:11, 16 min: what the steps usually take, not the 30 it was set to', /7:55 – 8:11 AM \(16 min\)/.test(text), text.slice(0, 120))
  const chip = (name) => row.getByRole('button', { name:`Set planned minutes for ${name}` }).innerText().catch(() => '')
  ok('Brush teeth reads its usual 4 min', /4 min/.test(await chip('Brush teeth')), await chip('Brush teeth'))
  ok('Get dressed reads its usual 4 min, not 30', /4 min/.test(await chip('Get dressed')), await chip('Get dressed'))
  ok('the steps usually-take line waits for Brush hair to be timed', await row.getByTestId('usual-steps').count() === 0)

  console.log('\n— steps inside steps on the checklist —')
  const floss = row.getByTestId('checklist-substep').filter({ hasText:FLOSS })
  ok('Floss shows under Brush teeth on the Dec 17 copy', await floss.count() === 1)
  ok('Make bed shows under Drink water, once', await row.getByTestId('checklist-substep').filter({ hasText:'Make bed' }).count() === 1)
  await floss.tap(); await page.waitForTimeout(300)
  const ticks = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_completions') || '{}'))
  ok('ticking Floss is kept for the day', ticks[`2026-12-17_${C17}~s-teeth/ss-mxhmk6xm`] === true, JSON.stringify(ticks))

  console.log('\n— and in the editor —')
  await row.getByText('Rise and Shine', { exact:true }).first().tap()
  const item = page.getByTestId('editor-nested-item').filter({ hasText:'Make bed' })
  await item.waitFor()
  ok('the editor lists Floss, ticked', (await page.getByTestId('editor-nested-item').filter({ hasText:FLOSS }).getByRole('checkbox').getAttribute('aria-checked')) === 'true')
  await item.tap(); await page.waitForTimeout(300)
  const ticks2 = await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_completions') || '{}'))
  ok('ticking Make bed in the editor ticks it for the day', ticks2[`2026-12-17_${C17}~s-water/ss-mxhmc6ka`] === true, JSON.stringify(ticks2))
  await page.getByRole('button', { name:'Close', exact:true }).tap()

  console.log('\n— doing it —')
  await row.getByRole('button', { name:'Focus Now', exact:true }).tap()
  await startFocus(page)
  const countdown = await page.getByTestId('step-countdown').innerText()
  ok('Drink water counts down from its usual 0:39 (median of 148, 39 and 10 s), not a share of the 30 min', /^0:3[89]$/.test(countdown), countdown)
  await page.clock.runFor(120 * 1000)
  ok('run past its time it counts what it is over', /^1:2\d$/.test(await page.getByTestId('step-countdown').innerText()) && await page.getByTestId('step-clock-word').innerText() === 'over')
  await page.getByRole('button', { name:'Exit focus', exact:true }).tap(); await page.waitForTimeout(400)
  const after = await row.innerText()
  // 2 min on Drink water instead of 1:22, the rest at their usual times.
  ok('left paused, the pill is what was taken plus what is left (18 min)', /7:55 – 8:13 AM \(18 min\)/.test(after), after.slice(0, 120))

  console.log('\n— the series the next day —')
  await page.clock.setSystemTime(new Date(2026, 11, 18, 7, 0))
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  for (let i = 0; i < 4 && await page.locator('.mind-scrim').isVisible(); i++) await page.locator('.mind-scrim .mind-link').last().tap()
  const series = page.locator(`[data-task-row="${SER}"]`)
  ok('Floss is under Brush teeth on the series too', await series.getByTestId('checklist-substep').filter({ hasText:FLOSS }).count() === 1)
  ok('no page errors', errors.length === 0, errors.join('\n'))
  await context.close()
} finally {
  await browser.close(); server.close()
}
console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
