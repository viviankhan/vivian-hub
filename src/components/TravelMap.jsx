// src/components/TravelMap.jsx
// ─────────────────────────────────────────────────────────────
// Insights → Places: a globe with a glow over each part of the world you have
// been in, bigger for more time. Turn it with a finger. Tap a glow and it opens
// into a street map of that area: a circle for each place, bigger for more time,
// and a line for each route, thicker for more trips. Both only draw what
// lib/travels.js worked out; the list under them is PlacesInsights.jsx.
//
// LittleGlobe is the small turning one in the corner of Insights that opens it.
//
// The globe is drawn from the app's own dots (lib/landDots.js). The street map's
// pictures come from OpenStreetMap, and are asked for only once you open it.
// ─────────────────────────────────────────────────────────────
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { landDots } from '../lib/landDots.js'
import { fitView, tilesFor, onView, moved, zoomed, NEAREST } from '../lib/spotMap.js'

const H = 300, R = 128, RAD = Math.PI / 180
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }

function useWidth() {
  const ref = useRef(null), [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    const see = () => setW(el.clientWidth); see()
    const o = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(see) : null
    o?.observe(el); return () => o?.disconnect()
  }, [])
  return [ref, w]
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
const LITTLE = 72
export function LittleGlobe({ regions, onOpen }) {
  const canvas = useRef(null)
  useEffect(() => {
    const el = canvas.current, at = { lat: 18, lng: regions[0]?.lng ?? -40 }, start = at.lng
    const show = () => draw(el, { w: LITTLE, h: LITTLE, r: LITTLE / 2 - 1, at, regions, every: 3, spot: 2.4 })
    show(); if (calm()) return
    let id, last = 0, t0
    const step = (t) => { t0 ??= t; if (t - last > 45) { last = t; at.lng = start - (t - t0) / 1000 * 15; show(); el.dataset.turn = Math.round(at.lng) } id = requestAnimationFrame(step) }   // once round in 24 seconds
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [regions])
  return <button type="button" className="lv-globe" data-testid="lv-places" aria-label="Places" onClick={onOpen}><canvas ref={canvas} aria-hidden="true" /></button>
}

function Globe({ regions, onOpen }) {
  const [box, w] = useWidth(), canvas = useRef(null), hand = useRef(null), spun = useRef(false)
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
    if (canvas.current && w) draw(canvas.current, { w, h: H, r: R, at, regions })
  }, [at, w, regions])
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
    <div ref={box} className="globe" data-testid="globe" style={{ height: H }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <canvas ref={canvas} aria-hidden="true" style={{ width: w || '100%', height: H }} />
      {/* The road map of where you are; its own button in this corner comes back. */}
      <button type="button" className="area-back" data-testid="globe-map" onPointerDown={e => e.stopPropagation()} onClick={() => onOpen(regions.find(r => r.places.some(p => p.here)) || home)}>Map ›</button>
      {w > 0 && regions.map(r => {
        const q = turned(r, at); if (q.z < .12) return null
        const size = 22 + 26 * Math.sqrt(r.mins / most), here = r.places.some(p => p.here)
        return (
          <button key={r.id} type="button" className={`globe-spot ${here ? 'here' : ''}`} data-testid="globe-spot" aria-label={`Open the map around ${r.name || 'an unnamed spot'}`}
            style={{ left: w / 2 + q.x * R, top: H / 2 + q.y * R, '--s': `${size}px`, zIndex: Math.round(q.z * 10) }} onClick={() => onOpen(r)}>
            <i /><span>{r.name || 'Unnamed spot'}</span>
          </button>
        )
      })}
    </div>
  )
}

function AreaMap({ region, routes, picked, onPick, onBack }) {
  const [box, w] = useWidth(), [view, setView] = useState(null), fingers = useRef(new Map()), dragged = useRef(false), [missing, setMissing] = useState(false)
  const ids = useMemo(() => new Set(region.places.map(p => p.id)), [region])
  useEffect(() => { if (w) setView(v => v || fitView(region.places.filter(p => region.main.includes(p.id)), w, H, { pad: 72, whole: false })) }, [w, region])
  // Picking something from the list brings it into the picture.
  const pickedRoute = routes.find(r => r.id === picked), pickedPlace = region.places.find(p => p.id === picked)
  useEffect(() => {
    if (!w || !view) return
    if (pickedRoute) setView(fitView([pickedRoute.a, pickedRoute.b, ...(pickedRoute.track || [])], w, H, { pad: 48, whole: false }))
    else if (pickedPlace) { const q = onView(view, pickedPlace, w, H); if (q.x < 24 || q.y < 24 || q.x > w - 24 || q.y > H - 24) setView({ ...fitView([pickedPlace], w, H), z: view.z }) }
  }, [picked])   // eslint-disable-line react-hooks/exhaustive-deps
  const spot = (e) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const down = (e) => { if (!fingers.current.size) dragged.current = false; fingers.current.set(e.pointerId, spot(e)) }
  const move = (e) => {
    const f = fingers.current, was = f.get(e.pointerId); if (!was) return
    const now = spot(e), other = [...f].find(([id]) => id !== e.pointerId)?.[1]
    if (!dragged.current && !other && Math.hypot(now.x - was.x, now.y - was.y) < 6) return
    if (!dragged.current) { dragged.current = true; try { e.currentTarget.setPointerCapture(e.pointerId) } catch {} }
    f.set(e.pointerId, now)
    if (!other) { setView(v => moved(v, now.x - was.x, now.y - was.y)); return }
    const gap = (a) => Math.max(20, Math.hypot(a.x - other.x, a.y - other.y)), mid = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
    setView(v => moved(zoomed(v, Math.log2(gap(now) / gap(was)), mid, w, H), (now.x - was.x) / 2, (now.y - was.y) / 2))
  }
  const up = (e) => { fingers.current.delete(e.pointerId) }
  // Circles crowded under one finger: a tap goes in closer first, to tell them apart.
  const pick = (id) => {
    if (dragged.current) return
    const p = region.places.find(x => x.id === id), me = onView(view, p, w, H), near = region.places.filter(x => { const q = onView(view, x, w, H); return Math.hypot(q.x - me.x, q.y - me.y) < 24 })
    const closer = near.length > 1 && picked !== id ? fitView(near, w, H, { pad: 64, whole: false, closest: NEAREST - 1 }) : null
    if (closer && closer.z > view.z + .5) { setView(closer); return }
    onPick(picked === id ? null : id)
  }
  const most = Math.max(...region.places.map(p => p.mins), 1), trips = Math.max(...routes.map(r => r.n), 1)
  return (
    <div ref={box} className="area-map" data-testid="area-map" style={{ height: H }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {view && <>
        {tilesFor(view, w, H).map(t => <img key={t.url + Math.round(t.left - t.size)} src={t.url} alt="" draggable="false" style={{ left: t.left, top: t.top, width: t.size + .5, height: t.size + .5 }} onLoad={() => setMissing(false)} onError={(e) => { e.currentTarget.style.visibility = 'hidden'; setMissing(true) }} />)}
        <svg width={w} height={H} aria-hidden="true">
          {routes.filter(r => ids.has(r.a.id) || ids.has(r.b.id)).map(r => {
            const pts = [r.a, ...(r.track || []), r.b].map(p => onView(view, p, w, H)).map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
            return <polyline key={r.id} points={pts} className={`area-route ${r.track ? '' : 'guess'} ${picked === r.id ? 'on' : picked ? 'dim' : ''}`} strokeWidth={2 + 5 * r.n / trips} />
          })}
        </svg>
        {region.places.map(p => {
          const q = onView(view, p, w, H); if (q.x < -40 || q.y < -40 || q.x > w + 40 || q.y > H + 40) return null
          return (
            <button key={p.id} type="button" className={`area-spot ${picked === p.id ? 'on' : ''} ${p.here ? 'here' : ''}`} data-testid="area-spot" aria-pressed={picked === p.id} aria-label={p.name || 'Unnamed spot'}
              style={{ left: q.x, top: q.y, '--s': `${16 + 40 * Math.sqrt(p.mins / most)}px`, zIndex: picked === p.id ? 3 : 2 }} onClick={() => pick(p.id)}><i />{picked === p.id && <span>{p.name || 'Unnamed spot'}</span>}</button>
          )
        })}
      </>}
      {missing && <span className="area-none">Some of the map couldn’t load</span>}
      <button type="button" className="area-back" data-testid="area-back" onPointerDown={e => e.stopPropagation()} onClick={onBack}>‹ Globe</button>
      <div className="area-zoom" onPointerDown={e => e.stopPropagation()}>
        <button type="button" aria-label="Closer" onClick={() => setView(v => zoomed(v, 1, { x: w / 2, y: H / 2 }, w, H))}>+</button>
        <button type="button" aria-label="Further out" onClick={() => setView(v => zoomed(v, -1, { x: w / 2, y: H / 2 }, w, H))}>−</button>
      </div>
      <a className="spot-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
    </div>
  )
}

export default function TravelMap({ data, picked, onPick }) {
  const [open, setOpen] = useState(null)
  // Something picked from the list opens the area it's in.
  const wanted = picked && data.regions.find(r => r.places.some(p => p.id === picked || data.routes.some(x => x.id === picked && x.a.id === p.id)))
  useEffect(() => { if (wanted) setOpen(wanted.id) }, [picked])   // eslint-disable-line react-hooks/exhaustive-deps
  const region = data.regions.find(r => r.id === open)
  return region
    ? <AreaMap key={region.id} region={region} routes={data.routes} picked={picked} onPick={onPick} onBack={() => { setOpen(null); onPick(null) }} />
    : <Globe regions={data.regions} onOpen={(r) => setOpen(r.id)} />
}
