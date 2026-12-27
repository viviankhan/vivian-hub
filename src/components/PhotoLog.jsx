// The blob's photo button: photos of what you're wearing, food, or anything else.
// Vivian (2026-12-26): "I should be able to ... upload pics of what I'm wearing or
// food or whatever. Like I got dressed at 1:15 today I want bloom to record that".
// Bloom works out which it is and when it was taken, logs it there, and says so on
// a small card with Change and Undo:
//   clothes → that day's outfit and your wardrobe (lib/looks.js, lib/wardrobe.js)
//   food    → the food log, the same way as any food photo (FoodPhoto.jsx)
//   else    → the thought journal, as a picture
// All of them are on the timeline, and tapping one there opens it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { clothesAiOn, foodAiReady, openFoodPhoto, setClothesAi, setFoodAi, sortPhoto } from '../lib/foodPhoto.js'
import { addLook, byTime, changeLook, removeLook, sameClothes, shotAt } from '../lib/looks.js'
import { piecesOf, takeIn } from '../lib/wardrobe.js'
import { addJournalEntry, changeJournalEntry, deleteJournalEntry, loadLifelog, snapshot } from '../lib/lifelog.js'
import { deletePhotos, loadPhotos, savePhoto } from '../lib/photos.js'
import { dayKeyOf } from '../lib/sleep.js'
import { currentStorageUser } from '../lib/storage.js'
import { FOOD_AI_LINE, whenWords } from './FoodPhoto.jsx'
import { Garment } from './Clothes.jsx'
import { Closet, PieceEditor } from './Wardrobe.jsx'
import { PhotoLightbox } from './PhotoAttach.jsx'
import { useLifelogVersion } from './DayNote.jsx'
import TimeField from './TimeField.jsx'
import './photoLog.css'

const hhmm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const newId = () => `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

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
  const now_ = useRef(null), run = useRef(0), v = useLifelogVersion()
  now_.current = { mind, today }
  useEffect(() => { loadLifelog().catch(() => {}) }, [])

  const wear = (group) => {
    const { mind } = now_.current, date = dayKeyOf(group.at), was = mind.outfits?.[date], pics = group.shots.map(s => savePhoto(s.image))
    const { add, wear: items } = takeIn(sameClothes(group.shots.map(s => s.clothes || [])), mind.wardrobe)
    const { outfit, id } = addLook(was, { id: newId(), at: group.at, items, pics })
    const next = { ...feels(date), ...outfit, at: Date.now() }
    now_.current = { ...now_.current, mind: { ...mind, outfits: { ...mind.outfits, [date]: next }, wardrobe: { ...mind.wardrobe, ...add } } }
    saveMind(m => ({ ...m, outfits: { ...(m.outfits || {}), [date]: next }, wardrobe: { ...(m.wardrobe || {}), ...add } }))
    return { kind: 'look', id, image: group.shots[0].image, undo: () => {
      saveMind(m => {
        const { [date]: _, ...rest } = m.outfits || {}
        return { ...m, outfits: was ? { ...rest, [date]: was } : rest, wardrobe: Object.fromEntries(Object.entries(m.wardrobe || {}).filter(([k]) => !add[k])) }
      })
      deletePhotos(pics)
    } }
  }
  const keep = async (group) => {
    const pics = group.shots.map(s => savePhoto(s.image)), entry = await addJournalEntry({ photos: pics, at: group.at, via: 'photo' })
    return { kind: 'photo', id: entry.id, image: group.shots[0].image, undo: () => { deleteJournalEntry(entry.id).catch(() => {}); deletePhotos(pics) } }
  }
  // Every photo here has been told apart.
  const settle = async (shots, unsure = []) => {
    const of = (what) => shots.filter(s => s.what === what), done = []
    try {
      for (const g of byTime(of('clothes'))) done.push(wear(g))
      for (const g of byTime(of('other'), 5 * 60000)) done.push(await keep(g))
    } catch { for (const d of done) d.undo(); setView({ step: 'problem' }); return }
    const card = done.length ? { step: 'card', done, shots: shots.filter(s => s.what !== 'food') } : null
    setView(unsure.length ? { step: 'which', shots: unsure, then: card } : card)
    for (const s of of('food')) await food.current?.(s.file, s.day && s.day !== now_.current.today ? s.at : null)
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
  const photos = useMemo(() => snapshot().journal.filter(j => j.via === 'photo' && j.photos?.length).map(j => ({ id: j.id, at: Date.parse(j.at), pics: j.photos, kind: 'photo' })), [v])   // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => [...looks, ...photos], [looks, photos])
  const pics = useMemo(() => all.map(x => ({ id: x.id, kind: x.kind, at: x.at, pic: x.pics[0] || '', icon: x.kind === 'look' ? 'glyph:dress' : 'glyph:camera', say: `${x.kind === 'look' ? 'Got dressed' : 'Photo'} · ${whenWords(x.at)}` })), [all])
  const find = (x) => x && all.find(y => y.id === x.id)

  const setLook = (x, fn) => saveMind(m => ({ ...m, outfits: { ...(m.outfits || {}), [x.date]: { ...fn(m.outfits?.[x.date]), at: Date.now() } } }))
  const retime = (x, time) => {
    const [h, mi] = String(time).split(':').map(Number); if (!Number.isFinite(h) || !Number.isFinite(mi)) return
    const d = new Date(x.at); d.setHours(h, mi, 0, 0)
    if (x.kind === 'look') setLook(x, o => changeLook(o, x.id, { at: d.getTime() })); else changeJournalEntry(x.id, { at: d.toISOString() }).catch(() => {})
  }
  const remove = (x) => { if (x.kind === 'look') setLook(x, o => removeLook(o, x.id)); else deleteJournalEntry(x.id).catch(() => {}); deletePhotos(x.pics); setShown(null); setView(null) }

  let ui = null
  const open = find(shown)
  if (open) ui = <PicSheet key={open.id} x={open} wardrobe={mind?.wardrobe || {}} onTime={t => retime(open, t)} onRemove={() => remove(open)} onClose={() => setShown(null)} />
  else if (view?.step === 'consent') ui = <Consent onYes={() => { const o = currentStorageUser(); setClothesAi(o, true); setFoodAi(o, true); read(view.shots) }} onHand={() => setView({ step: 'which', shots: view.shots })} onClose={close} />
  else if (view?.step === 'which') ui = <Which shots={view.shots} onClose={() => setView(view.then || null)} onPick={what => settle(view.shots.map(s => ({ ...s, what })))} />
  else if (view) {
    const first = view.done?.[0]
    ui = <PicCard view={view} x={find(first)} wardrobe={mind?.wardrobe || {}} onClose={close} onChange={() => setShown({ id: first.id })}
      onUndo={() => { [...view.done].reverse().forEach(d => d.undo()); close() }}
      onOther={() => { [...view.done].reverse().forEach(d => d.undo()); setView({ step: 'which', shots: view.shots }) }} />
  }
  return { ui: ui && <Closet.Provider value={closet}>{ui}</Closet.Provider>, pick: (day) => pickPhotos(files => start(files, day)), pics, open: setShown }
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
      <div className="food-head"><div className="mind-title">{title}</div><button type="button" className="food-x" aria-label="Close" onClick={onClose}>×</button></div>
      <div className="food-body pl-body">{children}</div>
    </div>
  </div>
}

function Consent({ onYes, onHand, onClose }) {
  return <Sheet title="Photos" testId="photo-consent" onClose={onClose}>
    <p>Bloom can tell what’s in your photos: the clothes you have on, food, or something else. A copy of each photo goes through Bloom’s server to Gemma, an open AI model run by Cloudflare. That includes anyone in it. The time and place are taken out first.</p>
    <p>The photos you add are kept in your Bloom account. Cloudflare says it doesn’t train AI on what’s sent. <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noreferrer">How Cloudflare handles data</a></p>
    <button type="button" className="food-btn" data-main="" data-testid="photo-yes" onClick={onYes}>Read my photos</button>
    <button type="button" className="food-btn" data-testid="photo-hand" onClick={onHand}>I’ll say what it is</button>
  </Sheet>
}

function Which({ shots, onPick, onClose }) {
  return <Sheet title={shots.length > 1 ? 'What are these?' : 'What is this?'} testId="photo-which" onClose={onClose}>
    <div className="pl-pics">{shots.map((s, i) => <img key={i} src={s.image} alt="" />)}</div>
    <button type="button" className="food-btn" data-testid="which-clothes" onClick={() => onPick('clothes')}>What I’m wearing</button>
    <button type="button" className="food-btn" data-testid="which-food" onClick={() => onPick('food')}>Food</button>
    <button type="button" className="food-btn" data-testid="which-other" onClick={() => onPick('other')}>Something else</button>
  </Sheet>
}

function PicCard({ view, x, wardrobe, onChange, onUndo, onOther, onClose }) {
  const busy = view.step === 'reading', bad = view.step === 'problem', look = view.done?.[0].kind === 'look'
  const names = look && x ? piecesOf(x.items, wardrobe).map(p => p.name) : []
  // It goes by itself, unless you've touched it. What it logged is on the timeline.
  const [held, setHeld] = useState(false)
  useEffect(() => { if (busy || held) return; const t = setTimeout(onClose, 45000); return () => clearTimeout(t) }, [busy, held])   // eslint-disable-line react-hooks/exhaustive-deps
  const image = view.image || view.done?.[0].image
  return <section className="food-card" role="status" aria-label="Photo" data-testid="photo-card" data-state={view.step} onPointerDown={() => setHeld(true)} onFocus={() => setHeld(true)}>
    <div className="food-card-top">
      {image ? <img src={image} alt="" /> : <span className="food-thumb" aria-hidden="true" />}
      <div className="food-card-words">
        <b>{busy ? (view.n > 1 ? 'Looking at your photos…' : 'Looking at your photo…') : bad ? 'That photo couldn’t be saved' : look ? 'Got dressed' : 'Photo'}</b>
        {!busy && !bad && x && <span>{whenWords(x.at)}</span>}
        {names.length > 0 && <small>{names.join(', ')}</small>}
        {busy && view.image && <small>{FOOD_AI_LINE}</small>}
      </div>
      <button type="button" className="food-x" aria-label="Close" onClick={onClose}>×</button>
    </div>
    {!busy && !bad && <><div className="food-btns">
      <button type="button" className="food-btn" data-testid="photo-change" onClick={onChange}>Change</button>
      <button type="button" className="food-btn" data-testid="photo-undo" onClick={onUndo}>Undo</button>
    </div>
    <button type="button" className="food-quiet" data-testid="photo-other" onClick={onOther}>It’s something else</button></>}
  </section>
}

// One look or photo, from the timeline: the pictures, its time, and the clothes in it.
function PicSheet({ x, wardrobe, onTime, onRemove, onClose }) {
  const [src, setSrc] = useState(new Map()), [zoom, setZoom] = useState(null), [edit, setEdit] = useState(null), ids = x.pics.join()
  useEffect(() => { let on = true; loadPhotos(ids ? ids.split(',') : []).then(m => { if (on) setSrc(m) }); return () => { on = false } }, [ids])
  const pieces = x.kind === 'look' ? piecesOf(x.items, wardrobe) : []
  return <Sheet title={x.kind === 'look' ? 'Got dressed' : 'Photo'} testId="pic-sheet" onClose={onClose}>
    <div className={pieces.length ? 'pl-look' : undefined}><div className="pl-pics">{x.pics.map(id => src.get(id) && <button key={id} type="button" aria-label="See the whole photo" onClick={() => setZoom(src.get(id))}><img src={src.get(id)} alt="" /></button>)}</div>
    {pieces.length > 0 && <div className="pl-pieces">{pieces.map(p => <button key={p.id} type="button" aria-label={`Change ${p.name}`} title={p.name} disabled={!wardrobe[p.id]} onClick={() => setEdit(p.id)}><Garment id={p.kind} piece={p.color ? p : null} size={62} /></button>)}</div>}</div>
    <div className="food-rows"><div className="food-time"><span>Time</span><TimeField value={hhmm(x.at)} onChange={onTime} aria-label="Time" /></div></div>
    <button type="button" className="food-quiet" data-testid="pic-remove" onClick={onRemove}>Remove</button>
    <PhotoLightbox src={zoom} onClose={() => setZoom(null)} />
    {edit && wardrobe[edit] && <PieceEditor key={edit} id={edit} piece={wardrobe[edit]} onClose={() => setEdit(null)} />}
  </Sheet>
}
