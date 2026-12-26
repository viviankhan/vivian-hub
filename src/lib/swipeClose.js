// src/lib/swipeClose.js
// ─────────────────────────────────────────────────────────────
// Flick a bottom sheet down to close it, the same as tapping its X.
//
//   useSwipeClose(ref, { onClose, enabled, easy })
//     ref       the sheet, which is also what scrolls. Its first child is its
//               header.
//     onClose   called when the sheet is flicked down
//     easy      any clear pull down closes it, fast or slow: for a full page you
//               may want gone in a hurry (good morning, goodnight)
//
// Only a really fast flick counts: far enough and fast enough, both, over the
// whole pull and still fast as the finger lifts. A slow drag never closes it,
// however far, and neither does a short twitch. The sheet follows the finger
// and goes back up.
//
// It starts on the header, or anywhere while the sheet is scrolled to its top.
// Left alone: a scroll, a sideways move, two fingers, and a touch that starts
// in a text box, in something with its own scroll or drag, or inside anything
// marked data-no-swipe (an open picker). With the keyboard up, a flick only
// puts the keyboard away.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react'

const SLOP = 6          // px before it is clear which way the finger is going
const FAR = 120         // px down, at least
const EASY = 80         // …and for an easy one, at any speed
const FAST = 1          // px per millisecond, at least
const LAST_MS = 80      // the end of the pull, which has to be fast too
const KEYBOARD = 120    // px a keyboard takes, at the very least

const TEXT = 'input, textarea, select, [contenteditable="true"]'

const keyboardUp = () => {
  const v = window.visualViewport
  return !!v && !!document.activeElement?.matches?.(TEXT) && window.innerHeight - v.height * v.scale > KEYBOARD
}

// Does something between the touch and the sheet want this touch for itself?
const taken = (from, sheet, easy) => {
  if (from.closest(TEXT) || from.closest('[data-no-swipe]')) return true
  for (let el = from; el && el !== sheet; el = el.parentElement) {
    const s = getComputedStyle(el)
    if (s.touchAction === 'none' || s.position === 'fixed') return true
    if (/auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && !(easy && el.scrollTop <= 0)) return true
  }
  return false
}

export function useSwipeClose(ref, { onClose, enabled = true, easy = false }) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return
    let st = null   // { id, x, y, on, keys, path: [{ dy, t }] }
    const back = () => {
      if (st?.on) { el.style.transition = 'transform .2s ease'; el.style.transform = '' }
      st = null
    }
    const start = (e) => {
      if (e.touches.length > 1) { back(); return }
      const p = e.touches[0]
      const onHeader = !!el.firstElementChild?.contains(e.target)
      if ((!onHeader && el.scrollTop > 0) || taken(e.target, el, easy)) { st = null; return }
      st = { id: p.identifier, x: p.clientX, y: p.clientY, on: false, keys: keyboardUp(), path: [{ dy: 0, t: e.timeStamp }] }
    }
    const move = (e) => {
      if (!st) return
      const p = [...e.touches].find(q => q.identifier === st.id)
      if (!p) return
      const dx = p.clientX - st.x, dy = p.clientY - st.y
      if (!st.on) {
        if (Math.hypot(dx, dy) < SLOP) return
        // Clearly down, or it isn't ours. Not cancelable: already scrolling.
        if (dy < Math.abs(dx) * 1.5 || !e.cancelable) { st = null; return }
        st.on = true
        el.style.transition = 'none'
      }
      if (e.cancelable) e.preventDefault()
      st.path.push({ dy, t: e.timeStamp })
      if (!st.keys) el.style.transform = `translateY(${Math.max(0, dy)}px)`
    }
    const flicked = (t) => {
      const { path } = st, end = path[path.length - 1]
      if (easy) return end.dy >= EASY
      // Where the finger was as the last stretch began.
      const from = path.filter(p => p.t <= t - LAST_MS).pop() || path[0]
      const speed = p => (end.dy - p.dy) / Math.max(1, t - p.t)
      return end.dy >= FAR && speed(path[0]) >= FAST && speed(from) >= FAST
    }
    const end = (e) => {
      const go = !!st?.on && flicked(e.timeStamp), keys = st?.keys
      back()
      if (go && keys) document.activeElement?.blur?.()
      else if (go) close.current()
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', back)
    return () => {
      back()
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', back)
    }
  }, [ref, enabled, easy])
}
