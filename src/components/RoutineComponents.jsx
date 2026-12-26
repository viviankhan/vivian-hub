import { useState } from 'react'
import { Icon } from './IconPicker.jsx'
import { iconColorOn } from '../lib/glyphs.jsx'
import { useDragReorder } from '../lib/reorder.js'

// Each component is its task's own icon in a circle. Drag the circle up or down
// to change the order (arrow keys do the same). One that's done or started
// keeps its place, so its circle doesn't move.
function PartList({ parts, locked, saving, onChange }) {
  const byId = new Map(parts.map(p => [p.id, p]))
  const still = id => locked || !!byId.get(id)?.settled
  const drag = useDragReorder({ ids: parts.map(p => p.id), onReorder: onChange, disabled: locked || saving, groupOf: still })
  return <ol className="component-list">{drag.order.map(id => {
    const p = byId.get(id)
    const color = p.look?.color || 'var(--teal)', ink = iconColorOn(p.look?.color || '')
    const face = p.look?.icon ? <Icon value={p.look.icon} size={16} color={ink} /> : p.title.slice(0, 1).toUpperCase()
    const { style, ...grip } = drag.handleProps(id)
    return <li key={id} {...drag.measureProps(id)} className={drag.dragId === id ? 'dragging' : undefined}>
      {still(id) ? <span className="saved-ico" style={{ background:color, color:ink }}>{face}</span>
        : <button type="button" className="saved-ico" {...grip} style={{ ...style, background:color, color:ink }} aria-label={'Move ' + p.title + '. Drag, or use the arrow keys'}>{face}</button>}
      <span className="component-name">{p.title} <small>{p.dur} min</small></span>
      {!locked && (!p.settled || p.baseTime) && <button type="button" className="component-off" disabled={saving} aria-label={'Remove ' + p.title + ' from block'} onClick={() => onChange(parts.filter(x => x.id !== id).map(x => x.id))}>×</button>}
    </li>
  })}</ol>
}

// Inline component controls. The normal task editor owns the surrounding
// draft; Today owns the placement so every surface reads the same layout.
export default function RoutineComponents({ parts, result, notice, readOnly, saving, future, onFuture, onNext, onChange, onCreate, onChoose }) {
  const [choosing, setChoosing] = useState(false)
  // After a change the list is drawn again from what was saved.
  const [tries, setTries] = useState(0)
  const change = async ids => { await onChange(ids); setTries(n => n + 1) }
  return <section className="routine-components" aria-label="Components" aria-busy={saving}>
    <h3 className="routine-editor-heading">Components</h3>
    {notice && <p role="status">{notice}</p>}
    {readOnly && <p>This day is over. Its schedule stays as it is.</p>}
    {readOnly && onNext && <button type="button" onClick={onNext}>Open next occurrence</button>}
    {!parts.length && <p>No components yet.</p>}
    {parts.length > 0 && <PartList key={tries} parts={parts} locked={readOnly} saving={saving} onChange={change} />}
    {result && <p role="alert">{result.message || result}</p>}
    {result?.draft?.length > 0 && <details><summary>Your unsaved order</summary><ol>{result.draft.map((p,i)=><li key={i}>{p}</li>)}</ol></details>}
    {!readOnly && <>
      {onFuture && <label className="routine-component-scope"><input type="checkbox" checked={future} disabled={saving} onChange={e=>onFuture(e.target.checked)} /> Apply to this and future occurrences</label>}
      <button type="button" disabled={saving} aria-expanded={choosing} onClick={()=>setChoosing(prev=>!prev)}>Add a component</button>
      {choosing && <div className="routine-component-actions">
        <button type="button" disabled={saving} onClick={()=>{setChoosing(false);onCreate()}}>New component</button>
        <button type="button" disabled={saving} onClick={()=>{setChoosing(false);onChoose()}}>Existing task</button>
      </div>}
    </>}
  </section>
}
