// Arrive/leave from an iPhone Shortcut (src/lib/placeStamps.js): a day runs
// from its first arrival to its last departure, by local day, so stepping out
// for lunch doesn't end work and a stray departure can't start anything.
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

process.env.TZ = 'America/Chicago'
const REPO = fileURLToPath(new URL('..', import.meta.url))
const P = await import(resolve(REPO, 'src/lib/placeStamps.js'))

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const at = (s) => new Date(s).toISOString()
const ms = (s) => Date.parse(s)
const ev = (kind, s, task_id = 'r-work') => ({ task_id, kind, at: at(s) })

console.log('\n— a day at work —')
eq('arrived, still there', P.placeStamps([ev('arrive', '2026-10-28T09:42')]),
  { 'r-work@2026-10-28': { start: ms('2026-10-28T09:42'), end: null } })
eq('arrived and left', P.placeStamps([ev('arrive', '2026-10-28T09:42'), ev('leave', '2026-10-28T17:55')]),
  { 'r-work@2026-10-28': { start: ms('2026-10-28T09:42'), end: ms('2026-10-28T17:55') } })
eq('lunch out and back: first arrival to last departure', P.placeStamps([
  ev('arrive', '2026-10-28T09:42'), ev('leave', '2026-10-28T12:01'),
  ev('arrive', '2026-10-28T12:40'), ev('leave', '2026-10-28T18:10')]),
  { 'r-work@2026-10-28': { start: ms('2026-10-28T09:42'), end: ms('2026-10-28T18:10') } })
eq('back from lunch and still there: no end yet', P.placeStamps([
  ev('arrive', '2026-10-28T09:42'), ev('leave', '2026-10-28T12:01'), ev('arrive', '2026-10-28T12:40')]),
  { 'r-work@2026-10-28': { start: ms('2026-10-28T09:42'), end: null } })

console.log('\n— edges —')
eq('a departure with no arrival that day is ignored', P.placeStamps([ev('leave', '2026-10-28T08:00')]), {})
eq('days are local: 11pm CDT stays on its own day', Object.keys(P.placeStamps([ev('arrive', '2026-10-28T23:00')])), ['r-work@2026-10-28'])
eq('separate items and days stay apart', Object.keys(P.placeStamps([
  ev('arrive', '2026-10-27T09:30'), ev('arrive', '2026-10-28T09:30'), ev('arrive', '2026-10-28T10:00', 'c-1')])).sort(),
  ['c-1@2026-10-28', 'r-work@2026-10-27', 'r-work@2026-10-28'])
eq('junk rows are skipped', P.placeStamps([{ task_id: 'r-work', kind: 'arrive', at: 'nope' }, { kind: 'arrive', at: at('2026-10-28T09:00') }]), {})

// ── Check-ins: one link for every automation ─────────────────────
// A commute, every automation running Bloom check-in. Pins are ~1 km apart
// except the desk and its parking lot, which sit 120 m apart.
const HOME = { name: 'Maple Court', lat: 45.4029, lng: -87.8517 }
const LOT = { name: 'Harborview lot', lat: 45.3947, lng: -87.8485 }
const DESK = { name: 'Harborview desk', lat: 45.3936, lng: -87.8486, radius: 50 }
const SUMMIT = { name: 'Summit', lat: 45.4129, lng: -87.8317 }
const PLACES = [HOME, LOT, DESK, SUMMIT]
const ping = (s, p, dLat = 0) => ({ kind: 'ping', lat: p.lat + dLat, lng: p.lng, at: at(s) })
const BUS = { lat: 45.3989, lng: -87.8507 }   // between home and work, nowhere named
const day = [
  ping('2026-11-05T07:50', HOME),          // leave Heritage (still by the door)
  ping('2026-11-05T08:10', LOT),           // arrive in the lot
  ping('2026-11-05T08:15', BUS),           // bus leaves the lot
  ping('2026-11-05T08:35', DESK, 0.0001),  // get to the desk (GPS a bit off)
  ping('2026-11-05T17:05', DESK),          // leave Harborview
  ping('2026-11-05T17:12', LOT),           // leave the lot
  ping('2026-11-05T17:40', HOME),          // home
]
const stops = P.checkinStops(day, PLACES)
console.log('\n— a day of check-ins —')
eq('each stop runs until the next check-in somewhere else',
  stops.map(s => [s.name || '(somewhere else)', new Date(s.start).toTimeString().slice(0, 5), s.end && new Date(s.end).toTimeString().slice(0, 5)]),
  [['Maple Court', '07:50', '08:10'], ['Harborview lot', '08:10', '08:15'], ['(somewhere else)', '08:15', '08:35'],
   ['Harborview desk', '08:35', '17:12'], ['Harborview lot', '17:12', '17:40'], ['Maple Court', '17:40', null]])
eq('the desk and the lot next to it stay apart', P.placeForCheckin({ lat: LOT.lat, lng: LOT.lng }, PLACES).name, 'Harborview lot')
eq('a repeat check-in at the same place doesn\'t split the stop',
  P.checkinStops([ping('2026-11-05T09:00', SUMMIT), ping('2026-11-05T10:30', SUMMIT)], PLACES).length, 1)
eq('arrive/leave rows without a location are left out', P.checkinStops([ev('arrive', '2026-11-05T09:00')], PLACES), [])

console.log('\n— located items from check-ins —')
const work = { id: 'r-work', location: { lat: 45.39364, lng: -87.84859 } }
eq('Work runs from reaching the desk to leaving it', P.locatedStamps(stops, [work]),
  { 'r-work@2026-11-05': { start: ms('2026-11-05T08:35'), end: ms('2026-11-05T17:12') } })
eq('the lot 120 m away isn\'t work', Object.keys(P.locatedStamps(P.checkinStops([ping('2026-11-05T08:10', LOT), ping('2026-11-05T08:15', BUS)], PLACES), [work])), [])
eq('still at the desk: no end yet', P.locatedStamps(P.checkinStops(day.slice(0, 4), PLACES), [work]),
  { 'r-work@2026-11-05': { start: ms('2026-11-05T08:35'), end: null } })
const lunch = [...day.slice(0, 4), ping('2026-11-05T12:00', BUS), ping('2026-11-05T12:40', DESK), ...day.slice(4)]
eq('lunch out and back keeps one workday', P.locatedStamps(P.checkinStops(lunch, PLACES), [work]),
  { 'r-work@2026-11-05': { start: ms('2026-11-05T08:35'), end: ms('2026-11-05T17:12') } })

// ── On the bus: sparse check-ins, far apart, minutes apart ────────
console.log('\n— riding —')
{
  const { dayPath } = await import(resolve(REPO, 'src/lib/dayPath.js'))
  const store = {}
  globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) } }
  globalThis.window = { dispatchEvent() {} }; globalThis.Event = class { constructor(t) { this.type = t } }
  const R = await import(resolve(REPO, 'src/lib/ride.js'))
  const how = { modeOf: R.tripMode, modeLabel: (m) => R.modeMeta(m).label }
  const road = (s, lat, lng) => ({ kind: 'ping', lat, lng, at: at(s) })
  // As seen a minute after the last check-in (so a trip still under way is still a trip).
  const seenAs = (evs, now) => P.checkinStops(evs, PLACES, { now: now ?? Math.max(...evs.map(e => Date.parse(e.at))) + 60000 })
  // Leaves home 9:38; the phone reports from the highway at 9:40 and 9:51, ~5 km apart.
  const riding = [ping('2026-12-07T09:38', HOME), road('2026-12-07T09:40', 45.4109, -87.8517), road('2026-12-07T09:51', 45.4559, -87.8517)]
  const st = seenAs(riding)
  eq('two far-apart check-ins on the road are one trip, not two places', st.length, 2)
  eq('it is a trip at vehicle speed, from home', [st[1].trip, st[1].speed >= P.RIDE_SPEED, st[1].start, st[1].end, st[1].from === st[0].key, st[1].track.length], [true, true, ms('2026-12-07T09:40'), null, true, 2])
  const opts = { from: ms('2026-12-07T00:00'), to: ms('2026-12-08T00:00'), nameOf: () => 'US 52;US 63', ...how }
  const live = dayPath(st, { ...opts, now: ms('2026-12-07T09:52') }).at(-1)
  eq('on wheels with nothing else known: the car', [live.label, live.mode, live.kind, live.ongoing, live.start], ['In the car', 'car', 'travel', true, ms('2026-12-07T09:40')])
  eq('tell it once that this was the bus', R.labelTrip(st[1], 'bus'), true)
  eq('and the trip reads as the bus', dayPath(st, { ...opts, now: ms('2026-12-07T09:52') }).at(-1).label, 'On the bus')
  // Next morning: same road, check-ins at other points along it.
  const next = seenAs([ping('2026-12-08T09:35', HOME), road('2026-12-08T09:39', 45.4149, -87.8519), road('2026-12-08T09:47', 45.4429, -87.8515)])
  eq('the same route another day is the bus by itself', R.tripMode(next[1]), 'bus')
  // The way back runs the route the other way.
  const back = seenAs([road('2026-12-08T18:00', 45.4559, -87.8517), road('2026-12-08T18:08', 45.4229, -87.8517)])
  eq('and so is the ride back along it', R.tripMode(back[0]), 'bus')
  // Somewhere else entirely, on wheels: still the car.
  const errand = seenAs([ping('2026-12-08T12:00', HOME), road('2026-12-08T12:04', 45.4029, -87.8217), road('2026-12-08T12:10', 45.4029, -87.7817)])
  eq('a different road is the car', R.tripMode(errand[1]), 'car')
  // A drive that only shares the first stretch of the bus road is not the bus.
  const fork = seenAs([ping('2026-12-08T14:00', HOME), road('2026-12-08T14:03', 45.4129, -87.8517), road('2026-12-08T14:08', 45.4229, -87.8117), road('2026-12-08T14:13', 45.4229, -87.7717)])
  eq('sharing only the start of the bus road is still the car', R.tripMode(fork[1]), 'car')
  const stale = dayPath(st, { ...opts, now: ms('2026-12-07T10:30') }).at(-1)
  eq('no word from the phone for a while: a place again, not a ride', [stale.kind, stale.label], ['stay', 'US 52;US 63'])
  // Gets off and stays put near a stop nobody named.
  const off = [...riding, road('2026-12-07T09:58', 45.4629, -87.8517), road('2026-12-07T10:01', 45.4630, -87.8517), road('2026-12-07T10:06', 45.4630, -87.8518), road('2026-12-07T10:20', 45.4630, -87.8517)]
  const st2 = seenAs(off)
  eq('sitting still ends the ride', [st2.length, st2[1].end, st2[2].trip || false, st2[2].end], [3, ms('2026-12-07T09:58'), false, null])
  const rows = dayPath(st2, { ...opts, now: ms('2026-12-07T10:25') })
  eq('the ride is a row of its own with its length', [rows[1].label, rows[1].mins, rows[2].kind], ['On the bus', 18, 'stay'])
  // A walk: 500 m in 8 minutes is not a ride.
  const walk = seenAs([ping('2026-12-07T09:00', HOME), road('2026-12-07T09:08', 45.4074, -87.8517)])
  eq('a walk is not a ride', !!walk[1].trip, false)
  // A walk the phone followed closely: a check-in every couple of minutes, ~80 m/min.
  const stroll = seenAs([ping('2026-12-07T09:00', HOME), ...Array.from({ length: 14 }, (_, k) => k + 1).map(i => road(`2026-12-07T09:${String(i).padStart(2, '0')}`, 45.4029 + i * 0.0007, -87.8517))])
  eq('walking pace, even along the bus road, reads as walking', [R.tripMode(stroll[1]), dayPath(stroll, { ...opts, now: ms('2026-12-07T09:15') }).at(-1).label], ['walk', 'Walking'])
  // A bike: about 4 m/s (14 km/h), a check-in every three minutes, heading east from home.
  const pedal = (day, lat) => seenAs([ping(`${day}T16:00`, HOME), ...[1, 2, 3, 4].map(i => road(`${day}T16:${String(i * 3).padStart(2, '0')}`, lat, -87.8517 + i * 0.0090))])
  const ride = pedal('2026-12-07', 45.4029)
  eq('bike pace reads as biking, from speed alone', [R.tripMode(ride[1]), dayPath(ride, { ...opts, now: ms('2026-12-07T16:13') }).at(-1).label], ['bike', 'On your bike'])
  eq('walk, bike and car are three ranges', [1.3, 4, 8].map(v => R.speedMode({ trip: true, speed: v, moved: 2000, start: 0, seenAt: 2000 / v * 1000 })), ['walk', 'bike', 'car'])
  eq('a bike route can be remembered too', R.labelTrip(ride[1], 'bike'), true)
  // Same streets by car: 12 m/s is faster than anyone pedals.
  const drive = seenAs([ping('2026-12-09T16:00', HOME), road('2026-12-09T16:01', 45.4029, -87.8427), road('2026-12-09T16:02', 45.4029, -87.8337), road('2026-12-09T16:03', 45.4029, -87.8247)])
  eq('driving the bike route is still the car', R.tripMode(drive[1]), 'car')
  // A quick cyclist, 6 m/s, on the remembered bike route stays a bike.
  const quick = seenAs([ping('2026-12-10T16:00', HOME), road('2026-12-10T16:02', 45.4029, -87.8427), road('2026-12-10T16:04', 45.4029, -87.8337), road('2026-12-10T16:06', 45.4029, -87.8247)])
  eq('a fast pedal on your bike route is still the bike', [R.speedMode(quick[1]), R.tripMode(quick[1])], ['car', 'bike'])
  // The bus crawling in traffic at bike pace, on the bus road, is still the bus.
  const crawl = seenAs([ping('2026-12-11T09:35', HOME), road('2026-12-11T09:39', 45.4119, -87.8517), road('2026-12-11T09:43', 45.4209, -87.8517), road('2026-12-11T09:47', 45.4299, -87.8517)])
  eq('a slow bus on the bus road is still the bus', [R.speedMode(crawl[1]), R.tripMode(crawl[1])], ['bike', 'bus'])
  // The gym: a drive that ends in the lot beside Summit, then nothing from the phone for over an hour.
  const LOTR = { lat: SUMMIT.lat + 0.0006, lng: SUMMIT.lng - 0.0030 }   // ~250 m from the pin, outside its circle
  const toGym = [ping('2026-12-08T19:00', HOME), road('2026-12-08T19:02', 45.4069, -87.8417), road('2026-12-08T19:04', LOTR.lat, LOTR.lng)]
  const gym = seenAs(toGym, ms('2026-12-08T20:30'))
  eq('a trip that went quiet is an arrival, at the place it ended beside', gym.map(x => [x.name || (x.trip ? 'trip' : '?'), x.start, x.end]),
    [['Maple Court', ms('2026-12-08T19:00'), ms('2026-12-08T19:02')], ['trip', ms('2026-12-08T19:02'), ms('2026-12-08T19:04')], ['Summit', ms('2026-12-08T19:04'), null]])
  const gymRows = dayPath(gym, { from: ms('2026-12-08T00:00'), to: ms('2026-12-09T00:00'), now: ms('2026-12-08T20:30'), ...how })
  eq('so the hour is at the gym, not in the car', gymRows.slice(-2).map(r => [r.label, r.kind, r.mins]), [['In the car', 'travel', 2], ['Summit', 'stay', 86]])
  const left = seenAs([...toGym, road('2026-12-08T20:40', 45.4069, -87.8417), ping('2026-12-08T20:46', HOME)])
  eq('the next check-in elsewhere closes the gym stay', [left[2].name, Math.round((left[2].end - left[2].start) / 60000), left[4].name], ['Summit', 96, 'Maple Court'])
  // Dec 7 for real: drove to the gym (nowhere named), stayed 47 minutes, drove home.
  const HOME2 = { name: 'Home', lat: 45.42147, lng: -87.87414, radius: 100 }
  const z = (t, lat, lng) => ({ kind: 'ping', lat, lng, at: `2026-12-08T${t}Z` })
  const night = P.checkinStops([z('01:57:43', 45.42214, -87.87345), z('01:58:15', 45.426049, -87.875724), z('02:03:17', 45.468472, -87.893031), z('02:07:18', 45.461607, -87.893569),
    z('02:54:10', 45.461774, -87.893951), z('02:56:04', 45.466646, -87.895769), z('02:57:46', 45.450728, -87.889492), z('03:01:05', 45.421029, -87.87274), z('03:01:27', 45.42167, -87.87396)], [HOME2], { now: Date.parse('2026-12-08T05:15:00Z') })
  const nightRows = dayPath(night, { from: Date.parse('2026-12-07T06:00:00Z'), to: Date.parse('2026-12-08T06:00:00Z'), now: Date.parse('2026-12-08T05:15:00Z'), ...how })
  eq('the gym hour is a stay between two drives, not one long drive', nightRows.slice(-4).map(r => [r.kind, r.label, r.mins]),
    [['travel', 'In the car', 9], ['stay', 'Unnamed spot', 47], ['travel', 'In the car', 7], ['stay', 'Home', 134]])
  // Nowhere named nearby: still a stay where it ended, to be named later.
  const odd = seenAs([ping('2026-12-08T12:00', HOME), road('2026-12-08T12:04', 45.4029, -87.8217), road('2026-12-08T12:09', 45.4029, -87.7817)], ms('2026-12-08T13:30'))
  eq('an arrival nowhere named is an unnamed stay there', [odd.length, odd[2].key, odd[2].trip || false, odd[2].lat, odd[2].start], [3, null, false, 45.4029, ms('2026-12-08T12:09')])
  // Arriving at work ends it.
  const arrive = seenAs([...riding, ping('2026-12-07T10:05', DESK)])
  eq('reaching a named place ends the ride there', [arrive[1].end, arrive[2].name], [ms('2026-12-07T10:05'), 'Harborview desk'])
  // A short drive home after a wait at the lot: its only fast leg is the one that ends at the door.
  const short = seenAs([road('2026-12-09T14:12', HOME.lat + 0.018, HOME.lng - 0.012), road('2026-12-09T14:29', HOME.lat + 0.014, HOME.lng - 0.006), road('2026-12-09T14:34', HOME.lat + 0.0152, HOME.lng - 0.006),
    road('2026-12-09T14:39', HOME.lat + 0.011, HOME.lng - 0.002), road('2026-12-09T14:41', HOME.lat, HOME.lng)])
  const last = short.findLast(x => x.trip)
  eq('a short drive home counts the leg that ends at the door', [R.speedMode(last), short.at(-1).key != null], ['car', true])
  // Down a farm lane and stop: 2.4 m/s over the long leg, but 6 m/s between two check-ins 23 seconds apart.
  const lane = seenAs([ping('2026-12-10T08:45', HOME), road('2026-12-10T08:59:22', HOME.lat - 0.0055, HOME.lng - 0.0104), road('2026-12-10T08:59:45', HOME.lat - 0.0067, HOME.lng - 0.0099), road('2026-12-10T09:04:32', HOME.lat - 0.0095, HOME.lng - 0.0022)], ms('2026-12-10T09:30')).findLast(x => x.trip)
  eq('a slow trip caught once at car speed is the car, not a bike', [R.speedMode({ ...lane, burst: 0 }), R.speedMode(lane)], ['bike', 'car'])
  eq('a short jump alone never makes a walk a ride', R.speedMode({ trip: true, speed: 1.3, moved: 800, start: 0, seenAt: 600000, burst: 9 }), 'walk')
}

console.log(`\n${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
