// A repeating task's sheet and Today share one set of ticks for the day.
import assert from 'node:assert/strict'
import { stepTicks } from '../src/lib/stepList.js'
const day = '2026-12-26', calls = []
const task = { id: 'r', title: 'Wind down', cat: 'personal', subtasks: [{ id: 'a', text: 'Teeth' }, { id: 'b', text: 'Shower' }] }
const todos = { [`${day}_r~a`]: true, ['2026-12-25_r~b']: true }
const syncToggle = (id, text, cat, date, next) => calls.push([id, date, next])
const t = stepTicks(task, day, { todos, syncToggle })
assert.equal(t.done('a'), true)
assert.equal(t.done('b'), false, 'another day’s tick is not this day’s')
assert.equal(t.has('new'), false, 'a step only typed in the sheet has no ticks yet')
t.set(task.subtasks[0], false)
assert.deepEqual(calls.splice(0), [['r~a', day, false]])
t.set(task.subtasks[1], true)
assert.deepEqual(calls.splice(0), [['r~b', day, true], ['r', day, true]], 'the last step finishes the task')
assert.equal(stepTicks(task, null, { todos, syncToggle }), null, 'the series itself has no day to tick')
console.log('stepTicks ok')
