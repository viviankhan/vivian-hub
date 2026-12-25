// Everything recorded, as one list of episodes: what happened, when, planned
// against actual, how it turned out, how much, what it was for, who it was
// for, and how you rated things around it. Made fresh from the records each
// time and never saved, so the records stay the only truth.
//
//   { id, kind, what, date, at, planned: { at, mins } | null,
//     actual: { at, end, mins, from } | null,
//     status: 'done' | 'open' | 'skipped' | 'unknown' | 'assumed' | null,
//     qty: [{ n, unit, from }], value, parent, src: [record ids], sure: 'said' | 'seen',
//     purpose, unsure, who: [{ name, rel, role, from }]     lib/evidence/purpose.js
//     effect: { mood, energy, body } each { before, after, … } | null }
//
// status: 'assumed' was ticked by the clock, not by you. 'unknown' is a dose
// with no answer. Neither is ever counted as done or as missed.
//
// Pure: tests/evidence.test.mjs.
import { recurringOccurrencesForDate, withDetachedExceptions, splitTimePrefix } from '../occurrences.js'
import { energyOf } from '../energy.js'
import { dayKey } from '../study.js'
import { cleanTitle } from '../insights.js'
import { seriesOf } from '../stepTimer.js'
import { trackKey } from '../music.js'

// 17 weeks, and up to 4 more, so the first day counted moves every 4 weeks and not daily.
export const DAYS = 148
const MIN = 60000, HOUR = 60 * MIN
const has = (v) => v != null && v !== '' && Number.isFinite(Number(v))
export const shift = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return dayKey(d.getTime()) }
const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const clockAt = (date, hhmm) => { const t = Date.parse(`${date}T${hhmm}`); return Number.isFinite(t) ? t : null }
const ms = (v) => (Number.isFinite(v) ? v : Date.parse(v))
const DOSE = /(\d+(?:\.\d+)?)\s?(mg|mcg|µg|g|ml|iu|units?)\b/i

// The numbers you typed into a label's own fields ("Samples: 12"). Only a
// field that is a number has a unit: its name.
function amounts(values, fields) {
  return Object.entries(values || {}).flatMap(([id, v]) => { const f = fields.get(id); return f?.type === 'number' && has(v) ? [{ n: Number(v), unit: String(f.name || '').trim(), from: 'typed' }] : [] })
}

export function episodes(input) {
  const { today, now = Date.now(), days = DAYS, data = {}, log = [], timeLogs = [], stepTimes = {}, sessions = [], plays = [], nights = [], placeStops = [], events = [], labelMeta = {} } = input
  const from = shift(today, 1 - days), inRange = (k) => k >= from && k <= shift(today, 14), out = [], byKey = new Map()
  const comp = data.completions || {}, notes = data.dayNotes || {}, meds = data.medIds || {}
  const fields = new Map(Object.values(labelMeta || {}).flatMap(m => (m?.fields || []).map(f => [f.id, f])))
  const add = (e) => { const x = { at: null, planned: null, actual: null, status: null, qty: [], value: null, parent: null, src: [e.id], sure: 'said', ...e }; out.push(x); return x }

  // ── Tasks, with their steps underneath ──
  const timed = new Map()   // minutes timed on the steps of a task that day; steps inside a step are already in it
  for (const r of stepTimes?.runs || []) if (r && !r.parent && has(r.ms) && r.day) { const k = `${r.day}|${seriesOf(r.task)}`; timed.set(k, (timed.get(k) || 0) + r.ms / MIN) }
  const task = (t, date, key, done) => {
    const note = notes[`${date}_${t.id}`] || {}, planned = { at: t.time ? clockAt(date, t.time) : null, mins: t.durationMins || null }
    const start = ms(t.startedAt), end = ms(t.endedAt), step = timed.get(`${date}|${seriesOf(t.id)}`)
    const actual = Number.isFinite(start) && Number.isFinite(end) && end > start && end - start < 20 * HOUR ? { at: start, end, mins: (end - start) / MIN, from: 'phone location' } : step ? { at: null, end: null, mins: Math.round(step), from: 'timed' } : null
    const over = date < today || (date === today && planned.at != null && planned.at + (planned.mins || 0) * MIN < now)
    const status = done === true ? 'done' : note.skipped || note.notDone ? 'skipped' : done === undefined && t.auto && over ? 'assumed' : 'open'
    const e = add({ id: key, kind: 'task', what: t.title, date, at: planned.at, planned, actual, status, desc: t.desc, cats: t.cats, person: t.person, place: t.place, routine: !!t.repeats, qty: amounts(t.values, fields), goal: t.goal, series: t.series })
    byKey.set(key, e)
    for (const s of t.steps) if (s?.text) add({ id: `${key}~${s.id}`, kind: 'step', what: s.text, date, at: planned.at, status: s.done === true || comp[`${key}~${s.id}`] === true ? 'done' : 'open', parent: key })
    return e
  }
  // A dose is one medicine at one time. A task that lists several is several.
  const doses = (t, date, key, done) => {
    const note = notes[`${date}_${t.id}`] || {}, list = t.steps.filter(s => s?.text)
    for (const m of list.length ? list : [{ text: t.title }]) {
      const own = m.id ? comp[`${key}~${m.id}`] : undefined, tick = own ?? done, amount = DOSE.exec(m.text)
      const status = own === true ? 'done' : note.skipped || tick === false ? 'skipped' : tick === true ? 'done' : date < today ? 'unknown' : 'open'
      add({ id: m.id ? `${key}~${m.id}` : key, kind: 'dose', what: m.text.replace(DOSE, '').replace(/\s+/g, ' ').trim(), date, at: t.time ? clockAt(date, t.time) : null, status, src: [key], takenAt: note.takenAt || null,
        qty: amount ? [{ n: Number(amount[1]), unit: amount[2].toLowerCase(), from: 'the amount in its name' }] : [] })
    }
  }
  for (const c of data.commitments || []) {
    if (!c?.date || c.block || !inRange(c.date)) continue
    const done = comp[c.id] === true || c.done ? true : comp[c.id]
    const t = { id: c.id, title: cleanTitle(c.text), time: c.time, durationMins: c.durationMins, desc: c.description, cats: c.cats?.length ? c.cats : [c.cat].filter(Boolean), person: c.person, place: c.location?.name, steps: c.subtasks || [], values: c.recordValues, startedAt: c.startedAt, endedAt: c.endedAt, auto: c.autoComplete || c.routine, goal: c.goal, series: c.id && seriesOf(c.id) !== c.id ? seriesOf(c.id) : null, repeats: !!c.routine || String(c.id).startsWith('occ-') }
    ;(meds[c.id] || meds[seriesOf(c.id)] ? doses : task)(t, c.date, c.id, done)
  }
  const skips = withDetachedExceptions(data.exceptions, data.commitments), rows = (data.recurring || []).filter(r => r && !r.block), raw = new Map(rows.map(r => [r.id, r]))
  for (let k = from; k <= today; k = shift(k, 1)) for (const o of recurringOccurrencesForDate(rows, k, skips)) {
    const r = raw.get(o.id), key = `${k}_${o.id}`, tick = comp[key]
    ;(meds[o.id] ? doses : task)({ id: o.id, title: splitTimePrefix(o.title || o.text).title, time: o._time, durationMins: o._dur, desc: r.note || r.description, cats: r.cats?.length ? r.cats : [o.cat].filter(Boolean), person: r.person, place: r.location?.name, steps: o.subtasks, auto: o.autoComplete || o.routine, series: o.id, goal: r.goal, repeats: true }, k, key, tick)
  }
  // The log repeats each tick, so it only adds things whose task is gone.
  for (const l of log || []) {
    const k = l?.storageKey, date = l?.date || (l?.ts ? dayKey(Date.parse(l.ts)) : '')
    if (!date || !inRange(date) || String(k || '').includes('~')) continue
    const e = byKey.get(k)
    if (e) { e.src.push(l.id || `log:${k}`); if (e.status === 'done') e.tickedAt = Date.parse(l.ts) || null; continue }
    if (k && (meds[k] || meds[k.slice(11)] || raw.has(k.slice(11)) || (data.commitments || []).some(c => c.id === k))) continue   // a dose, a block, or unticked since
    byKey.set(k || `log:${l.id || l.ts}`, add({ id: k || `log:${l.id || l.ts}`, kind: 'task', what: cleanTitle(l.label), date, status: 'done', cats: [l.tag].filter(Boolean) }))
  }
  // Time you logged by hand: the length of a task ticked that day under the
  // same name, else something of its own.
  for (const t of timeLogs || []) {
    if (!t?.date || !(t.mins > 0) || !inRange(t.date)) continue
    const same = out.find(e => e.kind === 'task' && e.date === t.date && norm(e.what) === norm(t.title) && e.status !== 'skipped')
    if (same) { same.src.push(t.id); same.status = 'done'; if (!same.actual) same.actual = { at: null, end: null, mins: t.mins, from: 'logged' }; continue }
    const own = Number.isFinite(t.startMs)
    add({ id: t.id, kind: 'time', what: String(t.title || '').trim(), date: t.date, status: 'done', cats: [t.cat].filter(Boolean), at: own ? t.startMs : null, tickedAt: Date.parse(t.createdAt) || null,
      actual: { at: own ? t.startMs : null, end: own ? t.startMs + t.mins * MIN : null, mins: t.mins, from: 'logged' } })
  }

  // ── How you were ──
  for (const c of data.checkins || []) { const at = ms(c?.ts); if (Number.isFinite(at)) add({ id: c.id || `ci:${at}`, kind: 'rating', what: 'check-in', date: dayKey(at), at, value: { mood: has(c.moodFine ?? c.mood) ? Number(c.moodFine ?? c.mood) : null, energy: energyOf(c), body: Number(c.health) > 0 ? Number(c.health) : null, feelings: c.emotions || [] } }) }
  for (const j of data.journal || []) { const at = ms(j?.at); if (Number.isFinite(at)) { add({ id: j.id || `j:${at}`, kind: 'note', what: 'journal', date: dayKey(at), at, text: j.text || '' }); if (has(j.mood)) add({ id: `${j.id}:mood`, kind: 'rating', what: 'journal', date: dayKey(at), at, value: { mood: Number(j.mood), energy: null, body: null, feelings: [] } }) } }
  const fx = new Map((data.effects || []).map(f => [f.id, f]))
  for (const e of data.episodes || []) { const at = ms(e?.start); if (Number.isFinite(at)) add({ id: e.id, kind: 'symptom', what: fx.get(e.effectId)?.name || 'A condition', date: dayKey(at), at, value: Number(e.intensity) || null, actual: { at, end: e.end ? ms(e.end) : null, mins: e.end ? (ms(e.end) - at) / MIN : null, from: 'logged' } }) }
  // A night belongs to the day it ends on. Unless you gave the times, it is how
  // long the phone was quiet: the most sleep there can have been.
  for (const n of nights || []) if (n?.date && has(n.sleepMins)) add({ id: `night:${n.date}`, kind: 'night', what: 'night', date: shift(n.date, 1), at: n.bedMs, actual: { at: n.bedMs, end: n.wakeMs, mins: n.sleepMins, from: n.said ? 'said' : 'phone' }, sure: n.said ? 'said' : 'seen' })
  for (const f of data.foodLog || []) if (has(f?.eatenAt)) add({ id: f.id, kind: 'food', what: f.foodNameMissing ? '' : f.food, date: dayKey(f.eatenAt), at: f.eatenAt, slot: f.slot, qty: has(f.servings) ? [{ n: Number(f.servings), unit: 'servings', from: 'typed' }] : [], place: f.place || '' })

  // ── What your phone saw ──
  // The same app again within two minutes is one sitting, not another use.
  const last = new Map()
  for (const s of [...(sessions || [])].sort((a, b) => a.s - b.s)) {
    if (!s?.app || !(s.e > s.s)) continue
    const p = last.get(s.app)
    if (p && s.s - p.actual.end < 2 * MIN && dayKey(s.s) === p.date) { p.actual.end = Math.max(p.actual.end, s.e); p.actual.mins = (p.actual.end - p.at) / MIN; p.exact &&= !!s.exact; continue }
    last.set(s.app, add({ id: `app:${s.app}:${s.s}`, kind: 'app', what: s.app, date: dayKey(s.s), at: s.s, actual: { at: s.s, end: s.e, mins: (s.e - s.s) / MIN, from: 'phone' }, exact: !!s.exact, sure: 'seen' }))
  }
  for (const p of plays || []) if (has(p?.at)) add({ id: `play:${p.at}`, kind: 'play', what: p.track, by: p.artist, key: trackKey(p.artist, p.track), date: dayKey(p.at), at: p.at, sure: 'seen' })
  for (const s of placeStops || []) if (has(s?.start)) add({ id: `stop:${s.start}`, kind: 'place', what: String(s.name || '').split(',')[0].trim(), date: dayKey(s.start), at: s.start, actual: { at: s.start, end: has(s.end) ? s.end : null, mins: has(s.end) ? (s.end - s.start) / MIN : null, from: 'phone location' }, sure: 'seen' })
  // A calendar event was only ever planned: nothing says you went.
  for (const v of events || []) if (v?.date && inRange(v.date)) add({ id: `event:${v.id || v.date + v.title}`, kind: 'event', what: String(v.title || '').trim(), date: v.date, at: has(v.start) ? v.start : null, planned: { at: has(v.start) ? v.start : null, mins: has(v.start) && has(v.end) ? (v.end - v.start) / MIN : null }, sure: 'seen' })
  return withEffects(out.filter(e => e.date >= from))
}

// The ratings on either side of something with a known start and end: the last
// one up to 4 hours before it, and the first up to 3 hours after. It says what
// was rated then, not that one made the other.
const BEFORE = 4 * HOUR, AFTER = 3 * HOUR
export function withEffects(eps) {
  const ratings = eps.filter(e => e.kind === 'rating').sort((a, b) => a.at - b.at)
  return eps.map(e => {
    if (!['task', 'time'].includes(e.kind)) return e
    const { at, end } = e.actual || {}, effect = {}
    if (e.status === 'done' && has(at) && has(end)) for (const key of ['mood', 'energy', 'body']) {
      const b = ratings.filter(r => has(r.value[key]) && r.at <= at && at - r.at <= BEFORE).pop(), a = ratings.find(r => has(r.value[key]) && r.at >= end && r.at - end <= AFTER)
      if (a && b) effect[key] = { before: b.value[key], after: a.value[key], src: [b.id, a.id] }
    }
    return { ...e, effect: Object.keys(effect).length ? effect : null }
  })
}
