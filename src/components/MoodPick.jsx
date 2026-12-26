// The shared mood, health and energy scales used by the check-in fields.
import { useState } from 'react'
import { MOOD_GRADIENT, ENERGY_GRADIENT, ENERGY } from '../lib/wellness.js'

// Where on the scale a mood sits: `fine` is anywhere from 1 to 5 (4.3 is a
// little better than good); the cloud it belongs to is the nearest whole one.
export const cloudOf = (fine) => (fine == null ? null : Math.max(1, Math.min(5, Math.round(fine))))
// How big to draw cloud `v` while the slider sits at `fine`: the nearer the
// slider, the bigger, so the clouds swell and shrink as it moves.
export const cloudSize = (base, v, fine, grow = 10) => (fine == null ? base : Math.round(base + grow * Math.max(0, 1 - Math.abs(v - fine))))

// The scale. With onChange it is a slider you can drag anywhere along the
// gradient; without, just the picture of it (the calendar's legend).
export function MoodGradient({ value = null, onChange }) {
  if (!onChange) {
    return (
      <div className="mood-grad" aria-hidden="true">
        <i style={{ background: MOOD_GRADIENT }} />
        <span>low</span><span>high</span>
      </div>
    )
  }
  return (
    <div className={`mood-grad slide ${value == null ? 'unset' : ''}`}>
      <i style={{ background: MOOD_GRADIENT }} aria-hidden="true" />
      <input type="range" className="mood-slide" min="1" max="5" step="0.1" value={value ?? 3} data-testid="mood-slider"
        aria-label="Mood, low to high" aria-valuetext={value == null ? 'Not set' : `${Number(value).toFixed(1)} of 5`}
        onChange={e => onChange(Number(e.target.value))}
        onPointerDown={() => { if (value == null) onChange(3) }} />
      <span aria-hidden="true">low</span><span aria-hidden="true">high</span>
    </div>
  )
}

// How healthy the mood feels, apart from how high it is: a high can feel
// unwell and a low can feel sound. Unset until you touch it; 1 (unhealthy) to
// 5 (healthy), saved on the check-in as `health`.
export const HEALTH_GRADIENT = 'linear-gradient(90deg, var(--bloom-header-mid), var(--bloom-header-start), var(--teal))'
export function HealthSlider({ value = null, onChange }) {
  return (
    <div className="health-pick">
      <div className="health-ask">And how healthy does it feel? <span>optional</span></div>
      <div className={`mood-grad slide ${value == null ? 'unset' : ''}`}>
        <i style={{ background: HEALTH_GRADIENT }} aria-hidden="true" />
        <input type="range" className="mood-slide" min="1" max="5" step="0.1" value={value ?? 3} data-testid="health-slider"
          aria-label="How healthy it feels, unhealthy to healthy" aria-valuetext={value == null ? 'Not set' : `${Number(value).toFixed(1)} of 5`}
          onChange={e => onChange(Number(e.target.value))}
          onPointerDown={() => { if (value == null) onChange(3) }} />
        <span aria-hidden="true">unhealthy</span><span aria-hidden="true">healthy</span>
      </div>
    </div>
  )
}

// Energy, apart from mood: tucked behind one button until you want it. Slide
// it and the cloud puffs up or shrinks. 1 (drained) to 5 (buzzing), saved on
// the check-in as `energy`; left alone nothing is saved for it.
export function EnergySlider({ value = null, onChange }) {
  const [open, setOpen] = useState(value != null && value !== 3)
  if (!open) return <button type="button" className="rail-addnote" data-testid="energy-open" onClick={() => setOpen(true)}>＋ Energy (optional)</button>
  return (
    <div className="health-pick">
      <div className="health-ask">Energy <span>{value == null ? 'optional' : (ENERGY[Math.round(value) - 1]?.label || '').toLowerCase()}</span></div>
      <div className={`mood-grad slide ${value == null ? 'unset' : ''}`}>
        <i style={{ background: ENERGY_GRADIENT }} aria-hidden="true" />
        <input type="range" className="mood-slide" min="1" max="5" step="0.1" value={value ?? 3} data-testid="energy-slider"
          aria-label="Energy, drained to buzzing" aria-valuetext={value == null ? 'Not set' : `${Number(value).toFixed(1)} of 5`}
          onChange={e => onChange(Number(e.target.value))}
          onPointerDown={() => { if (value == null) onChange(3) }} />
        <span aria-hidden="true">drained</span><span aria-hidden="true">buzzing</span>
      </div>
    </div>
  )
}
