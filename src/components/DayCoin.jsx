// src/components/DayCoin.jsx
// ─────────────────────────────────────────────────────────────
// The day's coin: a metal disc with the day's symbol struck into it.
//
// Small and still on the calendar. Large and `live` at goodnight, where it
// turns in 3D and the light slides across it as you tilt the phone, or as the
// mouse moves on a computer. With neither (no motion sensor, or motion not
// allowed) it sways slowly by itself, so it always catches the light. With
// reduced motion asked for, it doesn't move at all.
//
// The look is all CSS (.coin in styles/index.css), driven by two numbers this
// component keeps up to date: --tx and --ty, each -1 … 1.
//
// With a `date`, the coin takes that day's own color and rim pattern
// (lib/goodnight.js coinLook). `full` makes it the finished-day coin: gold
// rim, deeper color, a rainbow sheen and a glow. Without a date it falls back
// to plain `metal`. `stuff` is what the coin jar bought it in (lib/coinJar.js).
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react'
import { Icon } from './IconPicker.jsx'
import { coinLook } from '../lib/goodnight.js'
import { stuffRank } from '../lib/coinJar.js'

// iPhones only report tilt after you say yes, and only ask from a tap.
// needsTiltPermission() says whether this device is one of those; askTilt()
// asks, from that tap, and resolves true when it was allowed.
export function needsTiltPermission() {
  // Only on something held in the hand: a computer with a mouse has nothing to tilt.
  try { return typeof window !== 'undefined' && typeof window.DeviceOrientationEvent?.requestPermission === 'function' && window.matchMedia('(pointer: coarse)').matches } catch { return false }
}
export async function askTilt() {
  try { return (await window.DeviceOrientationEvent.requestPermission()) === 'granted' } catch { return false }
}
const stillPlease = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }

const clamp = (n) => Math.max(-1, Math.min(1, n))

export default function DayCoin({ glyph, metal = 'gold', date = '', full = false, stuff = '', size = 120, live = false, className = '' }) {
  const look = coinLook(date, { full })
  const made = look && stuffRank(stuff) >= 0 ? stuff : ''   // bought from the coin jar: that material, with the day's color struck into it
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    // Reduced motion: the coin stays still, whatever the mouse or the phone does.
    if (!live || !el || stillPlease()) return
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
    <span ref={ref}
      className={`coin ${look ? `coin-day coin-p-${look.pattern}` : `coin-${metal}`} ${look?.full ? 'coin-full' : ''} ${made ? `coin-stuff coin-of-${made}` : ''} ${live ? 'live' : ''} ${className}`}
      style={{ '--s': `${size}px`, ...(made ? { '--day': `hsl(${look.hue} 62% 42%)`, '--m-ink': `hsl(${look.hue} 62% 24%)`, '--glow': look.vars['--glow'] } : look ? look.vars : {}), ...(look ? { '--turn': `${look.turn}deg` } : {}) }}
      data-metal={look ? undefined : metal} data-hue={look?.hue} data-pattern={look?.pattern} data-full={look?.full ? 'true' : undefined}
      data-stuff={made || undefined} data-glyph={glyph} aria-hidden="true">
      <span className="coin-body">
        <span className="coin-face" />
        {made && <span className="coin-stuff-face" />}
        {look && <span className="coin-pattern" />}
        <span className="coin-glyph"><Icon value={glyph} size={Math.round(size * 0.46)} /></span>
        {look?.full && <span className="coin-holo" />}
        <span className="coin-shine" />
        {look?.full && <><span className="coin-spark s1" /><span className="coin-spark s2" /><span className="coin-spark s3" /></>}
      </span>
    </span>
  )
}
