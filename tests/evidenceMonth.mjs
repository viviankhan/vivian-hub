// Made-up records for the evidence tests: an invented person, in the shapes
// Bloom really saves. `sparse` is the main one: records the way people keep them,
// with gaps. `month` has something every day for 17 weeks.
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
  for (let i = days; i >= 1; i--) { completions[`${key(i)}_q`] = true; if (![2, 4, 5].includes(i)) completions[`${key(i)}_z`] = true }
  return {
    missing: 'no', today: TODAY, now: at(TODAY, 12), log, timeLogs, nights, placeStops, sessions, plays, goals: GOALS, workPlace: 'Tern Station',
    people: [{ name: 'Priya Nair', role: 'survey lead' }, { name: 'Ann Lee' }, { name: 'Ann Bell' }],
    labelMeta: { field: { fields: [{ id: 'samples', type: 'number', name: 'Samples' }] } },
    data: { commitments, completions, recurring, checkins, foodLog, medIds: { z: true, q: true }, dayNotes: { [`${key(5)}_z`]: { skipped: true } }, exceptions: {}, effects: [], episodes: [], journal: [] },
  }
}

// Records as thin as real ones: 5 months of tasks with ticks on about 93 days,
// ratings on about 54 days of the last 17 weeks (about 3 on a rated day), the
// health rating only for the last 17 days, places for 7 weeks, apps for 17 days,
// music and food for a few days.
//   plant   real effects: exercise lifts the next rating, what's planned early
//           gets ticked more, and more so on days with less planned
//   mood    'even': each rating around the same middle; 'drift': the middle wanders
//           from day to day and each day has its own
//   streaks what you do comes in runs, a week on and a week off
//   low     you go climbing when your mood is low, and it does nothing
//   away    ratings are missing more on work days and on bad days
//   mixed   office days change to other weekdays half way
export function sparse({ seed = 5, plant = true, mood = 'even', streaks = false, low = false, away = false, mixed = false, days = 150 } = {}) {
  const r = rng(seed * 7919 + 13), g = () => (r() + r() + r() - 1.5) * 1.1, pick = (a) => a[Math.floor(r() * a.length)]
  for (let i = 0; i < 5; i++) r()
  const commitments = [], completions = {}, log = [], checkins = [], timeLogs = [], nights = [], placeStops = [], sessions = [], foodLog = [], plays = [], journal = []
  const used = new Set(), rated = new Set()
  // Days in use come in runs, with days missed between them.
  for (let i = 1, on = true; i <= days; i++) { if (r() < (on ? 0.22 : 0.4)) on = !on; if (on) used.add(i) }
  for (let i = 1; used.size > 93; i = (i % days) + 1) if (used.has(i) && r() < 0.05) used.delete(i)
  for (let i = 1; used.size < 93; i = (i % days) + 1) if (!used.has(i) && r() < 0.05) used.add(i)
  const drift = []; for (let i = days, m = 0; i >= 0; i--) { m = 0.85 * m + 0.45 * g(); drift[i] = mood === 'drift' ? m : 0 }
  const work = {}; for (let i = days; i >= 0; i--) { const dow = new Date(key(i) + 'T12:00:00').getDay(); work[i] = (mixed && i < days / 2 ? [0, 2, 3, 6] : [1, 2, 3, 4, 5]).includes(dow) && r() > 0.1 }
  const pool = [...used].filter(i => i <= 119); let guard = 0
  while (rated.size < Math.min(54, pool.length) && guard++ < 20000) { const i = pick(pool); if (away && r() < (work[i] ? 0.5 : 0.1) + (drift[i] < -0.3 ? 0.35 : 0)) continue; rated.add(i) }
  const run = (i, n) => (Math.floor(i / 7 + n) % 2 ? 0.75 : 0.1)
  const task = (id, text, date, h, mins, done, more = {}) => { commitments.push({ id, text, date, time: `${String(h).padStart(2, '0')}:00`, durationMins: mins, done, ...more }); if (done) { completions[id] = true; log.push({ id: 'l' + id, date, label: text, storageKey: id, ts: new Date(at(date, h, mins + 5)).toISOString() }) } }
  const small = ['Return library books', 'Water the plants', 'Sort receipts', 'Call the bank', 'Fold the washing', 'Post the parcel']
  for (let i = days; i >= 1; i--) {
    const k = key(i), on = used.has(i), climb = on && r() < (streaks ? run(i, 0) : 0.4), climbAt = pick([11, 14, 18]), n = 2 + Math.floor(r() * 5), busy = n > 4
    if (i <= 49 && r() < 0.8) { const h = work[i] ? 7 + r() * 3 : 0; if (work[i]) placeStops.push({ name: 'Tern Station', start: at(k, 9), end: at(k, 9) + h * 3600000 }); placeStops.push({ name: 'Home', start: at(k, 9) + h * 3600000, end: at(k, 23, 30) }) }
    if (i <= 49 && r() < 0.8) { const m = 380 + (streaks && Math.floor(i / 7) % 2 ? -60 : 0) + g() * 60; nights.push({ date: key(i + 1), bedMs: at(k, 7) - m * 60000, wakeMs: at(k, 7), sleepMins: Math.round(m) }) }
    if (i <= 17) { sessions.push({ app: 'Birdle', s: at(k, 12), e: at(k, 12, 10 + Math.round(r() * 50)), exact: true }, { app: 'Maps', s: at(k, 17), e: at(k, 17, 5 + Math.round(r() * 20)), exact: true }) }
    if (i <= 10) for (let j = 0; j < 4; j++) plays.push({ at: at(k, 10 + j * 3), artist: 'The Quiet Tides', track: pick(['Lantern', 'Low Water', 'Rope']) })
    if (i <= 9 && on) foodLog.push({ id: 'f' + k, food: r() < 0.5 ? 'Coffee' : 'Oatmeal', slot: 'breakfast', eatenAt: at(k, 8), recordedAt: at(k, 8), servings: null })
    // Planned things, some early and some late. On a day off the app nothing gets ticked.
    const hours = [9, 10, 14, 18, 19, 20]
    for (let j = 0; j < n; j++) { const h = hours[(j * 5 + i) % 6], p = plant ? (h < 12 ? 0.85 : h > 16 ? 0.45 : 0.65) - (busy ? 0.2 : 0) : 0.6; task(`p${k}-${j}`, pick(small), k, h, 30, on && r() < p) }
    if (i % 4 === 1) task(`g${k}`, pick(['Draft the grant budget', 'Harbor grant letters', 'Aims page']), k, 13, 60, on && r() < 0.7)
    if (i % 5 === 2) task(`s${k}`, 'Count plates in the tide pool', k, 15, 60, on && r() < 0.8, { cats: ['field'] })
    if (rated.has(i)) {
      const base = 3 + drift[i], hs = [9 + r() * 2, 12.5 + r(), 16 + r() * 1.5, 20 + r() * 2].filter(() => r() < 0.78); if (!hs.length) hs.push(20)
      let last = null, went = false
      hs.forEach((h, j) => {
        const v = clamp(base + g() * 0.7 + (plant && climb && climbAt + 1.1 < h ? 0.9 : 0)); if (low && last != null && last < 2.8 && !went && j) { timeLogs.push({ id: 't' + k, date: k, mins: 45, title: 'Climbing', cat: 'fitness', startMs: at(k, 0, Math.round((hs[j - 1] + h) * 30)) - 1200000, createdAt: new Date(at(k, Math.floor(h))).toISOString() }); went = true }
        last = v; checkins.push({ id: `c${k}-${j}`, ts: new Date(at(k, 0, Math.round(h * 60))).toISOString(), mood: Math.round(v), moodFine: v, energy: Math.round(clamp(3 + drift[i] / 2 + g() * 0.6)), energyPicked: true, health: i <= 17 ? Math.round(clamp(3 + g())) : undefined, emotions: [] })
      })
    }
    if (climb && !low) timeLogs.push({ id: 't' + k, date: k, mins: 45, title: 'Climbing', cat: 'fitness', startMs: at(k, climbAt), createdAt: new Date(at(k, climbAt, 50)).toISOString() })
  }
  const recurring = [{ id: 'z', label: '8:00 AM — Zentrol 25 mg', freq: 'daily', startDate: key(days) }]
  for (const i of used) if (r() < 0.9) completions[`${key(i)}_z`] = true
  return { missing: 'no', today: TODAY, now: at(TODAY, 12), log, timeLogs, nights, placeStops, sessions, plays, goals: GOALS, workPlace: 'Tern Station', people: [{ name: 'Priya Nair', role: 'survey lead' }], labelMeta: {},
    data: { commitments, completions, recurring, checkins, foodLog, medIds: { z: true }, dayNotes: {}, exceptions: {}, effects: [], episodes: [], journal } }
}

// The same thin records with everything else people record on top: steps in
// steps, a heading with a list under it, notes with amounts in them, a journal,
// timed steps, symptoms, calendar events and a weekly medicine.
export function full(o = {}) {
  const m = sparse(o), r = rng((o.seed || 5) * 104729 + 7), subs = {}, runs = [], c = cycles({ seed: o.seed || 5, n: 17 }), notes = { ...c.data.dayNotes }, comp = { ...m.data.completions, ...c.data.completions }, events = [], journal = []
  for (let i = 0; i < 5; i++) r()
  for (const x of [...m.data.commitments]) {
    const on = x.done, ids = [0, 1, 2].map(i => `${x.id}s${i}`)
    if (r() < 0.6) { x.subtasks = ids.map((id, i) => ({ id, text: ['Set out', 'Do it', 'Put away'][i], done: on && r() < 0.8 })); subs[x.id] = { [ids[1]]: [{ id: ids[1] + 'a', text: 'First half' }], [ids[1] + 'a']: [{ id: ids[1] + 'b', text: 'The hard part' }] }; if (on && r() < 0.5) { comp[`${x.id}~${ids[1]}/${ids[1]}a`] = true; runs.push({ task: x.id, step: ids[1], ms: (20 + r() * 50) * 60000, day: x.date }) } }
    if (on && r() < 0.25) notes[`${x.date}_${x.id}`] = { text: `counted ${5 + Math.floor(r() * 20)} plates${r() < 0.3 ? ', headache after' : ''}` }
  }
  for (let i = 100; i > 0; i--) { const k = key(i); if (r() < 0.3) journal.push({ id: 'j' + i, at: at(k, 22), text: ['Quiet day by the harbor.', 'Rehearsal ran late. My knee hurts 4/10.', 'Read 12 pages. Need to buy rope.', 'Bad headache today.', 'Counted 9 plates for the survey.', 'No headache for once.'][Math.floor(r() * 6)] }); if (r() < 0.4) events.push({ id: 'v' + i, title: 'Boat check', date: k, start: at(k, 11), end: at(k, 12) })
    if (r() < 0.4) m.data.commitments.push({ id: 'h' + i, text: 'Evening tasks', date: k, time: '19:00', done: r() < 0.5, subtasks: [{ id: 'h1', text: 'Climbing shoes away', done: r() < 0.5 }, { id: 'h2', text: 'Harbor survey labels', done: r() < 0.5 }] }) }
  return { ...m, events, stepTimes: { subs, runs }, data: { ...m.data, completions: comp, journal, dayNotes: notes, recurring: [...m.data.recurring, ...c.data.recurring], medIds: { ...m.data.medIds, m: true }, effects: c.data.effects, episodes: c.data.episodes } }
}

// A medicine every `every` days, as a step with its own days inside a daily one,
// for `n` cycles, and pain logged about `perWeek` days a week, more when it's bad.
//   effect    points added in the day before it's due (0: nothing real)
//   weekday   points added on one fixed weekday, whatever's due
//   confirm   the share of doses ticked with a time; late: some of those days late
export const DAYS7 = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
export function cycles({ seed = 1, n = 12, effect = 0, weekday = null, perWeek = 1.75, every = 7, confirm = 0.15, late = 0, wander = 0.6, checkins = 0.45, intensity = 0.85 } = {}) {
  const r = rng(seed * 7919 + 31), g = () => (r() + r() + r() - 1.5) * 1.6, total = n * every + 3; for (let i = 0; i < 5; i++) r()
  const due = (i) => (i - 2) % every === 0   // days back: the last one was due 2 days ago
  const completions = {}, dayNotes = {}, episodes = [], cks = []; let m = 0, id = 0
  const dow = DAYS7[new Date(key(2) + 'T12:00:00').getDay()]
  for (let i = total; i >= 1; i--) {
    const k = key(i); m = wander * m + g() * 0.7
    completions[`${k}_m`] = r() < 0.8 || undefined
    const before = due(i - 1) || due(i), w = weekday === new Date(k + 'T12:00:00').getDay() ? 2.5 : 0, pain = Math.max(0, 3.2 + m + (before ? effect : 0) + w + g() * 0.6)
    if (due(i) && r() < confirm) { const d = r() < late ? 1 + Math.floor(r() * 2) : 0, id2 = `${k}_m~z`; completions[id2] = true; dayNotes[id2] = { takenAt: new Date(at(key(Math.max(0, i - d)), 20)).toISOString() } }
    // A weekly step used to be ticked along with the medicine, with nothing said about it.
    if (every === 7 && due(i) && completions[`${k}_m`] && !completions[`${k}_m~z`]) completions[`${k}_m~z`] = true
    if (r() < checkins) cks.push({ id: 'c' + k, ts: new Date(at(k, 13)).toISOString(), mood: 3, moodFine: 3 + g() / 3 })
    // Logged about that often, and likelier the worse it is.
    if (r() < perWeek / 7 * (0.4 + pain / 5)) for (let j = 0; j < (r() < 0.25 ? 3 : 1); j++) episodes.push({ id: 'p' + id++, effectId: 'fx', start: at(k, 9 + j * 3), end: null, intensity: r() < intensity ? Math.max(1, Math.min(10, Math.round(pain + g() * 0.3))) : null, note: '' })
  }
  const step = { id: 'z', text: 'Zentrol 25 mg', days: [dow] }
  const recurring = every === 7 ? [{ id: 'm', label: '8:00 PM — Morning and night pills', freq: 'daily', startDate: key(total), subtasks: [step, { id: 'v', text: 'Fish oil' }] }]
    : [{ id: 'm', label: '8:00 PM — Zentrol 25 mg', freq: 'daily', interval: every, startDate: key(2 + every * n) }]
  if (every !== 7) for (const k of Object.keys(completions)) { const d = k.replace('_m~z', '_m'); if (k.endsWith('_m~z')) { completions[d] = true; dayNotes[d] = dayNotes[k]; delete completions[k]; delete dayNotes[k] } else delete completions[k] }
  return { missing: 'no', today: TODAY, now: at(TODAY, 12), days: total + 10, goals: [], data: { commitments: [], completions, recurring, checkins: cks, medIds: { m: true }, dayNotes, exceptions: {}, effects: [{ id: 'fx', name: 'Shoulder pain' }], episodes, journal: [] } }
}
