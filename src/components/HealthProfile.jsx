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
import { doseSentence } from '../lib/recall.js'
import { useMissing, MISSING_TITLE, MISSING_LINE } from '../lib/useCoverage.js'
import { healthProfile, profileExport } from '../lib/healthProfile.js'
import { fmtDuration, moodMeta } from '../lib/wellness.js'
import { EffectIcon } from './IconPicker.jsx'
import { iconColorOn } from '../lib/glyphs.jsx'
import { useLifelogVersion } from './DayNote.jsx'
import { fmtStamp } from './Journal.jsx'

const shortDay = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const PART = { morning: 'in the morning', afternoon: 'in the afternoon', evening: 'in the evening', night: 'at night' }
const PART_NAME = { morning: 'Mornings (5 AM–noon)', afternoon: 'Afternoons (noon–5 PM)', evening: 'Evenings (5–10 PM)', night: 'Nights (10 PM–5 AM)' }
const SLOT_NAME = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', meal: 'Meal' }
const times = (n) => `${n} time${n === 1 ? '' : 's'}`

function Condition({ c }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="hp-row" data-testid="hp-condition">
      <button type="button" className="hp-row-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className="hp-ico" style={{ background: c.color || '#9AA7B2', color: iconColorOn(c.color || '#9AA7B2') }}><EffectIcon icon={c.icon} size={13} /></span>
        <b>{c.name}</b>
        <span className="hp-row-meta">{times(c.times)} · {fmtDuration(c.mins)}{c.running ? ' · still going' : ''}</span>
      </button>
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
          {(open ? c.notes : c.notes.slice(0, 2)).map((n, i) => (
            <div key={i} className="hp-note" data-testid="hp-note">
              <span>{fmtStamp(n.at)}{n.intensity ? ` · ${n.intensity}/10` : ''}</span>
              “{n.text}”
            </div>
          ))}
          {!open && c.notes.length > 2 && <button type="button" className="hp-more" onClick={() => setOpen(true)}>{c.notes.length - 2} more</button>}
        </div>
      )}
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

export default function HealthProfile({ from, to, phrase }) {
  const v = useLifelogVersion()
  const [allFood, setAllFood] = useState(false)
  const [data, setData] = useState(null)
  useEffect(() => { let live = true; gatherRecallData().then(d => { if (live) setData(d) }).catch(() => {}); return () => { live = false } }, [v])
  // A dose or meal that didn't load would look like a missed one.
  const loaded = useMissing('completions', 'log', 'commitments', 'recurring_tasks')
  const all = useMemo(() => (data ? healthProfile(data, { from, to, now: Date.now() }) : null), [data, from, to])
  if (!all) return null
  const whole = loaded === 'no', bare = (l) => l.map(c => ({ ...c, with: [] }))
  const p = whole ? all : { ...all, physical: bare(all.physical), mental: bare(all.mental), meds: [], meals: [] }

  return (
    <section className="in-card hp" data-testid="health-profile">
      <div className="in-card-head">
        <h3 className="serif">Health profile</h3>
        <span className="in-card-meta">{phrase}</span>
      </div>
      {p.empty ? (
        <p className="hp-empty">Nothing logged {phrase}. Conditions and moods from the cloud on Today, medications, your journal, and meals all come together here.</p>
      ) : (<>
        <div className="hp-sec" data-testid="hp-body">
          <div className="hp-sec-head">Body</div>
          {p.physical.length ? p.physical.map(c => <Condition key={c.id} c={c} />) : <p className="hp-empty">No physical conditions logged {phrase}.</p>}
        </div>
        <div className="hp-sec" data-testid="hp-mind">
          <div className="hp-sec-head">Mind</div>
          {p.mental.length ? p.mental.map(c => <Condition key={c.id} c={c} />) : <p className="hp-empty">No mental conditions logged {phrase}.</p>}
        </div>
        <div className="hp-sec" data-testid="hp-mood">
          <div className="hp-sec-head">Mood</div>
          {p.mood.count ? (<>
            <div className="hp-facts">
              <span>{p.mood.count} check-in{p.mood.count === 1 ? '' : 's'} on {p.mood.days} day{p.mood.days === 1 ? '' : 's'}</span>
              <span>Average {p.mood.avg} ({moodMeta(Math.round(p.mood.avg)).label})</span>
              {p.mood.lowDays.length > 0 && <span>Low on {p.mood.lowDays.map(shortDay).join(', ')}</span>}
            </div>
            {Object.keys(p.mood.byPart).length > 0 && (
              <div className="hp-facts" data-testid="hp-mood-parts">
                {['morning', 'afternoon', 'evening', 'night'].filter(k => p.mood.byPart[k]).map(k => (
                  <span key={k}>{PART_NAME[k]}: {p.mood.byPart[k].avg} ({p.mood.byPart[k].n})</span>
                ))}
              </div>
            )}
            {p.mood.feelings.length > 0 && <div className="hp-facts"><span>Feelings tagged most: {p.mood.feelings.map(f => `${f.name} (${f.n})`).join(', ')}</span></div>}
            {p.mood.notes.slice(0, 3).map((n, i) => <div key={i} className="hp-note"><span>{fmtStamp(n.at)} · {moodMeta(n.mood).label}</span>“{n.text}”</div>)}
          </>) : <p className="hp-empty">No moods logged {phrase}.</p>}
        </div>
        <div className="hp-sec" data-testid="hp-meds">
          <div className="hp-sec-head">Medications</div>
          {p.meds.map(m => (
            <div key={m.id} className="hp-facts">
              <span><b>{m.title}</b>: {doseSentence(m, shortDay)}</span>
            </div>
          ))}
          {!whole && <p className="hp-empty" data-testid="cut-off">{MISSING_TITLE} {MISSING_LINE}</p>}
          {whole && !p.meds.length && <p className="hp-empty">{p.hasMeds ? `Nothing recorded for your medications ${phrase}.` : 'No medications set up. Open a med’s daily task → More options → turn on “Medication”.'}</p>}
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
        </div>
        {p.food.length > 0 && (
          <div className="hp-sec" data-testid="hp-food">
            <div className="hp-sec-head">Food</div>
            {(allFood ? p.food : p.food.slice(0, 6)).map(f => <div key={f.id} className="hp-facts"><span><b>{f.name || SLOT_NAME[f.slot]}</b> · {fmtStamp(f.at)} · {f.kcal == null ? 'calories unknown' : `about ${f.kcal} kcal`}</span></div>)}
            {p.food.length > 6 && !allFood && <button type="button" className="hp-more" onClick={() => setAllFood(true)}>{p.food.length - 6} more</button>}
            <p className="hp-foot">Calories are an estimate, shown only when you checked a package label and entered a portion. Bloom doesn’t add them up for a day, because not everything eaten is logged.</p>
          </div>
        )}
        {p.meals.length > 0 && (
          <div className="hp-sec" data-testid="hp-meals">
            <div className="hp-sec-head">Meals</div>
            {p.meals.map(m => (
              <div key={m.slot} className="hp-facts">
                <span><b>{m.title}</b>: recorded on {m.had} of {m.days} day{m.days === 1 ? '' : 's'}{m.missedDates.length ? `; nothing recorded ${m.missedDates.map(shortDay).join(', ')}` : ''}</span>
              </div>
            ))}
            <p className="hp-foot">Bloom counts a meal when you log it as eaten, when you tick it off yourself, when your places log eating out, or when you write that you had it. The timeline’s tick by the clock isn’t counted. Only days you used Bloom are looked at: weekdays, and any day the meal was planned.</p>
          </div>
        )}
      </>)}
      <div className="in-card-foot">
        “What came with it” is a count of the times two things were logged on the same day. It doesn’t say one caused the other.
        {!p.empty && whole && <> <button type="button" className="hp-more" data-testid="hp-download" onClick={() => download(data, from, to)}>Download this as a file</button></>}
      </div>
    </section>
  )
}
