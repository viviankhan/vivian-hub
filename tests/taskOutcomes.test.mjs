import assert from 'node:assert/strict'
import { recordedTaskPatterns, taskOutcome } from '../src/lib/taskOutcomes.js'
import { activeFocusPause, finalInsightEnd, observedInsightEnd, publishInsightExclusions, temporaryInsightExclusions } from '../src/lib/insightSchedule.js'

import { recurringOccurrence } from '../src/lib/occurrences.js'

const t = (props = {}) => ({ id:'r', kind:'recurring', title:'Review', startMs:0, endMs:1, ...props })
const opt = { now:5 }
const classify = x => taskOutcome(t(x), 5)
assert.equal(classify({}), 'unchecked')
assert.equal(classify({ hasRecord:true, done:false }), 'unchecked', 'an empty circle is only that')
assert.equal(classify({ done:true, assumed:true, hasRecord:true }), 'auto', 'clock ticks are not unchecked')
assert.equal(classify({ done:true }), 'auto', 'a visible subjective check is not considered missed')
assert.equal(classify({ done:true, hasRecord:true }), 'done')
assert.equal(classify({ notDone:true, done:true, assumed:true }), 'marked', 'explicit mark suppresses inferred tick')
assert.equal(classify({ notDone:true, explicitCompletion:true }), 'done', 'explicit completion supersedes stale mark')
assert.equal(classify({ notDone:false, hasRecord:true, done:false }), 'unchecked', 'clearing note leaves schedule-based inference')
assert.equal(classify({ createdMs:2 }), null, 'no inferred outcomes before schedule existed')
assert.equal(classify({ createdMs:2, explicitCompletion:true }), 'done', 'retain historical recorded outcome')
for (const state of [{ block:true }, { canceled:true }, { cut:true }, { removed:true }, { deferred:true }, { openTimer:true }, { endMs:6 }, { startMs:6 }, { endMs:null }, { endMs:0 }, { endKnown:false }]) {
  assert.equal(classify({ notDone:true, ...state }), null)
}
for (const kind of ['commitment', 'recurring']) assert.equal(classify({ notDone:true, didntHappen:true, kind }), 'marked', 'the old “Cancel task” means the same now')
assert.equal(classify({ notDone:true, dose:true }), 'marked', 'a skipped dose is the same thing too')
assert.equal(classify({ notDone:true, didntHappen:true, kind:'commitment', explicitCompletion:true }), 'done')
assert.equal(classify({ notDone:true, kind:'commitment' }), 'marked', 'older marks still count')
const marked = t({ notDone:true })
const checked = t({ done:true, hasRecord:true })
const d = {
  '2026-12-11': [marked, marked, t({ id:'another', notDone:true })],
  '2026-12-12': [t()],
  '2026-12-13': [marked, checked],
  '2026-12-14': [t({ done:true, assumed:true })],
  '2026-12-15': [t({ notDone:true, deferred:true }), t({ notDone:true, kind:'commitment' })],
}
assert.deepEqual(recordedTaskPatterns(d, opt).totals, { marked:3, unchecked:1, done:0, auto:1, ambiguous:1 })
assert.deepEqual(recordedTaskPatterns(d, opt).patterns, [], 'two misses for recurring series is below threshold')
assert.equal(recordedTaskPatterns(d, opt).oneOffMisses.length, 1)
d['2026-12-16'] = [t()]
assert.deepEqual(recordedTaskPatterns(d, opt).patterns, [], 'empty circles never add up to a pattern')
d['2026-12-18'] = [marked]; d['2026-12-19'] = [marked]
d['2026-12-17'] = [checked]
const result = recordedTaskPatterns(d, opt)
assert.equal(result.patterns.length, 1)
assert.equal(result.patterns[0].eligible, 5)
assert.deepEqual(result.patterns[0].missedDates, ['2026-12-11', '2026-12-18', '2026-12-19'])
assert.deepEqual(result.patterns[0].markedMissedDates, ['2026-12-11', '2026-12-18', '2026-12-19'])
assert.deepEqual(result.patterns[0].uncheckedDates, ['2026-12-12','2026-12-16'])
assert.deepEqual(result.patterns[0].doneDates, ['2026-12-17'])
assert.deepEqual(result.patterns[0].autoDates, ['2026-12-14'])
assert.deepEqual(result.patterns[0].unknownDates, ['2026-12-13'])
const muted = recordedTaskPatterns(d, { ...opt, answered: { 'pattern:r:off': 1 } })
assert.deepEqual(muted.patterns, result.patterns, 'legacy prompt mute never hides dated Insights evidence')
assert.deepEqual(muted.totals, result.totals, 'mute never hides or rewrites aggregate observations')
assert.deepEqual(muted.oneOffMisses, result.oneOffMisses, 'individual outcomes are untouched')
publishInsightExclusions('2026-12-11', ['cut','held'])
assert.equal(temporaryInsightExclusions('2026-12-11').has('cut'), true)
assert.equal(temporaryInsightExclusions('2026-12-12'), null, 'do not leak an exclusion to a different date')
publishInsightExclusions('2026-12-11', [])
assert.equal(temporaryInsightExclusions('2026-12-11').has('cut'), false, 'putting a task back restores eligibility')
const day = '2026-12-17', now = new Date(day + 'T12:00:00').getTime()
const at = time => new Date(day + 'T' + time.padStart(5, '0') + ':00').getTime()
const paused = { [day + ':r']:{ pausedAt:now - 60000 }, ['2026-12-16:r']:{ pausedAt:now - 86400000 } }
assert.equal(activeFocusPause(day, 'r', paused, now), true)
assert.equal(activeFocusPause('2026-12-16', 'r', paused, now), false)
paused[day + ':r'].closedAt = now
assert.equal(activeFocusPause(day, 'r', paused, now), false)
assert.equal(classify({ pausedFocus:true }), null)
assert.equal(classify({ pausedFocus:true, explicitCompletion:true }), 'done')
const split = { id:'x', durationMins:20, extraSlots:[{ time:'11:00', durationMins:15 }] }
assert.equal(finalInsightEnd(split, { startMs:at('09:00'), at }).endMs, at('11:15'))
const shiftedSlot = finalInsightEnd({ ...split, extraSlots:[{time:'13:00',durationMins:15}] }, { startMs:at('09:00'), at })
assert.equal(shiftedSlot.endMs, at('13:15'))
assert.equal(taskOutcome({ ...t(), startMs:at('09:00'), ...shiftedSlot }, now), null)
assert.equal(taskOutcome({ ...t(), startMs:at('09:00'), ...shiftedSlot }, at('13:15')), 'unchecked')
assert.equal(finalInsightEnd({ ...split, extraSlots:[{time:'11:00'}] }, {startMs:at('09:00'), at}).endKnown, false)
const o = recurringOccurrence({ id:'r', label:'09:00 — New repeat', createdAt:day+'T10:30:00', startDate:day }, day)
assert.equal(o.createdAt, day+'T10:30:00')
assert.equal(taskOutcome({ ...o, startMs:at('09:00'), endMs:at('09:30'), createdMs:Date.parse(o.createdAt) }, now), null)
console.log('Task outcome checks passed: expired unchecks, explicit marks, completion provenance, one-offs, and exclusions.')

publishInsightExclusions('2026-12-08', [], [['x', at('09:00'), 20, at('09:45')]])
assert.equal(observedInsightEnd('2026-12-08', 'x', at('09:00'), 20), at('09:45'))
assert.equal(observedInsightEnd('2026-12-08', 'x', at('09:15'), 20), null)
assert.equal(observedInsightEnd('2026-12-08', 'x', at('09:00'), 30), null)
assert.equal(observedInsightEnd('2026-12-07', 'x', at('09:00'), 20), null)
