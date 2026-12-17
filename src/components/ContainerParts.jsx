import { useRef, useState } from 'react'

const control = { border:'1px solid var(--border)', background:'white', borderRadius:8, minWidth:42, minHeight:42, color:'var(--text)', fontSize:13, cursor:'pointer', padding:'4px 8px' }
const item = { display:'flex', alignItems:'center', flexWrap:'wrap', justifyContent:'space-between', gap:8, padding:'8px 0', borderBottom:'1px solid var(--border)' }

export default function ContainerParts({ title, parts, dayTasks, savedTasks, notice, readOnly, repeats = false, save, onClose }) {
  const [mode, setMode] = useState('day')
  const [error, setError] = useState('')
  const [unsaved, setUnsaved] = useState(null)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const change = async (next, fromSaved = null) => {
    if (readOnly || pending.current) return
    pending.current = true
    setSaving(true)
    setError('')
    setUnsaved(null)
    try {
      const result = await save(next, fromSaved)
      if (result?.showDay) setMode('day')
      if (result) setError(result.message || result)
      if (result?.draft) setUnsaved(result.draft)
    }
    catch { setError('The layout could not be saved. Try again.') }
    finally { pending.current = false; setSaving(false) }
  }
  const move = (i, delta) => {
    const next = parts.slice()
    ;[next[i], next[i + delta]] = [next[i + delta], next[i]]
    return change(next.map(p => p.id))
  }
  const choices = mode === 'day' ? dayTasks : savedTasks
  return <div className="mind-overlay song-overlay" onClick={() => !saving && onClose()} style={{ position:'fixed', inset:0, background:'#1118', zIndex:190, display:'flex', alignItems:'end', justifyContent:'center' }}>
    <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title + ' components'} className="mind-sheet song-sheet" style={{ background:'var(--card, white)', padding:20, borderRadius:'18px 18px 0 0', width:'min(100%, 550px)', maxHeight:'min(80dvh, 720px)', overflowY:'auto', boxSizing:'border-box' }}>
      <div style={item}><h2 style={{ margin:0, fontSize:20 }}>{title} components</h2><button style={control} disabled={saving} onClick={onClose}>Done</button></div>
      <p style={{ fontSize:13, color:'var(--muted)' }}>{repeats ? 'These come back each day this block repeats.' : 'This day only.'} Tasks follow this order from the start of the block.</p>
      {notice && <p role="status">{notice}</p>}
      {readOnly && <p>The time for this block or one of its tasks has begun. Its schedule stays as it is.</p>}
      {parts.length === 0 && <p>No components yet.</p>}
      <ol style={{ paddingLeft:20 }}>
        {parts.map((p, i) => <li key={p.id} style={{ marginBottom:6 }}>
          <div style={item}>
            <span>{p.title} <small>{p.dur} min</small></span>
            {!readOnly && <span style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
              <button style={control} disabled={saving || i === 0} aria-label={'Move ' + p.title + ' up'} onClick={() => move(i, -1)}>↑</button>
              <button style={control} disabled={saving || i === parts.length - 1} aria-label={'Move ' + p.title + ' down'} onClick={() => move(i, 1)}>↓</button>
              <button style={control} disabled={saving} aria-label={'Remove ' + p.title + ' from block'} onClick={() => change(parts.filter(x => x.id !== p.id).map(x => x.id))}>Remove</button>
            </span>}
          </div>
        </li>)}
      </ol>
      {error && <p role="alert">{error}</p>}
      {unsaved?.length > 0 && <details><summary>Your unsaved order</summary><ol>{unsaved.map((title, i) => <li key={i}>{title}</li>)}</ol></details>}
      {!readOnly && <>
        <div style={{display:'flex',gap:8}}>
          <button style={control} aria-pressed={mode === 'day'} disabled={saving} onClick={() => setMode('day')}>On this day</button>
          <button style={control} aria-pressed={mode === 'saved'} disabled={saving} onClick={() => setMode('saved')}>Saved tasks</button>
        </div>
        <div aria-busy={saving}>
          {!choices.length && <p>No flexible tasks with a duration to add here.</p>}
          {choices.map(p => <div style={item} key={p.id}>
            <span>{p.title} <small>{p.dur} min</small></span>
            <button style={control} disabled={saving} aria-label={'Add ' + p.title} onClick={() => mode === 'saved' ? change(parts.map(x => x.id), p) : change([...parts.map(x => x.id), p.id])}>Add</button>
          </div>)}
        </div>
      </>}
    </div>
  </div>
}
