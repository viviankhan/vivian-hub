import { useState } from 'react'
import './nestedSteps.css'

export function NestedStepEntry({ label, onAdd, variant = 'timeline' }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const close = () => { setOpen(false); setDraft('') }
  if (!open) return <button type="button" data-testid={variant === 'editor' ? 'editor-nested-add' : 'timeline-nested-add'} className={`nested-step-add nested-step-add--${variant}`}
    aria-label={`Add nested step to ${label}`} title="Add nested step"
    onClick={e => { e.stopPropagation(); setOpen(true) }}
    >{variant === 'editor' ? '+ Add step inside' : '+'}</button>
  return <form className="nested-step-form" onClick={e => e.stopPropagation()} onSubmit={e => {
    e.preventDefault(); const t = draft.trim(); if (t) { onAdd(t); close() }
  }}>
    <input autoFocus value={draft} onChange={e => setDraft(e.target.value)} aria-label={`New nested step for ${label}`}
      placeholder="New nested step" />
    <button type="submit" disabled={!draft.trim()} >Add</button>
    <button type="button" onClick={close} aria-label="Cancel adding step">✕</button>
  </form>
}

// What you can do with a step that sits inside another: it opens in place,
// under the step, not over the screen. `ask`: on a repeating task, when Bloom
// was never told whether this step is for one day or every time.
export function NestedStepMenu({ label, ask = false, onOwnStep = null, onRemove, children = null }) {
  const [open, setOpen] = useState(false)
  const [when, setWhen] = useState(false)
  const pick = (fn) => (e) => { e.stopPropagation(); setOpen(false); setWhen(false); fn() }
  return <>
    <button type="button" className="nested-step-more" data-testid="nested-step-more" aria-expanded={open} aria-label={`Change ${label}`}
      onClick={e => { e.stopPropagation(); setWhen(false); setOpen(o => !o) }}>⋯</button>
    {open && <div className="nested-step-menu" data-testid="nested-step-menu" onClick={e => e.stopPropagation()}>
      {when ? <>
        <button type="button" onClick={pick(() => onOwnStep('today'))}>Just today</button>
        <button type="button" onClick={pick(() => onOwnStep('later'))}>Today and later days</button>
      </> : <>
        {children}
        {onOwnStep && <button type="button" onClick={ask ? () => setWhen(true) : pick(() => onOwnStep())}>Make it its own step</button>}
        <button type="button" onClick={pick(onRemove)}>Remove</button>
      </>}
    </div>}
  </>
}

export function NestedReuseDialog({ entries, onChoose }) {
  const [checked, setChecked] = useState(() => new Set(entries.map(c => c.id)))
  return <div style={{ position:'fixed', inset:0, zIndex:810, background:'rgba(0,0,0,.45)', display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}>
    <section role="dialog" aria-modal="true" aria-label="Keep nested steps for future occurrences?" data-testid="nested-reuse-dialog"
      style={{ width:'100%', maxWidth:420, maxHeight:'80dvh', overflowY:'auto', background:'var(--card, white)', color:'var(--text)', borderRadius:18, padding:20 }}>
      <h2 style={{ margin:'0 0 8px', fontSize:19 }}>Keep these nested steps?</h2>
      <p style={{ margin:'0 0 10px', fontSize:14 }}>They’ll all stay on this occurrence. Choose which to reuse next time.</p>
      {entries.map(c => <label key={c.id} style={{ display:'flex', alignItems:'center', gap:10, minHeight:44 }}>
        <input type="checkbox" checked={checked.has(c.id)} onChange={e => setChecked(p => {
          const n = new Set(p); if (e.target.checked) n.add(c.id); else n.delete(c.id); return n
        })} />{c.text}
      </label>)}
      <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginTop:12 }}>
        {entries.length > 1 && <button type="button" onClick={() => onChoose(new Set(entries.map(c => c.id)))} style={{ minHeight:44 }}>Keep all</button>}
        <button type="button" disabled={!checked.size} onClick={() => onChoose(checked)} style={{ minHeight:44 }}>{entries.length === 1 ? 'Keep for future' : 'Keep selected'}</button>
        <button type="button" onClick={() => onChoose(new Set())} style={{ minHeight:44 }}>This occurrence only</button>
      </div>
    </section>
  </div>
}
