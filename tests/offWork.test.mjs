// When does the Off work card appear, and how is the night routine laid out?
// (src/lib/offWork.js)
import { usualLeaveMins, lineUpFrom } from '../src/lib/offWork.js'

let pass = 0, fail = 0
const eq = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; console.log('  ok  ', name) }
  else { fail++; console.log('  FAIL', name, '\n        got ', JSON.stringify(got), '\n        want', JSON.stringify(want)) }
}
const WORK = { lat: 44.0207, lng: -92.4669 }
const HOME = { lat: 44.0486, lng: -92.4924 }
const at = (d, h, m) => new Date(2026, 10, d, h, m).getTime()
// A day at work: arrive, leave at hh:mm (the next check-in is elsewhere).
const day = (d, h, m) => ({ key: 'work', ...WORK, start: at(d, 9, 0), end: at(d, h, m) })
const now = at(30, 12, 0)   // Mon Nov 30, noon

console.log('\n— the usual time you leave —')
const stops = [day(16, 17, 4), day(17, 17, 49), day(18, 19, 41), day(19, 17, 34), day(20, 17, 58), day(23, 23, 20), day(24, 17, 44)]
eq('the middle of your recent leaving times (one late night doesn’t drag it)', usualLeaveMins(stops, [WORK], { now }), 17 * 60 + 49)
eq('only the last stretch at work counts that day (back after lunch)',
  usualLeaveMins([{ key: 'w', ...WORK, start: at(16, 9, 0), end: at(16, 12, 0) }, { key: 'w', ...WORK, start: at(16, 13, 0), end: at(16, 18, 0) }, day(17, 18, 0), day(18, 18, 0)], [WORK], { now }), 18 * 60)
eq('weekends don’t count', usualLeaveMins([day(21, 13, 0), day(22, 13, 0), day(16, 17, 0), day(17, 17, 0), day(18, 17, 0)], [WORK], { now }), 17 * 60)
eq('today doesn’t count', usualLeaveMins([day(30, 11, 0), day(16, 17, 0), day(17, 17, 0), day(18, 17, 0)], [WORK], { now }), 17 * 60)
eq('stops somewhere else don’t count', usualLeaveMins([{ key: 'h', ...HOME, start: at(16, 18, 0), end: at(16, 22, 0) }, day(16, 17, 0), day(17, 17, 0), day(18, 17, 0)], [WORK], { now }), 17 * 60)
eq('still there (no departure yet) doesn’t count', usualLeaveMins([{ key: 'w', ...WORK, start: at(27, 9, 0), end: null }, day(16, 17, 0), day(17, 17, 0), day(18, 17, 0)], [WORK], { now }), 17 * 60)
eq('fewer than 3 days: not enough to go on', usualLeaveMins([day(16, 17, 0), day(17, 17, 0)], [WORK], { now }), null)
eq('no work place: nothing', usualLeaveMins(stops, [], { now }), null)

console.log('\n— lining the routine up —')
const r = lineUpFrom(18 * 60 + 5, [{ id: 'shower', _mins: 21 * 60 + 30, _dur: 30 }, { id: 'walk', _mins: 18 * 60 + 30, _dur: 20 }, { id: 'meds', _mins: 20 * 60, _dur: null }])
eq('in their usual order, back to back', r.placed, [{ id: 'walk', start: 1085, dur: 20 }, { id: 'meds', start: 1105, dur: 15 }, { id: 'shower', start: 1120, dur: 30 }])
eq('block length is the sum', r.total, 65)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
