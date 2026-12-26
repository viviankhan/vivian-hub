// src/lib/spotMap.js
// ─────────────────────────────────────────────────────────────
// Which map pictures to show, and where the pins go on them, for a small map
// of one spot or of both ends of a trip (components/SpotMap.jsx). The pictures
// are OpenStreetMap's, the same free map Bloom asks for a place's name.
//
//   spotMap([{ lat, lng }], w, h) → { tiles: [{ url, left, top, size }], pins: [{ x, y }] }
//
// And for a map you can move (components/TravelMap.jsx), a view is its middle
// and how close in it is, { x, y, z }, x and y from 0 to 1 across the world:
//   fitView(points, w, h) · tilesFor(view, w, h) · onView(view, point, w, h) → { x, y }
//   moved(view, dx, dy) · zoomed(view, by, at, w, h) · between(a, b, k), part way from one to the other
//
// Pure: tests/spotMap.test.mjs.
// ─────────────────────────────────────────────────────────────

// Each picture is 256px; drawn at 180 it stays sharp on a phone and its street
// names can still be read.
const SIZE = 180
const CLOSEST = 16, PAD = 28

// Where a point is on the whole world's map, from 0 to 1 each way.
function onWorld({ lat, lng }) {
  const s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180)
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }
}

const located = (points) => (points || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng))
export const NEAREST = 18, FARTHEST = 2

// As close in as still shows every point, with some room round them.
export function fitView(points, w, h, { closest = CLOSEST, pad = PAD, whole = true } = {}) {
  const at = located(points).map(onWorld)
  if (!at.length) return null
  const xs = at.map(p => p.x), ys = at.map(p => p.y), dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys)
  const room = Math.min(dx > 0 ? (w - pad * 2) / (dx * SIZE) : Infinity, dy > 0 ? (h - pad * 2) / (dy * SIZE) : Infinity)
  const z = Math.max(1, Math.min(closest, Math.log2(room)))
  return { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, z: whole ? Math.floor(z) : z }
}
export function onView(view, point, w, h) {
  const p = onWorld(point), n = SIZE * 2 ** view.z
  return { x: (p.x - view.x) * n + w / 2, y: (p.y - view.y) * n + h / 2 }
}
// The pictures' own closeness, the nearest whole step to the view's. Asking for
// another step gives the same view in that step's pictures, bigger or smaller.
export const tileLevel = (z) => Math.max(0, Math.min(NEAREST, Math.round(z)))
export function tilesFor(view, w, h, z = tileLevel(view.z)) {
  const n = 2 ** z, size = SIZE * 2 ** (view.z - z), left = view.x * size * n - w / 2, top = view.y * size * n - h / 2, tiles = []
  for (let ty = Math.max(0, Math.floor(top / size)); ty <= Math.min(n - 1, Math.floor((top + h) / size)); ty++) {
    for (let tx = Math.floor(left / size); tx <= Math.floor((left + w) / size); tx++) {
      tiles.push({ id: `${z}/${tx}/${ty}`, url: `https://tile.openstreetmap.org/${z}/${((tx % n) + n) % n}/${ty}.png`, left: tx * size - left, top: ty * size - top, size })
    }
  }
  return tiles
}
export function moved(view, dx, dy) {
  const n = SIZE * 2 ** view.z
  return { ...view, x: view.x - dx / n, y: Math.max(0, Math.min(1, view.y - dy / n)) }
}
// Closer or further, keeping what is under `at` where it is.
export function zoomed(view, by, at, w, h) {
  const z = Math.max(FARTHEST, Math.min(NEAREST, view.z + by)), a = SIZE * 2 ** view.z, b = SIZE * 2 ** z, ox = at.x - w / 2, oy = at.y - h / 2
  return { z, x: view.x + ox / a - ox / b, y: Math.max(0, Math.min(1, view.y + oy / a - oy / b)) }
}

// Part way from one view to another, k from 0 to 1. While the closeness changes the
// middle moves so that one spot on the map holds still, as it does in a pinch.
export function between(a, b, k) {
  const dz = b.z - a.z, m = Math.abs(dz) < .01 ? k : (1 - 2 ** (-dz * k)) / (1 - 2 ** -dz)
  return k >= 1 ? b : { x: a.x + (b.x - a.x) * m, y: a.y + (b.y - a.y) * m, z: a.z + dz * k }
}

export function spotMap(points, w, h) {
  const view = fitView(points, w, h)
  return view && { zoom: view.z, tiles: tilesFor(view, w, h), pins: located(points).map(p => onView(view, p, w, h)) }
}
