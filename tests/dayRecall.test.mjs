import assert from 'node:assert/strict'
import { merge3 } from '../src/lib/merge3.js'
import { makeDayReflection, recallCues } from '../src/lib/dayRecall.js'

const day = '2026-12-17'
const at = (time) => Date.parse(day + 'T' + time)
const now = at('13:05:00')
const sources = {
  now,
  sessions: [{ app:'Messages', s:at('10:03:10'), e:at('10:13:00'), exact:false },
    { app:'Messages', s:at('10:03:30') }, { app:'Bloom', s:now }, { app:'Future', s:at('14:30:00') }],
  stops: [{ key:'lab', name:'Lab, Street', start:at('08:25:00'), lat:27, lng:68 },
    { key:'other', name:'Did not confirm a ride', start:at('11:30:00'), trip:true }],
  log: [{ storageKey:'own', date:day, ts:new Date(at('12:06:00')).toISOString(), label:'Review notes' },
    { date:day, ts:new Date(at('12:00:00')).toISOString(), label:'Scheduled only' },
    { storageKey:'older', date:'2026-12-16', ts:new Date(at('12:30:00')).toISOString(), label:'Backfilled yesterday' }],
  plays: [{ at:at('09:08:00'), track:'Tea Song', artist:'Rue' }, { at:Date.parse('2026-12-18T00:00:00'), track:'Next day' }],
}
assert.deepEqual(recallCues(day, sources), [
  { source:'Task check-off', time:at('12:06:00'), text:'Review notes' },
  { source:'App signal', time:at('10:03:10'), text:'Messages' },
  { source:'Music history', time:at('09:08:00'), text:'Tea Song · Rue' },
  { source:'Place estimate', time:at('08:25:00'), text:'Lab' },
])
assert.deepEqual(recallCues(day, { now }), [])
assert.deepEqual(recallCues('2026-12-16', sources), [])
assert.equal(makeDayReflection(day, { note:' ', mood:0, health:6 }, { id:'n', now }), null)
const note = makeDayReflection(day, { note:'  Lab and headache  ', mood:2, health:1 }, { id:'n', now })
assert.deepEqual(note, { id:'n', date:day, recordedAt:new Date(now).toISOString(), note:'Lab and headache',
  mood:2, health:1, timePrecision:'unknown' })
assert.ok(!('ts' in note) && !('approximateTime' in note))
assert.equal(makeDayReflection(day, { health:4, approximateTime:'09:40' }, { id:'h', now }).timePrecision, 'approximate')
assert.equal(makeDayReflection(day, { mood:2, approximateTime:'25:40' }, { id:'m', now }).timePrecision, 'unknown')
assert.equal(makeDayReflection(day, { note:'Only a note' }, { id:'j', now }).mood, null)
assert.deepEqual(merge3([], [note], [{id:'prior', date:day, note:'Saved from another device'}]).map(r => r.id), ['prior', 'n'])
console.log('Day recall: cue provenance, bounds, no fabricated timing, independent note/health/mood passed')
