// The puddle's chart and words (src/lib/astro.js), against places known from elsewhere.
import assert from 'node:assert/strict'
import * as A from '../src/lib/astro.js'
const near = (a, b, d, n) => assert(A.apart(a, b) <= d, `${n}: ${a} vs ${b}`)
// The equinoxes and solstices are the starts of four signs, by definition (USNO times for 2024).
near(A.lonOf('Sun', Date.UTC(2024, 2, 20, 3, 6)), 0, .01, 'March equinox'); near(A.lonOf('Sun', Date.UTC(2024, 11, 21, 9, 20)), 270, .01, 'December solstice')
// Jupiter and Saturn met in the first degree of Aquarius on 21 December 2020.
const j = A.lonOf('Jupiter', Date.UTC(2020, 11, 21, 18, 20)), s = A.lonOf('Saturn', Date.UTC(2020, 11, 21, 18, 20)); near(j, s, .02, 'the great conjunction'); assert.equal(A.signOf(j), 'Aquarius'); near(j, 300.5, .1, 'where')
// A full moon is opposite the sun: 27 December 2023, 00:33 UTC.
near(A.lonOf('Moon', Date.UTC(2023, 11, 27, 0, 33)), A.lonOf('Sun', Date.UTC(2023, 11, 27, 0, 33)) + 180, .02, 'full moon')
// At sunrise the sun is what's rising, so the rising sign is the sun's own; at sunset it's opposite.
import { Observer, SearchRiseSet } from 'astronomy-engine'
for (const [lat, lng] of [[44, -92.5], [-33.9, 151.2], [1, 30]]) { const o = new Observer(lat, lng, 0), t0 = new Date('2026-05-10T00:00Z')
  const up = SearchRiseSet('Sun', o, 1, t0, 2).date.getTime(), down = SearchRiseSet('Sun', o, -1, t0, 2).date.getTime()
  near(A.risingAt(up, lat, lng), A.lonOf('Sun', up), 2, `sunrise at ${lat}`); near(A.risingAt(down, lat, lng), A.lonOf('Sun', down) + 180, 2, `sunset at ${lat}`) }
// Mercury went backwards 1–25 April 2024.
const back = (d) => A.chartAt(Date.UTC(2024, 3, d)).find(b => b.id === 'Mercury').back; assert(back(10) && !back(29))
// A birth clock is read in its own place and year, summer time included.
assert.equal(new Date(A.momentIn('2001-07-04', '09:30', 'America/Chicago')).toISOString(), '2001-07-04T14:30:00.000Z'); assert.equal(new Date(A.momentIn('2001-01-04', '09:30', 'Asia/Kolkata')).toISOString(), '2001-01-04T04:00:00.000Z')
assert.equal(A.natalOf(null), null); assert.equal(A.natalOf({ date: 'x' }), null)
const place = { lat: 44, lng: -92.5, zone: 'America/Chicago' }, full = A.natalOf({ date: '2000-03-01', time: '08:00', place }), rough = A.natalOf({ date: '2000-03-01' })
assert(full.asc != null && full.points.length === 11); assert(rough.asc == null && !rough.points.some(p => p.id === 'Moon' || p.id === 'Rising'))
// A year of readings: always a line that fits the pool, never an order, not the same one every day.
const seen = new Set(), DAYS = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10))
for (const date of DAYS.filter((_, i) => i % 3 === 0)) for (const birth of [null, { date: '2000-03-01', time: '08:00', place }]) { const r = A.reading({ date, birth })
  for (const l of [r.main, ...r.sky.map(x => x.text), ...r.yours.map(x => x.text)]) { assert(l.length <= 92 && !/undefined|\{/.test(l), l); assert(!/\b(must|should|avoid|don’t|beware|need to|make sure|try)\b/i.test(l), l) }
  assert.equal(r.sky.length, 10); if (birth) seen.add(r.main) }
assert(seen.size > 25, seen.size); assert.equal(A.reading({ date: '2027-01-01' }).top, null)
const m = A.moonFacts(Date.UTC(2023, 11, 27, 0, 33)); assert.equal(m.name, 'Full moon'); assert.equal(m.lit, 100); assert.equal(m.next.name, 'New')
assert.equal(A.moonFacts(Date.UTC(2023, 11, 21)).name, 'Waxing gibbous'); assert.equal(A.moonFacts(Date.UTC(2023, 11, 30)).name, 'Waning gibbous')
console.log('astro: all passed', seen.size)
