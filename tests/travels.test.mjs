// Where you were, how you got between, what goes with a place, and what Ask says about it.
import { travels, timedActivities, busiest } from '../src/lib/travels.js'
import { placeAnswer } from '../src/lib/placeAnswer.js'
import { splitTimePrefix } from '../src/lib/occurrences.js'
let bad = 0
const eq = (n, a, b) => { const c = JSON.stringify(a) === JSON.stringify(b); console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : JSON.stringify(a)); if (!c) bad++ }
const ok = (n, c, x = '') => { console.log(c ? '  ok  ' : '  FAIL', n, c ? '' : x); if (!c) bad++ }
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime(), iso = (...a) => new Date(at(...a)).toISOString()
const HOME = { key: 'h', name: 'Home', lat: 45.40, lng: -87.87 }, WORK = { key: 'w', name: 'Harborview, Main St', lat: 45.43, lng: -87.84 }, GYM = { key: 'g', name: 'Gym', lat: 45.41, lng: -87.80 }, FAR = { key: 'f', name: 'Cabin', lat: 48.1, lng: -91.2 }
const stay = (p, a, b) => ({ ...p, start: a, end: b }), trip = (a, b, how, track = null) => ({ key: null, name: '', lat: 45.41, lng: -87.86, trip: true, start: a, end: b, how, track })
const path = [[45.40, -87.87], [45.41, -87.86], [45.42, -87.85], [45.43, -87.84]]
const stops = []
for (let d = 1; d <= 5; d++) stops.push(stay(HOME, at(d, 0), at(d, 8)), trip(at(d, 8), at(d, 8, 20), 'car', path), stay(WORK, at(d, 8, 20), at(d, 17)), trip(at(d, 17), at(d, 17, 30), 'car', [...path].reverse()),
  ...(d < 3 ? [stay(HOME, at(d, 17, 30), at(d, 19)), trip(at(d, 19), at(d, 19, 25), 'walk'), stay(GYM, at(d, 19, 25), at(d, 20, 30)), trip(at(d, 20, 30), at(d, 21), 'walk'), stay(HOME, at(d, 21), at(d + 1, 0))] : [stay(HOME, at(d, 17, 30), at(d + 1, 0))]))
stops.push(stay(FAR, at(6, 8), at(6, 20)))
const rate = (d, h, mood, health) => ({ ts: iso(d, h), mood, health })
const checkins = [rate(1, 7, 4, 4), rate(2, 7, 4, 4), rate(3, 7, 5, 4), rate(1, 12, 2, 3), rate(2, 12, 2, 2), rate(3, 12, 3, 3), rate(1, 20, 5, 5)]
const input = { stops, checkins, activities: [{ what: 'Climbing', at: at(1, 19, 30), end: at(1, 20, 15) }, { what: 'Climbing', at: at(2, 19, 30), end: at(2, 20) }, { what: 'Lunch', at: at(2, 12), end: at(2, 12, 30) }],
  episodes: [{ effectId: 'm', start: iso(1, 14) }, { effectId: 'm', start: iso(2, 15) }, { effectId: 'm', start: iso(3, 21) }], effects: [{ id: 'm', name: 'Migraine' }], modeOf: (s) => s.how, now: at(7, 12) }
const ask = (from, to) => travels({ ...input, from: from ? new Date(from + 'T00:00').getTime() : at(1, 0), to: to ? new Date(to + 'T00:00').getTime() + 86400000 : at(7, 0) })
const t = ask(), by = (n) => t.places.find(p => p.name === n)

console.log('— places and routes —')
eq('most time first, by the part of the name before the comma', t.places.map(p => p.name), ['Home', 'Harborview', 'Cabin', 'Gym'])
eq('time, visits and days', [by('Harborview').mins, by('Harborview').visits, by('Harborview').days, by('Gym').visits], [2600, 5, 5, 2])
eq('there and back are one route, most trips first', t.routes.map(r => [r.a.name, r.b.name, r.n, r.modes]), [['Home', 'Harborview', 10, { car: 10 }], ['Home', 'Gym', 4, { walk: 4 }]])
eq('how long it usually takes', t.routes[0].mins, 30)
eq('its path runs from the first place to the second', [t.routes[0].track[0], t.routes[0].track.at(-1)], [{ lat: 45.4, lng: -87.87 }, { lat: 45.43, lng: -87.84 }])
eq('when you last made a route, and were last at a place', [t.routes[1].last, by('Gym').last], [at(2, 21), at(2, 20, 30)])
ok('how far apart its ends are', Math.abs(t.routes[0].far - 4080) < 150, t.routes[0].far)
eq('the busiest routes: half your trips or more', busiest(t.routes).map(r => r.n), [10])
eq('or up to four', busiest([5, 5, 5, 5, 5, 5, 5, 5, 5, 5].map(n => ({ n, a: { id: 'x' }, b: { id: 'y' } }))).length, 4)
eq('those near the main places first', busiest([{ n: 9, a: { id: 'x' }, b: { id: 'far' } }, { n: 2, a: { id: 'x' }, b: { id: 'y' } }], ['x', 'y']).map(r => r.n), [2])
ok('a long gap between two places is not a trip', !t.routes.some(r => r.b.name === 'Cabin'))
eq('places a finger’s width apart on the globe share a glow, with a dot for each town', t.regions.map(r => [r.name, r.places.length, r.areas.length]), [['Home', 4, 2]])

console.log('— what goes with a place —')
ok('mood there, beside everywhere else', Math.abs(by('Harborview').mood.avg - 7 / 3) < .01 && by('Harborview').mood.n === 3 && by('Harborview').mood.elsewhere === 4.5, JSON.stringify(by('Harborview').mood))
eq('one check-in is not compared with anything', by('Gym').mood, { avg: 5, n: 1, elsewhere: null })
eq('what you did there', [by('Gym').doing, by('Harborview').doing], [[{ what: 'Climbing', n: 2 }], [{ what: 'Lunch', n: 1 }]])
eq('what began there', [by('Harborview').symptoms, by('Home').symptoms], [[{ what: 'Migraine', n: 2 }], [{ what: 'Migraine', n: 1 }]])
eq('nothing recorded: nothing', travels({ from: at(1, 0), to: at(2, 0), now: at(7, 0) }), { places: [], regions: [], routes: [] })
eq('an activity needs a known time; a tick alone is not one', timedActivities({ split: splitTimePrefix, commitments: [{ id: 'a', text: 'Lab', date: '2026-12-01', time: '10:00:00', done: true, durationMins: 30 }, { id: 'b', text: 'No time', date: '2026-12-01', done: true }, { id: 'c', text: 'Not done', date: '2026-12-01', time: '11:00' }],
  recurringTasks: [{ id: 'r', label: '6:30 PM — Walk' }], completions: { '2026-12-02_r': true } }).map(x => [x.what, x.at, x.end]), [['Lab', at(1, 10), at(1, 10, 30)], ['Walk', at(2, 18, 30), at(2, 18, 30)]])

console.log('— asking —')
const says = (q) => placeAnswer(q, ask, { now: at(7, 12) })?.text ?? null
const like = (q, re) => ok(q, re.test(says(q) || ''), says(q))
like('Which routes do I drive the most?', /^The route you drove most in the last 28 days: between Home and Harborview, 10 times, usually about 30 min\.$/)
like('what route do I walk most often', /walked most.*between Home and Gym, 4 times/)
like('which routes do I bike most', /^None of your trips .* read as bike rides\. The route you made most, however you went: between Home and Harborview/)
like('Where do I spend the most time?', /^You spent the most time at Home.*Then Harborview \(43h 20m\), Cabin \(12h\) and Gym/)
like('Where is my mood best?', /mood was highest at Home \(.*3 check-ins\) and lowest at Harborview .*not proof/)
like('Where do I feel worst physically?', /body was lowest at Harborview/)
like('which places are associated with migraines', /^Migraine started most often at Harborview \(2 times\), then Home \(1\)/)
like('where do I go climbing most', /^Climbing was done most often at Gym \(2 times\)/)
like('how do I feel at Harborview', /^Harborview in the last 28 days: 43h 20m over 5 visits; body .*; mood .*; .* elsewhere/)
like('where is my energy highest', /isn’t enough to compare yet/)
for (const q of ['How was my mood last week?', 'when did I last have a migraine', 'where did I put my passport', 'how many hours did I spend on chemistry', 'what did I do yesterday']) ok(`left to the rest of Ask: ${q}`, says(q) === null, says(q))
if (bad) process.exit(1)
