// src/lib/roads.js
// ─────────────────────────────────────────────────────────────
// The roads a route on Insights → Places follows. The phone checks in only now
// and then, so on its own a route is a few straight lines across fields. This asks
// OpenStreetMap's route finder for the roads between the two ends, and of the ways
// it offers takes the one closest to the check-ins along the way. When none comes
// close, it asks again, going by way of those check-ins.
//
//   roadFor(route)   → [{ lat, lng }] from a to b, or null while it isn't known
//   findRoads(list)  ask for the ones not known yet, one a second at most
//
// It is the likely way, not a record of every turn. What is sent is the two ends
// and, the second time, up to three points between; nothing about who or when. Its
// rules (routing.openstreetmap.de/about.html): one a second, and links on the map to
// OpenStreetMap and to "Fix the map".
// Answers are kept on this device. ROADS_EVENT fires as each one comes in.
// Tested in tests/roads.test.mjs.
// ─────────────────────────────────────────────────────────────
import { metres } from './travels.js'

export const ROADS_EVENT = 'bloom-roads'
const KEY = 'bloom_roads_v1', KEEP = 80, RETRY_MS = 6 * 3600 * 1000, CLOSE_M = 350
const HOST = 'https://routing.openstreetmap.de'
const WAY = { walk: 'foot', bike: 'bike', train: null }   // anything else goes by road

export const usualMode = (r) => Object.entries(r.modes || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || ''
const wayOf = (r) => { const w = WAY[usualMode(r)]; return w === undefined ? 'car' : w }
const at = (p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`
const keyOf = (r) => { const w = wayOf(r); return w && `${w}:${[r.a, r.b].map(p => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(';')}` }

export function roadUrl(way, points) {
  return `${HOST}/routed-${way}/route/v1/driving/${points.map(at).join(';')}?overview=full&geometries=polyline${points.length === 2 ? '&alternatives=3' : ''}`
}

// The route finder's packed line, unpacked (Google's polyline format, 5 places).
export function unpack(text) {
  const out = []; let i = 0, lat = 0, lng = 0
  const next = () => { let n = 0, shift = 0, b; do { b = text.charCodeAt(i++) - 63; n |= (b & 31) << shift; shift += 5 } while (b >= 32); return n & 1 ? ~(n >> 1) : n >> 1 }
  while (i < text.length) { lat += next(); lng += next(); out.push({ lat: lat / 1e5, lng: lng / 1e5 }) }
  return out
}

// How far the check-ins are from a line, in metres, the middle one of them: a
// single check-in can be a long way out.
export function offLine(track, line) {
  if (!track?.length || line.length < 2) return 0
  const k = Math.cos(line[0].lat * Math.PI / 180), D = 111320
  const far = (p) => {
    let best = Infinity
    for (let i = 1; i < line.length; i++) {
      const ax = (line[i - 1].lng - p.lng) * k, ay = line[i - 1].lat - p.lat, dx = (line[i].lng - line[i - 1].lng) * k, dy = line[i].lat - line[i - 1].lat
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy) * D)
    }
    return best
  }
  return track.map(far).sort((a, b) => a - b)[Math.floor(track.length / 2)]
}

async function ask(way, points) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 12000)
  try {
    const res = await fetch(roadUrl(way, points), { signal: stop.signal })
    const said = res.ok ? await res.json() : null
    return said?.code === 'Ok' ? said.routes.map(r => r.geometry).filter(g => typeof g === 'string' && g) : null
  } catch { return null } finally { clearTimeout(t) }
}

const pause = () => new Promise(r => setTimeout(r, 1100))
export async function lookUp(r, wait = pause) {
  const way = wayOf(r), track = (r.track || []).filter(p => metres(p, r.a) > 200 && metres(p, r.b) > 200)
  const best = (list) => list.map(g => ({ g, off: offLine(track, unpack(g)) })).sort((a, b) => a.off - b.off)[0]
  const offered = await ask(way, [r.a, r.b]); if (!offered?.length) return null
  const first = best(offered); if (first.off <= CLOSE_M) return first.g
  const some = track.length <= 3 ? track : [1, 2, 3].map(i => track[Math.round(i * (track.length - 1) / 4)])
  await wait()
  const by = await ask(way, [r.a, ...some, r.b])
  return by?.length && best(by).off < first.off ? by[0] : first.g
}

let cache = null
const read = () => { if (!cache) { try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { cache = {} } } return cache }
const lines = new Map()   // unpacked once
export function roadFor(r) {
  const k = keyOf(r), g = k && read()[k]; if (typeof g !== 'string') return null
  if (!lines.has(g)) lines.set(g, unpack(g))
  return lines.get(g)
}

let queue = [], running = false
export async function findRoads(list) {
  // What's on the screen now goes first; what was waiting from before is dropped.
  queue = list.filter(r => { const k = keyOf(r), v = k && read()[k]; return k && typeof v !== 'string' && !(v?.miss > Date.now() - RETRY_MS) })
  if (running) return
  running = true
  while (queue.length) {
    const r = queue.shift(), k = keyOf(r), g = await lookUp(r), c = read()
    delete c[k]; c[k] = g || { miss: Date.now() }
    for (const old of Object.keys(c).slice(0, -KEEP)) delete c[old]
    try { localStorage.setItem(KEY, JSON.stringify(c)) } catch {}
    if (g) window.dispatchEvent(new Event(ROADS_EVENT))
    await pause()
  }
  running = false
}
