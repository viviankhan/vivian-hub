// The ring on the Focus page (lengths: lib/focusRing.js). The steps are the big
// pieces; what is inside one sits beneath it. Tick something inside and it lifts,
// thickens and lands in the piece above, which then stretches or shrinks to the
// time it really took while the others make room. Untick it and it drops back.
// With reduced motion set on the phone, it is simply where it belongs.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { placePieces } from '../lib/focusRing.js'

const R = 104, WIDE = 14, UNDER = R - 14, THIN = 5
const LIFT = 340, SETTLE = 750   // ms: up to the piece above, then into it
const PROPS = ['a', 'b', 'f', 'r', 'w', 'i']

// An arc from fraction a to b of the way round (0 = top).
function arc(r, a, b) {
  b = Math.min(b, a + 0.9999)
  const pt = (f) => `${120 + r * Math.sin(2 * Math.PI * f)} ${120 - r * Math.cos(2 * Math.PI * f)}`
  return `M ${pt(a)} A ${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${pt(b)}`
}
const still = () => document.hidden || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function FocusRing({ pieces, shadeOf, whole = false }) {
  const [, draw] = useState(0)
  const st = useRef(null)
  if (!st.current) st.current = { at: {}, goal: {}, lift: {}, rings: [], frame: 0, last: 0, landing: 0, pieces }
  const s = st.current
  const targets = (list) => {
    const out = {}
    for (const [k, p] of Object.entries(placePieces(list))) out[k] = k.includes('/') ? { ...p, r: UNDER, w: THIN, i: 0 } : { ...p, r: R, w: WIDE, i: WIDE - 5 }
    return out
  }
  const put = (k, from) => { s.at[k] = { ...from, v: { a: 0, b: 0, f: 0, r: 0, w: 0, i: 0 } } }

  const step = (t) => {
    const dt = Math.min(0.032, Math.max(0.001, (t - s.last) / 1000)); s.last = t
    let moving = false
    for (const [k, x] of Object.entries(s.at)) {
      const to = s.goal[k]
      if (!to) continue
      for (const p of PROPS) {
        const small = p === 'a' || p === 'b' || p === 'f' ? 0.0002 : 0.05
        x.v[p] += (190 * (to[p] - x[p]) - 21 * x.v[p]) * dt
        x[p] += x.v[p] * dt
        if (Math.abs(to[p] - x[p]) > small || Math.abs(x.v[p]) > small * 10) moving = true; else { x[p] = to[p]; x.v[p] = 0 }
      }
    }
    s.rings = s.rings.filter(o => t - o.t < 600)
    draw(n => n + 1)
    s.frame = moving || s.rings.length || Object.keys(s.lift).length ? requestAnimationFrame(step) : 0
  }
  const go = () => { if (!s.frame) { s.last = performance.now(); s.frame = requestAnimationFrame(step) } }

  // What has lifted is part of the piece above now: everything moves to its new size.
  const land = () => {
    s.landing = 0
    const next = targets(s.pieces)
    for (const [k, from] of Object.entries(s.lift)) {
      const parent = k.split('/')[0], up = next[parent]
      if (!up || !s.at[k]) { delete s.lift[k]; delete s.at[k]; continue }
      // It slides back against what was already in there.
      const width = Math.min(from.b - from.a, up.f - up.a), on = s.at[parent]
      // Right beside what was already in there: one piece from here on.
      if (!from.landed && on && from.a - Math.max(on.f, on.a) < 0.012) {
        on.f = Math.max(on.f, s.at[k].b)
        on.v.w += 150; on.v.i += 110
        s.rings.push({ t: performance.now(), k: parent })
        delete s.lift[k]; delete s.at[k]; delete s.goal[k]
        continue
      }
      s.goal[k] = { a: up.f - width, b: up.f, f: up.f, r: R, w: WIDE, i: WIDE - 5 }
      if (!from.landed) {
        from.landed = true
        for (const x of [on, s.at[k]]) if (x) { x.v.w += 150; x.v.i += 110 }
        s.rings.push({ t: performance.now(), k: parent })
        setTimeout(() => { delete s.lift[k]; delete s.at[k]; delete s.goal[k]; draw(n => n + 1) }, SETTLE)
      }
    }
    settle(next)
  }
  const settle = (next) => {
    for (const k of Object.keys(s.at)) if (!next[k] && !s.lift[k]) { delete s.at[k]; delete s.goal[k] }
    for (const [k, p] of Object.entries(next)) {
      // Back out of the piece it was in (Undo), or new.
      if (!s.at[k]) put(k, k.includes('/') ? { ...p, r: R, w: WIDE, i: WIDE - 5 } : { ...p, b: p.a, f: p.a })
      s.goal[k] = p
    }
    go()
  }

  useLayoutEffect(() => {
    const was = s.pieces
    s.pieces = pieces
    const next = targets(pieces)
    if (!Object.keys(s.at).length || still()) {
      clearTimeout(s.landing); s.landing = 0; s.lift = {}; s.at = {}; s.goal = next
      for (const [k, p] of Object.entries(next)) put(k, p)
      draw(n => n + 1)
      return
    }
    const ups = [], here = new Map(pieces.map(p => [p.id, p]))
    for (const p of was) {
      const n = here.get(p.id)
      if (!n) continue
      // More is filled than before: it was finished, not taken off the list.
      for (const c of p.subs) if (!n.subs.some(x => x.id === c.id) && (n.done || n.fill > p.fill)) ups.push(`${p.id}/${c.id}`)
      if (n.done && !p.done && !p.subs.length && s.at[p.id]) { s.at[p.id].v.w += 150; s.at[p.id].v.i += 110; s.rings.push({ t: performance.now(), k: p.id }) }
    }
    for (const k of ups) if (s.at[k]) {
      const x = s.goal[k]
      s.lift[k] = { a: x.a, b: x.b }
      s.goal[k] = { a: x.a, b: x.b, f: x.b, r: R, w: WIDE, i: WIDE - 5 }
    }
    if (ups.length) { clearTimeout(s.landing); s.landing = setTimeout(land, LIFT); go() }
    else if (!s.landing) settle(next)
  }, [pieces])
  useEffect(() => () => { cancelAnimationFrame(s.frame); clearTimeout(s.landing); s.frame = 0 }, [])

  // Finished while you watch: it spins into one whole ring. Opened finished, it is just whole.
  const wasOpen = useRef(!whole)
  if (!whole) wasOpen.current = true
  const spin = whole && wasOpen.current && !still()

  const t = performance.now()
  const line = (d, w, stroke, o = 1, extra = {}) => <path d={d} fill="none" stroke={stroke} strokeOpacity={o} strokeWidth={Math.max(0, w)} {...extra} />
  const full = (x) => x.f - x.a > 0.0004
  // The spin is on a plain box around the drawing, not on the svg itself: a
  // transform animated on an svg is the kind of thing a phone can paint wrong.
  return (
    <div className={spin ? 'fs-spin' : undefined} style={{ position: 'absolute', width: 240, height: 240 }} aria-hidden="true">
    <svg width="240" height="240" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
      {pieces.map((p, n) => {
        const x = s.at[p.id]
        if (!x || x.b <= x.a) return null
        return <g key={p.id} data-testid="ring-seg" data-state={p.done ? 'done' : p.now ? 'current' : 'open'} data-from={s.goal[p.id]?.a} data-to={s.goal[p.id]?.b}>
          {line(arc(x.r, x.a, x.b), x.w, '#fff', p.now ? .26 : .16)}
          {full(x) && line(arc(x.r, x.a, Math.min(x.f, x.b)), x.w, '#fff', .9)}
          {full(x) && line(arc(x.r, x.a, Math.min(x.f, x.b)), x.i, shadeOf(n))}
        </g>
      })}
      {pieces.flatMap(p => p.subs.map(c => {
        const x = s.at[`${p.id}/${c.id}`]
        if (!x || x.b <= x.a) return null
        return <g key={`${p.id}/${c.id}`} data-testid="ring-subseg" data-state={c.now ? 'current' : 'open'}>
          {line(arc(x.r, x.a, x.b), x.w, '#fff', c.now ? .5 : .3)}
          {full(x) && line(arc(x.r, x.a, Math.min(x.f, x.b)), x.w, '#fff', 1, { 'data-testid': 'ring-subseg-fill' })}
        </g>
      }))}
      {Object.keys(s.lift).map(k => {
        const x = s.at[k], n = pieces.findIndex(p => p.id === k.split('/')[0])
        if (!x || x.b <= x.a || n < 0) return null
        return <g key={'up' + k} data-testid="ring-fusing">
          {line(arc(x.r, x.a, x.b), x.w, '#fff')}
          {x.i > 0.3 && line(arc(x.r, x.a, x.b), x.i, shadeOf(n))}
        </g>
      })}
      {s.rings.map(o => {
        const x = s.at[o.k], q = Math.min(1, (t - o.t) / 600)
        return x && x.b > x.a ? <g key={o.k + o.t}>{line(arc(R + 9 + 9 * q, x.a, x.b), 2.5 * (1 - q), '#fff', .9 * (1 - q))}</g> : null
      })}
      {spin && <circle className="fs-burst" cx="120" cy="120" r={R + 7} fill="none" stroke="#fff" strokeWidth="3" />}
      {whole && <circle className="fs-whole" cx="120" cy="120" r={R} fill="none" stroke="#fff" strokeWidth={WIDE} data-testid="ring-whole" />}
    </svg>
    </div>
  )
}
