import assert from 'node:assert/strict'
import { stepOnDay, putStep, takeStep } from '../src/lib/stepList.js'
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
// A step's tick adds no time of its own in Insights: the task counts once.
const t = [{ id:'r', label:'08:00 — Morning', durationMins:20, subtasks:[a] }]
const one = computeTimeEntries({ recurringTasks:t, completions:{ '2026-12-16_r':true } }).length
assert.equal(computeTimeEntries({ recurringTasks:t, completions:{ '2026-12-16_r':true, '2026-12-16_r~a':true, '2026-12-16_r~s/a':false } }).length, one)
assert.equal(one, 1)
console.log('step days, exact Undo and single counting passed')
