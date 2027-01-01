// A step put in while a task is on doesn't finish it (Vivian, 2026-12-28).
import assert from 'node:assert/strict'
import { stepTicks, stillOn, stepMadeAt } from '../src/lib/stepList.js'
const real = Date.now, day = '2026-12-28', at = (h, m = 0) => new Date(2026, 11, 28, h, m).getTime()
const typed = (ms) => ({ id: 'st-' + ms, text: 'Get soup and bread' }), inFocus = (ms) => ({ id: 'st-' + ms.toString(36) + '-ab12', text: 'Get a spoon' })
const lunch = { id: 'r', label: '11:00 — Lunch', durationMins: 60, cat: 'food', createdAt: '2026-08-01T12:00:00Z' }
assert.equal(stepMadeAt(typed(at(11, 20))), at(11, 20))
assert.equal(stepMadeAt(inFocus(at(11, 20))), at(11, 20))
assert.equal(stepMadeAt({ id: 'a' }), null)
const on = (steps, now = at(11, 24), task = lunch) => stillOn(task, day, steps, now)
assert.equal(on([typed(at(11, 20))]), true, 'still eating')
assert.equal(on([typed(at(11, 20)), inFocus(at(11, 22))]), true)
assert.equal(on([typed(at(9))]), false, 'planned before it began')
assert.equal(on([{ id: 'a', text: 'Teeth' }, typed(at(11, 20))]), false, 'a routine with its own steps finishes as always')
assert.equal(on([typed(at(11, 20))], at(12, 5)), false, 'its time is up')
assert.equal(on([]), false)
assert.equal(on([typed(at(11, 20))], at(11, 24), { ...lunch, durationMins: null }), false, 'no length: nothing to go by')
// A one-off, as App has it; one started late goes by when it started.
assert.equal(on([typed(at(11, 20))], at(11, 24), { createdAt: '2026-08-01T12:00:00Z', time: '11:00', durationMins: 60 }), true)
assert.equal(on([typed(at(11, 20))], at(11, 40), { createdAt: '2026-08-01T12:00:00Z', time: '11:00', durationMins: 60, startedAt: new Date(at(11, 30)).toISOString() }), false)
assert.equal(on([typed(at(11, 20))], at(12, 5), { ...lunch, startedAt: at(11, 10) }), true, 'begun at 11:10, as a number: on till 12:10')
// Made just now with its steps (Start now): the last one finishes it. One added after doesn't.
const made = { time: '11:00', durationMins: 60, createdAt: new Date(at(11, 15)).toISOString() }
assert.equal(on([typed(at(11, 14))], at(11, 24), made), false)
assert.equal(on([typed(at(11, 20))], at(11, 24), made), true)
assert.equal(on([typed(at(11, 20))], at(11, 24), { ...made, createdAt: undefined }), false)
// Moved for the day: the row's time counts, not the series'.
assert.equal(on([typed(at(13, 20))], at(13, 24), { ...lunch, _time: '13:00', _dur: 45 }), true)
// The sheet of a repeating task.
const ticks = (steps, now, row) => { const calls = []; Date.now = () => now
  try { stepTicks({ ...lunch, subtasks: steps }, day, { todos: {}, row, syncToggle: (id) => calls.push(id) }).set(steps[0], true) } finally { Date.now = real }
  return calls }
const s = typed(at(11, 20)), old = { id: 'a', text: 'Teeth' }
assert.deepEqual(ticks([s], at(11, 24)), ['r~' + s.id], 'the step is ticked, Lunch goes on')
assert.deepEqual(ticks([s], at(12, 24)), ['r~' + s.id, 'r'])
assert.deepEqual(ticks([old], at(11, 24)), ['r~a', 'r'])
const late = typed(at(13, 20))
assert.deepEqual(ticks([late], at(13, 24), { _time: '13:00', _dur: 45 }), ['r~' + late.id])
console.log('stillOn ok')
