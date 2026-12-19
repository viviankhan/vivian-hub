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
    hosts[id] = { start: layout.start, parts: members, end: Math.max(...members.map(p => p.start + p.dur)) }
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
export function protectedPartSource(c) {
  return !c || c.block || isFixed(c) || !!c.person || !!c.location || !!c.startedAt || !!c.endedAt ||
    !!c.startExact || !!c.parked || !!c.openEndedTimer || !!c.extraSlots?.length || !!c.during?.length ||
    /^(c-pl-|c-app-|c-owntracks-|owntracks:)/i.test(c.id || '')
}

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
    const end = Math.max(...layout.parts.map(p => p.start + p.dur))
    for (const [other, entry] of Object.entries(live)) {
      const prior = entry?.layout
      if (other === host || !prior?.parts?.length) continue
      const priorEnd = Math.max(...prior.parts.map(p => p.start + p.dur))
      if (prior.parts.some(p => ids.has(p.id)) || (prior.start < end && layout.start < priorEnd)) return { status:'reserved' }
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
  const byId = new Map(rows.filter(r => !hidden.has(r.id)).map(r => [r.id,r]))
  const startOf = r => r.recurring && validMinute(moves[r.id]) ? moves[r.id] : clockMins(r.time)
  const hostStarts = Object.create(null)
  for (const r of byId.values()) {
    if (r.block && !r.location && !r.startedAt && !r.endedAt && !isFixed(r)) hostStarts[r.id] = startOf(r)
  }
  const anchors = []
  for (const r of byId.values()) {
    const anchored = r.block ? (isFixed(r) || r.startedAt || r.endedAt || r.location) : (r.recorded || r.done || protectedPartSource(r))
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
    if (hostStarts[id] !== plan.start) {
      inactive[id] = 'The block’s scheduled start changed. Its tasks stay at their individual times until you save a new order.'
    } else if (plan.parts.some(p => !placedPartClock(byId.get(p.id),p))) {
      inactive[id] = 'One of these tasks was changed or recorded elsewhere. Their individual times take priority.'
    } else {
      const clash = anchors.find(a => a.id !== id && !own.has(a.id) && a.start < plan.end && plan.start < a.end)
      if (clash) inactive[id] = 'A saved order would overlap ' + clash.title + '. Its tasks stay at their individual times.'
      else {
        hosts[id] = plan
        for (const p of plan.parts) where[p.id] = saved.where[p.id]
      }
    }
  }
  return { where, hosts, inactive, savedHosts:saved.hosts, hostStarts }
}
