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
// it made room for starts, fitno: undone (it won't move it again today),
// fitok: seen. No task has such an id, so nothing else reads them.
//
// Pure: tests/fitDay.test.mjs.
// ─────────────────────────────────────────────────────────────
import { travelBetween } from './placeClash.js'

export const FIT = { reach: 180, step: 5, until: 22 * 60 + 30 }
const spansOf = (x) => x.spans || [{ s: x.mins, e: x.mins + x.dur }]
const hits = (s, e, x, pad = 0) => spansOf(x).some(p => s < p.e + pad && e + pad > p.s)

export function fitDay(items, { now, until = FIT.until, holds = [] } = {}) {
  const list = (items || []).filter(x => x && Number.isFinite(x.mins) && x.dur > 0).map(x => ({ ...x }))
  const held = (holds || []).filter(h => h && Number.isFinite(h.mins) && h.dur > 0)
  const moves = [], stuck = []
  for (const t of list.filter(x => x.can && !x.wall && x.mins >= now).sort((a, b) => a.mins - b.mins)) {
    const pad = (x) => travelBetween(t.place, x.place)
    const wall = list.filter(w => w.wall && w.id !== t.id && (w.newAt || 0) > (t.placedAt || 0) && hits(t.mins, t.mins + t.dur, w, pad(w)))
      .sort((a, b) => (b.mins + b.dur) - (a.mins + a.dur))[0]
    if (!wall) continue
    const last = Math.min(t.mins + FIT.reach, until - t.dur, t.block ? t.block.end - t.dur : Infinity)
    const others = list.filter(x => x.id !== t.id)
    const find = (end) => {
      for (let s = Math.ceil(Math.max(t.mins, now) / FIT.step) * FIT.step; s <= end; s += FIT.step) {
        if (!others.some(x => hits(s, s + t.dur, x, pad(x))) && !held.some(h => hits(s, s + t.dur, h))) return s
      }
      return null
    }
    const to = find(last)
    const said = { id: t.id, from: t.mins, wallId: wall.id, wallMins: wall.mins }
    if (to == null) stuck.push({ ...said, why: find(until - t.dur) == null ? 'day' : t.block && find(Math.min(t.mins + FIT.reach, until - t.dur)) != null ? 'block' : 'near' })
    else { t.mins = to; delete t.spans; moves.push({ ...said, to }) }
  }
  return { moves, stuck }
}

// ── The day's record of it ──
const KINDS = ['fit', 'fitto', 'fitat', 'fitno', 'fitok']
export const noteFit = (shifts, moves) => { const next = { ...shifts }; for (const m of moves) { next['fit:' + m.id] = m.from; next['fitto:' + m.id] = m.to; next['fitat:' + m.id] = m.wallMins } return next }
export const fitted = (shifts) => Object.keys(shifts || {}).filter(k => k.startsWith('fit:')).map(k => k.slice(4))
  .map(id => ({ id, from: shifts['fit:' + id], to: shifts['fitto:' + id], at: shifts['fitat:' + id], seen: !!shifts['fitok:' + id] })).filter(m => Number.isFinite(m.to))
export const fitTouched = (shifts, id) => KINDS.some(k => k !== 'fitok' && (shifts || {})[`${k}:${id}`] != null)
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
