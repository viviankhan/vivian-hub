// tests/notDone.test.mjs — what a row shows for "I didn't get to it".
import assert from 'node:assert/strict'
import { notDoneState, NOT_DONE_LABEL, notDoneLabel, saidDidntHappen } from '../src/lib/notDone.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

t('a marked task on today says so', () => assert.equal(notDoneState({ marked: true, today: true, endMins: 900, now: 600 }), 'marked'))
t('a marked task on a past day says so', () => assert.equal(notDoneState({ marked: true, pastDay: true }), 'marked'))
t('a mark on a day that has not come is ignored', () => assert.equal(notDoneState({ marked: true }), null))
t('an unticked task on a past day counts', () => assert.equal(notDoneState({ pastDay: true }), 'unchecked'))
t('a ticked task on a past day does not', () => assert.equal(notDoneState({ pastDay: true, done: true }), null))
t('today, an untouched task past its time keeps its usual look', () => assert.equal(notDoneState({ today: true, endMins: 600, now: 700 }), null))
t('today, a task you un-ticked after its time counts', () => assert.equal(notDoneState({ today: true, hasRecord: true, endMins: 600, now: 700 }), 'unchecked'))
t('today, an un-ticked task still ahead does not', () => assert.equal(notDoneState({ today: true, hasRecord: true, endMins: 800, now: 700 }), null))
t('blocks and untimed tasks never get it', () => {
  assert.equal(notDoneState({ pastDay: true, block: true }), null)
  assert.equal(notDoneState({ pastDay: true, timed: false }), null)
})
t('a timer still running is not a miss', () => assert.equal(notDoneState({ pastDay: true, openTimer: true }), null))
t('the label', () => assert.equal(NOT_DONE_LABEL, 'Didn’t get to it'))
t('"It didn’t happen" has its own words; an older mark keeps its own', () => {
  assert.equal(notDoneLabel(notDoneState({ marked: true, didntHappen: true, pastDay: true })), 'Didn’t happen')
  assert.equal(notDoneLabel(notDoneState({ marked: true, pastDay: true })), NOT_DONE_LABEL)
  assert.equal(saidDidntHappen({ notDone: true, didntHappen: true }), true)
  assert.equal(saidDidntHappen({ notDone: true }), false)
  assert.equal(saidDidntHappen({ notDone: false, didntHappen: true }), false)
})
t('a dose says what was recorded, never that you didn’t get to it', () => {
  const on = (answer, o = { pastDay: true }) => { const s = notDoneState({ ...o, dose: { answer } }); return s && notDoneLabel(s) }
  assert.deepEqual([on('skipped'), on('unavailable'), on('unavailable', { today: true }), on(null), on(null, { today: true, hasRecord: true, endMins: 1, now: 2 })], ['Skipped', 'Couldn’t take it', 'Can’t take it', 'No answer yet', null])
})
console.log(`notDone: ${n} passed`)
