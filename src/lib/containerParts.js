// Day-level layouts annotate schedule rows; they never replace those rows.
const validMinute = n => Number.isInteger(n) && n >= 0 && n < 1440
export const partsClock = n => validMinute(n)
  ? String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
  : null

export function partsForDay(layouts, date) {
  const where = Object.create(null)
  const hosts = Object.create(null)
  for (const [id, layout] of Object.entries(layouts?.[date] || {})) {
    if (!validMinute(layout?.start) || !Array.isArray(layout.parts)) continue
    const members = layout.parts.filter(p => typeof p?.id === 'string' && p.id !== id && validMinute(p.start) &&
      Number.isInteger(p.dur) && p.dur > 0 && p.start >= layout.start && p.start + p.dur <= 1440 && !where[p.id])
    if (!members.length) continue
    hosts[id] = { start: layout.start, parts: members, end: Math.max(...members.map(p => p.start + p.dur)),
      ...(validMinute(layout.base) ? { base: layout.base } : {}), ...(Number.isInteger(layout.until) ? { until: layout.until } : {}), ...(layout.auto ? { auto: true } : {}) }
    for (const p of members) where[p.id] = { ...p, host: id }
  }
  return { where, hosts }
}

// Prospective validation. Every other timed item keeps its place. A switch
// in the container is not permission to move a meeting or rewrite history.
export function packContainer(start, ordered, occupied, min = 0) {
  if (!validMinute(start) || start < min) return { error: 'This block has already started. Its recorded schedule stays as it is.' }
  const parts = []
  const ids = new Set()
  let at = start
  for (const row of ordered) {
    if (!row?.id || ids.has(row.id) || row.locked || !Number.isInteger(row.dur) || row.dur <= 0) {
      return { error: 'Only flexible tasks with a duration that have not started can be rearranged.' }
    }
    ids.add(row.id)
    parts.push({ id:row.id, start:at, dur:row.dur, ...('baseTime' in row ? { baseTime:row.baseTime } : {}) })
    at += row.dur
  }
  if (at > 1440) return { error: 'These tasks would run past midnight.' }
  const clash = occupied.find(x => !ids.has(x.id) && Number.isFinite(x.start) && x.start < at && start < x.end)
  if (clash) return { error: 'There is not enough room before ' + (clash.title || 'another scheduled task') + '. Nothing else was moved.' }
  return { layout: { start, parts } }
}

// Arranging a block that is already under way (Vivian, 2026-12-26: "why can't
// I click on components"). What happened keeps its place: a row with `at` stays
// there. The rest go one after another in the order given, from `min` (now) on,
// stepping around what else is on, and the block keeps its start and its end.
//   base    the block's scheduled start, when today it began at another time
//   until   when the block was due to end
export function packRunning(start, ordered, occupied, { min = 0, base = start, until = start } = {}) {
  if (!validMinute(start)) return { error: 'This block has no start time to arrange from.' }
  const ids = new Set(ordered.map(r => r?.id))
  if (ids.size !== ordered.length || ordered.some(r => !r?.id || !Number.isInteger(r.dur) || r.dur <= 0)) {
    return { error: 'Only tasks with a duration can be components.' }
  }
  const part = (row, at) => ({ id:row.id, start:at, dur:row.dur, ...('baseTime' in row ? { baseTime:row.baseTime } : {}) })
  const parts = ordered.filter(r => r.at != null).map(r => part(r, r.at))
  const others = occupied.filter(x => !ids.has(x.id) && Number.isFinite(x.start))
  // One with a fixed time is stepped around, not waited for.
  const pinned = new Set(ordered.filter(r => r.at != null && r.fixed).map(r => r.id))
  let at = Math.max(start, min, ...parts.filter(p => !pinned.has(p.id)).map(p => p.start + p.dur))
  for (const p of parts) if (pinned.has(p.id)) others.push({ id:p.id, start:p.start, end:p.start + p.dur, hard:true })
  // The next opening among `wall`, from `from`.
  const opening = (from, dur, wall) => {
    for (;;) {
      const clash = wall.find(x => x.start < from + dur && from < x.end)
      if (!clash) return from
      from = clash.end
    }
  }
  for (const row of ordered.filter(r => r.at == null)) {
    // Beside everything else when the block has room; if not, only what can't
    // move (`hard`) is stepped around. A pick is never turned down for room.
    let spot = opening(at, row.dur, others)
    if (spot + row.dur > until) spot = opening(at, row.dur, others.filter(x => x.hard))
    parts.push(part(row, spot))
    at = spot + row.dur
  }
  if (parts.some(p => p.start < start || p.start + p.dur > 1440)) return { error: 'These tasks would run past midnight.' }
  parts.sort((a, b) => a.start - b.start)
  return { layout: { start, parts, until, ...(base !== start ? { base } : {}) } }
}

// A block Bloom filled in for the day follows a late morning: the whole order
// slides to when the block really begins, once, unless something in it is done.
export function slideLayout(plan, scheduled, start) {
  return plan?.auto && start > plan.start ? movedLayout(plan, scheduled, start) : null
}
// The whole order, begun at `start` instead.
export function movedLayout(plan, scheduled, start) {
  if (!validMinute(start) || !validMinute(scheduled)) return null
  const by = start - plan.start
  const parts = plan.parts.map(({ host, ...p }) => ({ ...p, start: p.start + by }))
  if (parts.some(p => p.start + p.dur > 1440)) return null
  return { start, parts, base: scheduled, ...(Number.isInteger(plan.until) ? { until: plan.until + by } : {}) }
}

// One component begun at `at`, whatever time it had (Vivian, 2026-12-27: Focus Now
// "is supposed to shift that task to the time the focus now starts"). It stays in
// its block, which reaches back to it if that's earlier. What it would run into
// goes right after it; `settled` ones already happened and aren't moved.
export function startPart(plan, scheduled, id, at, settled = new Set(), end = null) {
  const mine = plan?.parts?.find(p => p.id === id)
  if (!mine || !validMinute(at) || !validMinute(scheduled)) return null
  const bare = ({ host, ...p }) => p
  let next = at + mine.dur
  const parts = [{ ...bare(mine), start: at }]
  for (const p of plan.parts.filter(p => p.id !== id).sort((a, b) => a.start - b.start)) {
    const late = !settled.has(p.id) && p.start + p.dur > at && p.start < next
    parts.push({ ...bare(p), start: late ? next : p.start })
    if (late) next += p.dur
  }
  if (parts.some(p => p.start + p.dur > 1440)) return null
  const start = Math.min(plan.start, at), until = plan.until ?? end
  return { start, parts: parts.sort((a, b) => a.start - b.start), ...(Number.isInteger(until) ? { until } : {}), ...(start !== scheduled ? { base: scheduled } : {}) }
}

// One owner/day record makes a component reservation atomic even across
// different blocks. Individual host revisions still let disjoint edits rebase.
export const PARTS_PREFIX = 'container-parts:v2:'
export const containerPartKey = date => PARTS_PREFIX + date
export function parsePartKey(key) {
  if (typeof key !== 'string' || !key.startsWith(PARTS_PREFIX)) return null
  const date = key.slice(PARTS_PREFIX.length)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null
}
export const validPartHost = id => typeof id === 'string' && !!id && !['__proto__', 'constructor', 'prototype'].includes(id)
export const partRevision = (value, host) => value?.blocks?.[host]?.rev ?? null
export const partSourceClock = row => row?.time ? row.time.slice(0, 5) : null
// Any task can be a component of any block, with no list of exceptions (Vivian,
// 2026-12-26). The one thing that isn't moved is what already happened: a task
// you started or ended, a running timer, or a trip or place your phone logged is
// at its real time.
export const recordedPart = c => !!c && !c.block && (!!c.startedAt || !!c.endedAt || !!c.startExact ||
  !!c.openEndedTimer || /^(c-pl-|c-app-|c-owntracks-|owntracks:)/i.test(c.id || ''))

// How long a component is: its own length, or half an hour when it has none.
export const partLen = c => { const n = Math.round(Number(c?.durationMins)); return n > 0 ? n : 30 }

// A repeating task's own time that day: where you moved it, or its usual one.
export const ownTime = (id, time, moves) => validMinute(moves?.[id]) ? partsClock(moves[id]) : time ? time.slice(0, 5) : null

// The same source projection is used by the timeline, Calendar and reminder
// schedules. If another editor changed the task's clock or duration, or a
// recorded time now exists, show the real row rather than a stale placement.
export function placedPartClock(c, part) {
  if (!part || !c || c.block || recordedPart(c) || !('baseTime' in part) || part.baseTime !== partSourceClock(c) ||
      part.dur !== partLen(c)) return null
  return partsClock(part.start)
}

export function containerLayoutMap(rows) {
  const layouts = Object.create(null)
  for (const row of Object.values(rows || {})) {
    const date = parsePartKey(row?.key)
    if (!date) continue
    const day = layouts[date] ||= Object.create(null)
    for (const [host, entry] of Object.entries(row.value?.blocks || {})) {
      if (validPartHost(host) && entry?.layout) day[host] = entry.layout
    }
  }
  return layouts
}

export function proposeDayLayout(current, host, expected, layout, rev) {
  if (!validPartHost(host) || partRevision(current, host) !== expected) return { status:'conflict' }
  const live = { ...(current?.blocks || {}) }
  if (layout.parts.length) {
    const ids = new Set(layout.parts.map(p => p.id))
    for (const [other, entry] of Object.entries(live)) {
      const prior = entry?.layout
      if (other === host || !prior?.parts?.length) continue
      // A task is in one block at a time: picked for this one, it leaves that one.
      const left = prior.parts.filter(p => !ids.has(p.id))
      if (left.some(p => p.id !== host && layout.parts.some(q => q.id !== other && p.start < q.start + q.dur && q.start < p.start + p.dur))) return { status:'reserved' }
      if (left.length !== prior.parts.length) live[other] = { rev, layout: left.length ? { ...prior, parts:left } : null }
    }
  }
  return { status:'ready', value:{ rev, blocks:{ ...live, [host]:{ rev, layout:layout.parts.length ? layout : null } } } }
}

const clockMins = time => {
  if (typeof time !== 'string' || !/^\d{1,2}:\d{2}/.test(time)) return null
  const [h, m] = time.split(':').map(Number)
  const n = h * 60 + m
  return validMinute(n) ? n : null
}

// How far a component's own time can be from its block and still be in it.
const NEAR = 30

// One reading serves Today, Calendar and reminders. A block always holds its
// components (Vivian, 2026-12-28, of Night routine drawn empty under its own
// tasks, 4 minutes after the day had slid: "How come night routine ... isn't
// encompassing those tasks"). So when the block's start changes they come along;
// one that was moved, or really happened, at another time is held at that time,
// and the block reaches to it; one made longer moves what it would run into. Only
// one that's now well away from the block (NEAR) or off the day is out of it, and
// never takes the others with it.
export function resolveContainerDay(layouts, date, { rows = [], moves = {}, removed = [] } = {}) {
  const saved = partsForDay(layouts, date)
  const hidden = new Set(removed)
  const byId = new Map(rows.filter(r => !hidden.has(r.id)).map(r => [r.id, r.recurring ? { ...r, time:ownTime(r.id, r.time, moves) } : r]))
  const hostStarts = Object.create(null)
  for (const r of byId.values()) hostStarts[r.id] = clockMins(r.time)   // any task can hold components, not only a time block
  const where = Object.create(null), hosts = Object.create(null), inactive = Object.create(null)
  // One that is itself a component is placed after what holds it, and goes where that puts it.
  const outer = (id, seen = []) => { const up = saved.where[id]?.host; return !up || seen.includes(up) ? seen.length : outer(up, [...seen, up]) }
  for (const [id, plan] of Object.entries(saved.hosts).sort((a, b) => outer(a[0]) - outer(b[0]))) {
    if (where[id]) hostStarts[id] = where[id].start
    const scheduled = hostStarts[id]
    if (scheduled == null) {
      inactive[id] = 'This has no time on this day, so its tasks are at their own times.'
      continue
    }
    const by = scheduled - (plan.base ?? plan.start)
    let start = plan.start + by
    if (!validMinute(start)) start = scheduled
    // Never past midnight: they come along as far as there's room.
    const ride = Math.min(by, 1440 - plan.end)
    let end = Math.min(1440, Math.max(plan.until != null ? plan.until + by : 0, start + (Math.round(Number(byId.get(id)?.durationMins)) || 0)))
    const near = (a, b) => a <= end + NEAR && b >= start - NEAR
    const inside = [], away = []
    let grew = false
    for (const p of plan.parts) {
      const r = byId.get(p.id)
      if (!r) continue                                   // off the day
      const dur = partLen(r), own = clockMins(r.time)
      const now = { ...p, dur, baseTime:partSourceClock(r) }
      const happened = !r.recurring && recordedPart(r)   // a one-off's time is when it really was
      if (own != null && (r.block || happened || ('baseTime' in p && p.baseTime !== now.baseTime))) { away.push({ ...now, start:own }); continue }
      if (dur > p.dur) grew = true
      // One already done, or with a fixed time, isn't moved by the block moving.
      const stays = (r.recorded || r.done || r.fixed === true) && near(p.start, p.start + dur)
      inside.push({ ...now, start:Math.max(0, Math.min(stays ? p.start : p.start + ride, 1440 - dur)), stays })
    }
    inside.sort((a, b) => a.start - b.start)
    if (grew) inside.forEach((p, i) => {
      const before = inside[i - 1]
      if (before && !p.stays && p.start < before.start + before.dur) p.start = Math.min(before.start + before.dur, 1440 - p.dur)
    })
    const parts = []
    const hold = ({ stays, ...p }) => { parts.push(p); start = Math.min(start, p.start); end = Math.max(end, p.start + p.dur) }
    inside.forEach(hold)
    // Each one held can bring the next within reach.
    for (let next; (next = away.findIndex(p => near(p.start, p.start + p.dur))) >= 0;) hold(away.splice(next, 1)[0])
    if (!parts.length) continue
    parts.sort((a, b) => a.start - b.start)
    hosts[id] = { start, parts, end:Math.max(...parts.map(p => p.start + p.dur)),
      ...(start !== scheduled ? { base:scheduled } : {}), ...(plan.until != null ? { until:Math.min(1440, plan.until + by) } : {}), ...(plan.auto ? { auto:true } : {}) }
    for (const p of parts) where[p.id] = { ...p, host:id }
  }
  // A repeating task can be a component too, as itself (Vivian, 2026-12-26). Its
  // time that day is its place in the block, read like any other move for the day.
  const partMoves = Object.create(null)
  for (const [id, p] of Object.entries(where)) if (byId.get(id)?.recurring) partMoves[id] = p.start
  return { where, hosts, inactive, savedHosts:saved.hosts, hostStarts, partMoves }
}
