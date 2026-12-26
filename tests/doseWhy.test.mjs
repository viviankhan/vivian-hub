// Something you wrote that may be why a dose was missed (src/lib/doseWhy.js).
import assert from 'node:assert/strict'
import { doseClue } from '../src/lib/doseWhy.js'
const now = Date.parse('2026-11-06T09:00:00Z')
const on = (day, text, mood) => ({ at: `2026-${day}T12:00:00Z`, text, mood })
const find = (...texts) => doseClue({ texts, title: 'Zentrol', dueMs: now - 3600000, now })?.text ?? null
assert.equal(find(on('11-01', 'Pharmacy still hasn’t filled it')), 'Pharmacy still hasn’t filled it')
assert.equal(find(on('11-01', 'Ran out of coffee')), null, 'running out of something else is no reason')
assert.equal(find(on('11-01', 'insurance for the car went up')), null, 'nor is other insurance')
assert.equal(find(on('11-01', 'Doctor went fine', 4)), null, 'an ordinary visit is no reason')
assert.equal(find(on('11-01', 'Doctor again today', 1)), 'Doctor again today', 'a low mood about care counts')
assert.equal(find(on('11-01', 'so frustrated with this clinic')), 'so frustrated with this clinic')
assert.equal(find(on('11-05', 'so frustrated with this clinic'), on('10-30', 'need a refill of Zentrol')), 'need a refill of Zentrol', 'about the medication before care in general')
assert.equal(find(on('09-01', 'need a refill of Zentrol')), null, 'too long ago')
assert.equal(find(on('11-07', 'need a refill of Zentrol')), null, 'not yet written')
assert.equal(doseClue(), null)
console.log('  ok   doseWhy')
