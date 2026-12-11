// The evening plan offered on the bus home (lib/eveningPlan.js).
import assert from 'node:assert/strict'
import { learnedSleep, loadLink, doneByDay, planEvening, dayReadings } from '../src/lib/eveningPlan.js'

const day = (n) => { const t = new Date(2026, 10, n, 12); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` }

// Sleep: fine days followed nights of 7h to 8h; short nights came before low days.
const nights = [], checkins = []
const sleeps = [420, 435, 450, 465, 480, 300, 330, 440, 455, 470]
sleeps.forEach((m, i) => {
  nights.push({ date: day(i + 1), sleepMins: m })
  const fine = m >= 420
  checkins.push({ date: day(i + 2), mood: fine ? 4 : 2, energy: fine ? 4 : 2 })
})
const s = learnedSleep({ nights, checkins })
assert.equal(s.fallback, false)
assert.equal(s.nights, 8)
assert.ok(s.mins >= 420 && s.mins <= 450, 'about 7h to 7.5h: ' + s.mins)
assert.equal(learnedSleep({ nights: nights.slice(0, 3), checkins }).fallback, true, 'too few nights: your setting')
assert.equal(learnedSleep({ nights: nights.slice(0, 3), checkins, fallbackHours: 7.5 }).mins, 450)

// Mood and energy readings average across a day.
assert.deepEqual(dayReadings([{ date: 'd', mood: 2, energy: 4 }, { date: 'd', mood: 4 }]).d, { mood: 3, energy: 4 })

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
