import assert from 'node:assert/strict'
import { recordedTaskPatterns, taskOutcome } from '../src/lib/taskOutcomes.js'

const t = (props = {}) => ({ id: 'r', kind: 'recurring', title: 'Review', startMs: 0, endMs: 1, ...props })
const opt = { now: 5 }
const classify = x => taskOutcome(t(x), 5)
assert.equal(classify({}), 'unknown')
assert.equal(classify({ hasRecord: true, done: false }), 'unknown', 'uncheck is not a recorded miss')
assert.equal(classify({ done: true, assumed: true, hasRecord: true }), 'unknown', 'clock ticks are not recorded completions')
assert.equal(classify({ done: true }), 'unknown', 'done without provenance is uncertain')
assert.equal(classify({ done: true, hasRecord: true }), 'done')
assert.equal(classify({ notDone: true, done: true, assumed: true }), 'missed', 'explicit mark suppresses inferred tick')
assert.equal(classify({ notDone: true, explicitCompletion: true }), 'done', 'explicit completion supersedes stale miss note')
assert.equal(classify({ notDone: false, hasRecord: true, done: false }), 'unknown', 'undoing a miss makes the outcome unobserved again')
for (const state of [{ block: true }, { canceled: true }, { deferred: true }, { openTimer: true }, { endMs: 6 }, { startMs: 6 }, { endMs: null }, { endKnown: false }]) {
  assert.equal(classify({ notDone: true, ...state }), null)
}
const missed = t({ notDone: true })
const done = t({ done: true, hasRecord: true })
const d = {
  '2026-12-11': [missed, missed, t({ id: 'another', notDone: true })],
  '2026-12-12': [missed],
  '2026-12-13': [missed, done],
  '2026-12-14': [t({ done: true, assumed: true })],
  '2026-12-15': [t({ notDone: true, deferred: true }), t({ notDone: true, kind: 'commitment' })],
}
assert.deepEqual(recordedTaskPatterns(d, opt), { patterns: [], observed: 3, unknown: 2 })
d['2026-12-16'] = [missed]
d['2026-12-17'] = [done]
const result = recordedTaskPatterns(d, opt)
assert.equal(result.patterns.length, 1)
assert.equal(result.patterns[0].recorded, 4)
assert.deepEqual(result.patterns[0].missedDates, ['2026-12-11', '2026-12-12', '2026-12-16'])
assert.deepEqual(result.patterns[0].doneDates, ['2026-12-17'])
assert.deepEqual(result.patterns[0].unknownDates, ['2026-12-13', '2026-12-14'])
console.log('Task outcome checks passed (explicit, unchecked, assumed, exclusion, dedupe, threshold and dates).')
