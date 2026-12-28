// The real sky over the campfire (lib/realSky.js): worked out for this minute, where
// you are. The stars go into the painted sky, so clouds pass in front of them. The
// zodiac's lines and names, and the planets', only come up while the screen is touched.
import { useEffect, useState } from 'react'

// → { map, paper } once it's loaded; null until then; false if it can't be.
export function useRealSky({ box, now, spot, lit, dawn = false }) {
  const [kit, setKit] = useState(null), [real, setReal] = useState(null), [size, setSize] = useState(null), minute = Math.floor(now / 60000)
  useEffect(() => {
    let on = true
    Promise.all([import('../lib/realSky.js'), import('../assets/stars.json')]).then(([sky, stars]) => on && setKit({ ...sky, data: stars.default })).catch(() => on && setReal(false))
    const el = box.current, read = () => { const foot = parseFloat(getComputedStyle(el.querySelector('.camp-flame') || el).bottom) || el.clientHeight * .31; setSize(q => q?.w === el.clientWidth && q?.h === el.clientHeight ? q : { w: el.clientWidth, h: el.clientHeight, ground: el.clientHeight - foot - 42 }) }
    read(); const see = new ResizeObserver(read); see.observe(el)
    return () => { on = false; see.disconnect() }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!kit || !size?.w) return
    try { const map = kit.mapSky({ ms: minute * 60000, at: spot, ...size, lit, dawn, data: kit.data }); setReal({ map, ...size, paper: kit.paintSky(map, size.w, size.h) }) } catch { setReal(false) }
  }, [kit, size, minute, spot?.lat, spot?.lng])   // eslint-disable-line react-hooks/exhaustive-deps
  return real
}

// The lines are behind the trees; `names` are in front of them, clear of the moon and of each other.
export function SkyLines({ real, on, names }) {
  if (!real) return null
  const { map, w, h, ground } = real, top = `slp-lines${on ? ' on' : ''}`, box = { viewBox: `0 0 ${w} ${h}`, 'aria-hidden': true }
  if (!names) return <svg {...box} className={top} data-testid="sky-lines" data-face={Math.round(map.face)} data-stars={map.stars.length}>
    <clipPath id="slp-over"><rect width={w} height={ground + 8} /></clipPath>
    <g clipPath="url(#slp-over)">{map.lines.map((l, i) => <path key={i} d={l.d} pathLength="1" className={l.name ? 'zod' : ''} style={{ '--i': i % 9 }} />)}{map.lines.filter(l => l.name).map((l, i) => <path key={'g' + l.name} d={l.d} pathLength="1" className="run" style={{ '--i': i }} />)}</g>
  </svg>
  const put = [], place = (name, x, y, r) => {
    const px = Math.min(w - 48, Math.max(48, x)), free = (v) => v > 50 && v < ground - 14 && put.every(q => Math.abs(q.x - px) > 84 || Math.abs(q.y - v) > 19) && !(map.moon && Math.abs(map.moon[0] - px) < 78 && Math.abs(map.moon[1] - v) < 42)
    const at = [0, 18, -18, 36, -36, 54, -54, 72, -72].map(d => y + d).find(free); if (at != null) put.push({ name, x: px, y: at, planet: r })
  }
  for (const p of map.planets) if (p.at[1] < ground - 45) place(p.name, p.at[0], p.at[1] + 20, true)
  for (const l of map.lines) if (l.at) place(l.name, l.at[0], l.at[1] + 5, false)
  return <svg {...box} className={top} data-testid="sky-names">{put.map((q, i) => <text style={{ '--i': i }} key={q.name} className={q.planet ? 'planet' : ''} x={q.x} y={q.y}>{q.name}</text>)}</svg>
}
