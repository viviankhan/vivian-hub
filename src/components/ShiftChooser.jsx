import { useState, useEffect, useRef } from 'react'
import { splitTimePrefix } from '../lib/occurrences.js'
const titleOf = label => splitTimePrefix(label || '').title
function fmtTimeLabel(mins) {
  const h=Math.floor(mins/60), m=mins%60
  return `${h%12||12}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`
}
export default function ShiftChooser({ plan, routines = [], onApply, onCancel }) {
  const [sel, setSel] = useState(() => new Set())
  const [chooseSome, setChooseSome] = useState(false)
  // The keyboard comes here when it opens, and goes back where it was after.
  const box = useRef(null)
  useEffect(() => {
    const was = document.activeElement
    box.current?.focus({ preventScroll:true })
    return () => { if (was?.isConnected) was.focus?.({ preventScroll:true }) }
  }, [])
  const ids = plan.rest.map(t => t.id)
  const allOn = ids.length > 0 && ids.every(id => sel.has(id))
  const toggle = (id) => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const setMany = (groupIds, on) => setSel(s => { const n = new Set(s); groupIds.forEach(id => on ? n.add(id) : n.delete(id)); return n })
  const pivotTitle = plan.pivot.title || titleOf(plan.pivot.label)
  // Two modes share this chooser: 'delta' (you changed a task's time — slide the
  // rest along by the same amount) and the default Start-now packing.
  const isDelta = plan.mode === 'delta'
  const deltaMins = Math.abs(plan.delta || 0)
  const deltaLabel = deltaMins >= 60
    ? `${Math.floor(deltaMins/60)}h${deltaMins%60 ? ' '+(deltaMins%60)+'m' : ''}`
    : `${deltaMins}m`
  const dir = (plan.delta || 0) >= 0 ? 'later' : 'earlier'
  const heading = 'Shift other tasks?'
  const subhead = plan.startsNow
    ? `Start “${pivotTitle}” now. Choose what to do with the other flexible items.`
    : `The change to “${pivotTitle}” won’t move other items unless you choose to shift them.`
  const none = plan.startsNow ? 'Leave times as they are' : 'Shift none'
  const optionStyle = {minHeight:44,padding:'10px 13px',borderRadius:12,border:'1px solid var(--border)',background:'white',color:'var(--text)',fontWeight:700,cursor:'pointer',fontFamily:'DM Sans,sans-serif'}

  // Bucket the tasks by routine, preserving each group's earliest time so the
  // groups read top-to-bottom in day order. Tasks with no routine fall into a
  // trailing "Other" group.
  const rMap = new Map(routines.map(r => [r.id, r]))
  const groups = []
  const byKey = new Map()
  for (const t of plan.rest) {
    const key = (t.routine && rMap.has(t.routine)) ? t.routine : '__none'
    let g = byKey.get(key)
    if (!g) { g = { key, routine: rMap.get(key) || null, tasks: [] }; byKey.set(key, g); groups.push(g) }
    g.tasks.push(t)
  }

  return (
    <div onClick={onCancel} style={{position:'fixed',inset:0,background:'var(--film)',zIndex:950,display:'flex',alignItems:'center',justifyContent:'center',padding:16}}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={heading} data-testid="shift-choice" onClick={e=>e.stopPropagation()}
        onKeyDown={e=>{ if (e.key === 'Escape') onCancel() }}
        style={{outline:'none',background:'var(--sheet)',borderRadius:18,width:'100%',maxWidth:400,maxHeight:'86vh',overflowY:'auto',boxShadow:'0 24px 64px rgba(0,0,0,.3)',padding:20}}>
        <div className="serif" style={{fontSize:18,fontWeight:600,color:'var(--text)',marginBottom:3}}>{heading}</div>
        <div style={{fontSize:12.5,color:'var(--muted)',marginBottom:14}}>{subhead}</div>
        {!chooseSome ? (
          <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
            <button type="button" style={optionStyle} onClick={()=>onApply(ids)}>Shift all</button>
            <button type="button" style={optionStyle} onClick={()=>setChooseSome(true)}>Shift some</button>
            <button type="button" style={optionStyle} onClick={()=>onApply([])}>{none}</button>
          </div>
        ) : <>
        <div style={{fontSize:12,color:'var(--muted)',marginBottom:8}}>
          {isDelta && deltaMins > 0 ? `Shift checked items ${deltaLabel} ${dir}. ` : ''}
          Unchecked items stay put.
        </div>
        <button type="button" onClick={()=>setSel(allOn ? new Set() : new Set(ids))}
          style={{fontSize:11,padding:'5px 12px',borderRadius:16,border:'1px solid var(--border)',background:'white',color:'var(--teal)',fontWeight:600,cursor:'pointer',fontFamily:'DM Sans,sans-serif',marginBottom:12}}>
          {allOn ? 'Deselect all' : 'Select all'}
        </button>
        <div style={{display:'flex',flexDirection:'column',gap:14,marginBottom:16}}>
          {groups.map(g=>{
            const gids = g.tasks.map(t=>t.id)
            const gAllOn = gids.every(id=>sel.has(id))
            const tint = g.routine?.tint || 'var(--muted)'
            return (
              <div key={g.key}>
                <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4,paddingBottom:4,borderBottom:'1px solid #F1EDF2'}}>
                  <span style={{width:9,height:9,borderRadius:'50%',background:tint,flexShrink:0}} />
                  <span style={{flex:1,minWidth:0,fontSize:11,fontWeight:700,letterSpacing:.6,textTransform:'uppercase',color:'var(--muted)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{g.routine ? g.routine.name : 'Other tasks'}</span>
                  <button onClick={()=>setMany(gids, !gAllOn)}
                    style={{fontSize:10.5,fontWeight:700,letterSpacing:.3,border:'none',background:'none',cursor:'pointer',color:'var(--teal)',padding:0,whiteSpace:'nowrap'}}>
                    {gAllOn ? 'Clear' : 'Select all'}
                  </button>
                </div>
                {g.tasks.map(t=>{
                  const on = sel.has(t.id)
                  const isDone = plan.doneIds?.has(t.id)
                  const title = t.title || titleOf(t.label)
                  return (
                    <label key={t.id} style={{display:'flex',alignItems:'center',gap:11,padding:'8px 4px',minHeight:44,cursor:'pointer'}}>
                      <input type="checkbox" checked={on} onChange={()=>toggle(t.id)} style={{width:20,height:20,flexShrink:0,accentColor:'var(--teal)'}} />
                      <span style={{fontSize:12,color:'var(--muted)',minWidth:64,fontVariantNumeric:'tabular-nums'}}>{fmtTimeLabel(t._mins)}</span>
                      <span style={{flex:1,minWidth:0,fontSize:14,color:'var(--text)',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{title}</span>
                      {isDone && <span style={{fontSize:10,color:'var(--muted)',letterSpacing:.5,textTransform:'uppercase',fontWeight:600,flexShrink:0}}>done</span>}
                    </label>
                  )
                })}
              </div>
            )
          })}
        </div>
        <div style={{display:'flex',gap:8}}>
          <button type="button" style={optionStyle} onClick={()=>onApply([...sel])}>{sel.size ? `Shift selected (${sel.size})` : none}</button>
          <button type="button" style={optionStyle} onClick={()=>setChooseSome(false)}>Back</button>
        </div>
        </>}
      </div>
    </div>
  )
}

