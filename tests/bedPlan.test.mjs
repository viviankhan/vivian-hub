// Why tonight's bedtime is when it is (src/lib/bedPlan.js).
import assert from 'node:assert/strict'
import { mornings, bedPlan, overlaps, MORNINGS_NEEDED } from '../src/lib/bedPlan.js'

const at = (day, h, m = 0) => new Date(2026, 11, day, h, m).getTime()
const MIN = 60000

// ── Your mornings ──
// Woke at 7:00, left home 50 min later, at the lab 20 min after that.
const nights = [], stops = []
for (const d of [3, 4, 5, 6]) {
  nights.push({ date: `2026-12-0${d - 1}`, wakeMs: at(d, 7) })
  stops.push({ name: 'Home', start: at(d - 1, 18), end: at(d, 7, 50) })
  stops.push({ name: 'Lab', start: at(d, 8, 10), end: at(d, 17) })
}
const m = mornings({ nights, stops })
assert.deepEqual(m.ready, { mins: 50, n: 4 }, 'leaves about 50 min after waking')
assert.deepEqual(m.travel, { mins: 20, n: 4 }, 'and gets somewhere about 20 min later')
assert.deepEqual(mornings({ nights: nights.slice(0, MORNINGS_NEEDED - 1), stops }), { ready: null, travel: null }, 'too few mornings: nothing used')
assert.deepEqual(mornings({ nights: [{ wakeMs: at(3, 7) }], stops: [] }), { ready: null, travel: null }, 'no places: nothing')

// ── Tonight's plan (the night that ends Dec 9) ──
const coffee = { title: 'Coffee with Jillian', startMs: at(10, 9), endMs: at(10, 10), place: { lat: 1, lng: 1 }, prepMin: 25 }
let p = bedPlan({ date: '2026-12-09', morning: [coffee], mornings: m })
assert.equal(p.first.title, 'Coffee with Jillian')
assert.equal(p.wakeMs, at(10, 7, 45), 'leave 8:35, up 50 min before')
assert.equal(p.bedMs, at(10, 7, 45) - 510 * MIN, '8½ hours before: 11:15 PM')
assert.deepEqual(p.steps.map(s => s.text), ['up', 'leave', 'Coffee with Jillian'], 'earliest first; bed is the heading')
assert.equal(p.steps[1].why, '25 min from this task’s Prep time.')
assert.equal(p.steps[0].why, 'Based on 4 mornings when you left about 50 min after waking.')
assert.equal(p.sleepMins, 510)
assert.deepEqual(p.unknown, [])

// No "leave early" on the task: the usual morning trip stands in.
p = bedPlan({ date: '2026-12-09', morning: [{ ...coffee, prepMin: null }], mornings: m })
assert.equal(p.wakeMs, at(10, 7, 50), 'leave 8:40 (20 min trip), up 7:50')
assert.equal(p.steps[1].why, 'Based on 4 mornings when getting there took about 20 min.')

// Nothing learned yet: it says what it left out instead of guessing.
p = bedPlan({ date: '2026-12-09', morning: [{ ...coffee, prepMin: null }], mornings: {} })
assert.equal(p.wakeMs, at(10, 9), 'counts from the start itself')
assert.deepEqual(p.unknown, ['travel', 'ready'])

// A wake-up on the schedule is the answer.
p = bedPlan({ date: '2026-12-09', morning: [{ title: 'Wake up', startMs: at(10, 6, 30), endMs: at(10, 6, 35) }, coffee], mornings: m })
assert.equal(p.wakeMs, at(10, 6, 30))
assert.deepEqual(p.steps.map(s => s.text), ['up', 'Coffee with Jillian'])
assert.equal(p.conflict, null)

// A wake-up after the first thing is a conflict: the plan works back from the first thing.
const call = { title: 'Call with Sam', startMs: at(10, 7), endMs: at(10, 7, 30) }
p = bedPlan({ date: '2026-12-09', morning: [{ title: 'Wake up', startMs: at(10, 8), endMs: at(10, 8, 5) }, call], mornings: m })
assert.equal(p.conflict.wake.title, 'Wake up'); assert.equal(p.conflict.first.title, 'Call with Sam')
assert.equal(p.wakeMs, at(10, 6, 10), 'from the call, not the 8 AM wake-up (ready 50 min)')
assert.ok(p.unknown.includes('conflict'))

// The typed wake-up stands in when it is earlier.
p = bedPlan({ date: '2026-12-09', morning: [coffee], mornings: m, wake: '07:00' })
assert.equal(p.wakeMs, at(10, 7))
assert.equal(p.steps.find(s => s.text === 'up').why, 'Your wake-up time in settings.')
assert.equal(p.steps.filter(s => s.text === 'up').length, 1, 'one "up" step')

// Nothing tomorrow morning and no typed wake-up: no plan.
assert.equal(bedPlan({ date: '2026-12-09', morning: [], mornings: m }), null)
// Time blocks and sleep aren't the first thing.
p = bedPlan({ date: '2026-12-09', morning: [{ title: 'Focus block', startMs: at(10, 6), endMs: at(10, 12), block: true }, { title: 'Sleep', startMs: at(10, 5), endMs: at(10, 6) }, coffee], mornings: m })
assert.equal(p.first.title, 'Coffee with Jillian')

// ── What overlaps tomorrow ──
const lab = [
  { title: 'Flow run', startMs: at(10, 8, 30), endMs: at(10, 12) },
  { title: 'Stain plates', startMs: at(10, 11), endMs: at(10, 13) },
]
const o = overlaps([coffee, ...lab, { title: 'Focus', startMs: at(10, 8), endMs: at(10, 18), block: true }])
assert.deepEqual(o.map(x => [x.a.title, x.b.title]), [['Flow run', 'Coffee with Jillian'], ['Flow run', 'Stain plates']], 'blocks are left out')
assert.equal(o[0].s, at(10, 9)); assert.equal(o[0].e, at(10, 10))
assert.deepEqual(overlaps([coffee, { ...lab[0], done: true }]), [], 'done things are over')
assert.equal(overlaps([coffee, { ...lab[0], done: true, assumed: true }]).length, 1, 'ticked ahead by the clock (inside a block) still counts')
assert.deepEqual(overlaps([{ title: 'A', startMs: at(10, 9), endMs: at(10, 10) }, { title: 'B', startMs: at(10, 10), endMs: at(10, 11) }]), [], 'back to back is fine')

console.log('bedPlan: ok')
