// src/lib/clashes.js
// Two tasks that can't both happen: the second starts before the first ends
// (Rise and Shine 7:00–7:30, Walk Prince from 7:15). The timeline flags the
// later one and offers to move it to when the earlier one ends.
//
// Pure functions, so they can be tested without the app. Minutes count from
// midnight of the day.
//
// items: [{ id, mins, dur, fixed, title }]
//   Only plain tasks with a length go in. Time blocks are meant to hold other
//   things and are left out by the caller, and so is anything the timeline
//   already shows happening inside another task (a "meanwhile" or "during
//   this" entry).

const DAY_END = 24 * 60

const usable = (items) => (items || [])
  .filter(t => t && t.id != null && Number.isFinite(t.mins) && t.dur > 0)
  .map((t, i) => ({ ...t, _i: i }))
  .sort((a, b) => a.mins - b.mins || a._i - b._i)

// For each task that starts while another is still going, the one it runs
// into. When it runs into several, the one that ends last: moving past that
// one clears them all. Returns Map(laterId → { withId, until, overlap }).
export function findClashes(items) {
  const list = usable(items)
  const out = new Map()
  for (let j = 0; j < list.length; j++) {
    const b = list[j]
    let best = null
    for (let i = 0; i < j; i++) {
      const a = list[i]
      const aEnd = a.mins + a.dur
      if (a.mins <= b.mins && aEnd > b.mins && (!best || aEnd > best.mins + best.dur)) best = a
    }
    if (best) {
      const until = best.mins + best.dur
      out.set(b.id, { withId: best.id, until, overlap: Math.min(until, b.mins + b.dur) - b.mins })
    }
  }
  return out
}

// What a tap on the fix moves. The later task starts when the earlier one
// ends; anything that then runs into it moves along after it in turn, and
// stops at the first thing with a fixed time (that one stays put and is
// flagged again). When the later task has a fixed time and the earlier one
// does not, the earlier one moves to end when the later one starts instead.
// Nothing moves past midnight: then there is no fix to offer.
//
// walls: [{ id, mins, dur }] things that keep their time but aren't in
// `items` (an event that became a time block, coffee at 9 with Breakfast
// inside it). When pushing the later task along would land something on a
// wall, the earlier task moves earlier instead, if it can.
// gap: minutes to leave between the two (getting from one place to the
// other, lib/placeClash.js). The later task starts that long after the
// earlier one ends, or the earlier one ends that long before.
// Returns { moves: [{ id, from, to }] } or null.
export function planClashFix(items, laterId, withId, { walls = [], gap = 0 } = {}) {
  const list = usable(items)
  const b = list.find(t => t.id === laterId)
  const a = list.find(t => t.id === withId)
  if (!a || !b) return null
  const aEnd = a.mins + a.dur + Math.max(0, gap || 0)
  const W = (walls || []).filter(w => w && Number.isFinite(w.mins) && w.dur > 0 && w.id !== a.id && w.id !== b.id)
  const durOf = (id) => (list.find(t => t.id === id) || {}).dur || 0
  const onWall = (moves) => moves.some(m => W.some(w => m.to < w.mins + w.dur && m.to + durOf(m.id) > w.mins))
  const earlier = () => {
    if (a.fixed) return null
    const to = b.mins - a.dur - Math.max(0, gap || 0)
    if (to < 0) return null
    const moves = [{ id: a.id, from: a.mins, to }]
    return onWall(moves) ? null : { moves }
  }
  if (!b.fixed) {
    if (aEnd + b.dur > DAY_END) return null
    const moves = [{ id: b.id, from: b.mins, to: aEnd }]
    const moved = new Set([a.id, b.id])
    const queue = [{ start: aEnd, end: aEnd + b.dur }]
    while (queue.length && moves.length < 50) {
      const m = queue.shift()
      const hit = list.filter(n => !moved.has(n.id) && n.mins >= m.start && n.mins < m.end)
      for (const n of hit) {
        if (n.fixed) continue
        const to = Math.max(m.end, ...queue.map(q => q.end))
        if (to + n.dur > DAY_END) return null
        moves.push({ id: n.id, from: n.mins, to })
        moved.add(n.id)
        queue.push({ start: to, end: to + n.dur })
      }
    }
    if (onWall(moves)) return earlier() || { moves }
    return { moves }
  }
  return earlier()
}

// A time you are about to save (in the editor), against the rest of the day.
// Only an overlap the timeline would flag counts: one that starts inside the
// other but runs past its end, either way round. Something wholly inside
// another task shows "meanwhile" inside it instead and is not a clash.
// Returns the tasks it would run into, earliest first.
export function clashesForTime(items, { id = null, mins, dur }) {
  if (!Number.isFinite(mins) || !(dur > 0)) return []
  const end = mins + dur
  return usable(items).filter(t => {
    if (t.id === id) return false
    const tEnd = t.mins + t.dur
    if (!(t.mins < end && tEnd > mins)) return false
    const inside = (t.mins >= mins && tEnd <= end) || (mins >= t.mins && end <= tEnd)
    return !inside
  })
}

// "Keep both" is remembered for that pair at those times. If either one moves,
// the overlap is new and is flagged again.
export function keepKey(earlier, later) {
  return `${earlier.id}@${earlier.mins}>${later.id}@${later.mins}`
}
