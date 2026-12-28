import { useState } from 'react'
import DateField from './DateField.jsx'
import TimeField from './TimeField.jsx'

const inputStyle = { boxSizing: 'border-box', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)', font: 'inherit', fontSize: 16, width: '100%' }

export function TaskTimeFields({ start, end, onStart, onEnd, startAction, endAction, startBelow = null, endBelow = null, endInvalid, endOptional = false, input = inputStyle }) {
  return (
    <div className="task-time-fields">
      <div>
        <div className="task-field-label"><span>Start</span>{startAction}</div>
        <TimeField value={start} onChange={onStart} style={input} aria-label="Start time" />
        {startBelow && <div className="task-field-below">{startBelow}</div>}
      </div>
      <div>
        <div className="task-field-label"><span>{endOptional ? 'End (optional)' : 'End'}</span>{endAction}</div>
        <TimeField value={end} onChange={onEnd} style={{ ...input, ...(endInvalid ? { borderColor: '#DC2626' } : {}) }} aria-label="End time" />
        {endBelow && <div className="task-field-below">{endBelow}</div>}
      </div>
    </div>
  )
}

// A day and a time as one value, "2026-12-27T14:30". Empty until there's a time,
// so a dose's never looks known before you say it; the day starts as `day`.
export function DayTimeField({ value, onChange, day = '', min = '', max = '', label, testId }) {
  const [d, setD] = useState((value || '').slice(0, 10) || day), [t, setT] = useState((value || '').slice(11, 16))
  const give = (nd, nt) => { setD(nd); setT(nt); onChange(nd && nt ? `${nd}T${nt}` : '') }
  return (
    <div className="day-time" role="group" aria-label={label} data-testid={testId}>
      <DateField value={d} onChange={v => give(v, t)} min={min.slice(0, 10)} max={max.slice(0, 10)} aria-label="Day" />
      <TimeField value={t} onChange={v => give(d, v)} aria-label="Time" placeholder="Time" />
    </div>
  )
}
