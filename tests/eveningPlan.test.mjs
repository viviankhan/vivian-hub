// The evening plan offered on the bus home (lib/eveningPlan.js).
import assert from 'node:assert/strict'
import { learnedSleep, loadLink, doneByDay, planEvening, dayReadings } from '../src/lib/eveningPlan.js'

const day = (n) => { const t = new Date(2026, 10, n, 12); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` }

// Sleep needed: your setting, until better days clearly follow longer nights.
const month = (slept, moodOf) => ({ nights: slept.map((m, i) => ({ date: day(i + 1), sleepMins: m })), checkins: slept.map((m, i) => ({ date: day(i + 2), mood: moodOf(m, i) })) })
const long = [505, 370, 520, 380, 500, 360, 530, 350, 515, 375, 510, 365, 525, 385, 495, 355, 505, 370, 520, 380, 500, 360]
const s = learnedSleep(month(long, m => (m > 450 ? 4 : 2)))
assert.deepEqual([s.fallback, s.mins], [false, 510], 'the middle night before a better day')
assert.deepEqual(learnedSleep({ ...month(long.slice(0, 8), m => (m > 450 ? 4 : 2)), fallbackHours: 7.5 }), { mins: 450, nights: 4, fallback: true }, 'too few nights: your setting')
assert.equal(learnedSleep(month(long, (m, i) => (i % 4 < 2 ? 4 : 2))).fallback, true, 'no difference: your setting')
assert.equal(learnedSleep(month(long, m => (m < 450 ? 4 : 2))).fallback, true, 'short nights before better days never bring it down')
assert.equal(learnedSleep(month(long.map(m => m - 160), m => (m > 290 ? 4 : 2))).mins, 420, 'never under 7 hours')

// Mood and energy readings average across a day.
assert.deepEqual(dayReadings([{ date: 'd', mood: 2, energy: 4 }, { date: 'd', mood: 4 }]).d, { mood: 3, energy: 4 })

// Rated at 12:30 AM, it came before that night's sleep, so it says nothing about how the sleep went.
const half = (n, more) => ({ date: day(n), ts: new Date(2026, 10, n, 0, 30).toISOString(), ...more })
assert.deepEqual(dayReadings([half(5, { mood: 1, energy: 1 }), { date: day(5), ts: new Date(2026, 10, 5, 15).toISOString(), mood: 4, energy: 4 }])[day(5)], { mood: 4, energy: 4 })
const plain = month(long, () => 3), early = long.map((m, i) => half(i + 2, { mood: m > 450 ? 5 : 1 }))
assert.equal(learnedSleep({ nights: plain.nights, checkins: early }).fallback, true, 'only rated before sleeping: your setting')

// Load: the day after a busy day reads lower.
const days = {}, ck = []
for (let i = 1; i <= 12; i++) { const busy = i % 3 === 0; days[day(i)] = busy ? 14 : 6; ck.push({ date: day(i + 1), mood: busy ? 2 : 4, energy: busy ? 2 : 4 }) }
const link = loadLink({ days, checkins: ck })
assert.equal(link.lower, true)
assert.ok(link.busy.mood < link.rest.mood)
const flat = {}; for (let i = 1; i <= 12; i++) flat[day(i)] = 6
assert.equal(loadLink({ days: flat, checkins: ck }), null, 'every day alike: nothing to say')
assert.equal(loadLink({ days: { [day(1)]: 3 }, checkins: ck }), null, 'too few days')

// Done per day, from the records.
assert.deepEqual(doneByDay({ commitments: [{ id: 'a', date: '2026-12-01', done: true }, { id: 'b', date: '2026-12-01' }], todos: { b: true, '2026-12-02_r1': true, '2026-12-02_r2': false } }),
  { '2026-12-01': 2, '2026-12-02': 1 })

// Plan: home at 7:00 PM, bed at 10:30 PM, a 30-minute margin, IMM prep pinned 7:30–8:15.
const p = planEvening({ from: 19 * 60, bedMins: 22 * 60 + 30, margin: 30, walls: [{ mins: 19 * 60 + 30, dur: 45 }],
  items: [{ id: 'walk', dur: 30, mins: 18 * 60 }, { id: 'mcat', dur: 30, mins: 18 * 60 + 30 }, { id: 'dinner', dur: 45, mins: 19 * 60 }, { id: 'read', dur: 60, mins: 20 * 60 }] })
assert.deepEqual(p.keep, [{ id: 'walk', start: 1140 }, { id: 'mcat', start: 1215 }, { id: 'dinner', start: 1245 }])
assert.deepEqual(p.cut, ['read'], 'reading would end past 10:00, so it is offered to move')
assert.equal(p.until, 22 * 60)
console.log('eveningPlan: ok')
