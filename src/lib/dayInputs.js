// Records Bloom already keeps, as one number for each day, for lib/scientist.js to
// set beside mood, energy and the rest. Vivian (2026-12-27): "Look at all the information inputs",
// and (2026-12-28): "OFF THE TOP OF MY HEAD MEANS YOUR MISSING A TON."
//
// So this is the one place a record becomes a column of the day table. Every record
// Bloom keeps is listed in lib/records.js with the column it feeds, or why it is left
// out; tests/records.test.mjs fails when one is saved somewhere and not listed.
//
//   conditionDays({ episodes, effects, checkins })      { sore, well, each, names, looks }: 1 a day with a hard one / a good one, 0 a day you logged without.
//                                                       "good is as informative as bad" (Vivian, 2026-12-27)
//   levelDays({ episodes, effects })                    { each, names, looks }: the day's average 1–10 of a neutral one, only on days it was rated
//   awayMinutes(stops, home)                            minutes away from home, 8 AM to 10 PM
//   bookedMinutes(commitments)                          minutes booked at a set time, besides what repeats
//   playCounts(plays)                                   songs a day; a day with none isn't known, not quiet
//   tuneDays({ songFeels, choices })                    { stars, each, names }: how the music you rated felt (lib/songFeel.js)
//   tagDays({ plays, tags })                            songs you tagged manic, depressive, mixed or apathetic, on or not
//   phaseDays(phases)                                   the days you named yourself, one column a state
//   stepOverDays(runs)                                  how long timed steps took, as a share of their plan
//   focusDays(runs)                                     { focus, pauses }: minutes worked in Focus, and pauses
//   appMinutes(sessions, app)                           minutes in one app (Bloom itself)
//   foodDays(entries)                                   { kcal, caffeine, sugar } recorded in the food log
//   spentDays({ entries, folders })                     money out, from Records
//   offDays({ recurring, vacations, exceptions, … })    { off, remote }: working days you were off, or remote
//   moveDays(stops, { modeOf })                         { onway, walk }: minutes between places, and on foot
//   studyMinutes(studyTimes)                            timed study sessions
//   goalMinutes({ entries, goals })                     minutes on each goal
//   moonDays(from, to)                                  how full the moon was, each evening
//   nightFixes(fixes)                                   { bed, wake } your own times for a night (lib/sleep.js)
//   INPUTS, inputOf(key), inputColumns(input)           the registry, and every column above at once
//
// A day that can't be told is left out, never counted as 0. Numbers here say what was
// RECORDED: "you recorded more caffeine" never means you had more. Pure: tests/dayInputs.test.mjs.
import { isGoodState, isNeutral, strengthsOf } from './wellness.js'
import { isHomeStop } from './homeSpot.js'
import { feelMeta } from './songFeel.js'
import { trackKey, musicByDay, songSigns, SONG_STATES } from './music.js'
import { nutritionOf } from './foodIntake.js'
import { fmtMoney } from './trackers.js'
import { workRows, isRemoteLabel } from './timeOff.js'
import { occKey, recurringActiveOn } from './occurrences.js'
import { matchGoal } from './compass.js'
import { fixedNight } from './sleep.js'
import { Illumination, MakeTime } from 'astronomy-engine'

const HOUR = 3600000, LONG = 20 * HOUR
const keyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const midnight = (key) => new Date(key + 'T00:00:00').getTime()
// The clock's next midnight, not 24 hours on: the day the clocks go back has 25,
// and walking a session on by 24 never got past its last hour.
const nextMidnight = (key) => { const d = new Date(midnight(key)); d.setDate(d.getDate() + 1); return d.getTime() }

export function conditionDays({ episodes = [], effects = [], checkins = [], now = Date.now() } = {}) {
  const fx = new Map((effects || []).map(f => [f.id, f])), out = { sore: {}, well: {}, each: {}, names: {}, looks: {} }, ids = new Map(), known = (k) => { out.sore[k] ??= 0; out.well[k] ??= 0 }
  for (const c of checkins || []) { const t = Date.parse(c?.ts); if (Number.isFinite(t)) known(keyOf(t)) }
  for (const e of episodes || []) {
    const f = fx.get(e?.effectId), s = Date.parse(e?.start)
    if (!f || !Number.isFinite(s)) continue
    if (isNeutral(f)) { known(keyOf(s)); continue }   // how much of it there was is levelDays
    const kind = isGoodState(f) ? 'well' : f.kind !== 'mental' ? 'sore' : null
    // Past 16 hours it was most likely left on, as in strata (lib/scientist.js).
    const end = Math.max(s, Math.min(e.end ? Date.parse(e.end) || s : now, s + 16 * HOUR))
    for (const k of [keyOf(s), keyOf(end)]) {
      known(k); if (kind) out[kind][k] = 1
      // Each by itself too. Two with the same name are one.
      const name = String(f.name || '').trim().toLowerCase(), id = ids.get(name) || ids.set(name, f.id).get(name)
      ;(out.each[id] ??= {})[k] = 1; out.names[id] = f.name; out.looks[id] = { kind: 'symptom', icon: f.icon || 'pulse', color: f.color || '#B5838D' }
    }
  }
  return out
}

// A neutral condition, like attractiveness: that it was logged says nothing, what it
// was rated does. Two with the same name are one. A day it wasn't rated is unknown.
export function levelDays({ episodes = [], effects = [] } = {}) {
  const fx = new Map((effects || []).filter(isNeutral).map(f => [f.id, f])), ids = new Map(), all = {}, out = { each: {}, names: {}, looks: {} }
  for (const e of episodes || []) {
    const f = fx.get(e?.effectId); if (!f) continue
    const name = String(f.name || '').trim().toLowerCase(), id = ids.get(name) || ids.set(name, f.id).get(name)
    for (const r of e.ratings?.length ? e.ratings : strengthsOf(e).map(n => ({ at: e.start, n }))) {
      const t = Date.parse(r.at), n = Number(r.n); if (!Number.isFinite(t) || !(n > 0)) continue
      ;((all[id] ??= {})[keyOf(t)] ??= []).push(n); out.names[id] = String(f.name).trim(); out.looks[id] = { kind: 'symptom', icon: f.icon || 'pulse', color: f.color || '#B5838D' }
    }
  }
  for (const [id, days] of Object.entries(all)) out.each[id] = Object.fromEntries(Object.entries(days).map(([k, l]) => [k, l.reduce((a, b) => a + b, 0) / l.length]))
  return out
}

const total = (spans) => { let sum = 0, end = -Infinity; for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) { const s = Math.max(a, end); if (b > s) { sum += b - s; end = b } } return sum }
export function awayMinutes(stops = [], home = null, { now = Date.now() } = {}) {
  const by = new Map(), out = {}
  if (!home && !(stops || []).some(s => isHomeStop(s, null))) return out
  for (const s of stops || []) {
    if (!Number.isFinite(s?.start)) continue
    const end = Number.isFinite(s.end) ? s.end : now, at = !s.trip && isHomeStop(s, home)
    // A very long stop may be a phone gone quiet: it only counts at home, on days the phone checked in.
    const sure = end - s.start < LONG ? null : at ? new Set(s.days || []) : new Set()
    for (let a = s.start; a < end;) {
      const k = keyOf(a), d = new Date(midnight(k)); d.setDate(d.getDate() + 1)
      const from = new Date(k + 'T08:00:00').getTime(), to = new Date(k + 'T22:00:00').getTime(), x = Math.max(a, from), y = Math.min(end, d.getTime(), to)
      if (y > x && (!sure || sure.has(k))) { const v = by.get(k) || { all: [], away: [], len: to - from }; v.all.push([x, y]); if (!at) v.away.push([x, y]); by.set(k, v) }
      a = d.getTime()
    }
  }
  for (const [k, v] of by) if (k < keyOf(now) && total(v.all) >= .8 * v.len) out[k] = Math.round(total(v.away) / 60000)
  return out
}

const RESTING = /\b(sleep|bedtime|wind down)\b/i
// What repeats is left out: it fills most days the same, so it can't tell one from another.
export function bookedMinutes(commitments = []) {
  const by = {}, out = {}
  for (const c of commitments || []) {
    const n = Math.min(720, Number(c?.durationMins) || 0), start = Date.parse(`${c?.date}T${String(c?.time || '').slice(0, 5)}`), made = Date.parse(c?.createdAt || '') || Number(c?.createdAt) || 0
    // Not a place the phone noted, nor something put in once it had happened: neither was booked.
    if (!n || !Number.isFinite(start) || String(c.id).startsWith('c-pl-') || made > start || RESTING.test(String(c.title || c.text || ''))) continue
    ;(by[c.date] = by[c.date] || []).push([start, Math.min(start + n * 60000, midnight(c.date) + 24 * HOUR)])
  }
  // What's inside something else, or beside it, is the same hour once.
  for (const [d, spans] of Object.entries(by)) out[d] = Math.round(total(spans) / 60000)
  return out
}

export function playCounts(plays = []) {
  const out = {}
  for (const p of plays || []) if (Number.isFinite(p?.at)) out[keyOf(p.at)] = (out[keyOf(p.at)] || 0) + 1
  return out
}

// ── The rest of what Bloom keeps ──────────────────────────────
const MIN = 60000
const dur = (mins) => { const m = Math.round(mins); return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h` }
const short = (v) => String(Math.round(v * 10) / 10)
const pct0 = (v) => `${Math.round(v * 100)}%`
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const sum = (m, k, v) => { m[k] = (m[k] || 0) + v }
const known = (m, k) => { m[k] ??= 0 }
const eachDay = (from, to, f) => { for (let d = midnight(from); d <= midnight(to); d += 86400000) f(keyOf(d + 12 * 3600000)) }

// How the music you rated felt (lib/songFeel.js): your stars, and each effect you
// picked, on the days you rated anything. 0 is a day you rated music without it.
export function tuneDays({ songFeels = [], choices = [] } = {}) {
  const stars = {}, n = {}, each = {}, names = {}, out = { stars: {}, each, names }
  for (const f of songFeels || []) {
    if (!Number.isFinite(f?.at)) continue
    const k = keyOf(f.at)
    for (const id of f.feels || []) { const m = feelMeta(id, choices); if (!m) continue; ;(each[id] ??= {})[k] = 1; names[id] = m.label }
    if (f.stars >= 1) { sum(stars, k, f.stars); sum(n, k, 1) }
    for (const id of Object.keys(each)) known(each[id], k)
  }
  for (const id of Object.keys(each)) for (const f of songFeels || []) if (Number.isFinite(f?.at)) known(each[id], keyOf(f.at))
  for (const k of Object.keys(stars)) out.stars[k] = stars[k] / n[k]
  return out
}

// Songs you tagged a state (lib/music.js SONG_STATES): 1 a day one was on, 0 a day
// with music and none of them. Nothing without tags.
export function tagDays({ plays = [], tags = {} } = {}) {
  const out = {}
  if (!Object.keys(tags || {}).length) return out
  const days = musicByDay(plays)
  for (const [k, day] of Object.entries(days)) { const signs = songSigns(day, tags); for (const s of SONG_STATES) (out[s] ??= {})[k] = signs[s] > 0 ? 1 : 0 }
  return out
}

// The days you named yourself (lib/phase.js `self`): one column a state, 1 on the
// days you called it that, 0 on days you called it something else.
export function phaseDays(phases = {}) {
  const out = {}, states = [...new Set(Object.values(phases || {}).filter(Boolean))]
  for (const [date, s] of Object.entries(phases || {})) if (s) for (const st of states) (out[st] ??= {})[date] = s === st ? 1 : 0
  return out
}

// How long your timed steps took beside their plan, as a percent: 150 is half as
// long again. Steps inside a step are already in their step's time (lib/stepTimer.js).
export function stepOverDays(runs = []) {
  const took = {}, planned = {}, out = {}
  for (const r of runs || []) if (r?.day && !r.parent && r.ms > 0 && r.planMs > 0) { sum(took, r.day, r.ms); sum(planned, r.day, r.planMs) }
  for (const k of Object.keys(took)) out[k] = Math.round(100 * took[k] / planned[k])
  return out
}

// Minutes worked in Focus, without the pauses, and how many pauses (lib/focusBreaks.js).
export function focusDays(runs = {}) {
  const focus = {}, pauses = {}
  for (const r of Object.values(runs || {})) {
    if (!Number.isFinite(r?.startedAt) || !Number.isFinite(r?.endedAt) || r.endedAt <= r.startedAt) continue
    const k = keyOf(r.startedAt), paused = (r.pauses || []).reduce((a, p) => a + Math.max(0, (p.to || 0) - (p.from || 0)), 0)
    sum(focus, k, Math.max(0, Math.round((r.endedAt - r.startedAt - paused) / MIN))); sum(pauses, k, (r.pauses || []).length)
  }
  return { focus, pauses }
}

// Minutes in one app, on the days the phone reported anything (lib/usage.js sessions).
export function appMinutes(sessions = [], app = 'Bloom') {
  const out = {}
  for (const s of sessions || []) {
    if (!Number.isFinite(s?.s) || !Number.isFinite(s?.e)) continue
    for (let a = s.s; a < s.e;) { const k = keyOf(a), end = Math.min(s.e, nextMidnight(k)); known(out, k); if (s.app === app) sum(out, k, (end - a) / MIN); a = end }
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k])
  return out
}

// What the food log recorded (lib/foodIntake.js): calories (the middle of the
// estimate), caffeine and added sugar, for the part you said you had. Only days
// with something eaten and estimated; on those, a nutrient not listed is 0 recorded.
const SHARE = { most: 0.75, half: 0.5, little: 0.25 }
export function foodDays(entries = []) {
  const kcal = {}, caffeine = {}, sugar = {}
  for (const r of Object.values(entries || {})) {
    const n = nutritionOf(r?.nutrition)
    if (!n || !Number.isFinite(r.eatenAt)) continue
    const k = keyOf(r.eatenAt), part = SHARE[r.amount] || 1
    sum(kcal, k, part * (n.kcal[0] + n.kcal[1]) / 2); known(caffeine, k); known(sugar, k)
    if (n.caffeine) sum(caffeine, k, part * n.caffeine)
    if (n.sugar) sum(sugar, k, part * n.sugar)
  }
  const round = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.round(v)]))
  return { kcal: round(kcal), caffeine: round(caffeine), sugar: round(sugar) }
}

// Money out, from Records (lib/trackers.js): the day's expenses, 0 on a day you
// only recorded something else there.
export function spentDays({ entries = [], folders = [] } = {}) {
  const kind = new Map((folders || []).flatMap(f => (f?.categories || []).map(c => [c.id, c.kind]))), out = {}
  for (const e of entries || []) {
    if (!e?.date || !Number.isFinite(Number(e.amount))) continue
    known(out, e.date); if (kind.get(e.categoryId) === 'expense') sum(out, e.date, Math.abs(Number(e.amount)))
  }
  return out
}

// Working days you were off, or remote: what you said (vacations, lib/timeOff.js),
// or every Work that day skipped. 0 on a working day Work was due. Weekends and days
// with no Work due are left out.
export function offDays({ recurring = [], vacations = [], exceptions = {}, from, to } = {}) {
  const off = {}, remote = {}, { works } = workRows(recurring)
  if (!works.length || !from || !to) return { off, remote }
  eachDay(from, to, (date) => {
    if ([0, 6].includes(new Date(date + 'T12:00:00').getDay())) return
    const due = works.filter(t => recurringActiveOn(t, date))
    if (!due.length) return
    const said = (vacations || []).find(v => v?.startDate && v?.endDate && v.startDate <= date && date <= v.endDate)
    const mode = said ? (isRemoteLabel(said.label) ? 'remote' : 'off') : due.every(t => exceptions?.[occKey(t.id, date)] === true) ? 'off' : ''
    off[date] = mode === 'off' ? 1 : 0; remote[date] = mode === 'remote' ? 1 : 0
  })
  return { off, remote }
}

// Minutes on the move between places, and on foot, from the trips the phone
// recorded (lib/placeStamps.js). A trip over 4 hours is a phone gone quiet.
// 0 on a day the phone reported places and no trip.
export function moveDays(stops = [], { modeOf = null, now = Date.now() } = {}) {
  const onway = {}, walk = {}
  for (const s of stops || []) {
    if (!Number.isFinite(s?.start)) continue
    const end = Math.min(Number.isFinite(s.end) ? s.end : now, now), k = keyOf(s.start)
    known(onway, k); if (modeOf) known(walk, k)
    if (!s.trip || end - s.start > 4 * 3600000) continue
    const mins = (end - s.start) / MIN
    sum(onway, k, mins); if (modeOf && modeOf(s) === 'walk') sum(walk, k, mins)
  }
  const round = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.round(v)]))
  return { onway: round(onway), walk: modeOf ? round(walk) : {} }
}

// Timed study sessions (study_times, lib/stepTimer.js putStudyTime): minutes a day.
export function studyMinutes(studyTimes = {}) {
  const out = {}
  for (const [k, list] of Object.entries(studyTimes || {})) { const m = (Array.isArray(list) ? list : []).reduce((a, e) => a + (Number(e?.mins) || 0), 0); if (m > 0) out[k] = m }
  return out
}

// Minutes on each goal (lib/compass.js matchGoal), 0 on a day you logged time on other things.
export function goalMinutes({ entries = [], goals = [] } = {}) {
  const out = {}, names = {}
  if (!(goals || []).length) return { each: out, names }
  for (const e of entries || []) {
    if (!e?.date || !(Number(e.mins) >= 0)) continue
    const id = e.goal || matchGoal({ ...e, cat: '' }, goals), g = (goals || []).find(x => x.id === id)
    for (const x of goals) { known(out[x.id] ??= {}, e.date); names[x.id] = x.name }
    if (g) sum(out[g.id], e.date, Number(e.mins))
  }
  return { each: out, names }
}

// How full the moon was at 9 PM each day, as a percent (astronomy-engine).
export function moonDays(from, to) {
  const out = {}
  if (!from || !to) return out
  eachDay(from, to, (date) => { out[date] = Math.round(100 * Illumination('Moon', MakeTime(new Date(date + 'T21:00:00'))).phase_fraction) })
  return out
}

// Your own times for a night (lib/sleep.js fixedNight): bed as minutes from that
// day's midnight, wake on the morning after as minutes from its midnight. Only what
// you set; a time Bloom only saw stays as it was seen.
export function nightFixes(fixes = {}) {
  const bed = {}, wake = {}
  for (const [date, fix] of Object.entries(fixes || {})) {
    const n = fixedNight(date, fix, null)
    if (!n) continue
    if (n.bedSrc === 'you' && Number.isFinite(n.bedMs)) bed[date] = Math.round((n.bedMs - midnight(date)) / MIN)
    if (n.wakeSrc === 'you' && Number.isFinite(n.wakeMs)) { const k = keyOf(n.wakeMs); wake[k] = Math.round((n.wakeMs - midnight(k)) / MIN) }
  }
  return { bed, wake }
}

// ── The registry ──────────────────────────────────────────────
// Every column the functions above make, with the words a theory about it uses
// (`did` for one day, `do` as a habit, `other` for the days compared) and, when a
// day can end up that way, `out`. `each` keys end in ":" and take the thing's name.
// `twice` names columns read from the same record, which are never compared.
export const INPUTS = [
  { key: 'stars', area: 'mind', cut: true, lags: [0, 1], fmt: v => `${short(v)} stars`, did: 'you rated the music you heard above {t}', do: 'you rate the music you hear above {t}', other: 'days you rated it {t} or lower',
    out: { min: 0.4, up: 'you tend to rate your music higher', down: 'you tend to rate your music lower', say: a => `you rated your music ${short(a)} stars on average`, vs: short }, twice: ['tune:', 'songs'] },
  { key: 'tune:', area: 'mind', logs: true, lags: [0], did: n => `you marked a song “${n}”`, do: n => `you mark a song “${n}”`, other: 'days you rated music and didn’t',
    out: { min: 0.25, up: n => `you tend to mark songs “${n}” more often`, down: n => `you tend to mark songs “${n}” less often`, say: (a, n) => `you marked a song “${n}” on ${pct0(a)} of the days you rated music`, vs: pct0 }, twice: ['stars', 'tune:', 'songs'] },
  { key: 'tag:', area: 'mind', lags: [0], music: true, did: n => `songs you tagged ${n} were on`, do: n => `songs you tagged ${n} are on`, other: 'days with other music',
    out: { min: 0.25, up: n => `songs you tagged ${n} tend to be on more`, down: n => `songs you tagged ${n} tend to be on less`, say: (a, n) => `songs you tagged ${n} were on ${pct0(a)} of days with music`, vs: pct0 }, twice: ['tag:', 'songs', 'genre:'] },
  { key: 'phase:', area: 'mind', logs: true, lags: [0], did: n => `you called the day ${n}`, do: n => `you call a day ${n}`, other: 'days you called something else', twice: ['phase:'] },
  { key: 'over', area: 'goals', cut: true, lags: [0, 1], fmt: v => `${Math.round(v)}%`, did: 'your timed steps took more than {t} of the time planned', do: 'your timed steps take more than {t} of the time planned', other: 'days they ran closer to plan',
    out: { min: 15, up: 'your timed steps tend to run longer than planned', down: 'your timed steps tend to run shorter than planned', say: a => `your timed steps took ${Math.round(a)}% of their planned time on average`, vs: v => `${Math.round(v)}%` } },
  { key: 'focus', area: 'goals', cut: true, lags: [0, 1], fmt: dur, did: 'you worked more than {t} in Focus', do: 'you work more than {t} in Focus', other: 'days with less',
    out: { min: 20, up: 'you tend to work longer in Focus', down: 'you tend to work less in Focus', say: a => `you worked ${dur(a)} in Focus on average`, vs: dur }, twice: ['pauses', 'done', 'studied'] },
  { key: 'pauses', area: 'goals', cut: true, lags: [0, 1], fmt: v => `${Math.floor(v)}`, did: 'you paused Focus more than {t} times', do: 'you pause Focus more than {t} times', other: 'days with fewer pauses',
    out: { min: 1, up: 'you tend to pause Focus more', down: 'you tend to pause Focus less', say: a => `you paused Focus ${short(a)} times on average`, vs: short }, twice: ['focus'] },
  { key: 'bloom', area: 'mind', cut: true, lags: [0, 1], fmt: dur, did: 'you had more than {t} in Bloom', do: 'you have more than {t} in Bloom', other: 'days with less',
    out: { min: 10, up: 'your time in Bloom tends to be longer', down: 'your time in Bloom tends to be shorter', say: a => `your time in Bloom averaged ${dur(a)}`, vs: dur }, twice: ['phone', 'done', 'wrote'] },
  { key: 'kcal', area: 'body', cut: true, lags: [0, 1], fmt: v => `${Math.round(v)} kcal`, did: 'you recorded more than {t} of food', do: 'you record more than {t} of food', other: 'days you recorded less',
    out: { min: 200, up: 'you tend to record more food', down: 'you tend to record less food', say: a => `you recorded about ${Math.round(a)} kcal on average`, vs: v => `${Math.round(v)} kcal` }, twice: ['caffeine', 'sugar', 'meal:'] },
  { key: 'caffeine', area: 'body', cut: true, lags: [0, 1], fmt: v => `${Math.round(v)} mg of caffeine`, did: 'you recorded more than {t}', do: 'you record more than {t}', other: 'days you recorded less',
    out: { min: 40, up: 'you tend to record more caffeine', down: 'you tend to record less caffeine', say: a => `you recorded ${Math.round(a)} mg of caffeine on average`, vs: v => `${Math.round(v)} mg` }, twice: ['kcal', 'sugar', 'meal:'] },
  { key: 'sugar', area: 'body', cut: true, lags: [0, 1], fmt: v => `${Math.round(v)} g of added sugar`, did: 'you recorded more than {t}', do: 'you record more than {t}', other: 'days you recorded less',
    out: { min: 10, up: 'you tend to record more added sugar', down: 'you tend to record less added sugar', say: a => `you recorded ${Math.round(a)} g of added sugar on average`, vs: v => `${Math.round(v)} g` }, twice: ['kcal', 'caffeine', 'meal:'] },
  { key: 'spent', area: 'goals', cut: true, lags: [0, 1], fmt: v => fmtMoney(v), did: 'you recorded spending more than {t}', do: 'you record spending more than {t}', other: 'days you recorded less',
    out: { min: 10, up: 'you tend to record more spending', down: 'you tend to record less spending', say: a => `you recorded ${fmtMoney(a)} of spending on average`, vs: v => fmtMoney(v) } },
  { key: 'off', area: 'goals', lags: [0, 1], did: 'it was a day off work', do: 'it’s a day off work', other: 'working days', twice: ['remote', 'work', 'away', 'at:'] },
  { key: 'remote', area: 'goals', lags: [0, 1], did: 'you worked remotely', do: 'you work remotely', other: 'days you went in', twice: ['off', 'work', 'away', 'at:'] },
  { key: 'onway', area: 'mind', cut: true, lags: [0, 1], fmt: dur, did: 'you were on the move more than {t}', do: 'you’re on the move more than {t}', other: 'days you moved around less',
    out: { min: 20, up: 'you tend to be on the move more', down: 'you tend to be on the move less', say: a => `you were on the move for ${dur(a)} on average`, vs: dur }, twice: ['walk', 'away', 'at:', 'work'] },
  { key: 'walk', area: 'body', cut: true, lags: [0, 1], fmt: dur, did: 'you walked more than {t} between places', do: 'you walk more than {t} between places', other: 'days you walked less',
    out: { min: 10, up: 'you tend to walk more between places', down: 'you tend to walk less between places', say: a => `you walked ${dur(a)} between places on average`, vs: dur }, twice: ['onway', 'away', 'moved'] },
  { key: 'studied', area: 'goals', cut: true, lags: [0, 1], fmt: dur, did: 'you logged more than {t} of timed study', do: 'you log more than {t} of timed study', other: 'days with less',
    out: { min: 20, up: 'you tend to log more timed study', down: 'you tend to log less timed study', say: a => `you logged ${dur(a)} of timed study on average`, vs: dur }, twice: ['focus', 'done'] },
  { key: 'on:', area: 'goals', cut: true, lags: [0, 1], fmt: dur, did: n => `you spent more than {t} on ${n}`, do: n => `you spend more than {t} on ${n}`, other: 'days with less',
    out: { min: 20, up: n => `you tend to spend more time on ${n}`, down: n => `you tend to spend less time on ${n}`, say: (a, n) => `you spent ${dur(a)} on ${n} on average`, vs: dur }, twice: ['goal:', 'since:', 'task:', 'done', 'on:', 'focus', 'studied'] },
  { key: 'level:', area: 'mind', cut: true, lags: [0, 1], fmt: short, did: n => `you rated ${n.toLowerCase()} above {t}`, do: n => `you rate ${n.toLowerCase()} above {t}`, other: 'days you rated it {t} or lower',
    out: { min: 1, up: n => `you tend to rate ${n.toLowerCase()} higher`, down: n => `you tend to rate ${n.toLowerCase()} lower`, say: (a, n) => `you rated ${n.toLowerCase()} ${short(a)} out of 10 on average`, vs: short } },
  { key: 'moon', area: 'mind', cut: true, lags: [0], fmt: v => `${Math.round(v)}% full`, did: 'the moon was more than {t}', do: 'the moon is more than {t}', other: 'darker nights' },
]
const match = (i, key) => (i.key.endsWith(':') ? String(key).startsWith(i.key) : i.key === key)
export const inputOf = (key) => INPUTS.find(i => match(i, key)) || null
// The few words on a pattern's picture when one of these is the result: more of it,
// or less. A named one (a song effect, a goal) gets its name as she wrote it.
const SHORT = { stars: ['Rated music higher', 'Rated music lower'], 'tune:': n => [`“${n}” more often`, `“${n}” less often`], 'tag:': n => [`More ${n} songs`, `Fewer ${n} songs`],
  over: ['Steps ran longer', 'Steps ran shorter'], focus: ['More Focus time', 'Less Focus time'], pauses: ['More Focus pauses', 'Fewer Focus pauses'], bloom: ['More time in Bloom', 'Less time in Bloom'],
  kcal: ['More food logged', 'Less food logged'], caffeine: ['More caffeine', 'Less caffeine'], sugar: ['More added sugar', 'Less added sugar'], spent: ['More spending', 'Less spending'],
  onway: ['More time on the move', 'Less time on the move'], walk: ['More walking', 'Less walking'], studied: ['More timed study', 'Less timed study'], 'on:': n => [`More time on ${n}`, `Less time on ${n}`], 'level:': n => [`Higher ${n.toLowerCase()}`, `Lower ${n.toLowerCase()}`] }
export function inputLabel(key, name, up) {
  const i = inputOf(key), s = i?.out ? SHORT[i.key] : null; if (!s) return null
  const pair = typeof s === 'function' ? s(name || String(key).slice(i.key.length)) : s
  return pair[up ? 0 : 1]
}
const nameIn = (key) => String(key).slice(String(key).indexOf(':') + 1)
const fill = (w, n) => (typeof w === 'function' ? w(n) : w)
// A driver, as lib/scientist.js DRIVERS has them, with its name filled in.
export function inputDriver(key, name) {
  const i = inputOf(key); if (!i) return null
  const n = name || nameIn(key)
  return { key, cut: i.cut, lags: i.lags, fmt: i.fmt, logs: i.logs, did: fill(i.did, n), do: fill(i.do, n), other: fill(i.other, n), name }
}
// The words for a day ending up that way, or null when it can't.
export function inputOutcome(key, name) {
  const i = inputOf(key); if (!i?.out) return null
  const n = name || nameIn(key), o = i.out
  return { up: fill(o.up, n), down: fill(o.down, n), say: (a) => o.say(a, n), vs: o.vs }
}
// Two columns read from the same record, so one is partly the other.
export const inputTwice = (a, b) => { const i = inputOf(a); return !!i && (i.twice || []).some(t => (t.endsWith(':') ? String(b).startsWith(t) : t === b)) }
export const isMusicInput = (key) => !!inputOf(key)?.music

// Every column at once: { keys, cols: { key: { date: value } }, names }. A yes-or-no
// column is kept with `minSide` days on each side, a number with `minSide` days above 0
// and twice that known, so the bar for a fluke doesn't rise for nothing. `keep` stays.
export const MOST = { 'tune:': 6, 'tag:': 4, 'phase:': 4, 'on:': 6, 'level:': 4 }
export function inputColumns(input = {}, { minSide = 5 } = {}) {
  const { today, days = 365, keep = [], now = Date.now() } = input, from = today ? keyOf(midnight(today) - (days - 1) * 86400000) : null
  const cols = {}, names = {}
  const put = (key, map, name) => { if (map && Object.keys(map).length) { cols[key] = map; if (name) names[key] = name } }
  const tunes = tuneDays({ songFeels: input.songFeels, choices: input.feelChoices })
  put('stars', tunes.stars); for (const [id, m] of Object.entries(tunes.each)) put('tune:' + id, m, tunes.names[id])
  for (const [s, m] of Object.entries(tagDays({ plays: input.plays, tags: input.songTags }))) put('tag:' + s, m, s)
  for (const [s, m] of Object.entries(phaseDays(input.phases))) put('phase:' + s, m, s)
  put('over', stepOverDays(input.stepTimes?.runs || input.data?.stepTimes?.runs))
  const f = focusDays(input.focusRuns); put('focus', f.focus); put('pauses', f.pauses)
  put('bloom', appMinutes(input.sessions, 'Bloom'))
  const food = foodDays(input.foodLog || input.data?.foodLog); put('kcal', food.kcal); put('caffeine', food.caffeine); put('sugar', food.sugar)
  put('spent', spentDays({ entries: input.records, folders: input.folders }))
  const off = offDays({ recurring: input.data?.recurring, vacations: input.vacations, exceptions: input.data?.exceptions, from, to: today }); put('off', off.off); put('remote', off.remote)
  // How each stop was travelled can come as a list beside the stops (a function can't be sent to a worker).
  const modeOf = input.modeOf || (Array.isArray(input.modes) ? (stop) => input.modes[(input.placeStops || []).indexOf(stop)] ?? null : null)
  const move = moveDays(input.placeStops, { modeOf, now }); put('onway', move.onway); put('walk', move.walk)
  put('studied', studyMinutes(input.studyTimes))
  const g = goalMinutes({ entries: input.entries, goals: input.goals }); for (const [id, m] of Object.entries(g.each)) put('on:' + g.names[id], m, g.names[id])
  const lv = levelDays(input); for (const [id, m] of Object.entries(lv.each)) put('level:' + id, m, lv.names[id])
  put('moon', from ? moonDays(from, today) : null)
  const enough = (key) => {
    if (keep.includes(key)) return true
    const vals = Object.values(cols[key]), i = inputOf(key), yesno = !i?.cut
    if (yesno) return vals.filter(v => v === 1).length >= minSide && vals.filter(v => v === 0).length >= minSide
    return vals.length >= 2 * minSide && (key === 'moon' || vals.filter(v => v > 0).length >= minSide)
  }
  const keys = Object.keys(cols).filter(enough)
  // A family of named columns adds the ones with the most days, up to MOST each, so a
  // long list of names doesn't multiply what has to be tried. `keep` is never dropped.
  const known = (k) => { const yes = !inputOf(k)?.cut; return Object.values(cols[k]).filter(v => (yes ? v === 1 : v > 0)).length }
  for (const [fam, n] of Object.entries(MOST)) { const own = keys.filter(k => k.startsWith(fam) && !keep.includes(k)).sort((a, b) => known(b) - known(a)); for (const k of own.slice(n)) keys.splice(keys.indexOf(k), 1) }
  return { keys, cols: Object.fromEntries(keys.map(k => [k, cols[k]])), names: Object.fromEntries(keys.filter(k => names[k]).map(k => [k, names[k]])), looks: Object.fromEntries(keys.filter(k => k.startsWith('level:')).map(k => [k, lv.looks[k.slice(6)]])) }
}
