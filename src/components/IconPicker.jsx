// src/components/IconPicker.jsx
// Shared icon system used across the whole app. An "icon" value is either a
// unicode emoji ("💧") or an image data URI / URL. Set an emoji or upload an
// image (transparent PNGs stay transparent, Discord-style) once on a category
// or routine item, and it renders anywhere that item appears via <Icon />.
import { useState, useRef, useEffect } from 'react'
import { Glyph } from '../lib/glyphs.jsx'
import { ICONS } from '../lib/iconset.js'
import { emojiGlyphId } from '../lib/emojiGlyph.js'
import { isPhotoIcon, photoIcon } from '../lib/photoFace.js'
import { compressPhoto, savePhoto } from '../lib/photos.js'
import { PhotoFace } from './PhotoFace.jsx'

// Quick picks, drawn in Bloom's own icon style.
const QUICK_ICONS = ['sun','moon','droplet','coffee','run','meditation','book','pencil','capsule','toothbrush','bath','utensils','noPhone','piano','sleepZ','sparkles','microscope','briefcase','target','heart','star','flame','pushpin','palette',
  // Science & lab
  'dna','microbe','petri','testtube','flaskRound','labcoat','goggles','roundglasses','syringe','bloodDrop','thermometer','brain','atom','telescope'].map(id => 'glyph:' + id)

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
  if (!value) return null
  // A photo, as a circle. Until it's there, or if it's gone, a camera.
  if (isPhotoIcon(value)) return <PhotoFace value={value} size={size} style={style} fallback={<Icon value="glyph:camera" size={Math.min(size, 24)} color={color} />} />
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
  // A plain emoji from older data shows as the Bloom icon that means the same thing.
  const mapped = emojiGlyphId(value)
  if (mapped && ICONS[mapped]) return <Icon value={'glyph:' + mapped} size={size} color={color} style={style} />
  return <span style={{ fontSize:size, lineHeight:1, ...style }}>{value}</span>
}

// A Bloom icon that sits inside a line of text, sized to the text around it.
export function InlineIcon({ id, size = '1.05em', color, style }) {
  const mdi = ICONS[id]
  if (!mdi) return null
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"
    style={{ display:'inline-block', verticalAlign:'-0.15em', flexShrink:0, color: color || undefined, ...style }}
    dangerouslySetInnerHTML={{ __html: mdi.body }} />
}

// Render a status-condition icon. New picks are "glyph:<id>" (a searchable
// Material icon) or an uploaded image; legacy conditions stored a bare
// hand-drawn glyph id (e.g. "brain"), so fall back to <Glyph> for those.
export function EffectIcon({ icon, size = 16, color }) {
  if (!icon) return null
  if (isGlyphIcon(icon) || isImageIcon(icon) || isPhotoIcon(icon)) return <Icon value={icon} size={size} color={color} />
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

// A picture picked for a task. A drawing with a see-through ground stays as it
// is; anything else is a photo, kept whole so it can be moved in its circle.
export async function fileToTaskIcon(file) {
  if (/png|webp|gif|svg/.test(file.type)) {
    const uri = await fileToIconDataUri(file), img = new Image()
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = uri })
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), x = c.getContext('2d')
    x.drawImage(img, 0, 0)
    const d = x.getImageData(0, 0, c.width, c.height).data
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return uri
  }
  return photoIcon(savePhoto(await compressPhoto(file)))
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

// A button that opens a popover to pick an emoji, type one, or upload an image.
export function IconPicker({ value, onChange, allowClear = false, size = 36 }) {
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')
  const ref = useOutsideClose(open, setOpen)
  const fileRef = useRef(null)

  const onFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('image/')) { setErr('Please pick an image file.'); return }
    if (f.size > 2 * 1024 * 1024) { setErr('Image too large (max 2 MB).'); return }
    try { const uri = await fileToIconDataUri(f); onChange(uri); setErr(''); setOpen(false) }
    catch { setErr('Could not read that image.') }
  }

  return (
    <div ref={ref} style={{ position:'relative', flexShrink:0 }}>
      <button onClick={() => setOpen(o => !o)} title="Icon"
        style={{ width:size, height:size, borderRadius:8, border:'1px solid var(--border)', background:'white', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', padding:0 }}>
        {value ? <Icon value={value} size={Math.round(size*0.6)} /> : <span style={{ fontSize:16, color:'var(--muted)' }}>＋</span>}
      </button>
      {open && (
        <div style={{ position:'absolute', top:'112%', left:0, background:'white', border:'1px solid var(--border)', borderRadius:10, padding:10, boxShadow:'0 8px 24px rgba(0,0,0,.14)', zIndex:70, width:224 }}>
          <div style={{ fontSize:10, color:'var(--muted)', marginBottom:6 }}>Pick an icon, type an emoji, or upload an image.</div>
          <div style={{ display:'flex', flexWrap:'wrap', gap:4, marginBottom:8 }}>
            {QUICK_ICONS.map(e => (
              <button key={e} onClick={() => { onChange(e); setOpen(false) }}
                style={{ background:'none', border:'none', cursor:'pointer', padding:4, borderRadius:4, color:'var(--text)' }}><Icon value={e} size={18} /></button>
            ))}
          </div>
          <input value={isImageIcon(value) ? '' : (value || '')} onChange={e => onChange(e.target.value)}
            maxLength={8} placeholder={isImageIcon(value) ? 'Image uploaded' : 'Type / paste emoji'}
            style={{ width:'100%', fontSize:14, padding:'6px 8px', borderRadius:8, border:'1px solid var(--border)', boxSizing:'border-box', marginBottom:8, fontFamily:'DM Sans,sans-serif', color:'var(--text)' }} />
          <button onClick={() => fileRef.current?.click()}
            style={{ width:'100%', fontSize:12, padding:'8px', borderRadius:8, border:'1px solid var(--border)', background:'var(--cream)', color:'var(--text)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
            <InlineIcon id="upload" /> Upload image
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
          {err && <div style={{ fontSize:11, color:'#EF4444', marginTop:6 }}>{err}</div>}
          {allowClear && value && (
            <button onClick={() => { onChange(''); setOpen(false) }}
              style={{ width:'100%', marginTop:6, fontSize:11, background:'none', border:'none', color:'var(--muted)', cursor:'pointer', textDecoration:'underline' }}>
              Remove icon
            </button>
          )}
        </div>
      )}
    </div>
  )
}
