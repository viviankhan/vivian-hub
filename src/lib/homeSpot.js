// Where home is, when no saved place is called Home: the spot you are at
// most often in the middle of the night (3 AM), from the stays Bloom already
// works out from your phone's check-ins (lib/placeStamps.js checkinStops).
// Used to tell that you got home, so the evening can come back after work.
import { distanceMeters } from './geofence.js'

export const HOME_NEAR_M = 250

// stops: [{ lat, lng, start, end, trip }] in ms; dayStartMs: midnight today.
// → { lat, lng, nights } | null. Needs at least two nights at the same spot.
export function homeSpot(stops, { dayStartMs, days = 21 } = {}) {
  if (!Array.isArray(stops) || !Number.isFinite(dayStartMs)) return null
  const spots = []
  for (let d = 0; d <= days; d++) {
    const three = dayStartMs - d * 86400000 + 3 * 3600000
    const s = stops.find(x => x && !x.trip && Number.isFinite(x.lat) && Number.isFinite(x.lng) && Number.isFinite(x.start)
      && x.start <= three && (x.end == null || x.end >= three))
    if (!s) continue
    const near = spots.find(p => distanceMeters(p, s) <= HOME_NEAR_M)
    if (near) near.nights++
    else spots.push({ lat: s.lat, lng: s.lng, nights: 1 })
  }
  spots.sort((a, b) => b.nights - a.nights)
  return spots[0] && spots[0].nights >= 2 ? spots[0] : null
}

export function isHomeStop(stop, home) {
  if (!stop) return false
  if (stop.kind === 'home' || /^\s*home\b/i.test(String(stop.name || ''))) return true
  return !!home && Number.isFinite(stop.lat) && Number.isFinite(stop.lng) && distanceMeters(home, stop) <= HOME_NEAR_M
}
