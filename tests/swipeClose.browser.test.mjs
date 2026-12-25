// Flicking the new task sheet down closes it like its X (lib/swipeClose.js),
// with real touches at three phone widths. Only a fast, long flick does it.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = fileURLToPath(new URL('../dist', import.meta.url)), BASE = '/bloom/'
const SHOTS = process.env.SHOTS_DIR
if (SHOTS) mkdirSync(SHOTS, { recursive: true })
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, { 'Content-Type':'text/html' }); res.end(readFileSync(join(DIST, 'index.html'))); return }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(readFileSync(file))
})
await new Promise(r => server.listen(0, r))
const URL_ = `http://localhost:${server.address().port}${BASE}`
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const SEED = {
  commitments: Array.from({ length:25 }, (_, i) => ({ id:'c-' + i, text:'Inbox thing ' + (i + 1), date:null, time:null, durationMins:10, cat:'', done:false })),
  commitment_meta: {}, recurring_tasks_v2: [], recurring_meta: {},
  categories: [{ id:'personal', label:'Personal', color:'#4A9EB5', icon:'' }, { id:'garden', label:'Garden', color:'#7FA86B', icon:'' }],
  task_templates: Array.from({ length:25 }, (_, i) => ({ id:'tpl-' + i, text:'Saved thing ' + (i + 1), durationMins:15, color:'#7FA8C9' })),
}
const errors = []

for (const width of [320, 390, 430]) {
  console.log(`\n${width} px`)
  const ctx = await browser.newContext({ viewport:{ width, height:740 }, hasTouch:true, isMobile:true, serviceWorkers:'block' })
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort())   // nothing leaves the machine
  const page = await ctx.newPage(); page.setDefaultTimeout(8000)
  page.on('pageerror', e => errors.push(e.message))
  let asked = [], answer = false
  page.on('dialog', d => { asked.push(d.message()); answer ? d.accept() : d.dismiss() })
  // 11 in the morning. Only Date is moved: page.clock would also replace the
  // time each touch carries, and a flick is told by those.
  await page.addInitScript(() => {
    const Real = Date, off = new Real(2026, 11, 9, 11, 0) - Real.now()
    window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + off) } static now() { return Real.now() + off } }
  })
  await page.goto(URL_, { waitUntil:'networkidle' })
  await page.evaluate(seed => { for (const [k, v] of Object.entries(seed)) localStorage.setItem('vivian_' + k, JSON.stringify(v)); localStorage.setItem('vivian_last_tab', 'today') }, SEED)
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(300) }
  const cdp = await ctx.newCDPSession(page)
  const shot = name => SHOTS && page.screenshot({ path: join(SHOTS, `${name}-${width}.png`) })

  const sheet = page.getByRole('dialog', { name:'Add to Today', exact:true })
  const title = sheet.locator('.add-title-input'), step = sheet.getByPlaceholder('Add subtask')
  const isOpen = async () => await sheet.count() === 1 && await sheet.isVisible()
  const top = () => sheet.evaluate(el => el.scrollTop)
  const toTop = () => sheet.evaluate(el => { el.scrollTop = 0; document.activeElement.blur() })
  const moved = () => sheet.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m42)
  const add = async () => { asked = []; answer = false; await page.click('.today-fab'); await sheet.waitFor(); await page.waitForTimeout(250) }
  const closeX = async () => { await toTop(); await sheet.getByRole('button', { name:'Close', exact:true }).click(); await page.waitForTimeout(200) }
  // A real finger going from (x, y) by (dx, dy) in `ms`. Each touch carries its
  // own time, so a busy machine doesn't turn a flick into a slow drag.
  // `hold` keeps it still at the end; `during` runs before it lifts.
  const drag = async ([x, y], dy, ms, { dx = 0, hold = 0, second = false, during = null } = {}) => {
    const t0 = Date.now() / 1000
    const send = (type, pts, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints:pts, timestamp:t0 + at / 1000 })
    const at = f => [{ x:x + dx * f, y:y + dy * f, id:1 }, ...(second ? [{ x:x + 40 + dx * f, y:y + 30 + dy * f, id:2 }] : [])]
    await send('touchStart', at(0), 0)
    for (let i = 1; i <= 10; i++) { if (ms > 400) await page.waitForTimeout(ms / 10); await send('touchMove', at(i / 10), ms * i / 10) }
    if (during) await during()
    await send('touchEnd', [], ms + hold + 4); await page.waitForTimeout(350)
  }
  const flick = (p, opts) => drag(p, 220, 120, opts)
  const mid = async loc => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
  const header = () => mid(sheet.getByText('Add to Today', { exact:true }).first())
  const saved = () => page.evaluate(() => localStorage.getItem('vivian_commitments'))
  const before = await saved()

  // ── Nothing filled in ──
  await add(); await shot('1-new-empty')
  let pulled = 0
  await drag(await header(), 400, 1500, { during: async () => { pulled = await moved(); await shot('2-slow-drag') } })
  ok('the sheet follows the finger', Math.abs(pulled - 400) < 3, pulled)
  ok('a slow drag stays open however far, and goes back up', await isOpen() && Math.abs(await moved()) < 1)
  await drag(await header(), 220, 450); ok('an ordinary-speed pull stays open', await isOpen())
  await drag(await header(), 70, 40); ok('a short fast twitch stays open', await isOpen())
  await flick(await header(), { hold:400 }); ok('a fast pull that stops before lifting stays open', await isOpen())
  await flick(await header(), { dx:-300 }); ok('a sideways flick stays open', await isOpen())
  await flick(await header(), { second:true }); ok('two fingers stay open', await isOpen())
  await flick(await mid(title)); ok('a flick from the name box stays open', await isOpen())
  await flick(await header())
  ok('a fast long flick on the header closes an empty new task, with no question', !await isOpen() && !asked.length, asked.join())
  await add(); await flick(await mid(sheet.getByTestId('add-from')))
  ok('a flick lower down closes it too, at the top of the sheet', !await isOpen())
  await add(); await closeX(); ok('X still closes it', !await isOpen())

  // ── The keyboard is up ──
  await add(); await title.focus()
  await page.evaluate(() => Object.defineProperty(visualViewport, 'height', { configurable:true, get:() => innerHeight - 300 }))
  await flick(await header())
  ok('with the keyboard up a flick only puts the keyboard away', await isOpen() && await page.evaluate(() => document.activeElement?.tagName !== 'INPUT'))
  await page.evaluate(() => { delete visualViewport.height })
  await flick(await header()); ok('the next flick closes it', !await isOpen())

  // ── Pickers open in the sheet ──
  await add()
  const lines = sheet.locator('[role="button"][aria-expanded]'), count = await lines.count()
  ok('the sheet has rows that open', count >= 3, count)
  for (let i = 0; i < count; i++) {
    const line = lines.nth(i), name = (await line.innerText()).split('\n')[0]
    if (await line.getAttribute('aria-expanded') !== 'true') await line.click()
    await page.waitForTimeout(150)
    await toTop()
    const body = line.locator('xpath=following-sibling::*')
    const b = await body.boundingBox()
    if (!b || b.y > 690) { console.log('       (below the fold:', name + ')'); await line.click(); continue }
    await flick([b.x + 6, b.y + 6]); ok(`a flick inside the open “${name}” row stays open`, await isOpen() && !asked.length)
    const clock = body.getByRole('button', { name:'Pick time' })
    if (await clock.count()) {
      await clock.first().click(); await page.waitForTimeout(300); await toTop()
      await shot('3-time-wheel')
      const w = await body.getByText('AM', { exact:true }).first().boundingBox()
      await flick([w.x + w.width / 2, Math.min(w.y + 10, 500)]); ok('a flick on the time wheel stays open', await isOpen() && !asked.length)
      await body.getByRole('button', { name:'Done', exact:true }).first().click()
    }
    if (await line.getAttribute('aria-expanded') === 'true') await line.click()
  }
  await toTop(); await sheet.getByRole('button', { name:'Choose color and icon' }).click(); await page.waitForTimeout(300)
  await shot('3-color-icon-picker')
  await flick([width / 2, 300]); ok('a flick in the color and icon picker stays open', await isOpen() && !asked.length)
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1000)

  // ── Partly filled in ──
  await add(); await title.fill('Water the ferns'); await step.fill('Fill the can'); await toTop()
  await flick(await header())
  ok('with something filled in it asks, once', asked.length === 1, asked.join())
  ok('staying keeps the sheet and all that was typed', await isOpen() && await title.inputValue() === 'Water the ferns' && await step.inputValue() === 'Fill the can' && Math.abs(await moved()) < 1)
  await shot('4-filled-after-staying')

  // ── Long, scrolled ──
  await step.fill('')
  for (let i = 1; i <= 14; i++) { await step.fill('Step ' + i); await step.press('Enter') }
  await toTop(); await sheet.evaluate(el => { el.scrollTop = 400 }); await page.waitForTimeout(100)
  asked = []; const from = await top()
  await shot('5-long-scrolled')
  await flick([24, 300])
  ok('a flick down while scrolled only scrolls', await isOpen() && !asked.length && await top() < from, `${from} -> ${await top()}`)
  await page.waitForTimeout(600); await toTop()
  await drag([24, 560], -250, 500); ok('pulling up from the top scrolls the sheet', await top() > 50 && await isOpen())
  await page.waitForTimeout(600); await toTop()

  // ── Saved and Inbox lists over the sheet ──
  for (const [name, id] of [['Saved', 'saved-open'], ['Inbox', 'inbox-open']]) {
    await page.getByTestId(id).click(); await page.waitForTimeout(300)
    const list = page.getByTestId('saved-tasks')
    ok(`the ${name} list has rows to scroll`, await list.getByTestId('saved-row').count() > 10, await list.getByTestId('saved-row').count())
    await shot(`6-${name.toLowerCase()}-list`)
    await flick([width / 2, 400]); await drag([width / 2, 600], -300, 500); await flick([width / 2, 300])
    ok(`flicks in the ${name} list leave the list and the new task`, await list.isVisible() && await isOpen() && await title.inputValue() === 'Water the ferns' && !asked.length)
    await list.getByRole('button', { name:'Close', exact:true }).click(); await page.waitForTimeout(200)
  }

  answer = true; await flick(await header())
  ok('saying yes closes it', !await isOpen() && asked.length === 1, asked.length)
  ok('nothing was saved by any of it', await saved() === before)
  await add(); ok('the next new task starts empty', await title.inputValue() === '')
  await ctx.close()
}
ok('no page errors', !errors.length, errors.join(' | '))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
