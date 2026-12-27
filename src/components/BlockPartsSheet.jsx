// src/components/BlockPartsSheet.jsx
// The parts of one time block: the list in its order (move up or down, change
// a part's minutes, take one out), and below it what can be added — tasks on
// the day and Saved tasks. Parts sit back to back from the block's start, so
// the times shown here are the times on the timeline. See lib/blockParts.js.
import { useState } from 'react'
import { InboxTaskRow } from './InboxTasksSheet.jsx'
import { PickerRemoveBar, usePickerRemoveMode } from './PickerRemove.jsx'

const fmt = (m) => {
  if (!Number.isFinite(m)) return ''
  const h = Math.floor(((m % 1440) + 1440) % 1440 / 60), mm = ((m % 60) + 60) % 60
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
const btn = { border:'1px solid #E4DEE8', background:'white', borderRadius:9, minWidth:32, height:30, cursor:'pointer', fontSize:14, color:'var(--text)', fontFamily:'DM Sans,sans-serif' }

// A part's minutes. Typed freely and saved when you leave the box (or press
// Enter), so clearing it to type a new number doesn't save a 1 on the way.
function PartMins({ mins, name, onSave }) {
  const [v, setV] = useState(String(mins))
  const save = () => {
    const n = Math.round(Number(v))
    if (Number.isFinite(n) && n > 0 && n !== mins) onSave(n)
    else setV(String(mins))
  }
  return (
    <input type="number" inputMode="numeric" min={1} max={600} value={v} aria-label={`Minutes for ${name}`}
      onChange={e => setV(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
      style={{ width:50, height:30, border:'1px solid #E4DEE8', borderRadius:9, textAlign:'center', fontSize:13 }} />
  )
}

export default function BlockPartsSheet({ blockName = 'Block', laid = [], dayTasks = [], templates = [], categories = [], onAdd, onMove, onRemove, onMins, onDeleteTemplate = null, onClose }) {
  const last = laid.length - 1
  // Hold a Saved task below to show a × on each; × deletes it from Saved tasks.
  const removing = usePickerRemoveMode(onDeleteTemplate ? templates.length : 0)
  return (
    <div onClick={onClose}
      style={{ position:'fixed', inset:0, background:'var(--film)', zIndex:1300, display:'flex', alignItems:'flex-end', justifyContent:'center' }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label={`Parts of ${blockName}`} data-testid="block-parts-sheet"
        style={{ background:'var(--sheet)', borderRadius:'22px 22px 0 0', width:'100%', maxWidth:480, maxHeight:'85vh', overflowY:'auto', padding:'16px 16px calc(18px + env(safe-area-inset-bottom))', boxShadow:'0 -10px 44px rgba(20,40,60,.28)', fontFamily:'DM Sans,sans-serif' }}>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ flex:1, fontSize:16, fontWeight:700, color:'var(--text)' }}>{blockName}</span>
          <button type="button" onClick={onClose} style={{ ...btn, padding:'0 12px' }}>Done</button>
        </div>
        <div style={{ fontSize:12, color:'var(--muted)', margin:'4px 0 8px', lineHeight:1.45 }}>
          {laid.length
            ? `${laid.length} part${laid.length > 1 ? 's' : ''}, ${fmt(laid[0].start)} to ${fmt(laid[last].start + laid[last].dur)}.`
            : 'No parts yet. Add tasks below; they run one after another from the start of the block.'}
        </div>
        {laid.map(({ part, start, dur }, i) => (
          <div key={part.id} data-testid="block-part" style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 0', borderTop:'1px solid #F1EDF2' }}>
            <span style={{ width:62, fontSize:11.5, color:'var(--muted)', flexShrink:0 }}>{fmt(start)}</span>
            <span style={{ flex:1, minWidth:0, fontSize:14, fontWeight:600, color:'var(--text)', overflowWrap:'anywhere' }}>{part.text}</span>
            <PartMins key={part.id + ':' + dur} mins={dur} name={part.text} onSave={m => onMins(part.id, m)} />
            <span style={{ fontSize:11, color:'var(--muted)' }}>min</span>
            <button type="button" style={btn} disabled={i === 0} aria-label={`Move ${part.text} up`} onClick={() => onMove(part.id, -1)}>↑</button>
            <button type="button" style={btn} disabled={i === last} aria-label={`Move ${part.text} down`} onClick={() => onMove(part.id, 1)}>↓</button>
            <button type="button" style={{ ...btn, color:'#B4475A' }} aria-label={`Take ${part.text} out`} onClick={() => onRemove(part.id)}>✕</button>
          </div>
        ))}
        <div style={{ fontSize:13, fontWeight:700, color:'var(--text)', margin:'16px 0 2px' }}>Add a part from today</div>
        {dayTasks.length
          ? dayTasks.map(t => <InboxTaskRow key={'d' + t.id} t={t} categories={categories} onOpen={() => onAdd(t, 'day')} />)
          : <div style={{ fontSize:12, color:'var(--muted)', padding:'6px 0' }}>Nothing else on today.</div>}
        <div style={{ fontSize:13, fontWeight:700, color:'var(--text)', margin:'16px 0 2px' }}>Add a part from Saved tasks</div>
        <PickerRemoveBar mode={removing} />
        {templates.length
          ? templates.map(t => <InboxTaskRow key={'s' + t.id} t={t} categories={categories} onOpen={() => onAdd(t, 'saved')} mode={removing}
              onRemove={onDeleteTemplate ? () => onDeleteTemplate(t.id) : null} />)
          : <div style={{ fontSize:12, color:'var(--muted)', padding:'6px 0' }}>No Saved tasks yet.</div>}
      </div>
    </div>
  )
}
