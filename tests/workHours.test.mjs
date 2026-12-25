// Your hours at work, from the check-ins (src/lib/workHours.js), and how they
// count toward the work-day goal in Goals (src/lib/compass.js, src/lib/aiTime.js).
import assert from 'node:assert/strict'
import { workPlacesOf, workStays, workEntries } from '../src/lib/workHours.js'
import { GOALS } from './_goals.mjs'
import { goalsOf, matchGoal, rankTime, advice } from '../src/lib/compass.js'
import { nameSessions, aiEntries } from '../src/lib/aiTime.js'

const at = (date, h, m = 0) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
const WORK = { lat: 40.0, lng: -90.0, name: 'Lab Building, Springfield', autoStart: true, radius: 400 }
const HOME = { lat: 40.03, lng: -90.03, name: 'Home' }

// Where the Work block happens: a block with a place and Start on arrival.
{
  const rows = [
    { id: 'r-work-mon', block: true, location: WORK },
    { id: 'r-work-tuefri', block: true, location: WORK },                 // same place: listed once
    { id: 'r-clockin', location: { ...WORK, autoStart: false } },          // not a block
    { id: 'r-wind', block: true, location: { ...HOME, autoStart: false } }, // no Start on arrival
  ]
  const places = workPlacesOf(rows)
  assert.equal(places.length, 1)
  assert.equal(places[0].name, 'Lab Building')
  assert.deepEqual(workPlacesOf([]), [])
}

// Stays at the work place, by day.
const D1 = '2026-12-08', D2 = '2026-12-09', D3 = '2026-12-10'
const stops = [
  { key: 'home', lat: HOME.lat, lng: HOME.lng, start: at(D1, 0), end: at(D1, 9, 20) },
  { key: null, trip: true, lat: 40.015, lng: -90.015, start: at(D1, 9, 20), end: at(D1, 9, 45) },
  { key: 'work', lat: WORK.lat, lng: WORK.lng, start: at(D1, 9, 45), end: at(D1, 16, 37) },   // 6h 52m
  { key: 'home', lat: HOME.lat, lng: HOME.lng, start: at(D1, 17, 2), end: at(D2, 9, 28) },
  { key: 'work', lat: WORK.lat, lng: WORK.lng, start: at(D2, 9, 55), end: at(D2, 12, 0) },     // 2h 5m
  { key: 'cafe', lat: 40.0023, lng: -89.9962, start: at(D2, 12, 0), end: at(D2, 12, 40) },     // lunch out, not work
  { key: 'work', lat: WORK.lat, lng: WORK.lng, start: at(D2, 12, 40), end: at(D2, 17, 39) },   // 4h 59m
  { key: 'work', lat: WORK.lat, lng: WORK.lng, start: at(D3, 22, 0), end: null },              // still there
]
{
  const places = workPlacesOf([{ block: true, location: WORK }])
  const stays = workStays(stops, places, { now: at(D3, 23, 0) })
  assert.deepEqual(stays.map(x => [x.date, x.mins]), [[D1, 412], [D2, 125], [D2, 299], [D3, 60]])
  // A range cuts them.
  assert.deepEqual(workStays(stops, places, { from: at(D2, 0), to: at(D2, 24), now: at(D3, 23, 0) }).map(x => x.mins), [125, 299])
  // No work place, no stays.
  assert.deepEqual(workStays(stops, [], { now: at(D3, 23, 0) }), [])
  // A stay over midnight is split between the two days.
  const late = workStays([{ key: 'w', lat: WORK.lat, lng: WORK.lng, start: at(D1, 22, 0), end: at(D2, 1, 30) }], places, { now: at(D3, 0) })
  assert.deepEqual(late.map(x => [x.date, x.mins]), [[D1, 120], [D2, 90]])

  // One entry a day; lab steps already counted that day are not added twice.
  const entries = workEntries(stays, { already: { [D1]: 90 }, title: 'Hours at Lab Building', goal: 'harbor' })
  assert.deepEqual(entries.map(e => [e.date, e.mins, e.atWorkMins]), [[D1, 322, 412], [D2, 424, 424], [D3, 60, 60]])
  assert.equal(entries[0].goal, 'harbor')
  assert.equal(entries[0].desc, '6h 52m at work, from the check-ins')
  // A day the lab steps already cover adds nothing.
  assert.deepEqual(workEntries(stays, { already: { [D1]: 500, [D2]: 500, [D3]: 500 } }), [])
}

// The work-day goal takes the hours; the rest of the goals are compared as before.
{
  const goals = goalsOf(GOALS)
  assert.equal(goals[0].id, 'harbor')
  assert.equal(goals[0].atWork, true)
  assert.equal(matchGoal({ title: 'Hours at Lab Building', goal: 'harbor' }, goals), 'harbor')
  assert.equal(matchGoal({ title: 'Hours somewhere', goal: 'nope' }, goals), null)
  // Work tasks labelled career belong to the lab job, not to applications.
  assert.equal(matchGoal({ title: 'Check email', cat: 'career' }, goals), 'harbor')
  assert.equal(matchGoal({ title: 'AMCAS personal statement', cat: 'career' }, goals), 'apps')

  const places = workPlacesOf([{ block: true, location: WORK }])
  const stays = workStays(stops, places, { now: at(D3, 23, 0) })
  const work = workEntries(stays, { goal: 'harbor', title: 'Hours at Lab Building' })
  const rank = rankTime([...work, { date: D2, mins: 120, title: 'MCAT Khan reading', cat: 'study' }, { date: D2, mins: 300, title: 'Duet', kind: 'ai' }], goals)
  assert.equal(rank.rows[0].id, 'harbor')
  assert.equal(rank.rows[0].mins, 412 + 424 + 60)
  // The comparison advice still starts from the first goal outside work.
  const tips = advice({ rank, goals, sittings: [], now: at(D3, 23, 0), phrase: 'this week' })
  assert.ok(tips.some(t => t.id === 'tools-over' && t.said.includes('MCAT: 2h')))
  assert.ok(!tips.some(t => /Harbor project/.test(t.said)))
}

// Claude or ChatGPT time during work hours is not added a second time, and
// the work hours don't rename the sitting.
{
  const sitting = { s: at(D2, 10, 0), e: at(D2, 11, 0), mins: 60, tools: ['Claude'], devices: ['phone'] }
  const evening = { s: at(D2, 19, 0), e: at(D2, 20, 0), mins: 60, tools: ['ChatGPT'], devices: ['laptop'] }
  const counted = [{ s: at(D2, 9, 55), e: at(D2, 12, 0) }]
  const named = nameSessions([sitting, evening], { counted })
  assert.equal(named[0].extraMins, 0)
  assert.equal(named[0].title, 'Claude & ChatGPT')
  assert.equal(named[1].extraMins, 60)
  assert.deepEqual(aiEntries(named).map(e => e.mins), [60])
}

console.log('workHours tests passed')
