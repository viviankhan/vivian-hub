// A stretch with little logged is noticed beside your own usual, and late ratings don't stand in for sleep. Made-up records.
import assert from 'node:assert/strict'
import { quietSpell, lateRatings, loggedOn } from '../src/lib/quietSpell.js'
import { ratedLate } from '../src/lib/study.js'
import { dayTable, pairsFor } from '../src/lib/scientist.js'
import { areaFacts } from '../src/lib/areaFacts.js'
const today = '2026-06-30', key = (i) => { const d = new Date(2026, 5, 30 - i, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const table = (row, n = 80) => Array.from({ length: n }, (_, k) => ({ date: key(n - 1 - k), ...row(n - 1 - k) }))
const usual = [4, 2, 5, 1, 6, 3, 4], days = (i, a, b) => i <= a && i >= b

// Eight silent days after a talk that went well: seen, with the good mood before it said and not taken as an answer.
const hush = (i) => (days(i, 27, 20) ? { done: i === 24 ? 1 : null } : { done: usual[i % 7], mood: i === 29 ? 5 : null })
const talk = [{ title: 'Spring poster presentation', date: key(29) }, { title: 'Presentation slides', date: key(28) }, { title: 'Groceries', date: key(28) }]
let q = quietSpell(table(hush), { today, events: talk })
assert.deepEqual([q.from, q.to, q.going, q.last.mood, q.event.title, q.event.gap], [key(27), key(20), false, 5, 'Spring poster presentation', 2])
assert.equal(quietSpell(table(hush), { today }).event, null, 'and nothing is made up when nothing was on')
// Still going counts, and it is said as still going.
assert.equal(quietSpell(table(i => (i <= 6 ? {} : { done: usual[i % 7] })), { today }).going, true)
// Not news: ordinary weeks, someone who never logs much, a few days off, before Bloom was in use, or long ago.
assert.equal(quietSpell(table(i => ({ done: usual[i % 7] })), { today }), null)
assert.equal(quietSpell(table(i => ({ done: i % 3 ? null : 1 })), { today }), null)
assert.equal(quietSpell(table(i => (days(i, 20, 17) ? {} : { done: usual[i % 7] })), { today }), null)
assert.equal(quietSpell(table(i => (i > 30 ? {} : { done: usual[i % 7] })), { today }), null)
assert.equal(quietSpell(table(i => (days(i, 80, 70) ? {} : { done: usual[i % 7] }), 120), { today }), null)
assert.equal(quietSpell([], { today }), null)
assert.equal(loggedOn({ done: 2, mood: 1, sore: 1, wrote: 0 }), 4)
// Days that are just uneven hardly ever make one.
{ let seed = 3, found = 0; const r = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
  for (let t = 0; t < 60; t++) if (quietSpell(table(() => ({ done: r() < .35 ? null : Math.ceil(r() * 6) })), { today })) found++
  assert.ok(found <= 5, `${found} of 60`) }

// Late ratings.
const at = (i, h, mood, more = {}) => ({ ts: new Date(2026, 5, 30 - i, h, 5).toISOString(), mood, ...more })
const rows = Array.from({ length: 12 }, (_, i) => [at(i + 1, 14, 3 + i % 2), at(i + 1, 23, 1 + i % 2)]).flat(), late = lateRatings(rows, { today })
assert.deepEqual([late.night, late.day, late.nights, late.days], [1.5, 3.5, 12, 12])
assert.equal(lateRatings(rows.map(c => ({ ...c, mood: 3 })), { today }), null)
assert.equal(lateRatings(rows.map(c => ({ ...c, via: 'absence' })), { today }), null, 'a day filled in later wasn’t rated at night')
assert.deepEqual([at(1, 23, 1), at(1, 2, 1), at(1, 14, 1), at(1, 14, 1, { via: 'late' }), at(1, 0, 1, { via: 'absence' })].map(ratedLate), [true, true, false, true, false])

// Sleep is set beside the day's own ratings; everything else still has all of them.
const t = dayTable({ checkins: rows, today, now: new Date(2026, 5, 30, 12).getTime(), days: 20 }), r = t.find(x => x.date === key(1))
assert.deepEqual([r.mood, r.moodDay], [2, 3])
for (const x of t) { x.bed = 1400; x.away = 60 }
const y = (driver) => pairsFor(t, { driver, outcome: 'mood', lag: 0, cut: null }).find(p => p.date === key(1)).y
assert.deepEqual([y('bed'), y('away')], [3, 2])

// Energy, health and feelings the same: what was logged at 12:30 AM came before that night's sleep.
{ const cs = Array.from({ length: 12 }, (_, i) => [at(i + 1, 14, 4, { energy: 4, energyPicked: true, health: 4 }), at(i + 1, 0, 1, { energy: 1, energyPicked: true, health: 1, emotions: ['regret'] })]).flat()
  const t = dayTable({ checkins: cs, today, now: new Date(2026, 5, 30, 12).getTime(), days: 20 }); for (const x of t) { x.quiet = 400; x.away = 60 }
  const y = (driver, outcome) => pairsFor(t, { driver, outcome, lag: 0, cut: null }).find(p => p.date === key(1)).y
  assert.deepEqual(['energy', 'body', 'feel:regret'].map(k => y('quiet', k)), [4, 4, 0])
  assert.deepEqual(['energy', 'body', 'feel:regret'].map(k => y('away', k)), [2.5, 2.5, 1]) }

// Said on Mind: what was recorded, and no word on how those days felt.
const f = areaFacts({ portrait: { table: table(hush), theories: [], changes: [], strata: { rows: [] }, body: [], values: { rows: [] }, helped: { rows: [] }, mood: null }, today, checkins: rows, events: talk }).mind
const quiet = f.find(x => x.id === 'quiet')
assert.equal(quiet.head, 'You logged much less than usual from Jun 3 to Jun 10.')
assert.equal(quiet.sub, 'Spring poster presentation was 2 days before it. The last mood before it was great.')
assert.deepEqual(quiet.data.two.map(x => x[1]), ['About 1 thing a week', 'About 4 things a day'])
assert.equal(f.find(x => x.id === 'late-mood').head, 'You rate your mood lower after 10 PM.')
// Drawn as the moods they're about, so the blob has that mood's color like the rest of Insights.
assert.deepEqual([quiet.pic, f.find(x => x.id === 'late-mood').pic], [{ kind: 'mood', v: 5, ghost: true }, { kind: 'mood', v: 2 }])
console.log('quietSpell: ok')
