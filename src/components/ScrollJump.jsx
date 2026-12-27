// src/components/ScrollJump.jsx
// ─────────────────────────────────────────────────────────────
// The one small button that shows while you scroll, on every page: up takes you
// to the top. On Today, scrolling toward now takes you to now, and scrolling away
// from it, or on another day, takes you to that end of the day (lib/jumpWay.js). It has one spot and never
// looks for another. On Today it is part of the ⋯ stack, on top of ⋯ or of its
// open menu; everywhere else (`alone`) it is fixed at that same spot. It goes
// shortly after you stop, except while ⋯ is open. `box` is a panel that scrolls
// itself (Settings); without it, it follows the page.
// This is its first version (Dec 14), put back at Vivian's request, 2026-12-26.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from 'react'
import { jumpWay } from '../lib/jumpWay.js'

const IDLE_MS = 1500
const behavior = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')
// Held inside the ends, so iOS bouncing at an edge isn't a change of direction.
const endOf = (el) => (el ? el.scrollHeight - el.clientHeight : (document.scrollingElement?.scrollHeight ?? 0) - window.innerHeight)
const positionOf = (el) => Math.max(0, Math.min(el ? el.scrollTop : window.scrollY, endOf(el)))
const NAMES = { now: 'Jump to now', top: 'Scroll to top', bottom: 'Scroll to bottom' }

export default function ScrollJump({ menuOpen = false, toNow = null, nowSpot = null, box = null, alone = false }) {
  const position = () => positionOf(box?.current)
  const [way, setWay] = useState(null)          // 'now' | 'top' | 'bottom' | null
  const live = useRef({ idle: 0, focused: false, pressed: null, byHand: false, menuOpen }).current
  live.menuOpen = menuOpen; live.pick = (down) => jumpWay({
    down, y: position(), max: endOf(box?.current), now: nowSpot?.() ?? null, ends: !!toNow,
  })
  const hideSoon = () => {
    clearTimeout(live.idle)
    live.idle = setTimeout(() => { if (!live.focused && !live.pressed && !live.menuOpen) setWay(null) }, IDLE_MS)
  }

  useEffect(() => {
    const scroller = box?.current || window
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
      setWay(live.pick(travel > 0))
      travel = 0
      hideSoon()
    }
    const quiet = { capture: true, passive: true }, hands = ['pointerdown', 'touchmove', 'wheel', 'keydown']
    scroller.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', reset, { passive: true })
    for (const e of hands) window.addEventListener(e, byHand, quiet)
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', reset)
      for (const e of hands) window.removeEventListener(e, byHand, quiet)
      clearTimeout(live.idle)
    }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  // With ⋯ open it is there whenever the day is scrolled, and stays.
  useEffect(() => {
    if (menuOpen) { setWay(w => w || live.pick(false)) } else hideSoon()
  }, [menuOpen])   // eslint-disable-line react-hooks/exhaustive-deps

  if (!way) return null
  const press = () => {
    live.byHand = live.focused = false
    live.pressed = null
    setWay(null)
    if (way === 'now') toNow()
    else (box?.current || window).scrollTo({ top: way === 'top' ? 0 : endOf(box?.current), behavior: behavior() })
  }
  const name = NAMES[way]
  return (
    <button type="button" className={`jump-button${alone ? ' alone' : ''}`} data-testid="jump-button" aria-label={name} title={name}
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
        {way === 'now' ? <><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5V10l2.5 1.5" /></> : <path d={way === 'top' ? 'M5 10l5-5 5 5M10 5v10' : 'M5 10l5 5 5-5M10 5v10'} />}
      </svg></span>
    </button>
  )
}
