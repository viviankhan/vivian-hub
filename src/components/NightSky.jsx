// src/components/NightSky.jsx
// ─────────────────────────────────────────────────────────────
// The sky behind the night you slept, in the layers sidebar (DayLayers.jsx).
// Stars scattered unevenly, most of them faint and tiny, a few bright ones with
// a glow and a few that sparkle; a pale milky way; a crescent moon. The colours
// and the fade toward morning are in index.css (.layer-night).
//
// The scatter is the same every time, so the sky doesn't jump when the page
// redraws. It is drawn at its real size, never stretched: a short night shows
// the top of it, a very long one carries on.
// ─────────────────────────────────────────────────────────────
import { useId } from 'react'

const W = 340, H = 1240
// The same "random" numbers each time.
const dice = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const WHITES = ['#FFFFFF', '#FFFFFF', '#DCE6FF', '#FFF1D6', '#F3E4FF']
const r2 = (n) => Math.round(n * 100) / 100

// The milky way wanders down the sky: its middle at a height.
const river = (y) => 95 + 62 * Math.sin((y / H) * Math.PI * 4 + .6)

const STARS = (() => {
  const roll = dice(20), out = []
  for (let i = 0; i < 430; i++) {
    const y = roll() * H, near = roll() < .5
    // Half of them gather along the milky way, thicker toward its middle.
    const x = near ? river(y) + (roll() + roll() + roll() - 1.5) * 62 : roll() * W
    const big = roll() ** 5
    if (x < 1 || x > W - 1) continue
    out.push({ x: r2(x), y: r2(y), r: r2(.28 + big * .85), o: r2(.3 + roll() * .4 + big * .3), c: WHITES[Math.floor(roll() * WHITES.length)] })
  }
  return out
})()
const GLOWS = STARS.filter(s => s.r > .85)

// The ones that sparkle, by hand: across, down, size, and when each one starts.
const SPARKLES = [[38, 74, 6, 0], [122, 38, 4, 1.7], [84, 168, 4.5, 3.1], [22, 262, 4, 2.2], [142, 236, 6.5, .9], [64, 342, 5, 3.8], [128, 420, 4, 1.2], [30, 498, 5.5, 2.7], [104, 588, 4.5, .4], [152, 690, 5, 3.4], [44, 772, 4, 1.9]]
const sparkle = (r) => `M0 ${-r}Q${r * .1} ${-r * .1} ${r} 0Q${r * .1} ${r * .1} 0 ${r}Q${-r * .1} ${r * .1} ${-r} 0Q${-r * .1} ${-r * .1} 0 ${-r}Z`

const MILK = Array.from({ length: 16 }, (_, i) => { const y = (i + .5) * H / 16; return [r2(river(y)), y, 52 + (i % 3) * 12] })

export default function NightSky() {
  const id = useId().replace(/:/g, '')
  return (
    <>
      <svg className="night-stars" aria-hidden="true" width="100%" height="100%">
        <defs>
          <radialGradient id={`milk-${id}`}><stop offset="0" stopColor="#C9C2FF" stopOpacity=".2" /><stop offset="1" stopColor="#C9C2FF" stopOpacity="0" /></radialGradient>
          <radialGradient id={`glow-${id}`}><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".3" stopColor="#fff" stopOpacity=".2" /><stop offset=".6" stopColor="#fff" stopOpacity=".05" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          <pattern id={`sky-${id}`} width={W} height={H} patternUnits="userSpaceOnUse">
            {MILK.map(([x, y, r]) => <ellipse key={y} cx={x} cy={y} rx={r} ry={r * 1.35} fill={`url(#milk-${id})`} />)}
            {GLOWS.map(s => <circle key={s.x} cx={s.x} cy={s.y} r={s.r * 6} fill={`url(#glow-${id})`} />)}
            {STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.c} opacity={s.o} />)}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#sky-${id})`} />
        {SPARKLES.map(([x, y, r, wait]) => (
          <g key={y} transform={`translate(${x} ${y})`}>
            <g className="night-sparkle" style={{ animationDelay: `-${wait}s` }}>
              <circle r={r * 1.9} fill={`url(#glow-${id})`} /><path d={sparkle(r)} fill="#FFFBEF" />
            </g>
          </g>
        ))}
      </svg>
      <svg className="layer-night-moon" aria-hidden="true" viewBox="0 0 24 24" width="22" height="22"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" fill="currentColor" /></svg>
    </>
  )
}
