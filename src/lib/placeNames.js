// src/lib/placeNames.js
// ─────────────────────────────────────────────────────────────
// A name for a spot you haven't named: "Maple Court Apartments", "Mayo
// Clinic parking", "Five Guys". Looked up once per spot (about 10 m) from
// OpenStreetMap (lib/placeLookup.js),
// remembered on this device, and asked for at most once a second — the
// geocoder's fair-use limit. Until the answer comes back a spot has no name;
// PLACE_NAMES_EVENT fires when one arrives so screens can redraw.
// ─────────────────────────────────────────────────────────────
import { lookupPlace } from './placeLookup.js'

export const PLACE_NAMES_EVENT = 'bloom-place-names'
const KEY = 'bloom_geo_names_v3'   // v3: a failed lookup is retried, not remembered as "no name"
// A spot OpenStreetMap had nothing for (or couldn't be reached about) is asked
// again after this long — a dropped connection mustn't leave it unnamed forever.
const RETRY_MS = 10 * 60 * 1000
const spot = (lat, lng) => `${lat.toFixed(4)},${lng.toFixed(4)}`

let cache = null
const read = () => {
  if (cache) return cache
  try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { cache = {} }
  return cache
}
// What kind of place the map said each spot is, where it said (see
// lib/placeKinds.js). Spots named before this existed have no entry; their
// kind is read from the name instead.
const KIND_KEY = 'bloom_geo_kinds_v1'
let kindCache = null
const readKinds = () => {
  if (kindCache) return kindCache
  try { kindCache = JSON.parse(localStorage.getItem(KIND_KEY) || '{}') || {} } catch { kindCache = {} }
  return kindCache
}
// → { kind, sport } | null
export function spotKind(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return readKinds()[spot(lat, lng)] || null
}
const queue = []
const pending = new Set()
let running = false

async function pump() {
  if (running) return
  running = true
  while (queue.length) {
    const { lat, lng, k } = queue.shift()
    let name = '', found = null
    try { found = await lookupPlace(lat, lng); name = found.name } catch {}
    const c = read()
    c[k] = name || { miss: Date.now() }
    try { localStorage.setItem(KEY, JSON.stringify(c)) } catch {}
    if (name && found && found.kind) {
      const kinds = readKinds()
      kinds[k] = { kind: found.kind, sport: found.sport || '' }
      try { localStorage.setItem(KIND_KEY, JSON.stringify(kinds)) } catch {}
    }
    pending.delete(k)
    try { window.dispatchEvent(new Event(PLACE_NAMES_EVENT)) } catch {}
    await new Promise(r => setTimeout(r, 1200))
  }
  running = false
}

// A link that opens the spot in Maps, so a place with no name can still be
// looked up (Apple Maps on iPhone; it falls back to the web elsewhere).
export function mapsUrl(lat, lng, label = '') {
  const q = encodeURIComponent(label || `${lat.toFixed(5)},${lng.toFixed(5)}`)
  return `https://maps.apple.com/?ll=${lat.toFixed(6)},${lng.toFixed(6)}&q=${q}`
}

// A link that starts the way there from where you are, in the device's own maps:
// Apple Maps on an iPhone, iPad or Mac, Google Maps on anything else.
// `mode` is how you usually go (lib/ride.js); left out, the maps app decides.
export function directionsUrl(lat, lng, mode = '', agent = navigator.userAgent) {
  const to = `${lat.toFixed(6)},${lng.toFixed(6)}`
  if (/iPhone|iPad|iPod|Macintosh/.test(agent)) {
    const how = { car: 'd', walk: 'w', bus: 'r', train: 'r' }[mode]
    return `https://maps.apple.com/?daddr=${to}${how ? `&dirflg=${how}` : ''}`
  }
  const how = { car: 'driving', walk: 'walking', bus: 'transit', train: 'transit', bike: 'bicycling' }[mode]
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}${how ? `&travelmode=${how}` : ''}`
}

// The spot's name if known; otherwise '' (and it's looked up in the background).
export function spotName(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return ''
  const k = spot(lat, lng)
  const c = read()
  const v = c[k]
  if (typeof v === 'string' && v) return v
  const fresh = v && typeof v === 'object' && Date.now() - (v.miss || 0) < RETRY_MS
  if (!fresh && !pending.has(k)) { pending.add(k); queue.push({ lat, lng, k }); pump() }
  return ''
}
