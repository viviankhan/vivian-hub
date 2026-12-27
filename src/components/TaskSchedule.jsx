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
