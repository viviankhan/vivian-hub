import assert from 'node:assert/strict'
import { newOpenTimer, currentOpenTimer, finishOpenTimer, openTimerMs, timerRunning } from '../src/lib/openEndedTask.js'

const task = {date:'2026-12-15', time:'08:00'}
const scheduledAt = Date.parse('2026-12-15T08:00:00')
const timer = newOpenTimer(task, scheduledAt - 120000)
assert.deepEqual(timer, {...task, startAt:scheduledAt})
assert.equal(newOpenTimer(task, scheduledAt + 1000).startAt, scheduledAt + 1000, 'late activation must not backdate elapsed')
assert.equal(newOpenTimer({...task, time:'garbage'}, scheduledAt), null)
const saved = {...task, time:'08:00:00', openEndedTimer:timer}
assert.deepEqual(currentOpenTimer(saved), timer, 'accept Supabase time format')
assert.equal(finishOpenTimer(saved, scheduledAt - 1), null, 'prevent early end')
assert.equal(finishOpenTimer({...saved, time:'09:00'}, scheduledAt + 1), null, 'do not end a stale timer on a moved occurrence')
assert.deepEqual(finishOpenTimer(saved, scheduledAt + 93000), {
  openEndedTimer:{...timer, endAt:scheduledAt+93000}, durationMins:2,
})
assert.equal(finishOpenTimer(saved, scheduledAt + 3000).durationMins, 0, 'do not fabricate a minute for a brief run')
assert.equal(finishOpenTimer({...saved, openEndedTimer:{...timer, endAt:scheduledAt+1}}, scheduledAt+2), null, 'double-end must not overwrite end')
assert.equal(openTimerMs(1000, {}, 61000), 60000)
assert.equal(openTimerMs(1000, { pauses: [{ from: 11000, to: 21000 }] }, 61000), 50000, 'a break is not counted')
assert.equal(openTimerMs(1000, { pausedAt: 31000 }, 61000), 30000, 'it holds still on a break')
assert.equal(timerRunning(saved, scheduledAt - 1), false)
assert.equal(timerRunning(saved, scheduledAt + 1), true)
assert.equal(timerRunning({ ...saved, openEndedTimer: { ...timer, endAt: scheduledAt + 1 } }, scheduledAt + 2), false)
console.log('open-ended timer tests passed')
