// Scheduled doses and what was said about each (src/lib/doseRecords.js).
// "Zentrol" is an invented medicine and its weekday is invented too.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

process.env.TZ = 'America/Chicago'
const REPO = fileURLToPath(new URL('..', import.meta.url))
const { doseRecords, isOwnDose, doseAnswer } = await import(resolve(REPO, 'src/lib/doseRecords.js'))
let n = 0
const test = (name, fn) => { fn(); n++; console.log('  ok  ', name) }

const ms = (s) => new Date(s).getTime()
// 2026-11-04 is a Wednesday.
const zen = { id: 'z', text: 'Zentrol', days: ['wednesday'] }
const daily = { id: 'am', label: '08:00 — Morning meds', freq: 'daily', days: [], startDate: '2026-10-01', subtasks: [{ id: 'v', text: 'Vitamin' }, zen] }
const run = (o = {}) => doseRecords({ recurring: [daily], medIds: { am: true }, from: '2026-11-01', to: '2026-11-14', now: ms('2026-11-12T09:00'), ...o })
const zens = (o) => run(o).filter(d => d.stepId === 'z')
const zenOn = (date, o) => zens(o).find(d => d.date === date)

test('a weekly step inside a daily medication is a dose of its own', () => {
  const all = run()
  assert.equal(all.filter(d => !d.stepId).length, 14)
  assert.deepEqual(zens().map(d => d.date), ['2026-11-04', '2026-11-11'])
  assert.equal(zens()[0].intervalDays, 7)
  assert.equal(all.find(d => !d.stepId).intervalDays, 1)
  assert.equal(all.some(d => d.stepId === 'v'), false, 'a step on every day is part of the task’s dose')
  assert.deepEqual(zens()[0], { key: '2026-11-04_am~z', taskId: 'am', stepId: 'z', title: 'Zentrol', date: '2026-11-04', time: '08:00', plannedTime: '08:00', dueMs: ms('2026-11-04T08:00'), intervalDays: 7, status: 'unanswered', reason: null, takenAtMs: null, delayedMs: null, taskTicked: false })
})
test('oldest first, the task before its step', () => {
  const all = run()
  assert.deepEqual(all.map(d => d.date), [...all.map(d => d.date)].sort())
  assert.deepEqual(all.filter(d => d.date === '2026-11-04').map(d => d.stepId), [null, 'z'])
})
test('the task ticked but the step not: unanswered, and it says so', () => {
  const d = zenOn('2026-11-04', { completions: { '2026-11-04_am': true } })
  assert.equal(d.status, 'unanswered'); assert.equal(d.taskTicked, true)
})
test('a task that is itself weekly, and a step on those same days', () => {
  const weekly = { id: 'w', label: '19:00 — Zentrol', days: ['thursday'], subtasks: [{ id: 'x', text: 'With water', days: ['thursday'] }] }
  const got = run({ recurring: [weekly], medIds: { w: true } })
  assert.deepEqual(got.map(d => [d.date, d.stepId, d.title, d.intervalDays]), [['2026-11-05', null, 'Zentrol', 7], ['2026-11-12', null, 'Zentrol', 7]])
  assert.deepEqual(got.map(d => d.status), ['unanswered', 'notYet'])
})
test('spacing: every two weeks, twice a week (uneven), every three days', () => {
  const gap = (t) => run({ recurring: [{ id: 'w', label: 'Zentrol', startDate: '2026-10-01', ...t }], medIds: { w: true } })[0].intervalDays
  assert.equal(gap({ days: ['wednesday'], interval: 2 }), 14)
  assert.equal(gap({ days: ['monday', 'thursday'] }), null)
  assert.equal(gap({ freq: 'daily', interval: 3 }), 3)
})
test('taken: a time only when one was given', () => {
  const completions = { '2026-11-04_am~z': true }
  assert.deepEqual([zenOn('2026-11-04', { completions }).status, zenOn('2026-11-04', { completions }).takenAtMs], ['taken', null])
  const d = zenOn('2026-11-04', { completions, dayNotes: { '2026-11-04_am~z': { takenAt: new Date('2026-11-04T09:30').toISOString() } } })
  assert.equal(d.takenAtMs, ms('2026-11-04T09:30')); assert.equal(d.delayedMs, 90 * 60000)
})
test('skipped, unavailable with and without a reason', () => {
  const on = (note, done) => zenOn('2026-11-04', { dayNotes: { '2026-11-04_am~z': note }, completions: done === undefined ? {} : { '2026-11-04_am~z': done } })
  assert.equal(on({ skipped: true }, false).status, 'skipped')
  assert.deepEqual([on({ unavailable: true, unavailableReason: 'notWithMe' }).status, on({ unavailable: true, unavailableReason: 'notWithMe' }).reason], ['unavailable', 'notWithMe'])
  assert.deepEqual([on({ unavailable: true }, false).status, on({ unavailable: true }, false).reason], ['unavailable', null])
  assert.equal(on({ text: 'a note' }).status, 'unanswered')
})
test('un-ticking alone is not a skip', () => {
  assert.equal(doseAnswer({ done: false }), null)
  assert.equal(zenOn('2026-11-04', { completions: { '2026-11-04_am~z': false } }).status, 'unanswered')
})
test('one dose’s answer never reaches another', () => {
  const got = zens({ dayNotes: { '2026-11-04_am~z': { unavailable: true } } })
  assert.deepEqual(got.map(d => d.status), ['unavailable', 'unanswered'])
  assert.equal(run({ dayNotes: { '2026-11-04_am~z': { unavailable: true } } }).find(d => d.date === '2026-11-04' && !d.stepId).status, 'unanswered')
})
test('taken three days later: the same dose, late, and the next keeps its day', () => {
  const o = { completions: { '2026-11-04_am~z': true }, dayNotes: { '2026-11-04_am~z': { unavailable: false, unavailableReason: 'notWithMe', takenAt: new Date('2026-11-07T10:00').toISOString() } } }
  const [late, next] = zens(o)
  assert.deepEqual([late.date, late.status, late.reason, late.delayedMs], ['2026-11-04', 'taken', 'notWithMe', (3 * 24 + 2) * 3600000])
  assert.deepEqual([next.date, next.status, zens(o).length], ['2026-11-11', 'unanswered', 2])
})
test('taken after the next one was due: still the first one’s', () => {
  const [late, next] = zens({ completions: { '2026-11-04_am~z': true }, dayNotes: { '2026-11-04_am~z': { unavailableReason: 'other', takenAt: new Date('2026-11-12T07:00').toISOString() } } })
  assert.equal(late.status, 'taken'); assert.ok(late.delayedMs > 7 * 86400000); assert.equal(next.status, 'unanswered')
})
test('not yet: before its time; untimed, until its day is over', () => {
  assert.equal(zenOn('2026-11-04', { now: ms('2026-11-04T07:59') }).status, 'notYet')
  assert.equal(zenOn('2026-11-04', { now: ms('2026-11-04T08:00') }).status, 'unanswered')
  const untimed = { recurring: [{ ...daily, label: 'Morning meds' }] }
  assert.deepEqual([zenOn('2026-11-04', { ...untimed, now: ms('2026-11-04T23:59') }).status, zenOn('2026-11-04', { ...untimed, now: ms('2026-11-05T00:00') }).status], ['notYet', 'unanswered'])
  assert.deepEqual([zenOn('2026-11-04', untimed).time, zenOn('2026-11-04', untimed).dueMs], [null, null])
})
test('a dose reminded on arrival has no clock time', () => {
  assert.equal(zenOn('2026-11-04', { recurring: [{ ...daily, location: { remindOnArrival: true } }] }).dueMs, null)
})
test('the schedule changed: a step that starts later, a new step, an end date', () => {
  const moved = { ...daily, subtasks: [{ ...zen, from: '2026-11-08' }, { id: 'o', text: 'Just today', only: '2026-11-05' }] }
  assert.deepEqual(run({ recurring: [moved] }).filter(d => d.stepId).map(d => [d.stepId, d.date, d.intervalDays]), [['z', '2026-11-11', 7]])
  assert.deepEqual(zens({ recurring: [{ ...daily, endDate: '2026-11-10' }] }).map(d => [d.date, d.intervalDays]), [['2026-11-04', 7]])
  const old = { id: 'old', label: 'Zentrol', days: ['wednesday'], endDate: '2026-11-07' }, now = { id: 'new', label: 'Zentrol', days: ['monday'], startDate: '2026-11-08' }
  assert.deepEqual(run({ recurring: [old, now], medIds: { old: true, new: true } }).map(d => [d.taskId, d.date]), [['old', '2026-11-04'], ['new', '2026-11-09']])
})
test('a day taken off the plan is not scheduled, so it is not there at all', () => {
  assert.deepEqual(zens({ exceptions: { 'am@2026-11-04': true, 'am@2026-11-11': false } }).map(d => d.date), ['2026-11-11'])
})
test('past midnight: a late dose keeps its own day', () => {
  const night = { recurring: [{ ...daily, label: '23:30 — Night meds' }] }
  assert.equal(zenOn('2026-11-04', { ...night, now: ms('2026-11-04T23:10') }).status, 'notYet')
  const d = zenOn('2026-11-04', { ...night, now: ms('2026-11-05T00:20'), completions: { '2026-11-04_am~z': true }, dayNotes: { '2026-11-04_am~z': { takenAt: new Date('2026-11-05T00:15').toISOString() } } })
  assert.deepEqual([d.date, d.status, d.delayedMs], ['2026-11-04', 'taken', 45 * 60000])
})
test('another timezone, and a clock change: the day is the calendar’s, the time is the device’s', () => {
  const here = zens().map(d => d.dueMs), note = { completions: { '2026-11-04_am~z': true }, dayNotes: { '2026-11-04_am~z': { takenAt: new Date('2026-11-04T08:00').toISOString() } } }
  process.env.TZ = 'Asia/Tokyo'
  try {
    assert.deepEqual(zens().map(d => d.date), ['2026-11-04', '2026-11-11'])
    assert.equal(here[0] - zens()[0].dueMs, 15 * 3600000)
    assert.equal(zenOn('2026-11-04', note).takenAtMs, here[0], 'the moment it was taken never changes')
  } finally { process.env.TZ = 'America/Chicago' }
  assert.equal(run({ from: '2026-10-31', to: '2026-11-02' }).length, 3, 'one a day over the clock change')
})
test('only medications, and nothing without a range', () => {
  assert.deepEqual(run({ medIds: {} }), []); assert.deepEqual(run({ from: undefined }), []); assert.deepEqual(doseRecords(), [])
  assert.equal(isOwnDose(daily, { id: 'q', text: ' ', days: ['monday'] }), false)
})
test('nothing given is changed', () => {
  const dayNotes = { '2026-11-04_am~z': { unavailable: true } }, was = JSON.stringify([daily, dayNotes])
  run({ dayNotes }); assert.equal(JSON.stringify([daily, dayNotes]), was)
})
console.log(`\n${n} passed`)
