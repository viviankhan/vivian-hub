// Living shapes, for Insights. Vivian (2026-12-26): "Blobs, organic shapes
// please", then "Nor circular, like amoeba globular, orgANIC".
//
//   hugPath(cells, { w, h, pad, seed }) → an outline that grows round what is in
//       it: out where there is something, in where there isn't. cells: [{ x, y, r }]
//   cellPath(w, h, seed)                → one uneven cell filling w by h
// The same things give the same shape. Pure: tests/dayThings.test.mjs.
const N = 60, TAU = Math.PI * 2
const smooth = (r, k) => r.map((_, i) => { let s = 0, n = 0; for (let j = -8; j <= 8; j++) { const g = Math.exp(-j * j / (2 * k * k)); s += g * r[(i + j + N) % N]; n += g } return s / n })
const f = (v) => v.toFixed(1)
const line = (p) => `M${f(p[0][0])} ${f(p[0][1])}` + p.map((_, i) => { const at = (j) => p[(j + N) % N], a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2)
  return `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (d[0] - b[0]) / 6)} ${f(c[1] - (d[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}` }).join('') + 'Z'
const inside = (p, w, h) => { if (!w) return p; const fit = (k, size) => { const v = p.map(q => q[k]), lo = Math.min(...v), hi = Math.max(...v); if (lo >= 0 && hi <= size) return
    const s = Math.min(1, size / (hi - lo)), to = Math.max(0, Math.min(size - (hi - lo) * s, lo)); for (const q of p) q[k] = to + (q[k] - lo) * s }
  fit(0, w); fit(1, h); return p }

export function hugPath(cells, { w = 0, h = 0, pad = 14, seed = 1 } = {}) {
  const xs = cells.flatMap(c => [c.x - c.r, c.x + c.r]), ys = cells.flatMap(c => [c.y - c.r, c.y + c.r])
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const raw = Array.from({ length: N }, (_, i) => { const a = i / N * TAU, u = [Math.cos(a), Math.sin(a)]
    return Math.max(24, ...cells.map(c => { const x = c.x - cx, y = c.y - cy, R = c.r + pad, along = x * u[0] + y * u[1], off = Math.abs(x * u[1] - y * u[0]); return off < R ? along + Math.sqrt(R * R - off * off) : 0 })) })
  let r = smooth(raw, 2.4); r = smooth(r.map((v, i) => Math.max(v, raw[i] * .97)), 1.5)
  return line(inside(r.map((v, i) => { const a = i / N * TAU, k = v * (1 + .035 * Math.sin(3 * a + seed * 1.9) + .02 * Math.sin(5 * a + seed)); return [cx + k * Math.cos(a), cy + k * Math.sin(a)] }), w, h))
}

export function cellPath(w, h, seed = 1) {
  const p = Array.from({ length: N }, (_, i) => { const a = i / N * TAU, k = 1 + .075 * Math.sin(2 * a + seed * 2.1) + .065 * Math.sin(3 * a + seed * 1.3) + .03 * Math.sin(5 * a + seed * 3.7); return [k * Math.cos(a), k * Math.sin(a)] })
  // Stretched to touch all four sides, so what is inside keeps its room.
  const span = (j, size) => { const v = p.map(q => q[j]), lo = Math.min(...v), hi = Math.max(...v); for (const q of p) q[j] = (q[j] - lo) / (hi - lo) * size }
  span(0, w); span(1, h); return line(p)
}
