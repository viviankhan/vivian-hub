// src/components/MoodPick.jsx
// ─────────────────────────────────────────────────────────────
// The mood picker, as one piece every prompt can use:
//
//   ☁  ☁  ☁  ☁  ☁          five clouds, no word under any of them
//   ▁▂▃▅▇ low ───── high    one gradient saying which way is which
//   [Sadness] [Anxiety] …   picking a cloud opens every feeling at once —
//                           they say what KIND of low or high it is
//   ＋ Why? (optional)       and one tap more for the words
//
// <MoodGradient> is the scale alone, for pickers that lay out their own
// clouds (the day rail, the wellness tab).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { MoodCloud } from '../lib/critters.jsx'
import { MOODS, MOOD_GRADIENT, emotionsForMood } from '../lib/wellness.js'

export function MoodGradient() {
  return (
    <div className="mood-grad" aria-hidden="true">
      <i style={{ background: MOOD_GRADIENT }} />
      <span>low</span><span>high</span>
    </div>
  )
}

// value: { mood, emotions, note }   onChange(next)
// options: the feelings on offer (wellness.selectableEmotions()).
export default function MoodPick({ value, onChange, options = [], whyPlaceholder = 'Only if you want to say.', size = 46 }) {
  const v = value || { mood: null, emotions: [], note: '' }
  const [noting, setNoting] = useState(!!v.note)
  const set = (patch) => onChange({ ...v, ...patch })
  const toggle = (id) => {
    const cur = v.emotions || []
    set({ emotions: cur.includes(id) ? cur.filter(x => x !== id) : (cur.length < 4 ? [...cur, id] : cur) })
  }
  return (
    <div className="mood-pick">
      <div className="rail-moods" role="group" aria-label="Mood, low to high">
        {MOODS.map(m => (
          <button key={m.v} type="button" className={`rail-moodpick ${v.mood === m.v ? 'on' : ''}`}
            aria-label={m.label} aria-pressed={v.mood === m.v} data-testid={`mood-${m.v}`}
            onClick={() => set({ mood: m.v })}>
            <MoodCloud v={m.v} size={v.mood === m.v ? size + 10 : size} animate={v.mood === m.v} />
          </button>
        ))}
      </div>
      <MoodGradient />
      {v.mood != null && (
        <>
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
