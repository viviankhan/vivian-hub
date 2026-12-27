// Everything recorded, as one list of episodes: what happened, when, planned
// against actual, how it turned out, how much, what it was for, who it was
// for, and how you rated things around it. Made fresh from the records each
// time and never saved, so the records stay the only truth.
//
//   { id, kind, what, date, at, planned: { at, mins } | null,
//     actual: { at, end, mins, from } | null,
//     role: container or action, and what says so           lib/evidence/tree.js
//     status: 'done' | 'open' | 'skipped' | 'unknown' | 'assumed' | null,
//     qty: [{ n, unit, from }], value, parent, src: [record ids], sure: 'said' | 'seen',
//     purpose, unsure, who: [{ name, rel, role, from }]     lib/evidence/purpose.js
//     effect: { mood, energy, body } each { before, after, … } | null }
//
// status: 'assumed' was ticked by the clock, not by you. 'unknown' is a dose
// with no answer. Neither is ever counted as done or as missed.
//
// Pure: tests/evidence.test.mjs.
import { recurringOccurrencesForDate, recurringActiveOn, withDetachedExceptions, splitTimePrefix } from '../occurrences.js'
import { energyOf } from '../energy.js'
import { dayKey } from '../study.js'
import { cleanTitle } from '../insights.js'
import { seriesOf } from '../stepTimer.js'
import { trackKey } from '../music.js'
import { doseRecords, doseReport, recordedDose, doseId, ownDoseSteps } from '../doseRecords.js'
import { stepOnDay } from '../stepList.js'
import { nestedWithLast } from '../nestedSteps.js'
import { missedBelow } from '../notDone.js'
import { nodesOf, roleOf } from './tree.js'
import { readText, unitOf } from './text.js'
import { isMove } from './move.js'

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
  const { today, now = Date.now(), days = DAYS, data = {}, log = [], timeLogs = [], stepTimes = {}, sessions = [], plays = [], nights = [], placeStops = [], events = [], studyTimes = {}, layouts = {}, genres = {}, goals = [], corrections = {}, labelMeta = {} } = input
  const from = shift(today, 1 - days), inRange = (k) => k >= from && k <= shift(today, 14), out = [], byKey = new Map()
  const comp = data.completions || {}, notes = data.dayNotes || {}, meds = data.medIds || {}
  const fields = new Map(Object.values(labelMeta || {}).flatMap(m => (m?.fields || []).map(f => [f.id, f])))
  const names = new Set([...goals.map(g => g.name), ...Object.values(labelMeta || {}).flatMap(m => [m?.name, m?.label]), ...(input.labels || []).map(l => l?.label || l?.name)].filter(Boolean).map(n => String(n).toLowerCase().trim()))
  const units = [...fields.values()].filter(f => f.type === 'number').map(f => f.name), effectNames = (data.effects || []).map(f => f.name).filter(Boolean), texts = [], problems = { odd: 0, conflicts: [] }
  const add = (e) => { const x = { at: null, planned: null, actual: null, status: null, qty: [], value: null, parent: null, src: [e.id], sure: 'said', ...e }; out.push(x); return x }

  // ── Tasks, with everything inside them ──
  const runs = (stepTimes?.runs || []).filter(r => r && has(r.ms) && r.day)
  // Each task's own steps-in-steps only: looking through everyone's for each task is slow.
  const family = new Map(); for (const [k, v] of Object.entries(nestedWithLast(stepTimes?.subs, comp) || {})) { const f = seriesOf(k); family.set(f, { ...family.get(f), [k]: v }) }
  const subsOf = (id) => family.get(seriesOf(id)) || {}
  const ran = new Map(); for (const r of runs) { const k = `${r.day}|${seriesOf(r.task)}`; ran.set(k, [...(ran.get(k) || []), r]) }
  const task = (t, date, key, done) => {
    const runs = ran.get(`${date}|${seriesOf(t.id)}`) || []
    const note = notes[`${date}_${t.id}`] || {}, planned = { at: t.time ? clockAt(date, t.time) : null, mins: (t.durationMins || 0) + (t.slots || []).reduce((n, x) => n + (Number(x?.durationMins) || 0), 0) || null }
    const { nodes, odd } = nodesOf(t, { date, key, subs: subsOf(t.id), comp, runs }); problems.odd += odd
    // Time on a step inside a step is already in that step's.
    const start = ms(t.startedAt), end = ms(t.endedAt), step = nodes.filter(n => n.depth === 1).reduce((n, x) => n + (x.mins || 0), 0) + runs.filter(r => r.day === date && !r.parent && !nodes.some(n => n.step === r.step)).reduce((n, r) => n + r.ms / MIN, 0)
    const long = end - start >= 20 * HOUR
    const actual = Number.isFinite(start) && Number.isFinite(end) && end > start && end - start < 14 * 24 * HOUR ? { at: start, end, mins: (end - start) / MIN, from: 'phone location', ...(long ? { multi: true } : {}) } : step ? { at: null, end: null, mins: Math.round(step), from: 'timed' } : null
    const over = date < today || (date === today && planned.at != null && planned.at + (planned.mins || 0) * MIN < now)
    const status = done === true ? 'done' : note.skipped || note.notDone ? 'skipped' : done === undefined && t.auto && over ? 'assumed' : 'open'
    const e = add({ id: key, kind: 'task', what: t.title, date, at: planned.at, planned, actual, status, role: roleOf({ what: t.title, block: false, kids: nodes.length }, names), desc: t.desc, cats: t.cats, person: t.person, place: t.place, routine: !!t.repeats, qty: amounts(t.values, fields), goal: t.goal, series: t.series, within: t.within || null })
    byKey.set(key, e)
    if (note.text) texts.push({ text: note.text, on: e, from: 'your note on it', id: `note:${date}_${t.id}`, done: status === 'done' })
    const down = new Set()   // steps you didn't get to: so are the ones in them (lib/notDone.js)
    for (const n of nodes) {
      // Under a ticked task, a step with no tick of its own has no answer.
      const own = notes[`${date}_${t.id}~${n.keys[0].slice(key.length + 1)}`] || {}, st = n.ticked === true ? 'done' : own.skipped || own.notDone || (missedBelow((status === 'skipped' || down.has(n.parent)) && n.ticked !== true, { dose: !!(meds[t.id] || meds[seriesOf(t.id)]) })) ? 'skipped' : n.ticked === undefined && status === 'done' ? 'unknown' : 'open'
      if (st === 'skipped') down.add(n.id)
      const x = add({ id: n.id, kind: 'step', what: n.what, date, at: planned.at, actual: n.mins ? { at: null, end: null, mins: Math.round(n.mins), from: 'timed' } : null, status: st, parent: n.parent, depth: n.depth, desc: n.note, routine: !!t.repeats })
      for (const k of n.keys) byKey.set(k, x)
      if (own.text) texts.push({ text: own.text, on: x, from: 'your note on it', id: `note:${n.id}`, done: st === 'done' })
    }
    return e
  }
  // One answer a dose, by the same rules as everything else that looks back at
  // them (doseReport, lib/doseRecords.js): a day the schedule isn't known for
  // isn't here at all, and one that may only have been ticked along with its
  // medicine is `withTask`, and counts as not answered.
  const all = (data.recurring || []).filter(Boolean), copies = (data.commitments || []).filter(c => c && !c.block && (meds[c.id] || meds[seriesOf(c.id)]))
  const skips = withDetachedExceptions(data.exceptions, data.commitments), tapped = new Set((log || []).map(l => l?.storageKey).filter(Boolean)), used = new Set()
  const dose = ({ id, date, status, takenAtMs = null, note = null, reason = null, dueMs = null, every = null, known = false, copy = null }) => {
    const [taskId, stepId] = id.split('~'), r = all.find(t => t.id === taskId), c = copy || copies.find(c => c.id === taskId)
    const title = String(stepId ? (c?.subtasks || r?.subtasks || []).find(x => x?.id === stepId)?.text || note?.title || 'Medication' : c ? cleanTitle(c.text) : r ? splitTimePrefix(r.label != null ? r.label : r.text || '').title : 'Medication'), amount = DOSE.exec(title), key = `${date}_${id}`
    const key2 = used.has(key) ? `${key}#2` : key; used.add(key)
    add({ id: `dose:${key2}`, kind: 'dose', what: title.replace(DOSE, '').replace(/\s+/g, ' ').trim() || 'Medication', date, at: dueMs, status: { taken: 'done', unconfirmed: 'unknown', unanswered: 'unknown', notYet: 'open' }[status] || status, withTask: status === 'unconfirmed', src: [key], due: dueMs, takenAt: takenAtMs, late: takenAtMs != null && dueMs != null ? takenAtMs - dueMs : null, every, reason, known, series: `${taskId}~${stepId || ''}`, taskTicked: comp[`${date}_${taskId}`] === true || c?.done === true,
      qty: amount ? [{ n: Number(amount[1]), unit: amount[2].toLowerCase(), from: 'the amount in its name' }] : [] })
    if (note?.text) texts.push({ text: note.text, on: null, from: 'your note on a dose', id: `note:${key2}`, date, at: takenAtMs })
  }
  const doseSteps = new Set()
  {
    const same = { recurring: all, exceptions: skips, completions: comp, dayNotes: notes, medIds: meds, now }, plan = doseRecords({ ...same, from, to: shift(today, 7) }), at = new Map(plan.map(d => [`${doseId(d.taskId, d.stepId)}|${d.date}`, d])), gaps = new Map(plan.map(d => [doseId(d.taskId, d.stepId), d.intervalDays]))
    const back = { ...same, commitments: data.commitments, log, to: today }, week = doseReport({ ...back, from: shift(today, -6) }), told = doseReport({ ...back, from })
    for (const d of plan) if (d.stepId) doseSteps.add(doseId(d.taskId, d.stepId))
    const dueOf = (c) => (c?.time ? clockAt(c.date, c.time) : null), had = new Set()
    for (const [id, r] of Object.entries(told)) for (const d of r.doses) {
      const p = at.get(`${id}|${d.date}`), c = p ? null : copies.find(c => c.date === d.date && (c.id === id || seriesOf(c.id) === id))
      had.add(`${id}|${d.date}`); dose({ ...d, id, dueMs: p ? p.dueMs : dueOf(c), every: gaps.get(id) ?? null, known: !!week[id]?.known, copy: c })
    }
    // Today's with no answer yet, and the ones still to come.
    for (const d of plan) { const id = doseId(d.taskId, d.stepId); if (d.date >= today && !had.has(`${id}|${d.date}`)) dose({ id, date: d.date, status: d.status, dueMs: d.dueMs, every: d.intervalDays, known: !!week[id]?.known }) }
    for (const c of copies) {
      if (!c.date || !inRange(c.date)) continue
      const series = seriesOf(c.id), due = dueOf(c), open = (due ?? clockAt(shift(c.date, 1), '00:00')) > now ? 'notYet' : 'unanswered', id = meds[c.id] ? c.id : series
      if (c.date >= today && !had.has(`${id}|${c.date}`)) dose({ id, date: c.date, status: open, dueMs: due, every: gaps.get(series) ?? null, copy: c })
      // The steps of a one-day copy with days of their own.
      const own = new Set(ownDoseSteps(all.find(r => r.id === series)).map(x => x.id))
      for (const x of c.subtasks || []) if (own.has(x?.id) && stepOnDay(x, c.date)) {
        const key = `${c.id}~${x.id}`, a = recordedDose({ date: c.date, id: key, key, done: x.done === true || comp[key] === true, note: notes[`${c.date}_${key}`] || null, tapped })
        dose({ ...a, id: doseId(series, x.id), status: a.status || open, dueMs: due, every: gaps.get(doseId(series, x.id)) ?? null, copy: c })
      }
    }
  }
  const hostOf = (date, id) => { const h = Object.entries(layouts?.[date] || {}).find(([, l]) => (l?.parts || []).some(p => p?.id === id)); return h ? h[0] : null }
  for (const c of data.commitments || []) {
    if (!c?.date || !inRange(c.date)) continue
    if (c.block) { add({ id: c.id, kind: 'block', what: cleanTitle(c.text), date: c.date, planned: { at: c.time ? clockAt(c.date, c.time) : null, mins: c.durationMins || null }, role: { is: 'container', from: 'saved as a time block' }, desc: c.description }); continue }
    const done = comp[c.id] === true || c.done ? true : comp[c.id]
    const t = { id: c.id, title: cleanTitle(c.text), time: c.time, durationMins: c.durationMins, desc: c.description, cats: c.cats?.length ? c.cats : [c.cat].filter(Boolean), person: c.person, place: c.location?.name, steps: c.subtasks || [], values: c.recordValues, startedAt: c.startedAt, endedAt: c.endedAt, auto: c.autoComplete || c.routine, goal: c.goal, series: c.id && seriesOf(c.id) !== c.id ? seriesOf(c.id) : null, repeats: !!c.routine || String(c.id).startsWith('occ-') }
    t.slots = c.extraSlots; t.within = hostOf(c.date, c.id)
    if (!copies.includes(c)) task(t, c.date, c.id, done)   // a medicine is a dose, above
  }
  const rows = all.filter(r => !r.block), raw = new Map(rows.map(r => [r.id, r]))
  for (const r of all.filter(r => r.block)) for (let k = from; k <= today; k = shift(k, 1)) if (recurringActiveOn(r, k)) add({ id: `${k}_${r.id}`, kind: 'block', what: splitTimePrefix(r.label || r.text || '').title, date: k, planned: { at: null, mins: r.durationMins || null }, role: { is: 'container', from: 'saved as a time block' }, desc: r.note || r.description })
  for (let k = from; k <= today; k = shift(k, 1)) for (const o of recurringOccurrencesForDate(rows, k, skips)) {
    const r = raw.get(o.id), key = `${k}_${o.id}`, tick = comp[key]
    // The steps of a medicine are read too; its own answer comes from the dose record.
    if (meds[o.id]) { const { nodes } = nodesOf({ id: o.id, steps: r.subtasks }, { date: k, key, subs: subsOf(o.id), comp, runs }); for (const n of nodes) if (!doseSteps.has(`${o.id}~${n.step}`)) add({ id: n.id, kind: 'step', what: n.what, date: k, status: n.ticked === true ? 'done' : 'unknown', parent: `dose:${key}`, depth: n.depth, routine: true }); continue }
    task({ id: o.id, title: splitTimePrefix(o.title || o.text).title, time: o._time, durationMins: o._dur, desc: r.note || r.description, cats: r.cats?.length ? r.cats : [o.cat].filter(Boolean), person: r.person, place: r.location?.name, steps: r.subtasks, within: hostOf(k, o.id), auto: o.autoComplete || o.routine, series: o.id, goal: r.goal, repeats: true }, k, key, tick)
  }
  // The log repeats each tick, so it only adds things whose task is gone.
  for (const l of log || []) {
    const k = l?.storageKey, date = l?.date || (l?.ts ? dayKey(Date.parse(l.ts)) : '')
    if (!date || !inRange(date)) continue
    const e = byKey.get(k)
    if (e) { e.src.push(l.id || `log:${k}`); if (e.status === 'done') e.tickedAt = Date.parse(l.ts) || null; continue }
    if (String(k || '').includes('~')) continue   // a step whose task is gone
    if (k && (meds[k] || meds[k.slice(11)] || raw.has(k.slice(11)) || (data.commitments || []).some(c => c.id === k))) continue   // a dose, a block, or unticked since
    byKey.set(k || `log:${l.id || l.ts}`, add({ id: k || `log:${l.id || l.ts}`, kind: 'task', what: cleanTitle(l.label), date, status: 'done', cats: [l.tag].filter(Boolean) }))
  }
  // Time you logged by hand: the length of a task ticked that day under the
  // same name, else something of its own.
  for (const t of timeLogs || []) {
    if (!t?.date || !(t.mins > 0) || !inRange(t.date)) continue
    const same = out.find(e => ['task', 'step'].includes(e.kind) && e.date === t.date && norm(e.what) === norm(t.title) && e.status !== 'skipped')
    if (same) { same.src.push(t.id); same.status = 'done'; if (!same.actual) same.actual = { at: null, end: null, mins: t.mins, from: 'logged' }; continue }
    const own = Number.isFinite(t.startMs)
    add({ id: t.id, kind: 'time', what: String(t.title || '').trim(), date: t.date, status: 'done', cats: [t.cat].filter(Boolean), at: own ? t.startMs : null, tickedAt: Date.parse(t.createdAt) || null,
      actual: { at: own ? t.startMs : null, end: own ? t.startMs + t.mins * MIN : null, mins: t.mins, from: 'logged' } })
  }

  // Sessions timed in Focus Now, by name. Its minutes are the task's, when that has none.
  for (const [date, list] of Object.entries(studyTimes || {})) if (inRange(date)) for (const [i, x] of (list || []).entries()) {
    if (!x?.name || !(x.mins > 0)) continue
    const a = x.start ? clockAt(date, x.start) : null, e0 = x.end ? clockAt(date, x.end) : null, end = a != null && e0 != null ? (e0 > a ? e0 : e0 + 24 * HOUR) : null, act = { at: a, end, mins: x.mins, from: 'timed' }
    const same = out.find(e => ['task', 'step', 'time'].includes(e.kind) && e.date === date && norm(e.what) === norm(x.name))
    if (same) { same.src.push(`study:${date}:${i}`); if (!same.actual || (same.actual.at == null && same.actual.from === 'timed')) same.actual = act; continue }
    add({ id: `study:${date}:${i}`, kind: 'time', what: String(x.name).trim(), date, at: a, status: 'done', actual: act })
  }

  // ── How you were ──
  for (const c of data.checkins || []) { const at = ms(c?.ts); if (Number.isFinite(at)) add({ id: c.id || `ci:${at}`, kind: 'rating', what: 'check-in', date: dayKey(at), at, value: { mood: has(c.moodFine ?? c.mood) ? Number(c.moodFine ?? c.mood) : null, energy: energyOf(c), body: Number(c.health) > 0 ? Number(c.health) : null, feelings: c.emotions || [] } }); if (Number.isFinite(at) && c.note) texts.push({ text: c.note, on: null, from: 'your check-in note', id: `note:${c.id || at}`, date: dayKey(at), at }) }
  for (const j of data.journal || []) { const at = ms(j?.at); if (Number.isFinite(at)) { add({ id: j.id || `j:${at}`, kind: 'note', what: 'journal', date: dayKey(at), at, text: j.text || '' }); if (j.text) texts.push({ text: j.text, on: null, from: 'your journal', id: `note:${j.id || at}`, date: dayKey(at), at }); if (has(j.mood)) add({ id: `${j.id}:mood`, kind: 'rating', what: 'journal', date: dayKey(at), at, value: { mood: Number(j.mood), energy: null, body: null, feelings: [] } }) } }
  const fx = new Map((data.effects || []).map(f => [f.id, f]))
  for (const e of data.episodes || []) { const at = ms(e?.start); if (Number.isFinite(at)) add({ id: e.id, kind: 'symptom', what: fx.get(e.effectId)?.name || 'A condition', date: dayKey(at), at, value: Number(e.intensity) || null, actual: { at, end: e.end ? ms(e.end) : null, mins: e.end ? (ms(e.end) - at) / MIN : null, from: 'logged' } }); if (Number.isFinite(at) && e.note) texts.push({ text: e.note, on: null, from: 'your note on a symptom', id: `note:${e.id}`, date: dayKey(at), at, not: fx.get(e.effectId)?.name }) }
  // A night belongs to the day it ends on. Unless you gave the times, it is how
  // long the phone was quiet: the most sleep there can have been.
  for (const n of nights || []) if (n?.date && has(n.sleepMins)) add({ id: `night:${n.date}`, kind: 'night', what: 'night', date: shift(n.date, 1), at: n.bedMs, actual: { at: n.bedMs, end: n.wakeMs, mins: n.sleepMins, from: n.said ? 'said' : 'phone' }, sure: n.said ? 'said' : 'seen' })
  for (const f of data.foodLog || []) if (has(f?.eatenAt)) add({ id: f.id, kind: 'food', what: f.foodNameMissing ? '' : f.food, date: dayKey(f.eatenAt), at: f.eatenAt, slot: f.slot, qty: has(f.servings) ? [{ n: Number(f.servings), unit: 'servings', from: 'typed' }] : [], place: f.place || '', amount: f.amount || null, doubt: !!f.inferred && f.answer !== 'yes' })

  // ── What your phone saw ──
  // The same app again within two minutes is one sitting, not another use.
  const last = new Map()
  for (const s of [...(sessions || [])].sort((a, b) => a.s - b.s)) {
    if (!s?.app || !(s.e > s.s)) continue
    const p = last.get(s.app)
    if (p && s.s - p.actual.end < 2 * MIN && dayKey(s.s) === p.date) { p.actual.end = Math.max(p.actual.end, s.e); p.actual.mins = (p.actual.end - p.at) / MIN; p.exact &&= !!s.exact; continue }
    last.set(s.app, add({ id: `app:${s.app}:${s.s}`, kind: 'app', what: s.app, date: dayKey(s.s), at: s.s, actual: { at: s.s, end: s.e, mins: (s.e - s.s) / MIN, from: 'phone' }, exact: !!s.exact, sure: 'seen' }))
  }
  for (const p of plays || []) if (has(p?.at)) add({ id: `play:${p.at}`, kind: 'play', what: p.track, by: p.artist, genre: genres?.[p.song]?.g || [], actual: p.ms > 0 ? { at: p.at, end: p.at + p.ms, mins: p.ms / MIN, from: 'the length played' } : null, key: trackKey(p.artist, p.track), date: dayKey(p.at), at: p.at, sure: 'seen' })
  for (const s of placeStops || []) if (has(s?.start)) add({ id: `stop:${s.start}`, kind: 'place', what: String(s.name || '').split(',')[0].trim(), date: dayKey(s.start), at: s.start, actual: { at: s.start, end: has(s.end) ? s.end : null, mins: has(s.end) ? (s.end - s.start) / MIN : null, from: 'phone location' }, sure: 'seen' })
  // A calendar event was only ever planned: nothing says you went.
  for (const v of events || []) if (v?.date && inRange(v.date)) add({ id: `event:${v.id || v.date + v.title}`, kind: 'event', what: String(v.title || '').trim(), date: v.date, at: has(v.start) ? v.start : null, planned: { at: has(v.start) ? v.start : null, mins: has(v.start) && has(v.end) ? (v.end - v.start) / MIN : null }, sure: 'seen' })
  // ── What you wrote ── (lib/evidence/text.js)
  // The same fact in a field and in a note is one fact, with both as its source.
  // When they disagree the field stands, and both are kept in `conflicts`.
  for (const t of texts) {
    const date = t.on?.date || t.date
    if (!date || !inRange(date) || date > today) continue
    for (const f of readText(t.text, { symptoms: effectNames, units, done: t.done })) {
      const id = `${t.id}@${f.span.join('-')}`, at = t.at ?? null, note = { id, from: t.from, span: f.span, text: f.text, sure: f.sure }
      if (id in corrections) continue   // you said it's wrong
      if (f.type === 'amount') {
        // Said in the journal and saved on a task that day: one amount.
        const told = !t.on && out.find(e => e.date === date && e.status === 'done' && e.qty.some(q => q.n === f.n && unitOf(q.unit) === unitOf(f.unit)))
        if (told) { told.qty.find(q => q.n === f.n && unitOf(q.unit) === unitOf(f.unit)).also = note; continue }
        if (!t.on) { add({ id, kind: 'amount', what: f.unit, desc: f.around, status: 'done', date, at, qty: [{ n: f.n, unit: f.unit, from: t.from, note }], from: t.from, said: note }); continue }
        const mins = /^(?:hours?|hrs?|h)$/.test(f.unit) ? f.n * 60 : /^min/.test(f.unit) ? f.n : null
        if (mins) { if (t.on.status === 'done') { if (!t.on.actual) t.on.actual = { at: null, end: null, mins, from: t.from }; else if (Math.abs(t.on.actual.mins - mins) > 10) problems.conflicts.push({ id: t.on.id, unit: 'minutes', saved: Math.round(t.on.actual.mins), note }) } continue }
        if (t.on.status !== 'done') continue   // an amount of something not ticked isn't output yet
        const same = t.on.qty.find(q => unitOf(q.unit) === unitOf(f.unit))
        if (!same) t.on.qty.push({ n: f.n, unit: units.find(u => unitOf(u) === unitOf(f.unit)) || f.unit, from: t.from, note })
        else if (same.n === f.n) same.also = note
        else if (same.from === 'typed') problems.conflicts.push({ id: t.on.id, unit: same.unit, saved: same.n, note })
      } else if (f.type === 'symptom') {
        const logged = out.find(e => e.kind === 'symptom' && e.date === date && (norm(e.what) === norm(f.name) || (t.not && norm(e.what) === norm(t.not)) || norm(e.what).includes(norm(f.name))))
        if (logged) { logged.src.push(id); if (!logged.region && f.region) logged.region = f.region; if (f.value && logged.value && f.value !== logged.value) problems.conflicts.push({ id: logged.id, unit: 'intensity', saved: logged.value, note }); continue }
        add({ id, kind: 'symptom', what: f.name[0].toUpperCase() + f.name.slice(1), region: f.region, date, at, value: f.value, word: f.word, from: t.from, said: note })
      } else if (!out.some(e => ['task', 'time', 'step'].includes(e.kind) && e.date === date && e.status === 'done' && isMove(e.what))) add({ id, kind: 'time', what: f.what, date, at: null, status: 'done', from: t.from, said: note, actual: null })
    }
  }
  const list = withEffects(out.filter(e => e.date >= from))
  list.problems = problems
  return list
}

// The ratings on either side of something with a known start and end: the last
// one up to 4 hours before it, and the first up to 3 hours after. It says what
// was rated then, not that one made the other.
const BEFORE = 4 * HOUR, AFTER = 3 * HOUR
export function withEffects(eps) {
  const ratings = eps.filter(e => e.kind === 'rating').sort((a, b) => a.at - b.at)
  return eps.map(e => {
    if (!['task', 'time', 'step'].includes(e.kind)) return e
    const { at, end } = e.actual || {}, effect = {}
    if (e.status === 'done' && has(at) && has(end)) for (const key of ['mood', 'energy', 'body']) {
      const b = ratings.filter(r => has(r.value[key]) && r.at <= at && at - r.at <= BEFORE).pop(), a = ratings.find(r => has(r.value[key]) && r.at >= end && r.at - end <= AFTER)
      if (a && b) effect[key] = { before: b.value[key], after: a.value[key], src: [b.id, a.id] }
    }
    return { ...e, effect: Object.keys(effect).length ? effect : null }
  })
}
