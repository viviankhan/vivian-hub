// src/components/useRename.jsx
import { useRef, useState } from 'react'

// Rename in place, anywhere: the name becomes a box to type in. Enter or tapping
// away keeps it, Escape leaves it. A record's folder and its categories
// (TrackerFolder.jsx), and a step's name in Focus and on Today's checklist
// (StepNameBox in NestedStepControls.jsx). `startOpen`: the box is open from the
// first; `onClose`: told when it closes, kept or not. `field(style, extra)`: the
// box, with any other props on it.
export function useRename(value, onSave, { startOpen = false, onClose = null } = {}) {
  const [draft, setDraft] = useState(startOpen ? (value || '') : null)   // null while not renaming
  const done = useRef(false)                 // the box is closing: ignore the blur that follows
  const close = () => { done.current = true; setDraft(null); onClose?.() }
  const keep = () => { if (done.current) return; const n = (draft ?? '').trim(); if (n && n !== value) onSave(n); close() }
  return {
    on: draft !== null,
    start: () => { done.current = false; setDraft(value || '') },
    field: (style, extra = {}) => <input autoFocus aria-label="Name" {...extra} value={draft ?? ''} onChange={e => setDraft(e.target.value)} onBlur={keep}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); keep() } else if (e.key === 'Escape') { e.stopPropagation(); close() } }} style={style} />,
  }
}
