// Real-browser test of Bloom noticing you were gone.
//
// The whole point of the feature is the days you *didn't* open anything, so
// there is no way to check it from the pure rule alone: it only works if the
// app actually remembers when it last had you, asks on the way back in, and
// writes the answer into the past rather than onto today. This drives that
// end to end in a real browser — arrive after two days away, tap the line on Today,
// and read back what landed in storage.
//
// Sits alongside browser.test.mjs / dayrail.browser.test.mjs and serves the
// same built app; run them all with `npm run test:browser`.
import { seeLine } from './_offers.mjs'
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
await new Promise(r => server.listen(4178, r))
const URL_ = `http://localhost:4178${BASE}`

const pad = n => String(n).padStart(2, '0')
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const today = new Date()
const dayKey = keyOf(today)
// Two days and a bit ago — clear of any night window, so the stretch qualifies
// under the default rule however the clock happens to sit when this runs.
const awaySince = new Date(today.getTime() - 50 * 3600 * 1000)
const dayGap = Math.round((new Date(dayKey) - new Date(keyOf(awaySince))) / 86400000)
const COMMITMENTS = [
  { id: 'c1', text: 'Stats lecture', date: dayKey, cat: 'school', done: false, time: '10:00', durationMins: 90 },
  { id: 'c2', text: 'Lab write-up', date: dayKey, cat: 'school', done: false, time: '14:30', durationMins: 120 },
]

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const ok = (name, cond, detail = '') => {
  if (cond) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, detail ? '\n        ' + detail : '') }
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const errors = []
// A context that opens with the last check-in `hoursAgo` hours ago,
// with a schedule for the timeline to lay out. The seeding is an init script
// rather than an evaluate-then-reload, because the app writes "I'm here" the
// moment it boots: any presence planted after a first load is simply the
// present again, and the absence under test never existed.
const arriveAfter = async (hoursAgo, rules = null, cs = COMMITMENTS, { openedAgo = hoursAgo, checkins = null, episodes = [] } = {}) => {
  const then = new Date(Date.now() - hoursAgo * 3600 * 1000)
  const logged = checkins || [{ id: 'ci-' + then.getTime().toString(36), date: keyOf(then), ts: then.toISOString(), mood: 3, emotions: [], note: '' }]
  const ctx = await browser.newContext({ viewport: { width: 430, height: 940 } })
  await ctx.addInitScript(({ seen, cs, rules, logged, episodes }) => {
    if (localStorage.getItem('__seeded')) return      // survive a reload untouched
    localStorage.setItem('__seeded', '1')
    localStorage.setItem('vivian_wellness_checkins', JSON.stringify(logged)); localStorage.setItem('vivian_wellness_episodes', JSON.stringify(episodes))
    const rec = { seen, handled: null, handledAt: 0 }
    // Both copies: the local one and the synced mirror. Presence takes the
    // later of the two (an evening spent in the app on a laptop must not read
    // as absence on the phone), so seeding only one proves nothing.
    localStorage.setItem('bloom_presence', JSON.stringify(rec))
    localStorage.setItem('vivian_wellness_presence', JSON.stringify(rec))
    localStorage.setItem('vivian_commitments', JSON.stringify(cs))
    if (rules) localStorage.setItem('vivian_wellness_rules', JSON.stringify(rules))
  }, { seen: Date.now() - openedAgo * 3600 * 1000, cs, rules, logged, episodes })
  const page = await ctx.newPage()
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text()) })
  await page.goto(URL_, { waitUntil: 'networkidle' })
  await page.waitForSelector('.rail-blob', { timeout: 20000 })
  return { ctx, page }
}

console.log('\n— two days without a check-in —')
const { ctx, page } = await arriveAfter(50)
await seeLine(page, 'away-ask', 15000)
const said = (await page.getByTestId('away-ask').locator('p').first().innerText()).trim()
eq('Bloom says how long since the last check-in, and asks', said, `It’s been ${dayGap} days since your last check-in. Want to log how you’ve been?`)
eq('one line, with Log it, Later and Dismiss', await page.getByTestId('away-ask').locator('button').allInnerTexts(), ['Log it', 'Later', 'Dismiss'])

console.log('\n— filling the stretch in —')
ok('the catch-up sheet waits for the tap', await page.locator('.rail-gap').count() === 0)
await page.getByTestId('away-fill').click()
await page.waitForSelector('.rail-gap', { timeout: 5000 })
const spanText = (await page.locator('.rail-gap').innerText()).replace(/\s+/g, ' ').trim()
ok('the sheet states the span before writing anything', /→ now/.test(spanText), spanText)
ok('and says how many days it covers', /3 days/.test(spanText), spanText)
ok('and how long that was, in waking hours', /\d+\s*(d|h)\b.*awake/i.test(spanText), spanText)

// The words for what you were carrying are yours, and they have to be usable
// the moment you need them — not after a detour through a settings screen.
await page.getByRole('button', { name: /name one/ }).click()
await page.locator('.rail-cond-adder input').fill('Depressed')
await page.keyboard.press('Enter')
await page.waitForTimeout(400)
const rows = page.locator('.rail-whenday')
eq('a condition named here is added and picked in one go', await rows.count(), 1)
ok('with your own word on it', /Depressed/.test(await rows.first().innerText()))
ok('and it is in the palette for next time',
  await page.evaluate(() => (JSON.parse(localStorage.getItem('vivian_wellness_effects') || '[]'))
    .some(f => f.name === 'Depressed')))

// A second condition, narrowed to the days it was actually there — the whole
// point of the day chips: "depressed all week, anxious only since yesterday".
await page.getByRole('button', { name: /^Anxious$/ }).click()
await page.waitForTimeout(300)
eq('two conditions, each with their own days', await rows.count(), 2)
const anxiousDays = rows.nth(1).locator('.rail-day')
eq('a condition starts as the whole stretch', await anxiousDays.evaluateAll(b => b.filter(x => x.className.includes('on')).length), 3)
await anxiousDays.first().click()
await page.waitForTimeout(250)
eq('and a day can be taken off it', await anxiousDays.evaluateAll(b => b.filter(x => x.className.includes('on')).length), 2)

await page.locator('.rail-moodpick').first().click()
await page.waitForTimeout(250)
await page.locator('.rail-log').click()
await page.waitForTimeout(900)

const stored = await page.evaluate(() => ({
  all: JSON.parse(localStorage.getItem('vivian_wellness_checkins') || '[]'),
  checkins: JSON.parse(localStorage.getItem('vivian_wellness_checkins') || '[]').filter(c => c.via),
  episodes: JSON.parse(localStorage.getItem('vivian_wellness_episodes') || '[]'),
  presence: JSON.parse(localStorage.getItem('bloom_presence') || '{}'),
  effects: JSON.parse(localStorage.getItem('vivian_wellness_effects') || '[]'),
}))

ok('the check-in from before is untouched', stored.all.length === stored.checkins.length + 1 && stored.all.some(c => !c.via && c.mood === 3))
const days = [...new Set(stored.checkins.map(c => c.date))].sort()
eq('a mood check-in for every day the absence touched', days.length, 3)
ok('the earliest lands on the day you disappeared, not today',
  days[0] === keyOf(awaySince), `${days[0]} vs ${keyOf(awaySince)}`)
ok('and the latest on today', days[days.length - 1] === dayKey, days[days.length - 1])
ok('each covers a stretch of its own day rather than an instant',
  stored.checkins.every(c => c.ts && c.endTs && Date.parse(c.endTs) > Date.parse(c.ts)))
eq('all of them carry the one mood you gave', [...new Set(stored.checkins.map(c => c.mood))], [1])
ok('and are marked as filled in after the fact', stored.checkins.every(c => c.via === 'absence'))

const named = stored.effects.find(f => f.name === 'Depressed')
const mine = stored.episodes.find(e => e.effectId === named.id)
const anxious = stored.episodes.find(e => e.effectId === 'fx-anxious')
eq('one span per condition, not one per day', stored.episodes.length, 2)
ok('the one you named runs the whole stretch',
  Math.abs(Date.parse(mine.start) - awaySince.getTime()) < 120000, mine.start)
ok('while the narrowed one starts a day later, at that day’s own beginning',
  Date.parse(anxious.start) > Date.parse(mine.start) && new Date(anxious.start).getHours() === 0,
  anxious.start)
ok('both are closed, not left running', !!mine.end && !!anxious.end)

const flash = (await page.getByTestId('undo-toast').innerText()).replace(/\s+/g, ' ').trim()
ok('it says what it wrote down, with Undo', /Written down: depressed and anxious across 3 days\..*Undo/i.test(flash), flash)

console.log('\n— and never asked twice —')
ok('the absence is remembered as handled', !!stored.presence.handled, JSON.stringify(stored.presence))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForSelector('.rail-blob', { timeout: 15000 })
await page.waitForTimeout(1200)
eq('so coming back again asks nothing', await (await seeLine(page, 'away-ask')).count(), 0)
ok('while the stretch it wrote is still on the rail',
  (await page.locator('.rail-mood').count()) > 0)

// Only check-ins count. Not opening Bloom says nothing, and neither does a day
// that isn't over.
console.log('\n— when it stays quiet —')
const quiet = async (name, ...how) => {
  const a = await arriveAfter(...how); await a.page.waitForTimeout(1500)
  eq(name, await (await seeLine(a.page, 'away-ask')).count(), 0)
  await a.ctx.close()
}
await quiet('never checked in: no line, however long Bloom was closed', 200, null, COMMITMENTS, { checkins: [] })
await quiet('a check-in earlier today, Bloom not opened for days', 0.02, null, COMMITMENTS, { openedAgo: 100 })
await quiet('a day’s gap isn’t one, even with the old 3-hour setting', 20, { enabled: true, hours: 3, skipSleep: false })
await quiet('a symptom logged an hour ago counts as a check-in', 80, null, COMMITMENTS, { episodes: [{ id: 'ep-x', effectId: 'fx-pain', start: new Date(Date.now() - 3600000).toISOString(), end: null, note: '' }] })
await quiet('switched off', 80, { enabled: false, hours: 8 })

console.log('\n— Later, then Dismiss —')
const counted = await arriveAfter(80, null, COMMITMENTS, { openedAgo: 0.1 })
eq('days without a check-in are asked about even with Bloom open all along', await (await seeLine(counted.page, 'away-ask', 15000)).count(), 1)
await counted.page.getByTestId('away-later').click(); await counted.page.waitForTimeout(500)
eq('Later puts it away', await (await seeLine(counted.page, 'away-ask')).count(), 0)
await counted.page.reload({ waitUntil: 'networkidle' }); await counted.page.waitForTimeout(1200)
eq('and it stays away for now', await (await seeLine(counted.page, 'away-ask')).count(), 0)
// Three hours on, as the next open finds it.
await counted.page.addInitScript(() => { if (localStorage.getItem('__aged')) return; localStorage.setItem('__aged', '1'); for (const k of ['bloom_presence', 'vivian_wellness_presence']) { const p = JSON.parse(localStorage.getItem(k)); if (p) localStorage.setItem(k, JSON.stringify({ ...p, laterAt: p.laterAt - 3 * 3600000 })) } })
await counted.page.reload({ waitUntil: 'networkidle' })
await seeLine(counted.page, 'away-ask', 8000)
eq('then it comes back once, with no second Later', await counted.page.getByTestId('away-ask').locator('button').allInnerTexts(), ['Log it', 'Dismiss'])
await counted.page.getByTestId('away-no').click()
await counted.page.reload({ waitUntil: 'networkidle' }); await counted.page.waitForTimeout(1200)
eq('Dismiss ends it', await (await seeLine(counted.page, 'away-ask')).count(), 0)
eq('and none of that touched a check-in', await counted.page.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_checkins')).length), 1)

// The rule is the "condition" the whole feature hangs on, so it has to be
// changeable — and the change has to actually reach storage, not just the
// screen it was made on.
console.log('\n— setting the rule yourself —')
const rulePage = counted.page
// Widened so the wellness tab is one click on the top bar rather than a trip
// through the phone drawer — the rule, not the navigation, is what's on test.
await rulePage.setViewportSize({ width: 1200, height: 900 })
await rulePage.waitForTimeout(400)
await rulePage.locator('.nav-btn', { hasText: 'Wellness' }).first().click()
await rulePage.waitForTimeout(800)
// The rule sits in the Journal view, under Patterns.
await rulePage.locator('.seg-btn', { hasText: 'Past days' }).first().click()
await rulePage.waitForTimeout(400)
const card = rulePage.locator('.wl-card', { hasText: 'When I go quiet' })
ok('the wellness tab carries the rule', await card.count() > 0)
// Folded to one line until opened.
await card.locator('.wl-rule-head').click()
await rulePage.waitForTimeout(300)
await card.getByRole('button', { name: /48.hours/, exact: true }).click()
await rulePage.waitForTimeout(600)
const savedRule = await rulePage.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_rules') || 'null'))
eq('a longer time is saved', savedRule.hours, 48)
await card.locator('.wl-rule-intro .wl-rule-toggle').click()
await rulePage.waitForTimeout(600)
eq('and turning it off is saved too',
  await rulePage.evaluate(() => JSON.parse(localStorage.getItem('vivian_wellness_rules') || 'null').enabled), false)

// What those days are still holding can be let go of in the same go, and one
// Undo puts all of it back.
console.log('\n— letting go of what was waiting, and Undo —')
const past = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return keyOf(d) }
const hand = await arriveAfter(50, null, [
  { id: 'h0', text: 'Stats lecture', date: dayKey, cat: 'school', done: false, time: '10:00', durationMins: 90 },
  { id: 'h1', text: 'Email advisor', date: past(1), cat: 'school', done: false, time: '09:00', durationMins: 30 },
  { id: 'h2', text: 'Groceries', date: past(1), cat: 'home', done: false, time: '17:00', durationMins: 45 },
  { id: 'h3', text: 'Lab write-up', date: past(2), cat: 'school', done: false, time: '14:00', durationMins: 60 },
  { id: 'h4', text: 'Call mum', date: past(2), cat: 'home', done: true, time: '19:00', durationMins: 20 },
])
await hand.page.waitForTimeout(1200)
await seeLine(hand.page, 'away-ask', 8000); await hand.page.getByTestId('away-fill').click()
await hand.page.waitForSelector('.rail-gap', { timeout: 5000 })

// The pile those days are still holding. Offered, never assumed — and today's
// own task is not part of it.
const letgo = hand.page.locator('.rail-letgo')
ok('it offers to let go of what was waiting', await letgo.count() > 0)
ok('counting only the unfinished, and not today’s',
  /3 things/.test(await letgo.innerText()), (await letgo.innerText()).replace(/\n/g, ' '))

await hand.page.getByRole('button', { name: /name one/ }).click()
await hand.page.locator('.rail-cond-adder input').fill('Depressed')
await hand.page.keyboard.press('Enter')
await hand.page.waitForTimeout(300)
await hand.page.getByRole('button', { name: /What set it off/ }).click()
await hand.page.waitForTimeout(200)
await hand.page.locator('.rail-note').fill('Three nights of no sleep.')
await letgo.click()
await hand.page.waitForTimeout(200)
await hand.page.locator('.rail-log').click()
await hand.page.waitForTimeout(1200)

const after = await hand.page.evaluate(() => ({
  left: JSON.parse(localStorage.getItem('vivian_commitments') || '[]').map(c => c.text).sort(),
  episodes: JSON.parse(localStorage.getItem('vivian_wellness_episodes') || '[]'),
}))
eq('what was waiting on those days is gone', after.left, ['Call mum', 'Stats lecture'])
eq('the streak itself is one span', after.episodes.length, 1)
eq('carrying the answer to what set it off', after.episodes[0].note, 'Three nights of no sleep.')
const handFlash = (await hand.page.getByTestId('undo-toast').innerText()).replace(/\s+/g, ' ').trim()
ok('and it is named as a streak', /a depressed streak across 3 days/i.test(handFlash), handFlash)
ok('…and says what it swept up', /3 things let go of/i.test(handFlash), handFlash)
await hand.page.getByRole('button', { name: 'Undo', exact: true }).click()
await hand.page.waitForTimeout(1200)
const undone = await hand.page.evaluate(() => ({
  left: JSON.parse(localStorage.getItem('vivian_commitments') || '[]').map(c => c.text).sort(),
  written: JSON.parse(localStorage.getItem('vivian_wellness_episodes') || '[]').length + JSON.parse(localStorage.getItem('vivian_wellness_checkins') || '[]').length,
}))
eq('one Undo brings the tasks back and takes the note off', undone, { left: ['Call mum', 'Email advisor', 'Groceries', 'Lab write-up', 'Stats lecture'], written: 1 })
eq('and the line is there to be answered again', await (await seeLine(hand.page, 'away-ask', 3000)).count(), 1)
await hand.ctx.close()

eq('no uncaught errors', errors, [])

await counted.ctx.close()
await ctx.close()
await browser.close()
server.close()
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
