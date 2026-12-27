// Where your time went, on made-up records.
import assert from 'node:assert/strict'
import { timeSpent } from '../src/lib/timeSpent.js'
const today = '2026-12-20', e = (date, title, mins) => ({ date, title, mins })
const goals = [{ id: 'chem', name: 'Chemistry', words: 'chemistry', cats: [], projects: [] }]
const rows = [e('2026-12-19', 'Chemistry reading', 60), e('2026-12-18', 'Chemistry notes', 60), e('2026-12-18', 'Car ride', 90), e('2026-12-17', 'Sleep', 500), e('2026-12-16', 'Wasted time', 600),
  e('2026-12-02', 'Car ride', 300), e('2026-10-05', 'Painting', 240), e('2026-11-05', 'Painting', 20), e('2026-09-05', 'Car ride', 200)]
const r = timeSpent({ entries: rows, goals, today })
assert.equal(r.head, 'Chemistry took the most time of what you checked off in the last 7 days, 2h.', 'two tasks toward one goal are one, and sleep and a hard title are left out')
assert.equal(r.sub, 'Next: Car ride, 1h 30m. In the 4 weeks before, it was Car ride. Only things with a length count.')
assert.equal(r.long, 'Over the months, what took the most: Car ride in September (3h 20m of 3h 20m), Painting in October (4h of 4h), and Car ride in December (6h 30m of 8h 30m).', 'a month with little logged is left out')
assert.equal(timeSpent({ entries: [e('2026-12-19', 'Lunch', 30)], today }), null, 'too little to say')
assert.equal(timeSpent({ entries: [e('2026-10-05', 'Painting', 240)], today }), null, 'nothing lately')
console.log('Time spent: all passed')
