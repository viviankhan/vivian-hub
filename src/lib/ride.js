// src/lib/ride.js
// ─────────────────────────────────────────────────────────────
// How you were getting somewhere, for a trip told from the check-ins
// (lib/placeStamps.js):
//
//   • Speed says feet, bike or car: each has its own range between two
//     check-ins.
//   • At car speed, it is the car unless the trip follows a route you have told
//     Bloom is something else. Tell it once ("that was the bus") and every
//     later trip along the same streets reads as the bus. Speed can't tell a
//     bus from a car; where it goes can.
//
// Routes live on the device (bloom_ride_routes, synced with the other prefs):
//   [{ mode, from, pts: [[lat, lng]…], n, at }]
// ─────────────────────────────────────────────────────────────
import { distanceMeters } from './geofence.js'

export const MODES = [
  { id: 'walk',  label: 'Walking',      emoji: 'glyph:walk', log: 'Walk' },
  { id: 'car',   label: 'In the car',   emoji: 'glyph:car', log: 'Car ride',  vehicle: true },
  { id: 'bus',   label: 'On the bus',   emoji: 'glyph:bus', log: 'Bus ride',  vehicle: true },
  { id: 'train', label: 'On the train', emoji: 'glyph:train', log: 'Train ride', vehicle: true },
  { id: 'bike',  label: 'On your bike', emoji: 'glyph:bike', log: 'Bike ride' },
]
export const modeMeta = (id) => MODES.find(m => m.id === id) || { id: '', label: 'On the way', emoji: '', log: '' }

// m/s, on the fastest stretch of the trip:
//   up to WALK_MAX            on foot
//   WALK_MAX … CAR_SPEED      a bike's range (8–18 km/h)
//   CAR_SPEED and up          a car
// A bus crawling through town can sit in the bike's range and a fast cyclist
// in the car's, which is what remembered routes are for. BIKE_TOP is faster
// than anyone holds on a bike between check-ins: past it, a bike route is
// being driven.
export const WALK_MAX = 2.2
export const CAR_SPEED = 5
export const BIKE_TOP = 9
const MOVED_MIN_M = 250

// The fastest the trip went: its fastest long leg, or its overall pace when
// the check-ins were too close together to time a leg.
export function topSpeed(stop) {
  const secs = ((stop.seenAt ?? stop.end ?? stop.start) - stop.start) / 1000
  const avg = secs > 0 && (stop.moved || 0) >= MOVED_MIN_M ? (stop.moved || 0) / secs : 0
  return Math.max(stop.speed || 0, avg)
}
// From speed alone: 'walk' | 'bike' | 'car' | ''.
export function speedMode(stop) {
  if (!stop?.trip) return ''
  const top = topSpeed(stop)
  if (top >= CAR_SPEED) return 'car'
  // Slow on the whole but caught at car speed for a moment (a farm lane, a
  // crawl through town): wheels with an engine.
  if (top > WALK_MAX) return (stop.burst || 0) >= CAR_SPEED ? 'car' : 'bike'
  return top > 0.3 ? 'walk' : ''
}

// ── Routes ─────────────────────────────────────────────────────
const KEY = 'bloom_ride_routes'
export const RIDE_EVENT = 'bloom-ride-routes'
const NEAR_M = 800          // how far off a remembered route still counts as on it
const MATCH_SHARE = 0.8     // this much of the trip has to be on it
const MAX_PTS = 80, MAX_ROUTES = 24

export function getRoutes() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter(r => r && Array.isArray(r.pts) && r.pts.length) : [] } catch { return [] }
}
function saveRoutes(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_ROUTES))); window.dispatchEvent(new Event(RIDE_EVENT)) } catch {}
}

// Metres from point p to the segment a–b (flat-earth is fine at city scale).
function toSegment(p, a, b) {
  const kx = 111320 * Math.cos(p[0] * Math.PI / 180), ky = 110540
  const px = (p[1] - a[1]) * kx, py = (p[0] - a[0]) * ky
  const bx = (b[1] - a[1]) * kx, by = (b[0] - a[0]) * ky
  const len2 = bx * bx + by * by
  const t = len2 ? Math.max(0, Math.min(1, (px * bx + py * by) / len2)) : 0
  return Math.hypot(px - t * bx, py - t * by)
}
// Metres from a point to a route: its line, drawn through its points in order.
export function offRoute(p, pts) {
  if (pts.length === 1) return distanceMeters({ lat: p[0], lng: p[1] }, { lat: pts[0][0], lng: pts[0][1] })
  let best = Infinity
  for (let i = 1; i < pts.length; i++) best = Math.min(best, toSegment(p, pts[i - 1], pts[i]))
  return best
}
const share = (track, pts) => track.filter(p => offRoute(p, pts) <= NEAR_M).length / track.length

// The remembered route this trip is on, or null. When several fit: the one
// that starts from the same place, then the one confirmed most often, then
// the newest.
export function matchRoute(stop, routes = getRoutes()) {
  const track = stop?.track || []
  if (!track.length) return null
  const fits = routes.filter(r => share(track, r.pts) >= MATCH_SHARE)
  if (!fits.length) return null
  const rank = (r) => [(stop.from && r.from === stop.from) || (stop.from && r.to === stop.from) ? 1 : 0, r.n || 1, r.at || 0]
  return fits.sort((a, b) => { const x = rank(a), y = rank(b); return (y[0] - x[0]) || (y[1] - x[1]) || (y[2] - x[2]) })[0]
}

// What a trip was: a route you've named wins, else speed (wheels = car).
export function tripMode(stop, routes = getRoutes()) {
  if (!stop?.trip) return ''
  const bySpeed = speedMode(stop), byRoute = matchRoute(stop, routes)?.mode || ''
  if (!byRoute || !bySpeed || byRoute === bySpeed) return byRoute || bySpeed
  // Where a route and the speed disagree, speed has the say on what is
  // physically possible; the route decides between things speed can't split.
  if (bySpeed === 'walk') return 'walk'                              // strolling along the bus road
  if (byRoute === 'walk') return bySpeed                             // riding or driving your walking route
  if (byRoute === 'bike' && topSpeed(stop) > BIKE_TOP) return 'car'  // driving your bike route
  return byRoute                                                     // bus in traffic, a quick cyclist…
}

// "That was the bus": remember this trip's path under that mode. A route it
// already follows is re-labelled and taught the new points; otherwise it is a
// new route.
export function labelTrip(stop, mode, { to = null, now = Date.now() } = {}) {
  const track = (stop?.track || []).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
  if (!track.length || !MODES.some(m => m.id === mode)) return false
  const routes = getRoutes()
  const hit = matchRoute({ ...stop, track }, routes)
  if (hit) {
    const extra = track.filter(p => offRoute(p, hit.pts) > 150)
    // Kept in travel order where the trip ran the route's way; a reverse trip's points are folded in by nearest neighbour.
    for (const p of extra) {
      let at = 0, best = Infinity
      for (let i = 0; i <= hit.pts.length; i++) {
        const a = hit.pts[i - 1], b = hit.pts[i]
        const cost = (a ? distanceMeters({ lat: a[0], lng: a[1] }, { lat: p[0], lng: p[1] }) : 0) + (b ? distanceMeters({ lat: b[0], lng: b[1] }, { lat: p[0], lng: p[1] }) : 0)
          - (a && b ? distanceMeters({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }) : 0)
        if (cost < best) { best = cost; at = i }
      }
      hit.pts.splice(at, 0, p)
    }
    hit.pts = hit.pts.slice(0, MAX_PTS)
    hit.n = hit.mode === mode ? (hit.n || 1) + 1 : 1
    hit.mode = mode; hit.at = now
    saveRoutes([hit, ...routes.filter(r => r !== hit)])
  } else {
    saveRoutes([{ mode, from: stop.from || null, to, pts: track.slice(0, MAX_PTS), n: 1, at: now }, ...routes])
  }
  return true
}
