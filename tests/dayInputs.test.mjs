// Conditions, time away, what was booked and songs, as days, on made-up records.
import assert from 'node:assert/strict'
import { awayMinutes, bookedMinutes, conditionDays, playCounts } from '../src/lib/dayInputs.js'
const at = (d, h) => new Date(2026, 11, d, h).getTime(), iso = (d, h) => new Date(at(d, h)).toISOString(), D = (n) => `2026-12-${String(n).padStart(2, '0')}`
const effects = [{ id: 'a', name: 'Sore knee', kind: 'physical' }, { id: 'b', name: 'Well-rested', kind: 'physical' }, { id: 'c', name: 'Anxious', kind: 'mental' }]
const cd = conditionDays({ effects: [...effects, { id: 'a2', name: 'sore knee ', kind: 'physical' }], now: at(9, 12), checkins: [{ ts: iso(1, 9) }, { ts: iso(2, 9) }], episodes: [{ effectId: 'a', start: iso(2, 20), end: iso(3, 2) }, { effectId: 'b', start: iso(3, 9), end: iso(3, 10) }, { effectId: 'c', start: iso(4, 9), end: iso(4, 10) }, { effectId: 'a2', start: iso(3, 3), end: iso(3, 4) }] })
assert.deepEqual(Object.keys(cd.each), ['a', 'b', 'c'], 'two with the same name are one')
assert.deepEqual({ sore: cd.sore, well: cd.well }, { sore: { [D(1)]: 0, [D(2)]: 1, [D(3)]: 1, [D(4)]: 0 }, well: { [D(1)]: 0, [D(2)]: 0, [D(3)]: 1, [D(4)]: 0 } }, 'good and hard ones are kept side by side, and a day with nothing logged is unknown')
const home = { lat: 10, lng: 10 }, far = { lat: 11, lng: 11 }
const away = awayMinutes([{ ...home, start: at(1, 0), end: at(1, 10) }, { ...far, start: at(1, 10), end: at(1, 16) }, { ...home, start: at(1, 16), end: at(4, 9), days: [D(1), D(2)] }, { ...far, start: at(5, 8), end: at(5, 10) }, { ...far, start: at(6, 0), end: at(7, 12) }], home, { now: at(9, 12) })
assert.equal(away[D(2)], 0, 'a day at home the phone checked in on'); assert.ok(!(D(3) in away), 'a day in a long stop with no word is unknown')
assert.ok(!(D(5) in away) && !(D(6) in away), 'little known, or a phone gone quiet away from home, is unknown')
const p = bookedMinutes([{ id: 'c-1', date: D(1), text: 'Dentist', time: '10:00', durationMins: 60, createdAt: iso(1, 8) }, { id: 'c-pl-1', date: D(1), text: 'Shop', time: '15:00', durationMins: 90 }, { id: 'c-2', date: D(1), text: 'Morning', time: '09:00', durationMins: 120 }, { id: 'c-4', date: D(1), text: 'Any time', durationMins: 30 }, { id: 'c-5', date: D(1), text: 'Drove home', time: '17:00', durationMins: 30, createdAt: iso(1, 19) }, { id: 'c-3', date: D(2), text: 'Sleep', time: '22:00', durationMins: 480 }])
assert.deepEqual(p, { [D(1)]: 120 }, 'what overlaps counts once; a place the phone noted, one added after, and sleep were never booked')
assert.deepEqual(playCounts([{ at: at(1, 9) }, { at: at(1, 10) }, {}]), { [D(1)]: 2 })
console.log('Day inputs: all passed')
