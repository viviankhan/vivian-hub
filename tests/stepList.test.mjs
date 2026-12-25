import assert from 'node:assert/strict'
import { stepOnDay, putStep, takeStep, dropStep, undropStep, restoreStep, stepDates } from '../src/lib/stepList.js'
import { computeTimeEntries } from '../src/lib/insights.js'
const a = { id:'a', text:'A' }, b = { id:'b', text:'B' }, n = { id:'n', text:'New' }
assert.deepEqual(putStep([a, b], 'a', n), [a, n, b])
const has = [a, b, n]
assert.equal(putStep(has, 'a', n), has)            // already there: the same list
assert.deepEqual(takeStep([a, n, b], n), [a, b])
// Undo after someone else renamed B, ticked A and added C: all of that stays.
assert.deepEqual(takeStep([{ ...a, done:true }, n, { ...b, text:'B2' }, { id:'c', text:'C' }], n), [{ ...a, done:true }, { ...b, text:'B2' }, { id:'c', text:'C' }])
const renamed = [a, { ...n, text:'New, renamed' }]
assert.equal(takeStep(renamed, n), renamed)        // changed since: left alone
assert.equal(stepOnDay({ ...n, only:'2026-12-16' }, '2026-12-17'), false)
assert.equal(stepOnDay({ ...n, only:'2026-12-16' }, '2026-12-16'), true)
assert.equal(stepOnDay({ ...n, from:'2026-12-16' }, '2026-12-15'), false)
assert.equal(stepOnDay({ ...n, from:'2026-12-16' }, '2026-12-20'), true)
assert.equal(stepOnDay({ ...n, days:['friday'] }, '2026-12-18'), true)
assert.equal(stepOnDay({ ...n, days:['friday'] }, '2026-12-17'), false)
// Removing one: just that day, or from it on. Its place, id and earlier days stay.
const D = '2026-12-16', on = (list, d) => list.filter(s => stepOnDay(s, d)).map(s => s.id).join('')
const abc = [a, { ...b, days:['monday', 'wednesday', 'thursday'] }, n]
const day1 = dropStep(abc, 'b', D, true), onward = dropStep(abc, 'b', D, false)
assert.deepEqual(['2026-12-14', D, '2026-12-17'].map(d => on(day1, d)), ['abn', 'an', 'abn'])
assert.deepEqual(['2026-12-14', D, '2026-12-17'].map(d => on(onward, d)), ['abn', 'an', 'an'])
assert.deepEqual(undropStep(day1, abc[1], D, true), abc)
assert.deepEqual(undropStep(onward, abc[1], D, false), abc)
assert.equal(dropStep(day1, 'b', D, false), day1)                       // already off that day
const twice = dropStep(day1, 'b', '2026-12-17', false)
assert.deepEqual(undropStep(twice, day1[1], '2026-12-17', false), day1)  // the first removal stays
const reworded = onward.map(s => s.id === 'b' ? { ...s, text:'B2' } : s)
assert.equal(undropStep(reworded, abc[1], D, false), reworded)
assert.deepEqual(stepDates(twice[1]), { gone:'2026-12-17', off:[D] })
assert.deepEqual(restoreStep([a, n], b, 'a'), [a, b, n])
assert.deepEqual(restoreStep([b, n], a, undefined), [a, b, n])
// A step's tick adds no time of its own in Insights: the task counts once.
const t = [{ id:'r', label:'08:00 — Morning', durationMins:20, subtasks:[a] }]
const one = computeTimeEntries({ recurringTasks:t, completions:{ '2026-12-16_r':true } }).length
assert.equal(computeTimeEntries({ recurringTasks:t, completions:{ '2026-12-16_r':true, '2026-12-16_r~a':true, '2026-12-16_r~s/a':false } }).length, one)
assert.equal(one, 1)
console.log('step days, exact Undo and single counting passed')
