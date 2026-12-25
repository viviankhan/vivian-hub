// A greeting with the person's own saved line, on Today until noon. It never
// blocks the day, and nothing about it is recorded.
import { useEffect, useState } from 'react'
import { morningLine } from '../lib/morningWords.js'

export default function MorningCard({ line, onSave, onHide, onDismiss, onShown }) {
  const [draft, setDraft] = useState(null)
  const own = morningLine(line)
  useEffect(() => { onShown?.() }, [onShown])
  if (!own) return null
  return (
    <aside className="morning-greeting" aria-label="Good morning" data-testid="morning-affirmation">
      <div className="morning-greeting-sun" aria-hidden="true" />
      <div>
        <p className="morning-greeting-title">Good morning</p>
        {draft == null ? <>
          <p className="morning-greeting-line" data-testid="morning-line">{own}</p>
          <button type="button" className="morning-greeting-edit" onClick={() => setDraft(own)}>Edit morning line</button>
        </> : <>
          <textarea rows={3} value={draft} onChange={e => setDraft(e.target.value)} aria-label="Morning line" />
          <button type="button" className="morning-greeting-edit" onClick={() => { onSave(draft.trim()); setDraft(null) }}>Save</button>
          <button type="button" className="morning-greeting-edit" onClick={onHide}>Hide morning line</button>
        </>}
      </div>
      <button type="button" aria-label="Dismiss good morning" onClick={onDismiss}>×</button>
    </aside>
  )
}
