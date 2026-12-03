// src/lib/offWork.js
// ─────────────────────────────────────────────────────────────
// When do you usually leave work, and what gets brought in when you do?
//
// The "Off work" button on Today appears around the time you normally leave
// (worked out from your iPhone check-ins) and, tapped, starts your After Work
// routine: an "After Work" block from now, with the tasks you've filed
// under that routine lined up back to back inside it.
// ─────────────────────────────────────────────────────────────
import { distanceMeters } from './geofence.js'

const SAME_SPOT_M = 75
const pad = (n) => String(n).padStart(2, '0')
const dayKeyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const minsOf = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }

// The minute of the day you usually leave work, or null without enough to go
// on. Each weekday before today counts once: the end of the last stretch you
// spent at a work place that day (the moment a check-in elsewhere came in).
// The middle of the last `recent` such days, so one very late night doesn't
// drag it.
//   stops: checkinStops() output [{ key, lat, lng, start, end }]
//   workPlaces: [{ lat, lng }] — where your located blocks happen
export function usualLeaveMins(stops, workPlaces, { now = Date.now(), recent = 10, minDays = 3 } = {}) {
  const places = (workPlaces || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng))
  if (!places.length) return null
  const today = dayKeyOf(now)
  const lastLeave = new Map()   // day → departure ms
  for (const s of stops || []) {
    if (!s || !s.key || s.end == null || !Number.isFinite(s.start)) continue
    if (!places.some(p => distanceMeters(s, p) <= SAME_SPOT_M)) continue
    const day = dayKeyOf(s.start)
    if (day >= today || dayKeyOf(s.end) !== day) continue
    const wd = new Date(s.start).getDay()
    if (wd === 0 || wd === 6) continue
    if (!lastLeave.has(day) || s.end > lastLeave.get(day)) lastLeave.set(day, s.end)
  }
  const days = [...lastLeave.keys()].sort().slice(-recent)
  if (days.length < minDays) return null
  const mins = days.map(d => minsOf(lastLeave.get(d))).sort((a, b) => a - b)
  const mid = Math.floor(mins.length / 2)
  return mins.length % 2 ? mins[mid] : Math.round((mins[mid - 1] + mins[mid]) / 2)
}

// Line tasks up back to back from `startMins`, keeping their order.
//   tasks: [{ id, _mins, _dur }] → [{ id, start, dur }], plus the total length.
export function lineUpFrom(startMins, tasks, { defaultDur = 15 } = {}) {
  let cursor = startMins
  const placed = [...(tasks || [])]
    .sort((a, b) => (a._mins ?? 0) - (b._mins ?? 0))
    .map(t => { const dur = t._dur || defaultDur; const p = { id: t.id, start: cursor, dur }; cursor += dur; return p })
  return { placed, total: cursor - startMins }
}
