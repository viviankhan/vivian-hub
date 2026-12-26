// src/components/NightSky.jsx
// ─────────────────────────────────────────────────────────────
// The sky behind the night you slept, in the layers sidebar (DayLayers.jsx).
// Stars scattered unevenly, most of them faint and tiny, a few bright ones with
// a glow and a few that sparkle; a pale milky way. The colours and the fade
// toward morning are in index.css (.layer-night).
//
// The moon and the meteors are the real ones for that night (lib/nightSky.js):
// the moon has the shape it had, goes copper red in a total eclipse, is bigger
// and brighter for a supermoon and has a blue glow for a blue moon. A shower
// leaves trails, more of them the stronger it is, and now and then one falls.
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

// Where each trail starts (across and down, in % so they fit any night) and how
// long it is. They all come from the same side, spreading out a little, as they do.
const TRAILS = [[58, 20, 46], [26, 34, 34], [80, 40, 40], [44, 9, 30], [12, 52, 42], [66, 57, 30], [34, 48, 26], [90, 24, 28], [50, 68, 34], [16, 16, 24], [74, 72, 24], [38, 26, 20]]
const lean = (x) => 128 - x * .22
export const trailsFor = (rate) => Math.min(TRAILS.length, 2 + Math.round(rate / 9))

function Meteors({ id, rate }) {
  const n = trailsFor(rate)
  return (
    <g data-testid="night-meteors" data-count={n}>
      {TRAILS.slice(0, n).map(([x, y, long], i) => (
        <svg key={i} x={`${x}%`} y={`${y}%`} overflow="visible"><g transform={`rotate(${lean(x)})`} opacity={.5 + (i % 3) * .15}>
          <path d={`M0 0L${long} -.7A.7 .7 0 0 1 ${long} .7Z`} fill={`url(#trail-${id})`} /><circle cx={long} r="1.1" fill="#fff" />
        </g></svg>
      ))}
      {[[70, 12, 0], [36, 30, 5], [84, 46, 9]].slice(0, n > 4 ? 3 : 1).map(([x, y, wait]) => (
        <svg key={x} x={`${x}%`} y={`${y}%`} overflow="visible"><g transform={`rotate(${lean(x)})`}><g className="night-falling" style={{ animationDelay: `${wait}s` }}>
          <path d="M0 0L64 -1A1 1 0 0 1 64 1Z" fill={`url(#trail-${id})`} /><circle cx="64" r="1.6" fill="#fff" />
        </g></g></svg>
      ))}
    </g>
  )
}

// The lit part: the sunlit edge, and back along the line between day and night.
const R = 9
function litPath(angle, south) {
  const waxing = angle < 180, right = waxing !== south ? 1 : 0, rx = Math.abs(Math.cos(angle * Math.PI / 180)) * R, crescent = angle < 90 || angle > 270
  return `M0 ${-R}A${R} ${R} 0 0 ${right} 0 ${R}A${rx.toFixed(2)} ${R} 0 0 ${crescent ? 1 - right : right} 0 ${-R}Z`
}
const SEAS = [[-3.2, -3.4, 2.6, 2.1], [1.6, -4, 2, 1.5], [3.4, -.6, 1.7, 2], [-4.4, 1.4, 1.9, 2.6], [.4, 5, 1.5, 1]]

// lean: how far its lit side is turned, when that's known (lib/realSky.js).
export function Moon({ id, sky, lean = null }) {
  const { angle, eclipse, supermoon, bluemoon, south } = sky, red = eclipse?.total
  const glow = red ? '#FF7A4D' : bluemoon ? '#8FC1FF' : '#FBEFCB', tilt = angle < 180 ? 22 : -22, size = supermoon ? 42 : 34
  // How far the shadow has come across: just touching at 0, right over at 1.
  const shade = eclipse && !red ? 2.7 * R + R - 2 * R * eclipse.dark : 0
  return (
    <svg className="layer-night-moon" data-testid="night-moon" data-moon={sky.name} data-red={red ? '1' : undefined} aria-hidden="true" viewBox="-17 -17 34 34" width={size} height={size} style={{ right: 27 - size / 2, top: Math.max(0, 17 - size / 2) }}>
      <defs>
        <radialGradient id={`halo-${id}`}><stop offset=".45" stopColor={glow} stopOpacity={supermoon || bluemoon || red ? .55 : .34 * sky.lit + .06} /><stop offset="1" stopColor={glow} stopOpacity="0" /></radialGradient>
        <radialGradient id={`face-${id}`} cx=".4" cy=".35" r=".8">{red
          ? <><stop offset="0" stopColor="#E8895A" /><stop offset=".55" stopColor="#B8472F" /><stop offset="1" stopColor="#6B1F22" /></>
          : <><stop offset="0" stopColor="#FFFAEA" /><stop offset="1" stopColor={bluemoon ? '#D5E2F7' : '#F3E3B8'} /></>}</radialGradient>
        <clipPath id={`lit-${id}`}><path d={sky.lit > .985 || eclipse ? `M0 ${-R}A${R} ${R} 0 1 1 0 ${R}A${R} ${R} 0 1 1 0 ${-R}Z` : litPath(angle, south)} /></clipPath>
      </defs>
      <circle r="17" fill={`url(#halo-${id})`} />
      {/* The dark side, just visible, so a new moon is still there. */}
      <circle r={R} fill="#3A4275" stroke="#8D95C9" strokeOpacity=".45" strokeWidth=".5" />
      <g transform={`rotate(${lean ?? (south ? -tilt : tilt)})`}>
        <g clipPath={`url(#lit-${id})`}>
          <circle r={R} fill={`url(#face-${id})`} />
          {SEAS.map(([x, y, a, b]) => <ellipse key={x} cx={x} cy={y} rx={a} ry={b} fill={red ? '#5A1A1E' : '#B9A98A'} opacity=".24" />)}
          {shade > 0 && <circle cx={-shade * .8} cy={-shade * .6} r={R * 2.7} fill="#7A2A28" opacity=".92" />}
        </g>
      </g>
    </svg>
  )
}

// The clouds that night, from the forecast (lib/weather.js cloudOver): more of
// them, and thicker, the cloudier it was. The moon still shows through.
const BANK = [[70, 9, 1.5], [22, 22, 1.2], [88, 34, 1.3], [40, 45, 1.6], [12, 58, 1.2], [76, 66, 1.5], [44, 80, 1.3], [90, 88, 1.2]]
function NightClouds({ id, cloud }) {
  const n = Math.round(BANK.length * Math.min(1, (cloud - 25) / 65)), o = .12 + .26 * Math.min(1, (cloud - 40) / 60)
  return <svg className="night-clouds" data-testid="night-clouds" data-cloud={Math.round(cloud)} aria-hidden="true" width="100%" height="100%">
    <defs><radialGradient id={`cl-${id}`}><stop offset="0" stopColor="#D5D3EE" stopOpacity={o * 1.6} /><stop offset="1" stopColor="#D5D3EE" stopOpacity="0" /></radialGradient></defs>
    {BANK.slice(0, n).map(([x, y, k]) => <svg key={y} x={`${x}%`} y={`${y}%`} overflow="visible"><g transform={`scale(${k})`} fill={`url(#cl-${id})`}><ellipse rx="58" ry="17" /><ellipse cx="-20" cy="-8" rx="30" ry="17" /><ellipse cx="18" cy="-11" rx="34" ry="20" /></g></svg>)}
  </svg>
}

// zoom: how much bigger to draw it, for a sky wider than the sidebar's.
export default function NightSky({ sky, zoom = 1 }) {
  const id = useId().replace(/:/g, '')
  return (
    <>
      <svg className="night-stars" aria-hidden="true" width="100%" height="100%">
        <defs>
          <radialGradient id={`milk-${id}`}><stop offset="0" stopColor="#C9C2FF" stopOpacity=".2" /><stop offset="1" stopColor="#C9C2FF" stopOpacity="0" /></radialGradient>
          <radialGradient id={`glow-${id}`}><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".3" stopColor="#fff" stopOpacity=".2" /><stop offset=".6" stopColor="#fff" stopOpacity=".05" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          <linearGradient id={`trail-${id}`} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#DDE6FF" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity=".95" /></linearGradient>
          <pattern id={`sky-${id}`} width={W} height={H} patternUnits="userSpaceOnUse" patternTransform={zoom === 1 ? undefined : `scale(${zoom})`}>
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
        {sky.meteors && <Meteors id={id} rate={sky.meteors.rate} />}
      </svg>
      {sky.moonUp !== false && <Moon id={id} sky={sky} />}
      {sky.cloud >= 40 && <NightClouds id={id} cloud={sky.cloud} />}
    </>
  )
}
