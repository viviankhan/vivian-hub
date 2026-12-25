// One photo, one card (design: ChatGPT, Dec 25). Log food opens the camera;
// Bloom logs what it can tell and shows it on a small card with Change and
// Undo. Nothing here opens by itself.
import { useCallback, useEffect, useRef, useState } from 'react'
import { currentStorageUser } from '../lib/storage.js'
import { FOOD_AMOUNTS, localFoodTime, photoRecord, photoState, readLocalFoodTime } from '../lib/foodIntake.js'
import { guessFood, guessSlot, placeAt } from '../lib/foodGuess.js'
import { foodAiAvailable, foodAiOn, setFoodAi, openFoodPhoto, readFoodPhotoContents } from '../lib/foodPhoto.js'
import { readFoodPhoto, removeFoodPhoto, writeFoodPhoto } from '../lib/foodPhotoCache.js'
import { getSavedPlaces } from '../lib/places.js'
import { spotKind, spotName } from '../lib/placeNames.js'
import './foodPhoto.css'

export const FOOD_AI_LINE = 'Photo recognition uses Google Gemini'
const SLOT_WORD = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', meal: 'Meal' }
const clockOf = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
// The day too, when it wasn't today.
export function whenWords(ms, now = Date.now()) {
  if (sameDay(ms, now)) return clockOf(ms)
  const far = new Date(ms).getFullYear() !== new Date(now).getFullYear()
  return `${new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric', ...(far ? { year: 'numeric' } : {}) })}, ${clockOf(ms)}`
}
const whereWords = r => r.place ? (r.placeNear ? 'Near ' : '') + r.place : ''
const CLUES = { wake: 'how long you’d been up', usual: 'when you usually eat', logged: 'what was already logged', food: 'the food', clock: 'the time of day' }

// Asks the phone for a photo. Has to run inside the tap itself.
function pick(camera, onFile) {
  document.getElementById('food-photo-input')?.remove()
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', id: 'food-photo-input', hidden: true })
  input.setAttribute('aria-label', camera ? 'Take a food photo' : 'Choose a food photo')
  if (camera) input.setAttribute('capture', 'environment')
  input.onchange = () => { const f = input.files?.[0]; input.remove(); if (f) onFile(f, camera) }
  document.body.appendChild(input)
  input.click()
}

// foods: the log's entries. save(id, record | null, updatedAt it replaces).
// known(): { nights, stops } as they are now.
export function useFoodPhoto({ foods, save, known }) {
  const [view, setView] = useState(null)   // { step: 'consent' | 'reading' | 'card' | 'sheet', image, record, ... }
  const run = useRef(0), foodsNow = useRef(foods), logged = useRef(null)
  foodsNow.current = foods
  const context = () => {
    const { nights = [], stops = [] } = known() || {}
    return { nights, places: getSavedPlaces(), stops: stops.map(s => s.name || s.trip ? s : { ...s, name: spotName(s.lat, s.lng), kind: spotKind(s.lat, s.lng) }) }
  }
  const allowed = owner => ({ allowed: () => owner === currentStorageUser() })

  const settle = async (job, read, tried) => {
    const draft = guessFood({ id: job.id, read, facts: job.facts, source: job.source, addedAt: job.addedAt, entries: foodsNow.current, ...context() })
    // "I ate", said a little before or after with nothing more: this is that meal.
    const at = draft.timeFrom === 'added' ? null : draft.photoAt
    const bare = at == null || job.saved ? null : Object.values(foodsNow.current || {}).find(r => r.foodNameMissing && !r.guess && r.eatenAt != null && Math.abs(r.eatenAt - at) < 90 * 60000)
    const ate = bare || job.before
    const record = photoRecord({ ...draft, id: ate?.id || job.id, ...(ate ? { slot: draft.slot === 'meal' ? ate.slot : draft.slot, eatenAt: ate.eatenAt, recordedAt: ate.recordedAt, answer: 'yes' } : { recordedAt: job.saved?.recordedAt }) })
    record.updatedAt = Math.max(record.updatedAt, (job.saved?.updatedAt || bare?.updatedAt || 0) + 1)
    if ((await save(record.id, record, (job.saved || bare)?.updatedAt ?? null)) === false) throw new Error('Write failed')
    writeFoodPhoto(job.owner, record.id, record.photoAt, job.image, allowed(job.owner)).catch(() => {})
    if (record.eatenAt != null) logged.current?.()
    return { step: 'card', image: job.image, record, before: bare || null, tried }
  }
  const go = async (job, withAi) => {
    const mine = ++run.current
    try {
      if (withAi) {
        // Its time is kept first, so closing Bloom now loses nothing.
        const first = await settle(job, null, true)
        job = first.before ? { ...job, id: first.record.id, saved: first.record, before: first.before } : { ...job, saved: first.record }
        if (mine !== run.current) return
        setView({ step: 'reading', image: job.image, record: first.record, before: first.before })
        const read = await readFoodPhotoContents(job.image, job.owner)
        // Undone or replaced while it was being read, or another account now.
        if (mine !== run.current || job.owner !== currentStorageUser()) return
        const next = read ? await settle(job, read, true) : first
        if (mine === run.current) setView({ ...next, before: job.before || null })
      } else {
        const next = await settle(job, null, false)
        if (mine === run.current) setView(next)
      }
    } catch { if (mine === run.current) setView({ step: 'problem' }) }
  }
  const add = async (file, camera) => {
    const mine = ++run.current, owner = currentStorageUser(), addedAt = Date.now()
    setView({ step: 'opening' })
    try {
      const photo = await openFoodPhoto(file, { camera, now: addedAt })
      if (mine !== run.current) return
      const same = Object.values(foodsNow.current || {}).find(r => r.id === photo.id || (r.guess && photo.facts.takenAt != null && r.timeFrom === 'photo' && r.photoAt === photo.facts.takenAt))
      if (same) { setView({ step: 'card', image: photo.image, record: same, already: true }); return }
      const job = { ...photo, owner, addedAt }
      if (!foodAiAvailable) go(job, false)
      else if (foodAiOn(owner)) go(job, true)
      else setView({ step: 'consent', job })
    } catch { if (mine === run.current) setView({ step: 'problem' }) }
  }
  const close = useCallback(() => { run.current++; setView(null) }, [])
  const change = async (record, patch) => {
    const next = photoRecord({ ...record, ...patch }, { now: Math.max(Date.now(), record.updatedAt + 1) })
    try {
      if ((await save(next.id, next, record.updatedAt)) === false) throw new Error('Write failed')
      if (next.eatenAt != null) logged.current?.()
      setView(v => ({ ...v, step: 'card', record: next, already: false, problem: '' }))
    } catch (e) { setView(v => ({ ...v, problem: /another screen/.test(e?.message) ? 'This changed on another screen. Close it and open it again.' : 'That didn’t save. Try again.' })) }
  }
  const undo = async () => {
    const { record, before } = view
    run.current++
    try {
      if ((await save(record.id, before ? { ...before, updatedAt: Math.max(Date.now(), record.updatedAt + 1) } : null, record.updatedAt)) === false) throw new Error('Write failed')
      const owner = currentStorageUser()
      removeFoodPhoto(owner, record.id, allowed(owner)).catch(() => {})
      setView(null)
    } catch { setView(v => ({ ...v, step: 'card', problem: 'That didn’t undo. Try again.' })) }
  }
  // An entry opened from the list.
  const edit = async (record) => {
    run.current++
    const owner = currentStorageUser()
    setView({ step: 'sheet', record, image: await readFoodPhoto(owner, record.id, record.photoAt, allowed(owner)).catch(() => '') })
  }

  let ui = null
  if (view?.step === 'consent') ui = <Consent onAi={() => { setFoodAi(view.job.owner, true); go(view.job, true) }} onLocal={() => go(view.job, false)} onClose={close} />
  else if (view?.step === 'sheet') ui = <FoodSheet view={view} guessAgain={(at, r) => {
    const c = context()
    return { slot: guessSlot({ at, nights: c.nights, entries: foods, skipId: r.id }).slot, place: placeAt({ at, stops: c.stops }) }
  }} onSave={patch => change(view.record, patch)} onUndo={undo} onClose={close} />
  else if (view) ui = <FoodCard view={view} onChange={() => setView(v => ({ ...v, step: 'sheet' }))} onUndo={undo} onClose={close}
    onAnswer={a => change(view.record, a === 'yes' ? { answer: 'yes', eatenAt: view.record.timeFrom === 'added' ? null : view.record.photoAt } : { answer: a })} />
  return { ui, edit, open: (camera, { onPicked, onLogged } = {}) => pick(camera, (f, c) => { logged.current = onLogged || null; onPicked?.(); add(f, c) }) }
}

function Consent({ onAi, onLocal, onClose }) {
  return <div className="mind-scrim"><div className="mind-sheet food-consent" role="dialog" aria-label="Photo recognition">
    <button type="button" className="food-x" aria-label="Close" onClick={onClose}>×</button>
    <p>Bloom can identify food in your photo using Google Gemini. Only a copy of the photo is sent through Bloom’s server; your meal history, sleep and location aren’t sent. You can also log food without AI.</p>
    <button type="button" className="food-btn" data-main="" onClick={onAi}>Use photo recognition</button>
    <button type="button" className="food-btn" onClick={onLocal}>Log without AI</button>
  </div></div>
}

function FoodCard({ view, onChange, onUndo, onAnswer, onClose }) {
  const { step, record: r, image, already, tried, problem } = view
  const busy = step === 'opening' || step === 'reading', state = r && !busy ? photoState(r) : ''
  // Only a finished card goes by itself; one with a question stays.
  useEffect(() => {
    if (state !== 'eaten' || problem) return
    const t = setTimeout(onClose, 20000)
    return () => clearTimeout(t)
  }, [state, r?.updatedAt, problem, onClose])
  const added = r && `Photo ${r.timeFrom === 'added' ? 'added' : 'taken'} ${sameDay(r.photoAt, Date.now()) ? 'at ' : ''}${whenWords(r.photoAt)}`
  let name = 'Food photo', line = '', note = '', ask = false, first = 'Change'
  if (busy) { name = step === 'reading' ? 'Looking at your photo…' : 'Opening your photo…'; note = step === 'reading' ? FOOD_AI_LINE : '' }
  else if (step === 'problem') { name = 'That photo couldn’t be saved'; line = 'Try again, or type it in Log food.' }
  else {
    name = r.foodNameMissing ? 'Food photo' : r.food
    if (state === 'eaten') { line = [SLOT_WORD[r.slot], whenWords(r.eatenAt), whereWords(r)].filter(Boolean).map((w, i) => <span key={i}>{i ? ' · ' : ''}<span className={w.length < 22 ? 'food-part' : ''}>{w}</span></span>); note = already ? 'Already in your food log' : r.inferred && !r.checked?.length ? 'Logged from your photo' : 'Saved' }
    else if (state === 'unread') { name = 'Food photo saved'; line = tried ? 'Bloom couldn’t identify the food yet.' : added; first = 'Add a name' }
    else if (state === 'when') { line = added; note = 'Not counted until you set when you had it'; first = 'Set time' }
    else if (state === 'ask') { line = 'Did you eat or drink this?'; ask = true }
    else { line = added; note = state === 'no' ? 'Just a photo. Not counted.' : 'Not counted yet' }
  }
  return <section className="food-card" role="status" aria-label="Food photo" data-testid="food-card" data-state={state || step}>
    <div className="food-card-top">
      {image ? <img src={image} alt="" /> : <span className="food-thumb" aria-hidden="true" />}
      <div className="food-card-words"><b>{name}</b>{line && <span>{line}</span>}{note && <small>{note}</small>}{problem && <small role="alert">{problem}</small>}</div>
      {!busy && <button type="button" className="food-x" aria-label="Close" onClick={onClose}>×</button>}
    </div>
    {ask ? <div className="food-btns" data-three="">
      <button type="button" className="food-btn" onClick={() => onAnswer('yes')}>Yes</button>
      <button type="button" className="food-btn" onClick={() => onAnswer('notyet')}>Not yet</button>
      <button type="button" className="food-btn" onClick={() => onAnswer('no')}>No, just a photo</button>
    </div> : step !== 'problem' && step !== 'opening' && <div className="food-btns">
      {!busy && <button type="button" className="food-btn" onClick={onChange}>{first}</button>}
      {!already && <button type="button" className="food-btn" onClick={onUndo}>Undo</button>}
    </div>}
  </section>
}

function FoodSheet({ view, guessAgain, onSave, onUndo, onClose }) {
  const { record: r, image, problem } = view, state = photoState(r)
  const start = {
    food: r.foodNameMissing ? '' : r.food, slot: r.slot, place: r.place || '', amount: r.answer === 'no' ? 'none' : r.amount || '',
    // Blank wherever a time would turn a photo into a meal you didn't say you had.
    when: localFoodTime(r.eatenAt ?? (state === 'unread' && r.timeFrom !== 'added' ? r.photoAt : null)),
  }
  const [d, setD] = useState(start)
  const [touched, setTouched] = useState([])
  const set = (key, v) => {
    setTouched(t => t.includes(key) ? t : [...t, key])
    setD(prev => {
      const next = { ...prev, [key]: v }
      const at = key === 'when' ? readLocalFoodTime(v) : null
      if (at == null) return next
      // A new time: the meal and the place follow it, unless you set them.
      const g = guessAgain(at, r), mine = k => touched.includes(k) || r.checked?.includes(k)
      if (!mine('slot')) next.slot = g.slot
      if (!mine('place')) { next.place = g.place?.name || ''; next.near = !!g.place?.near }
      return next
    })
  }
  const saveIt = () => {
    const none = d.amount === 'none', at = readLocalFoodTime(d.when)
    const changed = touched.filter(k => d[k] !== start[k])
    // Untouched, the exact moment stays; the field only holds minutes.
    const eatenAt = none ? null : d.when === start.when && r.eatenAt != null ? r.eatenAt : at
    onSave({
      food: d.food, slot: d.slot, place: d.place, placeNear: d.place === (r.place || '') ? r.placeNear : !!d.near && !touched.includes('place'), amount: none ? '' : d.amount, eatenAt,
      timeFrom: changed.includes('when') && at != null ? 'you' : r.timeFrom, answer: none ? 'no' : eatenAt != null ? 'yes' : r.answer === 'no' ? 'notyet' : r.answer,
      checked: [...new Set([...(r.checked || []), ...changed])],
    })
  }
  const why = [
    ['Food', r.checked?.includes('food') ? 'you' : r.guess?.food ? 'the photo, read by Google Gemini' : 'not known'],
    ['Meal', r.checked?.includes('slot') ? 'you' : (r.guess?.clues || []).length ? r.guess.clues.map(c => CLUES[c]).join(', ') : 'not clear enough to say'],
    ['Time', { photo: 'saved in the photo', camera: 'when you took it', added: 'when you added the photo; the photo has no time', you: 'you' }[r.timeFrom]],
    ['Place', r.checked?.includes('place') ? 'you' : r.place ? 'your places' : 'not known'],
  ]
  return <div className="mind-scrim"><div className="mind-sheet food-sheet" role="dialog" aria-label="Change food entry">
    <div className="food-card-top">{image ? <img src={image} alt="Your food photo" /> : null}<b className="food-sheet-name">{r.foodNameMissing ? 'Food photo' : r.food}</b>
      <button type="button" className="food-x" aria-label="Close" onClick={onClose}>×</button></div>
    <div className="food-rows">
      <label><span>Food</span><input value={d.food} maxLength={100} placeholder="Add a name" onChange={e => set('food', e.target.value)} /></label>
      <label><span>Meal</span><select value={d.slot} onChange={e => set('slot', e.target.value)}>{Object.entries(SLOT_WORD).map(([id, w]) => <option key={id} value={id}>{w}</option>)}</select></label>
      <label><span>When</span><input type="datetime-local" value={d.when} max={localFoodTime(Date.now())} onChange={e => set('when', e.target.value)} /></label>
      <label><span>Where</span><input value={d.place} maxLength={80} placeholder="Not known" onChange={e => set('place', e.target.value)} /></label>
      <label><span>Amount eaten</span><select value={d.amount} onChange={e => set('amount', e.target.value)}>
        <option value="">Not known</option>{FOOD_AMOUNTS.map(([id, w]) => <option key={id} value={id}>{w}</option>)}<option value="none">None, just a photo</option></select></label>
    </div>
    {r.photoKcal && <details className="food-more"><summary>Nutrition estimate</summary>
      <p>Estimated for the pictured portion: {r.photoKcal[0]}–{r.photoKcal[1]} kcal</p>
      {!d.amount && <p>Amount eaten isn’t known</p>}</details>}
    <details className="food-more"><summary>Where this came from</summary>{why.map(([k, v]) => <p key={k}>{k}: {v}</p>)}</details>
    {problem && <p role="alert" className="food-problem">{problem}</p>}
    <div className="food-btns"><button type="button" className="food-btn" data-main="" onClick={saveIt}>Save</button><button type="button" className="food-btn" onClick={onUndo}>Remove</button></div>
  </div></div>
}

// Settings → More → Food photos.
export function FoodPhotoSettings() {
  const owner = currentStorageUser()
  const [on, setOn] = useState(() => foodAiOn(owner))
  return <div data-testid="food-photo-settings">
    <div className="page-title" style={{ marginBottom: 4 }}>Food photos</div>
    <label className="food-switch"><span>Use photo recognition</span>
      <input type="checkbox" role="switch" checked={on} disabled={!foodAiAvailable} onChange={e => { setFoodAi(owner, e.target.checked); setOn(foodAiOn(owner)) }} /></label>
    <p className="page-sub">On: a copy of each food photo you add is sent through Bloom’s server to Google Gemini, which names the food. The photo’s own time and place are taken out first. Your meal history, sleep and location aren’t sent.</p>
    <p className="page-sub">Off: food photos aren’t sent. You can still add one and type its name.</p>
    <p className="page-sub">This is for this device. Bloom keeps the small picture here for up to seven days.</p>
  </div>
}
