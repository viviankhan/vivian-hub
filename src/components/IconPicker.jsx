// src/components/IconPicker.jsx
// Shared icon system used across the whole app. An "icon" value is a Material
// icon ("glyph:<id>", or "glyph:mdi:<name>" from the whole set), an image data
// URI / URL, or (from before) an emoji. Set one on a category or routine item
// (transparent PNGs stay transparent) and it renders anywhere that item
// appears via <Icon />.
import { useState, useRef, useEffect } from 'react'
import IconSearchSheet from './IconSearchSheet.jsx'
import { Glyph } from '../lib/glyphs.jsx'
import { ICONS } from '../lib/iconset.js'
import { moreIconPath, useMoreIcons } from '../lib/iconsMore.js'


export function isImageIcon(v) {
  return typeof v === 'string' && (v.startsWith('data:image') || v.startsWith('http'))
}
export function isGlyphIcon(v) {
  return typeof v === 'string' && v.startsWith('glyph:')
}

// Render an icon value. "glyph:<id>" → a filled Material icon from the curated
// set (falling back to the legacy line glyph for chrome-only ids); a data/URL
// string → an uploaded image; else emoji/plain text. Filled icons carry their
// own fill="currentColor", so we drive color via the CSS color property.
export function Icon({ value, size = 18, color, style }) {
  // "glyph:mdi:<name>" is from the whole Material set (lib/iconsMore.js),
  // fetched the first time one is shown; until then, an empty square holds its place.
  const more = typeof value === 'string' && value.startsWith('glyph:mdi:') ? value.slice(10) : null
  useMoreIcons(!!more)
  if (!value) return null
  if (more) {
    const d = moreIconPath(more)
    return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ display:'block', color: color || undefined, ...style }}>
      {d && <path fill="currentColor" d={d} />}
    </svg>
  }
  if (isGlyphIcon(value)) {
    const id = value.slice(6)
    const mdi = ICONS[id]
    if (mdi) {
      return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"
        style={{ display:'block', color: color || undefined, ...style }}
        dangerouslySetInnerHTML={{ __html: mdi.body }} />
    }
    return <Glyph id={id} size={size} color={color || 'currentColor'} style={style} />
  }
  if (isImageIcon(value)) {
    return <img src={value} alt="" style={{ width:size, height:size, objectFit:'contain', verticalAlign:'middle', display:'inline-block', ...style }} />
  }
  return <span style={{ fontSize:size, lineHeight:1, ...style }}>{value}</span>
}

// Render a status-condition icon. New picks are "glyph:<id>" (a searchable
// Material icon) or an uploaded image; legacy conditions stored a bare
// hand-drawn glyph id (e.g. "brain"), so fall back to <Glyph> for those.
export function EffectIcon({ icon, size = 16, color }) {
  if (!icon) return null
  if (isGlyphIcon(icon) || isImageIcon(icon)) return <Icon value={icon} size={size} color={color} />
  return <Glyph id={icon} size={size} color={color || 'currentColor'} />
}

// Resize/compress an uploaded image to a small PNG data URI (keeps alpha).
export function fileToIconDataUri(file, maxSize = 96) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read failed'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('decode failed'))
      img.onload = () => {
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1)
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w; canvas.height = h
        canvas.getContext('2d').drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/png'))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function useOutsideClose(open, setOpen) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open, setOpen])
  return ref
}

// A button that opens the icon sheet: Bloom's icons by group, a search across
// the whole Material set, or an uploaded image (IconSearchSheet). An emoji
// chosen before still shows until you pick something else.
export function IconPicker({ value, onChange, allowClear = false, size = 36 }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ position:'relative', flexShrink:0 }}>
      <button type="button" onClick={() => setOpen(true)} title="Icon" aria-label="Choose an icon"
        style={{ width:size, height:size, borderRadius:8, border:'1px solid var(--border)', background:'white', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', padding:0, color:'#33373F' }}>
        {value ? <Icon value={value} size={Math.round(size*0.6)} /> : <span style={{ fontSize:16, color:'var(--muted)' }}>＋</span>}
      </button>
      {open && <IconSearchSheet icon={value} onPick={onChange} onClose={() => setOpen(false)} allowClear={allowClear} />}
    </div>
  )
}
