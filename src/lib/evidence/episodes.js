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
import { doseRecords, ownDoseSteps, doseAnswer } from '../doseRecords.js'
import { doseTakenAt } from '../doseTime.js'
import { stepOnDay } from '../stepList.js'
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
  const family = new Map(); for (const [k, v] of Object.entries(stepTimes?.subs || {})) { const f = seriesOf(k); family.set(f, { ...family.get(f), [k]: v }) }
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
    for (const n of nodes) {
      // Under a ticked task, a step with no tick of its own has no answer.
      const own = notes[`${date}_${t.id}~${n.keys[0].slice(key.length + 1)}`] || {}, st = n.ticked === true ? 'done' : own.skipped || own.notDone ? 'skipped' : n.ticked === undefined && status === 'done' ? 'unknown' : 'open'
      const x = add({ id: n.id, kind: 'step', what: n.what, date, at: planned.at, actual: n.mins ? { at: null, end: null, mins: Math.round(n.mins), from: 'timed' } : null, status: st, parent: n.parent, depth: n.depth, desc: n.note, routine: !!t.repeats })
      for (const k of n.keys) byKey.set(k, x)
      if (own.text) texts.push({ text: own.text, on: x, from: 'your note on it', id: `note:${n.id}`, done: st === 'done' })
    }
    return e
  }
  // One answer a dose, from the one record of them (lib/doseRecords.js). A step
  // with days of its own is a dose of its own there.
  //
  // Ticking a medicine used to tick every step due that day too, so a ticked step
  // may never have been answered. One you tapped has its own line in the log, or a
  // time you gave. Without either it’s `withTask`, and counts as not answered.
  const tapped = new Set((log || []).map(l => l?.storageKey).filter(Boolean))
  const dose = (d) => { const amount = DOSE.exec(d.title), ticked = d.status === 'taken' && !!d.stepId && d.takenAtMs == null && !tapped.has(d.key)
    add({ id: `dose:${d.key}`, kind: 'dose', what: d.title.replace(DOSE, '').replace(/\s+/g, ' ').trim(), date: d.date, at: d.dueMs, status: ticked ? 'unknown' : { taken: 'done', unanswered: 'unknown', notYet: 'open' }[d.status] || d.status, withTask: ticked, src: [d.key], due: d.dueMs, takenAt: d.takenAtMs, late: d.delayedMs, every: d.intervalDays, reason: d.reason, series: `${d.taskId}~${d.stepId || ''}`, taskTicked: d.taskTicked,
      qty: amount ? [{ n: Number(amount[1]), unit: amount[2].toLowerCase(), from: 'the amount in its name' }] : [] })
    const n = notes[d.key]; if (n?.text) texts.push({ text: n.text, on: null, from: 'your note on a dose', id: `note:${d.key}`, date: d.date, at: d.takenAtMs }) }
  const hostOf = (date, id) => { const h = Object.entries(layouts?.[date] || {}).find(([, l]) => (l?.parts || []).some(p => p?.id === id)); return h ? h[0] : null }
  for (const c of data.commitments || []) {
    if (!c?.date || !inRange(c.date)) continue
    if (c.block) { add({ id: c.id, kind: 'block', what: cleanTitle(c.text), date: c.date, planned: { at: c.time ? clockAt(c.date, c.time) : null, mins: c.durationMins || null }, role: { is: 'container', from: 'saved as a time block' }, desc: c.description }); continue }
    const done = comp[c.id] === true || c.done ? true : comp[c.id]
    const t = { id: c.id, title: cleanTitle(c.text), time: c.time, durationMins: c.durationMins, desc: c.description, cats: c.cats?.length ? c.cats : [c.cat].filter(Boolean), person: c.person, place: c.location?.name, steps: c.subtasks || [], values: c.recordValues, startedAt: c.startedAt, endedAt: c.endedAt, auto: c.autoComplete || c.routine, goal: c.goal, series: c.id && seriesOf(c.id) !== c.id ? seriesOf(c.id) : null, repeats: !!c.routine || String(c.id).startsWith('occ-') }
    t.slots = c.extraSlots; t.within = hostOf(c.date, c.id)
    // A one-day copy of a repeating medicine is still that dose. One that isn't from a series is a dose with nothing repeating.
    if (meds[c.id] || meds[seriesOf(c.id)]) {
      const due = t.time ? clockAt(c.date, t.time) : null, own = new Set(ownDoseSteps(all.find(r => r.id === seriesOf(c.id))).map(x => x.id))
      const one = (id, title, yes) => { const n = notes[`${c.date}_${id}`] || {}, answer = doseAnswer({ done: yes, note: n }); return dose({ key: `${c.date}_${id}`, taskId: seriesOf(c.id), stepId: id === c.id ? null : id.slice(c.id.length + 1), title, date: c.date, dueMs: due, intervalDays: null, status: answer || ((due ?? clockAt(shift(c.date, 1), '00:00')) > now ? 'notYet' : 'unanswered'), reason: n.unavailableReason || null, takenAtMs: doseTakenAt({ done: yes, note: n }), delayedMs: null, taskTicked: done === true }) }
      one(c.id, t.title, done === true)
      for (const s of t.steps) if (own.has(s.id) && stepOnDay(s, c.date)) { one(`${c.id}~${s.id}`, s.text, s.done === true || comp[`${c.id}~${s.id}`] === true) }
    }
    else task(t, c.date, c.id, done)
  }
  const skips = withDetachedExceptions(data.exceptions, data.commitments), all = (data.recurring || []).filter(Boolean), rows = all.filter(r => !r.block), raw = new Map(rows.map(r => [r.id, r]))
  // A medicine with no start date is due as far back as anyone looks. Nothing is
  // known before the first thing you recorded, so its due days start there.
  const firsts = [...Object.entries(comp).filter(([, v]) => v === true).map(([k]) => k.slice(0, 10)), ...Object.keys(notes).map(k => k.slice(0, 10)), ...(log || []).map(l => l?.date), ...(data.checkins || []).map(c => dayKey(Date.parse(c?.ts))), ...(data.episodes || []).map(e => dayKey(e?.start)), ...(data.journal || []).map(j => dayKey(j?.at))].filter(k => /^\d{4}-\d\d-\d\d$/.test(k || '')).sort()
  const begins = firsts[0] > from ? firsts[0] : from
  const taken = doseRecords({ recurring: all, exceptions: skips, completions: comp, dayNotes: notes, medIds: meds, from: begins, to: shift(today, 7), now }), doseSteps = new Set(taken.filter(d => d.stepId).map(d => `${d.taskId}~${d.stepId}`))
  for (const d of taken) dose(d)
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
