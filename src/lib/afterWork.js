// src/lib/afterWork.js
// The evening while you're still at work, and getting it back once you're home.
//
// Vivian (2026-12-10): "It has my location, having not left work, everything
// not pinned should teleport to the saved tasks as an 'after work' block. To
// be added back depending on how late I get back home. The addition depends on
// remaining time before I need to sleep to attend my earliest pinned task the
// next day. If anything was a pinned task, it stays."
//
// Today.jsx takes the unpinned tasks planned after Work off the day (they wait
// in Saved tasks, under After work) and, once you're home, asks refillPlan
// where they go. Pure, so it is unit-tested.

// Where the waiting tasks go when you get home. They keep their order. Each
// goes at the first free time from `from` that doesn't overlap anything still
// on the day (`walls`), and only if it ends by `until` (when you need to start
// getting ready for bed). One that doesn't fit stays waiting, and a shorter
// one after it can still go in.
//   tasks: [{ id, dur, mins }]   mins: when it was planned, for the order
//   walls: [{ mins, dur }]       what stays on the day (pinned things, meds)
// → { placed: { id: minutes }, left: [ids] }
export function refillPlan(tasks, { from, until, walls = [] } = {}) {
  const placed = {}, left = []
  if (!Number.isFinite(from) || !Number.isFinite(until)) return { placed, left: (tasks || []).map(t => t.id) }
  const busy = (walls || []).filter(w => w && Number.isFinite(w.mins))
    .map(w => ({ s: w.mins, e: w.mins + Math.max(0, w.dur || 0) }))
  const order = [...(tasks || [])].filter(t => t && t.id != null)
    .map((t, i) => ({ ...t, _i: i }))
    .sort((a, b) => (a.mins ?? Infinity) - (b.mins ?? Infinity) || a._i - b._i)
  let cursor = from
  for (const t of order) {
    const dur = Math.max(5, t.dur || 0)
    let at = cursor
    for (let guard = 0; guard < 50; guard++) {
      const hit = busy.find(w => w.s < at + dur && w.e > at)
      if (!hit) break
      at = hit.e
    }
    if (at + dur > until) { left.push(t.id); continue }
    placed[t.id] = at
    busy.push({ s: at, e: at + dur })
    cursor = at + dur
  }
  return { placed, left }
}
