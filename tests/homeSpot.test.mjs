// Home is the spot you sleep at, so getting home after work is noticed even
// when no saved place is called Home (lib/homeSpot.js).
import assert from 'node:assert/strict'
import { homeSpot, isHomeStop } from '../src/lib/homeSpot.js'

const DAY = new Date(2026, 11, 10).getTime(), H = 3600000
const HOME = { lat: 44.0486, lng: -92.4924 }, WORK = { lat: 44.0210, lng: -92.4660 }
const stops = []
for (let d = 5; d >= 1; d--) {
  const s = DAY - d * 86400000
  stops.push({ ...HOME, start: s - 6 * H, end: s + 9.5 * H }, { ...WORK, start: s + 9.5 * H, end: s + 18 * H })
}
const home = homeSpot(stops, { dayStartMs: DAY })
assert.ok(home && Math.abs(home.lat - HOME.lat) < 1e-6, 'home is where the nights are')
assert.equal(isHomeStop({ ...HOME, start: DAY + 18.8 * H, end: null, name: '' }, home), true, 'an unnamed stay at home counts')
assert.equal(isHomeStop({ ...WORK, start: DAY + 9 * H, end: null, name: '' }, home), false, 'work is not home')
assert.equal(isHomeStop({ name: 'Home', lat: 0, lng: 0 }, null), true, 'a place called Home counts')
assert.equal(homeSpot(stops.slice(-2), { dayStartMs: DAY }), null, 'one night is not enough to tell')
console.log('homeSpot: ok')
