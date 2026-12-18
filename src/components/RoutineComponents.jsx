import { useState } from 'react'

// Inline component controls. The normal task editor owns the surrounding
// draft; Today owns the placement so every surface reads the same layout.
export default function RoutineComponents({ parts, result, notice, readOnly, saving, future, onFuture, onNext, onChange, onCreate, onChoose }) {
  const [choosing, setChoosing] = useState(false)
  const move = (i, delta) => {
    const ids = parts.map(p => p.id)
    ;[ids[i], ids[i + delta]] = [ids[i + delta], ids[i]]
    onChange(ids)
  }
  return <section className="routine-components" aria-label="Components" aria-busy={saving}>
    <h3 className="routine-editor-heading">Components</h3>
    {notice && <p role="status">{notice}</p>}
    {readOnly && <p>This block or one of its components has started. Its schedule stays as it is.</p>}
    {readOnly && onNext && <button type="button" onClick={onNext}>Open next occurrence</button>}
    {!parts.length && <p>No components yet.</p>}
    {parts.length > 0 && <ol>{parts.map((p,i) => <li key={p.id}>
      <span>{p.title} <small>{p.dur} min</small></span>
      {!readOnly && <div className="routine-component-actions">
        <button type="button" disabled={saving || i === 0} aria-label={'Move ' + p.title + ' up'} onClick={() => move(i, -1)}>↑</button>
        <button type="button" disabled={saving || i >= parts.length - 1} aria-label={'Move ' + p.title + ' down'} onClick={() => move(i, 1)}>↓</button>
        <button type="button" disabled={saving} aria-label={'Remove ' + p.title + ' from block'} onClick={() => onChange(parts.filter(x=>x.id !== p.id).map(x=>x.id))}>×</button>
      </div>}
    </li>)}</ol>}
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
