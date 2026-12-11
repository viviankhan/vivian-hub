// Focus step times saved from two devices: each keeps the other's runs and
// sub-steps (step_times goes through merge3 via dbMergeSet).
import assert from 'node:assert/strict'
import { merge3 } from '../src/lib/merge3.js'
import { addRun } from '../src/lib/stepTimer.js'

const runA = { key: 't1:s1', ms: 300000, at: 1 }
const runB = { key: 't1:s2', ms: 120000, at: 2 }
const runC = { key: 't2:s1', ms: 60000, at: 3 }
const base = { runs: [runA], subs: { t1: { s1: [{ id: 'x', text: 'rinse' }, { id: 'y', text: 'spin' }] } } }

// Phone timed a step while the laptop moved a sub-step out (the to-do catcher).
const phone = { ...base, runs: addRun(base.runs, runB) }
const laptop = { runs: [runA], subs: { t1: { s1: [{ id: 'x', text: 'rinse' }] } } }
assert.deepEqual(merge3(base, phone, laptop), { runs: [runA, runB], subs: { t1: { s1: [{ id: 'x', text: 'rinse' }] } } })

// Both timed steps: both runs stay.
const laptop2 = { ...base, runs: addRun(base.runs, runC) }
assert.deepEqual(merge3(base, phone, laptop2).runs, [runA, runC, runB])

// Laptop added a sub-step to another task while the phone added one here.
const phone3 = { ...base, subs: { t1: { s1: [...base.subs.t1.s1, { id: 'z', text: 'dry' }] } } }
const laptop3 = { ...base, subs: { ...base.subs, t2: { s1: [{ id: 'q', text: 'pack' }] } } }
assert.deepEqual(merge3(base, phone3, laptop3).subs, {
  t1: { s1: [{ id: 'x', text: 'rinse' }, { id: 'y', text: 'spin' }, { id: 'z', text: 'dry' }] },
  t2: { s1: [{ id: 'q', text: 'pack' }] },
})

console.log('stepTimesMerge: ok')
