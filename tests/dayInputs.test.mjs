// Conditions, time away, what was booked and songs, as days, on made-up records.
import assert from 'node:assert/strict'
import { awayMinutes, bookedMinutes, conditionDays, playCounts } from '../src/lib/dayInputs.js'
const at = (d, h) => new Date(2026, 11, d, h).getTime(), iso = (d, h) => new Date(at(d, h)).toISOString(), D = (n) => `2026-12-${String(n).padStart(2, '0')}`
const effects = [{ id: 'a', name: 'Sore knee', kind: 'physical' }, { id: 'b', name: 'Well-rested', kind: 'physical' }, { id: 'c', name: 'Anxious', kind: 'mental' }]
const cd = conditionDays({ effects: [...effects, { id: 'a2', name: 'sore knee ', kind: 'physical' }], now: at(9, 12), checkins: [{ ts: iso(1, 9) }, { ts: iso(2, 9) }], episodes: [{ effectId: 'a', start: iso(2, 20), end: iso(3, 2) }, { effectId: 'b', start: iso(3, 9), end: iso(3, 10) }, { effectId: 'c', start: iso(4, 9), end: iso(4, 10) }, { effectId: 'a2', start: iso(3, 3), end: iso(3, 4) }] })
assert.deepEqual(Object.keys(cd.each), ['a', 'b', 'c'], 'two with the same name are one')
assert.deepEqual({ sore: cd.sore, well: cd.well }, { sore: { [D(1)]: 0, [D(2)]: 1, [D(3)]: 1, [D(4)]: 0 }, well: { [D(1)]: 0, [D(2)]: 0, [D(3)]: 1, [D(4)]: 0 } }, 'good and hard ones are kept side by side, and a day with nothing logged is unknown')
const home = { lat: 10, lng: 10 }, far = { lat: 11, lng: 11 }
const away = awayMinutes([{ ...home, start: at(1, 0), end: at(1, 10) }, { ...far, start: at(1, 10), end: at(1, 16) }, { ...home, start: at(1, 16), end: at(4, 9), days: [D(1), D(2)] }, { ...far, start: at(5, 8), end: at(5, 10) }, { ...far, start: at(6, 0), end: at(7, 12) }], home, { now: at(9, 12) })
assert.equal(away[D(2)], 0, 'a day at home the phone checked in on'); assert.ok(!(D(3) in away), 'a day in a long stop with no word is unknown')
assert.ok(!(D(5) in away) && !(D(6) in away), 'little known, or a phone gone quiet away from home, is unknown')
const p = bookedMinutes([{ id: 'c-1', date: D(1), text: 'Dentist', time: '10:00', durationMins: 60, createdAt: iso(1, 8) }, { id: 'c-pl-1', date: D(1), text: 'Shop', time: '15:00', durationMins: 90 }, { id: 'c-2', date: D(1), text: 'Morning', time: '09:00', durationMins: 120 }, { id: 'c-4', date: D(1), text: 'Any time', durationMins: 30 }, { id: 'c-5', date: D(1), text: 'Drove home', time: '17:00', durationMins: 30, createdAt: iso(1, 19) }, { id: 'c-3', date: D(2), text: 'Sleep', time: '22:00', durationMins: 480 }])
assert.deepEqual(p, { [D(1)]: 120 }, 'what overlaps counts once; a place the phone noted, one added after, and sleep were never booked')
assert.deepEqual(playCounts([{ at: at(1, 9) }, { at: at(1, 10) }, {}]), { [D(1)]: 2 })
console.log('Day inputs: all passed')

// ── The rest of what Bloom keeps (INPUTS) ─────────────────────
import { tuneDays, tagDays, phaseDays, stepOverDays, focusDays, appMinutes, foodDays, spentDays, offDays, moveDays, studyMinutes, goalMinutes, moonDays, nightFixes, inputColumns, inputOf, inputDriver, inputOutcome, inputTwice, INPUTS, MOST, inputLabel } from '../src/lib/dayInputs.js'

const tunes = tuneDays({ songFeels: [{ at: at(1, 9), feels: ['soothed'], stars: 4 }, { at: at(1, 20), feels: ['soothed', 'lifted'], stars: 2 }, { at: at(2, 9), feels: [], stars: 5 }, { at: at(3, 9), feels: ['down'] }] })
assert.deepEqual(tunes.stars, { [D(1)]: 3, [D(2)]: 5 }, 'stars are the day’s average; a day without stars has none')
assert.deepEqual(tunes.each.soothed, { [D(1)]: 1, [D(2)]: 0, [D(3)]: 0 }, '0 is a day you rated music without that effect')
assert.equal(tunes.names.lifted, 'Lifted my mood')

const plays = [{ at: at(1, 9), artist: 'A', track: 'x' }, { at: at(2, 9), artist: 'B', track: 'y' }]
assert.deepEqual(tagDays({ plays, tags: { 'a — x': 'manic' } }).manic, { [D(1)]: 1, [D(2)]: 0 }, 'a tagged song on, or not, on days with music')
assert.deepEqual(tagDays({ plays, tags: {} }), {}, 'nothing without tags')
assert.deepEqual(phaseDays({ [D(1)]: 'manic', [D(2)]: 'stable' }), { manic: { [D(1)]: 1, [D(2)]: 0 }, stable: { [D(1)]: 0, [D(2)]: 1 } }, 'one column a state you named')

assert.deepEqual(stepOverDays([{ day: D(1), ms: 600000, planMs: 300000 }, { day: D(1), ms: 300000, planMs: 300000 }, { day: D(1), parent: 's', ms: 999, planMs: 1 }, { day: D(2), ms: 100, planMs: 0 }]), { [D(1)]: 150 }, 'took beside planned, as a percent; steps inside a step and plans of 0 are left out')
const fd = focusDays({ [`${D(1)}:a`]: { startedAt: at(1, 9), endedAt: at(1, 10), pauses: [{ from: at(1, 9) + 600000, to: at(1, 9) + 1200000 }] }, [`${D(1)}:b`]: { startedAt: at(1, 11), endedAt: at(1, 11) + 1800000, pauses: [] } })
assert.deepEqual(fd, { focus: { [D(1)]: 80 }, pauses: { [D(1)]: 1 } }, 'minutes worked without the pauses, and how many pauses')
assert.deepEqual(appMinutes([{ app: 'Bloom', s: at(1, 9), e: at(1, 9) + 600000 }, { app: 'Mail', s: at(2, 9), e: at(2, 9) + 600000 }]), { [D(1)]: 10, [D(2)]: 0 }, '0 on a day the phone reported other apps')

const food = foodDays([{ eatenAt: at(1, 8), amount: 'half', nutrition: { kcal: [200, 400], caffeine: 100, sugar: 10 } }, { eatenAt: at(1, 12), nutrition: { kcal: [500, 500] } }, { eatenAt: at(2, 12), nutrition: null }, { eatenAt: null, nutrition: { kcal: [100, 100] } }])
assert.deepEqual(food, { kcal: { [D(1)]: 650 }, caffeine: { [D(1)]: 50 }, sugar: { [D(1)]: 5 } }, 'the middle of the estimate for the part you had; a nutrient not listed is 0 recorded; no estimate or no time is unknown')
assert.deepEqual(spentDays({ entries: [{ date: D(1), amount: 20, categoryId: 'x' }, { date: D(1), amount: 5, categoryId: 'y' }, { date: D(2), amount: 9, categoryId: 'y' }], folders: [{ categories: [{ id: 'x', kind: 'expense' }, { id: 'y', kind: 'income' }] }] }), { [D(1)]: 20, [D(2)]: 0 }, 'money out; a day with only money in is 0')

const work = [{ id: 'w', label: 'Work', block: true, freq: 'weekly', days: ["monday","tuesday","wednesday","thursday","friday"], startDate: '2026-01-01', location: { name: 'Office' } }]
const od = offDays({ recurring: work, vacations: [{ startDate: D(2), endDate: D(2), label: 'Day off' }, { startDate: D(3), endDate: D(3), label: 'Working from home' }], exceptions: { [`w@${D(4)}`]: true }, from: D(1), to: D(7) })
assert.deepEqual(od.off, { [D(1)]: 0, [D(2)]: 1, [D(3)]: 0, [D(4)]: 1, [D(7)]: 0 }, 'a day off you said, or every Work skipped; the weekend of the 5th and 6th left out')
assert.deepEqual(od.remote, { [D(1)]: 0, [D(2)]: 0, [D(3)]: 1, [D(4)]: 0, [D(7)]: 0 }, 'remote by its name')
assert.deepEqual(offDays({ recurring: [], vacations: [], from: D(1), to: D(7) }), { off: {}, remote: {} }, 'nothing without a Work')

const mv = moveDays([{ start: at(1, 8), end: at(1, 8) + 1200000, trip: true, k: 'walk' }, { start: at(1, 9), end: at(1, 17), name: 'Office' }, { start: at(2, 8), end: at(2, 20), trip: true }, { start: at(3, 9), end: at(3, 10) }], { modeOf: s => s.k || '', now: at(9, 0) })
assert.deepEqual(mv, { onway: { [D(1)]: 20, [D(2)]: 0, [D(3)]: 0 }, walk: { [D(1)]: 20, [D(2)]: 0, [D(3)]: 0 } }, 'trips add up; a 12-hour trip is a phone gone quiet; a day of places and no trip is 0')
assert.deepEqual(studyMinutes({ [D(1)]: [{ mins: 25 }, { mins: 30 }], [D(2)]: [] }), { [D(1)]: 55 })
const gm = goalMinutes({ entries: [{ date: D(1), title: 'Anki', mins: 60, goal: 'g1' }, { date: D(2), title: 'Laundry', mins: 30 }], goals: [{ id: 'g1', name: 'MCAT', words: ['anki'] }] })
assert.deepEqual(gm.each.g1, { [D(1)]: 60, [D(2)]: 0 }, 'minutes on a goal, 0 on a day you logged other things')
const moon = moonDays(D(1), D(3))
assert.ok(Object.keys(moon).length === 3 && Object.values(moon).every(v => v >= 0 && v <= 100), 'how full the moon was, each evening')
assert.deepEqual(nightFixes({ [D(1)]: { bed: '23:30', wake: '07:15' }, [D(2)]: { bed: '', wake: '' } }), { bed: { [D(1)]: 1410 }, wake: { [D(2)]: 435 } }, 'your own bed time on the evening, wake on the morning after')

// The registry: every column has words, and the ones that can't be an outcome say so.
for (const i of INPUTS) assert.ok(i.key && i.area && i.did && i.do && i.other && i.lags, `${i.key} has its words`)
assert.equal(inputDriver('tune:soothed', 'Soothed me').did, 'you marked a song “Soothed me”')
assert.equal(inputDriver('on:MCAT').do, 'you spend more than {t} on MCAT', 'a goal keeps its name as written')
assert.equal(inputOutcome('kcal').say(650), 'you recorded about 650 kcal on average')
assert.equal(inputOutcome('moon'), null, 'the moon is never what a day leads to')
assert.ok(inputTwice('kcal', 'caffeine') && inputTwice('on:MCAT', 'goal:MCAT') && !inputTwice('kcal', 'mood'), 'columns from the same record are never compared')
assert.equal(inputOf('tag:manic').music, true)

// Columns need enough days on each side before they're in the table.
const songFeels = Array.from({ length: 12 }, (_, i) => ({ at: at(i + 1, 9), feels: i % 2 ? ['soothed'] : [], stars: 1 + (i % 5) }))
const cols = inputColumns({ today: D(14), days: 14, songFeels, phases: { [D(1)]: 'manic' }, now: at(14, 12) }, { minSide: 5 })
assert.ok(cols.keys.includes('stars') && cols.keys.includes('tune:soothed') && cols.keys.includes('moon'), JSON.stringify(cols.keys))
assert.ok(!cols.keys.includes('phase:manic'), 'one named day is not a column')
assert.equal(cols.names['tune:soothed'], 'Soothed me')
assert.ok(inputColumns({ today: D(14), days: 14, keep: ['phase:manic'], phases: { [D(1)]: 'manic' } }, { minSide: 5 }).keys.includes('phase:manic'), 'a column a theory is written on stays')
console.log('Day inputs (the rest): all passed')

// A long list of names adds only the most-recorded ones, so the pairs tried don't multiply.
{
  const songFeels = [], feelChoices = []
  for (let n = 0; n < 9; n++) { feelChoices.push({ id: 'f' + n, name: 'Feel ' + n }); for (let i = 1; i <= 5 + n; i++) songFeels.push({ at: at(i, 9), feels: ['f' + n], stars: 3 }) }
  for (let i = 20; i <= 26; i++) songFeels.push({ at: at(i, 9), feels: [], stars: 3 })
  const cols = inputColumns({ today: D(27), songFeels, feelChoices }, { minSide: 5 }), tuneKeys = cols.keys.filter(k => k.startsWith('tune:'))
  assert.equal(tuneKeys.length, MOST['tune:'], 'a family keeps its most-recorded names only')
  assert.ok(tuneKeys.includes('tune:f8') && !tuneKeys.includes('tune:f0'), 'the ones with the most days stay')
}
// How each stop was travelled can be a list beside the stops, as a worker can't be sent a function.
{
  const stops = [{ start: at(1, 8), end: at(1, 8) + 30 * 60000, trip: true }, { start: at(1, 10), end: at(1, 10) + 20 * 60000, trip: true }]
  const a = moveDays(stops, { modeOf: (s) => (s === stops[0] ? 'walk' : 'drive'), now: at(2, 12) })
  const cols = inputColumns({ today: D(2), placeStops: stops, modes: ['walk', 'drive'], keep: ['walk', 'onway'] }, { minSide: 5 })
  assert.deepEqual(cols.cols.walk, a.walk, 'a list of modes gives the same walking minutes')
}

// The few words on a pattern's picture: the input's own, with her name for it.
assert.equal(inputLabel('on:MCAT', null, true), 'More time on MCAT')
assert.equal(inputLabel('tune:lifted', 'Lifted my mood', false), '“Lifted my mood” less often')
assert.equal(inputLabel('kcal', null, true), 'More food logged')
assert.equal(inputLabel('phase:luteal', 'luteal', true), null, 'a phase is not a result')
assert.equal(inputLabel('mood', null, true), null, 'not for the columns the scientist had already')

// ── Neutral conditions: how much, not whether it was logged ───
import { levelDays } from '../src/lib/dayInputs.js'
import { conditionIntensityLabel, goodOf, isGoodState, makeEffect } from '../src/lib/wellness.js'
import { around, titleOf } from '../src/lib/around.js'
import { fillFolder } from '../src/lib/fxFolders.js'
const look = makeEffect({ name: 'Curliness', kind: 'both', good: 'neutral', once: true })
assert.deepEqual([look.kind, look.good, isGoodState(look), goodOf(look)], ['both', 'neutral', false, 'neutral'], 'neutral and both are kept')
assert.equal(isGoodState({ name: 'Healthy', good: 'neutral' }), false, 'neutral wins over the name')
assert.deepEqual([1, 3, 5, 8, 10].map(n => conditionIntensityLabel(n, look)), ['Barely there', 'A little', 'Some', 'A lot', 'Most it gets'], 'never good or bad')
assert.deepEqual(fillFolder([look], 'Hair', [look.id])[0].good, 'neutral')
const once = (d, h, n, id = look.id) => ({ effectId: id, start: iso(d, h), end: iso(d, h), intensity: n })
const lvFx = [look, { ...look, id: 'old', name: 'curliness ' }, ...effects], lvEp = [once(1, 9, 4), once(1, 20, 8), once(2, 9, null), once(3, 9, 2, 'old'), { effectId: 'a', start: iso(3, 9), end: iso(3, 10), intensity: 9 }]
const lv = levelDays({ effects: lvFx, episodes: lvEp })
assert.deepEqual(lv.each, { [look.id]: { [D(1)]: 6, [D(3)]: 2 } }, 'the day’s average, two of one name together, unrated unknown, others left out')
const lvCd = conditionDays({ effects: lvFx, episodes: lvEp, now: at(9, 12) })
assert.deepEqual([Object.keys(lvCd.each), lvCd.sore[D(1)], lvCd.well[D(1)]], [['a'], 0, 0], 'neutral is neither a hard day nor a good one')
const ups = '01101001110010110001', many = Array.from({ length: 20 }, (_, i) => once(i + 1, 9, +(ups[i - 1] || 0) ? 8 : 3)), col = inputColumns({ effects: lvFx, episodes: many })
assert.ok(col.keys.includes('level:' + look.id) && col.names['level:' + look.id] === 'Curliness' && col.looks['level:' + look.id])
assert.equal(inputDriver('level:x', 'Curliness').did, 'you rated curliness above {t}')
assert.equal(inputLabel('level:x', 'Curliness', false), 'Lower curliness')
assert.deepEqual(titleOf('level:x', 'Curliness'), { over: 'Higher', name: 'Curliness' })
const tbl = Array.from({ length: 20 }, (_, i) => ({ date: D(i + 1), mood: +ups[i] ? 5 : 2 }))
const near = around('sym:' + look.id, { table: tbl, effects: lvFx, episodes: many, today: D(28) })
assert.equal(near.days, 20); assert.ok(near.more.some(f => f.driver === 'mood') && /curliness higher/i.test(near.more[0].head + near.more[0].text), 'tapped, it goes by the rating')
console.log('Neutral conditions: all passed')

// The clocks go back on Nov 1, 2026 in the US: a session in that day's last hour ends, and is counted once.
{
  const { appMinutes } = await import('../src/lib/dayInputs.js')
  const start = new Date(2026, 10, 1, 23, 30).getTime()
  assert.deepEqual(appMinutes([{ s: start, e: start + 3600000, app: 'Bloom' }]), { '2026-11-01': 30, '2026-11-02': 30 })
  console.log('A 25-hour day: passed')
}
