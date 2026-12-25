// src/components/WorkOff.jsx
// Days off work on Today (lib/timeOff.js). A day that is off says why, with a
// way to put work back. A workday you weren't at work is asked about once; what
// it was for is asked only when Bloom has nothing that says.
import { useState } from 'react'
import DateField from './DateField.jsx'
import { daysToSpans } from '../lib/timeOff.js'

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const dayName = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const list = (a) => a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`
const newId = (i = 0) => 'v-' + (Date.now() + i)

export function WorkOffNote({ day, date, onPutBack, addVacation }) {
  const [open, setOpen] = useState(false)
  const [until, setUntil] = useState('')
  if (!day || day.putBack) return null
  const bad = !until || until <= date
  return (
    <section className="work-off" data-testid="work-off">
      <p><strong>No work this day.</strong>{day.label === 'Time off' ? '' : ` ${day.label}.`}{day.why === 'noticed' && ` Your phone was ${day.place ? `at ${day.place}` : day.away ? 'far from work' : 'somewhere else'} from ${clock(day.from)} to ${clock(day.to)}.`}</p>
      <div className="work-off-actions">
        <button type="button" onClick={() => onPutBack({ [date]: day.ids })}>Put work back</button>
        {addVacation && <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>Off for longer</button>}
      </div>
      {open && <div className="work-off-more">
        <label>Last day off<DateField value={until} onChange={setUntil} aria-label="Last day off" /></label>
        <button type="button" disabled={bad} onClick={() => {
          const next = new Date(date + 'T12:00:00'); next.setDate(next.getDate() + 1)
          const startDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
          addVacation({ id: newId(), label: 'Time off', startDate, endDate: until }); setOpen(false)
        }}>Save</button>
      </div>}
    </section>
  )
}

export function WorkOffAsk({ ask, today, onNo, addVacation }) {
  const [why, setWhy] = useState(null)   // null until you say yes and nothing says what for
  if (!ask || !addVacation) return null
  const { dates } = ask
  const only = dates.length === 1
  const save = async (said) => { let i = 0; for (const v of daysToSpans(dates, said.trim())) await addVacation({ id: newId(i++), ...v }) }
  const names = list(dates.map(d => d === today ? 'today' : dayName(d)))
  return (
    <section className="work-off" data-testid="work-off-ask">
      {why == null ? <>
        <p><strong>{only ? `Was ${names} a day off?`.replace('Was today', 'Is today') : `Were ${names} days off?`}</strong> {only && ask.place
          ? `Your phone was at ${ask.place} from ${clock(ask.from)} to ${clock(ask.to)}, not at work.` : 'Your phone wasn’t at work.'}</p>
        <div className="work-off-actions">
          <button type="button" onClick={() => setWhy('')}>{only ? 'Yes' : 'Yes, all of them'}</button>
          <button type="button" onClick={() => onNo(ask.ids)}>{only ? 'No' : 'No, none of them'}</button>
          {!only && dates.slice(0, 5).map(d => <button key={d} type="button" onClick={() => onNo({ [d]: ask.ids[d] })}>Not {d === today ? 'today' : dayName(d)}</button>)}
        </div>
      </> : <>
        <div className="work-off-more">
          <label>What for? (optional)<input value={why} onChange={e => setWhy(e.target.value)} maxLength={60} /></label>
          <button type="button" onClick={() => save(why)}>Save</button>
        </div>
        <div className="work-off-actions">{['Vacation', 'Sick', 'Appointment'].map(w => <button key={w} type="button" onClick={() => save(w)}>{w}</button>)}</div>
      </>}
    </section>
  )
}
