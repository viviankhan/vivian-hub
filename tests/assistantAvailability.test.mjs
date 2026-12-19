import assert from 'node:assert/strict'
import { isAvailabilityQuestion, offeredWindows, compareOfferedWindows } from '../src/lib/assistantAvailability.js'

assert.equal(isAvailabilityQuestion('What’s my availability?'), true)
assert.equal(isAvailabilityQuestion('Am I free?'), true)
assert.equal(isAvailabilityQuestion('Add my availability to the calendar'), false)
assert.equal(offeredWindows('2026-02-30 9:00 AM – 9:30 AM'), null)
assert.equal(offeredWindows('2026-12-19 9:00 – 9:30 PM'), null)
assert.equal(offeredWindows('2026-12-19 09:30 – 09:00'), null)
assert.equal(offeredWindows('2026-12-19 25:00 – 25:30'), null)
assert.equal(offeredWindows('2026-12-19 09:00 – 09:30\nDec19 at noon'), null)
const [a, b] = offeredWindows('What’s my availability?\n2026-12-19 9:00 AM – 9:30 AM\n2026-12-19 09:30 – 10:00')
assert.equal(a.endMs, b.startMs)
const busy = { startMs:a.startMs, endMs:a.endMs, title:'Office hour' }
assert.deepEqual(compareOfferedWindows([a,b], () => [busy]).map(r => r.title),
  ['Overlaps your schedule', 'No overlap found in Bloom'])
assert.equal(compareOfferedWindows([b], () => [{ ...busy, openTimer:true, endMs:null }])[0].text, 'Office hour')
console.log('assistant availability: date/time validation and overlap checks passed')
