// src/components/WorkOff.jsx
// What kind of workday it is, on Today (lib/timeOff.js). A day Bloom worked out
// says what it saw, with one tap to correct it. A day it can't work out is
// asked about once.
import { useState } from 'react'
import DateField from './DateField.jsx'
import { daysToSpans } from '../lib/timeOff.js'

const dayName = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const list = (a) => a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`
const newId = (i = 0) => 'v-' + (Date.now() + i)
const REMOTELY = 'Working remotely'

const REASONS = ['Vacation', 'Sick', 'Appointment']

export function WorkOffNote({ day, date, now, onPutBack, addVacation }) {
  const [open, setOpen] = useState(false)
  const [until, setUntil] = useState('')
  if (!day || day.putBack) return null
  const remote = day.mode === 'remote', told = day.why === 'told'
  const say = (label) => addVacation({ id: newId(), label, startDate: date, endDate: date })
  const where = day.place ? `at ${day.place}` : day.away ? 'far from work' : 'away from work'
  if (day.maybe) return (
    <section className="work-off" data-testid="work-off">
      <p>{now ? <><strong>It looks like you might be off today{day.label === 'Away' ? '' : ` for ${day.label}`}.</strong> Your phone was {where} when I checked, so I’ve set Work aside for now.</> : <><strong>It looks like you may have been off that day.</strong> I haven’t confirmed it.</>}</p>
      <div className="work-off-actions">
        {addVacation && <button type="button" onClick={() => say(day.label === 'Away' ? 'Time off' : day.label)}>Day off</button>}
        {addVacation && <button type="button" onClick={() => say(REMOTELY)}>Working remotely</button>}
        <button type="button" onClick={() => onPutBack({ [date]: day.ids })}>At work</button>
      </div>
    </section>
  )
  return (
    <section className="work-off" data-testid="work-off">
      <p><strong>{told ? (remote ? 'You marked this as remote work.' : 'You marked this day off.') : remote ? 'Logged as a remote workday.' : 'Logged as a day off.'}</strong>
        {remote ? ' The commute is off and Work stays.' : ` Work is off your schedule ${now ? 'for today' : 'that day'}.`}
        {!remote && day.label !== 'Time off' && ` ${day.label}.`}
        {day.near && ` Your phone was near work ${now ? 'today' : 'that day'}.`}
        {!told && ` Your phone was ${where} for the part of the workday recorded${remote ? (day.by === 'logged' ? ', and you logged work' : ', and you used work apps about as much as on a day at work') : ''}.`}</p>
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

export function WorkOffAsk({ ask, today, onNo, onUnsure, addVacation }) {
  const [each, setEach] = useState(false)     // answering a day at a time
  const [why, setWhy] = useState(false)       // said "Day off"; the reason is optional
  if (!ask || !addVacation) return null
  const dates = each ? ask.dates.slice(0, 1) : ask.dates, only = dates.length === 1
  const names = list(dates.map(d => d === today ? 'today' : dayName(d)))
  const save = async (label) => { setWhy(false); let i = 0; for (const v of daysToSpans(dates, label)) await addVacation({ id: newId(i++), ...v }) }
  const leave = () => onNo(Object.fromEntries(dates.map(d => [d, ask.ids[d]])))
  return (
    <section className="work-off" data-testid="work-off-ask">
      {why ? <p><strong>What was it for? (optional)</strong></p>
        : <p><strong>{only ? `Were you working ${names === 'today' ? names : `on ${names}`}?` : `Were these days off, remote, or at work: ${names}?`}</strong> Your phone wasn’t near work for the part of the day recorded.</p>}
      <div className="work-off-actions">
        {why ? <>
          {REASONS.map(r => <button key={r} type="button" onClick={() => save(r)}>{r}</button>)}
          <button type="button" onClick={() => save('Time off')}>Skip</button>
        </> : <>
          <button type="button" onClick={() => setWhy(true)}>Day off</button>
          <button type="button" onClick={() => save(REMOTELY)}>Working remotely</button>
          <button type="button" onClick={leave}>At work</button>
          <button type="button" onClick={() => onUnsure(dates)}>Not sure</button>
          {!only && <button type="button" onClick={() => setEach(true)}>Different days</button>}
        </>}
      </div>
    </section>
  )
}
