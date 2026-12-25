// Saved tasks and Inbox tasks: two buttons, each with its own search button,
// at 320, 390 and 430 px. Browsing and searching never change a task.
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
const DIST = process.env.BLOOM_TEST_DIST || fileURLToPath(new URL('../dist', import.meta.url)).replace(/\/$/, ''), BASE = '/bloom/'
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (!p.startsWith(BASE)) { res.writeHead(404); res.end(); return }
  p = p.slice(BASE.length) || 'index.html'; const file = normalize(join(DIST, p))
  if (!existsSync(file) || !extname(file)) { res.writeHead(200, {'Content-Type':'text/html'}); res.end(readFileSync(join(DIST,'index.html'))); return }
  res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'}); res.end(readFileSync(file))
})
await new Promise(r => server.listen(4458, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }

const errors = [], SHOTS = process.env.SHOT_DIR
const start = async (width, height, reducedMotion = 'no-preference') => {
  const ctx = await browser.newContext({ viewport:{ width, height }, hasTouch:true, isMobile:true, serviceWorkers:'block', deviceScaleFactor:2, reducedMotion })
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message))
  await page.clock.install({ time: new Date(2026, 11, 9, 11, 0) })
  await page.goto(`http://localhost:4458${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [
      { id:'i-1', text:'Refill medication', date:null, time:null, durationMins:10, cat:'', done:false },
      { id:'i-2', text:'Order café filters', date:null, time:null, durationMins:15, cat:'', done:false },
      { id:'d-1', text:'Dentist', date:'2026-12-09', time:'15:00', durationMins:30, cat:'', done:false },
    ])
    set('commitment_meta', {}); set('recurring_tasks_v2', [{ id:'r-tea', type:'today', label:'8:00 PM — Make tea', cat:'personal', days:[] }]); set('recurring_meta', {})
    set('task_templates', [
      ...Array.from({ length:22 }, (_, i) => ({ id:'t' + i, text:'Saved thing number ' + (i + 1), durationMins:10 + i })),
      { id:'t-gym', text:'Gym', durationMins:60, folder:'Out' }, { id:'t-run', text:'Morning run', durationMins:30, folder:'Out' },
      { id:'t-lab', text:'Thaw buffers', durationMins:20, folder:'Lab' }, { id:'t-tea', text:'Make tea', durationMins:15, sourceRecurringId:'r-tea', automaticSavedRepeat:true },
      { id:'t-long', text:'Write up the results of the second experiment for the group meeting', durationMins:45 },
    ])
  })
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1200)
  for (let i = 0; i < 6 && await page.locator('.mind-scrim:not([data-testid])').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').last().click(); await page.waitForTimeout(300) }
  return page
}
const names = (p) => p.$$eval('[data-testid="saved-row"] .saved-name', e => e.map(x => x.textContent))
const kept = (p) => p.evaluate(() => JSON.stringify(['commitments', 'commitment_meta', 'task_templates', 'recurring_tasks_v2', 'recurring_meta', 'completions'].map(k => localStorage.getItem('vivian_' + k))))
const menu = async (p) => { await p.getByTestId('fab-more').click(); await p.getByTestId('saved-open').waitFor(); await p.waitForTimeout(250) }
const close = (p) => p.getByRole('button', { name:'Close', exact:true }).click()
const focused = (p) => p.evaluate(() => document.activeElement?.dataset?.testid || '')
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path:`${SHOTS}/${n}.png` }) }

await Promise.all([[320, 640], [390, 844], [430, 932]].map(async ([w, h]) => {
  const p = await start(w, h), say = (s) => `${w}px: ${s}`
  const before = await kept(p)
  await menu(p); await shot(p, `picker-menu-${w}`)
  const m = await p.evaluate(() => {
    const box = (e) => { const r = e.getBoundingClientRect(); return { l:r.left, t:r.top, r:r.right, b:r.bottom, w:r.width, h:r.height } }
    const q = (id) => box(document.querySelector(`[data-testid="${id}"]`))
    const all = [...document.querySelectorAll('.today-fab-menu button, .today-fab, [data-testid="fab-more"]')].filter(e => e.getClientRects().length).map(box)
    const hits = [...document.querySelectorAll('.today-fab-pair button')].every(e => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === at || e.contains(at) })
    return { s:q('saved-open'), i:q('inbox-open'), sq:q('saved-search-open'), iq:q('inbox-search-open'), all, hits }
  })
  ok(say('two buttons of the same width, each with a round search button on its left'), Math.abs(m.s.w - m.i.w) < 1 && [[m.sq, m.s], [m.iq, m.i]].every(([q, b]) => q.r <= b.l && q.w === q.h && Math.abs((q.t + q.b) / 2 - (b.t + b.b) / 2) < 1), JSON.stringify(m))
  ok(say('all at least 44px, on the screen, and nothing covers them'), [m.s, m.i, m.sq, m.iq].every(b => b.w >= 44 && b.h >= 44 && b.l >= 0 && b.r <= w) && m.hits && m.all.every((a, i) => m.all.every((b, j) => i >= j || a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1)), JSON.stringify(m))

  // Browse.
  await p.getByTestId('saved-open').click(); await p.waitForTimeout(250)
  ok(say('the label opens the list to browse, with no keyboard'), await p.getByTestId('saved-search').count() === 0 && (await names(p)).length === 27 && await focused(p) !== 'saved-search')
  await shot(p, `picker-list-${w}`)
  const fits = await p.evaluate(() => { const s = document.querySelector('.saved-sheet'), l = [...document.querySelectorAll('.saved-list')].map(e => e.getBoundingClientRect()); return [document.documentElement.scrollWidth <= innerWidth, s.scrollWidth <= s.clientWidth + 1, Math.abs(l[0].width - l[1].width) < 1, l.every(r => r.height >= 44), [...document.querySelectorAll('.saved-row')].every(r => r.scrollWidth <= r.clientWidth + 1), [...document.querySelectorAll('.saved-name')].every(n => n.scrollHeight <= n.clientHeight + 1 && n.scrollWidth <= n.clientWidth + 1)] })
  ok(say('no sideways scroll; the two lists are even; long names wrap'), fits.every(Boolean), fits.join())
  const list = p.locator('.saved-rows')
  await list.evaluate(e => { e.scrollTop = 400 }); await p.waitForTimeout(80)
  await p.getByTestId('saved-search-icon').click()
  ok(say('the search button turns into a field in the same row, ready to type, with the list still there'), await focused(p) === 'saved-search' && (await names(p)).length === 27 && await p.getByRole('dialog').count() === 1)
  const field = p.getByTestId('saved-search')
  ok(say('and the field is 16px so the phone doesn’t zoom'), await field.evaluate(e => parseFloat(getComputedStyle(e).fontSize)) >= 16)
  await field.fill('THING')
  ok(say('capitals don’t matter'), (await names(p)).length === 22)
  await list.evaluate(e => { e.scrollTop = 300 }); await p.waitForTimeout(80)
  ok(say('what you typed stays while you scroll'), await field.inputValue() === 'THING' && await field.isVisible() && await list.evaluate(e => e.scrollTop) > 200)
  // The keyboard takes the bottom of the screen: the rows end above it.
  await p.evaluate(() => { Object.defineProperty(visualViewport, 'height', { configurable:true, value:300 }); Object.defineProperty(visualViewport, 'offsetTop', { configurable:true, value:0 }); visualViewport.dispatchEvent(new Event('resize')) }); await p.waitForTimeout(150)
  const above = await p.evaluate(() => { const l = document.querySelector('.saved-rows').getBoundingClientRect(), f = document.querySelector('.saved-find').getBoundingClientRect(); return [f.top, f.bottom, l.top, l.bottom] })
  ok(say('with the keyboard up, the field and at least two rows are above it'), above[0] >= 0 && above[2] >= above[1] && above[3] <= 301 && above[3] - above[2] >= 110, above.join())
  await shot(p, `picker-keyboard-${w}`)
  await p.evaluate(() => { delete visualViewport.height; delete visualViewport.offsetTop; visualViewport.dispatchEvent(new Event('resize')) })
  await field.fill('zzz')
  ok(say('no results says so'), /No saved task matches “zzz”\./.test(await p.getByRole('status').first().innerText()) && (await names(p)).length === 0); await shot(p, `picker-none-${w}`)
  await p.getByRole('button', { name:'Clear search' }).click()
  ok(say('Clear empties the field and keeps it open'), await field.inputValue() === '' && await focused(p) === 'saved-search' && (await names(p)).length === 27)
  await field.fill('workout'); ok(say('an everyday word for the same thing finds it'), (await names(p)).join() === 'Gym', (await names(p)).join())
  await field.fill('tea'); ok(say('a saved repeating task is found once'), (await names(p)).join() === 'Make tea', (await names(p)).join())
  await p.getByRole('button', { name:'Back', exact:true }).click(); await p.waitForTimeout(100)
  ok(say('Back closes the search and the list is where it was'), await field.count() === 0 && Math.abs(await list.evaluate(e => e.scrollTop) - 400) < 3, String(await list.evaluate(e => e.scrollTop)))
  // Folders.
  await p.getByTestId('saved-folder').filter({ hasText:'Out' }).click()
  ok(say('a folder shows only what is in it'), (await names(p)).join() === 'Gym,Morning run')
  await p.getByTestId('saved-search-icon').click(); await field.fill('thaw')
  ok(say('a search stays in the folder, and says what is in others'), (await names(p)).length === 0 && await p.getByRole('button', { name:'1 match in other folders' }).isVisible())
  await field.fill('medication')
  await p.getByRole('button', { name:'1 match in Inbox tasks' }).click()
  ok(say('or in the Inbox, one tap away with the words kept'), (await names(p)).join() === 'Refill medication' && await field.inputValue() === 'medication')
  await p.getByRole('button', { name:'Back', exact:true }).click(); await close(p)

  // Straight to a search of the Inbox.
  await menu(p); await p.getByTestId('inbox-search-open').click(); await p.waitForTimeout(250)
  ok(say('the Inbox search button opens that list ready to type'), await focused(p) === 'saved-search' && await p.getByRole('dialog', { name:'Inbox tasks' }).count() === 1 && (await names(p)).length === 2)
  await field.fill('cafe'); ok(say('accents don’t matter'), (await names(p)).join() === 'Order café filters'); await shot(p, `picker-inbox-${w}`)
  ok(say('opening, browsing and searching changed nothing'), await kept(p) === before)
  // A tap opens the normal editor; a hold shows the ×s and doesn't open it.
  await p.getByTestId('saved-row').first().click()
  ok(say('a result opens the normal editor on that task'), await p.locator('.add-title-input').inputValue() === 'Order café filters')
  await close(p); await p.waitForTimeout(150)
  ok(say('closing it changed nothing'), await kept(p) === before)
  await menu(p); await p.getByTestId('inbox-open').click(); await p.waitForTimeout(200)
  ok(say('and the task is still in the list, once'), (await names(p)).filter(n => n === 'Order café filters').length === 1)
  const row = p.getByTestId('saved-row').filter({ hasText:'Order café filters' }), at = await row.boundingBox()
  await p.mouse.move(at.x + 80, at.y + at.height / 2); await p.mouse.down(); await p.clock.runFor(700); await p.mouse.up(); await p.waitForTimeout(150)
  ok(say('a hold offers × and doesn’t open or remove anything'), await p.getByRole('button', { name:'Remove Order café filters' }).isVisible() && await p.locator('.add-title-input').count() === 0 && await kept(p) === before)
  await p.keyboard.press('Escape'); await p.context().close()
}))
// Motion turned down.
{ const p = await start(390, 844, 'reduce'); await menu(p)
  ok('with motion turned down nothing slides in', await p.locator('.today-fab-pair button').evaluateAll(e => e.every(x => getComputedStyle(x).animationName === 'none'))); await p.context().close() }
ok('no page errors', errors.length === 0, errors.join('\n'))
await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
