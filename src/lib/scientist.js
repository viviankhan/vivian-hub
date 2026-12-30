// src/lib/scientist.js
// ─────────────────────────────────────────────────────────────
// The scientist behind "The study of you". It reads everything you have
// recorded, on this device, with no AI: it counts, compares and tests.
//
//   1. THE DAYS       one row per day: phone, sleep-side phone use, mood, energy,
//                     feelings, work, people, exercise, meals, music genres,
//                     how much was logged, what you spent time on, and every other
//                     record Bloom keeps (lib/dayInputs.js INPUTS: the music you rated,
//                     days you named, steps over plan, Focus, food, spending, days off,
//                     time on the move, study, goals, the moon). Something not recorded stays unknown. Time at
//                     work is 0 only when location records cover the working day
//                     somewhere else. A symptom is only ever "logged" or unknown.
//   2. THEORIES       every sensible pair (what a day held, how that day or the
//                     next one went) is compared. To count, a gap has to be big
//                     enough to matter and hard to get by shuffling the days.
//                     Looking at many pairs turns up flukes, so the bar rises
//                     with the number of pairs looked at.
//   3. THE TEST       a theory is written down with its cut-off and direction,
//                     then checked once, only on days AFTER it was written. It
//                     holds up, or it is dropped. Nothing is adjusted later.
//                     One that held up is then read against the last 28 days
//                     by the same rule each time (`latelyOf`). That decides
//                     only whether it is still said as true, and is never saved.
//   4. THE PORTRAIT   what you write about against what you logged, things you
//                     have said about yourself, what was recorded between a low
//                     spell and a better mood, and what is different lately.
//
// Your marks ("Fits my experience", "Not me") are kept beside a pattern. They
// decide what is shown, never what was counted or how a check came out.
//
// It says what goes together. It can't say why, and nothing here is a diagnosis.
//
//   dayTable(input)                    → [{ date, …values }]
//   findTheories(table, { today })     → [theory]
//   reviewTheories(ledger, table, …)   → the ledger with new theories and verdicts
//   latelyOf(theory, table, today)     → whether the last 28 days still go that way
//   changes(table, { today })          → what the last week did differently
//   evidenceFor(theory, table)         → the days behind it, exceptions, what overlaps
//   waves(…)  strata(…)                → logged points and symptom days, for drawing
//   valuesPortrait(…)  selfStatements(…)  whatHelped(…)
//   study(input, ledger)               → all of it, for StudyView
//
// Pure: tests/scientist.test.mjs.
// ─────────────────────────────────────────────────────────────
import { rated, beside, under } from './ratingWords.js'
import { energyOf } from './energy.js'
import { dayRecords, dayKey, clock, dur, ratedLate } from './study.js'
import { moodPoints } from './moodLinks.js'
import { isGoodState, emotionMeta } from './wellness.js'
import { healthProfile } from './healthProfile.js'
import { genreOn, currents } from './genres.js'
import { youProfile } from './you.js'
import { chainsOf, monthsOf, salience, THREADS, timingOf } from './threads.js'
import { awayMinutes, bookedMinutes, conditionDays, playCounts, inputColumns, inputDriver, inputOf, inputOutcome, inputTwice, isMusicInput, nightFixes } from './dayInputs.js'
import { homeSpot } from './homeSpot.js'
import { slippedDays } from './slipped.js'
import { degrees, usesF } from './weather.js'
import { dayThings, isFiller, notesFrom, resultsFrom } from './dayThings.js'

const MIN = 60000, HOUR = 3600000, DAY = 86400000
export const RULES = {
  days: 365,          // how far back it reads
  minSide: 5,         // days needed on each side of a comparison
  shuffles: 10000,    // how many times the days are shuffled, at most: enough to tell a rare one among hundreds tried
  fdr: 0.1,           // share of flukes allowed among the stronger theories
  hunchP: 0.03,       // a weaker one is kept only as a first guess
  testSide: 6,        // new days needed on each side before the verdict
  testP: 0.05,        // how often shuffled days may do as well, for it to hold up
  recent: 4,          // days on each side for the last 28 to say anything
  changeP: 0.05,      // how often a plain mix of the two stretches differs as much
  maxOpen: 40,        // theories under test at once
  lately: 28,         // days a pattern has to be true in to be said as true now
}
const has = (v) => v != null && Number.isFinite(v)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
// Where to split days in two: your own middle day. When many days share that
// value (moods are often whole numbers), "above it" can be nearly empty, so
// the next value down is used if it splits the days more evenly.
export const cutOf = (a) => {
  const m = median(a), below = a.filter(v => v < m), next = below.length ? Math.max(...below) : m
  const small = (c) => { const up = a.filter(v => v > c).length; return Math.min(up, a.length - up) }
  return small(next) > small(m) ? next : m
}
const shift = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() + n * DAY)
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

export const MOVE = /\b(climb\w*|boulder\w*|gym|workout|work out|run|running|salsa|yoga|lift(?:ing)?|swim\w*|hik(?:e|ing)|pilates)\b/i

// The parts of a life it looks for, both in what you write and in what you do.
export const THEMES = [
  { id: 'people',   name: 'People close to you',   re: /\b(friends?|friendship|family|mom|mother|dad|father|sister|brother|boyfriend|girlfriend|partner|love[ds]? (?:him|her|them)|relationship|hang ?out|together)\b/i },
  { id: 'helping',  name: 'Helping others',        re: /\b(help(?:ed|ing)? (?:people|others|someone|him|her|them)|patients?|volunteer\w*|tutor\w*|mentor\w*|take care of|caring for|kindness)\b/i },
  { id: 'learning', name: 'Learning and science',  re: /\b(learn\w*|stud(?:y|ying|ied)|research|science|scientist|papers?|experiments?|curious|curiosity|mcat|comps|class|lecture|journal club)\b/i },
  { id: 'making',   name: 'Making things',         re: /\b(writ(?:e|ing) (?:fic|fiction|a story|my)|fic|fanfic|story|draw(?:ing)?|paint(?:ing)?|art|piano|guitar|sing(?:ing)?|build(?:ing)?|creat(?:e|ing|ive)|design(?:ing)?|cod(?:e|ing))\b/i },
  { id: 'body',     name: 'Your body and health',  re: /\b(health\w*|sleep|rest(?:ed|ing)?|climb\w*|gym|workout|exercise|yoga|run(?:ning)?|salsa|doctor|physical therapy|meds?|medication)\b/i },
  { id: 'freedom',  name: 'Freedom and your own choices', re: /\b(freedom|free to|independen\w+|my own (?:life|choice|terms|way|place)|boundar(?:y|ies)|autonomy|control(?:ling|led)? me)\b/i },
  { id: 'fairness', name: 'Fairness and respect',  re: /\b(fair(?:ness)?|unfair|justice|respect\w*|disrespect\w*|misogyn\w*|sexis[mt]|racis[mt]|equal(?:ity)?|honest(?:y)?|integrity)\b/i },
  { id: 'achieve',  name: 'Doing well at things',  re: /\b(proud|achiev\w+|accomplish\w*|succe(?:ed|ss|ssful)|career|med school|goals?|productive|deadline|grade|award)\b/i },
  { id: 'fun',      name: 'Play and rest',         re: /\b(fun|games?|gaming|anime|movie|show|party|concert|laugh\w*|relax\w*|vacation|trip)\b/i },
  { id: 'spirit',   name: 'Faith and meaning',     re: /\b(god|allah|pray(?:er|ing|ed)?|faith|spiritual\w*|meaning(?:ful)?|purpose)\b/i },
]

// ── 1. The days ───────────────────────────────────────────────
//   input: { sessions, checkins, journal, episodes, effects, entries, plays,
//            placeStops, workName, data, today, now,
//            meals: healthProfile().meals   genres: lib/genres.js genreDays()
//            keep: keys of theories already written down, so their columns stay }
//   entries: lib/insights.js entries tagged with .people
export function dayTable(input) {
  const { sessions = [], checkins = [], entries = [], placeStops = [], workName = '', today, now = Date.now(), recalled = {}, skippedDoses = null, meals = [], genres = {}, keep = [], weather = {}, days = RULES.days } = input
  const base = new Map(dayRecords({ sessions, checkins, today, days }).map(r => [r.date, r]))
  const byDay = (list, at) => { const m = new Map(); for (const x of list || []) { const k = at(x); if (k) m.set(k, [...(m.get(k) || []), x]) } return m }
  const local = (iso) => { const t = typeof iso === 'number' ? iso : Date.parse(iso); return Number.isFinite(t) ? dayKey(t) : null }
  const moods = byDay(checkins, c => local(c?.ts)), done = byDay(entries, e => e?.date), wrote = byDay(input.journal, j => local(j?.at))
  const work = workMinutes(placeStops, workName, { now })
  const firstOf = (m) => [...m.keys()].sort()[0] || '9999'
  const wroteFrom = firstOf(wrote)
  const topOf = (counts, n) => [...counts].filter(([, c]) => c >= RULES.minSide).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id)
  const count = (m, each) => { const c = new Map(); for (const v of m.values()) for (const id of new Set(each(v))) c.set(id, (c.get(id) || 0) + 1); return c }
  const kept = (prefix) => (keep || []).filter(k => String(k).startsWith(prefix)).map(k => k.slice(prefix.length))
  const topFeelings = [...new Set([...topOf(count(moods, v => v.flatMap(c => c.emotions || [])), 99), ...kept('feel:')])]
  // Genres that were there on enough days and absent on enough others to compare.
  const split = [...new Set(Object.values(genres || {}).flatMap(d => Object.keys(d?.by || {})))].map(g => {
    const on = Object.values(genres).map(d => genreOn(d, g))
    return [g, Math.min(on.filter(x => x === 1).length, on.filter(x => x === 0).length)]
  })
  const topGenres = [...new Set([...split.filter(([, n]) => n >= RULES.minSide).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g), ...kept('genre:')])]
  const ate = new Map((meals || []).map(m => ['meal:' + m.slot, { had: new Set(m.hadDates), not: new Set(m.missedDates) }]))

  const things = dayThings({ entries, texts: input.texts, meds: input.medDays, keep, from: shift(today, 1 - days), skip: null, places: placeStops, workName, goals: input.goals, results: resultsFrom(input.data?.dayNotes), today })
  const slips = slippedDays({ log: input.data?.log, dayNotes: input.data?.dayNotes, exceptions: input.data?.exceptions, commitments: input.data?.commitments, recurring: input.data?.recurring, entries, from: shift(today, 1 - days), today })
  // The rest of what Bloom keeps (lib/dayInputs.js).
  const states = conditionDays({ episodes: input.episodes, effects: input.effects, checkins, now }), away = awayMinutes(placeStops, homeSpot(placeStops, { dayStartMs: new Date(today + 'T00:00:00').getTime(), days: 60 }), { now })
  const booked = bookedMinutes(input.data?.commitments), songs = playCounts(input.plays)
  // Every other record, as a column (lib/dayInputs.js INPUTS), and your own times for a night.
  const more = inputColumns({ ...input, keep }, { minSide: RULES.minSide }), fixed = nightFixes(input.nightFix)
  const syms = Object.keys(states.each).filter(id => keep.includes('sym:' + id) || Object.keys(states.each[id]).length >= RULES.minSide)
  const out = []
  for (let i = days - 1; i >= 0; i--) {
    const date = shift(today, -i), r = base.get(date), ms = moods.get(date) || [], es = done.get(date) || []
    const energy = ms.map(energyOf).filter(has), body = ms.map(c => Number(c.health)).filter(x => x > 0)
    const row = { date, weekend: [0, 6].includes(new Date(date + 'T12:00:00').getDay()),
      wake: fixed.wake[date] ?? r?.wake ?? null, bed: fixed.bed[date] ?? r?.bed ?? null, phone: r?.phone ?? null, video: r?.video ?? null, ai: r?.ai ?? null, mood: r?.mood ?? recalled[date]?.mood ?? null,
      energy: energy.length ? mean(energy) : recalled[date]?.energy ?? null, body: body.length ? mean(body) : null,
      work: work(date),
      // What it was like outside (lib/weatherStore.js pastWeather).
      sun: weather?.[date]?.sun ?? null, warm: weather?.[date]?.hi ?? null, wet: weather?.[date] ? (weather[date].wet >= 1 || weather[date].snow >= 0.5 ? 1 : 0) : null }
    // These are about what was LOGGED: 1 is "logged", 0 is "other things were
    // logged that day, but not this". 0 never means it didn't happen.
    const yes = (test) => (es.length ? (es.some(test) ? 1 : 0) : null)
    row.moved = yes(e => MOVE.test(e.title))
    // The day's mood without what was rated late at night or about being late: the one sleep is compared with.
    const byDay = ms.filter(c => !ratedLate(c)).map(c => Number(c.moodFine ?? c.mood)).filter(v => v > 0)
    row.moodDay = byDay.length ? mean(byDay) : ms.length ? null : row.mood
    // Energy and health the same way: what was rated at 12:30 AM came before that night's sleep, not after it.
    const day = ms.filter(c => !ratedLate(c)), energyBy = day.map(energyOf).filter(has), bodyBy = day.map(c => Number(c.health)).filter(x => x > 0)
    row.energyDay = energyBy.length ? mean(energyBy) : energy.length ? null : row.energy
    row.bodyDay = bodyBy.length ? mean(bodyBy) : null
    row.people = things.social[date] ?? null
    for (const t of THEMES) row['did:' + t.id] = yes(e => t.re.test(`${e.title} ${e.desc || ''}`) || (t.id === 'people' && (e.people || []).length > 0))
    row.wrote = date >= wroteFrom && (r || es.length) ? (wrote.has(date) ? 1 : 0) : null
    row.dose = skippedDoses?.known?.has(date) ? (skippedDoses.skipped.has(date) ? 1 : 0) : null
    row.sore = states.sore[date] ?? null; row.well = states.well[date] ?? null; for (const id of syms) row['sym:' + id] = states.sore[date] == null ? null : states.each[id][date] ? 1 : 0; row.away = away[date] ?? null; row.songs = date < today ? songs[date] ?? null : null
    row.planned = r || es.length || ms.length ? booked[date] ?? 0 : null
    // Skipped, moved, taken off or deleted (lib/slipped.js): how many, and whether it's the 3rd day in a row or more.
    row.slip = slips[date]?.n ?? null
    row.sliprow = slips[date] ? (slips[date].row >= 3 ? 1 : 0) : null
    // How much you logged or ticked off. A day with none of it is unknown.
    row.done = es.length || null
    // How long the phone was quiet overnight: the most sleep there could have
    // been, not a measure of it. A gap over 14 hours is likelier a missing record.
    const before = out[out.length - 1]?.bed, quiet = has(before) && has(row.wake) ? row.wake + 1440 - before : null
    row.quiet = quiet >= 120 && quiet <= 840 ? quiet : null
    // 0 is a day you used Bloom and no such meal was recorded, not a meal missed.
    for (const [k, m] of ate) row[k] = m.had.has(date) ? 1 : m.not.has(date) ? 0 : null
    for (const k of things.keys) row[k] = things.on[k][date] ?? null
    for (const g of topGenres) row['genre:' + g] = genreOn(genres[date], g)
    for (const id of topFeelings) {
      const tagged = (cs) => (cs.length ? (cs.some(c => (c.emotions || []).includes(id)) ? 1 : 0) : null)
      row['feel:' + id] = tagged(ms); row['feel:' + id + 'Day'] = tagged(day)
    }
    for (const k of more.keys) row[k] = more.cols[k][date] ?? null
    out.push(row)
  }
  // A broad kind that falls on the very days of one task is left to the task.
  const same = (a, b) => { const l = out.filter(r => r[a] === 1 || r[b] === 1); return l.length > 0 && l.filter(r => r[a] === r[b]).length / l.length >= .9 }
  const covered = THEMES.map(t => 'did:' + t.id).concat('moved').filter(k => !keep.includes(k) && things.keys.some(x => /^(task|goal):/.test(x) && same(k, x)))
  if (!keep.includes('people') && things.keys.some(x => x.startsWith('with:') && same('people', x))) covered.push('people')
  // When one condition is nearly all of the hard or good ones, only that one is said.
  const only = ['sore', 'well'].filter(k => syms.some(id => same(k, 'sym:' + id))); covered.push(...only.filter(k => !keep.includes(k)))
  const named = things.keys.filter(x => keep.includes(x) || !x.startsWith('task:') || !keep.some(k => /^(did:|moved$)/.test(k) && same(k, x)))
  return Object.assign(out, { things: named, covered, inputs: more.keys, names: Object.fromEntries([...topFeelings.map(id => ['feel:' + id, emotionMeta(id)?.name || id]), ...syms.map(id => ['sym:' + id, states.names[id]]), ...Object.entries(more.names)]), looks: { ...Object.fromEntries(syms.map(id => ['sym:' + id, states.looks[id]])), ...more.looks }, syms, genres: topGenres })
}

// Minutes at work on a day, from location stops: (date) → minutes | 0 | null.
// A stop at work counts by itself, whatever else was recorded that day. 0 needs
// proof: stops somewhere else covering most of 8 AM to 6 PM. Anything else is
// unknown. A stop lasts until the phone's next word, so one with no end yet, or
// one of 20 hours or more, may just be a phone gone quiet: it proves nothing.
export function workMinutes(placeStops = [], workName = '', { now = Date.now() } = {}) {
  const w = String(workName || '').split(',')[0].trim().toLowerCase()
  if (!w) return () => null
  const at = new Map(), other = new Map(), unsure = new Set()
  for (const s of placeStops || []) {
    if (!s || !has(s.start)) continue
    const mine = String(s.name || '').toLowerCase().includes(w)
    const live = !has(s.end) && dayKey(s.start) === dayKey(now), end = has(s.end) ? s.end : live ? now : null
    if (end == null || end - s.start >= 20 * HOUR) { if (mine) unsure.add(dayKey(s.start)); continue }
    for (let a = s.start; a < end;) {
      const k = dayKey(a), e = Math.min(end, new Date(shift(k, 1) + 'T00:00:00').getTime())
      const m = mine ? at : other
      m.set(k, [...(m.get(k) || []), [a, e]]); a = e
    }
  }
  return (date) => {
    if (unsure.has(date)) return null
    if (at.has(date)) return covered(at.get(date), -Infinity, Infinity) / MIN
    const from = new Date(date + 'T08:00:00').getTime(), to = new Date(date + 'T18:00:00').getTime()
    return covered(other.get(date) || [], from, to) >= 0.8 * (to - from) ? 0 : null
  }
}
// How much of [from, to) the spans cover, counting overlaps once.
function covered(spans, from, to) {
  let sum = 0, end = -Infinity
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    const s = Math.max(a, from, end), e = Math.min(b, to)
    if (e > s) { sum += e - s; end = e }
  }
  return sum
}

// ── 2. Theories ───────────────────────────────────────────────
// What a day can hold. `cut` ones split at your own middle day. `say` gives
const short = (v) => String(Math.round(v * 10) / 10)
// in words (ChatGPT's, comms #50); {t} is the cut-off.
//   did    "On days ___": what was recorded        do  the same, as a habit
//   other  the days it's compared with, after "on" or "after"
// `logs` ones come from the same log as how much was logged, so a day you log
// more would show both: those two are never compared.
// Themes are found by words in what was logged, so these say it came up, not
// that it was done or liked (ChatGPT, comms #52).
const MENTIONS = {
  helping: ['helping or caring for others came up in your logs', 'your logs mention helping or caring for others'],
  learning: ['learning or science came up in your logs', 'your logs mention learning or science'],
  making: ['creative work came up in your logs', 'your logs mention creative work'],
  freedom: ['your logs mentioned independence or personal choices', 'your logs mention independence or personal choices'],
  fairness: ['fairness or respect came up in your logs', 'your logs mention fairness or respect'],
  achieve: ['goals or accomplishments came up in your logs', 'your logs mention goals or accomplishments'],
  fun: ['your activity records mentioned leisure or recreation', 'your logs include a bit of leisure'],
  spirit: ['faith or meaning came up in your logs', 'your logs mention faith or meaning'],
}
const DRIVERS = [
  { key: 'bed', cut: true, lags: [1], fmt: clock, did: 'your phone was in use past {t}', do: 'your phone stays in use past {t}', other: 'nights it stopped earlier' },
  { key: 'phone', cut: true, lags: [1], fmt: dur, did: 'you had more than {t} of recorded phone time', do: 'you have more than {t} of phone time', other: 'days with less' },
  { key: 'video', cut: true, lags: [1], fmt: dur, did: 'you had more than {t} of recorded video', do: 'you watch more than {t} of video', other: 'days with less' },
  { key: 'ai', cut: true, lags: [1], fmt: dur, did: 'you had more than {t} with Claude or ChatGPT on your phone', do: 'you have more than {t} with Claude or ChatGPT on your phone', other: 'days with less' },
  { key: 'slip', cut: true, logs: true, lags: [0, 1], fmt: v => `${Math.floor(v) + 1}`, did: '{t} or more tasks were skipped, moved or taken off', do: '{t} or more tasks are skipped, moved or taken off', other: 'other days' },
  { key: 'sliprow', logs: true, lags: [0, 1], did: 'tasks had been skipped, moved or taken off 3 days or more in a row', do: 'tasks have been skipped, moved or taken off 3 days or more in a row', other: 'other days' },
  { key: 'sore', logs: true, lags: [0, 1], did: 'you logged a physical symptom', do: 'you log a physical symptom', other: 'other days you logged' },
  { key: 'well', logs: true, lags: [0, 1], did: 'you logged a good condition, like Well-rested', do: 'you log a good condition, like Well-rested', other: 'other days you logged' },
  { key: 'away', cut: true, lags: [0, 1], fmt: dur, did: 'you were away from home more than {t} between 8 AM and 10 PM', do: 'you’re away from home more than {t} between 8 AM and 10 PM', other: 'days nearer home' },
  { key: 'planned', cut: true, logs: true, lags: [0, 1], fmt: v => (v < 1 ? 'something' : `more than ${dur(v)}`), did: '{t} was booked besides what repeats', do: '{t} is booked besides what repeats', other: 'lighter days' },
  { key: 'songs', cut: true, lags: [0, 1], fmt: v => `${Math.floor(v)}`, did: 'you played more than {t} songs', do: 'you play more than {t} songs', other: 'days with fewer' },
  { key: 'sun', cut: true, lags: [0, 1], fmt: dur, did: 'there was more than {t} of sun', do: 'there’s more than {t} of sun', other: 'days with less' },
  { key: 'warm', cut: true, lags: [0], fmt: v => degrees(v, usesF('', Intl.DateTimeFormat().resolvedOptions().timeZone)), did: 'it got warmer than {t}', do: 'it gets warmer than {t}', other: 'colder days' },
  { key: 'wet', lags: [0], did: 'it rained or snowed', do: 'it rains or snows', other: 'dry days' },
  { key: 'quiet', cut: true, lags: [0], fmt: dur, did: 'your phone had been quiet overnight for more than {t}', do: 'your phone has been quiet overnight for more than {t}', other: 'days after shorter stretches' },
  { key: 'wake', cut: true, lags: [0], fmt: clock, did: 'your first recorded phone use was after {t}', do: 'your first phone use is after {t}', other: 'days it was earlier' },
  { key: 'work', cut: true, lags: [0, 1], fmt: dur, did: 'your phone was recorded at work for more than {t}', do: 'your phone is recorded at work for more than {t}', other: 'days it was there less' },
  { key: 'done', cut: true, lags: [0, 1], fmt: v => `${Math.floor(v)}`, did: 'you finished or logged more than {t} things', do: 'you finish or log more than {t} things', other: 'days with {t} or fewer' },
  ...['mood', 'energy'].map(key => ({ key, cut: true, lags: [1], fmt: v => under(v, key), did: `you rated your ${key} above {t}`, do: `you rate your ${key} above {t}`, other: 'days you rated it {t} or lower' })),
  ...['breakfast', 'lunch', 'dinner'].map(m => ({ key: 'meal:' + m, logs: true, lags: [0, 1], did: `you recorded ${m}`, do: `you record ${m}`, other: `days you used Bloom and didn’t record ${m}` })),
  { key: 'moved', logs: true, lags: [0, 1], did: 'you logged exercise', do: 'you log exercise', other: 'other days you logged something' },
  { key: 'people', logs: true, lags: [0, 1], did: 'someone came up in what you logged or wrote', do: 'someone comes up in what you log or write', other: 'days no one did' },
  { key: 'wrote', logs: true, lags: [0, 1], did: 'you wrote in your thought journal', do: 'you write in your thought journal', other: 'days with no entry' },
  { key: 'dose', logs: true, lags: [0, 1], did: 'you didn’t get to a dose', do: 'you don’t get to a dose', other: 'days you didn’t' },
  ...THEMES.filter(t => !['people', 'body'].includes(t.id)).map(t => ({ key: 'did:' + t.id, logs: true, lags: [0, 1], did: MENTIONS[t.id]?.[0] || `your activity records mentioned ${t.name.toLowerCase()}`, do: MENTIONS[t.id]?.[1] || `your activity records mention ${t.name.toLowerCase()}`, other: 'other days you logged something' })),
]
const genreDriver = (key) => ({ key, lags: [0, 1], did: `${key.slice(6)} showed up in your music`, do: `${key.slice(6)} shows up in your music`, other: 'days with other music' })
// One task, one thing you write about, one medicine (lib/dayThings.js).
const SPELL = { before: ['the week before', 'other weeks'], wait: ['while you waited to hear about', 'other days'], after: ['the week after you found out about', 'other weeks'] }
const isSpell = (key) => /^(before|wait|after):/.test(String(key))
const thingDriver = (key) => { const i = key.indexOf(':'), kind = key.slice(0, i), n = `“${key.slice(i + 1)}”`
  if (SPELL[kind]) { const s = `${SPELL[kind][0]} ${key.slice(i + 1)}`; return { key, spell: true, lags: [0], did: s, do: s, other: SPELL[kind][1] } }
  return { key, logs: true, lags: [0, 1], ...(kind === 'task' ? { did: `you did ${n}`, do: `you do ${n}`, other: 'other days you logged something' } : kind === 'said' ? { did: `you wrote about ${n}`, do: `you write about ${n}`, other: 'other days you wrote something' } : kind === 'with' ? { did: `${key.slice(i + 1)} came up in what you logged or wrote`, do: `${key.slice(i + 1)} comes up in what you log or write`, other: 'other days you logged or wrote something' } : kind === 'at' ? { did: `you were at ${key.slice(i + 1)}`, do: `you’re at ${key.slice(i + 1)}`, other: 'days you were only at other places' } : kind === 'goal' ? { did: `you logged progress on ${key.slice(i + 1)}`, do: `you log progress on ${key.slice(i + 1)}`, other: 'other days you logged something' } : kind === 'since' ? { lags: [0], did: `it had been 3 days or more since progress on ${key.slice(i + 1)}`, do: `it’s been 3 days or more since progress on ${key.slice(i + 1)}`, other: 'days it was more recent' } : { did: `you marked ${n} taken`, do: `you mark ${n} taken`, other: 'days you marked it skipped' }) } }
const isThing = (key) => /^(task|said|med|with|at|goal|since|before|wait|after):/.test(String(key))
// That you wrote, or did a lot, says nothing about what: what it was is compared instead (Vivian, 2026-12-26).
const BARE = ['wrote', 'done']
export const driversOf = (table) => [...DRIVERS.filter(d => !BARE.includes(d.key) && !(table.covered || []).includes(d.key)), ...(table.things || []).map(thingDriver), ...(table.genres || []).map(g => genreDriver('genre:' + g)), ...(table.syms || []).map(id => ({ ...symptomDriver('sym:' + id, table.names['sym:' + id]), name: table.names['sym:' + id] })), ...(table.inputs || []).map(k => inputDriver(k, table.names?.[k])).filter(Boolean)]
// A condition, as something a day held.
export const symptomDriver = (key, name) => ({ key, logs: true, lags: [0, 1], did: `you logged ${String(name || 'that').toLowerCase()}`, do: `you log ${String(name || 'that').toLowerCase()}`, other: 'other days you logged something' })
export const driverOf = (key, name) => String(key).startsWith('sym:') ? symptomDriver(key) : isThing(key) ? thingDriver(key) : (String(key).startsWith('genre:') ? genreDriver(key) : DRIVERS.find(d => d.key === key) || inputDriver(key, name))
// Does the day come first, and then the music? A genre is also looked at as
// something a day leads to, but only from these.
const BEFORE_MUSIC = ['mood', 'energy', 'work', 'done', 'quiet']
// A sore day and how your body felt are the same thing said twice.
const SAME = ['sore', 'well', 'body']
// Read from the same phone record, so one is partly the other by how it's measured.
const PHONE = ['bed', 'quiet', 'wake', 'phone', 'video', 'ai', 'bloom']
const twice = (d, o) => (PHONE.includes(d.key) && ['quiet', 'bed', 'video', 'ai', 'bloom'].includes(o.key)) || (o.key === 'away' && (['work', 'planned'].includes(d.key) || d.key.startsWith('at:'))) || (o.key === 'songs' && d.key.startsWith('genre:')) || inputTwice(d.key, o.key) || inputTwice(o.key, d.key)
const compared = (d, o) => d.key !== o.key && !twice(d, o) && !(SAME.some(k => k === d.key || d.key.startsWith('sym:')) && (SAME.includes(o.key) || o.key.startsWith('sym:'))) && !(d.logs && (['done', 'slip', 'moved'].includes(o.key) || /^(goal|task):/.test(o.key))) && !((o.key.startsWith('genre:') || isMusicInput(o.key)) && !BEFORE_MUSIC.includes(d.key))
// How a day can go, with the smallest gap worth a word.
const outcomesOf = (table) => [
  { key: 'mood', min: 0.4 }, { key: 'energy', min: 0.4 }, { key: 'body', min: 0.4 }, { key: 'phone', min: 40 }, { key: 'done', min: 1.5 }, { key: 'slip', min: 0.5 }, ...['sore', 'well'].filter(k => !(table.covered || []).includes(k)).map(key => ({ key, min: 0.25 })),
  // Your nights and how a day was spent can be what follows, not only what comes first.
  { key: 'quiet', min: 30 }, { key: 'bed', min: 30 }, ...((table.covered || []).includes('moved') ? [] : [{ key: 'moved', min: 0.25 }]), { key: 'away', min: 60 }, { key: 'video', min: 30 }, { key: 'ai', min: 20 }, { key: 'songs', min: 5 },
  ...[...Object.keys(table.names || {}).filter(k => !k.startsWith('level:')), ...(table.genres || []).map(g => 'genre:' + g)].map(key => ({ key, min: 0.25 })),
  ...(table.things || []).filter(k => k.startsWith('goal:')).map(key => ({ key, min: 0.25 })),
  // What you do counts as much as how you feel (Vivian, 2026-12-26: "Behavior matters a lot").
  ...(table.things || []).filter(k => k.startsWith('task:')).map(key => ({ key, min: 0.25 })),
  // The rest of what Bloom keeps, when a day can end up that way (lib/dayInputs.js).
  ...(table.inputs || []).map(key => ({ key, min: inputOf(key)?.out?.min })).filter(x => x.min != null),
]

// A shuffle that gives the same answer every time for the same days.
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

// When you slept and woke is compared with moods, energy, health and feelings logged by day. One rated while up late can be about being up late,
// and then lateness would be compared with itself.
const SLEEP = ['bed', 'wake', 'quiet']
export const columnOf = (key, other, table) => (SLEEP.includes(other) && (['mood', 'energy', 'body'].includes(key) || key.startsWith('feel:')) && table[0]?.[key + 'Day'] !== undefined ? key + 'Day' : key)
// The two sides of one comparison: [{ x: 0|1, y, date, g }].
export function pairsFor(table, { driver: from, outcome: to, lag, cut }, { after = '', before = '9999' } = {}) {
  const driver = columnOf(from, to, table), outcome = columnOf(to, from, table)
  const rows = new Map(table.map(r => [r.date, r])), out = []
  for (const r of table) {
    if (r.date <= after || r.date >= before) continue
    const d = lag ? rows.get(shift(r.date, -lag)) : r
    // A theory's test may only use days whose cause also came after it.
    if (!d || !has(d[driver]) || !has(r[outcome]) || (after && d.date <= after)) continue
    out.push({ x: cut == null ? d[driver] : (d[driver] > cut ? 1 : 0), y: r[outcome], date: r.date, weekend: r.weekend, ...(cut == null ? {} : { v: d[driver] }), prev: rows.get(shift(r.date, -1))?.[outcome], ...(isSpell(driver) ? { spell: true } : {}) })
  }
  return out
}
export const gapOf = (ps) => { const a = ps.filter(p => p.x === 1).map(p => p.y), b = ps.filter(p => p.x === 0).map(p => p.y); return a.length && b.length ? { with: mean(a), without: mean(b), nWith: a.length, nWithout: b.length, gap: mean(a) - mean(b) } : null }

// How often shuffled days go together as closely as the real ones.
//   - Every value counts: 2 hours and 9 hours on the phone are not both just "more".
//   - What was already so the day before is taken out first, since a low day tends to
//     follow a low day whatever else happened. That is what can make two things look
//     joined when neither has to do with the other.
//   - Days are only shuffled among their own kind (weekday or weekend, earlier or later
//     half), so neither a weekend nor a slow change over the months can pass for a cause.
const ranks = (v) => { const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), r = Array(v.length); for (let i = 0; i < o.length;) { let k = i; while (k + 1 < o.length && o[k + 1][0] === o[i][0]) k++; for (let m = i; m <= k; m++) r[o[m][1]] = (i + k) / 2; i = k + 1 } return r }
function lessYesterday(ps) {
  const both = ps.filter(p => has(p.prev)); if (both.length < 10) return ps.map(p => p.y)
  const my = mean(both.map(p => p.y)), mp = mean(both.map(p => p.prev)), sp = both.reduce((n, p) => n + (p.prev - mp) ** 2, 0)
  const carry = sp ? Math.max(0, Math.min(.95, both.reduce((n, p) => n + (p.prev - mp) * (p.y - my), 0) / sp)) : 0
  return ps.map(p => (has(p.prev) ? p.y - carry * (p.prev - mp) : p.y))
}
export function shuffleP(ps, times = RULES.shuffles, seed = 7) {
  const real = Math.abs(gapOf(ps)?.gap ?? 0), rand = rng(seed + ps.length)
  const sorted = [...ps].sort((a, b) => a.date.localeCompare(b.date))
  // One stretch of days in a row is held against every other stretch as long,
  // since days next to each other are alike anyway.
  if (sorted[0]?.spell) { const N = sorted.length, xs = sorted.map(p => p.x), all = sorted.reduce((n, p) => n + p.y, 0), k = xs.filter(x => x === 1).length; let as = 0
    if (!k || k === N) return 1
    for (let s = 0; s < N; s++) { let a = 0; for (let i = 0; i < N; i++) if (xs[(i + s) % N] === 1) a += sorted[i].y; if (Math.abs(a / k - (all - a) / (N - k)) >= real - 1e-9) as++ }
    return as / N }
  const groups = new Map()
  sorted.forEach((p, i) => { const g = `${p.weekend}|${i < sorted.length / 2}`; groups.set(g, [...(groups.get(g) || []), i]) })
  if (!sorted.some(p => p.x === 1) || !sorted.some(p => p.x === 0)) return 1
  const xs = ranks(sorted.map(p => p.v ?? p.x)), ys = ranks(lessYesterday(sorted))
  // Each value beside the others of its own kind of day.
  for (const g of groups.values()) for (const a of [xs, ys]) { const m = mean(g.map(i => a[i])); for (const i of g) a[i] -= m }
  const together = () => { let n = 0; for (let i = 0; i < xs.length; i++) n += xs[i] * ys[i]; return n }
  const seen = together()
  // The closer look has to go the same way as the two averages that would be shown.
  if (Math.sign(seen) !== Math.sign(gapOf(ps).gap)) return 1
  // Once this many shuffles match it, more can't make it rare: stop early.
  let hits = 0
  const enough = Math.min(50, Math.ceil(times * 0.1)), bar = Math.abs(seen) - 1e-9
  for (let t = 0; t < times; t++) {
    for (const g of groups.values()) for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), a = g[i], b = g[j], v = ys[a]; ys[a] = ys[b]; ys[b] = v }
    if (Math.abs(together()) >= bar && ++hits >= enough) return hits / (t + 1)
  }
  return (hits + 1) / (times + 1)
}

const FELT = (k) => ['mood', 'energy', 'body', 'sore', 'well'].includes(k) || /^(feel|sym):/.test(k)
export function findTheories(table, { today, skip = {} } = {}) {
  const tried = []
  for (const d of driversOf(table)) for (const o of outcomesOf(table)) for (const lag of d.lags) {
    // A night is the one before its day, so only the day before it can lead to it.
    if (!compared(d, o) || (o.key === 'quiet' && !lag)) continue
    const values = table.filter(r => r.date < today).map(r => r[d.key]).filter(has)
    if (values.length < RULES.minSide * 2) continue
    const cut = d.cut ? cutOf(values) : null
    const t = { id: `t:${d.key}>${o.key}:${lag}${d.key === 'work' ? ':v2' : ''}`, driver: d.key, ...(d.name ? { driverName: d.name } : {}), outcome: o.key, lag, cut }
    const ps = pairsFor(table, t, { before: today }), g = gapOf(ps)
    if (!g || g.nWith < RULES.minSide || g.nWithout < RULES.minSide) continue
    // Every pair looked at counts toward the bar, even one with a small gap. A gap
    // too small to ever be shown (under the outcome's `min`) isn't shuffled: it goes
    // in as one more thing tried with nothing behind it (p = 1), which keeps the bar
    // for the others honest and saves most of the work.
    const p = Math.abs(g.gap) < o.min ? 1 : shuffleP(ps)
    const half = Math.floor(ps.length / 2), g1 = gapOf(ps.slice(0, half)), g2 = gapOf(ps.slice(half))
    tried.push({ ...t, ...g, p, big: Math.abs(g.gap) >= o.min, steady: !!g1 && !!g2 && Math.sign(g1.gap) === Math.sign(g.gap) && Math.sign(g2.gap) === Math.sign(g.gap) })
  }
  // Benjamini and Hochberg's step-up rule for many comparisons at once.
  // The days around a result you told Bloom about are their own question, so
  // they're judged by themselves and not among everything else it looks through.
  const spells = tried.filter(t => isSpell(t.driver)), byP = tried.filter(t => !isSpell(t.driver)).sort((a, b) => a.p - b.p)
  // How you feel and what you do are two questions, each held to the same bar: a
  // hundred looks at tasks don't make a finding about mood harder to believe.
  const clear = new Set()
  for (const felt of [true, false]) { const own = byP.filter(t => FELT(t.outcome) === felt); let bar = -1
    own.forEach((t, i) => { if (t.p <= RULES.fdr * (i + 1) / own.length) bar = i }); own.slice(0, bar + 1).forEach(t => clear.add(t.id)) }
  const kept = [...spells.filter(t => t.big && t.p <= RULES.hunchP && !(t.id in skip)).map(t => ({ ...t, strength: 'first guess' })), ...byP.map(t => ({ ...t, strength: clear.has(t.id) ? 'early pattern' : 'first guess' }))
    .filter(t => t.big && t.steady && (t.strength === 'early pattern' || t.p <= RULES.hunchP) && !(t.id in skip))]
  // One theory for each pair: the same day or the next, whichever is clearer.
  const seen = new Set()
  return Object.assign(kept.filter(t => { const k = t.driver + '>' + t.outcome; if (seen.has(k)) return false; seen.add(k); return true }), { tried: tried.length,
    // The ones that aren't clear enough to be tested are kept in sight too.
    others: byP.filter(t => t.big && t.p <= .12 && !kept.some(k => k.driver === t.driver && k.outcome === t.outcome)).filter((t, i, l) => l.findIndex(x => x.driver === t.driver && x.outcome === t.outcome) === i).slice(0, 12) })
}

const pct0 = (v) => `${Math.round(v * 100)}%`
// Each outcome: how it tends to go (head), and the two numbers (say).
function outcomeWords(key, name) {
  if (key === 'mood') return { up: 'your mood tends to be better', down: 'your mood tends to be lower', say: (a) => `you rated your mood ${rated(a)} on average`, vs: (b, a) => beside(b, a) }
  if (key === 'energy') return { up: 'your energy tends to be higher', down: 'your energy tends to be lower', say: (a) => `you rated your energy ${rated(a, 'energy')} on average`, vs: (b, a) => beside(b, a, 'energy') }
  if (key === 'body') return { up: 'your body tends to feel better', down: 'your body tends to feel worse', say: (a) => `you rated how your body felt as ${rated(a, 'body')} on average`, vs: (b, a) => beside(b, a, 'body') }
  if (key === 'phone') return { up: 'your phone time tends to be longer', down: 'your phone time tends to be shorter', say: (a) => `your recorded phone time averaged ${dur(a)}`, vs: (b) => dur(b) }
  if (key === 'done') return { up: 'you tend to finish or log more', down: 'you tend to finish or log less', say: (a) => `you finished or logged ${short(a)} things on average`, vs: (b) => short(b) }
  if (key === 'sore') return { up: 'physical symptoms tend to come up more', down: 'physical symptoms tend to come up less', say: (a) => `you logged a physical symptom on ${pct0(a)} of days`, vs: pct0 }
  if (key === 'well') return { up: 'good conditions tend to come up more', down: 'good conditions tend to come up less', say: (a) => `you logged a good condition on ${pct0(a)} of days`, vs: pct0 }
  if (key === 'slip') return { up: 'more tasks tend to be skipped, moved or taken off', down: 'fewer tasks tend to be skipped, moved or taken off', say: (a) => `${short(a)} tasks were skipped, moved or taken off on average`, vs: (b) => short(b) }
  if (key === 'quiet') return { up: 'your phone tends to be quiet for longer', down: 'your phone tends to be quiet for less time', say: (a) => `your phone was quiet for ${dur(a)} on average`, vs: (b) => dur(b) }
  if (key === 'bed') return { up: 'your phone tends to stay in use later', down: 'your phone tends to go quiet earlier', say: (a) => `your phone was in use until ${clock(a)} on average`, vs: (b) => clock(b) }
  if (key === 'moved') return { up: 'you tend to log exercise more often', down: 'you tend to log exercise less often', say: (a) => `you logged exercise on ${pct0(a)} of days`, vs: pct0 }
  if (key === 'away') return { up: 'you tend to be away from home longer', down: 'you tend to be away from home less', say: (a) => `you were away from home for ${dur(a)} on average`, vs: (b) => dur(b) }
  if (key === 'video') return { up: 'your recorded video time tends to be longer', down: 'your recorded video time tends to be shorter', say: (a) => `your recorded video time averaged ${dur(a)}`, vs: (b) => dur(b) }
  if (key === 'ai') return { up: 'your time with Claude or ChatGPT tends to be longer', down: 'your time with Claude or ChatGPT tends to be shorter', say: (a) => `your time with Claude or ChatGPT on your phone averaged ${dur(a)}`, vs: (b) => dur(b) }
  if (key === 'songs') return { up: 'you tend to play more music', down: 'you tend to play less music', say: (a) => `you played ${Math.round(a)} songs on average`, vs: (b) => String(Math.round(b)) }
  if (key.startsWith('genre:')) { const g = key.slice(6); return { up: `${g} tends to show up more in your music`, down: `${g} tends to show up less in your music`, say: (a) => `${g} showed up on ${pct0(a)} of days with enough music recorded`, vs: pct0 } }
  if (key.startsWith('goal:')) { const n = key.slice(5); return { up: `you tend to make progress on ${n} more often`, down: `you tend to make progress on ${n} less often`, say: (a) => `you logged progress on ${n} on ${pct0(a)} of days`, vs: pct0 } }
  if (key.startsWith('task:')) { const n = key.slice(5); return { up: `you tend to do ${n} more often`, down: `you tend to do ${n} less often`, say: (a) => `you did ${n} on ${pct0(a)} of days`, vs: pct0 } }
  const more = inputOutcome(key, name)
  if (more) return more
  const n = String(name || 'that').toLowerCase()
  if (key.startsWith('sym:')) return { up: `you tend to log ${n} more often`, down: `you tend to log ${n} less often`, say: (a) => `you logged ${n} on ${pct0(a)} of days`, vs: pct0 }
  return { up: `you tend to tag ${n} more often`, down: `you tend to tag ${n} less often`, say: (a) => `you tagged ${n} on ${pct0(a)} of days with a check-in`, vs: pct0 }
}
export const words = (t) => { const d = String(t.driver).startsWith('sym:') ? symptomDriver(t.driver, t.driverName) : driverOf(t.driver, t.driverName), at = (x) => x.replace('{t}', d.fmt ? d.fmt(t.cut) : ''); return { did: at(d.did), do: at(d.do), other: at(d.other), o: outcomeWords(t.outcome, t.outcomeName) } }
// What follows a day and is a night is that same night.
const night = (t, s) => (t.outcome === 'quiet' ? s.replace(/\b([Tt])he day after\b/g, '$1he night after') : s)
export const cap = (x) => x[0].toUpperCase() + x.slice(1)
// What was noticed, in one short line (ChatGPT's patterns, 2026-12-25). The
// exact cut-off and the numbers are in the line under it, never here.
const WHEN = {
  bed: ['', 'after late nights on your phone'],
  phone: ['', 'the day after longer stretches on your phone'],
  video: ['', 'the day after more video'],
  sore: ['on days you log a physical symptom', 'the day after you log a physical symptom'],
  well: ['on days you log a good condition', 'the day after you log a good condition'],
  away: ['on days you’re away from home longer', 'the day after you’re away from home longer'],
  planned: ['on days with more booked besides your usual', 'the day after more was booked besides your usual'],
  songs: ['on days you play more music', 'the day after you play more music'],
  slip: ['on days more tasks are skipped, moved or taken off', 'the day after more tasks are skipped, moved or taken off'],
  sliprow: ['once tasks have been skipped, moved or taken off 3 days in a row', 'the day after 3 days in a row of tasks skipped, moved or taken off'],
  ai: ['', 'the day after more time with Claude or ChatGPT'],
  sun: ['on sunnier days', 'the day after a sunnier day'],
  warm: ['on warmer days', ''],
  wet: ['on days it rains or snows', ''],
  quiet: ['after your phone is quiet for longer overnight', ''],
  wake: ['on days you first pick up your phone later', ''],
  work: ['on days your phone is at work longer', 'the day after your phone is at work longer'],
  done: ['on days you log or finish more', 'the day after you log or finish more'],
  mood: ['', 'the day after you rate your mood higher'],
  energy: ['', 'the day after you rate your energy higher'],
}
// `past` is for one that isn't so on the newer days, or can't be told from them.
export const theoryHead = (...a) => night(a[0], headOf(...a))
function headOf(t, g = t, past = false) {
  const w = words(t), was = (x) => (past ? x.replace(/\btends? to\b/, 'tended to') : x), out = was(g.with >= g.without ? w.o.up : w.o.down)
  // Music is said the other way round: it shows up on those days, it isn't
  // something you chose for them.
  if (String(t.driver).startsWith('genre:') && !t.lag && ['mood', 'energy'].includes(t.outcome)) return `${cap(t.driver.slice(6))} ${was('tends to')} show up on your ${g.with >= g.without ? 'higher' : 'lower'}-${t.outcome} days.`
  if (isSpell(t.driver)) return `${cap((g.with >= g.without ? w.o.up : w.o.down).replace(/\btends to be\b/, 'was').replace(/\btends to feel\b/, 'felt').replace(/^you tend to do (.*) (more|less) often$/, 'you did $1 $2 often').replace(/^you tend to (tag|log) (.*) (more|less) often$/, 'you $1ged $2 $3 often').replace(/^you tend to make (.*) (more|less) often$/, 'you made $1 $2 often').replace(/^you tend to /, 'you would '))} ${w.did}.`
  return `${cap(out)} ${WHEN[t.driver]?.[t.lag ? 1 : 0] || `${t.lag ? 'the day after' : 'on days'} ${past ? w.did : w.do}`}.`
}
// And what it rests on, both sides.
export const theoryText = (...a) => night(a[0], textOf(...a))
function textOf(t, g = t) {
  const w = words(t)
  if (isSpell(t.driver)) return `${cap(w.did)}, ${w.o.say(g.with)}, compared with ${w.o.vs(g.without, g.with)} in ${w.other}. That was one stretch of days, so anything else going on then could be behind it.`
  return `${t.lag ? 'The day after' : 'On days'} ${w.did}, ${w.o.say(g.with)}, compared with ${w.o.vs(g.without, g.with)} ${t.lag ? 'after' : 'on'} ${w.other}.`
}

// The same, short enough for the top of the page: how many days each side has,
// and how many of them went the other way. `g` is the check when there is one,
// so later days and the first ones are never added together.
export const theoryLine = (...a) => night(a[0], lineOf(...a))
function lineOf(t, g = t.verdict && t.check ? t.check : t, days = t.verdict && t.check ? t.check.days : t.days) {
  const w = words(t)
  const odd = days ? (days.against?.length || 0) + (days.againstWithout?.length || 0) : 0
  const start = isSpell(t.driver) ? cap(w.did) : t.driver === 'bed' && t.lag ? `After nights ${w.did.replace('your phone was in use', 'with recorded phone use')}` : `${t.lag ? 'The day after' : 'On days'} ${w.did}`
  return `${start}, ${w.o.say(g.with).replace(' on average', '')} on ${plural(g.nWith, 'day')}, compared with ${w.o.vs(g.without, g.with)} on ${g.nWithout} other comparable days.${odd ? ` ${odd} of those ${g.nWith + g.nWithout} didn’t fit.` : ''}`
}

// ── 3. The test ───────────────────────────────────────────────
// `ledger` is what the account keeps: { [id]: theory }. A verdict is given
// once, the first time there are enough new days, and is never revised. The
// exact days behind the pattern (`days`) and behind its check (`check.days`)
// are kept with it, so what is shown is what was used, whatever is logged or
// changed afterwards.
// Theories written before Dec 24's coverage fix counted days with no location
// record as "not at work", and days with no symptom logged as symptom-free.
// They stay in the account untouched, but are not checked or shown.
export const outdated = (t) => !driverOf(t?.driver) || BARE.includes(t.driver) || String(t.outcome).startsWith('state:') || isFiller(t.driver) || (t.driver === 'work' && !String(t.id).endsWith(':v2'))
// The rule for a check: the same way, and at least half the difference first found.
const agrees = (t, g) => Math.sign(g.gap) === Math.sign(t.gap) && Math.abs(g.gap) >= Math.abs(t.gap) / 2
export function reviewTheories(ledger = {}, table, { today } = {}) {
  const next = {}
  let changed = false
  for (const [id, t] of Object.entries(ledger || {})) {
    next[id] = t
    if (outdated(t) || t.verdict) continue
    const ps = pairsFor(table, t, { after: t.foundOn, before: today }), g = gapOf(ps)
    if (!g || g.nWith < RULES.testSide || g.nWithout < RULES.testSide) continue
    // Going the same way by luck is common, so the new days have to be clear by themselves.
    const held = agrees(t, g) && shuffleP(ps) <= RULES.testP
    next[id] = { ...t, verdict: held ? 'held' : 'dropped', checkedOn: today, check: { ...g, days: daysBehind(t, table, { after: t.foundOn, before: today }) } }
    changed = true
  }
  const current = () => Object.values(next).filter(t => !outdated(t))
  let open = current().filter(t => !t.verdict).length
  const found = findTheories(table, { today, skip: next })
  // One theory for a pair, whichever day it is about, and at most two that
  // start from the same thing, so one busy subject can't crowd out the rest.
  const pairs = new Set(current().map(t => t.driver + '>' + t.outcome))
  const perDriver = (d) => current().filter(t => t.driver === d && !t.verdict).length
  for (const t of found) {
    if (open >= RULES.maxOpen) break
    if (pairs.has(t.driver + '>' + t.outcome) || perDriver(t.driver) >= 2) continue
    pairs.add(t.driver + '>' + t.outcome)
    const { p, big, steady, ...keep } = t
    // Written down on yesterday's days, so today is the first day of the test.
    next[t.id] = { ...keep, p: Math.round(p * 1000) / 1000, foundOn: shift(today, -1), outcomeName: table.names?.[t.outcome] || null }
    next[t.id].days = evidenceFor(next[t.id], table)
    open++; changed = true
  }
  return { ledger: next, changed, tried: found.tried, others: found.others.filter(t => !(t.id in next) && !pairs.has(t.driver + '>' + t.outcome)) }
}
// Whether the last 28 days still go the way a pattern says, by the same rule and
// the same number of days on each side as its first check. One that held up is
// read only on days after it was written down. Worked out fresh each time and
// never saved, so the first check stays as it was.
//   state  holds | reversed (not that way at all) | weaker (that way, by less
//          than half) | thin (too few days on a side to say)
export function latelyOf(t, table, today) {
  const start = shift(today, -RULES.lately), after = t.verdict && t.foundOn > start ? t.foundOn : start
  const ps = pairsFor(table, t, { after, before: today }), g = gapOf(ps), w = words(t)
  const nWith = ps.filter(p => p.x === 1).length, nWithout = ps.length - nWith
  const state = nWith < RULES.recent || nWithout < RULES.recent ? 'thin' : agrees(t, g) ? 'holds' : Math.sign(g.gap) === Math.sign(t.gap) ? 'weaker' : 'reversed'
  const text = state === 'thin' ? `${plural(nWith, 'day')} ${t.lag ? 'after' : 'when'} ${w.did}, and ${plural(nWithout, 'other comparable day')}.` : theoryLine(t, g, null)
  return { state, ...g, nWith, nWithout, text, days: daysBehind(t, table, { after, before: today }) }
}
export const TURN = { reversed: 'That hasn’t been true lately.', weaker: 'It’s been less clear lately.', thin: 'There aren’t enough recent days to say.' }
// One that held up, but that the last 28 days don't back up now.
export const isPast = (t) => t.verdict === 'held' && !!t.lately && t.lately.state !== 'holds'
// How many later days the check has on each side so far.
export function progress(t, table, today) {
  const ps = pairsFor(table, t, { after: t.foundOn, before: today })
  return { with: ps.filter(p => p.x === 1).length, without: ps.filter(p => p.x === 0).length }
}

// Where each kind of record comes from, so a pattern can say what it rests on.
const OBSERVED = 'observed by your phone', TOLD = 'logged by you', GUESSED = 'matched from words in what you logged', TAGGED = 'plays recorded by ListenBrainz, with genres listeners tagged on MusicBrainz'
const sourceOf = (key) => (key.startsWith('task:') ? 'tasks you finished or logged' : key.startsWith('with:') || key === 'people' ? 'names found in what you logged and wrote' : key.startsWith('at:') ? 'places your phone was' : /^(goal|since):/.test(key) ? 'things you logged that match a goal’s words' : key.startsWith('said:') ? 'phrases found in what you wrote' : key.startsWith('genre:') ? TAGGED : ['sun', 'warm', 'wet'].includes(key) ? 'weather from Open-Meteo.com' : ['bed', 'phone', 'video', 'ai', 'away', 'wake', 'quiet', 'work'].includes(key) ? OBSERVED : ['moved', 'people'].includes(key) || /^(did|meal):/.test(key) ? GUESSED : TOLD)
const DRIVER_NAMES = { bed: 'late phone activity', phone: 'more phone time', video: 'more video', ai: 'more time with Claude or ChatGPT', sore: 'a physical symptom', well: 'a good condition', away: 'more time away from home', planned: 'more booked besides the usual', songs: 'more music', slip: 'more tasks skipped or moved', sliprow: 'tasks skipped or moved 3 days in a row', sun: 'more sun', warm: 'a warmer day', wet: 'rain or snow', wake: 'later first phone use', quiet: 'a longer quiet stretch overnight', done: 'more logged or ticked off', mood: 'a higher logged mood', energy: 'higher logged energy', 'meal:breakfast': 'breakfast recorded', 'meal:lunch': 'lunch recorded', 'meal:dinner': 'dinner recorded', work: 'more time at work', moved: 'exercise logged', people: 'someone named', wrote: 'a thought-journal entry', dose: 'a skipped dose' }
export const driverName = (key, name = '') => String(key).startsWith('sym:') ? String(name || 'a condition').toLowerCase() : String(key).startsWith('level:') ? `higher ${String(name || 'ratings').toLowerCase()}` : isSpell(key) ? driverOf(key).did : isThing(key) ? (key.startsWith('said:') ? `writing about “${key.slice(5)}”` : key.startsWith('med:') ? `${key.slice(4)} taken` : key.startsWith('with:') ? key.slice(5) : key.startsWith('at:') ? `time at ${key.slice(3)}` : key.startsWith('goal:') ? `progress on ${key.slice(5)}` : key.startsWith('since:') ? `3 days or more without progress on ${key.slice(6)}` : `“${key.slice(5)}” done`) : DRIVER_NAMES[key] || (key.startsWith('genre:') && `music tagged “${key.slice(6)}”`) || `“${(THEMES.find(t => 'did:' + t.id === key)?.name || key).toLowerCase()}” logged`
// The exact days in one comparison: each side, the days on each that went
// against the pattern, and how many days there were to choose from.
export function daysBehind(t, table, { after = '', before }) {
  const ps = pairsFor(table, t, { after, before }), g = gapOf(ps)
  const a = ps.filter(p => p.x === 1), b = ps.filter(p => p.x === 0), dates = (list) => list.map(p => p.date)
  const from = after ? shift(after, 1) : table.find(r => has(r[t.driver]) || has(r[t.outcome]))?.date || shift(before, -1)
  const other = (list, mean) => (g ? dates(list.filter(p => Math.sign(p.y - mean) !== Math.sign(t.gap) * (list === a ? 1 : -1))) : [])
  return {
    from, to: shift(before, -1), eligible: ps.length, total: Math.round((Date.parse(before + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / DAY),
    withDates: dates(a), withoutDates: dates(b), against: other(a, g?.without), againstWithout: other(b, g?.with),
  }
}
// The days a pattern was written from, and what else tends to fall on the same
// days (so could explain it just as well).
export function evidenceFor(t, table) {
  const days = daysBehind(t, table, { before: shift(t.foundOn, 1) })
  const rows = new Map(table.map(r => [r.date, r])), also = []
  for (const d of driversOf(table)) {
    if (d.key === t.driver || d.key === t.outcome) continue
    const vals = table.map(r => r[d.key]).filter(has)
    if (vals.length < RULES.minSide * 2) continue
    const c = d.cut ? cutOf(vals) : 0
    const share = (list) => { const v = list.map(k => rows.get(t.lag ? shift(k, -t.lag) : k)?.[d.key]).filter(has); return v.length >= RULES.minSide ? v.filter(x => x > c).length / v.length : null }
    const x = share(days.withDates), y = share(days.withoutDates)
    if (x != null && y != null && Math.abs(x - y) >= 0.3) also.push({ name: driverName(d.key, d.name), with: x, without: y })
  }
  return { ...days, also: also.sort((p, q) => Math.abs(q.with - q.without) - Math.abs(p.with - p.without)).slice(0, 3), sources: [...new Set([sourceOf(t.driver), sourceOf(t.outcome)])] }
}

// ── 4. What is different lately ───────────────────────────────
// The last 7 finished days against the 4 weeks before them.
const inWords = (mins) => dur(Math.round(mins / 5) * 5)
const WATCH = [
  { key: 'mood', min: 0.5, head: (a, b) => `Your mood has been ${Math.abs(a - b) < 1 ? 'a little ' : ''}${a > b ? 'higher' : 'lower'} in the last 7 days.`, say: (a, b) => `You rated it ${rated(a)}, compared with ${beside(b, a)} in the 4 weeks before.` },
  { key: 'energy', min: 0.5, head: (a, b) => `Your energy has been ${Math.abs(a - b) < 1 ? 'a little ' : ''}${a > b ? 'higher' : 'lower'} in the last 7 days.`, say: (a, b) => `You rated it ${rated(a, 'energy')}, compared with ${beside(b, a, 'energy')} in the 4 weeks before.` },
  { key: 'bed', min: 40, head: (a, b) => `Your last recorded phone activity has been about ${inWords(Math.abs(a - b))} ${a > b ? 'later' : 'earlier'} in the last 7 days.`, say: (a, b) => `Your last recorded phone use was around ${clock(a)}, compared with ${clock(b)} in the 4 weeks before.` },
  { key: 'wake', min: 40, head: (a, b) => `You’ve been beginning your morning routine ${inWords(Math.abs(a - b))} ${a > b ? 'later' : 'earlier'} in the last 7 days.`, say: (a, b) => `Your first recorded phone use was around ${clock(a)}, compared with ${clock(b)} in the 4 weeks before.` },
  { key: 'phone', min: 60, head: (a, b) => `You’ve recorded ${a > b ? 'more' : 'less'} phone time in the last 7 days.`, say: (a, b) => `About ${dur(a)} a day, compared with ${dur(b)} in the 4 weeks before.` },
  { key: 'work', min: 90, head: (a, b) => `You’ve been at work ${a > b ? 'longer' : 'less'} in the last 7 days.`, say: (a, b) => `Your phone was there about ${dur(a)} a day, on days with location recorded, compared with ${dur(b)} in the 4 weeks before.` },
]
// How often the same days, dealt out at random into two stretches this long, differ
// as much. Six things are watched, so without this one of them nearly always "changed".
export function mixedP(now, was, mid = mean, times = 1000) {
  const all = [...now, ...was], real = Math.abs(mid(now) - mid(was)), rand = rng(11 + all.length); let hits = 0
  for (let t = 0; t < times; t++) {
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [all[i], all[j]] = [all[j], all[i]] }
    if (Math.abs(mid(all.slice(0, now.length)) - mid(all.slice(now.length))) >= real - 1e-9) hits++
  }
  return (hits + 1) / (times + 1)
}
export function changes(table, { today }) {
  const from = shift(today, -7), back = shift(today, -35), out = []
  for (const w of WATCH) {
    const now = table.filter(r => r.date >= from && r.date < today).map(r => r[w.key]).filter(has)
    const was = table.filter(r => r.date >= back && r.date < from).map(r => r[w.key]).filter(has)
    if (now.length < 4 || was.length < 8) continue
    // One odd night can move an average by an hour, so clock times go by the middle day.
    const mid = ['bed', 'wake'].includes(w.key) ? median : mean, a = mid(now), b = mid(was), sd = Math.sqrt(mean(was.map(v => (v - b) ** 2))) || 1e-6
    if (Math.abs(a - b) < w.min || Math.abs(a - b) / sd < 0.7 || mixedP(now, was, mid) > RULES.changeP) continue
    out.push({ key: w.key, now: a, before: b, size: Math.abs(a - b) / sd, head: w.head(a, b), text: w.say(a, b), n: now.length, nBefore: was.length, source: sourceOf(w.key) })
  }
  return out.sort((x, y) => y.size - x.size)
}

// ── The portrait: what you say and what you do ────────────────
// Marked wrong ('no') or only hidden ('hide'): either way it isn't shown.
export const putAway = (fb, id) => fb?.[id] === 'no' || fb?.[id] === 'hide'
const norm = (s) => String(s || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
// Everything in your own words: [{ at, text, from }].
export function writings({ journal = [], checkins = [], episodes = [], dayNotes = {}, thoughts = [] } = {}) {
  const out = []
  const add = (at, text, from) => { const t = typeof at === 'number' ? at : Date.parse(at); if (Number.isFinite(t) && norm(text)) out.push({ at: t, text: norm(text), from }) }
  for (const j of journal || []) add(j?.at, j?.text, 'thought journal')
  for (const c of checkins || []) add(c?.ts, c?.note, 'mood note')
  for (const e of episodes || []) add(e?.start, e?.note, 'body note')
  for (const n of Object.values(dayNotes || {})) add(n?.at || (n?.date ? n.date + 'T12:00:00' : ''), n?.text, n?.title ? `note on ${n.title}` : 'day note')
  for (const t of thoughts || []) add(t?.createdAt, [t?.title, t?.text].filter(Boolean).join('. '), 'thought')
  return out.sort((a, b) => b.at - a.at)
}
export function valuesPortrait(texts, entries, { from, to }) {
  const inDays = (k) => k >= from && k <= to
  const mine = (texts || []).filter(x => inDays(dayKey(x.at))), did = (entries || []).filter(e => e?.date && inDays(e.date))
  const rows = THEMES.map(t => {
    const said = mine.filter(x => t.re.test(x.text)), acts = did.filter(e => t.re.test(`${e.title} ${e.desc || ''}`) || (t.id === 'people' && (e.people || []).length > 0))
    return { id: t.id, name: t.name, saidDays: new Set(said.map(x => dayKey(x.at))).size, said: said.length, quotes: said.slice(0, 4),
      mins: acts.reduce((s, e) => s + (e.mins || 0), 0), times: acts.length, didDays: new Set(acts.map(e => e.date)).size }
  }).filter(r => r.said || r.times)
  const most = Math.max(0, ...rows.map(r => r.didDays))
  for (const r of rows) {
    if (r.saidDays >= 3 && r.didDays === 0) r.gap = `You wrote about this on ${plural(r.saidDays, 'day')}. Nothing you logged or ticked off matched it. It may have happened without being logged.`
    else if (r.didDays >= 5 && r.didDays >= most / 2 && r.saidDays === 0 && mine.length >= 10) r.gap = `You logged this on ${plural(r.didDays, 'day')}. Nothing you wrote in Bloom matched it.`
  }
  return { rows: rows.sort((a, b) => (b.saidDays * 2 + b.didDays) - (a.saidDays * 2 + a.didDays)), texts: mine.length }
}

// Sentences where you say something about yourself, word for word.
const SELF = [
  { id: 'love',   name: 'What you love or care about', re: /\bI (?:really |do |truly )?(?:love|care about|value|believe in|enjoy|adore)\b|\b(?:matters?|important) to me\b/i },
  { id: 'want',   name: 'What you want',               re: /\bI (?:really |just |do |still )?(?:want|wish|hope|dream)\b/i },
  { id: 'am',     name: 'Who you say you are',         re: /\bI(?:'m| am) (?:not )?(?:a|an|the kind|the type|the sort|someone)\b(?! (?:bit|little|lot|few|mess))/i },
  { id: 'always', name: 'What you say you do',         re: /\bI (?:always|never|tend to|usually)\b/i },
  { id: 'need',   name: 'What you need',               re: /\bI need (?!to\b)/i },
  { id: 'cant',   name: 'What you can’t stand',        re: /\bI (?:hate|can't stand|resent|refuse to)\b/i },
]
export function selfStatements(texts, { hidden = {}, onlyHidden = false } = {}) {
  const groups = SELF.map(g => ({ id: g.id, name: g.name, lines: [] })), seen = new Set()
  for (const x of texts || []) for (const raw of x.text.split(/(?<=[.!?])\s+|\n+/)) {
    const line = raw.trim(), words = line.split(/\s+/).length, id = 'said:' + line.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)
    if (words < 3 || words > 40 || seen.has(id) || putAway(hidden, id) !== onlyHidden) continue
    const i = SELF.findIndex(g => g.re.test(line))
    if (i < 0) continue
    seen.add(id); groups[i].lines.push({ id, text: line, at: x.at, from: x.from })
  }
  return groups.filter(g => g.lines.length)
}

// ── What was recorded between a low spell and a better mood ───
// Low moods close together are one spell, not several: a spell runs from the
// first low to the first mood at least 1 higher, or to the last mood within 16
// hours if none was. The next spell can only start after that, so no mood and
// no song is ever counted twice.
export function lowSpells({ checkins = [], journal = [] } = {}) {
  const pts = moodPoints({ checkins, journal }), out = []
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].v > 2.5) continue
    const start = pts[i], later = pts.slice(i + 1).filter(p => p.at - start.at >= 30 * MIN && p.at - start.at <= 16 * HOUR)
    const up = later.find(p => p.v - start.v >= 1), end = up || later[later.length - 1]
    if (!end) continue
    out.push({ s: start.at, e: end.at, rose: !!up, date: dayKey(start.at) })
    while (i + 1 < pts.length && pts[i + 1].at <= end.at) i++
  }
  return out
}
// What was recorded during low spells. A comparison may only use spells where
// Bloom could have seen the thing, on BOTH sides: one with it recorded but no
// proof of coverage is left out just like one without. Music is never
// compared. Plays nearby don't prove the feed was working in between, so a
// spell with no play can't be told from one that wasn't recorded.
export function whatHelped({ checkins = [], journal = [], timeLogs = [], plays = [], placeStops = [] } = {}) {
  const spells = lowSpells({ checkins, journal }), kinds = []
  const kind = (name, times, canTell, withText, withoutText) => { if (times.length) kinds.push({ name, times, canTell, withText, withoutText }) }
  const played = (plays || []).map(p => p?.at).filter(has)
  kind('Music', played, null)
  const logStart = (t) => (has(t?.startMs) ? t.startMs : Date.parse(t?.createdAt) - (t?.mins || 0) * MIN)
  const logged = (timeLogs || []).map(logStart).filter(has)
  kind('Exercise', (timeLogs || []).filter(t => MOVE.test(String(t?.title || t?.what || ''))).map(logStart).filter(has), l => logged.some(x => dayKey(x) === l.date), 'With exercise logged in between', 'With other time logged that day but no exercise in between')
  const wrote = (journal || []).map(j => (has(j?.at) ? j.at : Date.parse(j?.at))).filter(has)
  kind('Thought journal', wrote, l => l.s >= Math.min(...wrote), 'With a thought-journal entry in between', 'With no entry logged in between')
  const stops = (placeStops || []).filter(s => has(s?.start)), sure = stops.filter(s => has(s.end) && s.end - s.start < 20 * HOUR).map(s => [s.start, s.end])
  for (const name of new Set(stops.map(s => String(s.name || '').split(',')[0].trim()).filter(n => n && n !== 'Somewhere else')))
    kind(name, stops.filter(s => String(s.name || '').split(',')[0].trim() === name).map(s => s.start), l => covered(sure, l.s, l.e) >= 0.8 * (l.e - l.s), `With an arrival at ${name} recorded in between`, 'With location records covering that time and no arrival there')
  // A night isn't one of them: the longer after a low mood, the likelier it has risen by itself.
  const sorted = kinds.map(k => {
    const seen = spells.filter(l => k.times.some(t => t > l.s && t < l.e))
    const can = k.canTell ? spells.filter(k.canTell) : []
    return { ...k, seen, yes: can.filter(l => seen.includes(l)), no: can.filter(l => !seen.includes(l)) }
  })
  const side = (ls) => ({ rose: ls.filter(l => l.rose).length, of: ls.length, dates: ls.map(l => l.date), roseDates: ls.filter(l => l.rose).map(l => l.date) })
  const rows = []
  for (const k of sorted) {
    if (!k.canTell) {
      if (k.seen.length >= 3) rows.push({ name: k.name, observed: k.seen.map(l => l.date), text: `A play was recorded during ${k.seen.length} of ${spells.length} low spells. Bloom can’t tell a spell with no music from one where a play wasn’t recorded, so it doesn’t compare them.` })
      continue
    }
    if (k.yes.length < 3 || k.no.length < 3) continue
    const a = side(k.yes), b = side(k.no)
    if (a.rose / a.of - b.rose / b.of < 0.2) continue
    // What else was recorded in at least half of the same spells.
    const also = sorted.filter(o => o !== k && k.yes.filter(l => o.seen.includes(l)).length >= k.yes.length / 2).map(o => o.name).slice(0, 3)
    rows.push({ name: k.name, with: a, without: b, unknown: spells.length - a.of - b.of, unknownSeen: k.seen.length - a.of, also, text: `${k.withText}, a mood at least 1 point higher followed ${a.rose} of ${a.of} low spells. ${k.withoutText}, ${b.rose} of ${b.of}.` })
  }
  const gap = (x) => (x.observed ? -1 : x.with.rose / x.with.of - x.without.rose / x.without.of)
  return { spells: spells.length, rows: rows.sort((x, y) => gap(y) - gap(x)).slice(0, 5) }
}

// ── To draw: logged points, and days a symptom was logged ─────
// Mood and energy as they were logged, at the time they were logged. A day
// with nothing logged breaks the line.
export function waves(checkins = [], { today, days = 28 } = {}) {
  const from = new Date(shift(today, 1 - days) + 'T00:00:00').getTime(), to = new Date(shift(today, 1) + 'T00:00:00').getTime()
  const line = (value) => {
    const pts = (checkins || []).map(c => ({ at: Date.parse(c?.ts), v: Number(value(c)) })).filter(p => p.at >= from && p.at < to && p.v >= 1 && p.v <= 5).sort((a, b) => a.at - b.at)
    const parts = []
    for (const p of pts) { const last = parts[parts.length - 1], prev = last?.[last.length - 1]; if (prev && shift(dayKey(prev.at), 1) >= dayKey(p.at)) last.push(p); else parts.push([p]) }
    return { points: pts, parts, days: new Set(pts.map(p => dayKey(p.at))).size }
  }
  return { from, to, days, mood: line(c => c?.moodFine ?? c?.mood), energy: line(energyOf) }
}
// Physical symptoms you logged, by day. A day that isn't listed is unknown.
export function strata(episodes = [], effects = [], { today, days = 28, now = Date.now() } = {}) {
  const from = shift(today, 1 - days), fx = new Map((effects || []).map(f => [f.id, f])), by = new Map()
  for (const e of episodes || []) {
    const f = fx.get(e?.effectId), s = Date.parse(e?.start)
    if (!f || f.kind === 'mental' || !has(s)) continue
    // Past 16 hours it was most likely left on, so later days don't count.
    const end = Math.max(s, Math.min(e.end ? Date.parse(e.end) || s : now, s + 16 * HOUR))
    for (const k of new Set([dayKey(s), dayKey(end)])) if (k >= from && k <= today) by.set(f.id, (by.get(f.id) || new Set()).add(k))
  }
  return { from, days, keys: Array.from({ length: days }, (_, i) => shift(from, i)), rows: [...by].map(([id, d]) => ({ id, name: fx.get(id).name, dates: [...d].sort() })).sort((a, b) => b.dates.length - a.dates.length).slice(0, 6) }
}

// ── The one thing worth saying first ──────────────────────────
// A change this week joined to a pattern about it says the most; then a pattern
// that held up and still does; then one that did and lately doesn't; then a
// change alone; then a gap between words and time. A pattern that hasn't passed
// its check never leads, alone or beside a change: it waits under Synthesize.
export function leadOf({ changed = [], theories = [], values = null, feedback = {} }) {
  const shown = theories.filter(t => t.verdict !== 'dropped' && !putAway(feedback, t.id)), held = shown.filter(t => t.verdict === 'held' && !isPast(t))
  for (const c of changed) {
    const t = held.find(x => x.driver === c.key && x.cut != null && (c.now > x.cut) !== (c.before > x.cut))
    if (t) return { kind: 'joined', title: c.head, lines: [c.text, theoryText(t)], theory: t.id, change: c }
  }
  const [best] = held
  if (best) return { kind: 'held', title: theoryHead(best, best.check || best), label: 'This keeps showing up', lines: [theoryText(best, best.check)], theory: best.id }
  const turned = shown.find(t => isPast(t) && t.lately.state !== 'thin')
  if (turned) return { kind: 'past', title: theoryHead(turned, turned.check || turned, true), turn: TURN[turned.lately.state], lines: [turned.lately.text], theory: turned.id }
  if (changed.length) return { kind: 'change', title: changed[0].head, lines: [changed[0].text], change: changed[0] }
  const gap = values?.rows.find(r => r.gap && !putAway(feedback, 'value:' + r.id))
  if (gap) return { kind: 'gap', title: gap.name, lines: [gap.gap], value: gap.id }
  return null
}

// ── All of it ─────────────────────────────────────────────────
//   data: gatherRecallData()   ledger: the account's theories   feedback: your marks
export function study(input, { ledger = {}, feedback = {}, told = {} } = {}) {
  const { data = {}, today, now = Date.now(), entries = [], thoughts = [] } = input
  const from = shift(today, -59)
  let health = null
  try { health = healthProfile({ ...data, effects: input.effects }, { from, to: today, now }) } catch { /* a record it can't read leaves the body part out */ }
  // Days each dose was answered, and the ones marked skipped.
  const skipped = new Set((health?.meds || []).flatMap(m => m.skipped.map(s => s.date))), known = new Set([...skipped, ...(health?.meds || []).flatMap(m => m.takenDates)])
  const keep = Object.values(ledger || {}).filter(t => t?.verdict !== 'dropped').flatMap(t => [t?.driver, t?.outcome === 'moved' ? '' : t?.outcome]).filter(Boolean)
  // Your words from everywhere you can write them.
  const texts = [...writings({ journal: input.journal, checkins: input.checkins, episodes: input.episodes, dayNotes: data.dayNotes, thoughts }), ...notesFrom({ entries, timeLogs: input.timeLogs, songFeels: input.songFeels, remembered: input.remembered, records: input.records, folders: input.folders, answers: told?.answers })].sort((a, b) => b.at - a.at)
  const table = dayTable({ ...input, texts, medDays: health?.meds, skippedDoses: { known, skipped }, meals: health?.meals, keep })
  const review = reviewTheories(ledger, table, { today })
  // What matched, for a theme: the entries themselves, newest first.
  const matched = (t) => {
    const theme = String(t.driver).startsWith('did:') && THEMES.find(x => 'did:' + x.id === t.driver)
    if (!theme) return []
    const days = new Set([...(t.days?.withDates || []), ...(t.check?.days?.withDates || [])].map(d => (t.lag ? shift(d, -t.lag) : d)))
    return (input.entries || []).filter(e => e?.date && days.has(e.date) && theme.re.test(`${e.title} ${e.desc || ''}`)).sort((a, b) => b.date.localeCompare(a.date)).map(e => ({ title: e.title, date: e.date }))
  }
  // A first guess is one of hundreds of comparisons, and shuffled days give about as
  // many. It keeps being tested in the ledger, and is said only once it holds up.
  // Until then it waits with the weaker links under More. The days around one result
  // can't be tested again, and are said as what happened, not as a habit.
  const said = (t) => t.verdict === 'held' || t.strength === 'early pattern' || isSpell(t.driver), kept = Object.values(review.ledger).filter(t => !outdated(t))
  const theories = kept.filter(said).map(t => {
    const lately = t.verdict === 'dropped' ? null : latelyOf(t, table, today), past = isPast({ ...t, lately }), checked = t.verdict && t.check
    // The days its check used, or the days it could have used when they weren't saved.
    const span = checked ? { from: t.check.days?.from || shift(t.foundOn, 1), to: t.check.days?.to || shift(t.checkedOn, -1) } : null
    // Still so, but checked before the last 28 days: the newer numbers are the ones to read.
    const newer = checked && lately?.state === 'holds' && span.to < lately.days.from
    // How big the difference is beside how much that thing varies anyway.
    const g = checked && t.verdict === 'held' ? t.check : t, ys = table.map(r => r[t.outcome]).filter(has), mid = ys.length ? mean(ys) : 0, sd = Math.sqrt(ys.reduce((n, y) => n + (y - mid) ** 2, 0) / (ys.length || 1)), force = sd ? Math.min(2, Math.abs(g.with - g.without) / sd) : 0
    return { ...t, force, matched: matched(t), lately, past, span, head: theoryHead(t, t.verdict === 'held' && t.check ? t.check : t, past || (!!lately && lately.state !== 'holds')), did: words(t).did, line: newer ? theoryLine(t, lately, lately.days) : theoryLine(t), text: theoryText(t), checkText: t.check ? theoryText(t, t.check) : '', soFar: progress(t, table, today), evidence: t.days || { ...evidenceFor(t, table), recomputed: true } }
  })
  // Each over the past year, a month at a time, and in the days around it.
  const long = theories.length ? dayTable({ ...input, texts, medDays: health?.meds, skippedDoses: { known, skipped }, meals: health?.meals, keep: Object.values(review.ledger).flatMap(t => [t.driver, t.outcome === 'moved' ? '' : t.outcome]), days: THREADS.month * THREADS.months }) : []
  for (const t of theories) { t.months = monthsOf(t, long, today); t.timing = timingOf(t, table, today); t.salience = salience(t.force, t.months) }
  // A condition is shown as itself, by its own icon.
  const looked = (l) => l.map(t => (table.looks?.[t.driver] || table.looks?.[t.outcome] ? { ...t, look: table.looks[t.driver], outLook: table.looks[t.outcome] } : t)), theoriesSeen = looked(theories)
  const chains = chainsOf(theoriesSeen, table, today), others = looked([...kept.filter(t => !said(t) && !t.verdict), ...review.others].filter(t => !String(t.driver).startsWith('meal:')).sort((a, b) => (a.p ?? 1) - (b.p ?? 1)).slice(0, 6).map(t => ({ ...t, outcomeName: table.names?.[t.outcome] || null })).map(t => ({ ...t, head: theoryHead(t), text: theoryText(t) })))
  const values = valuesPortrait(texts, entries, { from, to: today })
  const changed = changes(table, { today })
  const body = health ? [...health.physical, ...health.mental, ...(health.both || [])].sort((a, b) => b.days - a.days).slice(0, 8).map(c => ({ id: c.id, name: c.name, text: `Logged ${plural(c.times, 'time')} on ${plural(c.days, 'day')}${c.usual ? `, mostly in the ${c.usual}` : ''}.`, with: c.with.map(w => w.line) })) : []
  return {
    texts, who: youProfile({ ...input, table, texts, health, answers: told?.answers || {}, picks: told?.picks || {} }),
    table, ledger: review.ledger, ledgerChanged: review.changed, tried: review.tried, theories: theoriesSeen, chains, others,
    lead: leadOf({ changed, theories, values, feedback }), changes: changed, values,
    said: selfStatements(texts, { hidden: feedback }), saidHidden: selfStatements(texts, { hidden: feedback, onlyHidden: true }).flatMap(g => g.lines), helped: whatHelped(input),
    mood: health?.mood || null, body, waves: waves(input.checkins, { today }), strata: strata(input.episodes, input.effects, { today, now }), hasPlays: (input.plays || []).length > 0,
    currents: currents(input.genres, Object.fromEntries(table.filter(r => has(r.mood)).map(r => [r.date, r.mood])), { keys: Array.from({ length: 28 }, (_, i) => shift(today, i - 27)) }), days: table.filter(r => has(r.mood) || has(r.phone)).length,
  }
}
