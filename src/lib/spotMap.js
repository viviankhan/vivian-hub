// src/lib/spotMap.js
// ─────────────────────────────────────────────────────────────
// Which map pictures to show, and where the pins go on them, for a small map
// of one spot or of both ends of a trip (components/SpotMap.jsx). The pictures
// are OpenStreetMap's, the same free map Bloom asks for a place's name.
//
//   spotMap([{ lat, lng }], w, h) → { tiles: [{ url, left, top, size }], pins: [{ x, y }] }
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

export function spotMap(points, w, h) {
  const at = (points || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)).map(onWorld)
  if (!at.length) return null
  const xs = at.map(p => p.x), ys = at.map(p => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  // As close in as still shows every pin.
  let z = CLOSEST
  while (z > 1 && ((x1 - x0) * SIZE * 2 ** z > w - PAD * 2 || (y1 - y0) * SIZE * 2 ** z > h - PAD * 2)) z--
  const n = 2 ** z, left = (x0 + x1) / 2 * SIZE * n - w / 2, top = (y0 + y1) / 2 * SIZE * n - h / 2
  const tiles = []
  for (let ty = Math.max(0, Math.floor(top / SIZE)); ty <= Math.min(n - 1, Math.floor((top + h) / SIZE)); ty++) {
    for (let tx = Math.floor(left / SIZE); tx <= Math.floor((left + w) / SIZE); tx++) {
      tiles.push({ url: `https://tile.openstreetmap.org/${z}/${((tx % n) + n) % n}/${ty}.png`, left: tx * SIZE - left, top: ty * SIZE - top, size: SIZE })
    }
  }
  return { zoom: z, tiles, pins: at.map(p => ({ x: p.x * SIZE * n - left, y: p.y * SIZE * n - top })) }
}
