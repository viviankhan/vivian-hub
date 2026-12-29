// The blob's photo button: photos of what you're wearing, food, or anything else.
// Vivian (2026-12-26): "I should be able to ... upload pics of what I'm wearing or
// food or whatever. Like I got dressed at 1:15 today I want bloom to record that".
// Bloom works out which it is and when it was taken, logs it there, and says so on
// a small card with Edit and × (PhotoCard in FoodPhoto.jsx):
//   clothes → that day's outfit and your wardrobe (lib/looks.js, lib/wardrobe.js)
//   food    → the food log, the same way as any food photo (FoodPhoto.jsx)
//   else    → the thought journal, as a picture
// All of them are on the timeline, and tapping one there opens it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { clothesAiOn, foodAiReady, openFoodPhoto, setClothesAi, setFoodAi, sortPhoto } from '../lib/foodPhoto.js'
import { addLook, byTime, changeLook, putLook, removeLook, sameClothes, shotAt } from '../lib/looks.js'
import { piecesOf, takeIn } from '../lib/wardrobe.js'
import { addJournalEntry, changeJournalEntry, deleteJournalEntry, loadLifelog, snapshot } from '../lib/lifelog.js'
import { deletePhotos, loadPhotos, savePhoto } from '../lib/photos.js'
import { dayKeyOf } from '../lib/sleep.js'
import { currentStorageUser } from '../lib/storage.js'
import SheetHead from './SheetHead.jsx'
import { FOOD_AI_LINE, PhotoCard, whenWords } from './FoodPhoto.jsx'
import { Garment } from './Clothes.jsx'
import { Closet, PieceEditor } from './Wardrobe.jsx'
import { PhotoLightbox } from './PhotoAttach.jsx'
import { useLifelogVersion } from './DayNote.jsx'
import { InlineIcon } from './IconPicker.jsx'
import TimeField from './TimeField.jsx'
import './photoLog.css'

const hhmm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const noteOf = (group) => group.shots.find(s => s.note)?.note || ''   // what was written about it before it was filed as something else
const tagOf = (group) => { const s = group.shots.find(s => s.name || s.on != null); return s ? { ...(s.name ? { name: s.name } : {}), ...(s.on != null ? { on: s.on } : {}) } : {} }   // its name, and the task it's on
// The task it's on is what it was for. Clothes on none are only when they were: Vivian (2026-12-28), of "Got dressed" over
// ones laid out for the next day: they "don't need to be labeled by hand, or labeled at all really".
const nameOf = (x) => x?.name || (x?.kind === 'look' && x.at ? whenWords(x.at) : 'Photo')
const newId = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const WHAT = [['clothes', 'Clothes', 'dress'], ['food', 'Food', 'utensils'], ['other', 'Other', 'camera']]

// The phone's own menu offers the camera and the library. Runs inside the tap itself.
function pickPhotos(onFiles) {
  document.getElementById('photo-log-input')?.remove()
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, id: 'photo-log-input', hidden: true })
  input.setAttribute('aria-label', 'Photos')
  input.onchange = () => { const f = [...(input.files || [])]; input.remove(); if (f.length) onFiles(f) }
  document.body.appendChild(input)
  input.click()
}

// food: a ref to (file, dayAt) → logs one food photo. feels(date) → { lo, hi } outside.
export function usePhotoLog({ mind, saveMind, closet, today, food, feels }) {
  const [view, setView] = useState(null)   // { step: 'consent' | 'reading' | 'which' | 'card' | 'problem', ... }
  const [shown, setShown] = useState(null)   // { kind: 'look' | 'photo', id } opened from the timeline
  const now_ = useRef(null), run = useRef(0), came = useRef(new Map()),   // came: id → what it was logged from, while Bloom is open
    v = useLifelogVersion()
  now_.current = { mind, today }
  useEffect(() => { loadLifelog().catch(() => {}) }, [])

  const wear = (group) => {
    const { mind } = now_.current, date = dayKeyOf(group.at), was = mind.outfits?.[date], pics = group.shots.map(s => savePhoto(s.image))
    const { add, wear: items } = takeIn(sameClothes(group.shots.map(s => s.clothes || [])), mind.wardrobe)
    const { outfit, id } = addLook(was, { id: newId(), at: group.at, items, pics, note: noteOf(group), ...tagOf(group) })
    const next = { ...feels(date), ...outfit, at: Date.now() }
    now_.current = { ...now_.current, mind: { ...mind, outfits: { ...mind.outfits, [date]: next }, wardrobe: { ...mind.wardrobe, ...add } } }
    saveMind(m => ({ ...m, outfits: { ...(m.outfits || {}), [date]: next }, wardrobe: { ...(m.wardrobe || {}), ...add } }))
    came.current.set(id, { shots: group.shots, pieces: [...(came.current.get(id)?.pieces || []), ...Object.keys(add)] })
    return { kind: 'look', id, image: group.shots[0].image, undo: () => {
      saveMind(m => {
        const { [date]: _, ...rest } = m.outfits || {}
        return { ...m, outfits: was ? { ...rest, [date]: was } : rest, wardrobe: Object.fromEntries(Object.entries(m.wardrobe || {}).filter(([k]) => !add[k])) }
      })
      deletePhotos(pics)
    } }
  }
  const keep = async (group) => {
    const pics = group.shots.map(s => savePhoto(s.image)), entry = await addJournalEntry({ text: noteOf(group), photos: pics, at: group.at, via: 'photo' })
    if (Object.keys(tagOf(group)).length) await changeJournalEntry(entry.id, tagOf(group))
    came.current.set(entry.id, { shots: group.shots, pieces: [] })
    return { kind: 'photo', id: entry.id, image: group.shots[0].image, undo: () => { deleteJournalEntry(entry.id).catch(() => {}); deletePhotos(pics) } }
  }
  // Every photo here has been told apart.
  const settle = async (shots, unsure = []) => {
    const of = (what) => shots.filter(s => s.what === what), done = []
    try {
      for (const g of byTime(of('clothes'))) done.push(wear(g))
      for (const g of byTime(of('other'), 5 * 60000)) done.push(await keep(g))
    } catch { for (const d of done) d.undo(); setView({ step: 'problem' }); return false }
    const card = done.length ? { step: 'card', done } : null
    setView(unsure.length ? { step: 'which', shots: unsure, then: card } : card)
    for (const s of of('food')) await food.current?.(s.file, s.day && s.day !== now_.current.today ? s.at : null, { at: s.moved ? s.at : null, onKept: s.onKept, note: s.note })
    return true
  }
  const read = async (shots) => {
    const mine = ++run.current, owner = currentStorageUser(), out = []
    setView({ step: 'reading', image: shots[0].image, n: shots.length })
    for (let i = 0; i < shots.length; i += 4) out.push(...await Promise.all(shots.slice(i, i + 4).map(async s => ({ ...s, ...(await sortPhoto(s.image, owner)) }))))
    if (mine !== run.current || owner !== currentStorageUser()) return
    settle(out.filter(s => s.what), out.filter(s => !s.what))
  }
  const start = async (files, day) => {
    const mine = ++run.current, shots = []
    setView({ step: 'reading', n: files.length })
    for (const file of files) try { const p = await openFoodPhoto(file); shots.push({ file, day, image: p.image, at: shotAt(p.facts.takenAt, day, now_.current.today) }) } catch { /* not a photo it can open */ }
    if (mine !== run.current) return
    if (!shots.length) { setView({ step: 'problem' }); return }
    const ready = await foodAiReady()
    if (mine !== run.current) return
    if (!ready) setView({ step: 'which', shots }); else if (clothesAiOn(currentStorageUser())) read(shots); else setView({ step: 'consent', shots })
  }
  const close = () => { run.current++; setView(null) }

  // Where each one is on the timeline.
  const looks = useMemo(() => Object.entries(mind?.outfits || {}).flatMap(([date, o]) => (o.looks || []).map(l => ({ ...l, date, kind: 'look' }))), [mind?.outfits])
  const photos = useMemo(() => snapshot().journal.filter(j => j.via === 'photo' && j.photos?.length).map(j => ({ id: j.id, at: Date.parse(j.at), pics: j.photos, note: j.text || '', name: j.name || '', on: j.on, kind: 'photo' })), [v])   // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => [...looks, ...photos], [looks, photos])
  const pics = useMemo(() => all.map(x => ({ id: x.id, kind: x.kind, at: x.at, pic: x.pics[0] || '', note: x.note || '', icon: x.kind === 'look' ? 'glyph:dress' : 'glyph:camera', name: nameOf(x), on: x.on, wear: x.kind === 'look' ? piecesOf(x.items, mind?.wardrobe || {}) : [], say: [x.name || (x.kind === 'look' ? 'Clothes' : 'Photo'), whenWords(x.at)].join(' · ') })), [all, mind?.wardrobe])   // eslint-disable-line react-hooks/exhaustive-deps
  const find = (x) => x && all.find(y => y.id === x.id)

  const setLook = (x, fn) => saveMind(m => ({ ...m, outfits: { ...(m.outfits || {}), [x.date]: { ...fn(m.outfits?.[x.date]), at: Date.now() } } }))
  const patchPic = (x, { at, note }) => (x.kind === 'look' ? setLook(x, o => changeLook(o, x.id, { at, note })) : changeJournalEntry(x.id, { at: new Date(at).toISOString(), text: note }).catch(() => {}))
  // Dragged onto a task or a step (OnTask.jsx). on: undefined puts it back to never having been.
  const put = async ({ id, kind }, on, name) => {
    if (kind !== 'look') return changeJournalEntry(id, { on, name: on ? name : '' })
    saveMind(m => { const date = Object.keys(m.outfits || {}).find(d => m.outfits[d].looks?.some(l => l.id === id)); return date ? { ...m, outfits: putLook(m.outfits, date, id, on, name) } : m })
  }
  // Its photos go with it, and any clothes only this one brought into the wardrobe.
  const drop = (x) => {
    const brought = came.current.get(x.id)?.pieces || []
    if (x.kind === 'look') saveMind(m => {
      const outfits = { ...(m.outfits || {}), [x.date]: { ...removeLook(m.outfits?.[x.date], x.id), at: Date.now() } }
      const worn = new Set(Object.values(outfits).flatMap(o => [...(o.items || []), ...(o.looks || []).flatMap(l => l.items || [])]))
      return { ...m, outfits, wardrobe: Object.fromEntries(Object.entries(m.wardrobe || {}).filter(([k]) => !brought.includes(k) || worn.has(k))) }
    })
    else deleteJournalEntry(x.id).catch(() => {})
    deletePhotos(x.pics); came.current.delete(x.id)
  }
  const shut = () => { setShown(null); setView(null) }
  // Save on what Edit opens: its time, and what it is. Logged as the new kind first, so nothing is lost if that fails.
  const change = async (x, { time, what, note, images }) => {
    const [h, mi] = String(time).split(':').map(Number), d = new Date(x.at)
    if (Number.isFinite(h) && Number.isFinite(mi)) d.setHours(h, mi, 0, 0)
    const at = hhmm(x.at) === time ? x.at : d.getTime(), now = x.kind === 'look' ? 'clothes' : 'other'
    shut()
    if (what === now) { if (at !== x.at || note !== (x.note || '')) patchPic(x, { at, note }); return }
    const was = came.current.get(x.id)?.shots, day = dayKeyOf(at)
    const shots = was && at === x.at ? was.map(s => ({ ...s, day, note, name: x.name, on: x.on })) : await Promise.all(images.map(async image => ({ image, day, note, name: x.name, on: x.on, file: new File([await (await fetch(image)).blob()], 'photo.jpg', { type: 'image/jpeg' }) })))
    if (!shots.length) return
    // Food may still wait for Save in Log food: until it's in the log, the photo stays where it is.
    if (what === 'food') settle(shots.map(s => ({ ...s, at, what, moved: true, onKept: () => drop(x) })))
    else if (await settle(shots.map(s => ({ ...s, at, what }))) !== false) drop(x)
  }

  let ui = null
  const open = find(shown)
  if (open) ui = <PicSheet key={open.id} x={open} wardrobe={mind?.wardrobe || {}} onSave={d => change(open, d).catch(() => setView({ step: 'problem' }))} onRemove={() => { drop(open); shut() }} onClose={() => setShown(null)} />
  else if (view?.step === 'consent') ui = <Consent onYes={() => { const o = currentStorageUser(); setClothesAi(o, true); setFoodAi(o, true); read(view.shots) }} onHand={() => setView({ step: 'which', shots: view.shots })} onClose={close} />
  else if (view?.step === 'which') ui = <Which shots={view.shots} onClose={() => setView(view.then || null)} onPick={what => settle(view.shots.map(s => ({ ...s, what })))} />
  else if (view) {
    const first = view.done?.[0]
    ui = <PicCard view={view} x={find(first)} wardrobe={mind?.wardrobe || {}} onClose={close} onEdit={() => { close(); setShown({ id: first.id }) }} />
  }
  return { ui: ui && <Closet.Provider value={closet}>{ui}</Closet.Provider>, pick: (day) => pickPhotos(files => start(files, day)), pics, open: setShown, put }
}

function Sheet({ label, title, testId, onClose, children }) {
  const box = useRef(null)
  useEffect(() => {
    const was = document.activeElement; box.current?.focus({ preventScroll: true })
    const key = (e) => { if (e.key === 'Escape' && !document.querySelector('.wd-over, .photo-lightbox')) onClose() }
    window.addEventListener('keydown', key); return () => { window.removeEventListener('keydown', key); was?.focus?.({ preventScroll: true }) }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="mind-scrim food-scrim" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div ref={box} tabIndex={-1} className="mind-sheet food-sheet" role="dialog" aria-modal="true" aria-label={label || title} data-testid={testId}>
      <div className="food-head"><SheetHead title={title} onClose={onClose} /></div>
      <div className="food-body pl-body">{children}</div>
    </div>
  </div>
}

function Consent({ onYes, onHand, onClose }) {
  return <Sheet title="Photos" testId="photo-consent" onClose={onClose}>
    <p>Bloom can tell what’s in your photos: the clothes you have on, food, or something else. A copy of each photo goes through Bloom’s server to Gemma, an open AI model run by Cloudflare. That includes anyone in it. The time and place are taken out first.</p>
    <p>The photos you add are kept in your Bloom account. Cloudflare says it doesn’t train AI on what’s sent. <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noreferrer">How Cloudflare handles data</a></p>
    <button type="button" className="rail-log" data-testid="photo-yes" onClick={onYes}>Read my photos</button>
    <div className="mind-links"><button type="button" className="mind-link" data-testid="photo-hand" onClick={onHand}>I’ll say what it is</button></div>
  </Sheet>
}

function Which({ shots, onPick, onClose }) {
  return <Sheet title={shots.length > 1 ? 'What are these?' : 'What is this?'} testId="photo-which" onClose={onClose}>
    <div className="pl-pics">{shots.map((s, i) => <img key={i} src={s.image} alt="" />)}</div>
    <div className="sheet-picks list">{WHAT.map(([id, words]) => <button key={id} type="button" data-testid={`which-${id}`} onClick={() => onPick(id)}>{words}</button>)}</div>
  </Sheet>
}

function PicCard({ view, x, wardrobe, onEdit, onClose }) {
  const busy = view.step === 'reading', bad = view.step === 'problem', look = view.done?.[0].kind === 'look'
  const worn = look && x ? piecesOf(x.items, wardrobe) : []
  return <PhotoCard image={view.image || view.done?.[0].image || ''} title={busy ? (view.n > 1 ? 'Looking at your photos…' : 'Looking at your photo…') : bad ? 'That photo couldn’t be saved' : nameOf(x || view.done?.[0])}
    goes={!busy} onEdit={busy || bad ? null : onEdit} onClose={onClose} aria-label="Photo" data-testid="photo-card" data-state={view.step}>
    {!busy && !bad && x && nameOf(x) !== whenWords(x.at) && <span>{whenWords(x.at)}</span>}
    {worn.length > 0 && <span className="food-card-clothes">{worn.slice(0, 3).map(p => <span key={p.id} role="img" aria-label={p.name}><Garment id={p.kind} piece={p.color ? p : null} size={48} /></span>)}</span>}
    {busy && view.image && <small>{FOOD_AI_LINE}</small>}
  </PhotoCard>
}

// One look or photo, from its card or the timeline: the pictures, the clothes in it, its time, and what it is.
function PicSheet({ x, wardrobe, onSave, onRemove, onClose }) {
  const [src, setSrc] = useState(new Map()), [zoom, setZoom] = useState(null), [edit, setEdit] = useState(null), ids = x.pics.join()
  const [time, setTime] = useState(hhmm(x.at)), [what, setWhat] = useState(x.kind === 'look' ? 'clothes' : 'other'), [note, setNote] = useState(x.note || '')
  useEffect(() => { let on = true; loadPhotos(ids ? ids.split(',') : []).then(m => { if (on) setSrc(m) }); return () => { on = false } }, [ids])
  const pieces = x.kind === 'look' ? piecesOf(x.items, wardrobe) : []
  return <Sheet title={nameOf(x)} testId="pic-sheet" onClose={onClose}>
    <div className={pieces.length ? 'pl-look' : undefined}><div className="pl-pics">{x.pics.map(id => src.get(id) && <button key={id} type="button" aria-label="See the whole photo" onClick={() => setZoom(src.get(id))}><img src={src.get(id)} alt="" /></button>)}</div>
    {pieces.length > 0 && <div className="pl-pieces">{pieces.map(p => <button key={p.id} type="button" aria-label={`Edit ${p.name}`} title={p.name} disabled={!wardrobe[p.id]} onClick={() => setEdit(p.id)}><Garment id={p.kind} piece={p.color ? p : null} size={62} /></button>)}</div>}</div>
    <textarea className="rail-note" rows={2} aria-label="Note" placeholder="Note" data-testid="pic-note" value={note} onChange={e => setNote(e.target.value)} />
    <div className="food-rows"><div className="food-time"><span>Time</span><TimeField value={time} onChange={setTime} aria-label="Time" /></div></div>
    <div className="mind-chips pl-what" role="group" aria-label="What it is">{WHAT.map(([id, words, icon]) => <button key={id} type="button" className={`mind-chip ${what === id ? 'on' : ''}`} data-testid={`pic-${id}`} aria-pressed={what === id} onClick={() => setWhat(id)}><InlineIcon id={icon} size={15} /> {words}</button>)}</div>
    <button type="button" className="rail-log" data-testid="pic-save" onClick={() => onSave({ time, what, note: note.trim(), images: x.pics.map(id => src.get(id)).filter(Boolean) })}>Save</button>
    <div className="mind-links"><button type="button" className="mind-link" data-testid="pic-remove" onClick={onRemove}>Delete</button></div>
    <PhotoLightbox src={zoom} onClose={() => setZoom(null)} />
    {edit && wardrobe[edit] && <PieceEditor key={edit} id={edit} piece={wardrobe[edit]} onClose={() => setEdit(null)} />}
  </Sheet>
}
