// Goodnight, in the real app (components/Mind.jsx, components/DayCoin.jsx).
//
// Wednesday 10:56 PM, bedtime 11. Bloom shows the day (one thing done, one
// check-in), a line to take to bed, then on "Goodnight" the word and the
// day's coin. The coin moves with the mouse, is kept as the day's badge, and
// is on the calendar. It is not shown twice in a night.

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
await new Promise(r => server.listen(4197, r))
const browser = await chromium.launch()
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS || ''
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {}) }

async function open({ hour = 22, minute = 56, mind = {} } = {}) {
  const ctx = await browser.newContext({ viewport:{ width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: new Date(2026, 11, 9, hour, minute) })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ mind }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
    set('commitments', [
      { id:'c-1', text:'MCAT practice', date:'2026-12-09', time:'19:00', durationMins:60, cat:'', done:true },
      { id:'c-2', text:'Laundry', date:'2026-12-09', time:'20:30', durationMins:30, cat:'', done:false },
    ])
    set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('wellness_checkins', [{ id:'k1', date:'2026-12-09', ts:new Date(t(9, 15)).toISOString(), mood:4 }]); set('wellness_episodes', [])
    // Everything else Bloom might ask about is switched off, so this is only about goodnight.
    set('wellness_mind', { since: t(1, 0), rules: { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }, ...mind })
    const visits = [[t(9, 8, 0), t(9, 8, 30)], [t(9, 21, 0), t(9, 21, 30)]]
    const seen = visits[1][1]
    const presence = { seen, handled: 'gap-' + Math.floor(seen / 60000), handledAt: seen, visits }
    localStorage.setItem('bloom_presence', JSON.stringify(presence)); set('wellness_presence', presence)
  }, { mind })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}
const read = (page, k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)

console.log('\n— four minutes before bed —')
{
  const { ctx, page } = await open()
  const sheet = page.getByTestId('goodnight')
  ok('Bloom brings up the day', await sheet.isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 200)))
  const lines = await page.getByTestId('goodnight-lines').innerText().catch(() => '')
  ok('what was done, by name', /You got MCAT practice done\./.test(lines), lines)
  ok('what was not done is not listed', !/Laundry/.test(lines), lines)
  ok('and the check-in', /took a moment to check in with yourself/.test(lines), lines)
  ok('with a line to take to bed, about that day', /MCAT practice/.test(await page.getByTestId('goodnight-lift').innerText()))
  await shot(page, '1-recap')
  await page.getByTestId('goodnight-go').click()
  await page.clock.runFor(6000); await page.waitForTimeout(300)
  ok('then goodnight', await page.getByTestId('goodnight-word').isVisible())
  const coin = page.locator('[data-testid="goodnight-coin"] .coin')
  ok('and a coin for the day', await coin.isVisible() && (await coin.getAttribute('data-glyph') || '').startsWith('glyph:'), await coin.getAttribute('data-glyph').catch(() => ''))
  const first = await coin.getAttribute('data-glyph')
  ok('kept as the day’s badge', (await read(page, 'wellness_mind'))?.badges?.['2026-12-09']?.glyph === first, JSON.stringify((await read(page, 'wellness_mind'))?.badges))
  const turn = () => coin.locator('.coin-body').evaluate(el => getComputedStyle(el).transform)
  await page.mouse.move(40, 200); await page.clock.runFor(500); await page.waitForTimeout(300)
  const left = await turn()
  await page.mouse.move(350, 200); await page.clock.runFor(500); await page.waitForTimeout(300)
  const right = await turn()
  ok('the coin turns with the mouse', left !== right && left !== 'none', `${left} | ${right}`)
  if (SHOTS) await page.waitForTimeout(5500)   // the fade-in runs on real time
  await shot(page, '2-goodnight')
  // Another symbol: tap it, and that is the day's badge instead.
  const other = page.locator('.gn-pick:not(.on)').first()
  await other.click(); await page.waitForTimeout(300)
  const picked = await coin.getAttribute('data-glyph')
  ok('a different symbol can be chosen', picked !== first && (await read(page, 'wellness_mind'))?.badges?.['2026-12-09']?.glyph === picked, `${first} → ${picked}`)
  await page.getByTestId('goodnight-close').click(); await page.waitForTimeout(300)
  ok('it closes', !(await sheet.isVisible()))
  await page.clock.runFor(120000); await page.waitForTimeout(300)
  ok('and is not said twice in a night', !(await sheet.isVisible()))
  await page.getByRole('button', { name: /calendar/i }).first().click().catch(() => {}); await page.waitForTimeout(600)
  ok('the coin is on the calendar', await page.getByTestId('cal-coin-2026-12-09').isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 160)))
  await shot(page, '3-calendar')
  const cell = page.locator('.cal-cell.has-coin'), info = cell.locator('.cal-info'), cc = page.getByTestId('cal-coin-2026-12-09')
  const op = (l) => l.evaluate(el => getComputedStyle(el).opacity)
  ok('it stands in for the day’s list', (await op(info)) === '0' && (await op(cc)) === '1', `${await op(info)} ${await op(cc)}`)
  const numY = () => cell.locator('.cal-day-num').evaluate(el => el.getBoundingClientRect().top - el.closest('.cal-cell').getBoundingClientRect().top)
  const plainY = await page.locator('.cal-cell:not(.has-coin) .cal-day-num').first().evaluate(el => el.getBoundingClientRect().top - el.closest('.cal-cell').getBoundingClientRect().top)
  ok('without moving the number', Math.abs((await numY()) - plainY) <= 2, `${await numY()} vs ${plainY}`)
  await cell.click(); await page.waitForTimeout(500)
  ok('select the day and the coin gives way to the list', (await op(info)) === '1' && (await op(cc)) === '0', `${await op(info)} ${await op(cc)}`)
  await shot(page, '4-calendar-selected')
  await ctx.close()
}

console.log('\n— the wording, from ChatGPT —')
{
  const b = await open({ mind: { liftLines: { someDone: ['{it}: done. Good.'] } } })
  ok('a line of your own is the one said', (await b.page.getByTestId('goodnight-lift').innerText()) === 'MCAT practice: done. Good.', await b.page.getByTestId('goodnight-lift').innerText().catch(() => ''))
  await b.ctx.close()
  // In settings: copy the question, paste the reply back.
  const c = await open({ hour: 15, minute: 0 })
  await c.ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  const p = c.page
  await p.evaluate(() => localStorage.setItem('bloom_insights_view2', 'state')); await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.waitForTimeout(600)
  await p.getByTestId('mind-card').locator('.mind-card-head').click(); await p.waitForTimeout(300)
  await p.getByTestId('mind-details').click(); await p.waitForTimeout(200)
  await p.getByTestId('mind-settings').click(); await p.waitForTimeout(200)
  await p.getByTestId('ms-night').click(); await p.waitForTimeout(200)
  await p.getByTestId('lift-copy').click(); await p.waitForTimeout(300)
  const copied = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '')
  ok('“Copy the question” puts the question for ChatGPT on the clipboard', /tell me honestly what you think/.test(copied) && /\[someDone\]/.test(copied), copied.slice(0, 80))
  await p.getByTestId('lift-reply').fill('I think they are a bit much.\n\n[someDone]\n{it}, done.\nGood work on {it}.\n[quiet]\nRest.')
  await p.getByTestId('lift-save').click(); await p.waitForTimeout(300)
  ok('pasting its reply keeps the lines, not the opinion', JSON.stringify((await read(p, 'wellness_mind'))?.liftLines) === JSON.stringify({ someDone: ['{it}, done.', 'Good work on {it}.'], quiet: ['Rest.'] }), JSON.stringify((await read(p, 'wellness_mind'))?.liftLines))
  await shot(p, '5-wording')
  await c.ctx.close()
}

console.log('\n— other times —')
{
  const a = await open({ hour: 21, minute: 0 })
  ok('not at nine', !(await a.page.getByTestId('goodnight').isVisible()))
  await a.ctx.close()
  const b = await open({ mind: { rules: { goodnight: false, askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false } } })
  ok('not when switched off', !(await b.page.getByTestId('goodnight').isVisible()))
  await b.ctx.close()
  const c = await open()
  await c.page.getByTestId('goodnight-skip').click(); await c.page.waitForTimeout(300)
  ok('“Not tonight” leaves the day without a coin', !(await c.page.getByTestId('goodnight').isVisible()) && !(await read(c.page, 'wellness_mind'))?.badges?.['2026-12-09'])
  await c.ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
