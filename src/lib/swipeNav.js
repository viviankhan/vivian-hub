// src/lib/swipeNav.js
// ─────────────────────────────────────────────────────────────
// Swipe the side menu in and out, on a phone.
//
//   useSwipeNav({ nav, scrim, open, busy, onOpen, onClose })
//     nav, scrim        refs to the menu and the dimmed page behind it
//     open              whether the menu is open now
//     busy()            true while something else is being dragged
//     onOpen, onClose   called when a swipe is let go far or fast enough
//
// Closed: a swipe to the right, from anywhere on the page, pulls the menu in.
// Open: a swipe to the left anywhere pushes it out. The menu follows the
// finger, and goes back if it is let go early.
//
// Left alone: an up-and-down move, two fingers, a finger that rests first (a
// hold, which picks things up), and (while closed) a touch that starts in a
// text box, in a sheet or button that floats over the page, in something
// dragged sideways, or in a list or chart that scrolls sideways.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

const SLOP = 8          // px before it is clear which way the finger is going
const REST_MS = 220     // a finger still for this long is a hold, not a swipe
const PART = 0.35       // this much of the menu's width settles it, however slow
const FAST = 0.4        // px per millisecond: a flick settles it sooner
const FLICK = 30        // px a flick has to cover
const LAST_MS = 100     // the end of the swipe, which is what tells a flick

const TEXT = 'input, textarea, select, [contenteditable="true"]'

// Does something under the finger want this touch for itself?
const taken = (from) => {
  if (!(from instanceof Element) || from.closest(TEXT)) return true
  for (let el = from; el && el !== document.body; el = el.parentElement) {
    const s = getComputedStyle(el)
    if (/^(none|pan-y)$/.test(s.touchAction) || s.position === 'fixed') return true
    if (/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) return true
  }
  return false
}

export function useSwipeNav({ nav, scrim, open, busy, onOpen, onClose }) {
  const now = useRef(null)
  now.current = { open, busy, onOpen, onClose }
  useEffect(() => {
    let st = null   // { id, x, y, on, open, w, path: [{ dx, t }] }
    const clear = () => {
      for (const el of [nav.current, scrim.current]) if (el) { el.style.transition = ''; el.style.transform = ''; el.style.opacity = ''; el.style.visibility = '' }
    }
    const back = () => { if (st?.on) clear(); st = null }
    const start = (e) => {
      if (e.touches.length > 1) { back(); return }
      st = null
      // The menu is only there on a phone; on a computer it is display:none.
      const w = nav.current?.offsetWidth
      if (!w) return
      const p = e.touches[0], isOpen = now.current.open
      if (isOpen ? !(nav.current.contains(e.target) || scrim.current?.contains(e.target)) : taken(e.target)) return
      st = { id: p.identifier, x: p.clientX, y: p.clientY, on: false, open: isOpen, w, path: [{ dx: 0, t: e.timeStamp }] }
    }
    const move = (e) => {
      // A row held and being carried to the bottom bar: the page stays still.
      if (now.current.busy()) { back(); if (e.cancelable) e.preventDefault(); return }
      if (!st) return
      const p = [...e.touches].find(q => q.identifier === st.id)
      if (!p) return
      const dx = p.clientX - st.x, dy = p.clientY - st.y
      if (!st.on) {
        if (Math.hypot(dx, dy) < SLOP) return
        const right = st.open ? dx < 0 : dx > 0
        // Clearly sideways, the right way and straight away, or it isn't ours.
        if (!right || e.defaultPrevented || e.timeStamp - st.path[0].t > REST_MS || Math.abs(dx) < Math.abs(dy) * 1.5 || !e.cancelable) { st = null; return }
        st.on = true
        nav.current.style.transition = 'none'
        nav.current.style.visibility = 'visible'
        if (scrim.current) scrim.current.style.transition = 'none'
      }
      if (e.cancelable) e.preventDefault()
      st.path.push({ dx, t: e.timeStamp })
      const x = Math.max(-st.w, Math.min(0, (st.open ? 0 : -st.w) + dx))
      nav.current.style.transform = `translateX(${x}px)`
      if (scrim.current) scrim.current.style.opacity = String(1 + x / st.w)
    }
    const end = (e) => {
      if (!st) return
      if (![...e.changedTouches].some(q => q.identifier === st.id)) return
      const { on, open: was, w, path } = st
      st = null
      if (!on) return
      const way = was ? -1 : 1, t = e.timeStamp, last = path[path.length - 1]
      const from = path.filter(p => p.t <= t - LAST_MS).pop() || path[0]
      const far = last.dx * way, speed = (last.dx - from.dx) * way / Math.max(1, t - from.t)
      const go = far >= w * PART || (far >= FLICK && speed >= FAST)
      // Open or closed is settled first, so it glides on from where it is.
      if (go) flushSync(() => (was ? now.current.onClose() : now.current.onOpen()))
      clear()
    }
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchmove', move, { passive: false })
    document.addEventListener('touchend', end)
    document.addEventListener('touchcancel', back)
    return () => {
      back()
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', back)
    }
  }, [nav, scrim])
}
