// Bloom paying attention, in the real app (components/Mind.jsx).
//
// Monday 9:00 AM. Bloom was last touched at 3:05 last night, so opening it
// now is "you're up": the morning session is offered first. Then the late
// night is asked about, then the two MCAT sessions that didn't happen. Each
// answer is kept; none is asked twice. The mood picker has no word under any
// cloud, shows every feeling the moment a cloud is picked, and keeps the why
// one tap away. The card on Today carries the read, and your word for a day
// replaces Bloom's guess.

import { openInsights, openView } from './insightsView.mjs'
import { openOffer, offered, openLine, seeLine } from './_offers.mjs'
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
await new Promise(r => server.listen(4193, r))
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let pass = 0, fail = 0
const ok = (n, c, x='') => { if (c) { pass++; console.log('  ok  ', n) } else { fail++; console.log('  FAIL', n, x) } }
const SHOTS = process.env.SHOTS || ''
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {}) }

async function open({ query = '', lateNight = true, justGreeting = false } = {}) {
  const ctx = await browser.newContext({ viewport:{ width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block' })
  const page = await ctx.newPage()
  page.on('pageerror', e => { fail++; console.log('  FAIL page error:', e.message) })
  await page.clock.install({ time: new Date(2026, 11, 7, 9, 0) })
  await page.goto(`http://localhost:4193${BASE}`, { waitUntil:'networkidle' })
  await page.evaluate(({ lateNight, justGreeting }) => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
    set('commitments', []); set('commitment_meta', {}); set('recurring_exceptions', {}); set('completions', {})
    set('recurring_tasks_v2', [{ id: 'r-mcat', label: '07:00 — MCAT practice', days: [], startDate: '2026-12-06' }])
    set('recurring_meta', { 'r-mcat': { freq: 'daily', durationMins: 30 } })
    set('wellness_checkins', []); set('wellness_episodes', [])
    set('wellness_mind', {
      since: t(1, 0), nights: { '2026-12-06': { reasons: ['energy'], rested: 'fine', at: t(7, 8) } },
      ...(justGreeting ? { rules: { morning: true, askCheckins: false, askMissed: false, askLateNights: false, askApps: false, askBody: false, care: false, goodnight: false, mantra: 'I can take the next step.' },
        mornings: { '2026-12-06': { at: t(6, 9), done: true } } } : {}),
    })
    // Include an already-recorded morning visit so the wake time precedes
    // the app's first clock tick, regardless of how long boot takes.
    const visits = lateNight
      ? [[t(6, 23, 30), t(7, 0, 15)], [t(7, 2, 40), t(7, 3, 5)], [t(7, 8, 58), t(7, 8, 59)]]
      : [[t(6, 22, 0), t(6, 22, 30)], [t(7, 8, 58), t(7, 8, 59)]]
    const seen = visits[visits.length - 1][1]
    const presence = { seen, handled: 'gap-' + Math.floor(seen / 60000), handledAt: seen, visits }
    localStorage.setItem('bloom_presence', JSON.stringify(presence))
    set('wellness_presence', presence)
  }, { lateNight, justGreeting })
  await page.goto(`http://localhost:4193${BASE}${query}`, { waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  return { ctx, page }
}
const read = (page, k) => page.evaluate((k) => JSON.parse(localStorage.getItem('vivian_' + k) || 'null'), k)

console.log('\n— you’re up: the morning affirmation —')
{
  const { ctx, page } = await open({ justGreeting: true, lateNight: false })
  const greeting = page.getByTestId('morning-affirmation')
  ok('Bloom shows your own line, word for word', await greeting.isVisible() &&
    await greeting.getByTestId('morning-line').innerText() === 'I can take the next step.')
  ok('the greeting is inline, with no timer, audio, modal, or confirmation step',
    await greeting.getAttribute('role') === null &&
    await page.getByTestId('morning-time').count() === 0 &&
    await page.getByTestId('morning-session').count() === 0 &&
    await greeting.getByRole('button').count() === 2)
  await shot(page, '1-morning-affirmation')
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  ok('it is not shown a second time on reload, even without a dismiss', !(await greeting.isVisible()))
  const saved = await read(page, 'wellness_mind')
  ok('existing session history stays intact, with no new session or check-in',
    saved?.mornings?.['2026-12-06']?.done === true && !saved?.mornings?.['2026-12-07'] &&
    (await read(page, 'wellness_checkins')).length === 0)
  ok('no sideways scroll at phone width', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await ctx.close()
}

console.log('\n— an old notification opens the affirmation once —')
{
  const { ctx, page } = await open({ query: '?morning=1', lateNight: false, justGreeting: true })
  const greeting = page.getByTestId('morning-affirmation')
  ok('the old ?morning=1 link still shows the greeting', await greeting.isVisible() && !new URL(page.url()).searchParams.has('morning'))
  await greeting.getByRole('button', { name: 'Dismiss good morning' }).click()
  ok('the greeting can be dismissed without a record', !(await greeting.isVisible()))
  await page.reload({ waitUntil: 'networkidle' })
  ok('the notification does not reopen on reload', !(await greeting.isVisible()))
  await ctx.close()
}
if (process.env.MORNING_ONLY) {
  await browser.close(); server.close()
  console.log(`Morning affirmation: ${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
}

console.log('\n— the late night, then what was missed —')
{
  const { ctx, page } = await open()
  ok('nothing opens over the day by itself (ChatGPT, comms #56)', !(await page.locator('.mind-scrim').isVisible()))
  ok('one quiet line instead, the morning greeting first', await page.locator('[data-offer]').count() === 1 && await page.getByTestId('morning-affirmation').isVisible(), await page.locator('[data-offer]').allInnerTexts())
  await shot(page, '2-quiet-line')
  ok('the late night waits under Things to check', await offered(page, 'night') && /It looks like you were awake for part of last night\. Want to add a note\?/.test(await page.locator('[data-offer=night]').innerText()), await page.locator('[data-offer]').allInnerTexts())
  // The same after anything that isn't a tap on it.
  const covered = async () => (await page.locator('.mind-scrim').count()) > 0
  const after = {}
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500); after.reload = await covered()
  await page.locator('.nav-btn', { hasText: 'Calendar' }).first().dispatchEvent('click'); await page.waitForTimeout(500); after.tab = await covered()
  await page.locator('.nav-btn', { hasText: 'Today' }).first().dispatchEvent('click'); await page.waitForTimeout(700); after.back = await covered()
  await page.evaluate(() => { window.dispatchEvent(new Event('bloom-day-edits')); window.dispatchEvent(new Event('online')); window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) }); await page.waitForTimeout(700); after.sync = await covered()
  const pill = page.locator('[data-testid="task-pill"]').first()
  if (await pill.count()) { await pill.scrollIntoViewIfNeeded(); const b = await pill.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + 12); await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.move(b.x + b.width / 2, b.y + 60, { steps: 5 }); after.drag = await covered(); await page.mouse.move(b.x + b.width / 2, b.y + 12, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(400); after.dropped = await covered() }
  const focus = page.getByText('Focus Now', { exact: true }).first()
  if (await focus.count()) { await focus.click(); await page.waitForTimeout(900); after.focus = await covered(); await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500) }
  ok('nothing opens after a reload, another tab, a sync, a drag or starting Focus', Object.values(after).every(v => v === false) && 'drag' in after && 'focus' in after, JSON.stringify(after))
  const night = page.getByTestId('night-sheet')
  await openOffer(page, 'night')
  ok('opens the regular check-in with brief context', await night.isVisible() && /Last night/i.test(await night.innerText()) && /3:05 AM/.test(await night.innerText()))
  ok('shows the five clouds and condition picker', await night.locator('.rail-moodpick').count() === 5 && await night.locator('.rail-often button').count() === 4)
  ok('skips the sleep questionnaire', !/What kept you up|How do you feel on that much sleep/.test(await night.innerText()))
  await shot(page, '3-late-night')
  await night.getByTestId('moment-details').click()
  await night.getByTestId('mood-4').click()
  await night.getByTestId('energy-open').click()
  await night.getByTestId('energy-slider').fill('4.2')
  const condition = night.locator('.rail-fxpick').first()
  await condition.click()
  await night.getByRole('button', { name: 'About that time' }).click()
  ok('the same cloud and condition fields are shown for the earlier time', await night.locator('.rail-moodpick').count() === 5 && await night.getByTestId('fx-part').isVisible())
  await night.getByTestId('mood-2').click()
  await night.locator('.rail-fxpick').first().click()
  await night.getByRole('button', { name: 'Right now' }).click()
  ok('the current draft stays selected when switching back', await night.getByTestId('mood-4').getAttribute('aria-pressed') === 'true')
  await night.getByTestId('night-save').click()
  await page.waitForTimeout(400)
  const mind = await read(page, 'wellness_mind')
  const checkins = await read(page, 'wellness_checkins')
  const episodes = await read(page, 'wellness_episodes')
  ok('the late-night prompt is marked answered', !!mind?.answered?.['night:2026-12-06'])
  ok('earlier sleep answers are kept', mind?.nights?.['2026-12-06']?.reasons?.[0] === 'energy')
  ok('the mood and energy are recorded as a late-night check-in', checkins?.some(c => c.via === 'night' && c.mood === 4 && c.energy === 4.2))
  ok('both perspectives are saved with their own time', checkins?.some(c => c.via === 'night' && c.retrospective && c.mood === 2 && new Date(c.ts).getHours() === 3))
  ok('only the current condition is left running', episodes?.length === 2 && episodes.filter(e => e.end === null).length === 1)

  ok('answering one doesn’t open the next', !(await page.locator('.mind-scrim').isVisible()))
  const miss = page.getByTestId('miss-sheet')
  await openOffer(page, 'miss')
  ok('then the MCAT that didn’t happen', await miss.isVisible() && /MCAT practice/.test(await miss.innerText()), await miss.innerText().catch(() => ''))
  ok('both days in one question', /Did these happen\?/.test(await miss.innerText()) && await miss.locator('li').count() === 2, await miss.innerText())
  ok('each one can be answered either way', await miss.getByTestId('did-happen').count() === 2 && await miss.getByTestId('didnt-happen').count() === 2)
  ok('and nothing about mood is asked yet', await miss.locator('.rail-moodpick, [data-testid=fx-part]').count() === 0)
  await miss.getByTestId('did-happen').first().click(); await page.waitForTimeout(500)
  const felt = page.getByTestId('felt-sheet')
  ok('it happened: how it felt is optional', await felt.isVisible() && await felt.getByTestId('felt-skip').isVisible() && await felt.getByTestId('felt-save').count() === 0)
  await felt.getByTestId('felt-skip').click(); await page.waitForTimeout(300)
  ok('that one is ticked off and dropped from the question', /Did MCAT practice happen\?/.test(await miss.innerText()) && Object.values(await read(page, 'completions') || {}).filter(Boolean).length >= 1, (await miss.innerText()) + JSON.stringify(await read(page, 'completions')))
  ok('the one left can be marked as not having happened', /It didn’t happen/.test(await miss.getByTestId('didnt-happen').innerText()))
  if (process.env.SHOT_DIR) await miss.screenshot({ path: process.env.SHOT_DIR + '/miss-sheet.png' })
  await miss.getByTestId('did-happen').click(); await page.waitForTimeout(500)
  ok('no word under any cloud', (await felt.locator('.rail-moodpick span').count()) === 0)
  ok('faces alone, until you ask for more', await felt.locator('input, .mood-grad').count() === 0)
  await felt.getByTestId('moment-details').click()
  ok('a gradient, low to high', await felt.locator('.mood-grad').isVisible() && /low\s*high/i.test(await felt.locator('.mood-grad').innerText()))
  ok('no feelings until a cloud is picked', !(await felt.getByTestId('sub-moods').isVisible()))
  const slider = felt.getByTestId('mood-slider')
  ok('the gradient is a slider', await slider.isVisible())
  await slider.fill('4.4'); await page.waitForTimeout(200)
  ok('sliding picks the nearest cloud', (await felt.getByTestId('mood-4').getAttribute('aria-pressed')) === 'true')
  const w = async (n) => (await felt.getByTestId('mood-' + n).locator('svg').first().boundingBox()).width
  ok('and the clouds either side swell with it', (await w(4)) > (await w(5)) && (await w(5)) > (await w(1)), `${await w(4)} ${await w(5)} ${await w(1)}`)
  await slider.fill('1.7'); await page.waitForTimeout(200)
  await shot(page, '4b-slider')
  await felt.getByTestId('mood-2').click(); await page.waitForTimeout(200)
  ok('tapping a cloud moves the slider to it', (await slider.inputValue()) === '2')
  await slider.fill('2.3'); await page.waitForTimeout(200)
  ok('picking one shows every feeling at once', (await felt.getByTestId('sub-moods').locator('.rail-emo').count()) >= 12)
  ok('the low ones first', (await felt.getByTestId('sub-moods').locator('.rail-emo').first().innerText()).trim() === 'Anxiety')
  ok('and the why button', await felt.getByTestId('mood-why').isVisible())
  await shot(page, '4-missed')
  ok('it is about the event alone, named under the question', /How did it feel\?\s+MCAT practice/.test(await felt.innerText()) && await felt.getByRole('button', { name: 'Right now' }).count() === 0)
  ok('with a cloud picked there is a Save', (await felt.getByTestId('felt-save').innerText()) === 'Save')
  await felt.getByText('Regret', { exact: true }).click()
  await felt.getByTestId('mood-why').click()
  await felt.locator('textarea').fill('slept through it')
  await page.getByTestId('felt-save').click(); await page.waitForTimeout(400)
  const missed = (await read(page, 'wellness_checkins')).filter(c => c.via === 'event')
  ok('the answer is a check-in, with what it was about', missed.length === 1 && missed[0].mood === 2 && missed[0].moodFine === 2.3 && missed[0].note === 'slept through it' && missed[0].about === 'MCAT practice' && missed[0].emotions[0] === 'regret' && missed[0].retrospective === true && missed[0].ts === new Date(2026, 11, 7, 7, 0).toISOString(), JSON.stringify(missed))
  ok('does not add a current mood from the event response', !(await read(page, 'wellness_checkins')).some(c => c.date === '2026-12-07' && !c.retrospective && c.mood === 2))
  ok('nothing left to ask', !(await page.locator('.mind-scrim').isVisible()))
  await page.reload({ waitUntil:'networkidle' }); await page.waitForTimeout(1500)
  await offered(page, 'none')
  const repeated = await page.locator('.mind-scrim, [data-offer=night], [data-offer=miss]').allTextContents()
  ok('and nothing is asked twice', repeated.length === 0, repeated.join(' '))

  console.log('\n— the read —')
  ok('the card is no longer on Today', await page.getByTestId('mind-card').count() === 0)
  await openInsights(page); await openView(page, 'state')
  const card = page.getByTestId('mind-card')
  ok('the card is in Informatics', await card.isVisible(), await page.locator('body').innerText().then(t => t.slice(0, 300)))
  await card.locator('.mind-card-head').click(); await page.waitForTimeout(300)
  ok('opened, it leads with the read in two words', /Running low|Running high|Mixed signals|High and low at once/.test(await page.getByTestId('mind-pick').innerText()), await page.getByTestId('mind-pick').innerText())
  ok('opened, it is the read, the beads and five dots: no tiles, no settings', (await card.locator('.mind-tile').count()) === 0 && (await card.locator('.mind-name-dot').count()) === 5 && !/Not connected|Not arriving|Morning affirmation/.test(await card.innerText()), await card.innerText())
  await shot(page, '5-read-card')
  await page.getByTestId('mind-details').click(); await page.waitForTimeout(200)
  ok('details are one tap away: four numbers at most', (await card.locator('.mind-tile').count()) >= 1 && (await card.locator('.mind-tile').count()) <= 4)
  await page.getByTestId('tile-sleep').click(); await page.waitForTimeout(200)
  ok('it shows last night', /last sign of you awake 3:05 AM \(Bloom\)/.test(await page.getByTestId('mind-night').innerText()), await page.getByTestId('mind-night').innerText())
  ok('and its reasons', (await page.getByTestId('mind-why').locator('span').count()) >= 1, await card.innerText())
  await page.getByTestId('phase-mixed').click(); await page.waitForTimeout(300)
  ok('your word for today replaces the guess', /High and low at once/.test(await page.getByTestId('mind-pick').innerText()) && /your word/.test(await page.getByTestId('mind-pick').innerText()) && (await read(page, 'wellness_mind')).phases['2026-12-07'] === 'mixed', await card.innerText())
  // Bloom's bedtime is only the last thing it saw. Put the real one in.
  await page.getByTestId('night-wrong').click(); await page.waitForTimeout(200)
  ok('“Not right?” offers the two times', await page.getByTestId('fix-bed').isVisible() && await page.getByTestId('fix-wake').isVisible())
  await page.getByTestId('fix-bed').fill('05:00'); await page.getByTestId('fix-wake').fill('11:15')
  await page.getByTestId('fix-save').click(); await page.waitForTimeout(400)
  ok('your times replace what Bloom saw', /asleep 5:00 AM \(you said\) · up 11:15 AM · 6h 15m of sleep/.test(await page.getByTestId('mind-night').innerText()), await page.getByTestId('mind-night').innerText())
  ok('and are kept', (await read(page, 'wellness_mind')).nightFix?.['2026-12-06']?.bed === '05:00', JSON.stringify((await read(page, 'wellness_mind')).nightFix))
  await card.locator('[data-testid="mind-day"][data-date="2026-12-06"]').click(); await page.waitForTimeout(300)
  ok('tapping a day shows that day, with reasons that use your times', /Sunday|Yesterday/.test(await page.getByTestId('mind-pick').innerText()) && /5:00 AM/.test(await page.getByTestId('mind-why').innerHTML()), (await page.getByTestId('mind-pick').innerText()) + ' | ' + await page.getByTestId('mind-why').innerText().catch(() => ''))
  await page.getByTestId('phase-manic').click(); await page.waitForTimeout(300)
  ok('a past day can be given your word too', (await read(page, 'wellness_mind')).phases['2026-12-06'] === 'manic' && (await read(page, 'wellness_mind')).phases['2026-12-07'] === 'mixed')
  await shot(page, '5b-day-picked')
  await card.locator('[data-testid="mind-day"][data-date="2026-12-07"]').click(); await page.waitForTimeout(200)
  await page.getByTestId('tile-sleep').click(); await page.waitForTimeout(200)
  await page.getByTestId('fix-clear').click(); await page.waitForTimeout(400)
  ok('and taken back', /last sign of you awake 3:05 AM/.test(await page.getByTestId('mind-night').innerText()) && !(await read(page, 'wellness_mind')).nightFix?.['2026-12-06'])
  await page.getByTestId('mind-settings').click(); await page.waitForTimeout(200)
  ok('settings open as short groups, nothing long showing', (await page.getByTestId('mind-settings-panel').locator('textarea').count()) === 0 && await page.getByTestId('ms-ask').isVisible())
  await page.getByTestId('ms-morning').click(); await page.waitForTimeout(200)
  ok('the mantra can be changed', /I am grateful to pursue knowledge/.test(await page.getByTestId('mind-settings-panel').locator('textarea').inputValue()))
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  ok('no sideways scroll at phone width', wide <= 0, `${wide}px`)
  await ctx.close()
}

console.log('\n— an ordinary night asks nothing —')
{
  const { ctx, page } = await open({ lateNight: false })
  ok('no late-night question', !(await offered(page, 'night')))
  ok('still asks about the MCAT', await openOffer(page, 'miss') && await page.getByTestId('miss-sheet').isVisible())
  await page.getByTestId('miss-later').click(); await page.waitForTimeout(300)
  ok('"Later" leaves you be', !(await page.locator('.mind-scrim').isVisible()) && !(await offered(page, 'miss')))
  await page.clock.runFor(121 * 60 * 1000); await page.waitForTimeout(600)
  ok('and comes back in two hours, as a line', !(await page.locator('.mind-scrim').isVisible()) && await offered(page, 'miss'))
  await page.locator('[data-offer=miss]').getByTestId('offer-dismiss').click(); await page.waitForTimeout(300)
  ok('"Dismiss" ends it', !(await page.locator('.mind-scrim').isVisible()) && !(await offered(page, 'miss')))

  console.log('\n— the rail’s own mood sheet —')
  await page.click('.rail-blob-btn'); await page.waitForTimeout(400)
  await page.click('[data-testid="log-mood"]'); await page.waitForTimeout(300)
  const sheet = page.locator('.rail-sheet')
  ok('no word under any cloud', (await sheet.locator('.rail-moodpick span').count()) === 0)
  await sheet.getByTestId('moment-details').click()
  ok('a gradient under them', await sheet.locator('.mood-grad').isVisible())
  await sheet.getByTestId('mood-5').click(); await page.waitForTimeout(200)
  ok('every feeling shows at once, the high ones first', (await sheet.getByTestId('sub-moods').locator('.rail-emo').first().innerText()).trim() === 'Excitement')
  ok('with the why button', await sheet.getByTestId('mood-why').isVisible())
  await shot(page, '6-rail-mood')
  await sheet.getByText('Pride', { exact: true }).click()
  await sheet.locator('.rail-log').click(); await page.waitForTimeout(400)
  const cis = await read(page, 'wellness_checkins')
  ok('it logs with the feeling', cis.length === 1 && cis[0].mood === 5 && cis[0].emotions[0] === 'pride', JSON.stringify(cis))
  await ctx.close()
}

console.log('\n— a task a shift took off today can be put back —')
{
  const { ctx, page } = await open({ lateNight: false })
  await page.evaluate(() => localStorage.setItem('vivian_deleted_2026-12-07', JSON.stringify(['r-mcat'])))
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  for (let i = 0; i < 4 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').first().click(); await page.waitForTimeout(300) }
  const hid = await seeLine(page, 'hidden-here')
  ok('it is listed as taken off today, by name', await hid.isVisible() && /1 taken off today/.test(await hid.innerText()) && /MCAT practice/.test(await hid.innerText()), await hid.innerText().catch(() => 'none'))
  ok('and is not on the timeline', (await page.locator('[data-task-row], .task-row, body').first().innerText()).split('MCAT practice').length <= 3)
  await openLine(page, 'hidden-here'); await hid.getByTestId('put-back').click(); await page.waitForTimeout(500)
  ok('Put back returns it to the day', !(await hid.isVisible()) && JSON.parse(await page.evaluate(() => localStorage.getItem('vivian_deleted_2026-12-07'))).length === 0 && /MCAT practice/.test(await page.locator('body').innerText()))
  await ctx.close()
}

console.log('\n— the mood a task sat in shows on the task —')
{
  const { ctx, page } = await open({ lateNight: false })
  await page.evaluate(() => {
    const set = (k, v) => localStorage.setItem('vivian_' + k, JSON.stringify(v))
    const at = (h, m = 0) => new Date(2026, 11, 7, h, m).toISOString()
    set('commitments', [
      { id: 'c-a', text: 'Write the grant', date: '2026-12-07', time: '10:00', durationMins: 90, cat: '', done: false },
      { id: 'c-b', text: 'Lab meeting', date: '2026-12-07', time: '13:00', durationMins: 60, cat: '', done: false },
      { id: 'c-c', text: 'Email', date: '2026-12-07', time: '16:00', durationMins: 60, cat: '', done: false },
      { id: 'c-d', text: 'Dinner', date: '2026-12-07', time: '21:30', durationMins: 45, cat: '', done: false },
    ])
    set('recurring_tasks_v2', []); set('recurring_meta', {})
    set('wellness_checkins', [
      { id: 'ci-1', date: '2026-12-07', mood: 5, moodFine: 4.8, health: 1.4, energy: 3, emotions: [], note: '', photos: [], ts: at(10, 20) },
      { id: 'ci-2', date: '2026-12-07', mood: 3, moodFine: 3, energy: 3, emotions: [], note: '', photos: [], ts: at(13, 20) },
      { id: 'ci-3', date: '2026-12-07', mood: 1, moodFine: 1.3, health: 1.6, energy: 3, emotions: [], note: '', photos: [], ts: at(16, 20) },
    ])
  })
  await page.clock.setFixedTime(new Date(2026, 11, 7, 17, 30))
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500)
  for (let i = 0; i < 5 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').first().click(); await page.waitForTimeout(300) }
  const shapes = await page.$$eval('[data-task-span]', ps => ps.map(p => p.dataset.shape))
  ok('a high that felt unhealthy: a spiky block', shapes[0] === 'spiky', JSON.stringify(shapes))
  ok('in between: the plain pill', shapes[1] === '', JSON.stringify(shapes))
  ok('a low that felt unhealthy: a drippy block', shapes[2] === 'drippy', JSON.stringify(shapes))
  const veils = await page.$$eval('[data-task-span]', ps => ps.map(p => p.querySelector('[data-testid="mood-veil"]')?.style.background || ''))
  ok('no mood tint is laid over any task', veils.every(v => v === '') && await page.locator('[data-testid="band-veil"], [data-testid="row-veil"]').count() === 0, JSON.stringify(veils))
  await page.evaluate(() => document.querySelector('[data-task-row="c-a"]')?.scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(300)
  await shot(page, '8-layers')
  await page.evaluate(() => document.querySelector('[data-task-row="c-c"]')?.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(300)
  await shot(page, '8b-drippy')
  await ctx.close()
}

console.log('\n— what you were listening to —')
{
  const { ctx, page } = await open({ lateNight: false })
  // ListenBrainz, as it answers: newest first, by username alone.
  const uts = (d, h, m = 0) => Math.floor(new Date(2026, 11, d, h, m).getTime() / 1000)
  const tr = (artist, name, d, h, m) => ({ listened_at: uts(d, h, m), track_metadata: { artist_name: artist, track_name: name } })
  let asked = 0, late = false
  await page.route('https://api.listenbrainz.org/**', route => {
    asked++
    const u = new URL(route.request().url())
    const ok = u.pathname === '/1/user/vivtest/listens' && !u.searchParams.get('max_ts')
    route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ payload: { listens: ok ? [
      tr('Charli', 'Speed Drive', 7, 2, 10), tr('Charli', 'Speed Drive', 7, 2, 6), tr('Charli', 'Speed Drive', 7, 1, 58), tr('Mitski', 'Nobody', 7, 8, 30),
      tr('Phoebe', 'Funeral', 6, 23, 0), ...(late ? [tr('Lorde', 'Liability', 7, 3, 0)] : []),
    ].sort((a, b) => b.listened_at - a.listened_at) : [] } }) })
  })
  await page.route('https://itunes.apple.com/**', r => { const q = new URL(r.request().url()).searchParams; r.fulfill({ contentType: 'text/javascript', body: `${q.get('callback')}(${JSON.stringify({ results: [{ artworkUrl100: 'https://covers.test/' + encodeURIComponent(q.get('term')) + '/100x100bb.jpg' }] })})` }) })
  await page.route('https://covers.test/**', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#7a4bd0"/></svg>' }))
  for (let i = 0; i < 4 && await page.locator('.mind-scrim').isVisible(); i++) { await page.locator('.mind-scrim .mind-link').first().click(); await page.waitForTimeout(300) }
  await openInsights(page); await openView(page, 'state')
  await shot(page, '6c-insights-tabs')
  const card = page.getByTestId('mind-card')
  await card.locator('.mind-card-head').click(); await page.waitForTimeout(300)
  await page.getByTestId('mind-details').click(); await page.waitForTimeout(200)
  ok('says it isn’t connected, with a way in', await page.getByTestId('music-connect').isVisible())
  await page.getByTestId('music-connect').click(); await page.waitForTimeout(200)
  ok('the setup points at ListenBrainz', (await page.getByTestId('music-setup').locator('a[href*="listenbrainz.org"]').count()) === 1)
  await page.getByTestId('lb-user').fill('vivtest'); await page.getByTestId('lb-user').blur()
  await page.waitForTimeout(1200)
  ok('it reads your plays from the username alone', asked >= 1 && /Up to date · 5 plays/.test(await page.getByTestId('music-note').innerText()), `${asked} ${await page.getByTestId('music-note').innerText().catch(() => '')}`)
  await page.getByTestId('tile-songs').click(); await page.waitForTimeout(200)
  const music = page.getByTestId('mind-music')
  ok('today’s songs, most played first', /4 songs/.test(await music.innerText()) && /Speed Drive/.test(await music.getByTestId('song-row').first().innerText()) && /×3/.test(await music.getByTestId('song-row').first().innerText()), await music.innerText())
  ok('with the small hours counted', /3 between midnight and 5 AM/.test(await music.innerText()))
  await page.waitForTimeout(3500)
  ok('each with its album cover', await music.getByTestId('song-row').evaluateAll(l => l.length > 1 && l.every(e => e.querySelector('.song-cover img')?.naturalWidth > 0)))
  await music.getByTestId('song-row').first().click(); await page.waitForTimeout(200)
  await music.getByTestId('song-manic').click(); await page.waitForTimeout(400)
  ok('a song can be tied to a state', (await read(page, 'wellness_mind')).songTags?.['charli — speed drive'] === 'manic', JSON.stringify((await read(page, 'wellness_mind')).songTags))
  ok('and then it counts toward the day', /3 manic songs/.test(await page.getByTestId('mind-why').innerHTML()), await page.getByTestId('mind-why').innerText().catch(() => 'no reasons'))
  await shot(page, '7-listening')
  ok('the username is kept with your settings', (await read(page, 'wellness_mind')).listenbrainz?.user === 'vivtest')
  // A song from 3 AM reaches ListenBrainz only now, after the 8:30 one was read.
  late = true
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(1200)
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('bloom_music_cache:listenbrainz:vivtest') || '[]').map(p => p.track))
  ok('a song that reached ListenBrainz late is still filled in', kept.includes('Liability') && kept.length === 6, JSON.stringify(kept))
  await ctx.close()
}

console.log(`\n${pass} passed, ${fail} failed`)
await browser.close(); server.close()
process.exit(fail ? 1 : 0)
