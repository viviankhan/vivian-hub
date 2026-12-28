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
//   items: [{ id, mins, dur, isBlock, keeps, done, trip, place, busy, meal, person, med }]
//     mins/dur  start and length in minutes from midnight
//     isBlock   a time block (Work); it is a container, so it moves but never
//               steps around anything inside it
//     keeps     pinned: never moves, and nothing that moves may land on it
//     done      ticked off by hand: it happened where it was, so it stays
//     trip      it gets you somewhere (the walk to coffee)
//     place     where it is (lib/placeClash.js placeOf), for the time to get between places
//     busy, meal, person, med   cues that it can't be split (lib/fixed.js splitAround)
//
// Pure: no clock, no storage. tests/slideDay.test.mjs.
// ─────────────────────────────────────────────────────────────
import { splitAround, roomBetween, splitRoom } from './fixed.js'

const endOf = (x) => x.mins + Math.max(0, x.dur || 0)
const overlaps = (s, e, w) => s < endOf(w) && e > w.mins
// A trip that gets you to a pinned event (the walk to Bravo before coffee at
// 9:15) ends at or just before it. Running late, it can't sensibly step to
// after the coffee: it stays where the slide puts it, and the day's clash
// flag shows that you'll be late for the event. Only a trip: anything else
// that now runs into something fixed ends before it (Vivian, 2026-12-28, of a
// task slid four minutes onto an appointment: "A flexible task should end
// before a fixed one").
const LEAD_IN = 10

// Running late: move `moverIds` later (or earlier) by `delta`, keeping their
// spacing. A task that would now land on something pinned is split around it
// when it can be (lib/fixed.js splitAround: the first part ends before it with
// time to get there, the rest comes after), else steps to just after it, and
// anything that was going to follow it is pushed along behind it.
//   fix: ids of tasks that already run into something pinned where they are,
//        to be split or stepped the same way without moving (delta may be 0)
// Returns { targets: { id: newStart }, splits: [{ id, before: { start, dur }, after: { start, dur }, wallId }] }
export function slidePlan(items, moverIds, delta, { fix = [] } = {}) {
  const list = (items || []).filter(x => x && x.id != null && Number.isFinite(x.mins))
  const ids = new Set(moverIds || []), fixIds = new Set(fix || [])
  const movers = list.filter(x => (ids.has(x.id) || fixIds.has(x.id)) && !x.keeps && !x.done)
  const walls = list.filter(x => x.keeps && !ids.has(x.id) && !fixIds.has(x.id) && (x.dur || 0) > 0)
  const out = {}, splits = []
  for (const m of movers) out[m.id] = m.mins + (ids.has(m.id) ? delta : 0)
  if ((!delta && !fixIds.size) || !walls.length) return { targets: out, splits }
  // Tasks only: a block is a frame for the day, and pinned events sit inside it.
  const tasks = movers.filter(m => !m.isBlock).sort((a, b) => a.mins - b.mins)
  const stepped = []                                   // { id, start, end } of tasks that had to step aside
  const clear = (m, s, dur) => {
    for (let i = 0; i < walls.length + stepped.length + 1; i++) {
      const w = walls.find(x => overlaps(s, s + dur, x))
      if (w) { s = endOf(w) + roomBetween(m.place, w.place); continue }
      const p = stepped.find(x => s < x.end && s + dur > x.start)
      if (p) { s = p.end; continue }
      break
    }
    return s
  }
  for (const m of tasks) {
    const dur = Math.max(5, m.dur || 0)
    let s = out[m.id], split = null
    // Already on a pinned thing before the move (planned during a class): leave that alone.
    // One being fixed in place is there to be taken off it, unless it was planned to start during it.
    const wasOn = new Set(walls.filter(w => overlaps(m.mins, m.mins + dur, w) && !(fixIds.has(m.id) && m.mins < w.mins)).map(w => w.id))
    const leadsInto = new Set(m.trip ? walls.filter(w => w.mins >= endOf(m) && w.mins - endOf(m) <= LEAD_IN).map(w => w.id) : [])
    for (let i = 0; i < walls.length + stepped.length + 1; i++) {
      const w = walls.find(x => !wasOn.has(x.id) && !leadsInto.has(x.id) && overlaps(s, s + dur, x))
      if (w) {
        const room = roomBetween(m.place, w.place), parts = splitAround({ ...m, start: s, dur }, w, splitRoom(m.place, w.place))
        if (parts) { split = { id: m.id, before: parts.before, after: { ...parts.after, start: clear(m, parts.after.start, parts.after.dur) }, wallId: w.id }; break }
        s = endOf(w) + room; continue
      }
      const p = stepped.find(x => s < x.end && s + dur > x.start && !(m.mins < x.origEnd && m.mins + dur > x.origStart))
      if (p) { s = p.end; continue }
      break
    }
    if (split) { splits.push(split); stepped.push({ id: m.id, start: split.after.start, end: split.after.start + split.after.dur, origStart: m.mins, origEnd: m.mins + dur }) }
    else if (s !== out[m.id]) stepped.push({ id: m.id, start: s, end: s + dur, origStart: m.mins, origEnd: m.mins + dur })
    out[m.id] = s
  }
  return { targets: out, splits }
}
// The same, as only where each mover goes.
export const slideTargets = (items, moverIds, delta) => slidePlan(items, moverIds, delta).targets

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

// You're in the middle of `pivotId` (Focus is timing it) and it now runs until
// `end`: it hasn't ended, whatever the plan said. What it runs into goes right
// after it, in order, stepping past anything pinned (pushOutTargets); the rest
// of the day stays. `end` is rounded up to the next five minutes, so a step
// that runs long moves the day once in five minutes, not every minute, and
// nothing moves to earlier than it is. Vivian (2026-12-28), of "Walk Prince
// starting now" while Focus had her on Dental hygiene with four steps to go:
// "I'm still clearly not able to do that or wanting to do that yet".
// Returns { id: newStart }.
export function runsIntoTargets(items, { pivotId = null, start, end } = {}) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return {}
  const to = Math.ceil(end / 5) * 5
  const list = (items || []).filter(x => x && x.id != null && x.id !== pivotId && Number.isFinite(x.mins) && !x.started)
  const out = pushOutTargets(list, { pivotId, start, dur: to - start })
  for (const [id, m] of Object.entries(out)) {
    const x = list.find(i => i.id === id)
    if (!x || !(m > x.mins)) delete out[id]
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

// Where the morning's Sleep band ends: at the first thing after it starts.
// Something planned before Sleep's end brings the end in; with nothing before
// it, Sleep runs on to the next thing if that starts within three hours.
// Anything in the first hour of Sleep (meds at bedtime) doesn't count.
//   band: { start, end } in minutes of the day   starts: minutes of everything else
// → the new end, or null to leave it.
export const SLEEP_REACH_MINS = 180
export function sleepEndAt(band, starts = []) {
  if (!band || !Number.isFinite(band.start) || !Number.isFinite(band.end)) return null
  const after = (starts || []).filter(m => Number.isFinite(m) && m >= band.start + 60).sort((a, b) => a - b)
  const next = after[0]
  if (next == null || next === band.end) return null
  if (next < band.end) return next
  return next - band.end <= SLEEP_REACH_MINS ? next : null
}

// Plan dependent moves without eating unused gaps. Containers are frames,
// not busy time. The first task in a container can carry its frame and
// a directly moved container carries its flexible contents.
export function manualScheduleShift(items, { pivot, newMins, newDuration, newId, nowMins = null }) {
  const oldStart = pivot?.mins
  if (!Number.isFinite(oldStart) || !Number.isFinite(newMins)) return null
  const oldDur = Math.max(0, Number(pivot.dur) || 0)
  const dur = newDuration === undefined ? oldDur : Math.max(0, Number(newDuration) || 0)
  const oldEnd = oldStart + oldDur, newEnd = newMins + dur
  const startDelta = newMins - oldStart, endDelta = newEnd - oldEnd
  if ((!startDelta && !endDelta) || (nowMins != null && oldEnd < nowMins && newEnd <= nowMins)) return null
  const sleep = isSleepItem(pivot)
  const rows = (items || []).filter(x => x && x.id !== pivot.id && x.id !== newId && Number.isFinite(x.mins))
    .sort((a,b) => a.mins - b.mins || Number(!a.isBlock) - Number(!b.isBlock))
  const contains = (block, x) => x.mins >= block.mins && x.mins < endOf(block)
  const carriesContents = pivot.isBlock && !sleep && startDelta !== 0
  const protectedRow = x => x.keeps || x.done || x.started
  const walls = rows.filter(x=>!x.isBlock && protectedRow(x) && endOf(x)>x.mins)
  const targets = {}
  const carriedIds = new Set()
  const limit = nowMins ?? 0
  const roomFor = (x, start) => {
    if (x.isBlock) return start
    for (let i = 0; i < walls.length; i++) {
      const wall = walls.find(w => w.id !== x.id && !overlaps(x.mins, endOf(x), w) &&
        overlaps(start, start + Math.max(1, x.dur || 0), w))
      if (!wall) break
      start = endOf(wall)
    }
    return start
  }
  const place = (x, start) => {
    if (start >= limit && start < 1440 && x.mins !== start) targets[x.id] = start
  }

  if (startDelta && !sleep) {
    for (const x of rows) {
      if (protectedRow(x)) continue
      if (carriesContents && contains(pivot, x)) {
        carriedIds.add(x.id)
        place(x, roomFor(x, x.mins + startDelta))
      } else if (x.isBlock && contains(x, pivot) && (x.mins === oldStart ||
        (!pivot.isBlock && !rows.some(t => !t.isBlock && contains(x,t) && t.mins < oldStart)))) {
        // Editing the opening task also offers moving its enclosing frame.
        // An unrelated task later in a block never drags the frame with it.
        carriedIds.add(x.id)
        place(x, x.mins + startDelta)
      }
    }
  }

  if (endDelta > 0) {
    const jump = !sleep && isJump(oldStart, newMins)
    const from = jump ? newMins : (pivot.isBlock || sleep ? oldEnd : oldStart)
    let reach = newEnd
    let oldReach = jump ? newMins : oldEnd
    for (const x of rows) {
      if (carriedIds.has(x.id)) {
        if (!x.isBlock && targets[x.id] != null) {
          oldReach = Math.max(oldReach, endOf(x))
          reach = Math.max(reach, targets[x.id] + (x.dur || 0))
        }
        continue
      }
      if (x.mins < from || protectedRow(x) || endOf(x) <= limit || x.mins >= reach) continue
      if (x.isBlock) {
        // A following container can move with the task it opens on, without
        // its empty span itself pushing anything off the schedule.
        const opening = rows.find(t=>!t.isBlock && t.mins === x.mins)
        if (!opening || !protectedRow(opening)) {
          const blend = Math.max(0, oldReach - x.mins)
          const at = Math.max(x.mins, reach - blend, limit)
          place(x, opening ? roomFor(opening, at) : at)
        }
        continue
      }
      // Preserve what was already overlapping; only new conflicts use up time.
      const oldOverlap = Math.max(0, oldReach - x.mins)
      const at = roomFor(x, Math.max(x.mins, reach - oldOverlap, limit))
      place(x, at)
      if (targets[x.id] != null) {
        oldReach = Math.max(oldReach, endOf(x))
        reach = Math.max(reach, at + (x.dur || 0))
      }
    }
  } else if (endDelta < 0 && oldEnd <= 1440 && newEnd <= 1440 && newEnd >= oldStart) {
    // Pull a contiguous run earlier, but never turn an existing break into
    // extra work or move followers past a fixed/completed/started task.
    let edge = oldEnd
    for (const x of rows) {
      if (x.mins < oldEnd || x.isBlock || carriedIds.has(x.id)) continue
      if (x.mins > edge || protectedRow(x)) break
      const at = roomFor(x, Math.max(x.mins + endDelta, limit))
      if (at < x.mins) place(x, at)
      edge = Math.max(edge, endOf(x))
    }
    for (const x of rows) if (x.isBlock && !protectedRow(x) && !carriedIds.has(x.id)) {
      const opening = rows.find(t=>!t.isBlock && t.mins === x.mins && targets[t.id] != null)
      if (opening) place(x, targets[opening.id])
    }
  }
  return Object.keys(targets).length ? { delta:endDelta || startDelta, targets } : null
}
