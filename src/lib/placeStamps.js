// src/lib/placeStamps.js
// Arrivals, departures and check-ins (place_events rows, see lib/placeHooks.js)
// turned into where you were and each item's start and end for a day. Kept
// apart from placeHooks.js so it has no storage imports and can be tested on
// its own.
import { distanceMeters, DEFAULT_RADIUS_M } from './geofence.js'

const localDay = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

// Events → { 'id@YYYY-MM-DD': { start, end } } in epoch ms, by your local day.
// A day runs from its first arrival to its last departure, so stepping out for
// lunch doesn't end it; while the latest event is an arrival you're still
// there (end: null). A departure with no arrival before it that day is
// ignored — there's nothing for it to end.
export function placeStamps(events) {
  const out = {}
  for (const ev of events || []) {
    const at = Date.parse(ev.at)
    if (!Number.isFinite(at) || !ev.task_id) continue
    const key = `${ev.task_id}@${localDay(at)}`
    const cur = out[key]
    if (ev.kind === 'arrive') {
      if (!cur) out[key] = { start: at, end: null }
      else cur.end = null
    } else if (ev.kind === 'leave' && cur) {
      cur.end = at
    }
  }
  return out
}

// A check-in carries no accuracy, so allow a little GPS wander past a place's
// edge. Indoors a phone is often off by a few dozen meters.
const CHECKIN_SLACK_M = 25

// The place a check-in falls in: of the places whose circle holds it, the one
// whose pin is nearest — so a desk and the parking lot next door stay apart.
export function placeForCheckin(pt, places) {
  let best = null, bestD = Infinity
  for (const p of places || []) {
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue
    const d = distanceMeters(pt, p)
    if (d <= (p.radius || DEFAULT_RADIUS_M) + CHECKIN_SLACK_M && d < bestD) { best = p; bestD = d }
  }
  return best
}

const spotKey = (p) => `${(p.name || '').trim().toLowerCase()}@${p.lat.toFixed(4)},${p.lng.toFixed(4)}`

// Check-ins → the stops of your days, oldest first:
//   [{ key, name, lat, lng, start, end, days }]   (end null = you're still there)
// `days` are the local dates the phone checked in on during the stop. A long stop
// can have days with no check-in at all: those aren't in it, because nothing
// recorded says where you were.
// Every automation checks in as you come and go, so you were at a stop from
// its first check-in until the next check-in somewhere else. A check-in
// outside every place you've named is its own stop with no name (on the bus,
// walking over), which you can name later. Rows without a location (an
// item's arrive/leave) are skipped.
const IN_TRANSIT_GAP_MS = 10 * 60 * 1000
// Moving, told from the check-ins themselves:
//   • check-ins further apart in time still belong to one trip when the phone
//     covered the ground between them faster than a walk (a bus that only
//     reports every ten minutes or so);
//   • a leg only counts toward speed when it is long enough that GPS wobble
//     can't fake it;
//   • a trip is over once the phone has sat within one spot for a few minutes.
const TRIP_GAP_MS = 45 * 60 * 1000
const TRIP_SPEED = 2          // m/s — faster than walking
export const RIDE_SPEED = 3   // m/s (~11 km/h) — a vehicle, not feet
const LEG_MIN_M = 400
// Two check-ins seconds apart can catch a vehicle on a road too short for a
// long leg. Kept as `burst`, apart from speed: it only ever settles bike or
// car (lib/ride.js), so GPS wobble can't turn a walk or a stay into a ride.
const BURST_MIN_M = 120, BURST_MIN_MS = 15 * 1000, BURST_MAX_MS = 2 * 60 * 1000
const STILL_MS = 5 * 60 * 1000
// How long after its last check-in a trip still reads as "on the way now".
export const TRIP_FRESH_MS = 15 * 60 * 1000

// A stop that is a trip carries: trip (true), speed (fastest leg, m/s),
// moved (metres covered), seenAt (its last check-in), lat/lng of where it
// last was, from (the named place it left) and track (its path, thinned). `speed` alone can be on a still stop: how fast you got there.
// A trip's last check-in followed by silence is an arrival: you got out there
// and stayed. If that spot is near a place you've named, it is that place —
// the phone's last word often comes a little short of the door.
const ARRIVE_SNAP_M = 400
function nearestPlace(pt, places, within) {
  let best = null, bestD = Infinity
  for (const p of places || []) {
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue
    const d = distanceMeters(pt, p)
    if (d <= Math.max(within, (p.radius || DEFAULT_RADIUS_M) + CHECKIN_SLACK_M) && d < bestD) { best = p; bestD = d }
  }
  return best
}

export function checkinStops(events, places, { now = Date.now() } = {}) {
  const pings = (events || [])
    .filter(ev => ev && ev.kind === 'ping' && Number.isFinite(ev.lat) && Number.isFinite(ev.lng))
    .map(ev => ({ lat: ev.lat, lng: ev.lng, at: Date.parse(ev.at) }))
    .filter(p => Number.isFinite(p.at))
    .sort((a, b) => a.at - b.at)
  const stops = []
  const seen = (st, p) => {
    st.lastAt = p.at; st.pLat = p.lat; st.pLng = p.lng
    ;(st.days ||= new Set()).add(localDay(p.at))
    // The path, thinned: a point each time you're 150 m on from the last kept.
    if (!st.key) {
      const t = st.track || (st.track = [])
      const q = t[t.length - 1]
      if (!q || (distanceMeters({ lat: q[0], lng: q[1] }, p) >= 150 && t.length < 60)) t.push([p.lat, p.lng])
    }
  }
  // End a trip at its last check-in and open the stay that followed it.
  const settle = (trip) => {
    const at = trip.lastAt, pos = { lat: trip.pLat, lng: trip.pLng }
    trip.end = at
    const near = nearestPlace(pos, places, ARRIVE_SNAP_M)
    stops.push(near
      ? { key: spotKey(near), name: near.name || '', kind: near.kind || '', lat: near.lat, lng: near.lng, start: at, end: null, lastAt: at, pLat: pos.lat, pLng: pos.lng, arrived: true }
      : { key: null, name: '', lat: pos.lat, lng: pos.lng, start: at, end: null, lastAt: at, pLat: pos.lat, pLng: pos.lng, track: [[pos.lat, pos.lng]], from: null, arrived: true })
  }
  for (const p of pings) {
    const place = placeForCheckin(p, places)
    const key = place ? spotKey(place) : null
    {
      // A trip that went quiet, and this check-in isn't it carrying on.
      const t = stops[stops.length - 1]
      if (t && t.trip && !t.key && p.at - t.lastAt >= IN_TRANSIT_GAP_MS) {
        const dd = distanceMeters({ lat: t.pLat, lng: t.pLng }, p), tt = p.at - t.lastAt
        const going = dd >= LEG_MIN_M && tt < TRIP_GAP_MS && dd / (tt / 1000) >= TRIP_SPEED
        if (!going) settle(t)
      }
    }
    const last = stops[stops.length - 1]
    // The leg from the last check-in to this one.
    const from = last ? { lat: last.pLat ?? last.lat, lng: last.pLng ?? last.lng } : null
    const d = from ? distanceMeters(from, p) : 0
    const dt = last ? p.at - (last.lastAt ?? last.start) : 0
    const legSpeed = d >= LEG_MIN_M && dt > 0 && dt < TRIP_GAP_MS ? d / (dt / 1000) : 0

    const burst = d >= BURST_MIN_M && dt >= BURST_MIN_MS && dt <= BURST_MAX_MS ? d / (dt / 1000) : 0

    if (last && key && last.key === key) { seen(last, p); continue }
    if (last && !key && !last.key) {
      // Still at the same unnamed spot.
      if (!last.trip && distanceMeters(last, p) <= DEFAULT_RADIUS_M) {
        if (burst > (last.burst || 0)) last.burst = burst   // may be the first seconds of a trip
        seen(last, p); continue
      }
      // On a trip but staying put — within one spot of where you were a few
      // minutes ago: a red light, or you've got off. (Measured from that
      // anchor, not the last check-in, so a slow walk still counts as moving.)
      if (last.trip) {
        const still = distanceMeters({ lat: last.aLat, lng: last.aLng }, p) <= DEFAULT_RADIUS_M
        if (still && p.at - last.aAt >= STILL_MS) {
          const at = last.aAt
          last.end = at; last.lat = last.aLat; last.lng = last.aLng
          stops.push({ key: null, name: '', lat: p.lat, lng: p.lng, start: at, end: null, lastAt: p.at, pLat: p.lat, pLng: p.lng, track: [[p.lat, p.lng]], from: null })
          continue
        }
        if (still) { seen(last, p); continue }
      }
      // Setting off from somewhere you'd been sitting a while: that stay keeps
      // its own time, and the trip starts when you were last seen there. (It
      // used to turn the whole stay into part of the trip: an hour at the gym
      // read as an hour in the car.)
      if (!last.trip && (last.lastAt - last.start >= STILL_MS) && (dt < IN_TRANSIT_GAP_MS || legSpeed >= TRIP_SPEED)) {
        const at = last.lastAt
        last.end = at
        const trip = { key: null, name: '', lat: last.pLat, lng: last.pLng, start: at, end: null, lastAt: at, pLat: last.pLat, pLng: last.pLng,
          track: [[last.pLat, last.pLng]], from: null, trip: true, moved: d, speed: legSpeed || 0, aLat: p.lat, aLng: p.lng, aAt: p.at }
        seen(trip, p)
        stops.push(trip)
        continue
      }
      // On the move: a string of unnamed check-ins is one trip, not a dozen stops.
      if (dt < IN_TRANSIT_GAP_MS || legSpeed >= TRIP_SPEED) {
        last.moved = (last.moved || 0) + distanceMeters(last.trip ? { lat: last.aLat, lng: last.aLng } : last, p)   // progress, from the last anchor
        last.trip = true
        if (legSpeed > (last.speed || 0)) last.speed = legSpeed
        if (burst > (last.burst || 0)) last.burst = burst
        last.aLat = p.lat; last.aLng = p.lng; last.aAt = p.at
        seen(last, p)
        continue
      }
    }
    // The leg that brought a trip to a place you've named is part of the trip. A
    // short drive home can be its only fast one, and without it read as a walk.
    if (last?.trip && place) {
      last.moved = (last.moved || 0) + distanceMeters({ lat: last.aLat, lng: last.aLng }, p)
      if (legSpeed > (last.speed || 0)) last.speed = legSpeed
    }
    if (last) last.end = p.at
    const st = place
      ? { key, name: place.name || '', kind: place.kind || '', lat: place.lat, lng: place.lng, start: p.at, end: null }
      : { key: null, name: '', lat: p.lat, lng: p.lng, start: p.at, end: null }
    // Got here fast from the last stop: this unnamed check-in is mid-trip.
    if (!place && legSpeed >= TRIP_SPEED) { st.trip = true; st.speed = legSpeed; st.moved = 0; st.aLat = p.lat; st.aLng = p.lng; st.aAt = p.at }
    // Where the trip set off from: the named place just before it, if any.
    if (!place) st.from = last?.key || null
    seen(st, p)
    stops.push(st)
  }
  // Still open, and nothing from the phone for a while: you've arrived.
  const open = stops[stops.length - 1]
  if (open && open.trip && !open.key && open.end == null && now - open.lastAt > TRIP_FRESH_MS) settle(open)
  for (const st of stops) {
    // A stop starts at a check-in, and one that ended isn't credited with a later one.
    st.days = [...new Set([localDay(st.start), ...(st.days || [])])].filter(k => st.end == null || k <= localDay(st.end)).sort()
    if (st.trip) { st.seenAt = st.lastAt; if (st.end == null) { st.lat = st.pLat; st.lng = st.pLng } st.speed = Math.round((st.speed || 0) * 10) / 10; st.moved = Math.round(st.moved || 0) }
    if (!st.trip) { delete st.track; delete st.from; delete st.burst }
    delete st.lastAt; delete st.pLat; delete st.pLng; delete st.aLat; delete st.aLng; delete st.aAt
  }
  return stops
}

// A stop counts as an item's place when its pin is this close to the item's
// (the same building, not the lot across the street).
const SAME_SPOT_M = 75

// Stops → { 'id@YYYY-MM-DD': { start, end } } for items tied to a place, the
// same shape as placeStamps. A day runs from the first stop at the item's
// place that began that day to the end of the last one (null while you're
// still there), so a lunch out in between doesn't split it.
//   items: [{ id, location: { lat, lng } }]
export function locatedStamps(stops, items) {
  const out = {}
  for (const it of items || []) {
    const loc = it && it.location
    if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) continue
    for (const s of stops || []) {
      if (!s.key || distanceMeters(s, loc) > SAME_SPOT_M) continue
      const key = `${it.id}@${localDay(s.start)}`
      if (!out[key]) out[key] = { start: s.start, end: s.end }
      else out[key].end = s.end
    }
  }
  return out
}
