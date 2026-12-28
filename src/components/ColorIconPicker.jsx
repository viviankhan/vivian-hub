// src/components/ColorIconPicker.jsx
// The one icon picker, for tasks, food, conditions and the done icon.
// A Structured-style "Color & Icon" bottom sheet. Pick a per-task color from a
// swatch row (or the native wheel), then pick a monochrome line icon from a
// searchable, grouped grid — or upload your own image. The chosen icon is
// stored on the task ("glyph:<id>") and renders white on the timeline pill,
// on the detail header, and on the Commitments card.
import SheetHead from './SheetHead.jsx'
import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { isImageIcon, fileToTaskIcon, Icon, InlineIcon } from './IconPicker.jsx'
import { isPhotoIcon, photoIcon, readPhotoIcon } from '../lib/photoFace.js'
import { MovePhotoIcon } from './PhotoFace.jsx'
import { iconColorOn } from '../lib/glyphs.jsx'
import { ICON_GROUPS, ICON_ALL } from '../lib/iconset.js'
import ColorSwatchRow, { TASK_COLORS } from './ColorSwatchRow.jsx'

// Re-exported for back-compat with anything importing it from here.
export { TASK_COLORS }

const GLYPH_DARK = '#33373F'  // icon color on a light chip

// onColor: left out only where there's no color to give (the done icon), and then
// a tap on an icon is the whole answer, so it closes.
// first: the group to start with. onAuto: go back to what Bloom picks.
// over: drawn above everything, for a sheet that would cut it off.
export default function ColorIconPicker({ removable = true, color, icon, onColor = null, onIcon, onClose, first = '', upload = true, onAuto = null, autoLabel = 'Let Bloom pick', over = false }) {
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [moving, setMoving] = useState(false)
  const fileRef = useRef(null)
  const selColor = color || 'var(--teal)', selInk = color ? iconColorOn(color) : 'var(--on-accent)'
  const title = onColor ? 'Color & icon' : 'Choose an icon'
  const groups = first ? [...ICON_GROUPS].sort((a, b) => (b[0] === first) - (a[0] === first)) : ICON_GROUPS
  const grid = { display:'grid', gridTemplateColumns:'repeat(auto-fill, 52px)', justifyContent:'space-between', gap:10 }

  const term = q.trim().toLowerCase()
  const words = term ? term.split(/\s+/) : []
  const matches = (hay) => words.every(w => hay.includes(w))
  // Filled Material icons (Structured's style) — search across each icon's
  // name, keywords and group.
  const glyphResults = term ? ICON_ALL.filter(it =>
    matches(`${it.id.toLowerCase()} ${it.k} ${it.group.toLowerCase()}`)).map(it => it.id) : null

  const onFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('image/')) { setErr('Please pick an image file.'); return }
    try { onIcon(await fileToTaskIcon(f)); setErr('') }
    catch { setErr('Could not read that image.') }
  }

  const IconBtn = ({ id }) => {
    const on = icon === 'glyph:' + id
    return (
      <button onClick={() => { onIcon('glyph:' + id); if (!onColor) onClose() }} title={id}
        style={{ width:52, height:52, borderRadius:'50%', border:'none', cursor:'pointer', flexShrink:0,
          display:'flex', alignItems:'center', justifyContent:'center',
          background: on ? selColor : 'var(--glass)', transition:'background .15s' }}>
        <Icon value={'glyph:' + id} size={26} color={on ? selInk : GLYPH_DARK} />
      </button>
    )
  }
  const sheet = (
    <div className="mind-scrim" onClick={e => { e.stopPropagation(); onClose() }} style={{ zIndex: over ? 1200 : 700 }}>
      {/* Fixed height so searching (fewer results) doesn't shrink the sheet. */}
      <div className="mind-sheet" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}
        style={{ height:'86dvh', padding:0, overflow:'hidden', display:'flex', flexDirection:'column' }}>

        {/* Header */}
        <div style={{ padding:'18px 18px 0', flexShrink:0 }}><SheetHead title={title} onClose={onClose} closeLabel="Done" /></div>

        {/* Color swatches — your own roster (✕ to delete any) plus the custom
            wheel + "+" to add a new one. No built-in defaults. */}
        {onColor && <div style={{ padding:'2px 18px 10px', flexShrink:0 }}>
          <ColorSwatchRow value={color} onChange={onColor} size={32} />
        </div>}

        {/* Search */}
        <div style={{ padding:'0 18px 12px', flexShrink:0 }}>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search icons"
            autoCapitalize="none" autoCorrect="off" spellCheck={false}
            style={{ width:'100%', fontSize:14, padding:'10px 14px', borderRadius:20, border:'1px solid var(--glass-edge)', background:'var(--glass)', fontFamily:'DM Sans,sans-serif', outline:'none', boxSizing:'border-box', color:'var(--text)' }} />
        </div>

        {onAuto && <button type="button" onClick={() => { onAuto(); onClose() }}
          style={{ alignSelf:'flex-start', flexShrink:0, minHeight:44, margin:'-8px 18px 0', padding:'0 2px', border:'none', background:'none', color:'var(--forest)', cursor:'pointer', font:"600 14px/1.2 'DM Sans', sans-serif" }}>{autoLabel}</button>}

        {/* Grid — fixed-flex so the sheet keeps a constant height whether the
            full list or a short search result is showing (no jarring shrink). */}
        <div style={{ flex:1, minHeight:0, overflowY:'auto', padding:'2px 18px calc(16px + env(safe-area-inset-bottom))' }}>
          {/* Your own picture, above the icons so it's found without scrolling past them. */}
          {(upload || (icon && removable)) && <div style={{ display:'flex', gap:8, marginBottom:6 }}>
            {upload && <button onClick={() => fileRef.current?.click()}
              style={{ flex:1, fontSize:12, padding:'10px', borderRadius:999, border:'1px solid var(--glass-edge)', background:'var(--glass)', color:'var(--text)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
              <InlineIcon id="upload" /> Upload image
            </button>}
            {icon && removable && (
              <button onClick={() => onIcon('')}
                style={{ fontSize:12, padding:'10px 16px', borderRadius:999, border:'1px solid var(--glass-edge)', background:'var(--glass)', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
                Remove icon
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
          </div>}
          {isPhotoIcon(icon) && <button type="button" className="face-move" onClick={() => setMoving(true)}><Icon value={icon} size={34} /> Move photo</button>}
          {isImageIcon(icon) && <div style={{ fontSize:11, color:'var(--muted)', marginTop:8 }}>Custom image in use.</div>}
          {err && <div style={{ fontSize:11, color:'#EF4444', marginTop:8 }}>{err}</div>}
          {term ? (
            glyphResults.length ? (
              <div style={{ ...grid, paddingTop:6 }}>
                {glyphResults.map(id => <IconBtn key={id} id={id} />)}
              </div>
            ) : (
              <div style={{ fontSize:13, color:'var(--muted)', padding:'20px 0', textAlign:'center' }}>No icons match “{q}”.</div>
            )
          ) : (
            groups.map(([group, items]) => (
              <div key={group} style={{ marginBottom:16 }}>
                <div style={{ fontSize:11, color:'var(--muted)', fontWeight:700, letterSpacing:.6, textTransform:'uppercase', margin:'10px 0 8px' }}>{group}</div>
                <div style={grid}>
                  {items.map(([id]) => <IconBtn key={id} id={id} />)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      {moving && <MovePhotoIcon value={icon} onClose={() => setMoving(false)} onDone={crop => { onIcon(photoIcon(readPhotoIcon(icon).id, crop)); setMoving(false) }} />}
    </div>
  )
  return over ? createPortal(sheet, document.body) : sheet
}
