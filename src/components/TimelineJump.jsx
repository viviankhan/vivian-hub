// src/components/TimelineJump.jsx
// ─────────────────────────────────────────────────────────────
// The one small button on Today that shows while you scroll: up takes you to
// the top, down takes you to now. It is part of the ⋯ stack, so it always sits
// right on top of it: above ⋯, or above the open ⋯ menu. It never looks for
// another place. It goes shortly after you stop, except while ⋯ is open.
// This is its first version (Dec 14), put back at Vivian's request, 2026-12-26.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from 'react'

const IDLE_MS = 1500
const behavior = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')
// Held inside the ends, so iOS bouncing at an edge isn't a change of direction.
const position = () => Math.max(0, Math.min(window.scrollY, (document.scrollingElement?.scrollHeight ?? 0) - window.innerHeight))

export default function TimelineJump({ menuOpen, toNow }) {
  const [way, setWay] = useState(null)          // 'now' | 'top' | null
  const live = useRef({ idle: 0, focused: false, pressed: null, byHand: false, menuOpen }).current
  live.menuOpen = menuOpen
  const hideSoon = () => {
    clearTimeout(live.idle)
    live.idle = setTimeout(() => { if (!live.focused && !live.pressed && !live.menuOpen) setWay(null) }, IDLE_MS)
  }

  useEffect(() => {
    let previous = position(), travel = 0
    const reset = () => { previous = position(); travel = 0 }
    // Only your own scrolling counts, not Bloom moving the page for you.
    const byHand = () => { live.byHand = true }
    const onScroll = () => {
      const y = position(), delta = y - previous
      previous = y
      if (!delta) return
      if (!live.byHand) { travel = 0; return }
      if (live.focused || live.pressed) return
      travel = delta * travel < 0 ? delta : travel + delta
      if (Math.abs(travel) < 12) return
      setWay(travel > 0 ? 'now' : 'top')
      travel = 0
      hideSoon()
    }
    const quiet = { capture: true, passive: true }, hands = ['pointerdown', 'touchmove', 'wheel', 'keydown']
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', reset, { passive: true })
    for (const e of hands) window.addEventListener(e, byHand, quiet)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', reset)
      for (const e of hands) window.removeEventListener(e, byHand, quiet)
      clearTimeout(live.idle)
    }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  // With ⋯ open it is there whenever the day is scrolled, and stays.
  useEffect(() => {
    if (menuOpen) { if (position() > 0) setWay(w => w || 'top') } else hideSoon()
  }, [menuOpen])   // eslint-disable-line react-hooks/exhaustive-deps

  if (!way) return null
  const press = () => {
    live.byHand = live.focused = false
    live.pressed = null
    setWay(null)
    if (way === 'now') toNow()
    else window.scrollTo({ top: 0, behavior: behavior() })
  }
  const name = way === 'now' ? 'Jump to now' : 'Scroll to top'
  return (
    <button type="button" className="jump-button" data-testid="jump-button" aria-label={name} title={name}
      onFocus={e => { live.focused = e.currentTarget.matches(':focus-visible') }}
      onBlur={() => { live.focused = false; hideSoon() }}
      // A tap while the page is still gliding can stop it without a click, so the
      // lift of the finger is what counts. preventDefault drops the click after it.
      onTouchStart={e => { const q = e.touches[0]; live.pressed = e.touches.length === 1 ? { x: q.clientX, y: q.clientY } : null }}
      onTouchCancel={() => { live.pressed = null; hideSoon() }}
      onTouchEnd={e => {
        const from = live.pressed, q = e.changedTouches[0]
        live.pressed = null
        if (!from) return
        e.preventDefault()
        if (Math.hypot(q.clientX - from.x, q.clientY - from.y) < 24) press(); else hideSoon()
      }}
      onClick={press}>
      <span aria-hidden="true"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {way === 'now' ? <><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5V10l2.5 1.5" /></> : <path d="M5 10l5-5 5 5M10 5v10" />}
      </svg></span>
    </button>
  )
}
