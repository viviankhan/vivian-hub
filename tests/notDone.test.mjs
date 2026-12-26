// tests/notDone.test.mjs — what a circle says: done, didn't get to it, or nothing.
import assert from 'node:assert/strict'
import { notDoneState, NOT_DONE_LABEL, notDoneLabel, saidNotDone, missedBelow, tapTo, doubleTapTo } from '../src/lib/notDone.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

t('one tap is done, whatever it was; again takes it off', () => assert.deepEqual(['empty', 'missed', 'done'].map(tapTo), ['done', 'done', 'empty']))
t('two taps are didn’t get to it, whatever it was; again takes it off', () => assert.deepEqual(['empty', 'done', 'missed'].map(doubleTapTo), ['missed', 'missed', 'empty']))
t('said on today or a past day, it shows', () => {
  assert.equal(notDoneState({ marked: true, today: true }), 'marked')
  assert.equal(notDoneState({ marked: true, pastDay: true }), 'marked')
  assert.equal(notDoneState({ marked: true }), null)
})
t('an empty circle says nothing, on any day', () => {
  assert.equal(notDoneState({ pastDay: true }), null)
  assert.equal(notDoneState({ today: true }), null)
  assert.equal(notDoneState({ pastDay: true, dose: { answer: null } }), null)
})
t('done wins', () => assert.equal(notDoneState({ marked: true, done: true, pastDay: true }), null))
t('blocks and running timers never get it', () => {
  assert.equal(notDoneState({ marked: true, pastDay: true, block: true }), null)
  assert.equal(notDoneState({ marked: true, pastDay: true, openTimer: true }), null)
})
t('missed, canceled and skipped are one thing with one name, old notes too', () => {
  for (const note of [{ notDone: true }, { notDone: true, didntHappen: true }, { skipped: true }]) assert.equal(saidNotDone(note), true)
  for (const note of [null, {}, { notDone: false, didntHappen: true }, { unavailable: true }]) assert.equal(saidNotDone(note), false)
  assert.equal(notDoneLabel(notDoneState({ pastDay: true, dose: { answer: 'skipped' } })), NOT_DONE_LABEL)
  assert.equal(NOT_DONE_LABEL, 'Didn’t get to it')
})
t('a dose you couldn’t take keeps its own words', () => {
  const on = (o) => notDoneLabel(notDoneState({ ...o, dose: { answer: 'unavailable' } }))
  assert.deepEqual([on({ pastDay: true }), on({ today: true })], ['Couldn’t take it', 'Can’t take it'])
})
t('what is below one takes it, unless it has an answer or is a dose', () => {
  assert.deepEqual([missedBelow(true), missedBelow(true, { done: true }), missedBelow(true, { dose: true }), missedBelow(false)], [true, false, false, false])
})
console.log(`notDone: ${n} passed`)
