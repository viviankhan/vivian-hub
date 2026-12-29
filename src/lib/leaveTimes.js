// src/lib/leaveTimes.js
// How long it really takes you to get from one place to another, door to door,
// and a reminder that says so before something with a set time.
//
// Vivian (2026-12-29): Bloom "should be extrapolating how long my transition
// times are so that it can do a reminder like 'you have [a meeting] at 9. It
// normally takes you x mins after leaving your apartment to get there.'"
//
//   usualTrips(stops)        → [{ from, to, mins, n }]  from the check-ins
//   whereItIs(row, blocks)   → { lat, lng } of a planned thing, or null
//   leaveReminders(ctx)      → reminders for the cloud queue (lib/notifications.js)
//
// A trip runs from the first check-in away from one place to the first one at
// the next, so a parking lot, a bus and the walk between are all in it. "Normally"
// is the middle one of at least ENOUGH trips; with fewer, nothing is said.
// Each reminder carries the place it's about leaving, and send-reminders only
// sends it if your last check-in is there: once you've left, or if you started
// the day somewhere else, it stays quiet.
// Pure: tests/leaveTimes.test.mjs.
import { distanceMeters } from './geofence.js'

const MIN = 60000
export const ENOUGH = 3
export const LEAD_MINS = 15        // said this long before it's time to leave
const BASE_MS = 2 * 60 * MIN       // somewhere you've stayed this long, twice, is a place you set off from, not one you pass through
const STOP_OVER_MS = 25 * MIN      // a longer stop on the way makes it two outings
const LONGEST = 3 * 60             // minutes
const SAME_M = 150
const STILL_HERE_M = 250           // out with the dog around the block isn't having left

// stops: checkinStops() output (lib/placeStamps.js), oldest first.
export function usualTrips(stops) {
  const list = (stops || []).filter(s => s && Number.isFinite(s.start))
  const long = {}
  for (const s of list) if (s.key && s.end != null && s.end - s.start >= BASE_MS) long[s.key] = (long[s.key] || 0) + 1
  const base = (s) => !!s.key && long[s.key] >= 2
  const legs = new Map()
  list.forEach((to, i) => {
    if (!to.key) return
    for (let j = i - 1; j >= 0; j--) {
      const from = list[j]
      if (from.key === to.key || from.end == null) return
      if (!base(from)) { if (!from.trip && from.end - from.start > STOP_OVER_MS) return; continue }
      const mins = (to.start - from.end) / MIN
      if (mins < 1 || mins > LONGEST) return
      const id = `${from.key}>${to.key}`, leg = legs.get(id) || { from, to, took: [] }
      leg.took.push(mins); legs.set(id, leg)
      return
    }
  })
  const spot = (s) => ({ name: String(s.name || '').split(',')[0].trim(), lat: s.lat, lng: s.lng })
  return [...legs.values()].filter(l => l.took.length >= ENOUGH).map(l => {
    const t = l.took.sort((a, b) => a - b), m = t.length >> 1
    return { from: spot(l.from), to: spot(l.to), mins: Math.round(t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2), n: t.length }
  })
}

// Where a planned thing is: its own place, else that of the block it's in (a
// meeting inside Work is at work). Not when it says it's somewhere else (`where`,
// from lib/placeClash.js placeOf), or sounds like something done from anywhere.
const ANYWHERE = /\b(zoom|teams|webex|google meet|virtual(ly)?|online|remote(ly)?|call|phone|facetime|chat)\b/i
const spotOf = (p) => (p && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? p : null)
export function whereItIs(row, blocks = []) {
  const own = spotOf(row?.place)
  if (own) return own
  if (!row || ANYWHERE.test(row.title || '') || (row.where && row.where.kind !== 'lab')) return null
  const b = blocks.filter(x => x.id !== row.id && row.startMs >= x.startMs && row.startMs < x.endMs).sort((x, y) => y.startMs - x.startMs)[0]
  return spotOf(b?.place)
}

const clock = (ms) => { const d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}` }
const spell = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`)
const leaving = (name) => (/^home$/i.test(name) ? 'your apartment' : name)

//   days:   [{ date, rows, remote }]   rows as App's scheduledOn gives them, plus
//           `fixed` and `where`; `remote` when Work that day isn't done at work
//   trips:  usualTrips()
// Only things with a set time: a flexible one moves with the day.
export function leaveReminders({ days = [], trips = [], now = Date.now(), url = '/' }) {
  const out = []
  for (const { date, rows = [], remote = false } of days) {
    const on = rows.filter(r => !r.removed && !r.cut && !r.canceled && !r.deferred && !r.notDone)
    const blocks = remote ? [] : on.filter(r => r.block)
    for (const r of on) {
      if (r.block || !r.fixed || (r.done && !r.assumed) || r.startMs <= now) continue
      const at = whereItIs(r, blocks)
      if (!at) continue
      trips.filter(t => distanceMeters(t.to, at) <= SAME_M).forEach((t) => {
        const when = r.startMs - (t.mins + LEAD_MINS) * MIN
        if (when <= now) return
        out.push({
          id: `leave:${date}:${r.id}:${t.from.lat.toFixed(3)},${t.from.lng.toFixed(3)}`,
          name: `You have ${r.title} at ${clock(r.startMs)}`,
          body: `It normally takes you ${spell(t.mins)} after leaving ${leaving(t.from.name)} to get there.`,
          at: when, url, trigger: true, place: { ...t.from, radius: STILL_HERE_M },
        })
      })
    }
  }
  return out
}
