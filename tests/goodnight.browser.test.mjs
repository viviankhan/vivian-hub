// Goodnight, in the real app (components/Mind.jsx, components/DayCoin.jsx).
//
// Wednesday 10:56 PM, waking at 7:26, so it is 8½ hours before waking. The
// blob on Today thinks "Zzz". Tap the thought: a check-in, then the day (one
// thing done, one check-in), a line to take to bed, then on "Goodnight" the
// words "Sleep tight" and the day's coin. The coin moves with the mouse, is kept as the day's badge, and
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

async function open({ hour = 22, minute = 56, mind = {}, plan = '', reducedMotion = 'no-preference' } = {}) {
  const ctx = await browser.newContext({ viewport:{ width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block', reducedMotion })
  const page = await ctx.newPage()
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: new Date(2026, 11, 9, hour, minute) })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ mind, plan }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
    set('commitments', [
      { id:'c-1', text:'MCAT practice', date:'2026-12-09', time:'19:00', durationMins:60, cat:'', done:true },
      { id:'c-2', text:'Laundry', date:'2026-12-09', time:'20:30', durationMins:30, cat:'', done:false },
    ])
    if (plan) set('commitments', [...JSON.parse(localStorage.getItem('vivian_commitments')), { id:'c-3', text:'Lab', date:'2026-12-10', time:plan, durationMins:60, cat:'', done:false }])
    set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {}); set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('wellness_checkins', [{ id:'k1', date:'2026-12-09', ts:new Date(t(9, 15)).toISOString(), mood:4 }]); set('wellness_episodes', [{ id:'ep1', effectId:'fx-fatigue', start:new Date(t(9, 14)).toISOString(), end:new Date(t(9, 17, 20)).toISOString() }])
    // Everything else Bloom might ask about is switched off, so this is only about goodnight.
    set('wellness_mind', { since: t(1, 0), rules: { wakeTime:'07:26', care:false, askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }, ...mind })
    const visits = [[t(9, 8, 0), t(9, 8, 30)], [t(9, 21, 0), t(9, 21, 30)]]
    const seen = visits[1][1]
    const presence = { seen, handled: 'gap-' + Math.floor(seen / 60000), handledAt: seen, visits }
    localStorage.setItem('bloom_presence', JSON.stringify(presence)); set('wellness_presence', presence)
  }, { mind, plan })
  await page.goto(`http://localhost:4197${BASE}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}
// Tap the blob's thought and skip the check-in, to reach the recap.
const begin = async (page) => { await page.getByTestId('rail-bang').click(); await page.waitForTimeout(200); await page.getByTestId('nudge-skip').click(); await page.waitForTimeout(300) }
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
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab')
  ok('Tab stays inside the check-in', await page.evaluate(() => !!document.activeElement?.closest('[data-testid="nudge-sheet"]')))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok('then Bloom brings up the day (Escape skips the check-in)', await sheet.isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 200)))
  const said = await page.getByTestId('goodnight-lines').innerText().catch(() => '')
  ok('one picture of the day: the check-in where it happened, the body state below', await page.getByTestId('gs-cloud').count() === 1 && await page.getByTestId('gs-state').count() === 1)
  ok('said back plainly, with no scores', /You checked in at 3:00 PM\./.test(said) && /Fatigue was logged for 3h 20m\./.test(said) && !/of 5|average/.test(said), said)
  const done = await page.getByTestId('goodnight-done').innerText().catch(() => '')
  ok('what was finished, by name, and nothing counted against a plan', /You finished MCAT practice\./.test(done) && !/Laundry|planned/.test(done), done)
  ok('a quote to end on, with who said it', /“.+”/.test(await page.getByTestId('goodnight-quote').innerText()) && /(Lorde|hooks|Oliver|Morrison|Woolf),/.test(await page.getByTestId('goodnight-quote').innerText()), await page.getByTestId('goodnight-quote').innerText().catch(() => ''))
  ok('the day behind it can’t be read', Number((await page.locator('.gn-scrim').evaluate(el => getComputedStyle(el).backgroundColor)).match(/[\d.]+\)$/)?.[0].slice(0, -1)) >= 0.9)
  const [go, no] = [await page.getByTestId('goodnight-go').boundingBox(), await page.getByTestId('goodnight-skip').boundingBox()]
  ok('Sleep tight and Not tonight sit side by side', (await page.getByTestId('goodnight-go').innerText()) === 'Sleep tight' && Math.abs(go.y - no.y) < 2 && Math.abs(go.width - no.width) < 4 && go.y + go.height <= 844)
  ok('focus starts inside the sheet', await page.evaluate(() => document.activeElement?.dataset?.testid) === 'goodnight-go')
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  ok('and Tab keeps it there', await page.evaluate(() => !!document.activeElement?.closest('[data-testid="goodnight"]')))
  await shot(page, '1-recap')
  await page.getByTestId('goodnight-go').click(); await page.waitForTimeout(100)
  await shot(page, '12-transition')
  ok('Done is there at once', await page.getByTestId('goodnight-close').isVisible() && (await page.getByTestId('goodnight-close').innerText()) === 'Done' && await page.evaluate(() => document.activeElement?.dataset?.testid) === 'goodnight-close')
  await page.waitForTimeout(1200)
  const coin = page.locator('[data-testid="goodnight-coin"] .coin')
  ok('the coin is up within about a second', Number(await page.getByTestId('goodnight-coin').evaluate(el => getComputedStyle(el).opacity)) > 0.95 && await page.getByTestId('goodnight-word').isVisible())
  ok('MCAT practice has no clear symbol, so it is the moon, in silver', (await coin.getAttribute('data-glyph')) === 'glyph:moon' && (await coin.getAttribute('data-metal')) === 'silver', `${await coin.getAttribute('data-glyph')} ${await coin.getAttribute('data-metal')}`)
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
  ok('“Change symbol” offers others, each called what it is', (await page.locator('.gn-pick').allInnerTexts()).join(',') === 'Moon,Star,Heart,Sun', (await page.locator('.gn-pick').allInnerTexts()).join(','))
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

console.log('\n— the wording, from ChatGPT —')
{
  const b = await open({ mind: { liftLines: { someDone: ['{it}: done. Good.'] } } })
  await begin(b.page)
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
  const OFF = { care:false, askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const a = await open({ hour: 21, minute: 0 })
  ok('not at nine', !(await a.page.getByTestId('rail-bang').isVisible()))
  await a.ctx.close()
  const b = await open({ mind: { rules: { ...OFF, wakeTime: '07:26', goodnight: false } } })
  ok('not when switched off', !(await b.page.getByTestId('rail-bang').isVisible()))
  await b.ctx.close()
  const sch = await open({ mind: { rules: OFF }, plan: '07:00' })
  ok('no time typed, Lab at 7 tomorrow: the schedule is enough', await sch.page.getByTestId('rail-bang').isVisible())
  await sch.ctx.close()
  const early = await open({ hour: 22, minute: 20, mind: { rules: OFF }, plan: '07:00' })
  ok('and not before 10:30', !(await early.page.getByTestId('rail-bang').isVisible()))
  ok('before then it can be started from the blob’s menu', await (async () => {
    await early.page.locator('.rail-blob-btn').click(); await early.page.waitForTimeout(400); await shot(early.page, '6-menu')
    const facts = (await early.page.getByTestId('rail-fact').allInnerTexts()).join(' | ')
    ok('the blob says what the day holds, by name', /Done today: MCAT practice\./.test(facts) && /Still open: Laundry\./.test(facts), facts)
    ok('and a quote, with who said it', /(Lorde|hooks|Oliver|Morrison|Woolf),/.test(await early.page.getByTestId('rail-quote').innerText()))
    ok('not the old line', !/showed up for it/.test(await early.page.locator('.rail-say').innerText()))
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
  ok('Escape on the recap is “Not tonight”: no coin for the day, and the thought is gone', !(await c.page.getByTestId('goodnight').isVisible()) && !(await c.page.getByTestId('rail-bang').isVisible()) && !(await read(c.page, 'wellness_mind'))?.badges?.['2026-12-09'])
  await c.ctx.close()
  const s = await open({ mind: { rules: { ...OFF, wakeTime: '07:26', sleepShortcut: 'Bloom Sleep' } } })
  await begin(s.page)
  await s.page.getByTestId('goodnight-go').click(); await s.page.waitForTimeout(300)
  ok('the words are “Sleep tight”', (await s.page.getByTestId('goodnight-word').innerText()) === 'Sleep tight')
  ok('Done is set to open the Shortcut named in settings', (await s.page.getByTestId('goodnight-close').getAttribute('data-shortcut')) === 'Bloom Sleep')
  await s.ctx.close()
  const r = await open({ reducedMotion: 'reduce' })
  await begin(r.page)
  await r.page.getByTestId('goodnight-go').click(); await r.page.waitForTimeout(400)
  const body = r.page.locator('[data-testid="goodnight-coin"] .coin-body'), tf = () => body.evaluate(el => getComputedStyle(el).transform)
  await r.page.mouse.move(40, 200); await r.page.clock.runFor(500); await r.page.waitForTimeout(300)
  const x = await tf()
  await r.page.mouse.move(350, 600); await r.page.clock.runFor(500); await r.page.waitForTimeout(300)
  ok('with reduced motion the coin stays still under the mouse', x === await tf(), `${x} | ${await tf()}`)
  await r.ctx.close()
}

console.log('\n— the night routine —')
{
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false, goodnight:false }
  // 10:56 PM, the routine on with teeth and a shower; a "Shower" task is on tonight's schedule.
  const r = await open({ mind: { rules: { ...ON, careItems: ['shower', 'teeth'] } } })
  const p = r.page
  await p.evaluate(() => { const k = 'vivian_commitments'; const c = JSON.parse(localStorage.getItem(k)); c.push({ id:'c-sh', text:'Shower', date:'2026-12-09', time:'22:30', durationMins:20, cat:'', done:false }); localStorage.setItem(k, JSON.stringify(c)) })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  ok('no screen takes over', !(await p.locator('.mind-scrim').count()))
  const q = p.getByTestId('care-ask'), peek = p.getByTestId('care-peek')
  ok('the question waits as a small thought, covering nothing', await peek.isVisible() && !(await q.count()) && (await peek.getAttribute('aria-label')) === 'Open routine question: Have you showered yet?')
  // Keyboard: open with Enter, focus lands on the first answer; Escape folds it back and focus returns to the thought.
  await peek.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(200)
  ok('opened from the keyboard, focus is on “Yes”', await q.isVisible() && await p.evaluate(() => document.activeElement?.dataset?.testid) === 'care-yes')
  await p.keyboard.press('Escape'); await p.waitForTimeout(200)
  ok('Escape folds it up and focus goes back to the thought', !(await q.count()) && await p.evaluate(() => document.activeElement?.dataset?.testid) === 'care-peek')
  await peek.click(); await p.waitForTimeout(200)
  await p.getByTestId('care-close').click(); await p.waitForTimeout(200)
  ok('“Close question” folds it up without answering', !(await q.count()) && await peek.isVisible() && !((await read(p, 'wellness_mind'))?.careAsks?.['2026-12-09']))
  await peek.click(); await p.waitForTimeout(200)
  ok('the repeat button says when', (await p.getByTestId('care-later').innerText()).trim() === 'Remind me in 45 min')
  ok('tapped, the blob asks one thing, beside itself', await q.isVisible() && /Have you showered yet\?/.test(await q.innerText()), await q.innerText().catch(() => ''))
  await q.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(p, '7-care-ask')
  await p.getByTestId('care-yes').click(); await p.waitForTimeout(500)
  const c = await read(p, 'commitments')
  ok('a yes ticks the Shower already on the schedule', c.find(x => x.id === 'c-sh')?.done === true || !!(await read(p, 'completions'))?.['c-sh'], JSON.stringify(c.find(x => x.id === 'c-sh')))
  ok('and is kept for the night', (await read(p, 'wellness_mind'))?.care?.['2026-12-09']?.shower?.done === true, JSON.stringify({ care: (await read(p, 'wellness_mind'))?.care, asks: (await read(p, 'wellness_mind'))?.careAsks }))
  ok('the next question does not follow straight away', !(await q.isVisible()) && !(await peek.isVisible()))
  await p.clock.runFor(41 * 60000); await p.waitForTimeout(800)
  ok('forty minutes on, the next one, closed again', await peek.isVisible() && !(await q.count()))
  await peek.click(); await p.waitForTimeout(200)
  ok('and it is about teeth', await q.isVisible() && /brushed your teeth/.test(await q.innerText()), await q.innerText().catch(() => ''))
  await p.getByTestId('care-yes').click(); await p.waitForTimeout(500)
  const c2 = await read(p, 'commitments'), teeth = c2.find(x => /^c-care-teeth-/.test(x.id))
  ok('nothing on the schedule for teeth: it is written in, done, at the time you said', !!teeth && teeth.done === true && teeth.text === 'Brushed teeth' && teeth.time === '23:37', JSON.stringify(teeth))
  await r.ctx.close()
}
{
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 22, minute: 20, mind: { rules: { ...ON, wakeTime: '07:00', careItems: ['teeth', 'face', 'meds'] }, care: { '2026-12-08': { teeth: { done: true, at: new Date(2026, 11, 8, 23).getTime() }, meds: { done: true, at: new Date(2026, 11, 8, 22).getTime() } } } } })
  const p = g.page
  await p.locator('.rail-blob-btn').click({ force: true }); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').click(); await p.waitForTimeout(400)
  ok('starting goodnight: the routine, all on one screen', await p.getByTestId('care-list').isVisible())
  ok('with last night said back', (await p.getByTestId('care-memory').innerText()) === 'Last night you brushed your teeth and took your meds.', await p.getByTestId('care-memory').innerText().catch(() => ''))
  await p.getByTestId('care-teeth').click(); await shot(p, '8-care-list')
  await p.getByTestId('care-save').click(); await p.waitForTimeout(300)
  await p.getByTestId('nudge-skip').click(); await p.waitForTimeout(300)
  const care = await p.getByTestId('goodnight-care').innerText().catch(() => '')
  ok('the recap says what you did tonight, once, and nothing about what you left blank or last night', /^Tonight you brushed your teeth\.$/.test(care.trim()) && !/Last night/.test(await p.getByTestId('goodnight').innerText()), care)
  ok('what you left blank stays blank', !('face' in ((await read(p, 'wellness_mind'))?.care?.['2026-12-09'] || {})), JSON.stringify((await read(p, 'wellness_mind'))?.care?.['2026-12-09']))
  await shot(p, '9-recap-care')
  await g.ctx.close()
}

{
  // Correcting a yes at goodnight: what that yes wrote in goes; what you had ticked yourself stays.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const at = new Date(2026, 11, 9, 21, 30).getTime()
  const g = await open({ hour: 22, minute: 20, mind: { rules: { ...ON, wakeTime: '07:00', careItems: ['teeth', 'shower'] },
    care: { '2026-12-09': { teeth: { done: true, at, via: { kind: 'added', id: 'c-care-teeth-2026-12-09' } }, shower: { done: true, at } } } } })
  const p = g.page
  await p.evaluate(() => { const k = 'vivian_commitments'; const c = JSON.parse(localStorage.getItem(k))
    c.push({ id:'c-care-teeth-2026-12-09', text:'Brushed teeth', date:'2026-12-09', time:'21:30', durationMins:5, cat:'', done:true }, { id:'c-sh', text:'Shower', date:'2026-12-09', time:'21:00', durationMins:20, cat:'', done:true })
    localStorage.setItem(k, JSON.stringify(c)); localStorage.setItem('vivian_last_tab', 'today') })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').click(); await p.waitForTimeout(400)
  await p.getByTestId('care-teeth').click(); await p.getByTestId('care-save').click(); await p.waitForTimeout(500)
  const c = await read(p, 'commitments'), night = (await read(p, 'wellness_mind'))?.care?.['2026-12-09'] || {}
  ok('unticking a yes removes the “Brushed teeth” it wrote in', !c.some(x => x.id === 'c-care-teeth-2026-12-09') && night.teeth?.done === false && !night.teeth?.via, JSON.stringify({ ids: c.map(x => x.id), teeth: night.teeth }))
  ok('and leaves the Shower you ticked yourself', c.find(x => x.id === 'c-sh')?.done === true && night.shower?.done === true, JSON.stringify(c.find(x => x.id === 'c-sh')))
  await g.ctx.close()
}

{
  // Several answers saved at once: two repeating tasks both stay ticked, and a one-off's checklist item is ticked, not duplicated.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 22, minute: 20, mind: { rules: { ...ON, wakeTime: '07:00', careItems: ['teeth', 'face', 'clothes'] } } })
  const p = g.page
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('recurring_tasks_v2', [{ id:'r-teeth', label:'21:00 — Brush teeth', freq:'daily', days:[], startDate:'2026-11-01' }, { id:'r-face', label:'21:10 — Wash face', freq:'daily', days:[], startDate:'2026-11-01' }])
    const c = JSON.parse(localStorage.getItem('vivian_commitments')); c.push({ id:'c-ready', text:'Get ready for tomorrow', date:'2026-12-09', time:'21:30', durationMins:15, cat:'', done:false }); set('commitments', c)
    set('commitment_meta', { 'c-ready': { description:'', subtasks:[{ id:'s1', text:'Set out clothes', done:false }, { id:'s2', text:'Pack bag', done:false }] } })
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').dispatchEvent('click'); await p.waitForTimeout(400)
  for (const id of ['teeth', 'face', 'clothes']) await p.getByTestId('care-' + id).click()
  await p.getByTestId('care-save').click(); await p.waitForTimeout(600)
  await p.getByTestId('nudge-skip').click().catch(() => {}); await p.waitForTimeout(300)
  const head = await p.getByText(/\d+ of \d+ done/).first().innerText().catch(() => '')
  ok('both repeating tasks are ticked at once, on the timeline straight away', /^3 of 5 done$/.test(head.trim()), head)
  const comps = await read(p, 'completions'), meta = await read(p, 'commitment_meta'), cs = await read(p, 'commitments')
  ok('and both are saved', Object.entries(comps || {}).filter(([k, v]) => v && /r-(teeth|face)/.test(k)).length === 2, JSON.stringify(comps))
  ok('a one-off’s “Set out clothes” checklist item is ticked, and nothing extra is added', meta?.['c-ready']?.subtasks?.find(x => x.id === 's1')?.done === true && meta['c-ready'].subtasks.find(x => x.id === 's2')?.done === false && !cs.some(x => /^c-care-clothes-/.test(x.id)), JSON.stringify({ subs: meta?.['c-ready']?.subtasks, ids: cs.map(x => x.id) }))
  await g.ctx.close()
}

for (const [label, tasks, meta, want, not] of [
  ['a morning “Brush teeth” is left alone; tonight’s is ticked',
    [{ id:'c-am', text:'Brush teeth', date:'2026-12-09', time:'08:00', durationMins:5, cat:'', done:false }, { id:'c-pm', text:'Brush teeth', date:'2026-12-09', time:'22:00', durationMins:5, cat:'', done:false }], {}, 'c-pm', 'c-am'],
  ['a “Brush teeth” only ticked by the clock gets your tick',
    [{ id:'c-auto', text:'Brush teeth', date:'2026-12-09', time:'23:00', durationMins:5, cat:'', done:false }], { 'c-auto': { autoComplete: true } }, 'c-auto', null],
]) {
  // Codex: which task a routine yes ticks.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 22, minute: 20, mind: { rules: { ...ON, wakeTime: '07:00', careItems: ['teeth'] } } })
  const p = g.page
  await p.evaluate(([tasks, meta]) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [...JSON.parse(localStorage.getItem('vivian_commitments')), ...tasks]); set('commitment_meta', meta)
    localStorage.setItem('vivian_last_tab', 'today')
  }, [tasks, meta])
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('care-teeth').click()
  await p.getByTestId('care-save').click(); await p.waitForTimeout(600)
  const cs = await read(p, 'commitments'), comps = (await read(p, 'completions')) || {}
  const isDone = (id) => !!(cs.find(x => x.id === id)?.done || comps[id])
  const via = (await read(p, 'wellness_mind'))?.care?.['2026-12-09']?.teeth?.via
  ok(label, isDone(want) && (!not || !isDone(not)) && !cs.some(x => /^c-care-teeth-/.test(x.id)) && via?.id === want, JSON.stringify({ ids: cs.map(x => [x.id, x.done]), comps, via }))
  await g.ctx.close()
}

{
  // Codex: a morning checklist with "Brush teeth" is left alone; tonight's is ticked.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 22, minute: 20, mind: { rules: { ...ON, wakeTime: '07:00', careItems: ['teeth'] } } })
  const p = g.page
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [...JSON.parse(localStorage.getItem('vivian_commitments')),
      { id:'c-am', text:'Morning routine', date:'2026-12-09', time:'08:00', durationMins:15, cat:'', done:false },
      { id:'c-pm', text:'Night routine', date:'2026-12-09', time:'22:00', durationMins:15, cat:'', done:false }])
    set('commitment_meta', { 'c-am': { description:'', subtasks:[{ id:'a1', text:'Brush teeth', done:false }] }, 'c-pm': { description:'', subtasks:[{ id:'p1', text:'Brush teeth', done:false }] } })
    set('recurring_tasks_v2', [{ id:'r-am', label:'07:30 — Wake routine', freq:'daily', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-am': { subtasks:[{ id:'ra', text:'Brush teeth' }] } })
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('care-teeth').click()
  await p.getByTestId('care-save').click(); await p.waitForTimeout(600)
  const meta = await read(p, 'commitment_meta'), comps = (await read(p, 'completions')) || {}
  ok('a morning checklist’s “Brush teeth” is left alone; tonight’s is ticked',
    meta?.['c-pm']?.subtasks?.[0]?.done === true && meta?.['c-am']?.subtasks?.[0]?.done === false && !Object.keys(comps).some(k => k.includes('r-am')),
    JSON.stringify({ am: meta?.['c-am']?.subtasks, pm: meta?.['c-pm']?.subtasks, comps }))
  await g.ctx.close()
}

{
  // Codex: answered at 12:35 AM, a "Brush teeth" task at 12:30 AM (the next date, the same night) is the one ticked.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 24, minute: 35, mind: { rules: { ...ON, wakeTime: '08:00', careItems: ['teeth'] } } })
  const p = g.page
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const c = JSON.parse(localStorage.getItem('vivian_commitments')); c.push({ id:'c-teeth', text:'Brush teeth', date:'2026-12-10', time:'00:30', durationMins:5, cat:'', done:false }); set('commitments', c)
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('care-teeth').click()
  await p.getByTestId('care-save').click(); await p.waitForTimeout(600)
  const cs = await read(p, 'commitments'), comps = await read(p, 'completions')
  const ticked = cs.find(x => x.id === 'c-teeth')?.done || comps?.['c-teeth']
  ok('after midnight, the scheduled “Brush teeth” is ticked, and nothing extra is added', !!ticked && !cs.some(x => /^c-care-teeth-/.test(x.id)), JSON.stringify({ ids: cs.map(x => [x.id, x.done]), comps }))
  await g.ctx.close()
}

{
  // Two answers that land on one task's checklist both stick; an item you had ticked yourself is not claimed by the routine.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 22, minute: 20, mind: { rules: { ...ON, wakeTime: '07:00', careItems: ['teeth', 'face', 'clothes'] } } })
  const p = g.page
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const c = JSON.parse(localStorage.getItem('vivian_commitments')); c.push({ id:'c-eve', text:'Evening', date:'2026-12-09', time:'21:00', durationMins:20, cat:'', done:false }); set('commitments', c)
    set('commitment_meta', { 'c-eve': { description:'', subtasks:[{ id:'e1', text:'Brush teeth', done:false }, { id:'e2', text:'Wash face', done:false }] } })
    set('recurring_tasks_v2', [{ id:'r-night', label:'21:30 — Tomorrow prep', freq:'daily', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-night': { freq:'daily', subtasks:[{ id:'s-cl', text:'Set out clothes' }, { id:'s-bag', text:'Pack bag' }] } })
    set('completions', { '2026-12-09_r-night~s-cl': true })
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').dispatchEvent('click'); await p.waitForTimeout(400)
  for (const id of ['teeth', 'face', 'clothes']) await p.getByTestId('care-' + id).click()
  await p.getByTestId('care-save').click(); await p.waitForTimeout(600)
  const subs = (await read(p, 'commitment_meta'))?.['c-eve']?.subtasks || []
  ok('teeth and face on one checklist, saved together, are both ticked', subs.every(x => x.done === true), JSON.stringify(subs))
  const night = (await read(p, 'wellness_mind'))?.care?.['2026-12-09'] || {}
  ok('clothes you had already ticked is kept as yours, so undoing the answer leaves it', night.clothes?.done === true && !night.clothes?.via && (await read(p, 'completions'))?.['2026-12-09_r-night~s-cl'] === true, JSON.stringify(night.clothes))
  await g.ctx.close()
}

{
  // An untimed "Brush teeth" on the day is the one ticked; nothing new is added.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 22, minute: 20, mind: { rules: { ...ON, wakeTime: '07:00', careItems: ['teeth'] } } })
  const p = g.page
  await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('vivian_commitments')); c.push({ id:'c-bt', text:'Brush teeth', date:'2026-12-09', time:'', durationMins:5, cat:'', done:false }); localStorage.setItem('vivian_commitments', JSON.stringify(c)); localStorage.setItem('vivian_last_tab', 'today') })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('care-teeth').click(); await p.getByTestId('care-save').click(); await p.waitForTimeout(600)
  const cs = await read(p, 'commitments')
  ok('an untimed “Brush teeth” is ticked, and no second one is added', (cs.find(x => x.id === 'c-bt')?.done === true || !!(await read(p, 'completions'))?.['c-bt']) && !cs.some(x => /^c-care-teeth-/.test(x.id)), JSON.stringify(cs.map(x => [x.id, x.done])))
  await g.ctx.close()
}

{
  // Codex: answered at 12:35 AM, a checklist at 12:30 AM (one-off) or 12:20 AM (repeating) on the next date is tonight's.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 24, minute: 35, mind: { rules: { ...ON, wakeTime: '08:00', careItems: ['teeth', 'face'] } } })
  const p = g.page
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const c = JSON.parse(localStorage.getItem('vivian_commitments')); c.push({ id:'c-late', text:'Night routine', date:'2026-12-10', time:'00:30', durationMins:10, cat:'', done:false }); set('commitments', c)
    set('commitment_meta', { 'c-late': { description:'', subtasks:[{ id:'t1', text:'Brush teeth', done:false }] } })
    set('recurring_tasks_v2', [{ id:'r-late', label:'00:20 — Wind down', freq:'daily', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-late': { freq:'daily', subtasks:[{ id:'f', text:'Wash face' }] } })
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').dispatchEvent('click'); await p.waitForTimeout(400)
  for (const id of ['teeth', 'face']) await p.getByTestId('care-' + id).click()
  await p.getByTestId('care-save').click(); await p.waitForTimeout(600)
  const cs = await read(p, 'commitments'), comps = await read(p, 'completions') || {}, meta = await read(p, 'commitment_meta')
  ok('after midnight, the 12:30 AM checklist’s “Brush teeth” is ticked, and nothing extra is added', meta?.['c-late']?.subtasks?.[0]?.done === true && !cs.some(x => /^c-care-teeth-/.test(x.id)), JSON.stringify({ subs: meta?.['c-late']?.subtasks, ids: cs.map(x => x.id) }))
  ok('and the repeating 12:20 AM checklist is ticked on its own date', comps['2026-12-10_r-late~f'] === true && comps['2026-12-10_r-late'] === true && !comps['2026-12-09_r-late~f'] && !cs.some(x => /^c-care-face-/.test(x.id)), JSON.stringify({ comps, ids: cs.map(x => x.id) }))
  await g.ctx.close()
}

{
  // A repeating "Evening routine" whose checklist the routine finishes is ticked too, as on the timeline.
  const ON = { askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false }
  const g = await open({ hour: 22, minute: 20, mind: { rules: { ...ON, wakeTime: '07:00', careItems: ['teeth', 'face'] } } })
  const p = g.page
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('recurring_tasks_v2', [{ id:'r-eve', label:'21:00 — Evening routine', freq:'daily', days:[], startDate:'2026-11-01' }])
    set('recurring_meta', { 'r-eve': { freq:'daily', subtasks:[{ id:'a', text:'Brush teeth' }, { id:'b', text:'Wash face' }, { id:'c', text:'Floss', days:['monday'] }] } })
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.locator('.rail-blob-btn').dispatchEvent('click'); await p.waitForTimeout(400)
  await p.getByTestId('rail-sleep-now').dispatchEvent('click'); await p.waitForTimeout(400)
  for (const id of ['teeth', 'face']) await p.getByTestId('care-' + id).click()
  await p.getByTestId('care-save').click(); await p.waitForTimeout(600)
  const comps = await read(p, 'completions') || {}
  ok('both items on a repeating task, and the task itself, are ticked (Floss is Mondays only)', comps['2026-12-09_r-eve~a'] && comps['2026-12-09_r-eve~b'] && comps['2026-12-09_r-eve'] === true, JSON.stringify(comps))
  await p.getByTestId('nudge-skip').click().catch(() => {}); await p.waitForTimeout(300)
  ok('and the recap counts it as finished', /Evening routine/.test(await p.getByTestId('goodnight-done').innerText().catch(() => '')))
  await g.ctx.close()
}

{
  // Only untimed tasks checked off: nothing to name, so the recap says how many.
  const OFF = { care:false, askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false, wakeTime:'07:26' }
  const g = await open({ mind: { rules: OFF } })
  const p = g.page
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    set('commitments', [{ id:'u1', text:'Call pharmacy', date:'2026-12-09', time:'', durationMins:10, cat:'', done:true }, { id:'u2', text:'Email Dr. Lee', date:'2026-12-09', time:'', durationMins:10, cat:'', done:true }])
    const at = (h) => new Date(2026, 11, 9, h).toISOString()
    set('log', [{ date:'2026-12-09', label:'Call pharmacy', ts: at(10), storageKey:'u1' }, { date:'2026-12-09', label:'Email Dr. Lee', ts: at(11), storageKey:'u2' }])
    localStorage.setItem('vivian_last_tab', 'today')
  })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await begin(p)
  const done = await p.getByTestId('goodnight-done').innerText().catch(() => '')
  ok('untimed tasks checked off: “You checked off 2 items.”', /You checked off 2 items\./.test(done), done)
  await g.ctx.close()
}

console.log('\n— the timeline button —')
{
  // Opened from settings while on Insights, with more done than the recap names: the button takes you to Today.
  const c = await open({ hour: 15, minute: 0 })
  const p = c.page
  await p.evaluate(() => localStorage.setItem('vivian_commitments', JSON.stringify(['Emails', 'Groceries', 'Gym', 'Lunch'].map((n, i) => ({ id: 'd' + i, text: n, date: '2026-12-09', time: `${10 + i}:00`, durationMins: 30, cat: '', done: true })))))
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await p.evaluate(() => localStorage.setItem('bloom_insights_view2', 'state')); await p.locator('.nav-btn', { hasText: 'Insights' }).first().dispatchEvent('click'); await p.waitForTimeout(600)
  await p.getByTestId('mind-card').locator('.mind-card-head').click(); await p.waitForTimeout(300)
  await p.getByTestId('mind-details').click(); await p.waitForTimeout(200)
  await p.getByTestId('mind-settings').click(); await p.waitForTimeout(200)
  await p.getByTestId('ms-night').click(); await p.waitForTimeout(200)
  await p.getByTestId('ms-goodnight-now').click(); await p.waitForTimeout(400)
  if (await p.getByTestId('nudge-skip').isVisible().catch(() => false)) { await p.getByTestId('nudge-skip').click(); await p.waitForTimeout(300) }
  await p.getByTestId('goodnight-timeline').click(); await p.waitForTimeout(600)
  const tab = await p.evaluate(() => localStorage.getItem('vivian_last_tab'))
  ok('“See today’s timeline” closes the recap and opens Today', !(await p.getByTestId('goodnight').count()) && tab === 'today' && await p.locator('.rail-blob-btn').isVisible(), tab)
  await c.ctx.close()
}

console.log('\n— a full day and an empty one —')
{
  const OFF = { care:false, askMissed:false, askCheckins:false, askLate:false, askBody:false, askApps:false, askLateNights:false, morning:false, wakeTime:'07:26' }
  const b = await open({ mind: { rules: OFF } })
  const p = b.page
  await p.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (h, m = 0) => new Date(2026, 11, 9, h, m).toISOString()
    const names = ['IMM 5100: Chapter 14: Allergic Diseases & Hypersensitivity', 'Bloom dev', 'Walk Prince', 'MCAT morning walk', 'Breakfast', 'Anki review', 'Lab meeting', 'Emails', 'Groceries', 'Call Mom', 'Read a paper', 'Gym', 'Lunch', 'Laundry', 'Dishes', 'Plan tomorrow', 'Journal']
    set('commitments', names.map((n, i) => ({ id: 'b' + i, text: n, date: '2026-12-09', time: `${String(7 + Math.floor(i * 0.8)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, durationMins: 30, cat: '', done: true })))
    set('wellness_checkins', Array.from({ length: 11 }, (_, i) => ({ id: 'k' + i, date: '2026-12-09', ts: t(8 + Math.floor(i * 1.3), (i * 17) % 60), mood: 1 + ((i * 3) % 5), health: i % 3 ? null : 3, emotions: i === 0 ? ['anxiety'] : i === 10 ? ['calm'] : [], note: i === 4 ? 'long lab day' : '' })))
    set('wellness_episodes', [
      { id: 'e1', effectId: 'fx-fatigue', start: t(13), end: t(15) }, { id: 'e2', effectId: 'fx-fatigue', start: t(14), end: t(16) },
      { id: 'e3', effectId: 'fx-migraine', start: t(19, 30), end: null },
    ])
  })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  await begin(p)
  ok('eleven check-ins fit in four places, grouped with counts', await p.getByTestId('gs-cloud').count() === 4 && await p.locator('.gs-count').count() >= 1)
  const said = await p.getByTestId('goodnight-lines').innerText()
  ok('the words you logged, morning and evening', /You logged ‘anxiety’ in the morning and ‘calm’ in the evening\./.test(said), said)
  ok('an active state says since when, by its name', /Migraine has been marked active since 7:30 PM\./.test(said), said)
  const sr = await p.locator('.gs-pic .sr-only').innerText()
  ok('a screen reader hears both states drawn', /Migraine has been marked active since 7:30 PM\./.test(sr) && /Fatigue was logged for 3h\./.test(sr), sr)
  const cloud = p.getByTestId('gs-cloud').first()
  ok('each cloud is a labelled button you can reach by keyboard', /check-in/i.test(await cloud.getAttribute('aria-label')) && await cloud.getAttribute('aria-expanded') === 'false' && await cloud.evaluate(el => el.tabIndex >= 0))
  ok('overlapping spans of one state are drawn once', await p.locator('.gs-track').first().locator('.gs-span').count() + await p.locator('.gs-track').nth(1).locator('.gs-span').count() === 2)
  const done = await p.getByTestId('goodnight-done').innerText()
  ok('a busy night names one thing, and the rest is on the timeline', /^You finished IMM 5100: Chapter 14: Allergic Diseases & Hypersensitivity and 16 more\./.test(done) && await p.getByTestId('goodnight-timeline').isVisible(), done)
  const go = await p.getByTestId('goodnight-go').boundingBox()
  ok('the choices stay on screen', go && go.y + go.height <= 844)
  await shot(p, '10-busy')
  await p.getByTestId('gs-see').click(); await p.waitForTimeout(200)
  ok('“See check-ins” lists every one', await p.getByTestId('gs-all').locator('li').count() === 11)
  await b.ctx.close()
  const e = await open({ mind: { rules: OFF } })
  await e.page.evaluate(() => { localStorage.setItem('vivian_wellness_checkins', '[]'); localStorage.setItem('vivian_wellness_episodes', '[]'); localStorage.setItem('vivian_commitments', '[]') })
  await e.page.reload({ waitUntil: 'networkidle' }); await e.page.waitForTimeout(1500)
  await begin(e.page)
  ok('a day with nothing logged says so, with no empty picture', (await e.page.getByTestId('goodnight-lines').innerText()).trim() === 'No mood or body entries today.' && !(await e.page.locator('.gs-pic').count()))
  await shot(e.page, '11-sparse')
  await e.ctx.close()
}

await browser.close(); server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
