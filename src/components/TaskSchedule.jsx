import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DateField from './DateField.jsx'
import TimeField from './TimeField.jsx'
import MiniCalendar from './MiniCalendar.jsx'
import { addClockMinutes, spanMinutes } from '../lib/clockSpan.js'
import useVisibleViewport from './useVisibleViewport.js'

const inputStyle = { boxSizing: 'border-box', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)', font: 'inherit', fontSize: 16, width: '100%' }

function localDay(d = new Date()) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-')
}

export function TaskTimeFields({ start, end, onStart, onEnd, startAction, endAction, endInvalid, endOptional = false, input = inputStyle }) {
  return (
    <div className="task-time-fields">
      <div>
        <div className="task-field-label"><span>Start</span>{startAction}</div>
        <TimeField value={start} onChange={onStart} style={input} aria-label="Start time" />
      </div>
      <div>
        <div className="task-field-label"><span>{endOptional ? 'End (optional)' : 'End'}</span>{endAction}</div>
        <TimeField value={end} onChange={onEnd} style={{ ...input, ...(endInvalid ? { borderColor: '#DC2626' } : {}) }} aria-label="End time" />
      </div>
    </div>
  )
}

export default function TaskSchedule({ title, initialDate, initialTime, durationMins, onSave, onClose, moving = false, allowAnytime = true, lockDate = false, actions }) {
  const today = localDay()
  const [date, setDate] = useState(() => initialDate && (lockDate || initialDate >= today) ? initialDate : today)
  const [start, setStart] = useState(initialTime?.slice(0, 5) || '')
  const [end, setEnd] = useState(() => initialTime && durationMins > 0 && durationMins < 1440 ? addClockMinutes(initialTime.slice(0, 5), durationMins) : '')
  const [calendar, setCalendar] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const submitting = useRef(false)
  const close = () => { if (!submitting.current) onClose() }
  const viewport = useVisibleViewport()
  const duration = start && end ? spanMinutes(start, end) : null
  const endInvalid = !!(start && end && !duration)
  const changeStart = time => {
    setStart(time)
    if (!time) setEnd('')
    else if ((duration || durationMins) > 0 && (duration || durationMins) < 1440) setEnd(addClockMinutes(time, duration || durationMins))
  }
  const schedule = async (form, exactTime, minutes) => {
    if (submitting.current || !date || form.querySelector('[aria-invalid="true"]')) return
    submitting.current = true
    setSaving(true)
    setFailed(false)
    try {
      if (await onSave({ date, time: exactTime || null, durationMins: minutes || durationMins || null }) === false) setFailed(true)
    } catch { setFailed(true) }
    finally { submitting.current = false; setSaving(false) }
  }
  const startNow = event => {
    const now = new Date()
    const clock = [now.getHours(), now.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
    schedule(event.currentTarget.form, clock, duration)
  }
  return createPortal(
    <div className="mind-scrim" style={viewport} onClick={close}>
      <form className="mind-sheet task-schedule" data-testid="task-schedule" role="dialog" aria-modal="true" aria-label={moving ? 'Reschedule task' : 'Schedule task'}
        onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Escape') close() }} onSubmit={e => {
          e.preventDefault()
          if (start && !endInvalid) schedule(e.currentTarget, start, duration)
        }}>
        <div className="mind-kicker">{moving ? 'Reschedule task' : 'Schedule task'}</div>
        <div className="mind-title">{title}</div>
        <div className="task-schedule-date">
          <label><span className="task-field-label">Date</span><DateField value={date} onChange={setDate} style={inputStyle} disabled={lockDate} required /></label>
          {!lockDate && <button type="button" className="saved-alt" onClick={() => setCalendar(v => !v)} aria-expanded={calendar}>Pick a day</button>}
        </div>
        {calendar && <MiniCalendar value={date} onChange={day => { setDate(day); setCalendar(false) }} />}
        <TaskTimeFields start={start} end={end} onStart={changeStart} onEnd={setEnd} endInvalid={endInvalid} />
        {endInvalid && <p role="status" className="mind-sub">Pick an end time different from the start.</p>}
        <button type="submit" className="rail-log" disabled={saving || !date || !start || endInvalid}>{saving ? 'Saving…' : moving ? 'Save new time' : 'Schedule'}</button>
        {failed && <p role="alert" className="mind-sub">Couldn’t save. Your changes are still here. Try again.</p>}
        <div className="mind-links">
          {date === today && <button type="button" className="mind-link" disabled={saving} onClick={startNow}>Start now</button>}
          {allowAnytime && <button type="button" className="mind-link" disabled={saving} onClick={e => schedule(e.currentTarget.form, null, null)}>Put on this day without a time</button>}
          <button type="button" className="mind-link" disabled={saving} onClick={close}>Cancel</button>
        </div>
        {actions}
      </form>
    </div>,
    document.body,
  )
}
