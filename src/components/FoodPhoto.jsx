// One photo, one card (design: ChatGPT, Dec 25). Log food opens the camera;
// Bloom logs what it can tell and shows it on a small card with Change and
// Undo. Nothing here opens by itself.
import { useCallback, useEffect, useRef, useState } from 'react'
import { currentStorageUser } from '../lib/storage.js'
import { FOOD_AMOUNTS, localFoodTime, photoRecord, photoState, readLocalFoodTime } from '../lib/foodIntake.js'
import { guessFood, guessSlot, placeAt } from '../lib/foodGuess.js'
import { foodAiReady, foodAiOn, setFoodAi, openFoodPhoto, readFoodPhotoContents } from '../lib/foodPhoto.js'
import { readFoodPhoto, removeFoodPhoto, writeFoodPhoto } from '../lib/foodPhotoCache.js'
import { getSavedPlaces } from '../lib/places.js'
import { spotKind, spotName } from '../lib/placeNames.js'
import './foodPhoto.css'

export const FOOD_AI_LINE = 'Photo recognition uses Google Gemini'
const NOT_YET = 'Photo recognition isn’t available yet.'
// Whether photos can be read at all: null until the server has said.
export function useFoodAi() {
  const [ok, setOk] = useState(null)
  useEffect(() => { let live = true; foodAiReady().then(v => { if (live) setOk(v) }); return () => { live = false } }, [])
  return ok
}
// What the food log says under its photo buttons.
export function FoodAiLine({ owner }) {
  const ok = useFoodAi()
  return ok == null ? null : ok ? (foodAiOn(owner) ? <p className="mind-sub">{FOOD_AI_LINE}</p> : null) : <p className="mind-sub">{NOT_YET} You can add a photo and name it yourself.</p>
}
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

  // An "I ate" within an hour and a half that says no more than that. A photo of
  // a meal may be the same one: you're asked, and nothing is joined by itself.
  const ateNear = (at) => Object.values(foodsNow.current || {}).find(r => r.foodNameMissing && !r.guess && r.eatenAt != null && Math.abs(r.eatenAt - at) < 90 * 60000)
  const settle = async (job, read, tried) => {
    const draft = guessFood({ id: job.id, read, facts: job.facts, source: job.source, addedAt: job.addedAt, entries: foodsNow.current, ...context() })
    const near = draft.eatenAt != null ? ateNear(draft.eatenAt) : null
    const record = photoRecord({ ...draft, ...(near ? { eatenAt: null, maybe: near.id } : {}), recordedAt: job.saved?.recordedAt })
    record.updatedAt = Math.max(record.updatedAt, (job.saved?.updatedAt || 0) + 1)
    if ((await save(record.id, record, job.saved?.updatedAt ?? null)) === false) throw new Error('Write failed')
    writeFoodPhoto(job.owner, record.id, record.photoAt, job.image, allowed(job.owner)).catch(() => {})
    if (record.eatenAt != null) logged.current?.()
    return { step: 'card', image: job.image, record, tried }
  }
  const go = async (job, withAi) => {
    const mine = ++run.current
    try {
      if (withAi) {
        // Its time is kept first, so closing Bloom now loses nothing.
        const first = await settle(job, null, true)
        job = { ...job, saved: first.record }
        if (mine !== run.current) return
        setView({ step: 'reading', image: job.image, record: first.record })
        const read = await readFoodPhotoContents(job.image, job.owner)
        // Undone or replaced while it was being read, or another account now.
        if (mine !== run.current || job.owner !== currentStorageUser()) return
        const next = read ? await settle(job, read, true) : first
        if (mine === run.current) setView(next)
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
      const same = Object.values(foodsNow.current || {}).find(r => r.id === photo.id || r.guess?.photo === photo.id)
      if (same) { setView({ step: 'card', image: photo.image, record: same, already: true }); return }
      const job = { ...photo, owner, addedAt }
      if (!(await foodAiReady())) { if (mine === run.current) go(job, false) }
      else if (foodAiOn(owner)) go(job, true)
      else setView({ step: 'consent', job })
    } catch { if (mine === run.current) setView({ step: 'problem' }) }
  }
  const close = useCallback(() => { run.current++; setView(null) }, [])
  // apart: you've said it isn't the "I ate" beside it.
  const change = async (record, patch, apart = false) => {
    const near = record.eatenAt == null && patch.eatenAt != null && !apart ? ateNear(patch.eatenAt) : null
    const next = photoRecord({ ...record, maybe: '', ...patch, ...(near ? { maybe: near.id, eatenAt: null } : {}) }, { now: Math.max(Date.now(), record.updatedAt + 1) })
    try {
      if ((await save(next.id, next, record.updatedAt)) === false) throw new Error('Write failed')
      if (next.eatenAt != null) logged.current?.()
      setView(v => ({ ...v, step: 'card', record: next, already: false, problem: '' }))
    } catch (e) { setView(v => ({ ...v, problem: /another screen/.test(e?.message) ? 'This changed on another screen. Close it and open it again.' : 'That didn’t save. Try again.' })) }
  }
  // The same meal as that "I ate": its time and meal stay as you said them, and
  // the photo and its name join it.
  const join = async () => {
    const { record, image } = view, ate = foodsNow.current?.[record.maybe]
    if (!ate) { change(record, { eatenAt: record.photoAt, answer: 'yes' }, true); return }
    try {
      const next = photoRecord({ ...record, id: ate.id, slot: ate.slot, eatenAt: ate.eatenAt, recordedAt: ate.recordedAt, maybe: '', answer: 'yes', timeFrom: 'you', checked: [...new Set([...record.checked, 'slot', 'when'])] }, { now: Math.max(Date.now(), ate.updatedAt + 1) })
      if ((await save(ate.id, next, ate.updatedAt)) === false || (await save(record.id, null, record.updatedAt)) === false) throw new Error('Write failed')
      const owner = currentStorageUser()
      removeFoodPhoto(owner, record.id, allowed(owner)).then(() => image && writeFoodPhoto(owner, next.id, next.photoAt, image, allowed(owner))).catch(() => {})
      setView(v => ({ ...v, step: 'card', record: next, before: ate, problem: '' }))
    } catch { setView(v => ({ ...v, problem: 'That didn’t save. Try again.' })) }
  }
  const guessAgain = (at, r) => {
    const c = context()
    return { slot: guessSlot({ at, nights: c.nights, entries: foods, skipId: r.id }).slot, place: placeAt({ at, stops: c.stops }) }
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
  else if (view?.step === 'sheet') ui = <FoodSheet view={view} guessAgain={guessAgain} onSave={patch => change(view.record, patch)} onUndo={undo} onClose={close} />
  else if (view) ui = <FoodCard view={view} onChange={() => setView(v => ({ ...v, step: 'sheet' }))} onUndo={undo} onClose={close}
    ate={view.record?.maybe ? foods?.[view.record.maybe] : null} onJoin={join} onApart={() => change(view.record, { eatenAt: view.record.photoAt, answer: 'yes' }, true)}
    onNow={() => {
      const at = Date.now(), r = view.record, g = guessAgain(at, r)
      change(r, { eatenAt: at, timeFrom: 'you', answer: 'yes', checked: [...new Set([...r.checked, 'when'])], ...(r.checked.includes('slot') ? {} : { slot: g.slot }), ...(r.checked.includes('place') ? {} : { place: g.place?.name || '', placeNear: !!g.place?.near }) })
    }}
    onAnswer={a => change(view.record, a === 'yes' ? { answer: 'yes', eatenAt: view.record.timeFrom === 'added' ? null : view.record.photoAt } : { answer: a })} />
  return { ui, edit, open: (camera, { onPicked, onLogged } = {}) => pick(camera, (f, c) => { logged.current = onLogged || null; onPicked?.(); add(f, c) }) }
}

function Consent({ onAi, onLocal, onClose, local = 'Log without AI' }) {
  return <div className="mind-scrim"><div className="mind-sheet food-consent" role="dialog" aria-label="Photo recognition">
    <button type="button" className="food-x" aria-label="Close" onClick={onClose}>×</button>
    <p>Bloom can identify food in your photo using Google Gemini. Only a copy of the photo is sent through Bloom’s server; your meal history, sleep and location aren’t sent. You can also log food without AI.</p>
    <p>Google processes the photo to identify food. It doesn’t use photos sent through Bloom’s configured service to improve its products, but may retain them briefly for safety and legal reasons. Avoid including people, addresses or other private details. <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">Google’s terms</a></p>
    <button type="button" className="food-btn" data-main="" onClick={onAi}>Use photo recognition</button>
    <button type="button" className="food-btn" onClick={onLocal}>{local}</button>
  </div></div>
}

function FoodCard({ view, ate, onChange, onUndo, onAnswer, onNow, onJoin, onApart, onClose }) {
  const { step, record: r, image, already, tried, problem } = view
  const busy = step === 'opening' || step === 'reading', state = r && !busy ? photoState(r) : ''
  // Only a finished card goes by itself, after 45 seconds, and not once you've
  // touched it or moved into it. One with a question stays. Either way the
  // entry is in Log food.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (state !== 'eaten' || problem || held) return
    const t = setTimeout(onClose, 45000)
    return () => clearTimeout(t)
  }, [state, r?.updatedAt, problem, held, onClose])
  // How tall it is, so Bloom's Undo note can sit just above it.
  const box = useRef(null)
  useEffect(() => {
    const root = document.documentElement, size = () => root.style.setProperty('--food-card-h', `${box.current?.offsetHeight || 0}px`)
    const watch = new ResizeObserver(size)
    size(); watch.observe(box.current)
    return () => { watch.disconnect(); root.style.removeProperty('--food-card-h') }
  }, [])
  const added = r && `Photo ${r.timeFrom === 'added' ? 'added' : 'taken'} ${sameDay(r.photoAt, Date.now()) ? 'at ' : ''}${whenWords(r.photoAt)}`
  let name = 'Food photo', line = '', note = '', ask = false, first = 'Change'
  if (busy) { name = step === 'reading' ? 'Looking at your photo…' : 'Opening your photo…'; note = step === 'reading' ? FOOD_AI_LINE : '' }
  else if (step === 'problem') { name = 'That photo couldn’t be saved'; line = 'Try again, or type it in Log food.' }
  else {
    name = r.foodNameMissing ? 'Food photo' : r.food
    if (state === 'eaten') { line = [SLOT_WORD[r.slot], whenWords(r.eatenAt), whereWords(r)].filter(Boolean).map((w, i) => <span key={i}>{i ? ' · ' : ''}<span className={w.length < 22 ? 'food-part' : ''}>{w}</span></span>); note = already ? 'Already in your food log' : r.inferred && !r.checked?.length ? 'Logged from your photo' : 'Saved' }
    else if (state === 'unread') { name = 'Food photo saved'; line = tried ? 'Bloom couldn’t identify the food yet.' : added; first = 'Add a name' }
    else if (state === 'when') { line = added; note = 'Not counted until you set when you had it'; first = 'Set time' }
    else if (state === 'same') line = ate ? `Is this the meal you logged at ${whenWords(ate.eatenAt)}?` : 'Did you eat or drink this?'
    else if (state === 'ask') { line = 'Did you eat or drink this?'; ask = true }
    else { line = added; note = state === 'no' ? 'Just a photo. Not counted.' : 'Not counted yet' }
  }
  return <section ref={box} className="food-card" onPointerDown={() => setHeld(true)} onFocus={() => setHeld(true)} role="status" aria-label="Food photo" data-testid="food-card" data-state={state || step}>
    <div className="food-card-top">
      {image ? <img src={image} alt="" /> : <span className="food-thumb" aria-hidden="true" />}
      <div className="food-card-words"><b>{name}</b>{line && <span>{line}</span>}{note && <small>{note}</small>}{problem && <small role="alert">{problem}</small>}</div>
      {!busy && <button type="button" className="food-x" aria-label="Close" onClick={onClose}>×</button>}
    </div>
    {ask ? <div className="food-btns" data-three="">
      <button type="button" className="food-btn" onClick={() => onAnswer('yes')}>Yes</button>
      <button type="button" className="food-btn" onClick={() => onAnswer('notyet')}>Not yet</button>
      <button type="button" className="food-btn" onClick={() => onAnswer('no')}>No, just a photo</button>
    </div> : state === 'same' ? <div className="food-btns">
      <button type="button" className="food-btn" onClick={onJoin}>Same meal</button>
      <button type="button" className="food-btn" onClick={onApart}>Separate meal</button>
    </div> : step !== 'problem' && step !== 'opening' && <div className="food-btns" data-three={state === 'when' ? '' : undefined}>
      {state === 'when' && <button type="button" className="food-btn" onClick={onNow}>Just now</button>}
      {!busy && <button type="button" className="food-btn" onClick={onChange}>{first}</button>}
      {!already && <button type="button" className="food-btn" onClick={onUndo}>Undo</button>}
    </div>}
    {(ask || state === 'same') && <button type="button" className="food-quiet" onClick={onUndo}>Remove photo</button>}
  </section>
}

function FoodSheet({ view, guessAgain, onSave, onUndo, onClose }) {
  const { record: r, image, problem } = view, open = r.eatenAt == null
  const start = {
    food: r.foodNameMissing ? '' : r.food, slot: r.slot, place: r.place || '', amount: r.answer === 'no' ? 'none' : r.amount || '',
    // The photo's own time is only a suggestion: it counts once you save it as eaten.
    when: localFoodTime(r.eatenAt ?? (r.timeFrom !== 'added' ? r.photoAt : null)),
  }
  const [d, setD] = useState(start)
  const [touched, setTouched] = useState([])
  const [need, setNeed] = useState('')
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
  // ate: you said so, by saving it as eaten (or it already was).
  const saveIt = (ate) => {
    const none = d.amount === 'none', at = readLocalFoodTime(d.when)
    const changed = touched.filter(k => d[k] !== start[k])
    // Untouched, the exact moment stays; the field only holds minutes.
    const eatenAt = none || !ate ? null : d.when === start.when ? r.eatenAt ?? (at == null ? null : r.photoAt) : at
    if (ate && !none && eatenAt == null) { setNeed('Choose when you had it.'); return }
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
    {(problem || need) && <p role="alert" className="food-problem">{problem || need}</p>}
    {open && d.amount !== 'none' ? <div className="food-btns">
      <button type="button" className="food-btn" data-main="" onClick={() => saveIt(true)}>Save as eaten</button>
      <button type="button" className="food-btn" onClick={() => saveIt(false)}>Save, not eaten</button>
    </div> : <div className="food-btns"><button type="button" className="food-btn" data-main="" onClick={() => saveIt(true)}>Save</button><button type="button" className="food-btn" onClick={onUndo}>Remove</button></div>}
    {open && d.amount !== 'none' && <button type="button" className="food-quiet" onClick={onUndo}>Remove photo</button>}
  </div></div>
}

// Settings → More → Food photos. Turning it on goes through the same choice.
export function FoodPhotoSettings() {
  const owner = currentStorageUser(), ok = useFoodAi()
  const [on, setOn] = useState(() => foodAiOn(owner))
  const [asking, setAsking] = useState(false)
  const turn = (v) => { setFoodAi(owner, v); setOn(foodAiOn(owner)); setAsking(false) }
  return <div data-testid="food-photo-settings">
    <div className="page-title" style={{ marginBottom: 4 }}>Food photos</div>
    {ok === false && !on ? <p className="page-sub">{NOT_YET} Food photos aren’t sent anywhere. You can add one and type its name.</p> : <>
      <label className="food-switch"><span>Use photo recognition</span>
        <input type="checkbox" role="switch" checked={on} disabled={ok !== true && !on} onChange={e => (e.target.checked ? setAsking(true) : turn(false))} /></label>
      {ok === false && <p className="page-sub">{NOT_YET} Food photos aren’t sent anywhere for now.</p>}
      <p className="page-sub">On: a copy of each food photo you add is sent through Bloom’s server to Google Gemini, which names the food. The photo’s own time and place are taken out first. Your meal history, sleep and location aren’t sent.</p>
      <p className="page-sub">Off: food photos aren’t sent. You can still add one and type its name.</p>
    </>}
    <p className="page-sub">{ok === false && !on ? '' : 'This is for this device. '}Bloom keeps the small picture on this device for up to seven days.</p>
    {asking && <Consent local="Keep it off" onAi={() => turn(true)} onLocal={() => setAsking(false)} onClose={() => setAsking(false)} />}
  </div>
}
