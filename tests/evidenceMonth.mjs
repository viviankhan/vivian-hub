// Made-up records for the evidence tests: an invented person, 17 weeks, in the
// shapes Bloom really saves. `plant` says which real effects are in them.
export const TODAY = '2026-12-20'
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const key = (back, from = TODAY) => { const d = new Date(from + 'T12:00:00'); d.setDate(d.getDate() - back); return iso(d) }
export const at = (k, h, m = 0) => new Date(`${k}T00:00:00`).getTime() + (h * 60 + m) * 60000
export const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
export const GOALS = [
  { id: 'grant', name: 'Harbor grant', words: 'grant budget, aims page', projects: [], cats: ['writing'] },
  { id: 'survey', name: 'Harbor survey', words: 'survey, tide pool, plates', projects: [], cats: ['field'] },
  { id: 'choir', name: 'Choir', words: 'choir, rehearsal', projects: [], cats: ['music'] },
]
const clamp = (v) => Math.max(1, Math.min(5, Math.round(v * 10) / 10))

export function month({ seed = 5, plant = true, days = 118, turn = false } = {}) {
  const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)]
  const commitments = [], completions = {}, log = [], checkins = [], timeLogs = [], nights = [], placeStops = [], sessions = [], foodLog = [], plays = []
  const task = (id, text, date, done, more = {}) => { commitments.push({ id, text, date, time: '14:00', durationMins: 60, done, ...more }); if (done) { completions[id] = true; log.push({ id: 'l' + id, date, label: '2:00 PM — ' + text, storageKey: id, ts: new Date(at(date, 15)).toISOString() }) } }
  for (let i = days; i >= 0; i--) {
    const k = key(i), dow = new Date(k + 'T12:00:00').getDay(), workday = dow >= 1 && dow <= 5 && r() > 0.08
    // The night before, and how long the day at the station ran.
    const short = r() < 0.5, sleep = short ? 310 + r() * 60 : 440 + r() * 60, long = workday && r() < 0.5, mins = workday ? (long ? 560 + r() * 60 : 380 + r() * 60) : 0
    const moved = r() < 0.4, both = plant && short && long
    if (i !== 3 && i !== 5) nights.push({ date: key(i + 1), bedMs: at(k, 7) - sleep * 60000, wakeMs: at(k, 7), sleepMins: Math.round(sleep) })
    if (workday) placeStops.push({ name: 'Tern Station', start: at(k, 9), end: at(k, 9) + mins * 60000 })
    placeStops.push({ name: 'Home', start: at(k, 9) + (workday ? mins : 0) * 60000, end: at(k, 23, 30) })
    if (moved) timeLogs.push({ id: 't' + k, date: k, mins: 45, title: 'Climbing', cat: 'fitness', createdAt: new Date(at(k, 19)).toISOString() })
    else timeLogs.push({ id: 't' + k, date: k, mins: 20, title: 'Tidy up', cat: 'home', createdAt: new Date(at(k, 19)).toISOString() })
    const song = i % 2 ? pick(['Lantern', 'Rope']) : pick(['Low Water', 'Rope']); plays.push({ at: at(k, 20), artist: 'The Quiet Tides', track: song })
    const lift = (plant && song === 'Lantern' ? 0.9 : 0) + (plant && moved ? (turn && i <= 14 ? -1.2 : 0.9) : 0)
    if (i > 0) checkins.push({ id: 'c' + k, ts: new Date(at(k, 21)).toISOString(), mood: 3, moodFine: clamp(2.7 + lift + (r() - .5)), health: clamp(3.8 - (both ? 1.3 : 0) + (r() - .5)), energy: clamp(3.3 + (r() - .5)), energyPicked: true, emotions: [] })
    sessions.push({ app: 'Birdle', s: at(k, 12), e: at(k, 12, 10 + Math.round(r() * 50) + (plant && i < 7 ? 70 : 0)), exact: true }, { app: 'Maps', s: at(k, 17), e: at(k, 17, 5 + Math.round(r() * 20)), exact: true })
    foodLog.push({ id: 'f' + k, food: r() < 0.5 ? 'Coffee' : 'Oatmeal', slot: 'breakfast', eatenAt: at(k, 8), recordedAt: at(k, 8), servings: null })
    for (let n = 0; n < 4; n++) plays.push({ at: at(k, 10 + n), artist: 'The Quiet Tides', track: pick(['Low Water', 'Rope']) })
    // Four planned things a day; fewer get ticked on a long day after a short night.
    for (let n = 0; n < 4 && i > 0; n++) task(`p${k}-${n}`, pick(['Return library books', 'Water the plants', 'Sort receipts', 'Call the bank']), k, r() < (both ? 0.3 : 0.8))
    if (i > 6 && i % 7 === 2) task(`g${k}`, 'Draft the grant budget', k, true)
    if (i > 6 && i % 7 === 4) task(`s${k}`, 'Count plates in the tide pool', k, true, { cats: ['field'], recordValues: { samples: 10 } })
  }
  // This week, by hand.
  ;[1, 2, 3, 4, 5].forEach(i => task(`gw${i}`, ['Grant budget: travel', 'Aims page, second draft', 'Harbor grant letters', 'Grant budget: boats', 'Aims page, figures'][i - 1], key(i), true))
  task('sw1', 'Count plates in the tide pool', key(1), true, { cats: ['field'], recordValues: { samples: 14 } })
  task('sw2', 'Count plates in the tide pool', key(2), true, { cats: ['field'], recordValues: { samples: 12 } })
  task('sw3', 'Count plates in the tide pool', key(3), true, { cats: ['field'] })
  task('pn1', 'Send Priya Nair the map', key(4), true); task('pn2', 'Plate photos for Priya', key(2), true); task('pn3', 'Send Priya Nair the plate list', key(-1), false)
  task('an1', 'Lunch with Ann', key(2), true)
  task('hb', 'Harbor', key(3), true)
  const recurring = [{ id: 'z', label: '8:00 AM — Zentrol 25 mg', freq: 'daily', startDate: key(days) }, { id: 'q', label: '9:00 PM — Quillate', freq: 'daily', startDate: key(days) }]
  for (let i = days; i >= 1; i--) { completions[`${key(i)}_q`] = true; if (![2, 4].includes(i)) completions[`${key(i)}_z`] = i === 5 ? false : true }
  return {
    today: TODAY, now: at(TODAY, 12), log, timeLogs, nights, placeStops, sessions, plays, goals: GOALS, workPlace: 'Tern Station',
    people: [{ name: 'Priya Nair', role: 'survey lead' }, { name: 'Ann Lee' }, { name: 'Ann Bell' }],
    labelMeta: { field: { fields: [{ id: 'samples', type: 'number', name: 'Samples' }] } },
    data: { commitments, completions, recurring, checkins, foodLog, medIds: { z: true, q: true }, dayNotes: {}, exceptions: {}, effects: [], episodes: [], journal: [] },
  }
}
