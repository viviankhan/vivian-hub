// Goodnight, in the real app (components/Mind.jsx, components/DayCoin.jsx).
//
// Wednesday 10:56 PM, waking at 7:26, so it is 8½ hours before waking. The
// blob on Today thinks "Zzz". Tap the thought: a check-in, then the day (one
// thing done, one check-in), a line to take to bed, then on "Goodnight" the
// words "Sleep tight" and the day's coin. The coin moves with the mouse, is kept as the day's badge, and
// is on the calendar. It is not shown twice in a night.

import { openInsights, openView } from './insightsView.mjs'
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
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS || ''
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {}) }

async function open({ hour = 22, minute = 56, mind = {}, plan = '', task = 'MCAT practice', reducedMotion = 'no-preference', phone = false } = {}) {
  const ctx = await browser.newContext({ viewport:{ width: 390, height: phone ? 667 : 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block', reducedMotion, isMobile:phone, hasTouch:phone })
  const page = await ctx.newPage()
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: new Date(2026, 11, 9, hour, minute) })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ mind, plan, task }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
    set('commitments', [
      { id:'c-1', text:task, date:'2026-12-09', time:'19:00', durationMins:60, cat:'', done:true },
      { id:'c-2', text:'Laundry', date:'2026-12-09', time:'20:30', durationMins:30, cat:'', done:false },
    ])
    if (plan) set('commitments', [...JSON.parse(localStorage.getItem('vivian_commitments')), { id:'c-3', text:'Lab', date:'2026-12-10', time:plan, durationMins:60, cat:'', done:false }])
    set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('wellness_checkins', [{ id:'k1', date:'2026-12-09', ts:new Date(t(9, 15)).toISOString(), mood:4 }]); set('wellness_episodes', [])
    // Everything else Bloom might ask about is switched off, so this is only about goodnight.
    set('wellness_mind', { since: t(1, 0), rules: { wakeTime:'07:26', askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false, care:false }, ...mind })
    const visits = [[t(9, 8, 0), t(9, 8, 30)], [t(9, 21, 0), t(9, 21, 30)]]
    const seen = visits[1][1]
    const presence = { seen, handled: 'gap-' + Math.floor(seen / 60000), handledAt: seen, visits }
    localStorage.setItem('bloom_presence', JSON.stringify(presence)); set('wellness_presence', presence)
  }, { mind, plan, task })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}
// Tap the blob's thought and skip the check-in, to reach the recap.
const begin = async (page) => { await page.getByTestId('rail-bang').click(); await page.waitForTimeout(200); await page.getByTestId('nudge-skip').click(); await page.waitForTimeout(300) }
// On through the pages to the last one, where Goodnight is.
const toEnd = async (page) => { for (let i = 0; i < 6 && !(await page.getByTestId('goodnight-go').count()); i++) { await page.getByTestId('flow-next').click(); await page.waitForTimeout(120) } }
const coinUp = (page) => page.locator('.fl-page.in [data-testid="goodnight-coin"]').waitFor({ timeout: 9000 }).then(() => page.waitForTimeout(1300))
const read = (page, k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)

console.log('\n— four minutes before bed —')
{
  const { ctx, page } = await open()
  const sheet = page.getByTestId('goodnight'), zzz = page.getByTestId('rail-bang')
  ok('nothing opens by itself', !(await sheet.isVisible()) && !(await page.getByTestId('nudge-sheet').isVisible()))
  ok('the blob thinks “Zzz”', await zzz.isVisible() && (await zzz.innerText()).replace(/\s/g, '') === 'Zzz', await zzz.innerText().catch(() => ''))
  ok('and the thought says what it is for', (await zzz.getAttribute('aria-label')) === 'Bloom wants to go to sleep. Start goodnight.')
  await shot(page, '0-zzz')
  await zzz.click(); await page.waitForTimeout(300)
  ok('tap it: the check-in first', await page.getByTestId('nudge-sheet').isVisible() && !(await sheet.isVisible()))
  await shot(page, '0b-checkin')
  await page.getByTestId('nudge-skip').click(); await page.waitForTimeout(300)
  ok('then Bloom brings up the day', await sheet.isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 200)))
  const lines = await page.getByTestId('goodnight-lines').innerText().catch(() => '')
  ok('what was finished, by name', /You finished MCAT practice\./.test(lines), lines)
  ok('what was not done is not listed', !/Laundry/.test(lines), lines)
  ok('and the check-in, as a plain count', /You checked in once\./.test(lines), lines)
  ok('Not tonight is there from the first page', await page.getByTestId('goodnight-skip').isVisible() && (await page.getByTestId('goodnight-skip').boundingBox()).height >= 44)
  await toEnd(page); await page.waitForTimeout(1200)
  ok('a quote to end on, with who said it', /“.+”/.test(await page.getByTestId('goodnight-quote').innerText()) && /(Lorde|hooks|Oliver|Morrison|Woolf)/.test(await page.getByTestId('goodnight-quote').innerText()), await page.getByTestId('goodnight-quote').innerText().catch(() => ''))
  ok('the day behind it can’t be read', Number((await page.getByTestId('goodnight-scrim').evaluate(el => getComputedStyle(el).opacity))) === 1)
  ok('focus starts inside the sheet', await page.evaluate(() => document.activeElement?.dataset?.testid) === 'goodnight-go')
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  ok('and Tab keeps it there', await page.evaluate(() => !!document.activeElement?.closest('[data-testid="goodnight"]')))
  await shot(page, '1-recap')
  await page.getByTestId('goodnight-go').click(); await page.waitForTimeout(100)
  ok('“Sleep tight” first, with the sky as it is: no sun, and no moon while it is down', await page.getByTestId('goodnight-word').isVisible() && await page.getByTestId('sky').getAttribute('data-look') === 'night' && await page.getByTestId('sky').getAttribute('data-sun') === '' && await page.getByTestId('night-moon').count() === 0)
  ok('Done is there at once', await page.getByTestId('goodnight-close').isVisible() && (await page.getByTestId('goodnight-close').innerText()) === 'Done' && await page.evaluate(() => document.activeElement?.dataset?.testid) === 'goodnight-close')
  await coinUp(page)
  const coin = page.locator('[data-testid="goodnight-coin"] .coin')
  ok('it fades to the coin by itself', Number(await page.getByTestId('goodnight-coin').evaluate(el => getComputedStyle(el).opacity)) > 0.95 && await page.getByTestId('goodnight-word').count() === 0)
  ok('MCAT practice has its own symbol, so that is on the coin', (await coin.getAttribute('data-glyph')) === 'glyph:quiz', await coin.getAttribute('data-glyph'))
  ok('in the day’s own color and pattern', (await coin.getAttribute('data-hue')) !== null && !!(await coin.getAttribute('data-pattern')), `${await coin.getAttribute('data-hue')} ${await coin.getAttribute('data-pattern')}`)
  ok('Laundry is still open, so not the finished-day coin', (await coin.getAttribute('data-full')) === null && (await page.getByTestId('goodnight-full').count()) === 0)
  ok('“Saved to your calendar.”', (await page.getByTestId('goodnight-saved').innerText()) === 'Saved to your calendar.')
  const first = await coin.getAttribute('data-glyph')
  ok('kept as the day’s badge', (await read(page, 'wellness_mind'))?.badges?.['2026-12-09']?.glyph === first, JSON.stringify((await read(page, 'wellness_mind'))?.badges))
  ok('no tilt is asked for where none is needed', (await page.getByTestId('goodnight-tilt').count()) === 0)
  const turn = () => coin.locator('.coin-body').evaluate(el => getComputedStyle(el).transform)
  await page.mouse.move(40, 200); await page.clock.runFor(500); await page.waitForTimeout(300)
  const left = await turn()
  await page.mouse.move(350, 200); await page.clock.runFor(500); await page.waitForTimeout(300)
  const right = await turn()
  ok('the coin turns with the mouse', left !== right && left !== 'none', `${left} | ${right}`)
  await shot(page, '2-goodnight')
  await page.getByTestId('goodnight-change').click(); await page.waitForTimeout(200)
  ok('“Change symbol” offers others, each called what it is', (await page.locator('.gn-pick').allInnerTexts()).join(',') === 'Quiz,Moon,Star,Heart,Sun', (await page.locator('.gn-pick').allInnerTexts()).join(','))
  await page.locator('.gn-pick', { hasText: 'Star' }).click(); await page.waitForTimeout(300)
  const picked = await coin.getAttribute('data-glyph')
  ok('pick one and that is the day’s badge', picked === 'glyph:star' && (await read(page, 'wellness_mind'))?.badges?.['2026-12-09']?.glyph === picked, `${first} → ${picked}`)
  await shot(page, '2b-symbols')
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok('Escape closes it', !(await sheet.isVisible()))
  await page.clock.runFor(120000); await page.waitForTimeout(300)
  ok('and it is not said twice in a night', !(await sheet.isVisible()) && !(await zzz.isVisible()))
  await page.getByRole('button', { name: /calendar/i }).first().click().catch(() => {}); await page.waitForTimeout(600)
  ok('the coin is on the calendar', await page.getByTestId('cal-coin-2026-12-09').isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 160)))
  await shot(page, '3-calendar')
  const cell = page.locator('.cal-cell.has-coin'), info = cell.locator('.cal-info'), cc = page.getByTestId('cal-coin-2026-12-09')
  const op = (l) => l.evaluate(el => getComputedStyle(el).opacity)
  ok('it stands in for the day’s list', (await op(info)) === '0' && (await op(cc)) === '1', `${await op(info)} ${await op(cc)}`)
  const numY = () => cell.locator('.cal-day-num').evaluate(el => el.getBoundingClientRect().top - el.closest('.cal-cell').getBoundingClientRect().top)
  const plainY = await page.locator('.cal-cell:not(.has-coin) .cal-day-num').first().evaluate(el => el.getBoundingClientRect().top - el.closest('.cal-cell').getBoundingClientRect().top)
  ok('without moving the number', Math.abs((await numY()) - plainY) <= 2, `${await numY()} vs ${plainY}`)
  await cell.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(500)
  ok('Enter on the day and the coin gives way to the list', (await op(info)) === '1' && (await op(cc)) === '0', `${await op(info)} ${await op(cc)}`)
  await shot(page, '4-calendar-selected')
  await ctx.close()
}

console.log('\n— a task with no symbol of its own —')
{
  const { ctx, page } = await open({ task: 'Odds and ends' })
  await begin(page); await toEnd(page)
  await page.getByTestId('goodnight-go').click(); await coinUp(page)
  const glyph = await page.locator('[data-testid="goodnight-coin"] .coin').getAttribute('data-glyph')
  ok('it has no clear symbol, so it is the moon', glyph === 'glyph:moon', glyph)
  await page.getByTestId('goodnight-change').click(); await page.waitForTimeout(200)
  const names = (await page.locator('.gn-pick').allInnerTexts()).join(',')
  ok('and “Change symbol” offers only the usual four', names === 'Moon,Star,Heart,Sun', names)
  await ctx.close()
}

console.log('\n— the wording, from ChatGPT —')
{
  const b = await open({ mind: { liftLines: { someDone: ['{it}: done. Good.'] } } })
  await begin(b.page); await toEnd(b.page)
  ok('a line of your own is the one said', (await b.page.getByTestId('goodnight-lift').innerText()) === 'MCAT practice: done. Good.', await b.page.getByTestId('goodnight-lift').innerText().catch(() => ''))
  await b.ctx.close()
  // In settings: copy the question, paste the reply back.
  const c = await open({ hour: 15, minute: 0 })
  await c.ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
  const p = c.page
  await openInsights(p); await openView(p, 'state')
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
  const OFF = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false, care:false }
  const a = await open({ hour: 21, minute: 0 })
  ok('not at nine', !(await a.page.getByTestId('rail-bang').isVisible()))
  await a.ctx.close()
  const b = await open({ mind: { rules: { ...OFF, wakeTime: '07:26', goodnight: false } } })
  ok('not when switched off', !(await b.page.getByTestId('rail-bang').isVisible()))
  await b.ctx.close()
  const sch = await open({ mind: { rules: OFF }, plan: '07:00' })
  ok('no time typed, Lab at 7 tomorrow: the schedule is enough', await sch.page.getByTestId('rail-bang').isVisible())
  await sch.ctx.close()
  // Lab at 7, an hour to get ready, 8½ hours before that: 9:30.
  const early = await open({ hour: 21, minute: 20, mind: { rules: OFF }, plan: '07:00' })
  ok('and not before 9:30', !(await early.page.getByTestId('rail-bang').isVisible()))
  ok('before then it can be started from the blob’s menu', await (async () => {
    await early.page.locator('.rail-blob-btn').click(); await early.page.waitForTimeout(400); await shot(early.page, '6-menu')
    ok('its menu is buttons only', (await early.page.locator('.rail-overlay').innerText()).replace(/\s+/g, ' ').trim() === 'mood sleep food', await early.page.locator('.rail-overlay').innerText())
    await early.page.getByTestId('rail-sleep-now').click(); await early.page.waitForTimeout(300)
    return early.page.getByTestId('nudge-sheet').isVisible()
  })())
  await early.ctx.close()
  const u = await open({ mind: { rules: OFF } })
  ok('an empty morning and no time typed: nothing', !(await u.page.getByTestId('rail-bang').isVisible()))
  await u.ctx.close()
  const c = await open()
  await begin(c.page)
  await c.page.keyboard.press('Escape'); await c.page.waitForTimeout(300)
  ok('Escape closes without saving, keeping the sleep thought available', !(await c.page.getByTestId('goodnight').isVisible()) && (await c.page.getByTestId('rail-bang').isVisible()) && !(await read(c.page, 'wellness_mind'))?.badges?.['2026-12-09'] && !(await read(c.page, 'wellness_mind'))?.answered?.['goodnight:2026-12-09'])
  await begin(c.page)
  await c.page.getByTestId('goodnight-skip').click()
  ok('Not tonight still dismisses the thought for tonight without giving a coin', !(await c.page.getByTestId('rail-bang').isVisible()) && !(await read(c.page, 'wellness_mind'))?.badges?.['2026-12-09'])
  await c.ctx.close()
  const s = await open({ mind: { rules: { ...OFF, wakeTime: '07:26', sleepShortcut: 'Bloom Sleep' } } })
  await begin(s.page); await toEnd(s.page)
  await s.page.getByTestId('goodnight-go').click(); await s.page.waitForTimeout(300)
  ok('the words are “Sleep tight”', (await s.page.getByTestId('goodnight-word').innerText()) === 'Sleep tight')
  ok('Done is set to open the Shortcut named in settings', (await s.page.getByTestId('goodnight-close').getAttribute('data-shortcut')) === 'Bloom Sleep')
  await s.ctx.close()
  const al = await open({ mind: { rules: { ...OFF, wakeTime: '07:26', sleepShortcut: 'Bloom Sleep', alarmShortcut: 'Bloom Alarm' } } })
  await begin(al.page); await toEnd(al.page)
  await al.page.getByTestId('goodnight-go').click(); await al.page.waitForTimeout(300)
  const close = al.page.getByTestId('goodnight-close')
  ok('with an alarm Shortcut named, Done opens it with the wake time', (await close.getAttribute('data-shortcut')) === 'Bloom Alarm' && (await close.getAttribute('data-alarm')) === '7:26 AM', `${await close.getAttribute('data-shortcut')} ${await close.getAttribute('data-alarm')}`)
  ok('the wake time is kept for the alarm link', (await read(al.page, 'wake_alarm'))?.label === '7:26 AM', JSON.stringify(await read(al.page, 'wake_alarm')))
  await al.ctx.close()
  const r = await open({ reducedMotion: 'reduce' })
  await begin(r.page); await toEnd(r.page)
  await r.page.getByTestId('goodnight-go').click(); await r.page.waitForTimeout(400)
  const body = r.page.locator('[data-testid="goodnight-coin"] .coin-body'), tf = () => body.evaluate(el => getComputedStyle(el).transform)
  await r.page.mouse.move(40, 200); await r.page.clock.runFor(500); await r.page.waitForTimeout(300)
  const x = await tf()
  await r.page.mouse.move(350, 600); await r.page.clock.runFor(500); await r.page.waitForTimeout(300)
  ok('with reduced motion the coin stays still under the mouse', x === await tf(), `${x} | ${await tf()}`)
  await r.ctx.close()
}

console.log('\n— tap Close from every bedtime step on a short phone screen —')
{
  const {ctx, page} = await open({ phone:true, mind:{ rules:{
    wakeTime:'07:26', sleepShortcut:'Bloom Sleep', askMissed:false, askCheckins:false,
    askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false, care:false,
  } } })
  const icon = page.getByTestId('rail-bang'), close = page.getByRole('button', {name:'Close bedtime'})
  const bedtime = page.getByTestId('goodnight'), checkin = page.getByTestId('nudge-sheet')
  const snapshot = async () => ({ mind:await read(page, 'wellness_mind'), checkins:await read(page, 'wellness_checkins') })
  const before = await snapshot()
  await icon.tap()
  ok('tapping Zzz offers a 44px Close target before filling in the check-in',
    await checkin.isVisible() && (await close.boundingBox())?.height >= 44)
  // A keyboard can shrink the visible viewport without changing the CSS vh.
  await page.evaluate(() => {
    Object.defineProperties(window.visualViewport, { height:{ configurable:true, value:310 }, offsetTop:{ configurable:true, value:48 } })
    window.visualViewport.dispatchEvent(new Event('resize'))
  })
  await page.waitForFunction(() => document.querySelector('.sleep-check-in')?.closest('.mind-scrim')?.style.height === '310px')
  const bounds = await close.boundingBox()
  ok('Close stays on-screen when the visual viewport shrinks for a keyboard',
    !!bounds && bounds.y >= 48 && bounds.y + bounds.height <= 358)
  if (await close.isVisible()) await close.tap()
  await page.evaluate(() => {
    delete window.visualViewport.height
    delete window.visualViewport.offsetTop
    window.visualViewport.dispatchEvent(new Event('resize'))
  })
  ok('Close at the check-in returns to the Timeline and changes no records',
    !(await checkin.isVisible()) && !(await bedtime.isVisible()) && await icon.isVisible() && JSON.stringify(await snapshot()) === JSON.stringify(before))
  if (await icon.isVisible()) {
    await icon.tap()
    await page.getByTestId('nudge-skip').tap()
    await close.tap()
    ok('Close at the recap preserves the choice to reopen tonight (unlike Not tonight)',
      !(await bedtime.isVisible()) && await icon.isVisible() && JSON.stringify(await snapshot()) === JSON.stringify(before))
    await icon.tap()
    await page.getByTestId('nudge-skip').tap()
    await toEnd(page)
    await page.getByTestId('goodnight-go').tap()
    const after = await snapshot()
    ok('Sleep tight still has a separate Done action for the Shortcut',
      (await page.getByTestId('goodnight-close').getAttribute('data-shortcut')) === 'Bloom Sleep')
    await close.tap()
    const left = await snapshot(), woke = left.mind.answered['awake:2026-12-09']; delete left.mind.answered['awake:2026-12-09']
    ok('Close leaves Sleep tight for the Timeline, writing only that you’re still up',
      !(await bedtime.isVisible()) && !(await page.getByTestId('sleep-mode').isVisible()) && page.url().startsWith('http://localhost:4197/') && woke > 0 && JSON.stringify(left) === JSON.stringify(after))
  }
  await ctx.close()
}

console.log('\n— sleep mode —')
{
  const { ctx, page } = await open(), sky = page.getByTestId('sleep-mode'), out = page.getByTestId('sleep-wake')
  await begin(page); await toEnd(page)
  await page.getByTestId('goodnight-go').click(); await coinUp(page)
  await page.getByTestId('goodnight-close').click(); await page.waitForTimeout(600)
  ok('Done leaves only the sky, and the way out', await sky.isVisible() && (await sky.innerText()) === 'Open Bloom' && !(await page.getByTestId('goodnight').isVisible()))
  ok('nothing is on top of it, and the day doesn’t show through', await page.evaluate(() => [[195, 30], [195, 400], [30, 820], [360, 820]].every(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-testid="sleep-mode"]'))) && await sky.evaluate(el => getComputedStyle(el).opacity) === '1')
  const camp = page.getByTestId('campfire')
  ok('over a campfire, with December around it', await camp.getAttribute('data-season') === 'winter' && await camp.locator('canvas').first().evaluate(c => { const d = c.getContext('2d').getImageData(c.width / 2 - 20, c.height * .6, 40, 40).data; return d.some((v, i) => i % 4 === 0 && v > 180) }))
  await shot(page, '7-sleep')
  await page.clock.runFor(7000); await page.waitForTimeout(2200)
  ok('then the way out fades', (await out.evaluate(el => getComputedStyle(el).opacity)) === '0' && (await out.evaluate(el => getComputedStyle(el).pointerEvents)) === 'none')
  await page.waitForTimeout(SHOTS ? 7000 : 0); await shot(page, '7b-sleep-dim')
  await page.clock.setFixedTime(new Date(2026, 11, 10, 3, 0)); await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  ok('opened at 3 AM, it’s still the sky', await sky.isVisible())
  await page.clock.setFixedTime(new Date(2026, 11, 10, 7, 30)); await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  ok('gone once it’s time to wake', !(await sky.isVisible()))
  await page.clock.setFixedTime(new Date(2026, 11, 10, 3, 0)); await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  await sky.click({ position: { x: 195, y: 300 } }); await out.click(); await page.waitForTimeout(400)
  const today = !(await sky.isVisible())
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  ok('“Open Bloom” goes to Today and stays there', today && !(await sky.isVisible()))
  await ctx.close()
  const off = await open({ mind: { rules: { wakeTime:'07:26', parts:{ night:{ sleep:false } }, askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false, care:false } } })
  await begin(off.page); await toEnd(off.page); await off.page.getByTestId('goodnight-go').click(); await coinUp(off.page)
  await off.page.getByTestId('goodnight-close').click(); await off.page.waitForTimeout(400)
  ok('taken out in settings, Done goes back to Today', !(await off.page.getByTestId('sleep-mode').isVisible()) && !(await off.page.getByTestId('goodnight').isVisible()))
  await off.ctx.close()
}

console.log('\n— the day, round the fire —')
{
  const day = { badges: { '2026-12-08': { glyph:'glyph:moon', metal:'gold', at: 1 } }, outfits: { '2026-12-09': { items:['w1a', 'boots'] } }, wardrobe: { w1a: { kind:'sweater', color:'#3f7a5a', name:'Green sweater', at: 1 } } }
  const { ctx, page } = await open({ mind: day }), sky = page.getByTestId('sleep-mode'), pets = page.getByTestId('camp-pet')
  await page.evaluate(() => localStorage.setItem('vivian_wellness_checkins', JSON.stringify([
    { id:'k0', date:'2026-12-08', ts:new Date(2026, 11, 8, 15).toISOString(), mood:1, emotions:['anger'] }, { id:'k1', date:'2026-12-09', ts:new Date(2026, 11, 9, 15).toISOString(), mood:4, emotions:['gratitude', 'anxiety'] }])))
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  await begin(page); await toEnd(page); await page.getByTestId('goodnight-go').click(); await coinUp(page)
  await page.getByTestId('goodnight-close').click(); await sky.waitFor()
  ok('today’s clothes are folded on the log', await page.getByTestId('camp-clothes').getAttribute('data-ids') === 'w1a boots')
  ok('today’s medal hangs beside them', await page.getByTestId('camp-medal').locator('.coin').count() === 1)
  ok('today’s moods are the clouds, and not yesterday’s', (await pets.evaluateAll(e => e.map(x => x.dataset.id))).sort().join() === 'anxiety,gratitude,mood:4', await pets.evaluateAll(e => e.map(x => x.dataset.id).join()))
  await page.clock.runFor(3000); await shot(page, '7c-camp')
  ok('the board has the medal from the day before, and not tonight’s', await page.getByTestId('camp-board').locator('.coin').count() === 1)
  const horn = page.getByTestId('sleep-sound'), playing = () => page.evaluate(() => window.__made)
  await page.evaluate(() => { window.__made = 0; const s = AudioBufferSourceNode.prototype, start = s.start, stop = s.stop; s.start = function (...a) { window.__made++; return start.apply(this, a) }; s.stop = function (...a) { window.__made--; return stop.apply(this, a) } })
  ok('the fire is silent until you turn its sound on', await horn.getAttribute('aria-pressed') === 'false' && await playing() === 0)
  const starts = () => (async () => { for (let i = 0; i < 40 && await playing() !== 1; i++) await page.waitForTimeout(100) })()
  await horn.click(); await starts(); await shot(page, '7d-sound'); ok('then it plays, and stays on', await horn.getAttribute('aria-pressed') === 'true' && await playing() === 1 && await page.evaluate(() => localStorage.getItem('bloom_fire_sound')) === 'on')
  await sky.click({ position: { x: 195, y: 300 } }); ok('another tap doesn’t start a second one', await playing() === 1)
  await horn.click(); ok('and off again', await playing() === 0 && await page.evaluate(() => localStorage.getItem('bloom_fire_sound')) === 'off')
  await horn.click(); await starts(); await page.getByTestId('camp-board').click(); const big = page.getByTestId('camp-board-big')
  ok('tap it to see it large, tap again to put it back', await big.isVisible() && (await big.click(), !(await big.isVisible())) && await sky.isVisible())
  await page.getByTestId('sleep-wake').click(); await sky.waitFor({ state:'detached' }); ok('leaving stops the sound', await playing() === 0)
  await page.locator('.rail-blob-btn').click(); await page.waitForTimeout(500); await shot(page, '7e-menu'); await page.getByTestId('rail-fire').click()
  ok('the blob takes you back to it at night', await sky.isVisible()); await page.getByTestId('sleep-wake').click(); await sky.waitFor({ state:'detached' })
  await page.clock.setFixedTime(new Date(2026, 11, 10, 13, 0)); await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  await page.locator('.rail-blob-btn').click(); await page.waitForTimeout(300); ok('and by day it isn’t there', await page.getByTestId('log-mood').isVisible() && !(await page.getByTestId('rail-fire').count()))
  await ctx.close()
  const eve = await open({ mind: { rules: { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false, care:false } }, plan: '07:00' })
  await eve.page.locator('.rail-blob-btn').evaluate(b => { b.scrollIntoView({ block:'center' }); b.click() }); await eve.page.waitForTimeout(500); await shot(eve.page, '7f-four')
  ok('past bedtime, before goodnight, it’s there beside sleep', await eve.page.getByTestId('rail-fire').isVisible() && await eve.page.getByTestId('rail-sleep-now').isVisible())
  await eve.ctx.close()
  const none = await open({ reducedMotion:'reduce', mind: { answered: { 'asleep:2026-12-09': new Date(2026, 11, 9, 22, 50).getTime() } } })
  await none.page.getByTestId('sleep-mode').waitFor()
  ok('nothing is made up: no clothes, medal or board when there are none', !(await none.page.getByTestId('camp-clothes').count()) && !(await none.page.getByTestId('camp-medal').count()) && !(await none.page.getByTestId('camp-board').count()))
  const at = () => none.page.getByTestId('camp-pet').first().evaluate(e => e.style.transform), a = await at(); await none.page.clock.runFor(4000)
  ok('with reduced motion the clouds keep still', a && a === await at())
  await none.ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
