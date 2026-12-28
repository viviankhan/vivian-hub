import assert from 'node:assert/strict'
import { merge3 } from '../src/lib/merge3.js'
import { makeDayReflection } from '../src/lib/dayRecall.js'

const day = '2026-12-17'
const at = (time) => Date.parse(day + 'T' + time)
const now = at('13:05:00')
assert.equal(makeDayReflection(day, { note:' ', mood:0, health:6 }, { id:'n', now }), null)
const note = makeDayReflection(day, { note:'  Lab and headache  ', mood:2, health:1 }, { id:'n', now })
assert.deepEqual(note, { id:'n', date:day, recordedAt:new Date(now).toISOString(), note:'Lab and headache',
  mood:2, health:1, timePrecision:'unknown' })
assert.ok(!('ts' in note) && !('approximateTime' in note))
assert.equal(makeDayReflection(day, { health:4, approximateTime:'09:40' }, { id:'h', now }).timePrecision, 'approximate')
assert.equal(makeDayReflection(day, { mood:2, approximateTime:'25:40' }, { id:'m', now }).timePrecision, 'unknown')
assert.equal(makeDayReflection(day, { note:'Only a note' }, { id:'j', now }).mood, null)
assert.deepEqual(merge3([], [note], [{id:'prior', date:day, note:'Saved from another device'}]).map(r => r.id), ['prior', 'n'])
console.log('Day recall: no fabricated timing, independent note/health/mood passed')
