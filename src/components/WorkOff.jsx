// src/components/WorkOff.jsx
// What kind of workday it is, on Today (lib/timeOff.js). A day Bloom worked out
// says what it saw, with one tap to correct it. A day it can't work out is
// asked about once.
import { useState } from 'react'
import DateField from './DateField.jsx'
import { daysToSpans } from '../lib/timeOff.js'

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const dayName = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const list = (a) => a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`
const newId = (i = 0) => 'v-' + (Date.now() + i)
const REMOTELY = 'Working remotely'

export function WorkOffNote({ day, date, onPutBack, addVacation }) {
  const [open, setOpen] = useState(false)
  const [until, setUntil] = useState('')
  if (!day || day.putBack) return null
  const remote = day.mode === 'remote'
  const say = (label) => addVacation({ id: newId(), label, startDate: date, endDate: date })
  return (
    <section className="work-off" data-testid="work-off">
      <p><strong>{remote ? 'Working remotely. No commute.' : 'No work this day.'}</strong>
        {!remote && day.label !== 'Time off' && ` ${day.label}.`}
        {day.why === 'noticed' && ` Your phone was ${day.place ? `at ${day.place}` : day.away ? 'far from work' : 'somewhere else'} from ${clock(day.from)} to ${clock(day.to)}${remote ? ', and there was work in what you logged or the apps you used' : ''}.`}</p>
      <div className="work-off-actions">
        {addVacation && <button type="button" onClick={() => say(remote ? 'Time off' : REMOTELY)}>{remote ? 'I was off' : 'I worked remotely'}</button>}
        <button type="button" onClick={() => onPutBack({ [date]: day.ids })}>I was at work</button>
        {!remote && addVacation && <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>Off for longer</button>}
      </div>
      {open && <div className="work-off-more">
        <label>Last day off<DateField value={until} onChange={setUntil} aria-label="Last day off" /></label>
        <button type="button" disabled={!until || until <= date} onClick={() => { addVacation({ id: newId(), label: day.label || 'Time off', startDate: date, endDate: until }); setOpen(false) }}>Save</button>
      </div>}
    </section>
  )
}

export function WorkOffAsk({ ask, today, onNo, addVacation }) {
  const [each, setEach] = useState(false)   // answering a day at a time
  if (!ask || !addVacation) return null
  const dates = each ? ask.dates.slice(0, 1) : ask.dates, only = dates.length === 1
  const names = list(dates.map(d => d === today ? 'today' : dayName(d)))
  const save = async (label) => { let i = 0; for (const v of daysToSpans(dates, label)) await addVacation({ id: newId(i++), ...v }) }
  return (
    <section className="work-off" data-testid="work-off-ask">
      <p><strong>{only ? `${names[0].toUpperCase()}${names.slice(1)}: off, or working remotely?` : `Off, or working remotely, on ${names}?`}</strong> Your phone wasn’t at work.</p>
      <div className="work-off-actions">
        <button type="button" onClick={() => save('Time off')}>Off</button>
        <button type="button" onClick={() => save(REMOTELY)}>Working remotely</button>
        <button type="button" onClick={() => onNo(Object.fromEntries(dates.map(d => [d, ask.ids[d]])))}>I was at work</button>
        {!only && <button type="button" onClick={() => setEach(true)}>Different days</button>}
      </div>
    </section>
  )
}
