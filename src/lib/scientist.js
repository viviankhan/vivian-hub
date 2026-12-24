// src/lib/scientist.js
// ─────────────────────────────────────────────────────────────
// The scientist behind "The study of you". It reads everything you have
// recorded, on this device, with no AI: it counts, compares and tests.
//
//   1. THE DAYS       one row per day: phone, sleep-side phone use, mood, energy,
//                     feelings, body states, work, people, exercise, what you
//                     spent time on. Something not recorded stays unknown. Time at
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
//   changes(table, { today })          → what the last week did differently
//   evidenceFor(theory, table)         → the days behind it, exceptions, what overlaps
//   waves(…)  strata(…)                → logged points and symptom days, for drawing
//   valuesPortrait(…)  selfStatements(…)  whatHelped(…)
//   study(input, ledger)               → all of it, for StudyView
//
// Pure: tests/scientist.test.mjs.
// ─────────────────────────────────────────────────────────────
import { dayRecords, dayKey, clock, dur } from './study.js'
import { moodPoints } from './moodLinks.js'
import { isGoodState, emotionMeta } from './wellness.js'
import { healthProfile } from './healthProfile.js'

const MIN = 60000, HOUR = 3600000, DAY = 86400000
export const RULES = {
  days: 120,          // how far back it reads
  minSide: 5,         // days needed on each side of a comparison
  shuffles: 1500,     // how many times the days are shuffled
  fdr: 0.1,           // share of flukes allowed among the stronger theories
  hunchP: 0.03,       // a weaker one is kept only as a first guess
  testSide: 4,        // new days needed on each side before the verdict
  maxOpen: 6,         // theories under test at once
}
const has = (v) => v != null && Number.isFinite(v)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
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
//            placeStops, workName, data, today, now }
//   entries: lib/insights.js entries tagged with .people
export function dayTable(input) {
  const { sessions = [], checkins = [], entries = [], placeStops = [], workName = '', today, now = Date.now(), skippedDoses = null } = input
  const base = new Map(dayRecords({ sessions, checkins, today, days: RULES.days }).map(r => [r.date, r]))
  const byDay = (list, at) => { const m = new Map(); for (const x of list || []) { const k = at(x); if (k) m.set(k, [...(m.get(k) || []), x]) } return m }
  const local = (iso) => { const t = typeof iso === 'number' ? iso : Date.parse(iso); return Number.isFinite(t) ? dayKey(t) : null }
  const moods = byDay(checkins, c => local(c?.ts)), done = byDay(entries, e => e?.date), wrote = byDay(input.journal, j => local(j?.at))
  const work = workMinutes(placeStops, workName, { now })
  const firstOf = (m) => [...m.keys()].sort()[0] || '9999'
  const wroteFrom = firstOf(wrote)
  const topOf = (counts, n) => [...counts].filter(([, c]) => c >= RULES.minSide).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id)
  const count = (m, each) => { const c = new Map(); for (const v of m.values()) for (const id of new Set(each(v))) c.set(id, (c.get(id) || 0) + 1); return c }
  const topFeelings = topOf(count(moods, v => v.flatMap(c => c.emotions || [])), 4)

  const out = []
  for (let i = RULES.days - 1; i >= 0; i--) {
    const date = shift(today, -i), r = base.get(date), ms = moods.get(date) || [], es = done.get(date) || []
    const energy = ms.map(c => Number(c.energy)).filter(x => x > 0), body = ms.map(c => Number(c.health)).filter(x => x > 0)
    const row = { date, weekend: [0, 6].includes(new Date(date + 'T12:00:00').getDay()),
      wake: r?.wake ?? null, bed: r?.bed ?? null, phone: r?.phone ?? null, video: r?.video ?? null, mood: r?.mood ?? null,
      energy: energy.length ? mean(energy) : null, body: body.length ? mean(body) : null,
      work: work(date) }
    // These are about what was LOGGED: 1 is "logged", 0 is "other things were
    // logged that day, but not this". 0 never means it didn't happen.
    const yes = (test) => (es.length ? (es.some(test) ? 1 : 0) : null)
    row.moved = yes(e => MOVE.test(e.title))
    row.people = yes(e => (e.people || []).length > 0)
    for (const t of THEMES) row['did:' + t.id] = yes(e => t.re.test(`${e.title} ${e.desc || ''}`) || (t.id === 'people' && (e.people || []).length > 0))
    row.wrote = date >= wroteFrom && (r || es.length) ? (wrote.has(date) ? 1 : 0) : null
    row.dose = skippedDoses?.known?.has(date) ? (skippedDoses.skipped.has(date) ? 1 : 0) : null
    for (const id of topFeelings) row['feel:' + id] = ms.length ? (ms.some(c => (c.emotions || []).includes(id)) ? 1 : 0) : null
    out.push(row)
  }
  return Object.assign(out, { names: Object.fromEntries(topFeelings.map(id => ['feel:' + id, emotionMeta(id)?.name || id])) })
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
// the two sides in words; {t} is the cut-off.
const DRIVERS = [
  { key: 'bed', cut: true, lags: [1], fmt: clock, yes: 'phone activity ran past {t}', no: 'it ended earlier' },
  { key: 'phone', cut: true, lags: [1], fmt: dur, yes: 'your phone recorded more than {t} of use', no: 'it recorded less' },
  { key: 'video', cut: true, lags: [1], fmt: dur, yes: 'your phone recorded more than {t} of video', no: 'it recorded less' },
  { key: 'wake', cut: true, lags: [0], fmt: clock, yes: 'you first used your phone after {t}', no: 'you first used it earlier' },
  { key: 'work', cut: true, lags: [0, 1], fmt: dur, yes: 'location records put you at work more than {t}', no: 'they put you there less' },
  { key: 'moved', lags: [0, 1], yes: 'you logged exercise', no: 'you logged other things but no exercise' },
  { key: 'people', lags: [0, 1], yes: 'you logged something with someone', no: 'nobody was named in what you logged' },
  { key: 'wrote', lags: [0, 1], yes: 'you wrote in your thought journal', no: 'no entry was logged' },
  { key: 'dose', lags: [0, 1], yes: 'a dose was marked skipped', no: 'none was' },
  ...THEMES.filter(t => !['people', 'body'].includes(t.id)).map(t => ({ key: 'did:' + t.id, lags: [0, 1], yes: `something you logged matched “${t.name.toLowerCase()}”`, no: 'other things were logged but none matched' })),
]
const driverOf = (key) => DRIVERS.find(d => d.key === key)
// How a day can go, with the smallest gap worth a word.
const outcomesOf = (table) => [
  { key: 'mood', min: 0.4 }, { key: 'energy', min: 0.4 }, { key: 'body', min: 0.4 }, { key: 'phone', min: 40 },
  ...Object.keys(table.names || {}).map(key => ({ key, min: 0.25 })),
]

// A shuffle that gives the same answer every time for the same days.
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

// The two sides of one comparison: [{ x: 0|1, y, date, g }].
export function pairsFor(table, { driver, outcome, lag, cut }, { after = '', before = '9999' } = {}) {
  const rows = new Map(table.map(r => [r.date, r])), out = []
  for (const r of table) {
    if (r.date <= after || r.date >= before) continue
    const d = lag ? rows.get(shift(r.date, -lag)) : r
    // A theory's test may only use days whose cause also came after it.
    if (!d || !has(d[driver]) || !has(r[outcome]) || (after && d.date <= after)) continue
    out.push({ x: cut == null ? d[driver] : (d[driver] > cut ? 1 : 0), y: r[outcome], date: r.date, weekend: r.weekend })
  }
  return out
}
const gapOf = (ps) => { const a = ps.filter(p => p.x === 1).map(p => p.y), b = ps.filter(p => p.x === 0).map(p => p.y); return a.length && b.length ? { with: mean(a), without: mean(b), nWith: a.length, nWithout: b.length, gap: mean(a) - mean(b) } : null }

// How often shuffled days give a gap this big. Days are only shuffled among
// their own kind (weekday or weekend, earlier or later half), so neither a
// weekend nor a slow change over the months can pass for a cause.
export function shuffleP(ps, times = RULES.shuffles, seed = 7) {
  const real = Math.abs(gapOf(ps)?.gap ?? 0), rand = rng(seed + ps.length)
  const sorted = [...ps].sort((a, b) => a.date.localeCompare(b.date))
  const groups = new Map()
  sorted.forEach((p, i) => { const g = `${p.weekend}|${i < sorted.length / 2}`; groups.set(g, [...(groups.get(g) || []), i]) })
  const ys = sorted.map(p => p.y), n1 = sorted.filter(p => p.x === 1).length, n0 = sorted.length - n1
  if (!n1 || !n0) return 1
  let hits = 0
  for (let t = 0; t < times; t++) {
    for (const g of groups.values()) for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)), a = g[i], b = g[j], v = ys[a]; ys[a] = ys[b]; ys[b] = v }
    let s1 = 0, s0 = 0
    for (let i = 0; i < sorted.length; i++) if (sorted[i].x === 1) s1 += ys[i]; else s0 += ys[i]
    if (Math.abs(s1 / n1 - s0 / n0) >= real - 1e-9) hits++
  }
  return (hits + 1) / (times + 1)
}

export function findTheories(table, { today, skip = {} } = {}) {
  const tried = []
  for (const d of DRIVERS) for (const o of outcomesOf(table)) for (const lag of d.lags) {
    if (d.key === o.key) continue
    const values = table.filter(r => r.date < today).map(r => r[d.key]).filter(has)
    if (values.length < RULES.minSide * 2) continue
    const cut = d.cut ? median(values) : null
    const t = { id: `t:${d.key}>${o.key}:${lag}${d.key === 'work' ? ':v2' : ''}`, driver: d.key, outcome: o.key, lag, cut }
    const ps = pairsFor(table, t, { before: today }), g = gapOf(ps)
    if (!g || g.nWith < RULES.minSide || g.nWithout < RULES.minSide) continue
    // Every pair looked at counts toward the bar, even one with a small gap.
    const p = shuffleP(ps)
    const half = Math.floor(ps.length / 2), g1 = gapOf(ps.slice(0, half)), g2 = gapOf(ps.slice(half))
    tried.push({ ...t, ...g, p, big: Math.abs(g.gap) >= o.min, steady: !!g1 && !!g2 && Math.sign(g1.gap) === Math.sign(g.gap) && Math.sign(g2.gap) === Math.sign(g.gap) })
  }
  // Benjamini and Hochberg's step-up rule for many comparisons at once.
  const byP = [...tried].sort((a, b) => a.p - b.p)
  let bar = -1
  byP.forEach((t, i) => { if (t.p <= RULES.fdr * (i + 1) / byP.length) bar = i })
  const kept = byP.map((t, i) => ({ ...t, strength: i <= bar ? 'early pattern' : 'first guess' }))
    .filter(t => t.big && t.steady && (t.strength === 'early pattern' || t.p <= RULES.hunchP) && !(t.id in skip))
  // One theory for each pair: the same day or the next, whichever is clearer.
  const seen = new Set()
  return Object.assign(kept.filter(t => { const k = t.driver + '>' + t.outcome; if (seen.has(k)) return false; seen.add(k); return true }), { tried: tried.length })
}

const amount = (key, v) => (key === 'mood' || key === 'body' ? `${v.toFixed(1)} of 5` : key === 'energy' ? `${v.toFixed(1)} of 5` : key === 'phone' ? dur(v) : `${Math.round(v * 100)}% of days with a check-in`)
const outcomeName = (key, names = {}) => (key === 'mood' ? 'your logged mood averaged' : key === 'energy' ? 'your logged energy averaged' : key === 'body' ? 'how you rated your body averaged' : key === 'phone' ? 'your recorded phone time averaged' : `you tagged ${names[key] || 'that'} on`)
export function theoryText(t, g = t, names = {}) {
  const d = driverOf(t.driver), side = (s) => s.replace('{t}', d.fmt ? d.fmt(t.cut) : '')
  const name = t.outcomeName || names[t.outcome]
  return `On ${t.lag ? 'the day after' : 'days when'} ${side(d.yes)}, ${outcomeName(t.outcome, { [t.outcome]: name })} ${amount(t.outcome, g.with)}. When ${side(d.no)}, ${amount(t.outcome, g.without)}.`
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
export const outdated = (t) => !driverOf(t?.driver) || String(t.outcome).startsWith('state:') || (t.driver === 'work' && !String(t.id).endsWith(':v2'))
export function reviewTheories(ledger = {}, table, { today } = {}) {
  const next = {}
  let changed = false
  for (const [id, t] of Object.entries(ledger || {})) {
    next[id] = t
    if (outdated(t) || t.verdict) continue
    const g = gapOf(pairsFor(table, t, { after: t.foundOn, before: today }))
    if (!g || g.nWith < RULES.testSide || g.nWithout < RULES.testSide) continue
    const held = Math.sign(g.gap) === Math.sign(t.gap) && Math.abs(g.gap) >= Math.abs(t.gap) / 2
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
  return { ledger: next, changed, tried: found.tried }
}
// How many later days the check has on each side so far.
export function progress(t, table, today) {
  const ps = pairsFor(table, t, { after: t.foundOn, before: today })
  return { with: ps.filter(p => p.x === 1).length, without: ps.filter(p => p.x === 0).length }
}

// Where each kind of record comes from, so a pattern can say what it rests on.
const OBSERVED = 'observed by your phone', TOLD = 'logged by you', GUESSED = 'matched from words in what you logged'
const sourceOf = (key) => (['bed', 'phone', 'video', 'wake', 'work'].includes(key) ? OBSERVED : ['moved', 'people'].includes(key) || key.startsWith('did:') ? GUESSED : TOLD)
const DRIVER_NAMES = { bed: 'late phone activity', phone: 'more phone time', video: 'more video', wake: 'later first phone use', work: 'more time at work', moved: 'exercise logged', people: 'someone named', wrote: 'a thought-journal entry', dose: 'a skipped dose' }
const driverName = (key) => DRIVER_NAMES[key] || `“${(THEMES.find(t => 'did:' + t.id === key)?.name || key).toLowerCase()}” logged`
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
  for (const d of DRIVERS) {
    if (d.key === t.driver || d.key === t.outcome) continue
    const vals = table.map(r => r[d.key]).filter(has)
    if (vals.length < RULES.minSide * 2) continue
    const c = d.cut ? median(vals) : 0
    const share = (list) => { const v = list.map(k => rows.get(t.lag ? shift(k, -t.lag) : k)?.[d.key]).filter(has); return v.length >= RULES.minSide ? v.filter(x => x > c).length / v.length : null }
    const x = share(days.withDates), y = share(days.withoutDates)
    if (x != null && y != null && Math.abs(x - y) >= 0.3) also.push({ name: driverName(d.key), with: x, without: y })
  }
  return { ...days, also: also.sort((p, q) => Math.abs(q.with - q.without) - Math.abs(p.with - p.without)).slice(0, 3), sources: [...new Set([sourceOf(t.driver), sourceOf(t.outcome)])] }
}

// ── 4. What is different lately ───────────────────────────────
// The last 7 finished days against the 4 weeks before them.
const WATCH = [
  { key: 'mood', min: 0.5, say: (a, b) => `Your logged mood averaged ${a.toFixed(1)} of 5 over the last 7 days. In the 4 weeks before, ${b.toFixed(1)}.` },
  { key: 'energy', min: 0.5, say: (a, b) => `Your logged energy averaged ${a.toFixed(1)} of 5 over the last 7 days. In the 4 weeks before, ${b.toFixed(1)}.` },
  { key: 'bed', min: 40, say: (a, b) => `Over the last 7 days your phone was last used around ${clock(a)} at night. In the 4 weeks before, around ${clock(b)}.` },
  { key: 'wake', min: 40, say: (a, b) => `Over the last 7 days you first used your phone around ${clock(a)}. In the 4 weeks before, around ${clock(b)}.` },
  { key: 'phone', min: 60, say: (a, b) => `Over the last 7 days you averaged ${dur(a)} a day on your phone. In the 4 weeks before, ${dur(b)}.` },
  { key: 'work', min: 90, say: (a, b) => `Over the last 7 days location records put you at work ${dur(a)} a day on average, on days they cover. In the 4 weeks before, ${dur(b)}.` },
]
export function changes(table, { today }) {
  const from = shift(today, -7), back = shift(today, -35), out = []
  for (const w of WATCH) {
    const now = table.filter(r => r.date >= from && r.date < today).map(r => r[w.key]).filter(has)
    const was = table.filter(r => r.date >= back && r.date < from).map(r => r[w.key]).filter(has)
    if (now.length < 4 || was.length < 8) continue
    const a = mean(now), b = mean(was), sd = Math.sqrt(mean(was.map(v => (v - b) ** 2))) || 1e-6
    if (Math.abs(a - b) < w.min || Math.abs(a - b) / sd < 0.7) continue
    out.push({ key: w.key, now: a, before: b, size: Math.abs(a - b) / sd, text: w.say(a, b), n: now.length, nBefore: was.length, source: sourceOf(w.key) })
  }
  return out.sort((x, y) => y.size - x.size)
}

// ── The portrait: what you say and what you do ────────────────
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
    if (words < 3 || words > 40 || seen.has(id) || (hidden[id] === 'no') !== onlyHidden) continue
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
  kind('A night', spells.filter(l => dayKey(l.s) !== dayKey(l.e)).map(l => l.s + 1), () => true, 'With midnight in between', 'With both moods on the same day')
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
  return { from, to, days, mood: line(c => c?.moodFine ?? c?.mood), energy: line(c => c?.energy) }
}
// Physical symptoms you logged, by day. A day that isn't listed is unknown.
export function strata(episodes = [], effects = [], { today, days = 28, now = Date.now() } = {}) {
  const from = shift(today, 1 - days), fx = new Map((effects || []).map(f => [f.id, f])), by = new Map()
  for (const e of episodes || []) {
    const f = fx.get(e?.effectId), s = Date.parse(e?.start)
    if (!f || f.kind === 'mental' || isGoodState(f) || !has(s)) continue
    // Past 16 hours it was most likely left on, so later days don't count.
    const end = Math.max(s, Math.min(e.end ? Date.parse(e.end) || s : now, s + 16 * HOUR))
    for (const k of new Set([dayKey(s), dayKey(end)])) if (k >= from && k <= today) by.set(f.id, (by.get(f.id) || new Set()).add(k))
  }
  return { from, days, keys: Array.from({ length: days }, (_, i) => shift(from, i)), rows: [...by].map(([id, d]) => ({ id, name: fx.get(id).name, dates: [...d].sort() })).sort((a, b) => b.dates.length - a.dates.length).slice(0, 4) }
}

// ── The one thing worth saying first ──────────────────────────
// A change this week joined to a theory about it says the most; then a theory
// that held up; then a change alone; then a gap between words and time.
export function leadOf({ changed = [], theories = [], values = null, feedback = {} }) {
  const usable = theories.filter(t => t.verdict !== 'dropped' && feedback[t.id] !== 'no').sort((a, b) => (b.verdict === 'held') - (a.verdict === 'held'))
  for (const c of changed) {
    const t = usable.find(x => x.driver === c.key && x.cut != null && (c.now > x.cut) !== (c.before > x.cut))
    if (t) return { kind: 'joined', title: 'A recent change worth watching', lines: [c.text, theoryText(t)], theory: t.id, change: c }
  }
  const held = usable.find(t => t.verdict === 'held')
  if (held) return { kind: 'held', title: 'A pattern that repeated in later records', lines: [theoryText(held, held.check)], theory: held.id }
  if (changed.length) return { kind: 'change', title: 'Different this week', lines: [changed[0].text], change: changed[0] }
  if (usable.length) return { kind: 'theory', title: 'A pattern being checked', lines: [theoryText(usable[0])], theory: usable[0].id }
  const gap = values?.rows.find(r => r.gap && feedback['value:' + r.id] !== 'no')
  if (gap) return { kind: 'gap', title: gap.name, lines: [gap.gap], value: gap.id }
  return null
}

// ── All of it ─────────────────────────────────────────────────
//   data: gatherRecallData()   ledger: the account's theories   feedback: your marks
export function study(input, { ledger = {}, feedback = {} } = {}) {
  const { data = {}, today, now = Date.now(), entries = [], thoughts = [] } = input
  const from = shift(today, -59)
  let health = null
  try { health = healthProfile({ ...data, effects: input.effects }, { from, to: today, now }) } catch { /* a record it can't read leaves the body part out */ }
  // Days each dose was answered, and the ones marked skipped.
  const skipped = new Set((health?.meds || []).flatMap(m => m.skipped.map(s => s.date))), known = new Set(skipped)
  const medIds = new Set((health?.meds || []).map(m => m.id))
  for (const [k, v] of Object.entries(data.completions || {})) { const m = /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(k); if (v && m && medIds.has(m[2])) known.add(m[1]) }
  const table = dayTable({ ...input, skippedDoses: { known, skipped } })
  const review = reviewTheories(ledger, table, { today })
  const theories = Object.values(review.ledger).filter(t => !outdated(t)).map(t => ({ ...t, text: theoryText(t), checkText: t.check ? theoryText(t, t.check) : '', soFar: progress(t, table, today), evidence: t.days || { ...evidenceFor(t, table), recomputed: true } }))
  const texts = writings({ journal: input.journal, checkins: input.checkins, episodes: input.episodes, dayNotes: data.dayNotes, thoughts })
  const values = valuesPortrait(texts, entries, { from, to: today })
  const changed = changes(table, { today })
  const body = health ? [...health.physical, ...health.mental].filter(c => !c.good).slice(0, 5).map(c => ({ id: c.id, name: c.name, text: `Logged ${plural(c.times, 'time')} on ${plural(c.days, 'day')}${c.usual ? `, mostly in the ${c.usual}` : ''}.`, with: c.with.map(w => w.line) })) : []
  return {
    ledger: review.ledger, ledgerChanged: review.changed, tried: review.tried, theories,
    lead: leadOf({ changed, theories, values, feedback }), changes: changed, values,
    said: selfStatements(texts, { hidden: feedback }), saidHidden: selfStatements(texts, { hidden: feedback, onlyHidden: true }).flatMap(g => g.lines), helped: whatHelped(input),
    mood: health?.mood || null, body, waves: waves(input.checkins, { today }), strata: strata(input.episodes, input.effects, { today, now }), hasPlays: (input.plays || []).length > 0, days: table.filter(r => has(r.mood) || has(r.phone)).length,
  }
}
