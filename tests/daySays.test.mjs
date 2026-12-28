// What Insights says about a day at the fire, on made-up records.
import assert from 'node:assert/strict'
import { daySays } from '../src/lib/daySays.js'
const date = '2026-12-20', day = (n) => `2026-12-${String(n).padStart(2, '0')}`
const mood = (n, v, h = 12) => ({ id: `${n}-${h}`, ts: new Date(`${day(n)}T${String(h).padStart(2, '0')}:00:00`).toISOString(), date: day(n), mood: v })
const e = (n, title, mins = 0) => ({ date: day(n), title, mins, kind: 'log' })
const goals = [{ id: 'chem', name: 'Chemistry', words: 'chemistry', cats: [], projects: [] }, { id: 'body', name: 'Body: moving', words: 'climbing', cats: [], projects: [] }]
const says = (x) => daySays({ date, goals, ...x })
const low = [10, 11, 12, 13, 14, 15].map(n => mood(n, 2))

assert.deepEqual(says({}), [], 'nothing recorded, nothing said')
assert.deepEqual(says({ checkins: [mood(9, 4), ...low, mood(20, 4)] }), ['You rated your mood higher today than any day since December 9.'], 'as good as December 9 is since then')
assert.deepEqual(says({ checkins: [...low, mood(20, 4)] }), ['You rated your mood higher today than on any of the 6 days before it.'])
assert.deepEqual(says({ checkins: [...low.map(c => ({ ...c, mood: 1 })), mood(20, 2)] }), [], 'the best of hard days is not said back at bedtime')
assert.deepEqual(says({ checkins: [mood(19, 4), mood(20, 3)] }), [], 'lower than yesterday: nothing')
assert.deepEqual(says({ checkins: [mood(19, 4), mood(20, 2, 9), mood(20, 4, 20)] }), ['Your mood was at its best at the end of the day.'], 'the hard start isn’t said')
assert.deepEqual(says({ checkins: [mood(19, 4), mood(20, 4, 9), mood(20, 2, 20)] }), [], 'a day that went down is left alone')

const chem = [3, 5, 7, 9, 11, 13].map(n => e(n, 'Chemistry reading', 40))
assert.deepEqual(says({ entries: [e(2, 'Chemistry reading', 120), ...chem, e(20, 'Chemistry notes', 90)] }), ['Chemistry got 1h 30m, the most since December 2.'])
assert.deepEqual(says({ entries: [...chem, e(20, 'Chemistry notes', 35)] }), ['Chemistry, 35 min, the first you’ve logged since December 13.'])
assert.deepEqual(says({ entries: [e(3, 'Chemistry', 90), e(18, 'Chemistry', 60), e(19, 'Chemistry', 60), e(20, 'Chemistry', 30)] }), ['Chemistry, 3 days in a row.'])
assert.deepEqual(says({ entries: [1, 4, 6].map(n => e(n, 'Climbing', 90)).concat(e(20, 'Climbing', 60)) }), ['Climbing, 1h, the first you’ve logged since December 6.'], 'a goal of several things is said by the thing')
assert.deepEqual(says({ entries: [...[8, 9, 10].map(n => e(n, 'Make bed')), e(20, 'Make bed')] }), [], 'a chore she came back to is not held up')
assert.deepEqual(says({ entries: [11, 12, 13, 14, 15].map(n => e(n, 'Dishes')).concat(e(20, 'Dishes'), e(20, 'Laundry')) }), [], 'more logged isn’t more done')
assert.equal(says({ checkins: [...low, mood(20, 4)], entries: [...chem, e(20, 'Chemistry', 90), e(20, 'Laundry')] }).length, 2, 'two at most')

// A pattern: only once it held up, still true, and going up.
const span = Array.from({ length: 19 }, (_, i) => i + 1), walks = span.filter(n => n % 2 === 0)
const rec = { entries: span.map(n => e(n, walks.includes(n) ? 'Yoga' : 'Dishes')).concat(e(20, 'Yoga')), checkins: span.map(n => mood(n, walks.includes(n) ? 4 : 2)) }
const t = { id: 't:moved>mood:0', driver: 'moved', outcome: 'mood', lag: 0, cut: null, with: 4, without: 2, gap: 2, nWith: 9, nWithout: 10, foundOn: '2026-11-01' }
const first = (x, more = {}) => says({ ...rec, theories: { [t.id]: { ...t, ...x } }, ...more })[0]
assert.equal(first({ verdict: 'held' }), 'Your mood tends to be better on days you log exercise.')
for (const [x, more, why] of [[{}, {}, 'a first guess is never said'], [{ verdict: 'dropped' }, {}, 'nor one that didn’t hold up'], [{ verdict: 'held' }, { feedback: { [t.id]: 'no' } }, 'nor one she said is wrong']]) assert.notEqual(first(x, more), 'Your mood tends to be better on days you log exercise.', why)
console.log('What the day says: all passed')
