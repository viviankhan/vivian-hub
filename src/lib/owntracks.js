// src/lib/owntracks.js
// ─────────────────────────────────────────────────────────────
// Bloom's places as OwnTracks regions, so the two agree on where things are.
//
// OwnTracks (the iPhone app that reports where you are in the background)
// watches "regions": a pin and a radius. When the regions are the same pins
// and radii as the places on your tasks, OwnTracks tells Bloom the moment you
// cross one (an enter / leave "transition"), instead of Bloom working it out
// from whichever location report happens to come next.
//
// regionsFor() turns places into that list. It reaches the phone two ways:
//   • place-hook hands it to OwnTracks in its reply to the next report
//     (a setWaypoints command; needs Remote commands on in OwnTracks), or
//   • as a .otrw file you open in OwnTracks.
//
// Pure: tested in tests/owntracks.test.mjs.
// ─────────────────────────────────────────────────────────────
import { DEFAULT_RADIUS_M } from './geofence.js'

const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180
const round = (n) => Math.round(n * 1e6) / 1e6

// A small stable hash (FNV-1a) of a string → unsigned 32-bit.
function hash(str) {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}

// OwnTracks tells regions apart by `tst` (a timestamp, in seconds) and `rid`:
// send the same one again and it updates that region instead of adding a
// copy. Bloom's places have no creation time, so each gets a made-up one
// that only depends on its name and pin, in a range no real one will use.
const TST_BASE = 1_000_000_000   // 2001
const TST_SPAN = 400_000_000

// places: [{ name, lat, lng, radius? }] → [{ _type, desc, lat, lon, rad, tst, rid }]
// Only named places (a region needs a name to be told apart on the phone).
// Two places on the same spot with the same name are one region; the widest
// radius wins, so every task there is inside it.
export function regionsFor(places) {
  const byKey = new Map()
  for (const p of places || []) {
    if (!ok(p)) continue
    const desc = String(p.name || '').split(',')[0].trim()
    if (!desc) continue
    const key = `${desc.toLowerCase()}@${p.lat.toFixed(4)},${p.lng.toFixed(4)}`
    const rad = Math.round(p.radius || DEFAULT_RADIUS_M)
    const cur = byKey.get(key)
    if (cur) { cur.rad = Math.max(cur.rad, rad); continue }
    const h = hash(key)
    byKey.set(key, { _type: 'waypoint', desc, lat: round(p.lat), lon: round(p.lng), rad, tst: TST_BASE + (h % TST_SPAN), rid: 'bloom-' + h.toString(36) })
  }
  return [...byKey.values()].sort((a, b) => a.desc.localeCompare(b.desc) || a.tst - b.tst)
}

// The contents of a .otrw file (OwnTracks' waypoints export format).
export function waypointsFile(regions) {
  return JSON.stringify({ _type: 'waypoints', waypoints: regions || [] }, null, 2)
}

// What place-hook replies with to hand OwnTracks the regions.
export function setWaypointsCommand(regions) {
  return { _type: 'cmd', action: 'setWaypoints', waypoints: { _type: 'waypoints', waypoints: regions || [] } }
}
