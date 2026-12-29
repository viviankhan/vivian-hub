// src/lib/holdDrag.js
// ─────────────────────────────────────────────────────────────
// Press and hold a pill on the timeline, then drag it up or down to a new
// time. A quick tap on it opens the task instead.
//
//   useHoldDrag(ref, { onTap, onMove, onDrop, holdMs })
//     onTap()                       a tap: pressed and let go without holding
//     onMove({ dy, x, y })          while dragging, how far it has moved (px,
//                                   page scroll included), and where the finger is
//     onDrop({ dy, x, y } | null)         let go (null when the drag was called off)
//
// Moving more than a few pixels before the hold counts is a scroll, and is
// left to the browser. Once the hold counts, the page stops scrolling under
// the finger (a non-passive touchmove that cancels it) and scrolls itself
// when the pill is dragged near the top or bottom of the screen.
//
//   minsAtY(anchors, y)   the time of day at a height on the page, read from
//                         where the pills and blocks start and end
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react'

const SLOP = 8          // px of movement before the hold that still counts as holding still
const EDGE = 70         // px from the top or bottom of the screen where it scrolls by itself
const EDGE_STEP = 9     // px per frame it scrolls there

export function useHoldDrag(ref, { onTap, onMove, onDrop, holdMs = 350, enabled = true }) {
  const cb = useRef({ onTap, onMove, onDrop })
  cb.current = { onTap, onMove, onDrop }
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return
    let st = null   // { id, x, y, sy, timer, active, lastY, raf }
    const pageDy = () => (st.lastY + window.scrollY) - (st.y + st.sy)
    const stopAuto = () => { if (st && st.raf) { cancelAnimationFrame(st.raf); st.raf = null } }
    const auto = () => {
      if (!st || !st.active) return
      const h = window.innerHeight
      const step = st.lastY < EDGE ? -EDGE_STEP : st.lastY > h - EDGE ? EDGE_STEP : 0
      if (step) { window.scrollBy(0, step); cb.current.onMove && cb.current.onMove({ dy: pageDy(), x: st.lastX, y: st.lastY }) }
      st.raf = requestAnimationFrame(auto)
    }
    const clear = () => { if (st) { clearTimeout(st.timer); stopAuto() } st = null }
    const down = (e) => {
      if (e.button != null && e.button !== 0) return
      clear()
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, sy: window.scrollY, lastX: e.clientX, lastY: e.clientY, active: false, raf: null }
      st.timer = setTimeout(() => {
        if (!st) return
        st.active = true
        try { el.setPointerCapture(st.id) } catch {}
        try { navigator.vibrate && navigator.vibrate(12) } catch {}
        cb.current.onMove && cb.current.onMove({ dy: 0, x: st.lastX, y: st.lastY })
        st.raf = requestAnimationFrame(auto)
      }, holdMs)
    }
    const move = (e) => {
      if (!st || e.pointerId !== st.id) return
      st.lastX = e.clientX; st.lastY = e.clientY
      if (!st.active) {
        if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > SLOP) clear()   // a scroll, not a hold
        return
      }
      e.preventDefault()
      cb.current.onMove && cb.current.onMove({ dy: pageDy(), x: st.lastX, y: st.lastY })
    }
    const up = (e) => {
      if (!st || e.pointerId !== st.id) return
      const was = st.active
      st.lastY = e.clientY
      const dy = pageDy()
      clear()
      if (was) cb.current.onDrop && cb.current.onDrop({ dy, x: e.clientX, y: e.clientY })
      else cb.current.onTap && cb.current.onTap()
    }
    const cancel = (e) => {
      if (!st || (e && e.pointerId !== st.id)) return
      const was = st.active
      clear()
      if (was) cb.current.onDrop && cb.current.onDrop(null)
    }
    // Touch: once dragging, the page must not scroll with the finger.
    const touchMove = (e) => { if (st && st.active) e.preventDefault() }
    // A long press would otherwise bring up the browser's own menu.
    const ctx = (e) => { if (st) e.preventDefault() }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
    el.addEventListener('touchmove', touchMove, { passive: false })
    el.addEventListener('contextmenu', ctx)
    return () => {
      clear()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
      el.removeEventListener('touchmove', touchMove)
      el.removeEventListener('contextmenu', ctx)
    }
  }, [ref, enabled, holdMs])
}

// The time of day (minutes) at a height on the page. anchors: [{ y, min }],
// page heights where something starts or ends (the tops and bottoms of the
// pills and blocks). Between two anchors it is read in a straight line; past
// the first or last, at `pxPerMin`.
export function minsAtY(anchors, y, pxPerMin = 2.4) {
  const a = (anchors || []).filter(p => p && Number.isFinite(p.y) && Number.isFinite(p.min)).sort((p, q) => p.min - q.min || p.y - q.y)
  // Keep it running one way: an anchor above one that comes earlier is skipped.
  const clean = []
  for (const p of a) if (!clean.length || (p.y > clean[clean.length - 1].y && p.min > clean[clean.length - 1].min)) clean.push(p)
  if (!clean.length) return null
  if (y <= clean[0].y) return clean[0].min - (clean[0].y - y) / pxPerMin
  const last = clean[clean.length - 1]
  if (y >= last.y) return last.min + (y - last.y) / pxPerMin
  for (let i = 1; i < clean.length; i++) {
    const p = clean[i - 1], q = clean[i]
    if (y <= q.y) return p.min + (q.min - p.min) * (y - p.y) / (q.y - p.y)
  }
  return last.min
}

// Rounded to five minutes, inside the day.
export const snapMins = (m) => Math.max(0, Math.min(23 * 60 + 55, Math.round(m / 5) * 5))
