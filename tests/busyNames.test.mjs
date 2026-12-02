// Names for Mayo Outlook free/busy blocks (src/lib/busyNames.js).
import assert from 'node:assert/strict'
import { busyNameFor } from '../src/lib/busyNames.js'

const ev = (startDate, startTime, endTime, summary = 'Busy') => ({ summary, startDate, startTime, endTime, allDay: false })

// Immunology Class repeats Tue/Thu 2–4 PM, any week.
assert.equal(busyNameFor(ev('2026-12-01', '14:00', '16:00')), 'Immunology Class')
assert.equal(busyNameFor(ev('2026-12-03', '14:00', '16:00')), 'Immunology Class')
assert.equal(busyNameFor(ev('2027-01-12', '14:00', '16:00')), 'Immunology Class')
assert.equal(busyNameFor(ev('2026-12-02', '14:00', '16:00')), null) // Wednesday
// One-offs only on their day.
assert.equal(busyNameFor(ev('2026-12-02', '16:00', '17:00')), 'CLL lab meeting')
assert.equal(busyNameFor(ev('2026-12-09', '16:00', '17:00')), null)
assert.equal(busyNameFor(ev('2026-12-01', '13:00', '14:00', 'Tentative')), 'Immunology WIP Seminar Series')
assert.equal(busyNameFor(ev('2026-12-01', '13:00', '14:00', 'Free')), 'Canceled: Current Topics in Immunology Journal Club')
assert.equal(busyNameFor(ev('2026-12-03', '12:00', '13:00', 'Free')), 'Canceled: Immunology Grand Rounds')
// Small time drift still matches; a different slot doesn't.
assert.equal(busyNameFor(ev('2026-12-01', '14:05', '15:55')), 'Immunology Class')
assert.equal(busyNameFor(ev('2026-12-01', '09:00', '10:30', 'Tentative')), 'Mouse Handling and Blood Collection Training')
assert.equal(busyNameFor(ev('2026-12-08', '09:00', '10:30')), null)
assert.equal(busyNameFor(ev('2026-12-01', '07:00', '08:00')), null)
// Real titles are never renamed.
assert.equal(busyNameFor(ev('2026-12-01', '14:00', '16:00', 'Piano lesson')), null)
assert.equal(busyNameFor({ ...ev('2026-12-01', null, null), allDay: true }), null)
console.log('busyNames: ok')
