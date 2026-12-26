import { isFixed } from './fixed.js'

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
  let at = Math.max(start, min, ...parts.map(p => p.start + p.dur))
  for (const row of ordered.filter(r => r.at == null)) {
    for (;;) {
      const clash = others.find(x => x.start < at + row.dur && at < x.end)
      if (!clash) break
      if (clash.end > until) return { error: 'There is not enough room before ' + (clash.title || 'another scheduled task') + '. Nothing else was moved.' }
      at = clash.end
    }
    parts.push(part(row, at))
    at += row.dur
  }
  if (parts.some(p => p.start < start || p.start + p.dur > 1440)) return { error: 'These tasks would run past midnight.' }
  parts.sort((a, b) => a.start - b.start)
  return { layout: { start, parts, until, ...(base !== start ? { base } : {}) } }
}

// A block Bloom filled in for the day follows a late morning: the whole order
// slides to when the block really begins, once, unless something in it is done.
export function slideLayout(plan, scheduled, start) {
  if (!plan?.auto || !validMinute(start) || !validMinute(scheduled) || start <= plan.start) return null
  const by = start - plan.start
  const parts = plan.parts.map(({ host, ...p }) => ({ ...p, start: p.start + by }))
  if (parts.some(p => p.start + p.dur > 1440)) return null
  return { start, parts, base: scheduled }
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
// Where you do something doesn't keep it out of a block: a shower has Home on
// it. Only a place that starts the task by itself does (Work).
const placeStarts = c => !!c.location?.autoStart
export function protectedPartSource(c) {
  return !c || c.block || isFixed(c) || !!c.person || placeStarts(c) || !!c.startedAt || !!c.endedAt ||
    !!c.startExact || !!c.parked || !!c.openEndedTimer || !!c.extraSlots?.length || !!c.during?.length ||
    /^(c-pl-|c-app-|c-owntracks-|owntracks:)/i.test(c.id || '')
}

// A task you started or ended is at its real time. That alone doesn't take it
// out of its block, or the block's other tasks out of their order.
export const recordedPart = c => !!c && (!!c.startedAt || !!c.endedAt) &&
  !protectedPartSource({ ...c, startedAt:null, endedAt:null, startExact:null })

// A repeating task's own time that day: where you moved it, or its usual one.
export const ownTime = (id, time, moves) => validMinute(moves?.[id]) ? partsClock(moves[id]) : time ? time.slice(0, 5) : null

// The same source projection is used by the timeline, Calendar and reminder
// schedules. If another editor changed the task's clock or duration, or a
// recorded time now exists, show the real row rather than a stale placement.
export function placedPartClock(c, part) {
  if (!part || protectedPartSource(c) || !('baseTime' in part) || part.baseTime !== partSourceClock(c) ||
      part.dur !== Number(c.durationMins)) return null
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
  const live = current?.blocks || {}
  if (layout.parts.length) {
    const ids = new Set(layout.parts.map(p => p.id))
    for (const [other, entry] of Object.entries(live)) {
      const prior = entry?.layout
      if (other === host || !prior?.parts?.length) continue
      if (prior.parts.some(p => ids.has(p.id) || layout.parts.some(q => p.start < q.start + q.dur && q.start < p.start + p.dur))) return { status:'reserved' }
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
const observedMinute = (ts, date) => {
  if (!ts) return null
  const d = new Date(ts)
  const local = [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
  return local === date ? d.getHours() * 60 + d.getMinutes() : null
}

// One read-time guard serves Today, Calendar and reminders. A new appointment,
// changed parent, or changed source never lets a stored overlay mask its actual
// row. Drop only the projection; the last saved order remains available.
export function resolveContainerDay(layouts, date, { rows = [], events = [], moves = {}, removed = [] } = {}) {
  const saved = partsForDay(layouts, date)
  const hidden = new Set(removed)
  const byId = new Map(rows.filter(r => !hidden.has(r.id)).map(r => [r.id, r.recurring ? { ...r, time:ownTime(r.id, r.time, moves) } : r]))
  const startOf = r => clockMins(r.time)
  // A repeating task you moved or resized since is at its own time that day. The
  // others keep their order.
  const wentOwnWay = r => !!r?.recurring && !protectedPartSource(r)
  const hostStarts = Object.create(null)
  for (const r of byId.values()) {
    if (r.block && !placeStarts(r) && !r.startedAt && !r.endedAt && !isFixed(r)) hostStarts[r.id] = startOf(r)
  }
  const anchors = []
  for (const r of byId.values()) {
    const anchored = r.block ? (isFixed(r) || r.startedAt || r.endedAt || placeStarts(r)) : (r.recorded || r.done || protectedPartSource(r))
    if (!anchored) continue
    const observed = observedMinute(r.startedAt ?? r.openEndedTimer?.startAt, date)
    const start = observed ?? startOf(r)
    const ended = observedMinute(r.endedAt ?? r.openEndedTimer?.endAt, date)
    if (start != null) anchors.push({
      id:r.id, start, end:ended != null && ended > start ? ended : r.openEndedTimer?.startAt && !r.openEndedTimer.endAt ? 1440 : start + Math.max(1, r.durationMins || 30),
      title:r.text || r.title || 'a recorded or fixed task',
    })
    for (const slot of r.extraSlots || []) {
      const t = clockMins(slot.time)
      if (t != null) anchors.push({ id:r.id,start:t,end:t+Math.max(1,slot.durationMins || 30),title:r.text || 'a split task' })
    }
  }
  for (const e of events) {
    if (e.allDay || !e.startTime || !e.startDate || e.startDate > date || (e.endDate || e.startDate) < date) continue
    const start = e.startDate < date ? 0 : clockMins(e.startTime)
    const end = e.endDate > date ? 1440 : clockMins(e.endTime)
    if (start != null) anchors.push({ start,end:Math.max(start+1,end ?? start+30),title:e.label || e.title || 'a calendar appointment' })
  }
  const where = Object.create(null), hosts = Object.create(null), inactive = Object.create(null)
  for (const [id, plan] of Object.entries(saved.hosts)) {
    const own = new Set(plan.parts.map(p => p.id))
    if (hostStarts[id] !== (plan.base ?? plan.start)) {
      inactive[id] = 'The block’s scheduled start changed. Its tasks stay at their individual times until you save a new order.'
    } else if (plan.parts.some(p => !placedPartClock(byId.get(p.id),p) && !recordedPart(byId.get(p.id)) && !wentOwnWay(byId.get(p.id)))) {
      inactive[id] = 'One of these tasks was changed or recorded elsewhere. Their individual times take priority.'
    } else {
      const clash = anchors.find(a => a.id !== id && !own.has(a.id) && plan.parts.some(p => a.start < p.start + p.dur && p.start < a.end))
      if (clash) inactive[id] = 'A saved order would overlap ' + clash.title + '. Its tasks stay at their individual times.'
      else {
        hosts[id] = plan
        for (const p of plan.parts) if (placedPartClock(byId.get(p.id),p)) where[p.id] = saved.where[p.id]
      }
    }
  }
  // A repeating task can be a component too, as itself (Vivian, 2026-12-26). Its
  // time that day is its place in the block, read like any other move for the day.
  const partMoves = Object.create(null)
  for (const [id, p] of Object.entries(where)) if (byId.get(id)?.recurring) partMoves[id] = p.start
  return { where, hosts, inactive, savedHosts:saved.hosts, hostStarts, partMoves }
}
