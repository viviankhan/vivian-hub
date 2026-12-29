// How long it normally takes to get somewhere, and the reminder that says so
// (lib/leaveTimes.js). Everything here is made up.
import assert from 'node:assert/strict'
import { usualTrips, whereItIs, leaveReminders, LEAD_MINS } from '../src/lib/leaveTimes.js'
import { checkinStops } from '../src/lib/placeStamps.js'

const HOME = { name: 'Home', lat: 10, lng: 10, radius: 100 }, LOT = { name: 'Lot', lat: 10.02, lng: 10 }
const LAB = { name: 'Lab, Townsville', lat: 10.06, lng: 10, radius: 300 }
const at = (day, h, m) => new Date(2026, 2, day, h, m).getTime()
const ping = (day, h, m, p) => ({ kind: 'ping', at: new Date(at(day, h, m)).toISOString(), lat: p.lat, lng: p.lng })
const road = { lat: 10.01, lng: 10 }, bus = { lat: 10.04, lng: 10 }, block = { lat: 10.0018, lng: 10 }
// Home, once round the block with the dog, off at 8:30, a wait at the lot, the bus, there `took` minutes later; back at 6.
const day = (d, took) => [ping(d, 7, 0, HOME), ping(d, 7, 40, block), ping(d, 8, 0, HOME), ping(d, 8, 30, road), ping(d, 8, 34, LOT), ping(d, 8, 42, bus), ping(d, 8, 30 + took, LAB),
  ping(d, 18, 0, bus), ping(d, 18, 10, LOT), ping(d, 18, 20, road), ping(d, 18, 25, HOME)]
const read = (evs) => usualTrips(checkinStops(evs, [HOME, LOT, LAB], { now: at(20, 0, 0) }))
const trip = (ts, a, b) => ts.find(t => t.from.name === a && t.to.name === b)

const three = read([...day(2, 24), ...day(3, 20), ...day(4, 32)])
assert.equal(trip(three, 'Home', 'Lab').mins, 24, 'the middle one, so one slow morning does not change it')
assert.equal(trip(three, 'Home', 'Lab').n, 3)
assert.equal(trip(three, 'Lab', 'Home').mins, 25, 'the way back is its own')
assert.ok(!three.some(t => t.from.name === 'Lot'), 'the lot is on the way, not somewhere you set off from')
assert.deepEqual(read([...day(2, 24), ...day(3, 20)]), [], 'two trips are not "normally"')
assert.deepEqual(usualTrips([]), [])

const work = { id: 'w', title: 'Work', block: true, startMs: at(9, 8, 30), endMs: at(9, 17, 0), place: LAB }
const meet = { id: 'm', title: 'Group meeting', fixed: true, startMs: at(9, 9, 0), endMs: at(9, 10, 0), place: null, where: null, done: true, assumed: true }
assert.equal(whereItIs(meet, [work]), LAB, 'a meeting inside Work is at work')
assert.equal(whereItIs({ ...meet, title: 'Zoom with Ann' }, [work]), null)
assert.equal(whereItIs({ ...meet, where: { kind: 'set', name: 'Bravo' } }, [work]), null, 'it says it is somewhere else')

const q = (rows, x = {}) => leaveReminders({ days: [{ date: '2026-03-09', rows, ...x }], trips: three, now: at(9, 6, 0) })
const [r, ...rest] = q([work, meet])
assert.equal(rest.length, 0)
assert.equal(r.name, 'You have Group meeting at 9 AM')
assert.equal(r.body, 'It normally takes you 24 min after leaving your apartment to get there.')
assert.equal(r.at, at(9, 9, 0) - (24 + LEAD_MINS) * 60000)
assert.equal(r.place.name, 'Home', 'sent only if you are still there')
assert.ok(r.trigger)
for (const x of [{ fixed: false }, { removed: true }, { notDone: true }, { assumed: false }]) assert.equal(q([work, { ...meet, ...x }]).length, 0, JSON.stringify(x))
assert.equal(q([work, meet], { remote: true }).length, 0, 'working from home')
assert.equal(q([meet]).length, 0, 'no known place, nothing said')
assert.equal(leaveReminders({ days: [{ date: '2026-03-09', rows: [work, meet] }], trips: three, now: at(9, 8, 30) }).length, 0, 'too late to say')
console.log('leaveTimes: ok')
