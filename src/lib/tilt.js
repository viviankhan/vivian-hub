// src/lib/tilt.js
// ─────────────────────────────────────────────────────────────
// How the phone is held, as CSS variables on <html>, so the gold ring on a
// set-in-stone item (.set-ring) catches the light as you tilt it:
//
//   --tilt-x / --tilt-y   where the highlight sits, 0%–100%
//   --tilt-a              a few degrees of turn for the sheen
//
// and the class `tilt-live` once real readings arrive, which swaps the ring's
// slow ambient sweep for the phone-driven one. Without readings (a computer,
// motion access refused, reduced motion) the ring keeps its ambient sweep or
// sits still.
//
// iPhones only hand out orientation after a tap and a one-time "Motion &
// Orientation" prompt, so there the first tap on a gold-ringed item asks.
// A refusal is remembered and never asked again.
// ─────────────────────────────────────────────────────────────

const ASKED_KEY = 'bloom_tilt_asked'
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

// beta: front-back tilt in degrees (flat = 0, upright = 90); gamma: left-right
// (-90…90). A phone held to read sits near beta 45, so that's the centre.
export function tiltVars(beta, gamma) {
  const x = clamp(50 + (gamma / 40) * 50, 0, 100)
  const y = clamp(50 + ((beta - 45) / 40) * 50, 0, 100)
  const a = clamp(gamma * 0.6, -30, 30)
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, a: Math.round(a * 10) / 10 }
}

let listening = false
function listen() {
  if (listening) return
  listening = true
  const root = document.documentElement
  let pending = null, frame = 0
  const paint = () => {
    frame = 0
    if (!pending) return
    const v = tiltVars(pending.beta, pending.gamma)
    root.style.setProperty('--tilt-x', v.x + '%')
    root.style.setProperty('--tilt-y', v.y + '%')
    root.style.setProperty('--tilt-a', v.a + 'deg')
    root.classList.add('tilt-live')
  }
  window.addEventListener('deviceorientation', (e) => {
    // A computer fires one event with nothing in it.
    if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return
    pending = { beta: e.beta, gamma: e.gamma }
    if (!frame) frame = requestAnimationFrame(paint)
  }, { passive: true })
}

// Call once at startup.
export function armTilt() {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return
  try { if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return } catch {}
  const DOE = window.DeviceOrientationEvent
  if (typeof DOE.requestPermission !== 'function') { listen(); return }
  let said = null
  try { said = localStorage.getItem(ASKED_KEY) } catch {}
  if (said === 'denied') return
  const onTap = (e) => {
    if (!e.target?.closest?.('.set-ring')) return
    document.removeEventListener('click', onTap, true)
    DOE.requestPermission().then(state => {
      // Only a plain no is final. Anything else: listen, and readings come
      // if and when the browser allows them.
      try { localStorage.setItem(ASKED_KEY, state) } catch {}
      if (state !== 'denied') listen()
    }).catch(() => {})
  }
  document.addEventListener('click', onTap, true)
}
