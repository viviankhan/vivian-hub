// src/components/DayCoin.jsx
// ─────────────────────────────────────────────────────────────
// The day's coin: a metal disc with the day's symbol struck into it.
//
// Small and still on the calendar. Large and `live` at goodnight, where it
// turns in 3D and the light slides across it as you tilt the phone, or as the
// mouse moves on a computer. With neither (no motion sensor, or motion not
// allowed) it sways slowly by itself, so it always catches the light.
//
// The look is all CSS (.coin in styles/index.css), driven by two numbers this
// component keeps up to date: --tx and --ty, each -1 … 1.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react'
import { Icon } from './IconPicker.jsx'

// iPhones only report tilt after you say yes, and only ask from a tap. Call
// this from the tap that brings the coin up. Elsewhere there is nothing to ask.
export function askTilt() {
  try {
    const D = typeof window !== 'undefined' ? window.DeviceOrientationEvent : null
    if (D && typeof D.requestPermission === 'function') D.requestPermission().catch(() => {})
  } catch {}
}

const clamp = (n) => Math.max(-1, Math.min(1, n))

export default function DayCoin({ glyph, metal = 'gold', size = 120, live = false, className = '' }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!live || !el) return
    let raf = 0, tx = 0, ty = 0, rest = null
    const paint = () => { raf = 0; el.style.setProperty('--tx', tx.toFixed(3)); el.style.setProperty('--ty', ty.toFixed(3)); el.classList.add('held') }
    const set = (x, y) => { tx = clamp(x); ty = clamp(y); if (!raf) raf = requestAnimationFrame(paint) }
    const onMove = (e) => {
      const r = el.getBoundingClientRect()
      set((e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2), (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2))
    }
    // Tilt is measured from how the phone was being held when the coin came
    // up, so it starts face-on whatever angle that was.
    const onTilt = (e) => {
      if (e.gamma == null || e.beta == null) return
      if (!rest) rest = { g: e.gamma, b: e.beta }
      set((e.gamma - rest.g) / 30, (e.beta - rest.b) / 30)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('deviceorientation', onTilt)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('deviceorientation', onTilt)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [live])
  return (
    <span ref={ref} className={`coin coin-${metal} ${live ? 'live' : ''} ${className}`} style={{ '--s': `${size}px` }} data-metal={metal} data-glyph={glyph} aria-hidden="true">
      <span className="coin-body">
        <span className="coin-face" />
        <span className="coin-glyph"><Icon value={glyph} size={Math.round(size * 0.46)} /></span>
        <span className="coin-shine" />
      </span>
    </span>
  )
}
