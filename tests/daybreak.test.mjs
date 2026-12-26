// Good morning and goodnight (src/lib/daybreak.js).
import * as D from '../src/lib/daybreak.js'
import { normalizeMind } from '../src/lib/mind.js'
let fail = 0
const ok = (n, c, got) => { console.log(`${c ? '✓' : '✗'} ${n}${c ? '' : ' — got ' + JSON.stringify(got)}`); if (!c) fail++ }
const T = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
const row = (title, h, mins = 30, more = {}) => ({ id: title, key: title, title, startMs: T(27, 0) + h * 3600000, endMs: T(27, 0) + h * 3600000 + mins * 60000, ...more })

ok('the morning starts with a sunrise, a quote, the weather and what’s ahead', D.partsOf({}, 'morning').join() === 'sunrise,quote,weather,ahead')
ok('the night has everything but the outfit', D.partsOf({}, 'night').join() === 'checkin,day,tomorrow,quote,sunset,coin,sleep')
const added = D.togglePart({}, 'night', 'outfit', true)
ok('add one and it’s in its place', D.partsOf(added, 'night').join() === 'checkin,day,tomorrow,outfit,quote,sunset,coin,sleep' && D.partsOf(added, 'morning').length === 4)
ok('take one out, then put it back, and nothing is left behind', JSON.stringify(D.togglePart(D.togglePart({}, 'morning', 'quote', false), 'morning', 'quote', true)) === '{"morning":{},"night":{}}')
ok('unknown parts are dropped', JSON.stringify(D.normalizeParts({ morning: { nope: true } })) === '{"morning":{},"night":{}}')
const mind = normalizeMind({ rules: { mantra: 'old', nightReport: true, parts: added, lean: 'cold' }, outfits: { '2026-12-27': { items: ['coat'], note: 'x' }, junk: { items: [] } } })
ok('kept with the rest, and the old line and report are gone', mind.rules.parts.night.outfit === true && !('mantra' in mind.rules) && !('nightReport' in mind.rules) && mind.rules.lean === 'cold' && Object.keys(mind.outfits).join() === '2026-12-27', mind.rules)

const rows = [row('Wake up', 7), row('Clinic', 9, 180, { block: true, stays: true }), row('Lunch', 12.5), row('Interview with lab', 14, 60, { stays: true, place: { lat: 1, lng: 1 } }), row('Notes', 15), row('Email', 15.5, 60), row('Old', 8, 10, { done: true }), row('Gone', 10, 30, { removed: true })]
const wet = { wet: [{ s: T(27, 13), e: T(27, 16), kind: 'rain' }] }
const a = D.aheadFor({ rows, now: T(27, 8), day: wet }), text = a.map(x => x.text)
ok('first thing, the big one, the rain at it, a run, in the order of the day', text.join('|') === 'Clinic is first, at 9 AM.|Nothing planned from 1 PM to 2 PM.|Rain is likely around the time Interview with lab starts.|Interview with lab is at 2 PM.|3 things in a row, from 2 PM to 4:30 PM.', text)
ok('nothing done, removed or about sleep is named', !/Old|Gone|Wake/.test(text.join()))
ok('an empty day has nothing', D.aheadFor({ rows: [], now: 0 }).length === 0)
ok('tomorrow’s first thing', D.firstTomorrow(rows).text === 'Clinic is first, at 9 AM.' && D.firstTomorrow([]) === null)

const pics = D.dayPictures({ date: '2026-12-27', checkins: [{ date: '2026-12-27', ts: '2026-12-27T15:00:00Z', mood: 4, energy: 3, emotions: [] }, { date: '2026-12-27', ts: '2026-12-27T18:00:00Z', mood: 4 }, { date: '2026-12-26', ts: '2026-12-26T18:00:00Z', mood: 1 }], symptoms: [{ id: 'mig', name: 'Migraine' }], done: [{ id: 'a', title: 'MCAT practice', mins: 90 }], meals: 2, phoneMins: 95, songs: 1 })
ok('only that day’s mood, the biggest', pics[0].kind === 'mood' && pics[0].v === 4 && pics[0].size === 1 && pics.filter(p => p.kind === 'mood').length === 1, pics.map(p => p.id))
ok('with the rest of what was logged, in words', ['Migraine', 'MCAT practice', '2 meals', 'Phone', '1 song'].every(l => pics.some(p => p.label === l)), pics.map(p => p.label))
ok('no score out of 5 anywhere', !pics.some(p => /\/ ?5|out of/.test(`${p.label} ${p.sub || ''}`)))
ok('nothing logged, no pictures', D.dayPictures({ date: '2026-12-27' }).length === 0)

const warm = { feelsLo: 8, feelsHi: 12, wet: [] }, cold = { feelsLo: -4, feelsHi: 1, wet: [] }, party = row('Holiday party', 18)
ok('one sign isn’t enough', D.outfitClues({ tomorrow: [party], today: warm, next: warm }) === null && D.outfitClues({ tomorrow: [], today: warm, next: cold }) === null)
const why = D.outfitClues({ tomorrow: [party], today: warm, next: cold })
ok('two are, and it says which', why?.map(w => w.text).join() === 'Holiday party is tomorrow,it will feel a lot colder', why)
ok('an early start and rain', D.outfitClues({ tomorrow: [row('Clinic', 7.5, 60, { stays: true })], today: warm, next: { ...warm, wet: [{ kind: 'rain' }] } })?.length === 2)
const nights = (n, o) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-12-${String(10 + i)}`, { items: [], note: '', ...o }]))
ok('five nights unused, not four, not after one that was', D.outfitUnused(nights(5)) && !D.outfitUnused(nights(4)) && !D.outfitUnused({ ...nights(5), '2026-12-12': { items: ['coat'], note: '' } }))
ok('a piece suggested four times and never picked', D.neverPicked(nights(4, { items: ['coat'], shown: ['coat', 'scarf'] })).join() === 'scarf' && D.neverPicked(nights(4, { shown: ['scarf'] })).length === 0)
ok('the last outfit for weather like this', D.lastLike({ '2026-12-20': { items: ['coat'], note: 'green sweater', lo: -3, hi: 0 }, '2026-12-22': { items: ['tee'], note: '', lo: 15, hi: 22 } }, cold, '2026-12-27')?.note === 'green sweater')
if (fail) { console.log(`\n${fail} failed`); process.exit(1) } else console.log('\nall passed')
