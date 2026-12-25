import { useEffect, useRef, useState } from 'react'
import { currentStorageUser } from '../lib/storage.js'
import { writeFoodPhoto, readFoodPhoto, removeFoodPhoto } from '../lib/foodPhotoCache.js'
import { FOOD_SLOTS, calorieEstimate, foodAmount, foodRecord, localFoodTime, readLocalFoodTime, suggestLabelCalories } from '../lib/foodIntake.js'

const small = { font:"600 13px/1.3 'DM Sans', sans-serif", color:'inherit', padding:'11px 14px', background:'white', border:'1px solid var(--border)', borderRadius:12 }
const field = { display:'block', width:'100%', boxSizing:'border-box', marginTop:4, padding:'10px 12px', font:"400 16px/1.3 'DM Sans', sans-serif", border:'1px solid var(--border)', borderRadius:12 }
const space = { display:'block', marginTop:10 }
const stamp = at => Number.isFinite(at) ? new Date(at).toLocaleString([], { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) : ''
const title = slot => slot.charAt(0).toUpperCase() + slot.slice(1)

function blank(slot, from) {
  if (!from) return { id: 'food-' + (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random()), food: '', slot, photoAt:null, photoSource:null, eatenLocal:'', servings:'', labelKcal:'', servingSize:'', labelConfirmed:false }
  return { ...from, food:from.foodNameMissing ? '' : from.food, eatenLocal:localFoodTime(from.eatenAt), servings:from.servings ?? '', labelKcal:from.labelKcal ?? '', labelConfirmed:from.labelSource === 'package-confirmed' }
}

export default function FoodLog({ entries = {}, initial = null, defaultSlot = 'snack', initialName = '', onSave, onRemove, onClose }) {
  const [draft, setDraft] = useState(() => { const d = blank(defaultSlot, initial); return { ...d, food:d.food || initialName } })
  const [photo, setPhoto] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [phase, setPhase] = useState('')
  const [feedback, setFeedback] = useState('')
  const [labelFeedback, setLabelFeedback] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [cacheRead, bumpCacheRead] = useState(0)
  const [photoKept, setPhotoKept] = useState(false)
  const owner = useRef(currentStorageUser()).current
  const photoAccess = { allowed: () => owner === currentStorageUser() }
  const busy = useRef(false)
  const scanToken = useRef(0)
  const life = useRef(true)
  const cameraToken = useRef(0)
  const photoToken = useRef(0)
  const stream = useRef(null)
  const video = useRef(null)
  const foodInput = useRef(null)
  const labelPhoto = useRef(null)
  const update = (key, v) => setDraft(d => ({ ...d, [key]:v }))
  const stopCamera = () => {
    cameraToken.current++
    stream.current?.getTracks().forEach(t => t.stop())
    stream.current = null
    setCameraOpen(false)
  }
  useEffect(() => { life.current = true; return () => {
    life.current = false; scanToken.current++; cameraToken.current++
    stream.current?.getTracks().forEach(t => t.stop())
  } }, [])
  useEffect(() => { if (cameraOpen && video.current && stream.current) video.current.srcObject = stream.current }, [cameraOpen])
  useEffect(() => {
    if (!draft.id || draft.photoAt == null || draft.eatenAt != null) return
    let live = true
    readFoodPhoto(owner, draft.id, draft.photoAt, photoAccess).then(data => {
      if (live && data) { setPhoto(data); setPhotoKept(true) }
    })
    return () => { live = false }
  }, [owner, draft.id, draft.photoAt, draft.eatenAt, cacheRead]) // eslint-disable-line react-hooks/exhaustive-deps

  async function take(url, photoSource, photoAt) {
    scanToken.current++
    const next = { ...draft, photoSource, photoAt }
    if (life.current) { setPhoto(url); setPhotoKept(false); setDraft(next) }
    // Quietly retain local pending bytes only after its metadata write.
    // A confirmed entry is not overwritten just because another photo is added.
    if (draft.eatenAt != null || !photoAccess.allowed()) return
    try {
      const record = foodRecord(next)
      if ((await onSave(record, draft.updatedAt)) === false) throw new Error('Write failed')
      const kept = await writeFoodPhoto(owner, record.id, photoAt, url, photoAccess)
      if (life.current) {
        setDraft(prev => prev.id === next.id && prev.photoAt === photoAt ? { ...prev, updatedAt:record.updatedAt } : prev)
        setPhotoKept(kept)
        setFeedback(kept ? 'Photo time saved. Eating is not recorded.' : 'Photo time saved. This device couldn’t keep the image for later.')
      }
    } catch (error) {
      if (life.current) setFeedback(error?.message?.includes('changed on another screen') ? error.message : 'Couldn’t save the photo time. You can save it again below.')
    }
  }

  async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) { setFeedback('Live camera is unavailable. You can still choose a photo.'); return }
    const token = ++cameraToken.current
    setPhase('camera'); setFeedback('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio:false, video:{ facingMode:{ ideal:'environment' } } })
      if (!life.current || token !== cameraToken.current) { s.getTracks().forEach(t => t.stop()); return }
      stream.current = s
      setCameraOpen(true)
    } catch { if (life.current) setFeedback('Bloom couldn’t open the camera. You can still choose a photo.') }
    finally { if (life.current) setPhase('') }
  }

  async function shutter() {
    const frame = video.current
    if (!frame?.videoWidth || !frame.videoHeight) { setFeedback('The camera is still starting.'); return }
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1440 / Math.max(frame.videoWidth, frame.videoHeight))
    canvas.width = Math.round(frame.videoWidth * scale); canvas.height = Math.round(frame.videoHeight * scale)
    const draw = canvas.getContext('2d')
    if (!draw) { setFeedback('Bloom couldn’t capture this frame.'); return }
    draw.drawImage(frame, 0, 0, canvas.width, canvas.height)
    const at = Date.now()
    stopCamera(); setFeedback(''); setPhase('photo')
    try { await take(canvas.toDataURL('image/jpeg', 0.85), 'camera', at) }
    catch { if (life.current) setFeedback('Bloom couldn’t capture this frame.') }
    finally { if (life.current) setPhase('') }
  }

  async function chooseFoodPhoto(f) {
    if (!f) return
    const token = ++photoToken.current
    const at = Date.now() // import time, not EXIF or actual capture time
    setFeedback(''); setPhase('photo')
    try {
      const { compressPhoto } = await import('../lib/photos.js')
      const url = await compressPhoto(f)
      if (token === photoToken.current) await take(url, 'import', at)
    } catch { if (life.current && token === photoToken.current) setFeedback('Bloom couldn’t read that photo.') }
    finally { if (life.current && token === photoToken.current) setPhase('') }
  }

  async function readLabel(file) {
    if (!file) return
    const token = ++scanToken.current
    setPhase('label'); setLabelFeedback('')
    try {
      const [{ readImageText }, { compressPhoto }] = await Promise.all([import('../lib/imageText.js'),import('../lib/photos.js')])
      const image = typeof file === 'string' ? file : await compressPhoto(file, { maxDim:1440, quality:0.82 })
      const value = suggestLabelCalories(await readImageText(image))
      if (!life.current || token !== scanToken.current) return
      if (value == null) { setLabelFeedback('No single clear Calories value. Type what the package says instead.'); return }
      setDraft(d => ({ ...d, labelKcal:String(value), labelConfirmed:false }))
      setLabelFeedback('Suggested from the image. Check it against the per-serving column on the package.')
    } catch { if (life.current && token === scanToken.current) setLabelFeedback('Couldn’t read the label. You can type it instead.') }
    finally { if (life.current && token === scanToken.current) setPhase('') }
  }

  function select(row) {
    setDraft(blank(defaultSlot,row)); setFeedback(''); setLabelFeedback(''); setPhoto(''); setPhotoKept(false); setConfirmDelete(false); bumpCacheRead(k => k + 1)
  }
  async function save(confirm) {
    if (busy.current || phase || cameraOpen) return
    setFeedback('')
    let record
    try { record = foodRecord({ ...draft, eatenAt:readLocalFoodTime(draft.eatenLocal) }, { confirm }) }
    catch (error) { setFeedback(error.message); return }
    busy.current = true; setPhase('save')
    try {
      if ((await onSave(record, draft.updatedAt)) === false) throw new Error('Write failed')
      let localMessage = ''
      if (confirm) {
        const removed = await removeFoodPhoto(owner, record.id, photoAccess)
        if (photoKept && !removed) localMessage = ' Local photo removal couldn’t be verified; it remains subject to the pending expiry.'
      } else if (photo && !await writeFoodPhoto(owner, record.id, record.photoAt, photo, photoAccess)) {
        localMessage = ' This device couldn’t keep the image for later.'
      }
      if (life.current) {
        setPhoto(''); setPhotoKept(false); setConfirmDelete(false); setDraft(blank(defaultSlot)); setLabelFeedback('')
        setFeedback((confirm ? 'Food saved as eaten.' : 'Photo time saved. Eating is not recorded.') + localMessage)
      }
    } catch (error) { if (life.current) setFeedback(error?.message?.includes('changed on another screen') ? error.message : 'Couldn’t save. Your draft is still here; try again.') }
    finally { busy.current = false; if (life.current) setPhase('') }
  }
  async function removeEntry() {
    if (busy.current || phase || !entries[draft.id] || !onRemove) return
    busy.current = true; setPhase('save')
    try {
      if ((await onRemove(draft.id, draft.updatedAt)) === false) throw new Error('Write failed')
      const removed = await removeFoodPhoto(owner, draft.id, photoAccess)
      if (life.current) {
        select(null)
        const message = draft.eatenAt == null ? 'Pending photo note removed.' : 'Food entry removed.'
        setFeedback(photoKept && !removed ? message + ' Local photo removal couldn’t be verified.' : message)
      }
    } catch (error) {
      if (life.current) setFeedback(error?.message?.includes('changed on another screen') ? error.message : 'Couldn’t remove this food entry. Try again.')
    } finally { busy.current = false; if (life.current) setPhase('') }
  }
  async function removePhoto() {
    if (phase) return
    setPhase('photo')
    const removed = !photoKept || await removeFoodPhoto(owner, draft.id, photoAccess)
    if (life.current) {
      setPhase('')
      if (!removed) { setFeedback('Couldn’t remove the local photo. Try again.'); return }
      setPhoto(''); setPhotoKept(false)
      setFeedback('Photo removed. The timestamp stays in this food entry.')
    }
  }
  const estimate = calorieEstimate({ ...draft, eatenAt:readLocalFoodTime(draft.eatenLocal), servings:foodAmount(draft.servings), labelKcal:foodAmount(draft.labelKcal), labelSource:draft.labelConfirmed ? 'package-confirmed' : null })
  const records = Object.values(entries).filter(r => r?.id && r.food).sort((a,b) => (b.eatenAt ?? b.photoAt) - (a.eatenAt ?? a.photoAt)).slice(0,12)
  return <div className="mind-scrim">
    <div className="mind-sheet" role="dialog" aria-label="Food log" style={{ maxHeight:'88dvh', overflowY:'auto', fontSize:14, lineHeight:1.5 }}>
      <div className="mind-kicker">Meals</div><div className="mind-title">{initial?.id === draft.id && draft.eatenAt == null ? (initial.foodNameMissing ? 'What did you eat?' : `Did you eat ${initial.food}?`) : 'Food log'}</div>
      <p className="mind-sub">Add what you ate and when. A photo on its own doesn’t count as eating.</p>
      <details style={space}><summary>Add a food photo</summary><div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:6 }}>
        <button type="button" style={small} disabled={!!phase || cameraOpen} onClick={openCamera}>Open food camera</button>
        <button type="button" style={small} disabled={!!phase || cameraOpen} onClick={() => foodInput.current?.click()}>Choose food photo</button>
        <input type="file" hidden aria-label="Food image file" ref={foodInput} accept="image/*" onChange={e => { const f=e.target.files?.[0]; e.target.value=''; chooseFoodPhoto(f) }} />
      </div>
      {cameraOpen && <div style={space}><video muted autoPlay playsInline ref={video} style={{ maxWidth:'100%' }} />
        <button type="button" style={small} onClick={shutter}>Take photo</button>{' '}
        <button type="button" style={small} onClick={stopCamera}>Close camera</button></div>}
      {photo && <div style={space}>
        <img src={photo} alt="Food photo preview" style={{ maxWidth:120, maxHeight:120 }} />{' '}
        <button type="button" style={small} disabled={!!phase} onClick={removePhoto}>Remove photo from this device</button>
      </div>}
      {draft.photoAt && <p className="mind-sub">{draft.photoSource === 'camera' ? 'Photo taken' : 'Photo added'} {stamp(draft.photoAt)}. {photoKept ? 'The pending image stays only on this device for up to seven days, or until the entry is confirmed or removed.' : photo ? 'The preview isn’t uploaded.' : 'The image isn’t available on this device.'}</p>}</details>
      <fieldset disabled={!!phase || cameraOpen} style={{ padding:0, border:0, margin:0 }}>
        <label style={space}>Food <input style={field} value={draft.food} maxLength={100} placeholder="e.g. Greek yogurt" onChange={e=>update('food',e.target.value)} /></label>
        <label style={space}>Meal type <select style={field} value={draft.slot} onChange={e=>update('slot',e.target.value)}>{FOOD_SLOTS.map(s => <option key={s} value={s}>{title(s)}</option>)}</select></label>
        <label style={space}>When eaten <input type="datetime-local" style={field} value={draft.eatenLocal} max={localFoodTime(Date.now())} onChange={e=>update('eatenLocal',e.target.value)} /></label>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginTop:6 }}><button type="button" style={small} onClick={() => update('eatenLocal',localFoodTime(Date.now()))}>Now</button>
          {draft.photoSource === 'camera' && <button type="button" style={small} onClick={() => update('eatenLocal',localFoodTime(draft.photoAt))}>At photo time</button>}</div>
        <details style={space}>
          <summary>Amount and package label (optional)</summary>
          <label style={space}>Label servings eaten <input style={field} inputMode="decimal" placeholder="e.g. 0.5" value={draft.servings} onChange={e=>update('servings',e.target.value)} /></label>
          <label style={space}>Calories per serving <input style={field} inputMode="numeric" value={draft.labelKcal} onChange={e=>setDraft(d=>({ ...d,labelKcal:e.target.value,labelConfirmed:false }))} /></label>
          <label style={space}>Serving size on the label <input style={field} value={draft.servingSize} placeholder="e.g. 170 g" onChange={e=>update('servingSize',e.target.value)} /></label>
          <div style={space}><button type="button" style={small} onClick={()=>labelPhoto.current?.click()}>{phase === 'label' ? 'Reading label…' : 'Read a label photo'}</button>
            <input type="file" hidden aria-label="Package label photo" accept="image/*" ref={labelPhoto} onChange={e => { const f=e.target.files?.[0]; e.target.value=''; readLabel(f) }} /></div>
          {photo && <button type="button" style={small} onClick={() => readLabel(photo)}>Read label from this photo</button>}
          {labelFeedback && <p role="status">{labelFeedback}</p>}
          <label style={space}><input type="checkbox" checked={draft.labelConfirmed} onChange={e=>update('labelConfirmed',e.target.checked)} /> I checked the package’s calories per serving</label>
          <p className="mind-sub">{estimate == null ? 'Unknown if the portion or checked label is missing.' : `About ${estimate} kcal (package label × servings).`}</p>
        </details>
        <button type="button" className="rail-log" onClick={() => save(true)}>Save eaten food</button>
        {draft.photoAt != null && draft.eatenAt == null && <div style={{ display:'flex',gap:6,flexWrap:'wrap' }}>
          <button type="button" style={small} onClick={() => save(false)}>Save photo note without confirming</button>
        </div>}
        {entries[draft.id] && (confirmDelete ? <div style={{ ...space,display:'flex',gap:6,flexWrap:'wrap' }}>
          <button type="button" style={small} onClick={removeEntry}>Confirm removal</button>
          <button type="button" style={small} onClick={() => setConfirmDelete(false)}>Cancel</button>
        </div> : <button type="button" style={small} onClick={() => setConfirmDelete(true)}>{draft.eatenAt == null ? 'Remove pending photo note' : 'Remove food entry'}</button>)}
      </fieldset>
      {feedback && <p role="status">{feedback}</p>}
      {records.length > 0 && <details style={space}>
        <summary>Recent food entries</summary>
        {records.map(r => <button key={r.id} type="button" disabled={!!phase || cameraOpen} style={{ ...small, ...space, textAlign:'left', width:'100%' }} onClick={()=>select(r)}>
          {r.food} · {title(r.slot)} · {r.eatenAt != null ? `Eaten ${stamp(r.eatenAt)}` : `Photo ${stamp(r.photoAt)} · not confirmed`}{r.eatenAt != null ? ` · ${calorieEstimate(r) == null ? 'Calories unknown' : 'About ' + calorieEstimate(r) + ' kcal'}` : ''}
        </button>)}
      </details>}
      <button type="button" className="mind-link" style={space} disabled={phase === 'save'} onClick={onClose}>Close</button>
    </div>
  </div>
}
