// A photo on its way into Log food (components/FoodLog.jsx). While Bloom can't
// read photos, or once you've typed the food, it simply joins what's on that
// sheet. A food you typed comes here too, once it's saved, to have its calories
// and nutrients filled in. When it can be read, and you've said yes, Bloom logs what it can tell
// and shows it on a small card with Change and Undo. Nothing here opens by itself.
import { useCallback, useEffect, useRef, useState } from 'react'
import { currentStorageUser } from '../lib/storage.js'
import { knownNutrition, nutritionWords, photoRecord, photoState } from '../lib/foodIntake.js'
import { guessFood, guessSlot, nutritionFrom, placeAt } from '../lib/foodGuess.js'
import { foodAiAsked, foodAiKnown, foodAiReady, foodAiOn, setFoodAi, setFoodAiAsked, openFoodPhoto, readFoodPhotoContents, readFoodWords } from '../lib/foodPhoto.js'
import { removeFoodPhoto, writeFoodPhoto } from '../lib/foodPhotoCache.js'
import { getSavedPlaces } from '../lib/places.js'
import { spotKind, spotName } from '../lib/placeNames.js'
import { savePhoto } from '../lib/photos.js'
import { cutFace } from './PhotoFace.jsx'
import './foodPhoto.css'

export const FOOD_AI_LINE = 'Uses Gemma on Cloudflare'
const NOT_YET = 'Bloom can’t fill in food yet.'
// Whether photos can be read at all: null until the server has said.
export function useFoodAi() {
  const [ok, setOk] = useState(null)
  useEffect(() => { let live = true; foodAiReady().then(v => { if (live) setOk(v) }); return () => { live = false } }, [])
  return ok
}
export const SLOT_WORD = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', meal: 'Meal' }
// The small round picture for the timeline, kept in your account with the meal
// (the whole photo stays on this device). → { face, crop } to put on the entry.
export async function mealFace(image, crop = null, box = null) {
  try { const cut = await cutFace(image, crop, box); return { face: savePhoto(cut.data), crop: cut.crop } } catch { return {} }
}
const clockOf = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
// The day too, when it wasn't today.
export function whenWords(ms, now = Date.now()) {
  if (sameDay(ms, now)) return clockOf(ms)
  const far = new Date(ms).getFullYear() !== new Date(now).getFullYear()
  return `${new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric', ...(far ? { year: 'numeric' } : {}) })}, ${clockOf(ms)}`
}
const whereWords = r => r.place ? (r.placeNear ? 'Near ' : '') + r.place : ''

// Asks the phone for a photo: its own menu offers the camera and the library.
// Has to run inside the tap itself.
export function pickPhoto(onFile) {
  document.getElementById('food-photo-input')?.remove()
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', id: 'food-photo-input', hidden: true })
  input.setAttribute('aria-label', 'Food photo')
  input.onchange = () => { const f = input.files?.[0]; input.remove(); if (f) onFile(f) }
  document.body.appendChild(input)
  input.click()
}

// foods: the log's entries. save(id, record | null, updatedAt it replaces).
// known(): { nights, stops } as they are now. onChange(record, image): open it in Log food.
export function useFoodPhoto({ foods, save, known, onChange }) {
  const [view, setView] = useState(null)   // { step: 'consent' | 'opening' | 'reading' | 'card' | 'problem', image, record, ... }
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
  const settle = async (job, read) => {
    const draft = guessFood({ id: job.id, read, facts: job.facts, source: job.source, addedAt: job.addedAt, entries: foodsNow.current, ...context() })
    const near = draft.eatenAt != null ? ateNear(draft.eatenAt) : null
    // Cut once, and again only if the reader said where the food is.
    const face = job.saved?.face && !draft.box ? { face: job.saved.face, crop: job.saved.crop } : await mealFace(job.image, null, draft.box)
    const record = photoRecord({ ...draft, ...face, ...(near ? { eatenAt: null, maybe: near.id } : {}), recordedAt: job.saved?.recordedAt })
    record.updatedAt = Math.max(record.updatedAt, (job.saved?.updatedAt || 0) + 1)
    if ((await save(record.id, record, job.saved?.updatedAt ?? null)) === false) throw new Error('Write failed')
    writeFoodPhoto(job.owner, record.id, record.photoAt, job.image, allowed(job.owner)).catch(() => {})
    if (record.eatenAt != null) logged.current?.()
    return { step: 'card', image: job.image, record }
  }
  const go = async (job) => {
    const mine = ++run.current
    setView({ step: 'opening', image: job.image })
    try {
      // Its time is kept first, so closing Bloom now loses nothing.
      const first = await settle(job, null)
      job = { ...job, saved: first.record }
      if (mine !== run.current) return
      setView({ step: 'reading', image: job.image, record: first.record })
      const read = await readFoodPhotoContents(job.image, job.owner)
      // Undone or replaced while it was being read, or another account now.
      if (mine !== run.current || job.owner !== currentStorageUser()) return
      const next = read ? await settle(job, read) : first
      if (mine === run.current) setView(next)
    } catch { if (mine === run.current) setView({ step: 'problem' }) }
  }
  // A photo picked on the Log food sheet.
  //   → { same: entry } it's already in the log
  //   → { photo, image } for the sheet to add to what's on it; nothing is saved
  //   → null: Bloom is reading it, or asking whether it may, and the sheet closes
  // typed: you've said what it was, so there is nothing to read.
  // wait: finish this one first; more photos are coming.
  const take = async (file, { typed = false, wait = false, onLogged = null, onLocal = null } = {}) => {
    const mine = ++run.current, owner = currentStorageUser(), addedAt = Date.now()
    const opened = await openFoodPhoto(file)
    const same = Object.values(foodsNow.current || {}).find(r => r.id === opened.id || r.guess?.photo === opened.id)
    if (same) return { same }
    const job = { ...opened, owner, addedAt }
    const plain = () => ({ image: job.image, photo: guessFood({ id: job.id, facts: job.facts, source: job.source, addedAt, entries: foodsNow.current, ...context() }) })
    if (typed || !(await foodAiReady()) || mine !== run.current) return plain()
    logged.current = onLogged
    if (foodAiOn(owner)) { const read = go(job); if (wait) await read }
    else setView({ step: 'consent', job, onLocal: () => { setFoodAiAsked(owner); setView(null); onLocal?.(plain()) } })
    return null
  }
  // The estimate from the last time you had it, if there is one.
  const recall = record => {
    if (record.nutrition || record.eatenAt == null || record.foodNameMissing || record.labelKcal != null) return record
    const nutrition = knownNutrition(foodsNow.current, record.food)
    return nutrition ? { ...record, nutrition } : record
  }
  // A typed food that has just been saved: one usual portion of it is worked out
  // and added. → true when the card has it, with its own Undo.
  // before: the entry it replaced; also: puts back what saving it had answered.
  const fill = (record, { before = null, also = null } = {}) => {
    const owner = currentStorageUser()
    if (record.nutrition || record.eatenAt == null || record.foodNameMissing || record.labelKcal != null || !foodAiKnown()) return false
    const work = async () => {
      const mine = ++run.current, was = { record, before, also, typed: true }
      setView({ ...was, step: 'reading' })
      const read = await readFoodWords(record.food, owner)
      if (mine !== run.current || owner !== currentStorageUser()) return
      const nutrition = nutritionFrom(read)
      if (!nutrition) { setView({ ...was, step: 'card' }); return }
      const next = { ...record, nutrition, updatedAt: Math.max(Date.now(), record.updatedAt + 1) }
      try {
        if ((await save(next.id, next, record.updatedAt)) === false) throw new Error('Write failed')
        if (mine === run.current) setView({ ...was, step: 'card', record: next })
      } catch { if (mine === run.current) setView({ ...was, step: 'card', problem: 'The estimate didn’t save.' }) }
    }
    if (foodAiOn(owner)) { work(); return true }
    if (foodAiAsked(owner)) return false
    setFoodAiAsked(owner)
    setView({ step: 'consent', job: { owner }, onYes: work, onLocal: () => setView(null) })
    return false
  }
  const close = useCallback(() => { run.current++; setView(null) }, [])
  // apart: you've said it isn't the "I ate" beside it.
  const change = async (record, patch, apart = false) => {
    const near = record.eatenAt == null && patch.eatenAt != null && !apart ? ateNear(patch.eatenAt) : null
    const next = photoRecord({ ...record, maybe: '', ...patch, ...(near ? { maybe: near.id, eatenAt: null } : {}) }, { now: Math.max(Date.now(), record.updatedAt + 1) })
    try {
      if ((await save(next.id, next, record.updatedAt)) === false) throw new Error('Write failed')
      if (next.eatenAt != null) logged.current?.()
      setView(v => ({ ...v, step: 'card', record: next, problem: '' }))
    } catch (e) { setView(v => ({ ...v, problem: /another screen/.test(e?.message) ? 'This changed on another screen. Close it and open it again.' : 'That didn’t save. Try again.' })) }
  }
  // The same meal as that "I ate": its time and meal stay as you said them, and
  // the photo and its name join it.
  const join = async () => {
    const { record, image } = view, ate = foodsNow.current?.[record.maybe]
    if (!ate) { change(record, { eatenAt: record.photoAt, answer: 'yes' }, true); return }
    try {
      const next = photoRecord({ ...record, icon: record.icon || ate.icon, id: ate.id, slot: ate.slot, eatenAt: ate.eatenAt, recordedAt: ate.recordedAt, maybe: '', answer: 'yes', timeFrom: 'you', checked: [...new Set([...record.checked, 'slot', 'when'])] }, { now: Math.max(Date.now(), ate.updatedAt + 1) })
      if ((await save(ate.id, next, ate.updatedAt)) === false || (await save(record.id, null, record.updatedAt)) === false) throw new Error('Write failed')
      const owner = currentStorageUser()
      removeFoodPhoto(owner, record.id, allowed(owner)).then(() => image && writeFoodPhoto(owner, next.id, next.photoAt, image, allowed(owner))).catch(() => {})
      setView(v => ({ ...v, step: 'card', record: next, before: ate, problem: '' }))
    } catch { setView(v => ({ ...v, problem: 'That didn’t save. Try again.' })) }
  }
  // The meal and the place that go with a time.
  const infer = (at, skipId = null) => {
    const c = context()
    return { slot: guessSlot({ at, nights: c.nights, entries: foods || {}, skipId }).slot, place: placeAt({ at, stops: c.stops }) }
  }
  const undo = async () => {
    const { record, before, also } = view
    run.current++
    try {
      if ((await save(record.id, before ? { ...before, updatedAt: Math.max(Date.now(), record.updatedAt + 1) } : null, record.updatedAt)) === false) throw new Error('Write failed')
      const owner = currentStorageUser()
      if (!before) removeFoodPhoto(owner, record.id, allowed(owner)).catch(() => {})
      also?.()
      setView(null)
    } catch { setView(v => ({ ...v, step: 'card', problem: 'That didn’t undo. Try again.' })) }
  }

  let ui = null
  if (view?.step === 'consent') ui = <Consent onAi={() => { setFoodAi(view.job.owner, true); if (view.onYes) view.onYes(); else go(view.job) }} onLocal={view.onLocal} onClose={close} />
  else if (view) ui = <FoodCard view={view} onChange={() => { close(); onChange(view.record, view.image) }} onUndo={undo} onClose={close}
    ate={view.record?.maybe ? foods?.[view.record.maybe] : null} onJoin={join} onApart={() => change(view.record, { eatenAt: view.record.photoAt, answer: 'yes' }, true)}
    onNow={() => {
      const at = Date.now(), r = view.record, g = infer(at, r.id)
      change(r, { eatenAt: at, timeFrom: 'you', answer: 'yes', checked: [...new Set([...r.checked, 'when'])], ...(r.checked.includes('slot') ? {} : { slot: g.slot }), ...(r.checked.includes('place') ? {} : { place: g.place?.name || '', placeNear: !!g.place?.near }) })
    }}
    onAnswer={a => change(view.record, a === 'yes' ? { answer: 'yes', eatenAt: view.record.timeFrom === 'added' ? null : view.record.photoAt } : { answer: a })} />
  return { ui, take, infer, ateNear, recall, fill, askSame: (record, image) => setView({ step: 'card', record, image }) }
}

function Consent({ onAi, onLocal, onClose, local = 'Log without AI' }) {
  return <div className="mind-scrim"><div className="mind-sheet food-consent" role="dialog" aria-label="Fill in food">
    <button type="button" className="food-x" aria-label="Close" onClick={onClose}>×</button>
    <p>Bloom can fill in the food, calories and nutrients using Gemma, an open AI model run by a company called Cloudflare, from a photo or from what you type. Only a copy of the photo, or the food you typed, is sent through Bloom’s server. Your meal history, sleep and location aren’t sent.</p>
    <p>Cloudflare says it doesn’t train AI on what’s sent. <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noreferrer">How Cloudflare handles data</a></p>
    <button type="button" className="food-btn" data-main="" onClick={onAi}>Fill it in for me</button>
    <button type="button" className="food-btn" onClick={onLocal}>{local}</button>
  </div></div>
}

function FoodCard({ view, ate, onChange, onUndo, onAnswer, onNow, onJoin, onApart, onClose }) {
  const { step, record: r, image, problem, typed } = view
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
  const facts = state === 'eaten' ? nutritionWords(r) : null
  if (busy && typed) { name = r.food; line = 'Filling in calories and nutrients…'; note = FOOD_AI_LINE }
  else if (busy) { name = step === 'reading' ? 'Looking at your photo…' : 'Opening your photo…'; note = step === 'reading' ? FOOD_AI_LINE : '' }
  else if (step === 'problem') { name = 'That photo couldn’t be saved'; line = 'Try again, or type it in Log food.' }
  else {
    name = r.foodNameMissing ? 'Food photo' : r.food
    if (state === 'eaten') { line = [SLOT_WORD[r.slot], whenWords(r.eatenAt), whereWords(r)].filter(Boolean).map((w, i) => <span key={i}>{i ? ' · ' : ''}<span className={w.length < 22 ? 'food-part' : ''}>{w}</span></span>); note = facts ? `Estimated${facts.portion ? ` for ${facts.portion}` : ''}` : typed ? 'Saved. Bloom couldn’t estimate this one.' : r.inferred && !r.checked?.length ? 'Logged from your photo' : 'Saved' }
    else if (state === 'unread') { name = 'Food photo saved'; line = 'Bloom couldn’t identify the food yet.'; first = 'Add a name' }
    else if (state === 'when') { line = added; note = 'Not counted until you set when you had it'; first = 'Set time' }
    else if (state === 'same') line = ate ? `Is this the meal you logged at ${whenWords(ate.eatenAt)}?` : 'Did you eat or drink this?'
    else if (state === 'ask') { line = 'Did you eat or drink this?'; ask = true }
    else { line = added; note = state === 'no' ? 'Just a photo. Not counted.' : 'Not counted yet' }
  }
  return <section ref={box} className="food-card" onPointerDown={() => setHeld(true)} onFocus={() => setHeld(true)} role="status" aria-label={typed ? 'Food' : 'Food photo'} data-testid="food-card" data-state={state || step}>
    <div className="food-card-top">
      {image ? <img src={image} alt="" /> : !typed && <span className="food-thumb" aria-hidden="true" />}
      <div className="food-card-words"><b>{name}</b>{line && <span>{line}</span>}{facts && <span className="food-facts" data-testid="food-facts">{facts.main}</span>}{note && <small>{note}</small>}{problem && <small role="alert">{problem}</small>}</div>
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
      <button type="button" className="food-btn" onClick={onUndo}>Undo</button>
    </div>}
    {(ask || state === 'same') && <button type="button" className="food-quiet" onClick={onUndo}>Remove photo</button>}
  </section>
}

// Settings → Food. Turning it on goes through the same choice.
export function FoodPhotoSettings() {
  const owner = currentStorageUser(), ok = useFoodAi()
  const [on, setOn] = useState(() => foodAiOn(owner))
  const [asking, setAsking] = useState(false)
  const turn = (v) => { setFoodAi(owner, v); setOn(foodAiOn(owner)); setAsking(false) }
  return <div data-testid="food-photo-settings">
    <div className="page-title" style={{ marginBottom: 4 }}>Food</div>
    {ok === false && !on ? <p className="page-sub">{NOT_YET} Nothing is sent anywhere. You can still log food by typing it.</p> : <>
      <label className="food-switch"><span>Fill in food for me</span>
        <input type="checkbox" role="switch" checked={on} disabled={ok !== true && !on} onChange={e => (e.target.checked ? setAsking(true) : turn(false))} /></label>
      {ok === false && <p className="page-sub">{NOT_YET} Nothing is sent for now.</p>}
      <p className="page-sub">On: each food photo you add, or the food you type, is sent through Bloom’s server to Gemma, an open AI model run by Cloudflare, which estimates the calories and nutrients. A photo’s own time and place are taken out first. Your meal history, sleep and location aren’t sent.</p>
      <p className="page-sub">Off: nothing is sent. You can still log food, without calories or nutrients.</p>
    </>}
    <p className="page-sub">{ok === false && !on ? '' : 'This is for this device. '}Bloom keeps the small picture on this device for up to seven days. The round one on your timeline is saved in your account with the meal.</p>
    {asking && <Consent local="Keep it off" onAi={() => turn(true)} onLocal={() => setAsking(false)} onClose={() => setAsking(false)} />}
  </div>
}
