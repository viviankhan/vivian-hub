// When Bloom suggests a shower, and the countdown (src/lib/showerTime.js).
import assert from 'node:assert/strict'
import { showerSuggestion, showerWords, firstFit, timerPhase, startsAt, fmtCountdown, RINGS } from '../src/lib/showerTime.js'

const at = (h, m = 0) => new Date(2026, 11, 9, h, m).getTime()
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const now = at(21, 40)
const workout = { title: 'Climbing at Roca', place: 'Roca', endMs: at(21, 28) }
const shower = { mins: 20, plannedMs: at(21, 30), carried: '' }

// Home after a workout, nothing on: start in 5 minutes.
const s = showerSuggestion({ now, home: true, shower, workout, items: [{ title: 'Call Mom', startMs: at(23), endMs: at(23, 30) }] })
assert.equal(s.nowish, true)
assert.equal(s.atMs, now + 5 * 60000)
assert.deepEqual(s.next, { title: 'Call Mom', startMs: at(23) })
const words = showerWords(s, clock)
assert.equal(words.title, 'You’ve got time to shower now.')
assert.deepEqual(words.lines, ['You were at Roca until 9:28 PM.', 'It was planned for 9:30 PM.', 'Nothing else on until 11:00 PM (Call Mom).'])
assert.equal(words.yes, 'Start in 5 min')
assert.equal(words.no, 'Not yet')

// Not home, already done, or no reason: nothing.
assert.equal(showerSuggestion({ now, home: false, shower, workout }), null)
assert.equal(showerSuggestion({ now, home: true, shower, workout, done: true }), null)
assert.equal(showerSuggestion({ now: at(14), home: true, shower }), null, 'planned 9:30 PM, it is 2 PM, no workout: not yet')
assert.equal(showerSuggestion({ now, home: true, shower: null, workout: null }), null)

// A workout with no shower on the list still counts.
assert.ok(showerSuggestion({ now, home: true, shower: null, workout }))

// Carried over from an earlier day, with no time: asked, and says since when.
const c = showerSuggestion({ now: at(15), home: true, shower: { mins: 15, plannedMs: null, carried: 'yesterday' } })
assert.ok(c.nowish)
assert.equal(showerWords(c, clock).lines[0], 'It’s been on your list since yesterday.')

// Busy right now: the first gap that fits, said as a time.
const busy = [{ title: 'Study group', startMs: at(21, 30), endMs: at(22, 15) }, { title: 'Bed', startMs: at(23, 30), endMs: at(23, 59) }]
const later = showerSuggestion({ now, home: true, shower, workout, items: busy })
assert.equal(later.nowish, false)
assert.equal(later.atMs, at(22, 15))
const lw = showerWords(later, clock)
assert.equal(lw.title, 'Shower at 10:15 PM?')
assert.equal(lw.yes, 'Yes, at 10:15 PM')
assert.equal(lw.lines.at(-1), 'Then Bed at 11:30 PM.')

// No room before bed: nothing.
assert.equal(showerSuggestion({ now, home: true, shower, workout, items: [{ title: 'Long call', startMs: at(21, 30), endMs: at(23, 50) }], bedMs: at(23, 55) }), null)

// The shower itself isn't in its own way.
assert.ok(showerSuggestion({ now, home: true, shower, workout, items: [{ title: 'Shower', startMs: at(21, 30), endMs: at(21, 50) }] }).nowish)

// firstFit: a gap too small (less than length + 10 min) is skipped.
assert.equal(firstFit([{ startMs: at(10, 25), endMs: at(11) }], at(10), 20, at(24)), at(11))
assert.equal(firstFit([{ startMs: at(10, 30), endMs: at(11) }], at(10), 20, at(24)), at(10))

// ── The countdown ──
const end = at(21, 45)
assert.deepEqual(timerPhase(end, end - 61000), { phase: 'counting', msLeft: 61000 })
assert.equal(fmtCountdown(61000), '1:01')
assert.deepEqual(timerPhase(end, end), { phase: 'ringing', ring: 1 })
assert.deepEqual(timerPhase(end, end + 2600), { phase: 'ringing', ring: 2 })
assert.deepEqual(timerPhase(end, end + 5100), { phase: 'ringing', ring: RINGS })
assert.deepEqual(timerPhase(end, startsAt(end)), { phase: 'start' }, 'three rings and nobody stopped it: it starts')

console.log('showerTime: all checks passed')
