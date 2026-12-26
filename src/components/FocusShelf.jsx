// A routine's inventory, on its Focus page: things that aren't on for the day and
// can go into its steps with one tap. Vivian (2026-12-26): "'inventory tasks' for
// these multi step ones that can be added whenever", "To the left, centered on the
// middle of the list". The tab sits in the margin; what is added is for that day
// only. The list is kept on the repeating task (`inventory`, App.jsx).
import { useLayoutEffect, useRef, useState } from 'react'
import { useOutside } from './NestedStepControls.jsx'

export default function FocusShelf({ items = [], onAdd, onSave, onRemove, watch }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [top, setTop] = useState(null)
  const box = useRef(null)
  const close = () => { setOpen(false); setEditing(false); setDraft('') }
  useOutside(box, open, close)
  // The middle of the rows, or of what shows of them when they scroll.
  useLayoutEffect(() => {
    const mid = box.current?.parentElement, list = mid?.querySelector('.fs-list')
    if (!list) return
    const place = () => {
      const rows = list.querySelectorAll('.fs-row'), last = rows[rows.length - 1]
      if (!last) return
      const h = Math.min(mid.clientHeight, last.getBoundingClientRect().bottom - mid.getBoundingClientRect().top + list.scrollTop)
      // Open, it is taller, so it is kept inside the page.
      const half = (box.current?.offsetHeight || 0) / 2
      setTop(Math.max(half + 4, Math.min(h / 2, mid.clientHeight - half - 8)))
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, editing, items.length, watch])
  const save = (e) => { e.preventDefault(); if (draft.trim()) { onSave(draft.trim()); setDraft('') } }
  return (
    <div ref={box} className="fs-shelf" data-open={open ? '' : undefined} style={{ top: top ?? '50%' }}
      onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); close() } }}>
      {!open ? <button type="button" className="fs-shelf-tab" data-testid="shelf-tab" aria-label="Things to add" aria-expanded={false} onClick={() => setOpen(true)}><span aria-hidden="true">›</span></button>
        : <div className="fs-shelf-panel" data-testid="shelf" role="group" aria-label="Things to add">
          <div className="fs-shelf-items">
            {items.map(x => editing
              ? <button key={x.id} type="button" data-testid="shelf-remove" aria-label={`Remove ${x.text}`} onClick={() => onRemove(x)}><span>{x.text}</span><b aria-hidden="true">×</b></button>
              : <button key={x.id} type="button" data-testid="shelf-add" aria-label={`Add ${x.text}`} onClick={() => { onAdd(x); close() }}><span>{x.text}</span><b aria-hidden="true">+</b></button>)}
          </div>
          <form onSubmit={save}>
            <input value={draft} onChange={e => setDraft(e.target.value)} data-testid="shelf-new" aria-label="Something new to keep here" placeholder="New" enterKeyHint="done" />
            {draft.trim() ? <button type="submit" data-testid="shelf-save">Save</button>
              : items.length > 0 && <button type="button" data-testid="shelf-edit" onClick={() => setEditing(v => !v)}>{editing ? 'Done' : 'Edit'}</button>}
          </form>
        </div>}
    </div>
  )
}
