// src/components/HealthProfile.jsx
// ─────────────────────────────────────────────────────────────
// Insights → Mind & body: your health profile for the timeframe above.
// Body (physical conditions), mind (mental conditions), mood, medications
// and the notes that mention them, and meals — each condition with the words
// you wrote about it and what came with it. Worked out by lib/healthProfile.js
// from the same data the rest of the app reads.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from 'react'
import { gatherRecallData } from '../lib/recallData.js'
import { useMissing } from '../lib/useCoverage.js'
import { healthProfile, profileExport } from '../lib/healthProfile.js'
import { fmtDuration } from '../lib/wellness.js'
import { EffectIcon } from './IconPicker.jsx'
import { iconColorOn } from '../lib/glyphs.jsx'
import { useLifelogVersion } from './DayNote.jsx'
import { fmtStamp } from './Journal.jsx'
import { Fold } from './StudyPortrait.jsx'

const shortDay = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const PART = { morning: 'in the morning', afternoon: 'in the afternoon', evening: 'in the evening', night: 'at night' }
const SLOT_NAME = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', meal: 'Meal' }
const times = (n) => `${n} time${n === 1 ? '' : 's'}`

function Condition({ c }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="hp-row" data-testid="hp-condition">
      <button type="button" className="hp-row-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className="hp-ico" style={{ background: c.color || '#9AA7B2', color: iconColorOn(c.color || '#9AA7B2') }}><EffectIcon icon={c.icon} size={13} /></span>
        <b>{c.name}</b>
        <span className="hp-row-meta">{times(c.times)}{c.mins > 0 && ` · ${fmtDuration(c.mins)}`}{c.running ? ' · still going' : ''}</span>
      </button>
      {open && <>
      <div className="hp-facts">
        {c.usual && <span>Usually {PART[c.usual]}</span>}
        {c.intensity && <span>Strength {c.intensity.avg}/10 on average{c.intensity.peak > c.intensity.avg ? `, up to ${c.intensity.peak}` : ''}</span>}
        <span>Last {fmtStamp(c.last)}</span>
        {c.leftOn > 0 && <span data-testid="hp-lefton">{c.leftOn === c.times ? (c.times === 1 ? 'It' : 'Each') : c.leftOn} ran 16 hours or more, so {c.leftOn === 1 ? 'it was' : 'they were'} probably left on. That time isn’t counted.</span>}
      </div>
      {c.with.length > 0 && (
        <ul className="hp-with" data-testid="hp-with">
          {c.with.map((w, i) => <li key={i}>{w.line}</li>)}
        </ul>
      )}
      {c.notes.length > 0 && (
        <div className="hp-notes">
          {c.notes.map((n, i) => (
            <div key={i} className="hp-note" data-testid="hp-note">
              <span>{fmtStamp(n.at)}{n.intensity ? ` · ${n.intensity}/10` : ''}</span>
              “{n.text}”
            </div>
          ))}
        </div>
      )}
      </>}
    </div>
  )
}

// Saves what you logged in this timeframe as a file on this device (JSON).
// Nothing is sent anywhere.
function download(data, from, to) {
  const blob = new Blob([JSON.stringify(profileExport(data, { from, to, now: Date.now() }), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url; link.download = `bloom-health-${from}-to-${to}.json`
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function HealthProfile({ from, to, phrase, meds = null }) {
  const v = useLifelogVersion()
  const [allFood, setAllFood] = useState(false)
  const [data, setData] = useState(null)
  useEffect(() => { let live = true; gatherRecallData().then(d => { if (live) setData(d) }).catch(() => {}); return () => { live = false } }, [v])
  // A dose or meal that didn't load would look like a missed one.
  const loaded = useMissing('completions', 'log', 'commitments', 'recurring_tasks')
  const all = useMemo(() => (data ? healthProfile(data, { from, to, now: Date.now() }) : null), [data, from, to])
  if (!all) return null
  const whole = loaded === 'no', bare = (l) => l.map(c => ({ ...c, with: [] }))
  const p = whole ? all : { ...all, physical: bare(all.physical), mental: bare(all.mental), both: bare(all.both), meds: [], meals: [] }

  return (
    <section className="hp" data-testid="health-profile">
      {p.empty ? (
        <p className="hp-empty">Nothing logged {phrase}.</p>
      ) : (<>
        {[['Body', 'hp-body', p.physical], ['Mind', 'hp-mind', p.mental], ['Body and mind', 'hp-both', p.both]].map(([name, id, list]) => list.length > 0 && <div key={id} className="hp-sec" data-testid={id}><h3 className="serif">{name}</h3>{list.map(c => <Condition key={c.id} c={c} />)}</div>)}
        <Fold title="Medications" testid="hp-meds">
          {meds}
          {p.newMeds.length > 0 && (<>
            <div className="hp-sub">Written about, not on your med list</div>
            {p.newMeds.map(m => (
              <div key={m.name} data-testid="hp-newmed">
                <div className="hp-facts"><span><b>{m.name}</b>: {m.dates.map(shortDay).join(', ')}</span></div>
                {m.texts.slice(0, 3).map((n, i) => <div key={i} className="hp-note"><span>{fmtStamp(n.at)} · {n.from === 'journal' ? 'Journal' : n.from === 'mood' ? 'Mood' : n.from}</span>“{n.text}”</div>)}
              </div>
            ))}
          </>)}
          {p.medNotes.length > 0 && (<>
            <div className="hp-sub">In your journal and notes</div>
            {p.medNotes.slice(0, 6).map((n, i) => <div key={i} className="hp-note" data-testid="hp-mednote"><span>{fmtStamp(n.at)} · {n.from === 'journal' ? 'Journal' : n.from}</span>“{n.text}”</div>)}
          </>)}
        </Fold>
        {(p.food.length > 0 || p.meals.length > 0) && <Fold title="Food and meals" testid="hp-food">
          {(allFood ? p.food : p.food.slice(0, 6)).map(f => <div key={f.id} className="hp-facts"><span><b>{f.name || SLOT_NAME[f.slot]}</b> · {fmtStamp(f.at)} · {f.kcal != null ? `about ${f.kcal} kcal` : f.facts || 'calories unknown'}</span></div>)}
          {p.food.length > 6 && !allFood && <button type="button" className="hp-more" onClick={() => setAllFood(true)}>{p.food.length - 6} more</button>}
          {p.meals.map(m => <div key={m.slot} className="hp-facts" data-testid="hp-meal"><span><b>{m.title}</b>: {m.had ? `recorded on ${m.hadDates.map(shortDay).join(', ')}` : 'none recorded'}</span></div>)}
        </Fold>}
      </>)}
      {!p.empty && whole && <button type="button" className="hp-more" data-testid="hp-download" onClick={() => download(data, from, to)}>Download this as a file</button>}
    </section>
  )
}
