// src/lib/fitDay.js
// ─────────────────────────────────────────────────────────────
// When the day stops fitting, the flexible things make room by themselves.
//
// Vivian, Dec 24: Bloom should be "making schedule shifts and changes". An
// appointment lands on the evening stretch, or something starts late and runs
// into the next task: the flexible one goes to the first free time after it,
// today only, and Today says so in one line with an Undo.
//
// Only what Bloom can be sure of (ChatGPT, comms #54):
//   • what moves is still ahead, flexible, not started, ticked, half done, a
//     dose, a trip, or something with someone, and hasn't been moved already
//     today, by you or by Bloom
//   • it moves only for something that came after your plan: an appointment
//     added since, or a task that started late. Two things you put on top of
//     each other yourself are left alone (the timeline still points it out)
//   • it lands clear of everything else, with time to get there, inside the
//     block it was in, at most three hours on, and before the evening winds down
//   • Work set aside on a possible day off still counts as taken (`holds`)
//   • no room: nothing moves, nothing is dropped, and `why` says what stopped it:
//     'block' (the block it's in is full), 'near' (nothing within three hours),
//     'day' (nothing left today without moving something else)
//
//   items: [{ id, mins, dur, can, wall, placedAt, newAt, place, block, spans }]
//     can       it may move              wall   it keeps its time
//     placedAt  when you gave it this time (ms; 0 for a repeating task's own time)
//     newAt     when a wall came to be where it is (ms)
//     block     { id, start, end } it sits in    spans  a lab step's hands-on parts
//   holds: [{ mins, dur }]
// → { moves: [{ id, from, to, wallId, wallMins }], stuck: [{ id, from, wallId, wallMins, why }] }
//
// What Bloom moved is kept with the day's moves (lib/dayMoves.js), so every
// device knows: fit: where it was, fitto: where it went, fitat: when the thing
// it made room for starts, fitby: { name, wallId, wall } both names, fitno: undone (it won't move it again today),
// fitok: seen. No task has such an id, so nothing else reads them.
//
// Pure: tests/fitDay.test.mjs.
// ─────────────────────────────────────────────────────────────
import { travelBetween } from './placeClash.js'
import { splitAround, splitRoom } from './fixed.js'

export const FIT = { reach: 180, step: 5, until: 22 * 60 + 30 }
const spansOf = (x) => x.spans || [{ s: x.mins, e: x.mins + x.dur }]
const hits = (s, e, x, pad = 0) => spansOf(x).some(p => s < p.e + pad && e + pad > p.s)

// A long task that a new appointment lands in the middle of is split around it
// when it can be (lib/fixed.js splitAround): the move then has `split`, with
// `to` its own start, and the day keeps it as parts (noteSplit below).
export function fitDay(items, { now, until = FIT.until, holds = [] } = {}) {
  const list = (items || []).filter(x => x && Number.isFinite(x.mins) && x.dur > 0).map(x => ({ ...x }))
  const held = (holds || []).filter(h => h && Number.isFinite(h.mins) && h.dur > 0)
  const moves = [], stuck = []
  for (const t of list.filter(x => x.can && !x.wall && x.mins >= now).sort((a, b) => a.mins - b.mins)) {
    const pad = (x) => travelBetween(t.place, x.place)
    const wall = list.filter(w => w.wall && w.id !== t.id && (w.newAt || 0) > (t.placedAt || 0) && hits(t.mins, t.mins + t.dur, w, pad(w)))
      .sort((a, b) => (b.mins + b.dur) - (a.mins + a.dur))[0]
    if (!wall) continue
    const others = list.filter(x => x.id !== t.id)
    const free = (s, dur) => !others.some(x => hits(s, s + dur, x, pad(x))) && !held.some(h => hits(s, s + dur, h))
    const find = (end, from = t.mins, dur = t.dur) => {
      for (let s = Math.ceil(Math.max(from, now) / FIT.step) * FIT.step; s <= end; s += FIT.step) if (free(s, dur)) return s
      return null
    }
    const said = { id: t.id, from: t.mins, wallId: wall.id, wallMins: wall.mins }
    const parts = splitAround({ ...t, start: t.mins, busy: t.busy || !!t.spans }, wall, splitRoom(t.place, wall.place))
    const restAt = parts && free(t.mins, parts.before.dur) ? find(Math.min(parts.after.start + FIT.reach, until - parts.after.dur, t.block ? t.block.end - parts.after.dur : Infinity), parts.after.start, parts.after.dur) : null
    if (restAt != null) {
      t.dur = parts.before.dur; delete t.spans
      list.push({ id: t.id, mins: restAt, dur: parts.after.dur, place: t.place })
      moves.push({ ...said, to: t.mins, split: { before: parts.before.dur, at: restAt, dur: parts.after.dur } })
      continue
    }
    const last = Math.min(t.mins + FIT.reach, until - t.dur, t.block ? t.block.end - t.dur : Infinity)
    const to = find(last)
    if (to == null) stuck.push({ ...said, why: find(until - t.dur) == null ? 'day' : t.block && find(Math.min(t.mins + FIT.reach, until - t.dur)) != null ? 'block' : 'near' })
    else { t.mins = to; delete t.spans; moves.push({ ...said, to }) }
  }
  return { moves, stuck }
}

// ── Putting something back ──
// Every Undo asks the same question first: is that time still free? What is
// there now, in [s, s + dur): a task, an appointment, a subscribed calendar's
// event, a held Work time, or a block it isn't part of, with time to get
// between places. → the first one in the way (what keeps its time comes first)
// or null. `skip`: ids left out, such as others being put back with it.
// `why`: 'overlap', 'travel' (clear, but too little time to get there; `after`:
// it comes after) or 'hold' (Work set aside on a possible day off).
export function inTheWay(t, s, dur, { items = [], holds = [], frames = [], skip = [] } = {}) {
  const out = (id) => id === t.id || skip.includes(id)
  const found = [
    ...items.filter(x => !out(x.id) && x.dur > 0 && hits(s, s + dur, x, travelBetween(t.place, x.place)))
      .map(x => (hits(s, s + dur, x) ? x : { ...x, why: 'travel' })),
    ...holds.filter(h => h.dur > 0 && hits(s, s + dur, h)).map(h => ({ ...h, wall: true, why: h.maybe ? 'hold' : 'overlap' })),
    // The block it sits in is not in its way (a move never leaves its block).
    ...frames.filter(b => !out(b.id) && b.id !== t.block?.id && s < b.end && s + dur > b.start)
      .map(b => ({ id: b.id, name: b.name, mins: b.start, dur: b.end - b.start, wall: true })),
  ]
  const x = found.sort((a, b) => (a.why === 'travel' ? 1 : 0) - (b.why === 'travel' ? 1 : 0) || (b.wall ? 1 : 0) - (a.wall ? 1 : 0) || a.mins - b.mins)[0]
  return x ? { id: x.id, name: x.name || '', mins: x.mins, why: x.why || 'overlap', after: x.mins >= s } : null
}
// Several put back at once: the ones whose old time is free go back together,
// the rest stay and are asked about. moves: [{ id, from, to }]
// → { clear: [id], ask: [id] }
export function sortUndo(moves, ctx = {}) {
  let going = moves.filter(m => m.t)
  for (;;) {
    // The ones going back are looked at where they'd be, the others where they are.
    const items = (ctx.items || []).map(x => { const m = going.find(g => g.id === x.id); return m ? { ...x, mins: m.from, spans: null } : x })
    const stay = going.filter(m => inTheWay(m.t, m.from, m.t.dur, { ...ctx, items }))
    if (!stay.length) break
    going = going.filter(m => !stay.includes(m))
  }
  const clear = going.map(m => m.id)
  return { clear, ask: moves.filter(m => m.t && !clear.includes(m.id)).map(m => m.id) }
}

// ── The day's record of it ──
// Kept with it, fitby: its name and what it made room for, by who that is and
// not by its time, so the record still reads right after either is gone.
const KINDS = ['fit', 'fitto', 'fitat', 'fitby', 'fitno', 'fitok']
export const noteFit = (shifts, moves) => { const next = { ...shifts }; for (const m of moves) { next['fit:' + m.id] = m.from; next['fitto:' + m.id] = m.to; next['fitat:' + m.id] = m.wallMins; if (m.by) next['fitby:' + m.id] = m.by } return next }
export const fitted = (shifts) => Object.keys(shifts || {}).filter(k => k.startsWith('fit:')).map(k => k.slice(4))
  .map(id => ({ id, from: shifts['fit:' + id], to: shifts['fitto:' + id], at: shifts['fitat:' + id], by: shifts['fitby:' + id] || null, seen: !!shifts['fitok:' + id] })).filter(m => Number.isFinite(m.to))
export const fitTouched = (shifts, id) => KINDS.some(k => k !== 'fitok' && k !== 'fitby' && (shifts || {})[`${k}:${id}`] != null)
export const seenFit = (shifts, ids) => ({ ...shifts, ...Object.fromEntries(ids.map(id => ['fitok:' + id, 1])) })
// Undo: only the moves asked about (`ids`, the ones on screen), and only what is
// still where Bloom put it. `at(id)` is where it is now, or null once it has
// been started, ticked or taken off. What you've moved since, and moves you
// already said okay to, stay. Returns { shifts, back: [{ id, to }] }.
export function undoFit(shifts, ids, at) {
  const next = { ...shifts }, back = []
  for (const m of fitted(shifts).filter(m => ids.includes(m.id))) {
    if (at(m.id) == null) continue
    for (const k of KINDS) delete next[`${k}:${m.id}`]
    next['fitno:' + m.id] = 1
    if (at(m.id) !== m.to) continue
    if (next[m.id] === m.to) delete next[m.id]
    back.push({ id: m.id, to: m.from })
  }
  return { shifts: next, back }
}

// ── A task split around something fixed, kept the same way ──
// part: the first part's length, partat: when the rest starts, partdur: its
// length, partby: { name, wallId, wall, at }, partok: seen, partno: undone (it
// won't be split again today). Today draws the two parts from these.
const PARTS = ['part', 'partat', 'partdur', 'partby', 'partok', 'partno']
export const noteSplit = (shifts, splits) => { const next = { ...shifts }; for (const s of splits) { next['part:' + s.id] = s.before; next['partat:' + s.id] = s.at; next['partdur:' + s.id] = s.dur; if (s.by) next['partby:' + s.id] = s.by } return next }
export const splitParts = (shifts) => Object.keys(shifts || {}).filter(k => k.startsWith('part:')).map(k => k.slice(5))
  .map(id => ({ id, before: shifts['part:' + id], at: shifts['partat:' + id], dur: shifts['partdur:' + id], by: shifts['partby:' + id] || null, seen: !!shifts['partok:' + id] }))
  .filter(p => Number.isFinite(p.before) && p.before > 0 && Number.isFinite(p.at) && Number.isFinite(p.dur) && p.dur > 0)
// From its start ("10:12") to the end of the rest of it, for "Time to wrap up"; null when it isn't split.
export const splitMins = (shifts, id, time) => {
  const p = splitParts(shifts).find(x => x.id === id), [h, m] = String(time || '').split(':').map(Number)
  const mins = p ? p.at + p.dur - (h * 60 + m) : null
  return mins > 0 ? mins : null
}
export const splitTouched = (shifts, id) => ['part', 'partno'].some(k => (shifts || {})[`${k}:${id}`] != null)
// The parts were worked out where things stood then. When the task or the fixed
// thing has moved since, they're worked out again; when they no longer meet (or
// it was taken off), the task is whole again, and may be split again later.
//   items: slideItems in Today.jsx, whose `dur` for a split task is its first part's
// → the day's moves, or null when nothing changes.
export function refitSplits(shifts, items, now = 0) {
  let next = shifts
  for (const p of splitParts(shifts)) {
    const t = (items || []).find(x => x.id === p.id)
    // Finished, or the fixed thing has begun: how it went is how it stays.
    if (!t || t.done || !p.by?.wallId) continue
    const w = items.find(x => x.id === p.by.wallId && x.keeps && x.dur > 0)
    if ((w ? w.mins : p.by.at ?? p.at) <= now) continue
    const end = w ? w.mins + w.dur : 0
    if (w && t.mins + p.before <= w.mins && p.at >= end && w.mins === p.by.at) continue
    const parts = w ? splitAround({ ...t, dur: p.before + p.dur }, w, splitRoom(t.place, w.place)) : null
    next = { ...next }
    for (const k of PARTS) delete next[`${k}:${p.id}`]
    if (parts) next = noteSplit(next, [{ id: p.id, before: parts.before.dur, at: parts.after.start, dur: parts.after.dur, by: { ...p.by, at: w.mins } }])
    if (parts && p.seen) next['partok:' + p.id] = 1
  }
  return next === shifts ? null : next
}
export const seenSplit = (shifts, ids) => ({ ...shifts, ...Object.fromEntries(ids.map(id => ['partok:' + id, 1])) })
// Undo: the task is whole again where it is, and isn't split again today.
export const undoSplit = (shifts, ids) => { const next = { ...shifts }; for (const id of ids) { for (const k of PARTS) delete next[`${k}:${id}`]; next['partno:' + id] = 1 } return next }
