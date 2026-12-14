// src/lib/slideDay.js
// ─────────────────────────────────────────────────────────────
// When one thing on the day moves, the rest of the day follows it.
//
// Vivian (2026-12-10): "as tasks creep down, everything needs to match it
// unless it's pinned", and "I deleted clock in, which is flexible. That should
// have shifted up my schedule".
//
// "Pinned" here is anything that keeps its time: the Fixed time switch, a
// class or meeting, or an event put on the day with someone (coffee with Ann).
// The caller works that out and passes it as `keeps`. Everything else moves,
// time blocks like Work included.
//
//   items: [{ id, mins, dur, isBlock, keeps, done }]
//     mins/dur  start and length in minutes from midnight
//     isBlock   a time block (Work); it is a container, so it moves but never
//               steps around anything inside it
//     keeps     pinned: never moves, and nothing that moves may land on it
//     done      ticked off by hand: it happened where it was, so it stays
//
// Pure: no clock, no storage. tests/slideDay.test.mjs.
// ─────────────────────────────────────────────────────────────

const endOf = (x) => x.mins + Math.max(0, x.dur || 0)
const overlaps = (s, e, w) => s < endOf(w) && e > w.mins
// A trip that gets you to a pinned event (the walk to Bravo before coffee at
// 9:15) ends at or just before it. Running late, it can't sensibly step to
// after the coffee: it stays where the slide puts it, and the day's clash
// flag shows that you'll be late for the event.
const LEAD_IN = 10

// Running late: move `moverIds` later (or earlier) by `delta`, keeping their
// spacing. A task that would now land on something pinned steps to just after
// it, and anything that was going to follow it is pushed along behind it.
// Returns { id: newStart } for every mover.
export function slideTargets(items, moverIds, delta) {
  const list = (items || []).filter(x => x && x.id != null && Number.isFinite(x.mins))
  const ids = new Set(moverIds || [])
  const movers = list.filter(x => ids.has(x.id) && !x.keeps && !x.done)
  const walls = list.filter(x => x.keeps && !ids.has(x.id) && (x.dur || 0) > 0)
  const out = {}
  for (const m of movers) out[m.id] = m.mins + delta
  if (!delta || !walls.length) return out
  // Tasks only: a block is a frame for the day, and pinned events sit inside it.
  const tasks = movers.filter(m => !m.isBlock).sort((a, b) => a.mins - b.mins)
  const stepped = []                                   // { id, start, end } of tasks that had to step aside
  for (const m of tasks) {
    const dur = Math.max(5, m.dur || 0)
    let s = out[m.id]
    // Already on a pinned thing before the move (planned during a class): leave that alone.
    const wasOn = new Set(walls.filter(w => overlaps(m.mins, m.mins + dur, w)).map(w => w.id))
    const leadsInto = new Set(walls.filter(w => w.mins >= endOf(m) && w.mins - endOf(m) <= LEAD_IN).map(w => w.id))
    for (let i = 0; i < walls.length + stepped.length + 1; i++) {
      const w = walls.find(x => !wasOn.has(x.id) && !leadsInto.has(x.id) && overlaps(s, s + dur, x))
      if (w) { s = endOf(w); continue }
      const p = stepped.find(x => s < x.end && s + dur > x.start && !(m.mins < x.origEnd && m.mins + dur > x.origStart))
      if (p) { s = p.end; continue }
      break
    }
    if (s !== out[m.id]) stepped.push({ id: m.id, start: s, end: s + dur, origStart: m.mins, origEnd: m.mins + dur })
    out[m.id] = s
  }
  return out
}

// Running late from `from` by `delta` minutes: who moves. Everything that
// starts at or after `from` (strictly after, for the task that was moved
// itself), unless it is pinned or ticked. Blocks that start at or after
// `from` come along too; a block already under way when you fell behind
// (Work since 9:10, with you in it) does not.
export function followersOf(items, { from, pivotId = null } = {}) {
  return (items || [])
    .filter(x => x && x.id != null && x.id !== pivotId && Number.isFinite(x.mins))
    .filter(x => !x.keeps && !x.done)
    .filter(x => x.mins > from || (x.mins === from && pivotId == null))
    .map(x => x.id)
}

// Something flexible came off the day, or got shorter (Clock In deleted):
// what comes after it moves up to close the gap. Only the run that follows
// it moves: the moving stops at the first pinned thing (it holds its time,
// so nothing behind it gains anything) and at the first free stretch of
// half an hour or more (the time freed is no use that far on). Nothing moves
// to before `nowMins` (it can't start in the past), nor onto something
// pinned that ends before it.
//   at:   where the freed time ends (the removed task's old end)
//   gap:  how many minutes were freed
// Returns { id: newStart }.
export const IDLE_STOP = 30
export function closeGapTargets(items, { at, gap, nowMins = null, skipId = null } = {}) {
  const out = {}
  if (!(gap > 0) || !Number.isFinite(at)) return out
  const list = (items || []).filter(x => x && x.id != null && x.id !== skipId && Number.isFinite(x.mins))
  const wall = list.filter(x => x.keeps && x.mins >= at).sort((a, b) => a.mins - b.mins)[0]
  const stopAt = wall ? wall.mins : Infinity
  const tasks = list.filter(x => !x.isBlock && x.mins >= at && x.mins < stopAt).sort((a, b) => a.mins - b.mins)
  // The run: tasks that follow on from the freed time with no long pause.
  let reach = at, last = at
  const run = []
  for (const t of tasks) {
    if (t.mins - reach >= IDLE_STOP) break
    run.push(t)
    reach = Math.max(reach, endOf(t))
    last = t.mins
  }
  const blocks = list.filter(x => x.isBlock && x.mins >= at && x.mins <= last && x.mins < stopAt)
  const pinnedEnds = list.filter(x => x.keeps).map(endOf)
  for (const x of [...run, ...blocks]) {
    if (x.keeps || x.done) continue
    if (nowMins != null && x.mins < nowMins) continue          // already under way or gone by
    let s = x.mins - gap
    if (nowMins != null) s = Math.max(s, nowMins)
    for (const e of pinnedEnds) if (e <= x.mins && e > s) s = e
    if (s < x.mins) out[x.id] = s
  }
  return settle(list, out)
}

// Moving things up must not stack them. Two tasks that didn't overlap before
// (study 2:15–2:30, then admin 2:30–3:00) can each be pulled to the same
// minute when something earlier limits where they may start (now, the end of
// a pinned thing, a lab step). Taken in their original order, each one starts
// no earlier than the end of anything it used to come after, wherever that
// thing now sits. A task that would end up no earlier than where it was
// stays put.
function noNewOverlap(list, out) {
  const at = (x) => (out[x.id] != null ? out[x.id] : x.mins)
  const timed = list.filter(x => !x.isBlock).sort((a, b) => a.mins - b.mins || endOf(a) - endOf(b))
  for (const x of timed) {
    if (out[x.id] == null) continue
    let s = out[x.id]
    for (const y of timed) {
      if (y === x || endOf(y) > x.mins) continue          // only what used to end before x began
      const ys = at(y), ye = ys + Math.max(0, y.dur || 0)
      if (ye > s && ys < s + Math.max(1, x.dur || 0)) s = ye
    }
    if (s < x.mins) out[x.id] = s
    else delete out[x.id]
  }
  return out
}

function settle(list, out) {
  for (let i = 0; i < 3; i++) {
    const before = JSON.stringify(out)
    keepOffBench(list, out); noNewOverlap(list, out)
    if (JSON.stringify(out) === before) break
  }
  return out
}

// Hands-on lab steps (thaw, blocking, the stain) need you at the bench the
// whole time, so a task that moves up may not land inside one. `out` holds
// the new starts; a lab step that moves counts where it lands. A task that
// would overlap one goes to just after it, or stays put if that is no
// earlier than where it was.
function keepOffBench(list, out) {
  const bench = list.filter(x => x.busy).map(x => {
    const s = out[x.id] != null ? out[x.id] : x.mins
    return { id: x.id, s, e: s + Math.max(0, x.dur || 0) }
  }).filter(b => b.e > b.s)
  for (const x of list) {
    if (x.busy || x.isBlock || out[x.id] == null) continue
    const dur = Math.max(0, x.dur || 0)
    let s = out[x.id]
    for (let moved = true, n = 0; moved && n < 20; n++) {
      moved = false
      for (const b of bench) {
        if (b.id === x.id) continue
        if (s < b.e && s + Math.max(dur, 1) > b.s) { s = b.e; moved = true }
      }
    }
    if (s < x.mins) out[x.id] = s
    else delete out[x.id]
  }
  return out
}

// Moved earlier by `delta` (negative) minutes from `from`: the tasks after it
// that may follow it up. Only the run up to the next pinned thing counts;
// anything after that pinned thing is held in place by it, so it isn't
// affected at all. Pinned and ticked items never move, nothing moves to
// before `nowMins`, and nothing lands on a pinned item that ends after where
// it would go. Returns { id: newStart } for every task that would move.
export function pullUpTargets(items, { from, pivotId = null, delta, nowMins = null } = {}) {
  const out = {}
  if (!(delta < 0) || !Number.isFinite(from)) return out
  const list = (items || []).filter(x => x && x.id != null && x.id !== pivotId && Number.isFinite(x.mins))
  const wall = list.filter(x => x.keeps && x.mins > from).sort((a, b) => a.mins - b.mins)[0]
  const stopAt = wall ? wall.mins : Infinity
  const pinnedEnds = list.filter(x => x.keeps).map(endOf)
  for (const x of list) {
    if (x.keeps || x.done || !(x.mins > from) || x.mins >= stopAt) continue
    // The trip that gets you to the pinned thing (the walk to the pub before
    // happy hour) stays timed to it.
    if (x.trip && wall && endOf(x) <= wall.mins && wall.mins - endOf(x) <= LEAD_IN) continue
    if (nowMins != null && x.mins < nowMins) continue
    let s = x.mins + delta
    if (nowMins != null) s = Math.max(s, nowMins)
    for (const e of pinnedEnds) if (e <= x.mins && e > s) s = e
    if (s < x.mins) out[x.id] = s
  }
  return settle(list, out)
}

// Work is running past its end and you haven't left yet: what was planned
// after it (the bus home, the evening) can't start before `to`, the time Work
// now runs until. How many minutes it all has to move later so the first of
// it starts at `to`; 0 when it already does. Pinned and ticked items don't
// count (followersOf).
export function catchUpDelta(items, { from, pivotId = null, to } = {}) {
  if (!Number.isFinite(to)) return 0
  const ids = new Set(followersOf(items, { from, pivotId }))
  const starts = (items || []).filter(x => ids.has(x.id)).map(x => x.mins)
  if (!starts.length) return 0
  const first = Math.min(...starts)
  return first < to ? to - first : 0
}

// ── A big move is a new place, not running late ─────────────
// Vivian, Dec 11 (1:24 AM): she set the Q&A lunch to 12:00. The time picker
// first saved it as midnight, and moving it from midnight to noon then slid
// everything after midnight twelve hours later: her morning landed at 7 PM
// and the afternoon was sent to Saturday. Running late is minutes, not hours.
// So a move of more than three hours later, or a move from midnight (where a
// time left blank or picked by mistake sits), is a task going somewhere new:
// only what it now lands on makes room for it (pushOutTargets), and the rest
// of the day stays where it was.
export const JUMP_MIN = 180
export function isJump(oldStart, newStart) {
  if (!Number.isFinite(oldStart) || !Number.isFinite(newStart)) return false
  if (newStart <= oldStart) return false
  return oldStart === 0 || newStart - oldStart > JUMP_MIN
}

// The task `pivotId` now sits at `start` for `dur` minutes. Tasks that start
// inside that time, or inside the time of a task pushed out before them, go
// to just after it, in their order, stepping past anything pinned. Anything
// that starts after that run, blocks, pinned and ticked things, and tasks
// that began before `start`, stay where they are. Returns { id: newStart }.
export function pushOutTargets(items, { pivotId = null, start, dur = 0 } = {}) {
  const out = {}
  if (!Number.isFinite(start)) return out
  const list = (items || []).filter(x => x && x.id != null && x.id !== pivotId && Number.isFinite(x.mins))
  const walls = list.filter(x => x.keeps && (x.dur || 0) > 0)
  const tasks = list.filter(x => !x.isBlock && !x.keeps && !x.done && x.mins >= start).sort((a, b) => a.mins - b.mins)
  let cursor = start + Math.max(0, dur || 0)
  for (const t of tasks) {
    if (t.mins >= cursor) break
    const d = Math.max(5, t.dur || 0)
    let s = cursor
    for (let i = 0; i < walls.length + 1; i++) {
      const w = walls.find(x => overlaps(s, s + d, x))
      if (!w) break
      s = endOf(w)
    }
    out[t.id] = s
    cursor = s + d
  }
  return out
}

// Identify Sleep separately from wind-down. The wake time determines
// whether a Sleep edit can affect the morning plan.
export const isSleepItem = (t) => {
  if (!t) return false
  const name = String(t.title || t.label || t.text || '').replace(/^\s*\d{1,2}(:\d{2})?\s*(am|pm)?\s*[—–-]\s*/i, '')
  return /^\s*sleep\b/i.test(name)
}

// Plan (never apply) dependent edits to a manually changed Timeline window.
// Tasks, time blocks, and recurring occurrences use exactly the same rules.
export function manualScheduleShift(items, { pivot, newMins, newDuration, newId, nowMins = null }) {
  const oldStart = pivot?.mins
  if (!Number.isFinite(oldStart) || !Number.isFinite(newMins)) return null
  const oldDur = Math.max(0, Number(pivot.dur) || 0)
  const dur = newDuration === undefined ? oldDur : Math.max(0, Number(newDuration) || 0)
  const oldEnd = oldStart + oldDur, newEnd = newMins + dur
  const startDelta = newMins - oldStart, endDelta = newEnd - oldEnd
  if ((!startDelta && !endDelta) || (nowMins != null && oldEnd < nowMins && newEnd <= nowMins)) return null
  // What stays put: what you ticked, what you started (`started`), and what
  // was over before now. A task whose planned start has only gone by moves
  // (Walk Prince planned at 8:20, not started, when you push the morning
  // back at 8:28), and so does anything not ticked inside a block you move.
  const inOldBlock = (x) => !!pivot.isBlock && x.mins >= oldStart && x.mins < oldEnd
  const movable = (items || []).filter(x => x.id !== pivot.id && x.id !== newId)
    .map(x => ({ ...x, done: x.done || (!!x.started && !inOldBlock(x)) || (nowMins != null && x.mins + (x.dur || 0) <= nowMins && !inOldBlock(x)) }))
  let delta = startDelta, targets
  const sleep = isSleepItem(pivot)
  if (pivot.fixed) {
    // Fixed controls whether this item can move *as a consequence* of a
    // different edit. If the owner just moved it directly, offer to move
    // flexible followers, also beyond the next fixed item. The other fixed
    // items remain walls, never candidates.
    if (!endDelta || oldEnd > 1440 || newEnd > 1440) return null
    delta = endDelta
    targets = slideTargets(movable, followersOf(movable, { from:oldEnd - 0.5, pivotId:pivot.id }), delta)
    if (delta < 0) for (const item of movable) if (targets[item.id] >= item.mins) delete targets[item.id]
  } else if (startDelta && !sleep && isJump(oldStart, newMins)) {
    // A new slot shouldn't drag the entire day with it.
    targets = pushOutTargets(movable, { pivotId:pivot.id, start:newMins, dur })
  } else if (sleep || dur !== oldDur) {
    if (!endDelta || oldEnd > 1440 || newEnd > 1440) return null
    delta = endDelta
    targets = delta > 0
      ? slideTargets(movable, followersOf(movable, { from: oldEnd - 0.5, pivotId:pivot.id }), delta)
      : closeGapTargets(movable, { at: oldEnd, gap: -delta, nowMins, skipId:pivot.id })
  } else if (delta > 0) {
    targets = slideTargets(movable, followersOf(movable, { from:oldStart - (pivot.isBlock ? 0.5 : 0), pivotId:pivot.id }), delta)
  } else if (pivot.isBlock) {
    targets = slideTargets(movable, movable.filter(t => t.mins >= oldStart && t.mins < oldEnd && !t.keeps && !t.done).map(t=>t.id), delta)
  } else {
    targets = pullUpTargets(movable, { from:oldStart, pivotId:pivot.id, delta, nowMins })
  }
  for (const id of Object.keys(targets)) if (targets[id] < (nowMins ?? 0)) delete targets[id]
  return Object.keys(targets).length ? { delta, targets } : null
}
