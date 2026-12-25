// src/components/DoseTime.jsx
// "When did you take it?": Just now, or a day and time you pick. The box starts
// empty, because a time already filled in would look like something Bloom knows.
import { useState } from 'react'
import { boxNow, readTakenAt } from '../lib/doseTime.js'

export default function DoseTime({ onPick, onDone, doneLabel = 'Done', error = '' }) {
  const [picking, setPicking] = useState(false)
  const [value, setValue] = useState('')
  const at = readTakenAt(value)
  if (!picking) return (
    <div className="work-off-actions">
      <button type="button" data-testid="dose-now" onClick={() => onPick(new Date().toISOString())}>Just now</button>
      <button type="button" data-testid="dose-earlier" onClick={() => setPicking(true)}>Earlier…</button>
      {onDone && <button type="button" data-testid="dose-done" onClick={onDone}>{doneLabel}</button>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
  return (
    <div className="dose-when">
      <input type="datetime-local" data-testid="dose-when" aria-label="When you took it" value={value} max={boxNow()} onChange={e => setValue(e.target.value)} />
      <div className="work-off-actions">
        <button type="button" data-testid="dose-save" disabled={!at} onClick={() => onPick(at)}>Save time</button>
        <button type="button" data-testid="dose-back" onClick={() => setPicking(false)}>Back</button>
      </div>
      {value && !at && <p role="alert">That time hasn’t happened yet.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
