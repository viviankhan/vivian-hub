// Good morning and goodnight (src/lib/daybreak.js).
import * as D from '../src/lib/daybreak.js'
import { normalizeMind } from '../src/lib/mind.js'
let fail = 0
const ok = (n, c, got) => { console.log(`${c ? '✓' : '✗'} ${n}${c ? '' : ' — got ' + JSON.stringify(got)}`); if (!c) fail++ }
const T = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
const row = (title, h, mins = 30, more = {}) => ({ id: title, key: title, title, startMs: T(27, 0) + h * 3600000, endMs: T(27, 0) + h * 3600000 + mins * 60000, ...more })

ok('the morning starts with a sunrise, a quote, the weather and what’s ahead', D.partsOf({}, 'morning').join() === 'sunrise,quote,weather,ahead')
ok('the night has everything', D.partsOf({}, 'night').join() === 'checkin,tomorrow,ahead,quote,sunset,coin,day,sleep')
const added = D.togglePart({}, 'morning', 'sleep', true)
ok('add one and it’s in its place', D.partsOf(added, 'morning').join() === 'sunrise,quote,weather,ahead,sleep')
ok('take one out, then put it back, and nothing is left behind', JSON.stringify(D.togglePart(D.togglePart({}, 'morning', 'quote', false), 'morning', 'quote', true)) === '{"morning":{},"night":{}}')
ok('unknown parts are dropped', JSON.stringify(D.normalizeParts({ morning: { nope: true }, night: { outfit: true } })) === '{"morning":{},"night":{}}')
const mind = normalizeMind({ rules: { mantra: 'old', nightReport: true, parts: added, lean: 'cold' }, outfits: { '2026-12-27': { items: ['coat'], note: 'x' }, junk: { items: [] } } })
ok('kept with the rest, and the old line and report are gone', mind.rules.parts.morning.sleep === true && !('mantra' in mind.rules) && !('nightReport' in mind.rules) && mind.rules.lean === 'cold' && Object.keys(mind.outfits).join() === '2026-12-27', mind.rules)

const rows = [row('Wake up', 7), row('Clinic', 9, 180, { block: true, stays: true }), row('Lunch', 12.5), row('Interview with lab', 14, 60, { stays: true, place: { lat: 1, lng: 1 } }), row('Notes', 15), row('Email', 15.5, 60), row('Old', 8, 10, { done: true }), row('Gone', 10, 30, { removed: true })]
const wet = { wet: [{ s: T(27, 13), e: T(27, 16), kind: 'rain' }] }
const a = D.aheadFor({ rows, now: T(27, 8), day: wet }), text = a.map(x => x.text)
ok('first thing, the big one, the rain at it, a run, in the order of the day', text.join('|') === 'Clinic is first, at 9 AM.|Nothing planned from 1 PM to 2 PM.|Rain is likely around the time Interview with lab starts.|Interview with lab is at 2 PM.|3 things in a row, from 2 PM to 4:30 PM.', text)
ok('nothing done, removed or about sleep is named', !/Old|Gone|Wake/.test(text.join()))
ok('an empty day has nothing', D.aheadFor({ rows: [], now: 0 }).length === 0)
ok('tomorrow’s first thing', D.firstTomorrow(rows).text === 'Clinic is first, at 9 AM.' && D.firstTomorrow([]) === null)

// A meeting inside a work block is ticked by the clock from the start. It's still ahead.
const inWork = [row('Morning routine', 7, 60, { block: true }), row('Clinic', 8.5, 540, { block: true, stays: true, done: true, assumed: true }), ...[7.1, 7.2, 7.3, 8.5, 8.6, 8.7].map((h, i) => row('Small ' + i, h, 5, { done: true, assumed: true })),
  row('Group meeting', 9, 120, { stays: true, done: true, assumed: true }), row('Ticked', 10, 30, { stays: true, done: true }), row('Evening', 18, 200, { block: true }), row('Night routine', 21.5, 90, { block: true })]
const path = D.dayBeads(inWork, T(26, 23)).map(b => b.title)
ok('a meeting inside a block is on the path, with every block, and what you ticked isn’t', path.length === 7 && ['Morning routine', 'Clinic', 'Group meeting', 'Evening', 'Night routine'].every(t => path.includes(t)) && !path.includes('Ticked'), path)
ok('and it counts in what’s said of the day', !D.aheadFor({ rows: inWork, now: T(26, 23) }).some(x => /Ticked/.test(x.text)) && D.aheadFor({ rows: [inWork[8]], now: T(26, 23) })[0].text === 'Group meeting is first, at 9 AM.')

const warm = { feelsLo: 8, feelsHi: 12, wet: [] }, cold = { feelsLo: -4, feelsHi: 1, wet: [] }, party = row('Holiday party', 18)
const nights = (n, o) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-12-${String(10 + i)}`, { items: [], note: '', ...o }]))
ok('a piece suggested four times and never picked', D.neverPicked(nights(4, { items: ['coat'], shown: ['coat', 'scarf'] })).join() === 'scarf' && D.neverPicked(nights(4, { shown: ['scarf'] })).length === 0)
ok('the last outfit for weather like this', D.lastLike({ '2026-12-20': { items: ['coat'], note: 'green sweater', lo: -3, hi: 0 }, '2026-12-22': { items: ['tee'], note: '', lo: 15, hi: 22 } }, cold, '2026-12-27')?.note === 'green sweater')
if (fail) { console.log(`\n${fail} failed`); process.exit(1) } else console.log('\nall passed')
