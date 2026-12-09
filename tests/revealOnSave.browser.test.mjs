// Real-browser test: a task you edit stays in sight. Moving it to a time
// inside a block that has already folded up (its time has passed) used to
// tuck it into the fold, so it looked as if the edit had deleted it. Saving
// now opens whatever block it lands in.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = (process.env.BLOOM_DIST || fileURLToPath(new URL("../dist", import.meta.url))).replace(/\/$/, "")
const BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0])
  if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'
  const file = normalize(join(DIST, p))
  if (!file.startsWith(DIST) || !existsSync(file) || !extname(file)) {
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' })
  res.end(readFileSync(file))
})
await new Promise(r => server.listen(4183, r))
const URL_ = `http://localhost:4183${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
const page = await ctx.newPage()
// 11:05 in the morning, so a 10:00–11:00 block has passed and folds on its own.
await page.clock.setFixedTime(new Date(new Date().toDateString() + ' 11:05'))
const errors = []
page.on('pageerror', e => errors.push(String(e)))

const seed = async (build) => {
  await page.goto(URL_, { waitUntil: 'networkidle' })
  await page.evaluate((src) => {
    localStorage.clear()
    const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
    // eslint-disable-next-line no-new-func
    const data = new Function('today', `return (${src})(today)`)(today)
    for (const [k, v] of Object.entries(data)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
  }, build.toString())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(500)
}
// A morning block that has already finished, and the comp task later on.
const oneOff = today => ({
  commitments: [
    { id:'c-imm', text:'Immunology', date:today, time:'10:00', durationMins:60, cat:'', done:true, block:true },
    { id:'c-clock', text:'Clock In', date:today, time:'10:15', durationMins:5, cat:'', done:true },
    { id:'c-comp', text:'Comp controls', date:today, time:'13:00', durationMins:30, cat:'', done:false },
  ],
  commitment_meta: {}, recurring_tasks_v2: [], recurring_meta: {}, recurring_exceptions: {}, completions: {},
})
const repeating = today => ({
  commitments: [
    { id:'c-imm', text:'Immunology', date:today, time:'10:00', durationMins:60, cat:'', done:true, block:true },
    { id:'c-clock', text:'Clock In', date:today, time:'10:15', durationMins:5, cat:'', done:true },
  ],
  commitment_meta: {},
  recurring_tasks_v2: [{ id:'r-comp', label:'1:00 PM — Comp controls', days:[], startDate:null }],
  recurring_meta: { 'r-comp': { freq:'daily', durationMins:30 } },
  recurring_exceptions: {}, completions: {},
})
const shown = () => page.evaluate(() => [...document.querySelectorAll('[data-task-row]')].some(e => /Comp controls/.test(e.innerText)))
const folded = () => page.locator('[title="Expand time block"]').count()
// Open the task, set its start time, save (and pick a scope for a repeating one).
const moveStart = async (id, start, scope) => {
  const pill = page.locator(`[data-task-row="${id}"] [data-testid="task-pill"]`).first()
  await pill.scrollIntoViewIfNeeded(); await pill.tap(); await page.waitForTimeout(500)
  const field = page.locator('input[placeholder="e.g. 9:30 AM"]')
  if (!(await field.count())) { await page.locator('div', { hasText: /^\d{1,2}:\d{2} [AP]M – \d{1,2}:\d{2} [AP]M$/ }).last().click(); await page.waitForTimeout(400) }
  await field.nth(0).fill(start); await field.nth(0).blur(); await page.waitForTimeout(200)
  await page.getByRole('button', { name: 'Save changes' }).click(); await page.waitForTimeout(400)
  if (scope) { await page.getByRole('button', { name: scope }).click(); await page.waitForTimeout(400) }
  await page.waitForTimeout(500)
}

console.log('\n— the past block starts folded —')
await seed(oneOff)
eq('Immunology has folded up', (await folded()) > 0, true)

console.log('\n— a task moved into it stays in sight —')
await moveStart('c-comp', '10:30 AM')
eq('it saved at the new time', await page.evaluate(() => JSON.parse(localStorage.getItem('vivian_commitments')).find(c => c.id === 'c-comp').time), '10:30')
eq('it is still on the timeline', await shown(), true)
eq('the block it landed in opened', await folded(), 0)

console.log('\n— the same for one day of a repeating task —')
await seed(repeating)
await moveStart('r-comp', '10:30 AM', 'Just this event')
eq('it is still on the timeline', await shown(), true)

console.log('\n— a task saved outside any block leaves the fold alone —')
await seed(oneOff)
await moveStart('c-comp', '2:00 PM')
eq('it is on the timeline', await shown(), true)
eq('Immunology stays folded', (await folded()) > 0, true)

eq('no uncaught errors', errors, [])
await browser.close()
server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
