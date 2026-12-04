// OwnTracks regions from Bloom's places (src/lib/owntracks.js), region
// crossings in the day's stops (src/lib/placeStamps.js), and which items wear
// the gold ring (src/lib/anchored.js).
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

process.env.TZ = 'America/Chicago'
const REPO = fileURLToPath(new URL('..', import.meta.url))
const O = await import(resolve(REPO, 'src/lib/owntracks.js'))
const P = await import(resolve(REPO, 'src/lib/placeStamps.js'))
const A = await import(resolve(REPO, 'src/lib/anchored.js'))
const T = await import(resolve(REPO, 'src/lib/tilt.js'))

let pass = 0, fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', g, '\n        want', w) }
}
const at = (s) => new Date(s).toISOString()
const ms = (s) => Date.parse(s)

const HOME = { name: 'Heritage Manor, Rochester', lat: 44.03, lng: -92.47 }
const DESK = { name: 'Guggenheim desk', lat: 44.0207, lng: -92.4669, radius: 50 }

console.log('\n— places as regions —')
const regions = O.regionsFor([HOME, DESK, { ...DESK, radius: 100 }, { name: '', lat: 1, lng: 1 }, { name: 'Nowhere' }, null])
eq('named places only, same spot once', regions.map(r => r.desc), ['Guggenheim desk', 'Heritage Manor'])
eq('pin and radius carried over; the default vicinity is 150 m; widest wins',
  regions.map(r => [r.lat, r.lon, r.rad]), [[44.0207, -92.4669, 100], [44.03, -92.47, 150]])
eq('the same place always gets the same id', O.regionsFor([HOME])[0].tst, O.regionsFor([{ ...HOME, radius: 400 }])[0].tst)
eq('different places get different ids', new Set(regions.map(r => r.tst)).size, 2)
eq('ids are whole seconds', regions.every(r => Number.isInteger(r.tst) && r.tst > 0 && typeof r.rid === 'string'), true)
eq('file is a waypoints list', JSON.parse(O.waypointsFile(regions))._type, 'waypoints')
eq('command shape', [O.setWaypointsCommand(regions).action, O.setWaypointsCommand(regions).waypoints.waypoints.length], ['setWaypoints', 2])

console.log('\n— crossing a region —')
const ev = (kind, s, p, d = 0) => ({ kind, lat: p.lat + d, lng: p.lng, at: at(s) })
const PLACES = [HOME, DESK]
eq('enter starts the stop, exit ends it then and there', P.checkinStops([
  ev('enter', '2026-12-04T08:35', DESK), ev('exit', '2026-12-04T17:05', DESK, 0.0006)], PLACES)
  .map(s => [s.name, s.start, s.end]), [['Guggenheim desk', ms('2026-12-04T08:35'), ms('2026-12-04T17:05')]])
eq('a report from inside after entering is the same stop', P.checkinStops([
  ev('enter', '2026-12-04T08:35', DESK), ev('ping', '2026-12-04T09:00', DESK)], PLACES).length, 1)
eq('out and back in: two stops', P.checkinStops([
  ev('enter', '2026-12-04T08:35', DESK), ev('exit', '2026-12-04T12:00', DESK),
  ev('enter', '2026-12-04T12:40', DESK)], PLACES).map(s => [s.start, s.end]),
  [[ms('2026-12-04T08:35'), ms('2026-12-04T12:00')], [ms('2026-12-04T12:40'), null]])
eq('an exit from somewhere else leaves the stop alone', P.checkinStops([
  ev('enter', '2026-12-04T08:35', DESK), ev('exit', '2026-12-04T09:00', HOME)], PLACES)[0].end, null)
eq('an exit with no stop is nothing', P.checkinStops([ev('exit', '2026-12-04T09:00', DESK)], PLACES), [])
eq('a located task runs from enter to exit', P.locatedStamps(P.checkinStops([
  ev('enter', '2026-12-04T08:35', DESK), ev('exit', '2026-12-04T17:05', DESK)], PLACES), [{ id: 'r-work', location: DESK }]),
  { 'r-work@2026-12-04': { start: ms('2026-12-04T08:35'), end: ms('2026-12-04T17:05') } })

console.log('\n— set in stone —')
const loc = { name: 'Mayo Clinic, Rochester', lat: 44.02, lng: -92.46 }
eq('a time and a place', A.isAnchored({ time: '14:00', location: loc }), true)
eq('Today row (_mins)', A.isAnchored({ _mins: 840, location: loc }), true)
eq('a time, no place', A.isAnchored({ time: '14:00', location: null }), false)
eq('a place, no time', A.isAnchored({ time: '', location: loc }), false)
eq('a place with no pin', A.isAnchored({ time: '14:00', location: { name: 'Mayo' } }), false)
eq('starts when you arrive', A.isAnchored({ time: '09:00', location: { ...loc, autoStart: true } }), false)
eq('reminds when you arrive', A.isAnchored({ time: '20:00', location: { ...loc, remindOnArrival: true } }), false)
eq('label', A.placeLabel(loc), 'Mayo Clinic')

console.log('\n— tilt —')
eq('held to read: centred', T.tiltVars(45, 0), { x: 50, y: 50, a: 0 })
eq('tipped right', T.tiltVars(45, 20), { x: 75, y: 50, a: 12 })
eq('clamped', T.tiltVars(170, -90), { x: 0, y: 100, a: -30 })

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
