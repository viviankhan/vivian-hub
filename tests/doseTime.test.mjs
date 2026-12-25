// When a dose was taken: only what you said (lib/doseTime.js).
import assert from 'node:assert/strict'
import { doseTakenAt, doseLabel, readTakenAt, boxNow } from '../src/lib/doseTime.js'
let n = 0
const t = (name, fn) => { fn(); n++; console.log('  ok  ', name) }
const at = new Date(2026, 10, 6, 8, 42).toISOString(), date = '2026-11-06'
t('a time you gave', () => assert.equal(doseLabel({ done: true, note: { takenAt: at }, date }), 'Taken at 8:42 AM'))
t('with its day when that is another one', () => assert.equal(doseLabel({ done: true, note: { takenAt: at }, date: '2026-11-05' }), 'Taken at 8:42 AM on Fri, Nov 6'))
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
console.log(`${n} passed`)
