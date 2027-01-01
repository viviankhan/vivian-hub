// When a dose was taken: only what you said (lib/doseTime.js).
import assert from 'node:assert/strict'
import { cantTakeLine, doseTakenAt, doseTakenMins, doseLabel, readTakenAt, boxNow } from '../src/lib/doseTime.js'
import { oneAnswer } from '../src/lib/lifelogPure.js'
let n = 0
const t = (name, fn) => { fn(); n++; console.log('  ok  ', name) }
const at = new Date(2026, 10, 6, 8, 42).toISOString(), date = '2026-11-06'
t('a time you gave', () => assert.equal(doseLabel({ done: true, note: { takenAt: at }, date }), 'Taken at 8:42 AM'))
t('with its day when that is another one', () => assert.equal(doseLabel({ done: true, note: { takenAt: at }, date: '2026-11-05' }), 'Taken at 8:42 AM on Fri, Nov 6'))
t('where it goes on the timeline: when it was taken, past midnight too', () => {
  const late = new Date(2026, 10, 7, 0, 17).toISOString()
  assert.equal(doseTakenMins({ done: true, note: { takenAt: at }, date }), 522)
  assert.equal(doseTakenMins({ done: true, note: { takenAt: late }, date }), 1457)
  assert.equal(doseTakenMins({ done: false, note: { takenAt: late }, date }), null)
  assert.equal(doseTakenMins({ done: true, note: { takenAt: at }, date: '2026-11-05' }), null)
})
t('ticked, no time', () => assert.equal(doseLabel({ done: true, note: null, date }), 'Taken · time not recorded'))
t('not ticked, or skipped: nothing about taking it, even with an old time left behind', () => {
  assert.equal(doseLabel({ done: false, note: { takenAt: at }, date }), '')
  assert.equal(doseLabel({ done: undefined, note: { takenAt: at }, date }), '')
  assert.equal(doseTakenAt({ done: true, note: { takenAt: at, skipped: true } }), null)
})
t('the box: empty, unreadable and future times are not times', () => {
  const now = new Date(2026, 10, 6, 9, 0).getTime()
  assert.equal(readTakenAt('', now), ''); assert.equal(readTakenAt('08:42', now), ''); assert.equal(readTakenAt('2026-11-06T09:01', now), '')
  assert.equal(readTakenAt('2026-11-06T08:42', now), at); assert.equal(boxNow(now), '2026-11-06T09:00')
})
t('couldn’t take it: the plan and what you recorded, by day', () => {
  const now = new Date(2026, 10, 6, 9, 0).getTime(), say = (date, reason) => cantTakeLine({ title: 'Zentrol', date, reason, now })
  assert.equal(say('2026-11-06', 'notWithMe'), 'Zentrol is scheduled today. You marked it unavailable.')
  assert.equal(say('2026-11-06', null), 'Zentrol is scheduled today. You marked it unavailable.')
  assert.equal(say('2026-11-05', 'other'), 'Zentrol was scheduled yesterday. You marked it unavailable.')
  assert.equal(say('2026-11-02', 'notWithMe'), 'Zentrol was scheduled Mon, Nov 2. You marked it unavailable.')
  assert.equal(say('2026-11-09', 'notWithMe'), 'Zentrol is scheduled Mon, Nov 9. You marked it unavailable.')
})
t('one answer per dose, and old notes are left alone', () => {
  const old = { skipped: true, text: 'x' }
  assert.equal(oneAnswer(old, { text: 'y' }).unavailable, undefined)
  assert.deepEqual(oneAnswer(old, { unavailable: true }), { skipped: false, unavailable: true })
  assert.deepEqual(oneAnswer({ unavailable: true, unavailableReason: 'other' }, { skipped: true }), { unavailable: false, unavailableReason: null, skipped: true })
  assert.deepEqual(oneAnswer({ unavailable: true, unavailableReason: 'other' }, { takenAt: 'T' }), { unavailable: false, takenAt: 'T' }, 'why it was late is kept')
  assert.deepEqual(oneAnswer(undefined, { skipped: true }), { skipped: true })
})
console.log(`${n} passed`)
