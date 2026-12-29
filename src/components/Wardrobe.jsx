// Your wardrobe: your own clothes in Bloom's drawing style.
//   Closet            the clothes you have, for every page that draws an outfit
//   AddClothes        the camera tile: one photo → the pieces in it
//   PieceEditor       what a piece is, its colour and pattern, or take it out
//   Rack              clothes by category, sorted: for picking an outfit and in Settings
//   WardrobePage      Settings → Wardrobe
// A photo is only read after you say yes, once. A redrawn copy goes (no place or
// time in it), only the pieces are kept, and the photo isn't (lib/foodPhoto.js).
import SheetHead from './SheetHead.jsx'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Garment } from './Clothes.jsx'
import { Icon } from './IconPicker.jsx'
import { PIECES } from '../lib/weather.js'
import { CUTS, PATTERNS, RACKS, cutNamed, cutOf, SORTS, newPieceId, normalizePiece, onRack, pieceOf, takeIn } from '../lib/wardrobe.js'
import { clothesAiOn, setClothesAi, clothesAiReady, readClothesPhoto, openFoodPhoto } from '../lib/foodPhoto.js'
import { currentStorageUser } from '../lib/storage.js'
import '../styles/daybreak.css'

export const Closet = createContext({ wardrobe: {}, onPieces: null })
export const useCloset = () => useContext(Closet)

// Above everything, and a tap or swipe in it never reaches the page behind.
function Over({ label, title = label, testId, onClose, children }) {
  const box = useRef(null), stop = (e) => e.stopPropagation()
  useEffect(() => {
    const was = document.activeElement; box.current?.focus()
    const key = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }
    window.addEventListener('keydown', key, true); return () => { window.removeEventListener('keydown', key, true); was?.focus?.() }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(<div className="wd-over" onClick={e => { stop(e); if (e.target === e.currentTarget) onClose() }} onTouchStart={stop} onTouchEnd={stop} onKeyDown={stop}>
    <div ref={box} tabIndex={-1} className="wd-card" role="dialog" aria-modal="true" aria-label={label} data-testid={testId}><SheetHead title={title} onClose={onClose} />{children}</div>
  </div>, document.body)
}

// Every shape there is: each kind, then its cuts.
const SHAPES = Object.keys(PIECES).filter(k => k !== 'sunscreen').flatMap(k => [[k, 'plain'], ...Object.keys(CUTS).filter(c => CUTS[c].in[0] === k).map(c => [k, c])])
export function PieceEditor({ id = null, piece = null, onClose }) {
  const { onPieces } = useCloset(), [p, setP] = useState(piece || { kind: 'sweater', color: '#7fb0b8', color2: '', pattern: 'plain', name: '' })
  const put = (patch) => setP(x => ({ ...x, ...patch }))
  const save = () => { const n = normalizePiece({ ...p, at: p.at || Date.now() }), key = id || newPieceId(); if (n) onPieces({ [key]: n }); onClose(n ? key : null, n) }
  return <Over label={id ? 'Edit this piece' : 'Add a piece'} testId="wd-editor" onClose={() => onClose(null)}>
    <div className="wd-big"><Garment id={p.kind} piece={p} size={150} /></div>
    <div className="wd-row wd-colors">
      <label className="wd-color" style={{ background: p.color }}><input type="color" value={p.color} aria-label="Color" data-testid="wd-color" onChange={e => put({ color: e.target.value })} /></label>
      {p.pattern !== 'plain' && <label className="wd-color" style={{ background: p.color2 || '#ffffff' }}><input type="color" value={p.color2 || '#ffffff'} aria-label="Second color" data-testid="wd-color2" onChange={e => put({ color2: e.target.value })} /></label>}
      {PATTERNS.map(k => <button key={k} type="button" className="wd-chip" aria-label={k} aria-pressed={p.pattern === k} data-testid={`wd-${k}`} onClick={() => put({ pattern: k })}><Garment id="tee" piece={{ ...p, pattern: k }} size={34} /></button>)}
    </div>
    <div className="wd-row wd-kinds" role="group" aria-label="What it is">{SHAPES.map(([k, cut]) => { const on = cut === 'plain' ? p.kind === k && !cutOf(p) : cutOf(p) === cut, kind = CUTS[cut]?.in.includes(p.kind) ? p.kind : k
      return <button key={k + cut} type="button" className="wd-chip" data-kind={k} data-cut={cut} aria-label={CUTS[cut]?.name || PIECES[k]} aria-pressed={on} onClick={() => put({ kind, cut })}><Garment id={kind} piece={{ ...p, kind, cut }} size={48} /></button> })}</div>
    <input className="rail-emo-input" value={p.name} maxLength={40} placeholder={CUTS[cutOf(p)]?.name || PIECES[p.kind]} aria-label="Name" data-testid="wd-name" onChange={e => { const name = e.target.value, said = cutNamed(name, p.kind); put({ name, ...(said ? { cut: said } : {}) }) }} />
    <button type="button" className="rail-log" data-testid="wd-save" onClick={save}>Save</button>
    {id && <div className="mind-links"><button type="button" className="mind-link" data-testid="wd-remove" onClick={() => { onPieces({ [id]: null }); onClose(null) }}>Delete</button></div>}
  </Over>
}

function Ask({ onYes, onHand, onClose }) {
  return <Over label="Read clothes from photos" title="Photos" testId="wd-ask" onClose={onClose}>
    <p>Bloom can find the clothes in your photos and draw them. A copy of the photo goes through Bloom’s server to Gemma, an open AI model run by Cloudflare. That includes anyone in the photo. Bloom doesn’t keep the photo.</p>
    <p>Cloudflare says it doesn’t train AI on what’s sent. <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noreferrer">How Cloudflare handles data</a></p>
    <button type="button" className="rail-log" data-testid="wd-yes" onClick={onYes}>Read my photos</button>
    <div className="mind-links"><button type="button" className="mind-link" data-testid="wd-by-hand" onClick={onHand}>Add by hand</button></div>
  </Over>
}

// onFound: the ids in the photo, old and new, which are new, and the wardrobe with them in it.
export function AddClothes({ onFound }) {
  const { wardrobe, onPieces } = useCloset(), input = useRef(null), alive = useRef(true), [step, setStep] = useState(''), [said, setSaid] = useState('')
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const owner = currentStorageUser(), choose = () => input.current?.click()
  const start = async () => { setSaid(''); if (!(await clothesAiReady())) { setStep('hand'); return } if (clothesAiOn(owner)) choose(); else setStep('ask') }
  const read = async (file) => {
    if (!file) return
    setStep('reading')
    let found = null
    try { found = await readClothesPhoto((await openFoodPhoto(file)).image, owner) } catch {}
    if (!alive.current) return
    setStep('')
    const got = found ? takeIn(found, wardrobe) : null
    if (!got?.wear.length) { setSaid(found ? 'No clothes found in that one.' : 'That photo couldn’t be read.'); return }
    if (Object.keys(got.add).length) onPieces(got.add)
    onFound?.(got.wear, Object.keys(got.add), { ...wardrobe, ...got.add })
  }
  return <>
    <button type="button" className={`wd-add${step === 'reading' ? ' busy' : ''}`} data-testid="wd-add" aria-label={step === 'reading' ? 'Finding the clothes' : 'Add clothes from a photo'} disabled={step === 'reading'} onClick={start}><Icon value="glyph:camera" size={30} color="currentColor" /></button>
    <input ref={input} type="file" accept="image/*" hidden data-testid="wd-file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; read(f) }} />
    {said && <button type="button" className="wd-said" role="status" onClick={() => { setSaid(''); setStep('hand') }}>{said} <b>Add by hand</b></button>}
    {step === 'ask' && <Ask onYes={() => { setClothesAi(owner, true); setStep(''); choose() }} onHand={() => setStep('hand')} onClose={() => setStep('')} />}
    {step === 'hand' && <PieceEditor onClose={(id, p) => { setStep(''); if (id) onFound?.([id], [], { ...wardrobe, [id]: p }) }} />}
  </>
}

// Clothes by category. `rack` is the open one ('' for all of them), and the way they're
// sorted is kept on this device.
//   picked: ids that are on; left out, a tap is only a tap. own: no stand-ins.
const SORT_KEY = 'bloom_wardrobe_sort'
const savedSort = () => { try { const v = localStorage.getItem(SORT_KEY); return SORTS.some(([k]) => k === v) ? v : '' } catch { return '' } }
export function Rack({ rack, onRack: go, picked = null, suits = [], outfits = {}, own = false, pens = null, onTap, onPen, onFound }) {
  const { wardrobe, onPieces } = useCloset(), [by, setBy] = useState(savedSort), sorts = suits.length ? SORTS : SORTS.slice(1), sort = sorts.some(([k]) => k === by) ? by : sorts[0][0]
  const ids = onRack(rack, wardrobe, { by: sort, outfits, suits, keep: picked || [], own }), pick = (k) => { setBy(k); try { localStorage.setItem(SORT_KEY, k) } catch {} }
  return <div className="rack" data-testid="rack" data-rack={rack}>
    <div className="rack-tabs" role="group" aria-label="Category">{RACKS.map(r => { const face = pieceOf(onRack(r.id, wardrobe, { by: 'worn', outfits })[0], wardrobe)
      return <button key={r.id} type="button" data-rack={r.id} aria-pressed={rack === r.id} onClick={() => go(rack === r.id ? '' : r.id)}><Garment id={face.kind} piece={face.color ? face : null} size={36} />{r.name}</button> })}</div>
    {ids.length > 1 && <div className="rack-sort" role="group" aria-label="Sort by">{sorts.map(([k, name]) => <button key={k} type="button" data-sort={k} aria-pressed={sort === k} onClick={() => pick(k)}>{name}</button>)}</div>}
    <div className="wx-pieces" role="group" aria-label={RACKS.find(r => r.id === rack)?.name || 'Clothes'}>
      {ids.map(id => { const p = pieceOf(id, wardrobe)
        return <span key={id} className="wd-slot"><button type="button" data-id={id} aria-label={p.name} aria-pressed={picked ? picked.includes(id) : undefined} onClick={() => onTap(id)}><Garment id={p.kind} piece={p.color ? p : null} size={78} /></button>
          {pens?.includes(id) && wardrobe[id] && <button type="button" className="wd-pen" aria-label={`Change ${p.name}`} data-testid="wd-pen" onClick={() => onPen(id)}><Icon value="glyph:pencil" size={15} color="currentColor" /></button>}</span> })}
      {onPieces && <AddClothes onFound={onFound} />}
    </div>
  </div>
}

// Settings → Wardrobe. Tap a piece to change it or take it out.
export function WardrobePage({ closet }) {
  const [rack, setRack] = useState(''), [edit, setEdit] = useState(null), owner = currentStorageUser(), [on, setOn] = useState(() => clothesAiOn(owner)), [hand, setHand] = useState(false)
  if (!closet) return null
  return <Closet.Provider value={closet}><div className="db-settings" data-testid="wardrobe">
    <div className="page-title">Wardrobe</div>
    <div className="wd-page"><Rack rack={rack} onRack={setRack} own outfits={closet.outfits} onTap={setEdit} onFound={() => setOn(clothesAiOn(owner))} /></div>
    <div className="wd-foot"><button type="button" className="mind-link" data-testid="wd-hand" onClick={() => setHand(true)}>Add by hand</button>
      {on && <button type="button" className="mind-link" data-testid="wd-off" onClick={() => { setClothesAi(owner, false); setOn(false) }}>Stop reading photos</button>}</div>
    {edit && closet.wardrobe[edit] && <PieceEditor key={edit} id={edit} piece={closet.wardrobe[edit]} onClose={() => setEdit(null)} />}
    {hand && <PieceEditor onClose={() => setHand(false)} />}
  </div></Closet.Provider>
}
