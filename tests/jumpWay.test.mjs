// The small jump button on Today goes by where you are against now.
import assert from 'node:assert/strict'
import { jumpWay } from '../src/lib/jumpWay.js'
const at = (down, y, more = {}) => jumpWay({ down, y, max: 3000, now: 1500, ends: true, ...more })
assert.equal(at(true, 400), 'now', 'above now, down: now')
assert.equal(at(true, 2200), 'bottom', 'below now, down: the bottom')
assert.equal(at(false, 2200), 'now', 'below now, up: now')
assert.equal(at(false, 400), 'top', 'above now, up: the top')
assert.equal(at(true, 1510), 'bottom', 'at now, down goes on to the bottom')
assert.equal(at(false, 1490), 'top', 'at now, up goes on to the top')
assert.equal(at(true, 3000), null, 'nothing to offer at the bottom')
assert.equal(at(false, 0), null, 'nor at the top')
assert.equal(at(false, 500, { now: -200 }), 'now', 'now near the very top still counts')
assert.equal(at(false, 2990, { now: 3400 }), 'top', 'now near the very bottom: already there')
assert.equal(at(true, 500, { now: null }), 'bottom', 'a day with no now')
assert.equal(at(true, 500, { now: null, away: true }), 'now', 'another day: down goes back to now')
assert.equal(jumpWay({ down: true, y: 500, max: 3000 }), null, 'other pages: up only, as before')
assert.equal(jumpWay({ down: false, y: 500, max: 3000 }), 'top')
console.log('jumpWay: ok')
