// Real-browser test of "Happens during this" (lib/during.js): a walk that
// carries a study session. The session sits inside the walk whichever is
// longer, its name holds the place before it is logged, and the pairing is set
// up from the walk's own editor.
import { chromium } from 'playwright'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, '')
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
await new Promise(r => server.listen(4189, r))
const URL_ = `http://localhost:4189${BASE}`

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()) })

// ── Seeding ────────────────────────────────────────────────────
// Without Supabase configured every store is just localStorage under a
// `vivian_` prefix, so a day can be laid out from the outside and the app
// simply reads it on the next load.
const seed = async (build) => {
  await page.goto(URL_, { waitUntil: 'networkidle' })
  await page.evaluate((src) => {
    const today = (() => { const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` })()
    // eslint-disable-next-line no-new-func
    const data = new Function('today', `return (${src})(today)`)(today)
    for (const [k, v] of Object.entries(data)) localStorage.setItem('vivian_' + k, JSON.stringify(v))
    // Per-day UI state that would otherwise carry over between cases — unless
    // the case pins it itself.
    if (!('collapsed_blocks' in data)) localStorage.removeItem('vivian_collapsed_blocks')
  }, build.toString())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#root > *')
  await page.waitForTimeout(250)
}
const store = (key) => page.evaluate(k => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), key)
const companions = () => page.$$eval('[data-testid="companion"]', ns => ns.map(n => ({ text: n.textContent, during: n.getAttribute('data-during') })))
const rows = () => page.$$eval('[data-task-span]', ps => ps.length)

const walk = (during) => ({
  recurring_tasks_v2: [{ id:'r-walk', label:'07:15 — Walk Prince', days:[], startDate:null, cat:'personal' }],
  recurring_meta: { 'r-walk': { durationMins:30, freq:'daily', ...(during ? { during } : {}) } },
  recurring_exceptions: {}, completions: {},
})
const session = (today) => ({ id:'c-mcat-1', text:'MCAT morning walk: Dot structures', date:today, time:'08:34', durationMins:52, cat:'study', done:true })

console.log('\n— the session sits inside the walk it was named on —')
await seed(new Function('today', `return { commitments:[${JSON.stringify(session('__T__')).replace('"__T__"', 'today')}], commitment_meta:{}, ...(${JSON.stringify(walk(['MCAT morning walk']))}) }`))
let cs = await companions()
eq('one thing inside the walk', cs.length, 1)
eq('it is the session, marked as riding along', [cs[0]?.during, /MCAT morning walk: Dot structures/.test(cs[0]?.text || '')], ['filled', true])
// It says it happened during the walk, and keeps its own recorded length, with a button to correct it.
eq('it reads as during the walk, with its own recorded 52 minutes', [/during this/.test(cs[0]?.text || ''), /30 min/.test(cs[0]?.text || ''), await page.getByTestId('companion-edit-time').innerText()], [true, false, '52 min'])
eq('and the day has one row, the walk', await rows(), 1)
eq('the session being logged logs the walk: both read as done', await page.$$eval('[data-task-row="r-walk"], [data-testid="companion"]', ns => ns.map(n => /line-through/.test(n.innerHTML))), [true, true])

console.log('\n— a long session does not swallow what comes after the walk —')
await seed(new Function('today', `const w = (${JSON.stringify(walk(['MCAT morning walk']))}); return { commitments:[{ id:'c-m', text:'MCAT morning walk: Dot structures', date:today, time:'07:20', durationMins:52, cat:'study', done:true }], commitment_meta:{}, ...w,
  recurring_tasks_v2:[...w.recurring_tasks_v2, { id:'r-bf', label:'07:45 — Breakfast', days:[], startDate:null, cat:'personal' }], recurring_meta:{ ...w.recurring_meta, 'r-bf': { durationMins:15, freq:'daily' } } }`))
cs = await companions()
eq('the session is inside the walk and breakfast is its own row', [cs.map(c => c.during), await rows()], [['filled'], 2])

console.log('\n— before it is logged, its name holds the place —')
await seed(new Function('today', `return { commitments:[], commitment_meta:{}, ...(${JSON.stringify(walk(['MCAT morning walk']))}) }`))
cs = await companions()
eq('the name sits inside the walk', [cs.length, cs[0]?.during, /MCAT morning walk/.test(cs[0]?.text || '')], [1, 'open', true])

console.log('\n— something else that day is left alone —')
await seed(new Function('today', `return { commitments:[{ id:'c-l', text:'MCAT lunch reading', date:today, time:'11:30', durationMins:24, cat:'study', done:true }], commitment_meta:{}, ...(${JSON.stringify(walk(['MCAT morning walk']))}) }`))
cs = await companions()
eq('lunch reading is its own row; only the open name is inside the walk', [await rows(), cs.map(c => c.during)], [2, ['open']])

console.log('\n— setting it up from the walk itself —')
await seed(new Function('today', `return { commitments:[${JSON.stringify(session('__T__')).replace('"__T__"', 'today')}], commitment_meta:{}, ...(${JSON.stringify(walk(null))}) }`))
eq('with nothing set, the longer session is not inside the walk', (await companions()).some(c => c.during), false)
await page.getByText('Walk Prince', { exact:true }).first().click()
await page.waitForTimeout(400)
if (!(await page.locator('[data-testid="during-input"]').count())) {
  await page.getByText('Show another task inside this one', { exact:true }).first().click()
  await page.waitForTimeout(200)
}
eq('the field identifies which task name to enter', await page.getByRole('textbox', { name:'Other task’s name or first few words' }).count(), 1)
await page.locator('[data-testid="during-input"]').fill('MCAT morning walk')
await page.locator('[data-testid="during-add"]').click()
eq('the name shows as a chip', await page.$$eval('[data-testid="during-chip"]', ns => ns.map(n => n.textContent.replace('✕', '').trim())), ['MCAT morning walk'])
await page.getByRole('button', { name:'Save changes' }).click()
await page.waitForTimeout(400)
// A repeating task asks whether this is the one day or the series.
await page.getByRole('button', { name:'Apply to all events', exact:true }).click()
await page.waitForTimeout(400)
eq('it is saved on the walk', ((await store('recurring_meta')) || {})['r-walk']?.during, ['MCAT morning walk'])
cs = await companions()
eq('and the session moved inside it', [cs.length, cs[0]?.during], [1, 'filled'])

eq('no uncaught errors', errors, [])

await browser.close()
server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
