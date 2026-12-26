// tests/notDone.test.mjs — what a circle says: done, didn't get to it, or nothing.
import assert from 'node:assert/strict'
import { notDoneState, NOT_DONE_LABEL, notDoneLabel, saidNotDone, missedBelow, blockSays, tapTo, doubleTapTo } from '../src/lib/notDone.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

t('one tap is done, whatever it was; again takes it off', () => assert.deepEqual(['empty', 'missed', 'done'].map(tapTo), ['done', 'done', 'empty']))
t('two taps are didn’t get to it, whatever it was; again takes it off', () => assert.deepEqual(['empty', 'done', 'missed'].map(doubleTapTo), ['missed', 'missed', 'empty']))
t('said on any day, it shows', () => {
  assert.equal(notDoneState({ marked: true }), 'marked')
  assert.equal(notDoneState({ marked: true, pastDay: true }), 'marked')
})
t('an empty circle says nothing, on any day', () => {
  assert.equal(notDoneState({ pastDay: true }), null)
  assert.equal(notDoneState({}), null)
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
  assert.deepEqual([on({ pastDay: true }), on({})], ['Couldn’t take it', 'Can’t take it'])
})
t('what is below one takes it, unless it has an answer or is a dose', () => {
  assert.deepEqual([missedBelow(true), missedBelow(true, { done: true }), missedBelow(true, { dose: true }), missedBelow(false)], [true, false, false, false])
})
t('a folded block goes by what you said, not only the clock', () => {
  const D = { done: true }, M = { missed: true }, says = (inside, o) => blockSays({ over: true, inside, ...o })
  assert.deepEqual([says([M]), says([M, M]), says([D], { said: true }), says([M], { over: false })], ['missed', 'missed', 'missed', 'missed'])
  assert.deepEqual([says([D, M]), says([D, {}]), says([D], { over: false })], [null, null, null])
  assert.deepEqual([says([D, D]), says([])], ['done', 'done'])
})
console.log(`notDone: ${n} passed`)
