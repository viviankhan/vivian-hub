// src/lib/scientist.js
// ─────────────────────────────────────────────────────────────
// The scientist behind "The study of you". It reads everything you have
// recorded, on this device, with no AI: it counts, compares and tests.
//
//   1. THE DAYS       one row per day: phone, sleep-side phone use, mood, energy,
//                     feelings, body states, work, people, exercise, what you
//                     spent time on. Something not recorded stays unknown. It is
//                     never read as "didn't happen".
//   2. THEORIES       every sensible pair (what a day held, how that day or the
//                     next one went) is compared. To count, a gap has to be big
//                     enough to matter and hard to get by shuffling the days.
//                     Looking at many pairs turns up flukes, so the bar rises
//                     with the number of pairs looked at.
//   3. THE TEST       a theory is written down with its cut-off and direction,
//                     then checked once, only on days AFTER it was written. It
//                     holds up, or it is dropped. Nothing is adjusted later.
//   4. THE PORTRAIT   what you write about against where your time goes, things
//                     you have said about yourself, what came between a low mood
//                     and a better one, your body, and what is different lately.
//
// It says what goes together. It can't say why, and nothing here is a diagnosis.
//
//   dayTable(input)                    → [{ date, …values }]
//   findTheories(table, { today })     → [theory]
//   reviewTheories(ledger, table, …)   → the ledger with new theories and verdicts
//   changes(table, { today })          → what the last week did differently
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
  const { sessions = [], checkins = [], episodes = [], effects = [], entries = [], placeStops = [], workName = '', today, now = Date.now(), skippedDoses = null } = input
  const base = new Map(dayRecords({ sessions, checkins, today, days: RULES.days }).map(r => [r.date, r]))
  const byDay = (list, at) => { const m = new Map(); for (const x of list || []) { const k = at(x); if (k) m.set(k, [...(m.get(k) || []), x]) } return m }
  const local = (iso) => { const t = typeof iso === 'number' ? iso : Date.parse(iso); return Number.isFinite(t) ? dayKey(t) : null }
  const moods = byDay(checkins, c => local(c?.ts)), done = byDay(entries, e => e?.date), wrote = byDay(input.journal, j => local(j?.at))
  // A body state counts on every day it covered, up to 16 hours: past that it
  // was most likely left on.
  const states = new Map()
  for (const e of episodes || []) {
    const s = Date.parse(e?.start); if (!Number.isFinite(s)) continue
    const end = Math.min(e.end ? Date.parse(e.end) : now, s + 16 * HOUR)
    for (const k of new Set([dayKey(s), dayKey(Number.isFinite(end) && end > s ? end : s)])) states.set(k, (states.get(k) || new Set()).add(e.effectId))
  }
  const work = new Map()
  const w = String(workName || '').split(',')[0].trim().toLowerCase()
  if (w) for (const s of placeStops || []) {
    if (!s?.name || !String(s.name).toLowerCase().includes(w) || !has(s.start)) continue
    const end = has(s.end) ? s.end : now, k = dayKey(s.start)
    if (end - s.start > 0 && end - s.start < 20 * HOUR) work.set(k, (work.get(k) || 0) + (end - s.start) / MIN)
  }
  const firstOf = (m) => [...m.keys()].sort()[0] || '9999'
  const stateFrom = firstOf(states), workFrom = firstOf(work), wroteFrom = firstOf(wrote)
  const topOf = (counts, n) => [...counts].filter(([, c]) => c >= RULES.minSide).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id)
  const count = (m, each) => { const c = new Map(); for (const v of m.values()) for (const id of new Set(each(v))) c.set(id, (c.get(id) || 0) + 1); return c }
  const fx = new Map((effects || []).map(f => [f.id, f]))
  const topStates = topOf(count(states, v => [...v].filter(id => fx.has(id) && !isGoodState(fx.get(id)))), 4)
  const topFeelings = topOf(count(moods, v => v.flatMap(c => c.emotions || [])), 4)

  const out = []
  for (let i = RULES.days - 1; i >= 0; i--) {
    const date = shift(today, -i), r = base.get(date), ms = moods.get(date) || [], es = done.get(date) || []
    const energy = ms.map(c => Number(c.energy)).filter(x => x > 0)
    const row = { date, weekend: [0, 6].includes(new Date(date + 'T12:00:00').getDay()),
      wake: r?.wake ?? null, bed: r?.bed ?? null, phone: r?.phone ?? null, video: r?.video ?? null, mood: r?.mood ?? null,
      energy: energy.length ? mean(energy) : null,
      work: date >= workFrom && (r || es.length) ? (work.get(date) || 0) : null }
    // Only a day with something ticked or logged can say you didn't do a thing.
    const yes = (test) => (es.length ? (es.some(test) ? 1 : 0) : null)
    row.moved = yes(e => MOVE.test(e.title))
    row.people = yes(e => (e.people || []).length > 0)
    for (const t of THEMES) row['did:' + t.id] = yes(e => t.re.test(`${e.title} ${e.desc || ''}`) || (t.id === 'people' && (e.people || []).length > 0))
    row.wrote = date >= wroteFrom && (r || es.length) ? (wrote.has(date) ? 1 : 0) : null
    row.dose = skippedDoses?.known?.has(date) ? (skippedDoses.skipped.has(date) ? 1 : 0) : null
    const looked = date >= stateFrom && (states.has(date) || ms.length > 0)
    for (const id of topStates) row['state:' + id] = looked ? (states.get(date)?.has(id) ? 1 : 0) : null
    for (const id of topFeelings) row['feel:' + id] = ms.length ? (ms.some(c => (c.emotions || []).includes(id)) ? 1 : 0) : null
    out.push(row)
  }
  return Object.assign(out, { names: Object.fromEntries([...topStates.map(id => ['state:' + id, fx.get(id)?.name || 'A state']), ...topFeelings.map(id => ['feel:' + id, emotionMeta(id)?.name || id])]) })
}

// ── 2. Theories ───────────────────────────────────────────────
// What a day can hold. `cut` ones split at your own middle day. `say` gives
// the two sides in words; {t} is the cut-off.
const DRIVERS = [
  { key: 'bed', cut: true, lags: [1], fmt: clock, yes: 'your phone was last used after {t}', no: 'it was last used earlier' },
  { key: 'phone', cut: true, lags: [1], fmt: dur, yes: 'you were on your phone more than {t}', no: 'you were on it less' },
  { key: 'video', cut: true, lags: [1], fmt: dur, yes: 'you watched more than {t} of video', no: 'you watched less' },
  { key: 'wake', cut: true, lags: [0], fmt: clock, yes: 'you first used your phone after {t}', no: 'you first used it earlier' },
  { key: 'work', cut: true, lags: [0, 1], fmt: dur, yes: 'you were at work more than {t}', no: 'you were there less' },
  { key: 'moved', lags: [0, 1], yes: 'you logged exercise', no: 'none was logged' },
  { key: 'people', lags: [0, 1], yes: 'you logged something with someone', no: 'nobody was named in what you logged' },
  { key: 'wrote', lags: [0, 1], yes: 'you wrote in your thought journal', no: 'you didn’t write in it' },
  { key: 'dose', lags: [0, 1], yes: 'a dose was marked skipped', no: 'none was' },
  ...THEMES.filter(t => !['people', 'body'].includes(t.id)).map(t => ({ key: 'did:' + t.id, lags: [0, 1], yes: `something you logged was about ${t.name.toLowerCase()}`, no: 'nothing logged was' })),
]
const driverOf = (key) => DRIVERS.find(d => d.key === key)
// How a day can go, with the smallest gap worth a word.
const outcomesOf = (table) => [
  { key: 'mood', min: 0.4 }, { key: 'energy', min: 0.4 }, { key: 'phone', min: 40 },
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
    const t = { id: `t:${d.key}>${o.key}:${lag}`, driver: d.key, outcome: o.key, lag, cut }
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

const amount = (key, v) => (key === 'mood' ? `${v.toFixed(1)} of 5` : key === 'energy' ? `${v.toFixed(1)} of 5` : key === 'phone' ? dur(v) : `${Math.round(v * 100)}% of days`)
const outcomeName = (key, names = {}) => (key === 'mood' ? 'your logged mood averaged' : key === 'energy' ? 'your logged energy averaged' : key === 'phone' ? 'your phone time averaged' : `${names[key] || 'that'} was logged on`)
export function theoryText(t, g = t, names = {}) {
  const d = driverOf(t.driver), side = (s) => s.replace('{t}', d.fmt ? d.fmt(t.cut) : '')
  const name = t.outcomeName || names[t.outcome]
  return `On ${t.lag ? 'the day after' : 'days when'} ${side(d.yes)}, ${outcomeName(t.outcome, { [t.outcome]: name })} ${amount(t.outcome, g.with)}. When ${side(d.no)}, ${amount(t.outcome, g.without)}.`
}

// ── 3. The test ───────────────────────────────────────────────
// `ledger` is what the account keeps: { [id]: theory }. A verdict is given
// once, the first time there are enough new days, and is never revised.
export function reviewTheories(ledger = {}, table, { today, feedback = {} } = {}) {
  const next = {}
  let changed = false
  for (const [id, t] of Object.entries(ledger || {})) {
    if (!driverOf(t?.driver)) { changed = true; continue }
    next[id] = t
    if (t.verdict) continue
    const g = gapOf(pairsFor(table, t, { after: t.foundOn, before: today }))
    if (!g || g.nWith < RULES.testSide || g.nWithout < RULES.testSide) continue
    const held = Math.sign(g.gap) === Math.sign(t.gap) && Math.abs(g.gap) >= Math.abs(t.gap) / 2
    next[id] = { ...t, verdict: held ? 'held' : 'dropped', checkedOn: today, check: g }
    changed = true
  }
  let open = Object.values(next).filter(t => !t.verdict && feedback[t.id] !== 'no').length
  const found = findTheories(table, { today, skip: next })
  // One theory for a pair, whichever day it is about, and at most two that
  // start from the same thing, so one busy subject can't crowd out the rest.
  const pairs = new Set(Object.values(next).map(t => t.driver + '>' + t.outcome))
  const perDriver = (d) => Object.values(next).filter(t => t.driver === d && !t.verdict).length
  for (const t of found) {
    if (open >= RULES.maxOpen) break
    if (pairs.has(t.driver + '>' + t.outcome) || perDriver(t.driver) >= 2) continue
    pairs.add(t.driver + '>' + t.outcome)
    const { p, big, steady, ...keep } = t
    // Written down on yesterday's days, so today is the first day of the test.
    next[t.id] = { ...keep, p: Math.round(p * 1000) / 1000, foundOn: shift(today, -1), outcomeName: table.names?.[t.outcome] || null }
    open++; changed = true
  }
  return { ledger: next, changed, tried: found.tried }
}
// How far a theory's test has got.
export function progress(t, table, today) {
  const g = gapOf(pairsFor(table, t, { after: t.foundOn, before: today })), ps = pairsFor(table, t, { after: t.foundOn, before: today })
  const a = g?.nWith ?? ps.filter(p => p.x === 1).length, b = g?.nWithout ?? ps.filter(p => p.x === 0).length
  return Math.max(0, RULES.testSide - a) + Math.max(0, RULES.testSide - b)
}

// ── 4. What is different lately ───────────────────────────────
// The last 7 finished days against the 4 weeks before them.
const WATCH = [
  { key: 'mood', min: 0.5, say: (a, b) => `Your logged mood averaged ${a.toFixed(1)} of 5 over the last 7 days. In the 4 weeks before, ${b.toFixed(1)}.` },
  { key: 'energy', min: 0.5, say: (a, b) => `Your logged energy averaged ${a.toFixed(1)} of 5 over the last 7 days. In the 4 weeks before, ${b.toFixed(1)}.` },
  { key: 'bed', min: 40, say: (a, b) => `Over the last 7 days your phone was last used around ${clock(a)} at night. In the 4 weeks before, around ${clock(b)}.` },
  { key: 'wake', min: 40, say: (a, b) => `Over the last 7 days you first used your phone around ${clock(a)}. In the 4 weeks before, around ${clock(b)}.` },
  { key: 'phone', min: 60, say: (a, b) => `Over the last 7 days you averaged ${dur(a)} a day on your phone. In the 4 weeks before, ${dur(b)}.` },
  { key: 'work', min: 90, say: (a, b) => `Over the last 7 days you averaged ${dur(a)} a day at work. In the 4 weeks before, ${dur(b)}.` },
]
export function changes(table, { today }) {
  const from = shift(today, -7), back = shift(today, -35), out = []
  for (const w of WATCH) {
    const now = table.filter(r => r.date >= from && r.date < today).map(r => r[w.key]).filter(has)
    const was = table.filter(r => r.date >= back && r.date < from).map(r => r[w.key]).filter(has)
    if (now.length < 4 || was.length < 8) continue
    const a = mean(now), b = mean(was), sd = Math.sqrt(mean(was.map(v => (v - b) ** 2))) || 1e-6
    if (Math.abs(a - b) < w.min || Math.abs(a - b) / sd < 0.7) continue
    out.push({ key: w.key, now: a, before: b, size: Math.abs(a - b) / sd, text: w.say(a, b), n: now.length })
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
    if (r.saidDays >= 3 && r.didDays === 0) r.gap = `You wrote about this on ${plural(r.saidDays, 'day')}. Nothing you logged or ticked off matched it, though it may have happened without being logged.`
    else if (r.didDays >= 5 && r.didDays >= most / 2 && r.saidDays === 0 && mine.length >= 10) r.gap = `You did this on ${plural(r.didDays, 'day')} and didn’t mention it in anything you wrote.`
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
export function selfStatements(texts, { hidden = {} } = {}) {
  const groups = SELF.map(g => ({ id: g.id, name: g.name, lines: [] })), seen = new Set()
  for (const x of texts || []) for (const raw of x.text.split(/(?<=[.!?])\s+|\n+/)) {
    const line = raw.trim(), words = line.split(/\s+/).length, id = 'said:' + line.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)
    if (words < 3 || words > 40 || seen.has(id) || hidden[id] === 'no') continue
    const i = SELF.findIndex(g => g.re.test(line))
    if (i < 0) continue
    seen.add(id); groups[i].lines.push({ id, text: line, at: x.at, from: x.from })
  }
  return groups.filter(g => g.lines.length)
}

// ── What came between a low mood and a better one ─────────────
// Each low mood is followed to the next mood within 16 hours. For anything
// recorded in between, how often did the mood come up by 1 or more, against
// the lows without it?
export function whatHelped({ checkins = [], journal = [], timeLogs = [], plays = [], placeStops = [] } = {}) {
  const pts = moodPoints({ checkins, journal }), lows = []
  for (let i = 0; i < pts.length - 1; i++) if (pts[i].v <= 2.5) {
    const next = pts.slice(i + 1).find(p => p.at - pts[i].at >= 30 * MIN)
    if (next && next.at - pts[i].at <= 16 * HOUR) lows.push({ s: pts[i].at, e: next.at, rose: next.v - pts[i].v >= 1 })
  }
  const spans = new Map()
  const add = (name, s, e, from) => { if (!has(s)) return; const f = spans.get(name) || { list: [], from: Infinity }; f.list.push([s, has(e) ? e : s]); f.from = Math.min(f.from, from ?? s); spans.set(name, f) }
  const logStart = (t) => (has(t.startMs) ? t.startMs : Date.parse(t.createdAt) - (t.mins || 0) * MIN)
  const logsFrom = Math.min(...(timeLogs || []).map(logStart).filter(Number.isFinite))
  for (const t of timeLogs || []) if (MOVE.test(String(t?.title || t?.what || ''))) add('Exercise', logStart(t), has(t.endMs) ? t.endMs : Date.parse(t.createdAt), logsFrom)
  for (const p of plays || []) add('Music', p?.at, p?.at)
  for (const j of journal || []) add('Writing in your thought journal', has(j?.at) ? j.at : Date.parse(j?.at))
  const stopsFrom = Math.min(...(placeStops || []).map(s => s?.start).filter(has))
  for (const s of placeStops || []) if (s?.name && s.name !== 'Somewhere else') add(`Going to ${String(s.name).split(',')[0]}`, s.start, s.start, stopsFrom)
  for (const l of lows) if (dayKey(l.s) !== dayKey(l.e)) add('A night in between', l.s + 1, l.s + 1, 0)
  const out = []
  for (const [name, f] of spans) {
    const seen = lows.filter(l => l.s >= f.from), yes = seen.filter(l => f.list.some(([s]) => s > l.s && s < l.e)), no = seen.filter(l => !yes.includes(l))
    if (yes.length < 3 || no.length < 3) continue
    const a = yes.filter(l => l.rose).length, b = no.filter(l => l.rose).length
    if (a / yes.length - b / no.length < 0.2) continue
    out.push({ name, rose: a, of: yes.length, otherRose: b, otherOf: no.length, text: `${name}: your next mood was at least 1 point higher after ${a} of ${yes.length} low moods. Without it, ${b} of ${no.length}.` })
  }
  return { lows: lows.length, rows: out.sort((x, y) => (y.rose / y.of - y.otherRose / y.otherOf) - (x.rose / x.of - x.otherRose / x.otherOf)).slice(0, 5) }
}

// ── The one thing worth saying first ──────────────────────────
// A change this week joined to a theory about it says the most; then a theory
// that held up; then a change alone; then a gap between words and time.
export function leadOf({ changed = [], theories = [], values = null, feedback = {} }) {
  const usable = theories.filter(t => t.verdict !== 'dropped' && feedback[t.id] !== 'no').sort((a, b) => (b.verdict === 'held') - (a.verdict === 'held'))
  for (const c of changed) {
    const t = usable.find(x => x.driver === c.key && x.cut != null && (c.now > x.cut) !== (c.before > x.cut))
    if (t) return { kind: 'joined', title: 'Something changed, and it has mattered before', lines: [c.text, theoryText(t)], sure: t.verdict === 'held' ? 'held up' : t.strength, theory: t.id }
  }
  const held = usable.find(t => t.verdict === 'held')
  if (held) return { kind: 'held', title: 'A theory that held up', lines: [theoryText(held, held.check)], sure: 'held up', theory: held.id }
  if (changed.length) return { kind: 'change', title: 'Different this week', lines: changed.slice(0, 2).map(c => c.text), sure: '' }
  if (usable.length) return { kind: 'theory', title: 'A theory it is testing', lines: [theoryText(usable[0])], sure: usable[0].strength, theory: usable[0].id }
  const gap = values?.rows.find(r => r.gap)
  if (gap) return { kind: 'gap', title: gap.name, lines: [gap.gap], sure: '' }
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
  const review = reviewTheories(ledger, table, { today, feedback })
  const theories = Object.values(review.ledger).map(t => ({ ...t, text: theoryText(t), checkText: t.check ? theoryText(t, t.check) : '', need: t.verdict ? 0 : progress(t, table, today) }))
  const texts = writings({ journal: input.journal, checkins: input.checkins, episodes: input.episodes, dayNotes: data.dayNotes, thoughts })
  const values = valuesPortrait(texts, entries, { from, to: today })
  const changed = changes(table, { today })
  const body = health ? [...health.physical, ...health.mental].filter(c => !c.good).slice(0, 5).map(c => ({ id: c.id, name: c.name, text: `Logged ${plural(c.times, 'time')} on ${plural(c.days, 'day')}${c.usual ? `, mostly in the ${c.usual}` : ''}.`, with: c.with.map(w => w.line) })) : []
  return {
    ledger: review.ledger, ledgerChanged: review.changed, tried: review.tried, theories,
    lead: leadOf({ changed, theories, values, feedback }), changes: changed, values,
    said: selfStatements(texts, { hidden: feedback }), helped: whatHelped(input),
    mood: health?.mood || null, body, days: table.filter(r => has(r.mood) || has(r.phone)).length,
  }
}
