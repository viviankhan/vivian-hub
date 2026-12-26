// src/components/TravelMap.jsx
// ─────────────────────────────────────────────────────────────
// Insights → Places: a street map of where you've been, opening on the routes you
// make most: a line for each route, thicker for more trips, and a circle for each
// place, bigger for more time. Globe, in its corner, is a globe with a glow over
// each part of the world you've been in; tap a glow for that area's map. Both only draw what
// lib/travels.js worked out; the list under them is PlacesInsights.jsx.
//
// The map moves with one finger and pinches with two. Tap twice to go in, or tap
// twice and slide down or up; tap with two fingers to go out. Its pictures are
// drawn in the theme's colours (.area-tiles in index.css).
//
// LittleGlobe is the small turning one in the corner of Insights that opens it.
//
// The globe is drawn from the app's own dots (lib/landDots.js). The street map's
// pictures come from OpenStreetMap, and are asked for once Places is open.
// ─────────────────────────────────────────────────────────────
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { landDots } from '../lib/landDots.js'
import { fitView, tilesFor, tileLevel, onView, moved, zoomed, between, NEAREST } from '../lib/spotMap.js'
import { busiest } from '../lib/travels.js'
import { roadFor, findRoads, ROADS_EVENT } from '../lib/roads.js'
import { InlineIcon } from './IconPicker.jsx'

const RAD = Math.PI / 180
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }

function useSize() {
  const ref = useRef(null), [size, setSize] = useState([0, 0])
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    const see = () => setSize([el.clientWidth, el.clientHeight]); see()
    const o = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(see) : null
    o?.observe(el); return () => o?.disconnect()
  }, [])
  return [ref, ...size]
}

// Where a spot is on the globe as it's turned: x and y from its middle, and
// how far round it is towards you (below 0 is the far side).
function turned(p, c) {
  const a = (p.lng - c.lng) * RAD, f = p.lat * RAD, f0 = c.lat * RAD
  return { x: Math.cos(f) * Math.sin(a), y: -(Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(a)), z: Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(a) }
}

// The globe itself, turned to `at`: sea, land in dots, and a darker dot for each town.
function draw(el, { w, h, r, at, regions, every = 1, spot = 3 }) {
  const d = Math.min(3, window.devicePixelRatio || 1), g = el.getContext('2d'), tone = getComputedStyle(el)
  if (el.width !== Math.round(w * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d) }
  g.setTransform(d, 0, 0, d, w / 2 * d, h / 2 * d); g.globalAlpha = 1; g.clearRect(-w, -h, w * 2, h * 2)
  const teal = tone.getPropertyValue('--teal').trim() || '#4A9EB5'
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = '#fff'; g.fill()
  const sea = g.createRadialGradient(-r * .35, -r * .4, r * .1, 0, 0, r); sea.addColorStop(0, 'rgba(255,255,255,.95)'); sea.addColorStop(1, teal)
  g.globalAlpha = .28; g.fillStyle = sea; g.fill()
  g.fillStyle = teal
  const land = landDots(), big = r > 60
  for (let i = 0; i < land.length; i += every) { const q = turned(land[i], at); if (q.z <= 0) continue; g.globalAlpha = .25 + .75 * q.z; g.beginPath(); g.arc(q.x * r, q.y * r, big ? .6 + q.z * .8 : .5 + q.z * .4, 0, 7); g.fill() }
  g.fillStyle = tone.getPropertyValue('--forest').trim() || '#2A4858'
  for (const a of regions.flatMap(x => x.areas)) {
    const q = turned(a, at); if (q.z <= 0) continue
    if (!big) { g.globalAlpha = q.z * .3; g.beginPath(); g.arc(q.x * r, q.y * r, spot * 2.2, 0, 7); g.fill() }
    g.globalAlpha = q.z; g.beginPath(); g.arc(q.x * r, q.y * r, spot, 0, 7); g.fill()
  }
}

// The little one at the top right of Insights, under its title, always turning. It opens Places.
// It holds still for anyone whose phone is set to less motion.
const LITTLE = 40
export function LittleGlobe({ regions, onOpen }) {
  const canvas = useRef(null)
  useEffect(() => {
    const el = canvas.current, at = { lat: 18, lng: regions[0]?.lng ?? -40 }, start = at.lng
    const show = () => draw(el, { w: LITTLE, h: LITTLE, r: LITTLE / 2 - 1, at, regions, every: 4, spot: 1.7 })
    show(); if (calm()) return
    let id, last = 0, t0
    const step = (t) => { t0 ??= t; if (t - last > 45) { last = t; at.lng = start - (t - t0) / 1000 * 15; show(); el.dataset.turn = Math.round(at.lng) } id = requestAnimationFrame(step) }   // once round in 24 seconds
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [regions])
  return <button type="button" className="lv-globe" data-testid="lv-places" aria-label="Places" onClick={onOpen}><canvas ref={canvas} aria-hidden="true" /></button>
}

function Globe({ regions, onOpen }) {
  const [box, w, h] = useSize(), canvas = useRef(null), hand = useRef(null), spun = useRef(false)
  const R = Math.max(60, Math.min(w, h) / 2 - 24)
  const home = regions[0], [at, setAt] = useState(() => (calm() ? { lat: home.lat, lng: home.lng } : { lat: 12, lng: home.lng - 80 }))
  // It turns to where you are once, as it opens; after that it's yours to turn.
  useEffect(() => {
    if (calm()) return
    let id, t0
    const from = { lat: 12, lng: home.lng - 80 }
    const step = (t) => { t0 ??= t; const k = Math.min(1, (t - t0) / 1100), e = 1 - (1 - k) ** 3; if (spun.current) return; setAt({ lat: from.lat + (home.lat - from.lat) * e, lng: from.lng + 80 * e }); if (k < 1) id = requestAnimationFrame(step) }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (canvas.current && w) draw(canvas.current, { w, h, r: R, at, regions })
  }, [at, w, h, R, regions])
  const down = (e) => { spun.current = true; hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at, far: false } }
  const move = (e) => {
    const s = hand.current; if (!s || s.id !== e.pointerId) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (!s.far && Math.hypot(dx, dy) < 6) return
    if (!s.far) { s.far = true; try { e.currentTarget.setPointerCapture(e.pointerId) } catch {} }
    setAt({ lat: Math.max(-80, Math.min(80, s.at.lat + dy / R / RAD * .8)), lng: ((s.at.lng - dx / R / RAD * .8 + 540) % 360) - 180 })
  }
  const up = () => { hand.current = null }
  const most = Math.max(...regions.map(r => r.mins), 1)
  return (
    <div ref={box} className="globe" data-testid="globe" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <canvas ref={canvas} aria-hidden="true" style={{ width: w || '100%', height: h || '100%' }} />
      {/* The road map of where you are; its own button in this corner comes back. */}
      <button type="button" className="area-back" data-testid="globe-map" onPointerDown={e => e.stopPropagation()} onClick={() => onOpen(regions.find(r => r.places.some(p => p.here)) || home)}>Map</button>
      {w > 0 && regions.map(r => {
        const q = turned(r, at); if (q.z < .12) return null
        const size = 22 + 26 * Math.sqrt(r.mins / most), here = r.places.some(p => p.here)
        return (
          <button key={r.id} type="button" className={`globe-spot ${here ? 'here' : ''}`} data-testid="globe-spot" aria-label={`Open the map around ${r.name || 'an unnamed spot'}`}
            style={{ left: w / 2 + q.x * R, top: h / 2 + q.y * R, '--s': `${size}px`, zIndex: Math.round(q.z * 10) }} onClick={() => onOpen(r)}>
            <i /><span>{r.name || 'Unnamed spot'}</span>
          </button>
        )
      })}
    </div>
  )
}

// The shade a route has on the map and in the list, by how many trips it has
// beside the others: the darkest for the one you make most.
export const routeShade = (i) => `color-mix(in srgb, var(--teal) ${Math.min(45, i * 9)}%, var(--forest))`

const TWICE_MS = 320, NEAR_PX = 30

function AreaMap({ region, routes, tab, front, picked, onPick, onBack }) {
  const [box, w, h] = useSize(), [view, setView] = useState(null), [missing, setMissing] = useState(false)
  const live = useRef(null), going = useRef(0), hand = useRef({ fingers: new Map(), dragged: false }), loaded = useRef(new Set()), level = useRef({ now: null, was: null })
  const ids = useMemo(() => new Set(region.places.map(p => p.id)), [region])
  // The roads for the routes drawn strongly, as they come in (lib/roads.js).
  const [, setRoads] = useState(0), strongIds = tab === 'routes' ? [picked, ...front].join() : ''
  useEffect(() => { const h = () => setRoads(n => n + 1); window.addEventListener(ROADS_EVENT, h); return () => window.removeEventListener(ROADS_EVENT, h) }, [])
  useEffect(() => { if (strongIds) findRoads(routes.filter(r => picked === r.id || front.has(r.id)).sort((a, b) => (b.id === picked) - (a.id === picked))) }, [strongIds, routes])   // eslint-disable-line react-hooks/exhaustive-deps
  const wayOf = (r) => roadFor(r) || r.track || []
  const put = (v) => { live.current = v; setView(v) }
  const stop = () => cancelAnimationFrame(going.current)
  useEffect(() => stop, [])
  // Glide to a view, so you can see where it went. Straight there with less motion.
  const fly = (to) => {
    stop(); if (!to) return
    const from = live.current; if (!from || calm()) { put(to); return }
    let t0
    const step = (t) => { t0 ??= t; const k = Math.min(1, (t - t0) / 380); put(between(from, to, 1 - (1 - k) ** 3)); if (k < 1) going.current = requestAnimationFrame(step) }
    going.current = requestAnimationFrame(step)
  }
  const ends = (list) => list.flatMap(r => [r.a, r.b, ...wayOf(r)])
  const fit = (points, pad = 56) => fitView(points, w, h, { pad, whole: false })
  // What there is to see first: the routes you make most, or the places where you spend the most time.
  const whole = () => {
    const top = tab === 'routes' ? busiest(routes.filter(r => ids.has(r.a.id) || ids.has(r.b.id)), region.main) : []
    return top.length ? fit(ends(top)) : fit(region.places.filter(p => region.main.includes(p.id)), 72)
  }
  useEffect(() => { if (w && h && !live.current) put(whole()) }, [w, h])   // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } if (w && !picked) fly(whole()) }, [tab])   // eslint-disable-line react-hooks/exhaustive-deps
  // Picking something from the list brings it into the picture.
  const pickedRoute = routes.find(r => r.id === picked), pickedPlace = region.places.find(p => p.id === picked)
  useEffect(() => {
    if (!w || !h) return
    if (pickedRoute) fly(fit(ends([pickedRoute])))
    else if (pickedPlace && live.current) { const q = onView(live.current, pickedPlace, w, h); if (q.x < 40 || q.y < 56 || q.x > w - 56 || q.y > h - 60) fly({ ...fitView([pickedPlace], w, h), z: Math.max(13, live.current.z) }) }
  }, [picked, w > 0 && h > 0])   // eslint-disable-line react-hooks/exhaustive-deps

  const spot = (e) => { const r = box.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const down = (e) => {
    stop()
    const s = hand.current, at = spot(e), t = performance.now()
    if (!s.fingers.size) {
      const again = s.tap && t - s.tap.t < TWICE_MS && Math.hypot(at.x - s.tap.x, at.y - s.tap.y) < NEAR_PX && !e.target.closest('button')
      Object.assign(s, { dragged: !!again, twice: again ? { at, y: at.y, slid: false } : null, two: false, trail: [], t })
    } else { s.two = !s.dragged; s.twice = null }
    s.tap = null
    s.fingers.set(e.pointerId, at)
  }
  const move = (e) => {
    const s = hand.current, f = s.fingers, was = f.get(e.pointerId); if (!was) return
    const now = spot(e), other = [...f].find(([id]) => id !== e.pointerId)?.[1], far = Math.hypot(now.x - was.x, now.y - was.y)
    if (s.twice) {
      if (!s.twice.slid && Math.abs(now.y - s.twice.y) < 6) return
      s.twice.slid = true; f.set(e.pointerId, now)
      put(zoomed(live.current, (now.y - was.y) / 90, s.twice.at, w, h)); return
    }
    if ((!s.dragged || s.two) && far < 6) return
    s.dragged = true; s.two = false
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
    f.set(e.pointerId, now)
    if (!other) {
      const t = performance.now(); s.trail = [...s.trail.filter(p => t - p.t < 90), { ...now, t }]
      put(moved(live.current, now.x - was.x, now.y - was.y)); return
    }
    const gap = (a) => Math.max(20, Math.hypot(a.x - other.x, a.y - other.y)), mid = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
    s.trail = []
    put(moved(zoomed(live.current, Math.log2(gap(now) / gap(was)), mid, w, h), (now.x - was.x) / 2, (now.y - was.y) / 2))
  }
  // The tap that ends a drag isn't a tap on what's under it.
  const justMoved = () => hand.current.dragged && performance.now() - (hand.current.over || 0) < 350
  const up = (e) => {
    const s = hand.current, at = s.fingers.get(e.pointerId); if (!at) return
    const mid = s.fingers.size > 1 ? [...s.fingers.values()].reduce((m, p) => ({ x: m.x + p.x / s.fingers.size, y: m.y + p.y / s.fingers.size }), { x: 0, y: 0 }) : null
    s.fingers.delete(e.pointerId); s.over = performance.now()
    if (e.type === 'pointercancel') { s.two = false; s.twice = null; return }
    const t = performance.now()
    if (mid) { if (s.two && t - s.t < 400) fly(zoomed(live.current, -1, mid, w, h)); s.two = false; s.dragged = true; return }
    if (s.twice) { if (!s.twice.slid) fly(zoomed(live.current, 1, at, w, h)); s.twice = null; return }
    if (!s.dragged) { s.tap = { ...at, t }; return }
    // Let go while it's moving and it carries on a little, then stops.
    const a = s.trail[0], b = s.trail.at(-1)
    if (!a || t - b.t > 60 || b.t - a.t < 10 || calm()) return
    let vx = (b.x - a.x) / (b.t - a.t), vy = (b.y - a.y) / (b.t - a.t), last
    const glide = (n) => { const dt = Math.min(40, n - (last ?? n)); last = n; put(moved(live.current, vx * dt, vy * dt)); const slow = Math.exp(-dt / 190); vx *= slow; vy *= slow; if (Math.hypot(vx, vy) > .03) going.current = requestAnimationFrame(glide) }
    going.current = requestAnimationFrame(glide)
  }
  // A trackpad pinch, or the wheel with ctrl held. The wheel alone still scrolls the page.
  useEffect(() => {
    const el = box.current; if (!el || !w) return
    const wheel = (e) => { if (!(e.ctrlKey || e.metaKey) || !live.current) return; e.preventDefault(); stop(); put(zoomed(live.current, Math.max(-.6, Math.min(.6, -e.deltaY / 60)), spot(e), w, h)) }
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel)
  }, [w, h])   // eslint-disable-line react-hooks/exhaustive-deps

  // Circles crowded under one finger: a tap goes in closer first, to tell them apart.
  const pick = (id) => {
    if (justMoved()) return
    const p = region.places.find(x => x.id === id), me = onView(view, p, w, h), near = region.places.filter(x => { const q = onView(view, x, w, h); return Math.hypot(q.x - me.x, q.y - me.y) < 24 })
    const closer = near.length > 1 && picked !== id ? fitView(near, w, h, { pad: 64, whole: false, closest: NEAREST - 1 }) : null
    if (closer && closer.z > view.z + .5) { fly(closer); return }
    onPick(picked === id ? null : id)
  }
  const step = (by) => fly(zoomed(live.current, by, { x: w / 2, y: h / 2 }, w, h))

  // The last step's pictures stay underneath until the new ones have come.
  let tiles = []
  if (view) {
    const z = tileLevel(view.z), l = level.current
    if (z !== l.now) { l.was = l.now; l.now = z }
    if (l.was != null && Math.abs(l.was - z) <= 3) tiles = tilesFor(view, w, h, l.was).filter(t => loaded.current.has(t.url))
    tiles = [...tiles, ...tilesFor(view, w, h)]
  }
  const onRoutes = tab === 'routes', most = Math.max(...region.places.map(p => p.mins), 1), trips = Math.max(...routes.map(r => r.n), 1)
  const sizeOf = (p) => (onRoutes ? 12 + 10 * Math.sqrt(p.mins / most) : 16 + 28 * Math.sqrt(p.mins / most))
  const lines = view ? routes.map((r, i) => ({ r, i })).filter(({ r }) => ids.has(r.a.id) || ids.has(r.b.id)).reverse().map(({ r, i }) => ({ r, i, on: picked === r.id,
    strong: onRoutes && (pickedRoute ? picked === r.id : front.has(r.id)), road: !!roadFor(r), pts: [r.a, ...wayOf(r), r.b].map(p => onView(view, p, w, h)).map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') })).sort((a, b) => a.strong - b.strong) : []
  // Names on as many places as fit without covering each other: what's picked, then
  // the ends of the routes you make most, then where you spend the most time.
  const named = new Set()
  if (view) {
    const wanted = pickedRoute ? [pickedRoute.a, pickedRoute.b] : [...(pickedPlace ? [pickedPlace] : []), ...(onRoutes ? routes.filter(r => front.has(r.id)).flatMap(r => [r.a, r.b]) : []), ...[...region.places].sort((a, b) => b.mins - a.mins)], taken = []
    for (const p of wanted) {
      if (named.has(p.id) || !ids.has(p.id) || (!p.name && picked !== p.id && !pickedRoute)) continue
      const q = onView(view, p, w, h), half = Math.min(150, 18 + 6.6 * (p.name || 'Unnamed spot').length) / 2, y = q.y + sizeOf(p) / 2 + 8
      if (taken.some(b => Math.abs(b.x - q.x) < b.half + half && Math.abs(b.y - y) < 22)) continue
      taken.push({ x: q.x, y, half }); named.add(p.id)
    }
  }
  return (
    <div ref={box} className="area-map" data-testid="area-map" data-z={view ? view.z.toFixed(2) : undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {view && <>
        <div className="area-tiles" aria-hidden="true">
          {tiles.map(t => <img key={t.id} src={t.url} alt="" draggable="false" style={{ left: t.left, top: t.top, width: t.size + .5, height: t.size + .5 }} onLoad={() => { loaded.current.add(t.url); setMissing(false) }} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; setMissing(true) }} />)}
        </div>
        <svg width={w} height={h} aria-hidden="true">
          {lines.map(({ r, i, on, strong, road, pts }) => {
            const wide = strong ? 3 + 5 * r.n / trips : 1.5
            return (
              <g key={r.id} className={`area-line ${strong ? 'strong' : ''}`}>
                {strong && <polyline points={pts} className="area-edge" strokeWidth={wide + 3.5} />}
                <polyline points={pts} className={`area-route ${road || r.track ? '' : 'guess'} ${on ? 'on' : ''}`} strokeWidth={wide} style={{ stroke: routeShade(i) }} />
                {onRoutes && <polyline points={pts} className="area-touch" data-testid="area-touch" onClick={() => { if (!justMoved()) onPick(on ? null : r.id) }} />}
              </g>
            )
          })}
        </svg>
        {region.places.map(p => {
          const q = onView(view, p, w, h); if (q.x < -40 || q.y < -40 || q.x > w + 40 || q.y > h + 40) return null
          return (
            <button key={p.id} type="button" className={`area-spot ${picked === p.id ? 'on' : ''} ${p.here ? 'here' : ''}`} data-testid="area-spot" aria-pressed={picked === p.id} aria-label={p.name || 'Unnamed spot'}
              style={{ left: q.x, top: q.y, '--s': `${sizeOf(p)}px`, zIndex: picked === p.id ? 3 : 2 }} onClick={() => pick(p.id)}><i />{named.has(p.id) && <span>{p.name || 'Unnamed spot'}</span>}</button>
          )
        })}
      </>}
      {missing && <span className="area-none">Some of the map couldn’t load</span>}
      <button type="button" className="area-back" data-testid="area-back" onPointerDown={e => e.stopPropagation()} onClick={onBack}>Globe</button>
      <div className="area-zoom" onPointerDown={e => e.stopPropagation()}>
        <button type="button" aria-label="Closer" onClick={() => step(1)}>+</button>
        <button type="button" aria-label="Further out" onClick={() => step(-1)}>−</button>
        <button type="button" data-testid="area-whole" aria-label={onRoutes ? 'Show the routes you make most' : 'Show the places you’re at most'} onClick={() => { onPick(null); fly(whole()) }}><InlineIcon id={onRoutes ? "route" : "target"} size={20} /></button>
      </div>
      {/* The route finder asks for both links. */}
      <span className="spot-credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Fix the map</a></span>
    </div>
  )
}

// `tab` is what the list under it shows, 'places' or 'routes', and `front` the ids
// of the routes in it: those are drawn strongly and the rest faintly.
export default function TravelMap({ data, tab, front, picked, onPick, onGlobe }) {
  // The map comes first, on the part of the world you're in; the globe is a tap away.
  const here = data.regions.find(r => r.places.some(p => p.here)) || data.regions[0]
  const [open, setOpen] = useState(null), [globe, setGlobe] = useState(false)
  const show = (id) => { setOpen(id); setGlobe(false) }
  // Something picked from the list opens the area it's in.
  const wanted = picked && data.regions.find(r => r.places.some(p => p.id === picked || data.routes.some(x => x.id === picked && x.a.id === p.id)))
  useEffect(() => { if (wanted) show(wanted.id) }, [picked])   // eslint-disable-line react-hooks/exhaustive-deps
  // Routes are only on the map, so asking for them opens it.
  useEffect(() => { if (tab === 'routes') setGlobe(false) }, [tab])
  const region = data.regions.find(r => r.id === open) || here
  return globe
    ? <Globe regions={data.regions} onOpen={(r) => show(r.id)} />
    : <AreaMap key={region.id} region={region} routes={data.routes} tab={tab} front={front} picked={picked} onPick={onPick} onBack={() => { setGlobe(true); onGlobe() }} />
}
