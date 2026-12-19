import assert from 'node:assert/strict'
import { extractAvailabilityOptions } from '../src/lib/availabilityFromPhoto.js'
const today = new Date(2026, 11, 19, 12)
const get = s => extractAvailabilityOptions(s, today)
const lines = get('Subject: Meeting\n• Monday, Dec 21st 11am–12:30pm\n1/5 2:30–3:00 p.m.\n2/30/2027 10:00 AM – 11:00 AM\n2026-12-21 11:00 AM – 12:30 PM')
assert.deepEqual(lines, { lines:['2026-12-21 11:00 AM – 12:30 PM','2027-01-05 2:30 PM – 3:00 PM'], hasZone:false, guessedYear:true })
assert.equal(get('Times are EST\n2026-12-21 11:00 AM – 12:00 PM').hasZone, true)
assert.equal(get('Dec 21, 2026 at 13:00 to 14:00').guessedYear, false)
assert.deepEqual(get('Dec 21, 2026 at 13:00 to 14:00').lines, ['2026-12-21 13:00 – 14:00'])
assert.deepEqual(get('Dec 21 9:00 – 10:00').lines, [])
assert.deepEqual(get('2026-12-21 11:00 PM – 2:00 AM').lines, [])
assert.deepEqual(get('Not a time; Dec 21 9 AM to 10 AM maybe').lines, [])
console.log('photo availability: 7 assertions passed')
