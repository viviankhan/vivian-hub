import { useState } from 'react'

export function NestedStepEntry({ label, onAdd }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const close = () => { setOpen(false); setDraft('') }
  if (!open) return <button type="button" data-testid="timeline-nested-add"
    aria-label={`Add nested step to ${label}`} title="Add nested step"
    onClick={e => { e.stopPropagation(); setOpen(true) }}
    style={{ flexShrink:0, width:44, minHeight:44, border:'none', borderRadius:10, background:'transparent', color:'var(--text)', fontSize:20, cursor:'pointer' }}>+</button>
  return <form onClick={e => e.stopPropagation()} onSubmit={e => {
    e.preventDefault(); const t = draft.trim(); if (t) { onAdd(t); close() }
  }} style={{ display:'flex', gap:4, width:'100%', flexBasis:'100%', paddingLeft:8 }}>
    <input autoFocus value={draft} onChange={e => setDraft(e.target.value)} aria-label={`New nested step for ${label}`}
      placeholder="New nested step" style={{ minWidth:0, flex:1, borderRadius:8, border:'1px solid var(--border)', padding:8, fontSize:16 }} />
    <button type="submit" disabled={!draft.trim()} style={{ minHeight:44 }}>Add</button>
    <button type="button" onClick={close} style={{ minHeight:44 }}>Cancel</button>
  </form>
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
