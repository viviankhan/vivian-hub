// What was skipped, moved or taken off, on made-up records.
import assert from 'node:assert/strict'
import { slippedDays } from '../src/lib/slipped.js'
const d = (n) => `2026-12-${String(n).padStart(2, '0')}`
const r = slippedDays({
  today: d(20),
  log: [{ date: d(1), label: 'Rescheduled: Lab → 2026-12-03', tag: 'rescheduled' }, { date: d(1), label: 'Deleted: 9:00 AM — Reading — slept in', tag: 'deleted' }, { date: d(1), label: 'Deleted: Haircut — Duplicate', tag: 'deleted' }, { date: d(1), label: 'Ended recurring: Gym — this day onward', tag: 'deleted' }],
  dayNotes: { a: { date: d(2), title: 'Laundry', notDone: true }, b: { date: d(3), title: 'Meds', skipped: true }, c: { date: d(5), title: 'Lunch', text: 'good' } },
  exceptions: { 'gym@2026-12-02': true, 'walk@2026-12-02': true, 'day@2026-12-02': true, 'gym@2026-12-25': true, 'laundry@2026-12-02': true },
  recurring: [{ id: 'gym', title: 'Gym' }, { id: 'walk', title: 'Walk' }, { id: 'day', title: 'Morning', block: true }, { id: 'laundry', title: 'Laundry' }],
  commitments: [{ date: d(2), text: 'Walk' }], entries: [{ date: d(5) }, { date: d(7) }],
})
assert.deepEqual(r, { [d(1)]: { n: 2, row: 1 }, [d(2)]: { n: 2, row: 2 }, [d(3)]: { n: 1, row: 3 }, [d(5)]: { n: 0, row: 0 }, [d(7)]: { n: 0, row: 0 } }, 'tidying up, a block, a change for the day and the days ahead are not counted, and the same thing said twice is one')
assert.deepEqual(slippedDays({}), {})
console.log('Slipped: all passed')
