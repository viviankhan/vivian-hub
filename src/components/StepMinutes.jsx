import { useState } from 'react'

// `narrow`: with no minutes, "Set time" is as wide as "5 min", on two lines, so
// a step's row is no taller for having no time.
export default function StepMinutes({ label, minutes, explicit, active, onSave, startOpen = false, onCancel = null, narrow = false }) {
  const [draft, setDraft] = useState(startOpen ? (minutes > 0 ? String(minutes) : '') : null)
  const value = Number(draft)
  const valid = Number.isInteger(value) && value >= 1 && value <= 1440
  const button = { minHeight:44, padding:'0 8px', border:'1px solid color-mix(in srgb, var(--teal) 34%, var(--cream))', borderRadius:10, background:'color-mix(in srgb, var(--teal) 16%, var(--cream))', color:'var(--text)', fontSize:12, fontWeight:700 }
  if (draft === null) return <button type="button" aria-label={`Set planned minutes for ${label}`} data-testid="step-plan-minutes"
    onClick={e=>{ e.stopPropagation(); setDraft(minutes > 0 ? String(minutes) : '') }} style={{ ...button, whiteSpace:'nowrap', flexShrink:0, ...(narrow && !(minutes > 0) ? { whiteSpace:'normal', width:49, lineHeight:1.2 } : {}) }}>
    {minutes > 0 ? `${minutes} min` : active && !narrow ? 'Now · set time' : 'Set time'}
  </button>
  return <form data-testid="step-plan-form" onClick={e=>e.stopPropagation()} onSubmit={e=>{
    e.preventDefault(); e.stopPropagation(); if (valid) { onSave(value); setDraft(null) }
  }} style={{ display:'flex', alignItems:'center', gap:5, flexWrap:'wrap', flexBasis:'100%', width:'100%' }}>
    <label style={{ display:'grid', gap:2, fontSize:11 }}>
      Planned minutes
      <input autoFocus name="minutes" aria-label={`Planned minutes for ${label}`} type="number" inputMode="numeric" min="1" max="1440" step="1" value={draft}
        onChange={e=>setDraft(e.target.value)} style={{ width:84, height:44, padding:'0 7px', border:'1px solid color-mix(in srgb, var(--teal) 34%, var(--cream))', borderRadius:10, fontSize:16 }} />
    </label>
    <button type="submit" disabled={!valid} style={button}>Save</button>
    {explicit > 0 && <button type="button" onClick={()=>{ onSave(null);setDraft(null) }} style={button}>Auto</button>}
    <button type="button" onClick={()=>onCancel ? onCancel() : setDraft(null)} style={button}>Cancel</button>
  </form>
}
