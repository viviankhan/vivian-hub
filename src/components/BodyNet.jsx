// src/components/BodyNet.jsx
// ─────────────────────────────────────────────────────────────
// The drawing behind the conditions on the mood sheet: veins that run across and
// branch, and neurons between them, joined by long threads. It is only there to
// be looked at: nothing reads it, and taps go through it. Every colour comes from
// the theme (.body-net in index.css). It is grown from fixed numbers, so it is
// the same drawing each time.
// ─────────────────────────────────────────────────────────────
import { useId } from 'react'

const W = 360, H = 480
const seeded = (n) => () => { n = (n * 1664525 + 1013904223) % 4294967296; return n / 4294967296 }
const r1 = (n) => Math.round(n * 10) / 10

// A soft line through points.
function through(p) {
  let d = `M${r1(p[0][0])} ${r1(p[0][1])}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c
    d += `C${r1(b[0] + (c[0] - a[0]) / 6)} ${r1(b[1] + (c[1] - a[1]) / 6)} ${r1(c[0] - (e[0] - b[0]) / 6)} ${r1(c[1] - (e[1] - b[1]) / 6)} ${r1(c[0])} ${r1(c[1])}`
  }
  return d
}

// One twig from a point, wandering as it goes, with thinner ones off it.
function grow(out, rnd, x, y, angle, length, width, depth) {
  const steps = 5, pts = [[x, y]]
  let a = angle
  for (let i = 1; i <= steps; i++) {
    a += (rnd() - .5) * .55
    x += Math.cos(a) * length / steps; y += Math.sin(a) * length / steps
    pts.push([x, y])
    if (depth > 0 && i > 1 && i < steps && rnd() < .62) grow(out, rnd, x, y, a + (rnd() < .5 ? -1 : 1) * (.45 + rnd() * .5), length * (.45 + rnd() * .25), width * .58, depth - 1)
  }
  out.push({ d: through(pts), w: r1(width) })
}

function draw() {
  const rnd = seeded(11), veins = [], twigs = [], cells = [], axons = []
  // Veins, all the way across.
  for (const [y0, sway, width] of [[52, 13, 3], [178, 17, 3.6], [312, 14, 3.2], [432, 12, 2.8]]) {
    const phase = rnd() * 6, pts = []
    for (let x = -24; x <= W + 24; x += 24) pts.push([x, y0 + Math.sin(x / 62 + phase) * sway + (rnd() - .5) * 7])
    veins.push({ d: through(pts), w: width })
    pts.forEach(([x, y], i) => { if (i % 2) grow(veins, rnd, x, y, (i % 4 === 1 ? -1 : 1) * (.4 + rnd() * .45), 46 + rnd() * 34, width * .5, 2) })
  }
  // Neurons in between, each reaching across to the next.
  for (const row of [[[48, 112], [196, 126], [330, 104]], [[98, 246], [262, 238]], [[40, 378], [186, 366], [318, 384]]]) {
    const ends = [[-24, row[0][1] + 10], ...row, [W + 24, row.at(-1)[1] - 12]]
    for (let i = 0; i < ends.length - 1; i++) {
      const [ax, ay] = ends[i], [bx, by] = ends[i + 1], up = i % 2 ? 15 : -15
      axons.push(through([[ax, ay], [ax + (bx - ax) * .3, ay + (by - ay) * .3 + up], [ax + (bx - ax) * .7, ay + (by - ay) * .7 - up * .6], [bx, by]]))
    }
    for (const [x, y] of row) {
      const arms = 7, turn = rnd() * 6, size = 6.5 + rnd() * 2, edge = []
      for (let k = 0; k < arms; k++) {
        const a = turn + k * Math.PI * 2 / arms, mid = a + Math.PI / arms
        // The body of the cell is drawn out toward each arm.
        edge.push([[x + Math.cos(a) * size * 1.7, y + Math.sin(a) * size * 1.7], [x + Math.cos(mid) * size * .8, y + Math.sin(mid) * size * .8]])
        grow(twigs, rnd, x + Math.cos(a) * size * 1.4, y + Math.sin(a) * size * 1.4, a, 24 + rnd() * 16, 1.5, 2)
      }
      const mids = edge.map(e => e[1])
      cells.push({ x, y, size, d: `M${mids.at(-1).map(r1).join(' ')}` + edge.map(([tip, m]) => `Q${r1(x)} ${r1(y)} ${tip.map(r1).join(' ')}Q${r1(x)} ${r1(y)} ${m.map(r1).join(' ')}`).join('') + 'Z' })
    }
  }
  return { veins, twigs, cells, axons }
}
const NET = draw()

export default function BodyNet() {
  const glow = useId()
  return (
    <svg className="body-net" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" data-testid="body-net">
      <defs>
        <radialGradient id={glow}><stop className="net-glow" offset="0" stopOpacity=".6" /><stop className="net-glow" offset="1" stopOpacity="0" /></radialGradient>
      </defs>
      <g className="net-veins">{NET.veins.map((v, i) => <path key={i} d={v.d} strokeWidth={v.w} />)}</g>
      <g className="net-axons">{NET.axons.map((d, i) => <path key={i} d={d} />)}</g>
      <g className="net-sheaths">{NET.axons.map((d, i) => <path key={i} d={d} />)}</g>
      <g className="net-twigs">{NET.twigs.map((t, i) => <path key={i} d={t.d} strokeWidth={t.w} />)}</g>
      {NET.cells.map((c, i) => (
        <g key={i} className="net-cell">
          <circle cx={c.x} cy={c.y} r={c.size * 3.6} fill={`url(#${glow})`} />
          <circle cx={c.x} cy={c.y} r={c.size} /><path d={c.d} />
          <circle className="net-heart" cx={c.x} cy={c.y} r={r1(c.size * .38)} />
        </g>
      ))}
      {/* A slow light along the threads. Still when the phone asks for less motion. */}
      <g className="net-sparks">{NET.axons.map((d, i) => <path key={i} d={d} pathLength="100" style={{ animationDelay: `${-i * 2.3}s` }} />)}</g>
    </svg>
  )
}
