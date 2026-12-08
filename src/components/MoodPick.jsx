// src/components/MoodPick.jsx
// ─────────────────────────────────────────────────────────────
// The mood picker, as one piece every prompt can use:
//
//   ☁  ☁  ☁  ☁  ☁          five clouds, no word under any of them
//   low ────●──── high      one gradient you can slide along; the clouds
//                           follow it, and tapping a cloud moves it
//   [Sadness] [Anxiety] …   picking a cloud opens every feeling at once —
//                           they say what KIND of low or high it is
//   ＋ Why? (optional)       and one tap more for the words
//
// <MoodGradient> is the scale alone, for pickers that lay out their own
// clouds (the day rail, the wellness tab).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { MoodCloud } from '../lib/critters.jsx'
import { MOODS, MOOD_GRADIENT, ENERGY_GRADIENT, ENERGY, emotionsForMood } from '../lib/wellness.js'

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
export const HEALTH_GRADIENT = 'linear-gradient(90deg, #D49A9A, #E6CDA6, #A9D3B4)'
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
// the check-in as `energy`; left alone it stays 3 and the cloud its usual size.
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

// value: { mood, moodFine, health, emotions, note }   onChange(next)
// options: the feelings on offer (wellness.selectableEmotions()).
export default function MoodPick({ value, onChange, options = [], whyPlaceholder = 'Only if you want to say.', size = 46 }) {
  const v = value || { mood: null, emotions: [], note: '' }
  const [noting, setNoting] = useState(!!v.note)
  const set = (patch) => onChange({ ...v, ...patch })
  const toggle = (id) => {
    const cur = v.emotions || []
    set({ emotions: cur.includes(id) ? cur.filter(x => x !== id) : (cur.length < 4 ? [...cur, id] : cur) })
  }
  const fine = v.mood == null ? null : (v.moodFine ?? v.mood)
  return (
    <div className="mood-pick">
      <div className="rail-moods" role="group" aria-label="Mood, low to high">
        {MOODS.map(m => (
          <button key={m.v} type="button" className={`rail-moodpick ${v.mood === m.v ? 'on' : ''}`}
            aria-label={m.label} aria-pressed={v.mood === m.v} data-testid={`mood-${m.v}`}
            onClick={() => set({ mood: m.v, moodFine: m.v })}>
            <MoodCloud v={m.v} size={cloudSize(size, m.v, fine)} animate={v.mood === m.v} health={v.mood === m.v ? v.health : null} energy={v.mood === m.v ? (v.energy ?? null) : null} emotions={v.mood === m.v ? v.emotions : []} />
          </button>
        ))}
      </div>
      <MoodGradient value={fine} onChange={(f) => set({ mood: cloudOf(f), moodFine: f })} />
      {v.mood != null && (
        <>
          <HealthSlider value={v.health ?? null} onChange={(h) => set({ health: h })} />
          <EnergySlider value={v.energy ?? null} onChange={(e) => set({ energy: e })} />
          <div className="rail-emos" data-testid="sub-moods">
            {emotionsForMood(options, v.mood).map(e => {
              const on = (v.emotions || []).includes(e.id)
              return (
                <button key={e.id} type="button" className={`rail-emo ${on ? 'on' : ''}`} aria-pressed={on}
                  style={on ? { borderColor: e.color, background: `color-mix(in srgb, ${e.color} 16%, #fff)` } : undefined}
                  onClick={() => toggle(e.id)}>
                  <span className="rail-emo-dot" style={{ background: e.color }} />{e.name}
                </button>
              )
            })}
          </div>
          {!noting
            ? <button type="button" className="rail-addnote" data-testid="mood-why" onClick={() => setNoting(true)}>＋ Why? (optional)</button>
            : <textarea className="rail-note" autoFocus rows={2} value={v.note || ''} placeholder={whyPlaceholder}
                onChange={e => set({ note: e.target.value })} />}
        </>
      )}
    </div>
  )
}
