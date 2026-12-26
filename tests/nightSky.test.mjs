// What was in the sky on a night (src/lib/nightSky.js). The dates here were
// checked against the astronomy-engine package.
import assert from 'node:assert/strict'
import { moonHeight, skyNow, skyFor, skyWords, skyNote, moonAngle, fullMoonNear, meteorsOn, sunHeight } from '../src/lib/nightSky.js'

let n = 0
const ok = (name, yes, saw) => { assert.ok(yes, `${name}: ${JSON.stringify(saw)}`); n++ }
const CHICAGO = { lat: 41.9, lng: -87.6 }, LONDON = { lat: 51.5, lng: 0 }, SYDNEY = { lat: -33.9, lng: 151.2 }
const H = 3600000
// The night in the small hours of a date, by the clock where you are.
const night = (date, at = CHICAGO) => { const mid = Date.parse(date + 'T03:00:00Z') - at.lng / 15 * H; return skyFor(mid - 4 * H, mid + 4 * H, at) }

for (const [d, name] of [['2026-02-17', 'New moon'], ['2026-02-21', 'Waxing crescent'], ['2026-02-24', 'First quarter'], ['2026-02-27', 'Waxing gibbous'], ['2026-03-03', 'Full moon'], ['2026-03-07', 'Waning gibbous'], ['2026-03-11', 'Last quarter'], ['2026-03-15', 'Waning crescent']])
  ok(d, night(d).name === name, night(d).name)
ok('a full moon to the hour', Math.abs(fullMoonNear(Date.parse('2026-12-20T00:00Z')) - Date.parse('2026-12-24T01:28Z')) < H, new Date(fullMoonNear(Date.parse('2026-12-20T00:00Z'))))
ok('it goes all the way round', Math.abs(moonAngle(fullMoonNear(Date.parse('2030-01-01T00:00Z'))) - 180) < .1)

// Eclipses: red only where the moon was up.
ok('March 3 2026 is red in Chicago', night('2026-03-03').eclipse?.total === true, night('2026-03-03'))
ok('and not in London, where it was day', !night('2026-03-03', LONDON).eclipse, night('2026-03-03', LONDON))
ok('August 28 2026 is a deep partial one', night('2026-08-28').eclipse?.total === false && night('2026-08-28').eclipse.dark > .9)
ok('no eclipse at an ordinary full moon', !night('2026-04-02').eclipse && night('2026-04-02').name === 'Full moon')
ok('the sun is up at noon and down at midnight', sunHeight(Date.parse('2026-06-21T18:00Z'), 41.9, -87.6) > 60 && sunHeight(Date.parse('2026-06-21T06:00Z'), 41.9, -87.6) < 0)

ok('a supermoon', night('2026-12-24').supermoon && !night('2026-06-30').supermoon)
ok('a blue moon is the second in its month', night('2026-05-31').bluemoon && !night('2026-05-01').bluemoon)

// Showers, at their peak and gone.
for (const [d, name] of [['2027-01-04', 'Quadrantid'], ['2027-04-23', 'Lyrid'], ['2027-05-06', 'Eta Aquariid'], ['2026-08-13', 'Perseid'], ['2026-10-21', 'Orionid'], ['2026-12-14', 'Geminid']])
  ok(`${name}s peak ${d}`, night(d).meteors?.name === name && night(d).meteors.near, night(d).meteors)
for (const d of ['2026-02-15', '2026-03-20', '2026-06-15', '2026-09-20', '2026-12-26']) ok(`none on ${d}`, !night(d).meteors, night(d).meteors)
ok('more at the peak than two days before', meteorsOn(Date.parse('2026-12-14T09:00Z')).rate > 3 * meteorsOn(Date.parse('2026-12-12T09:00Z')).rate)
ok('the Ursids never rise in Sydney', night('2026-12-23', SYDNEY).meteors?.name !== 'Ursid' && night('2026-12-23').meteors?.name === 'Ursid')
ok('the moon is the other way up there', night('2026-02-21', SYDNEY).south && !night('2026-02-21').south)

const clock = () => '5:33 AM'
ok('in words', skyWords(night('2026-03-03'), clock).join('|') === 'Full moon|Total lunar eclipse · maximum at 5:33 AM', skyWords(night('2026-03-03'), clock))
// "At its peak" only when the peak itself fell in the night; the nearest night otherwise says "near".
// In 2027 the Quadrantids peaked a little after 03h UT on January 4 (IMO), the evening of the 3rd in Chicago.
const T = (x) => Date.parse(x), says = (a, b) => skyWords(skyFor(T(a), T(b), CHICAGO), clock)[1]
ok('the peak fell in the night', says('2027-01-04T02:00Z', '2027-01-04T12:00Z') === 'Quadrantid meteor shower · at its peak', says('2027-01-04T02:00Z', '2027-01-04T12:00Z'))
ok('asleep after it had passed', says('2027-01-04T06:00Z', '2027-01-04T12:00Z') === 'Quadrantid meteor shower · near its peak', says('2027-01-04T06:00Z', '2027-01-04T12:00Z'))
ok('days off it, just the name', skyWords(night('2026-12-12'), clock)[1] === 'Geminid meteor shower')
ok('an ordinary night has no note', skyNote(night('2026-02-21')) === '' && skyNote(night('2026-06-30')) === '')
ok('a shower or an eclipse says clouds aren’t in it', skyNote(night('2026-12-14')) === 'Illustrated night sky, based on the date and location. Clouds aren’t included.')
ok('a blue moon says its color is made up', /^Illustrated night sky, based on the date and location\. Blue-moon color is artistic; clouds aren’t included\.$/.test(skyNote(night('2026-05-31'))))
// Checked against the astronomy-engine package: within half a degree over 4,000 times and three places.
ok('the moon is where it is', Math.abs(moonHeight(T('2026-12-24T04:56Z'), 44, -92.5) - 66) < 1 && moonHeight(T('2026-12-10T04:56Z'), 44, -92.5) < -55)
ok('day, twilight, night', ['2026-12-09T18:00Z', '2026-12-09T23:00Z', '2026-12-10T04:56Z'].map(t => skyNow(T(t), { lat: 44, lng: -92.5 }).phase).join() === 'day,twilight,night')
ok('a clear night has no note, a cloudy one says where that’s from', skyNote({ ...night('2026-02-21'), cloud: 10 }) === '' && skyNote({ ...night('2026-02-21'), cloud: 80 }) === 'Clouds are from the weather forecast.')
ok('no place known, none claimed', !/location/.test(skyNote(skyFor(T('2026-12-14T05:00Z'), T('2026-12-14T12:00Z')))))
ok('never 100% lit unless it is full', [...Array(60)].every((_, i) => { const t = Date.parse('2026-05-01T09:00Z') + i * 24 * H; return !/ (0|100)%/.test(skyWords(skyFor(t - 4 * H, t + 4 * H, CHICAGO), clock)[0]) }))
console.log(`nightSky: ${n} passed`)
