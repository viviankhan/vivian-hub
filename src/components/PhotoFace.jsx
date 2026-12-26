// A photo shown as a round icon, and the sheet that moves it (lib/photoFace.js).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadPhoto, peekPhoto } from '../lib/photos.js'
import { CLOSEST, bestCrop, cropAround, fitCrop, readPhotoIcon, squareOf } from '../lib/photoFace.js'
import './photoFace.css'

const opened = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Not a photo')); i.src = src })
function autoCrop(img, box) {
  const around = cropAround(box, img.width, img.height)
  if (around) return around
  const k = 48 / Math.max(img.width, img.height), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k))
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(img, 0, 0, w, h)
  return fitCrop(bestCrop(x.getImageData(0, 0, w, h).data, w, h), img.width, img.height)
}
// The part of a photo that goes in the circle, as a small picture of its own.
// → { data, crop }. box: where the food is, if the photo reader said.
export async function cutFace(src, crop = null, box = null) {
  const img = await opened(src), at = crop ? fitCrop(crop, img.width, img.height) : autoCrop(img, box), q = squareOf(at, img.width, img.height)
  const c = Object.assign(document.createElement('canvas'), { width: 144, height: 144 })
  c.getContext('2d').drawImage(img, q.x, q.y, q.s, q.s, 0, 0, 144, 144)
  return { data: c.toDataURL('image/jpeg', .8), crop: at }
}

const cut = new Map()   // icon → its small picture, for as long as Bloom is open
export function PhotoFace({ value, size = 24, fallback = null, style }) {
  const [src, setSrc] = useState(() => cut.get(value) || '')
  useEffect(() => {
    let on = true
    const want = readPhotoIcon(value)
    setSrc(cut.get(value) || '')
    // Gone since: what was kept for it goes too.
    if (want && peekPhoto(want.id) === null) { cut.delete(value); setSrc(''); return }
    if (want && !cut.has(value)) loadPhoto(want.id).then(async data => {
      if (!data) return
      const face = (await cutFace(data, want.crop)).data
      cut.set(value, face); if (on) setSrc(face)
    }).catch(() => {})
    return () => { on = false }
  }, [value])
  if (!src) return fallback
  return <img src={src} alt="" data-photo-face="" style={{ display: 'block', width: size, height: size, borderRadius: '50%', objectFit: 'cover', ...style }} />
}

// Drag to move, pinch or slide to zoom. src: the whole photo. onDone(crop).
const VIEW = 220
export function MovePhoto({ src, crop = null, onDone, onClose }) {
  const [img, setImg] = useState(null), [at, setAt] = useState(crop), [bad, setBad] = useState(false)
  const box = useRef(null), slider = useRef(null), fingers = useRef(new Map())
  useEffect(() => {
    let on = true
    opened(src).then(i => { if (on) { setImg(i); setAt(crop ? fitCrop(crop, i.width, i.height) : autoCrop(i)) } }).catch(() => { if (on) setBad(true) })
    return () => { on = false }
  }, [src])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (img) slider.current?.focus({ preventScroll: true }) }, [img])
  useEffect(() => {
    const back = document.activeElement
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onClose() }
      if (e.key !== 'Tab') return
      e.stopImmediatePropagation()
      const all = [...box.current.querySelectorAll('button, input')], end = e.shiftKey ? all[0] : all[all.length - 1]
      if (document.activeElement === end || !box.current.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus() }
    }
    window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('keydown', key, true); back?.isConnected && back.focus?.({ preventScroll: true }) }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const move = fn => setAt(v => fitCrop(fn(v), img.width, img.height))
  const px = at && img ? VIEW / (at.z * Math.min(img.width, img.height)) : 1   // screen pixels to one of the photo's
  const slide = (dx, dy) => move(v => { const k = VIEW / (v.z * Math.min(img.width, img.height)); return { ...v, x: v.x - dx / k / img.width, y: v.y - dy / k / img.height } })
  const down = e => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, [e.clientX, e.clientY]) }
  const drag = e => {
    const f = fingers.current, was = f.get(e.pointerId)
    if (!was || !img) return
    const other = [...f].find(([id]) => id !== e.pointerId)?.[1], now = [e.clientX, e.clientY]
    f.set(e.pointerId, now)
    if (other) {
      const apart = p => Math.max(1, Math.hypot(p[0] - other[0], p[1] - other[1])), k = apart(was) / apart(now)
      move(v => ({ ...v, z: v.z * k }))
      slide((now[0] - was[0]) / 2, (now[1] - was[1]) / 2)
    } else slide(now[0] - was[0], now[1] - was[1])
  }
  const up = e => fingers.current.delete(e.pointerId)
  return createPortal(<div className="face-scrim" onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose() }} onPointerDown={e => e.stopPropagation()}>
    <div ref={box} className="face-sheet" role="dialog" aria-modal="true" aria-label="Move photo">
      <div className="face-head"><b>Move photo</b><button type="button" aria-label="Close" onClick={onClose}>×</button></div>
      <div className="face-view" data-testid="face-view" style={{ width: VIEW, height: VIEW }} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up}>
        {img && at && <img src={src} alt="" draggable={false} style={{ width: img.width * px, height: img.height * px, left: VIEW / 2 - at.x * img.width * px, top: VIEW / 2 - at.y * img.height * px }} />}
      </div>
      <p>{bad ? 'That photo didn’t open.' : 'Drag to move. Pinch to zoom.'}</p>
      <input ref={slider} type="range" aria-label="Zoom" min="0" max="1" step="0.01" disabled={!img} value={at ? (1 - at.z) / (1 - CLOSEST) : 0} onChange={e => { const n = +e.target.value; move(v => ({ ...v, z: 1 - n * (1 - CLOSEST) })) }} />
      <button type="button" className="face-done" disabled={!img} onClick={() => onDone(at)}>Done</button>
    </div>
  </div>, document.body)
}

// The same, for a photo kept by its id.
export function MovePhotoIcon({ value, onDone, onClose }) {
  const want = readPhotoIcon(value), [src, setSrc] = useState(() => peekPhoto(want?.id) || '')
  useEffect(() => { let on = true; loadPhoto(want?.id).then(d => { if (on) d ? setSrc(d) : onClose() }); return () => { on = false } }, [want?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  return src ? <MovePhoto src={src} crop={want.crop} onDone={onDone} onClose={onClose} /> : null
}
