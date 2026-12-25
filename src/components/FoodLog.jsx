// "Log food": the one place food is logged, opened by the blob's food button,
// by "Log it" on "Have you had lunch?", and for changing an entry.
//
// Vivian, Dec 25: "Overwhelming interface and the text box is cut off for when
// eaten. tapping the empty space above should exit this screen." So: what it
// was, a photo if you like, the meal and time Bloom worked out, and Save. The
// rest is under More.
//
// Closing it saves nothing and loses nothing: what you'd started is there the
// next time it's opened. Only Save writes, and Save has an Undo.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { currentStorageUser } from '../lib/storage.js'
import { writeFoodPhoto, readFoodPhoto, removeFoodPhoto } from '../lib/foodPhotoCache.js'
import { foodAiOn } from '../lib/foodPhoto.js'
import { FOOD_AMOUNTS, FOOD_SLOTS, calorieEstimate, foodAmount, localFoodTime, suggestLabelCalories } from '../lib/foodIntake.js'
import { draftOf, draftTime, isStarted, newDraft, setDraft, toRecord, willCount, withPhoto, withoutPhoto } from '../lib/foodDraft.js'
import { FOOD_AI_LINE, SLOT_WORD, pickPhoto, useFoodAi, whenWords } from './FoodPhoto.jsx'
import { InlineIcon } from './IconPicker.jsx'
import TimeField from './TimeField.jsx'
import DateField from './DateField.jsx'
import useVisibleViewport from './useVisibleViewport.js'

const CLUES = { wake: 'how long you’d been up', usual: 'when you usually eat', logged: 'what was already logged', food: 'the food', clock: 'the time of day' }
const savedWhen = r => r.eatenAt != null ? whenWords(r.eatenAt) : `Photo ${whenWords(r.photoAt)} · ${r.answer === 'no' ? 'not eaten' : 'not confirmed'}`

// entries:  the food log
// drafts:   a ref that outlives the sheet: { key: what was started and not saved }
// editId:   open this entry; startId: an entry to finish, unless something was started
// photo:    { photo, image } to begin with
// dayAt:    a time on an earlier day it was opened from; it starts there
// ask:      { slot, reason, onNo, onNever } when "Have you eaten?" opened it
// infer(at) → { slot, place }; takePhoto(file, typed) (FoodPhoto.jsx); nearAte(at) → an "I ate" close to it
// onSave(record, the entry it replaces, image) → false when it wasn't written
export default function FoodLog({ entries = {}, drafts, editId = null, startId = null, photo = null, image = '', dayAt = null, ask = null, infer, takePhoto, nearAte, onSave, onRemove, onClose }) {
  const owner = useRef(currentStorageUser()).current
  // Still yours, and the entry hasn't changed since.
  const kept = d => d && d.owner === owner && (d.updatedAt ?? null) === (entries[d.id]?.updatedAt ?? null)
  // From an earlier day, only something started for that day comes back.
  const theDay = dayAt && localFoodTime(dayAt).split('T')[0]
  const started = () => Object.values(drafts.current).filter(v => kept(v) && (!theDay || v.day === theDay)).pop()
  const start = () => ({ ...newDraft({ now: dayAt || Date.now(), slot: ask?.slot || infer(dayAt || Date.now()).slot, keepSlot: !!ask }), mayBeBare: !!ask, ...(theDay ? { dayPicked: true } : {}) })
  const [first] = useState(() => {
    const left = editId ? [drafts.current[editId]].find(kept) : started(), entry = entries[editId || startId]
    const d = left || (entry ? { ...draftOf(entry), image } : start())
    return { d: photo ? joined(d, photo) : d, left: !!left && !photo }
  })
  const [d, setD] = useState(first.d)
  const [resumed, setResumed] = useState(first.left)
  const [when, setWhen] = useState(first.d.at == null && !first.d.time)   // the meal and time rows are open
  const [phase, setPhase] = useState('')   // 'photo' | 'label' | 'save'
  const [problem, setProblem] = useState('')
  const [labelNote, setLabelNote] = useState('')
  const [note, setNote] = useState('')
  const [many, setMany] = useState(4)
  const viewport = useVisibleViewport()
  const aiReady = useFoodAi()
  const access = { allowed: () => owner === currentStorageUser() }
  const live = useRef(true), busy = useRef(false), scan = useRef(0)
  const box = useRef(null), name = useRef(null), more = useRef(null), body = useRef(null), labelInput = useRef(null)

  const set = (key, value) => { setProblem(''); setNote(''); setD(v => setDraft(v, key, value, { infer: at => infer(at, v.id) })) }

  // Kept as you go, so nothing that closes the sheet can lose it.
  useEffect(() => {
    const { [d.key]: _, ...rest } = drafts.current
    drafts.current = isStarted(d) ? { ...rest, [d.key]: { ...d, owner } } : rest
  }, [d, drafts, owner])

  // The page stays where it was, and focus goes back to what opened this.
  useLayoutEffect(() => {
    live.current = true
    const y = window.scrollY, opener = document.activeElement
    if (!first.d.food) name.current?.focus({ preventScroll: true }); else box.current?.focus({ preventScroll: true })
    return () => {
      live.current = false; scan.current++
      const back = opener?.isConnected && opener !== document.body ? opener : document.querySelector('.rail-blob-btn')
      setTimeout(() => {
        if (document.activeElement === document.body || !document.activeElement) back?.focus({ preventScroll: true })
        if (window.scrollY !== y) window.scrollTo(0, y)
      })
    }
  }, [first])
  useEffect(() => {
    const key = e => {
      if (e.key === 'Escape') { e.preventDefault(); if (!busy.current) onClose(); return }
      if (e.key !== 'Tab') return
      const all = [...box.current.querySelectorAll('button, input, select, summary')].filter(x => !x.disabled && x.tabIndex >= 0 && x.offsetParent)
      const end = e.shiftKey ? all[0] : all[all.length - 1]
      if (document.activeElement === end || !box.current.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  // A saved photo's picture, while this device still has it.
  useEffect(() => {
    if (!d.savedPhoto || d.image) return
    let on = true
    readFoodPhoto(owner, d.id, d.photoAt, access).then(data => { if (on && data) setD(v => v.id === d.id && v.savedPhoto ? { ...v, image: data } : v) }).catch(() => {})
    return () => { on = false }
  }, [owner, d.id, d.savedPhoto])   // eslint-disable-line react-hooks/exhaustive-deps

  // Only a press that starts and ends on the space around the sheet closes it.
  const press = useRef(null)
  const onDown = e => { press.current = e.target === e.currentTarget ? [e.clientX, e.clientY] : null }
  const onTap = e => {
    const from = press.current
    press.current = null
    if (from && e.target === e.currentTarget && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 12 && !busy.current) onClose()
  }

  // A photo taken well away from an "I ate" isn't of that meal.
  function joined(v, { photo: p, image: picture }) {
    // One taken on another day is still of what you had on this one.
    if (theDay && v.day === theDay && localFoodTime(p.photoAt).split('T')[0] !== theDay && !v.touched.includes('when')) v = { ...v, touched: [...v.touched, 'when'] }
    const apart = v.bare && !v.touched.includes('when') && p.timeFrom !== 'added' && Math.abs(p.photoAt - v.at) >= 90 * 60000
    return withPhoto(apart ? { ...start(), food: v.food, touched: v.touched } : v, p, picture)
  }
  const show = next => {
    setD(next); setResumed(false); setProblem(''); setLabelNote(''); setNote(''); setWhen(!next.time)
    if (more.current) more.current.open = false
    if (body.current) body.current.scrollTop = 0
  }
  const select = r => show(drafts.current[r.id] && kept(drafts.current[r.id]) ? drafts.current[r.id] : draftOf(r))
  const drop = v => { const { [v.key]: _, ...rest } = drafts.current; drafts.current = rest }

  const addPhoto = () => pickPhoto(async file => {
    if (busy.current) return
    setPhase('photo'); setProblem('')
    try {
      const got = await takePhoto(file, !!d.food.trim() || (!!d.updatedAt && !d.bare))
      if (!live.current) return
      if (!got) { drop(d); return }
      if (got.same) { select(got.same); setNote('Already in your food log.') } else { setD(v => joined(v, got)); setResumed(false) }
    } catch { if (live.current) setProblem('That photo didn’t open. Try another, or type it.') }
    finally { if (live.current) setPhase('') }
  })
  const removePhoto = async () => {
    if (!d.savedPhoto) { setD(withoutPhoto); return }
    if (await removeFoodPhoto(owner, d.id, access)) setD(v => ({ ...v, image: '', savedPhoto: true })); else setProblem('The photo couldn’t be removed. Try again.')
  }

  async function readLabel(file) {
    if (!file) return
    const mine = ++scan.current
    setPhase('label'); setLabelNote('')
    try {
      const [{ readImageText }, { compressPhoto }] = await Promise.all([import('../lib/imageText.js'), import('../lib/photos.js')])
      const value = suggestLabelCalories(await readImageText(typeof file === 'string' ? file : await compressPhoto(file, { maxDim: 1440, quality: 0.82 })))
      if (!live.current || mine !== scan.current) return
      if (value == null) { setLabelNote('No single clear Calories value. Type what the package says.'); return }
      set('labelKcal', String(value))
      setLabelNote('Read from the photo. Check it against the package.')
    } catch { if (live.current && mine === scan.current) setLabelNote('Couldn’t read the label. You can type it.') }
    finally { if (live.current && mine === scan.current) setPhase('') }
  }

  const run = async (what, failed) => {
    if (busy.current || phase) return
    busy.current = true; setPhase('save'); setProblem('')
    try {
      if ((await what()) === false) throw new Error('Write failed')
      drop(d); onClose()
    } catch (e) { if (live.current) setProblem(/another screen/.test(e?.message) ? 'This changed on another screen. Close it and open it again.' : failed) }
    finally { busy.current = false; if (live.current) setPhase('') }
  }
  const save = () => {
    // "No" typed after "Have you eaten?" is a no, not a meal.
    if (ask?.onNo?.(d.food)) { drop(d); onClose(); return }
    let record
    try { record = toRecord(d) }
    catch (e) {
      setProblem(e.message)
      if (/time/.test(e.message)) setWhen(true); else if (/Type what/.test(e.message)) name.current?.focus(); else if (more.current) more.current.open = true
      return
    }
    const before = entries[d.id] || null
    // A photo of a meal close to an "I ate" may be the same one: you're asked.
    const near = d.guess && !d.bare && before?.eatenAt == null && record.eatenAt != null ? nearAte(record.eatenAt) : null
    if (near) record = { ...record, eatenAt: null, maybe: near.id }
    run(async () => {
      if ((await onSave(record, before, d.image)) === false) return false
      if (d.guess) { if (d.image && !d.savedPhoto) writeFoodPhoto(owner, record.id, record.photoAt, d.image, access).catch(() => {}) }
      else if (d.savedPhoto && record.eatenAt != null) removeFoodPhoto(owner, record.id, access).catch(() => {})
    }, 'That didn’t save. It’s still here; try again.')
  }

  const at = draftTime(d), counts = willCount(d)
  const line = [SLOT_WORD[d.slot], at != null ? whenWords(at) : 'add the time'].join(' · ')
  const estimate = calorieEstimate({ eatenAt: at, servings: foodAmount(d.servings), labelKcal: foodAmount(d.labelKcal), labelSource: d.labelConfirmed ? 'package-confirmed' : null })
  const others = Object.values(entries).filter(r => r?.id && r.food && r.id !== d.id).sort((a, b) => (b.eatenAt ?? b.photoAt) - (a.eatenAt ?? a.photoAt))
  const aside = (words, label, go) => <p className="food-note"><span>{words}</span>{label && <button type="button" onClick={go}>{label}</button>}</p>
  const why = d.guess && [
    ['Food', d.food && (d.touched.includes('food') || d.checked?.includes('food')) ? 'you' : d.guess.food ? 'the photo, read by Google Gemini' : 'not known'],
    ['Meal', d.touched.includes('slot') || d.checked?.includes('slot') ? 'you' : (d.guess.clues || []).length ? d.guess.clues.map(c => CLUES[c]).join(', ') : 'not clear enough to say'],
    ['Time', d.touched.includes('when') ? 'you' : { photo: 'saved in the photo', camera: 'when you took it', added: 'when you added the photo; the photo has no time', you: 'you' }[d.timeFrom]],
    ['Place', d.touched.includes('place') || d.checked?.includes('place') ? 'you' : d.place ? 'your places' : 'not known'],
  ]
  return <div className="mind-scrim food-scrim" style={viewport} data-testid="food-scrim" onPointerDown={onDown} onClick={onTap}>
    <div className="mind-sheet food-sheet" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Log food">
      <div className="food-head"><div className="mind-title">Log food</div><button type="button" className="food-x" aria-label="Close" onClick={() => !busy.current && onClose()}>×</button></div>
      <div className="food-body" ref={body}><fieldset disabled={phase === 'save'}>
        <div className="food-what">
          <input ref={name} aria-label="Food" value={d.food} maxLength={100} placeholder="What did you have?" autoComplete="off" enterKeyHint="done"
            onChange={e => set('food', e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
          {d.savedPhoto ? d.image && <img src={d.image} alt="Food photo" />
            : <button type="button" className="food-shoot" aria-label={d.image ? 'Change photo' : 'Add a photo'} aria-busy={phase === 'photo'} disabled={phase === 'photo'} onClick={addPhoto}>
              {d.image ? <img src={d.image} alt="" /> : <InlineIcon id="camera" size={24} />}</button>}
        </div>
        {note ? aside(note)
          : resumed ? aside('This isn’t saved yet.', 'Start over', () => { drop(d); show(start()) })
          : d.bare ? aside(`Adding to the ${d.slot} you logged at ${whenWords(entries[d.id]?.eatenAt)}.`, 'Separate entry', () => { drop(d); show({ ...start(), food: d.food, touched: d.food ? ['food'] : [] }) })
          : d.guess && !d.food && aiReady === false ? aside('Bloom can’t name food from a photo yet.')
          : ask?.reason && !d.updatedAt && !d.food ? <p className="food-note" data-testid="eat-reason">{ask.reason}</p>
          : aiReady && foodAiOn(owner) ? aside(FOOD_AI_LINE) : null}
        <div className="food-rows">
          <button type="button" className="food-when" data-testid="food-when" aria-expanded={when} aria-label={`Meal and time: ${line}. Change`} onClick={() => setWhen(v => !v)}>{line}</button>
          {when && <>
            <label><span>Meal</span><select value={d.slot} onChange={e => set('slot', e.target.value)}>{FOOD_SLOTS.map(s => <option key={s} value={s}>{SLOT_WORD[s]}</option>)}</select></label>
            <div className="food-time"><span>Time</span><TimeField value={d.time} onChange={v => set('time', v)} aria-label="Time" placeholder="12:30 PM" /></div>
            <label><span>Day</span><DateField value={d.day} onChange={v => set('day', v)} /></label>
          </>}
        </div>
        <details className="food-more" ref={more} data-testid="food-more">
          <summary>More</summary>
          {d.photoAt && <div className="food-rows">
            <label><span>How much</span><select value={d.amount} onChange={e => set('amount', e.target.value)}>
              <option value="">Not said</option>{d.guess && FOOD_AMOUNTS.map(([id, w]) => <option key={id} value={id}>{w}</option>)}
              <option value="later">Not eaten yet</option>{d.guess && <option value="none">None, just a photo</option>}</select></label>
            {d.guess && <label><span>Where</span><input value={d.place} maxLength={80} placeholder="Not known" onChange={e => set('place', e.target.value)} /></label>}
          </div>}
          {d.photoKcal && <p>Estimated for the pictured portion: {d.photoKcal[0]}–{d.photoKcal[1]} kcal{d.amount ? '' : '. Amount eaten isn’t known.'}</p>}
          <details><summary>Package label</summary>
            <div className="food-rows">
              <label><span>Servings</span><input inputMode="decimal" placeholder="e.g. 0.5" aria-label="Label servings eaten" value={d.servings} onChange={e => set('servings', e.target.value)} /></label>
              <label><span>Calories per serving</span><input inputMode="numeric" value={d.labelKcal} onChange={e => set('labelKcal', e.target.value)} /></label>
              <label><span>Serving size</span><input placeholder="e.g. 170 g" value={d.servingSize} onChange={e => set('servingSize', e.target.value)} /></label>
              <label><span>I checked the package</span><input type="checkbox" checked={d.labelConfirmed} onChange={e => set('labelConfirmed', e.target.checked)} /></label>
            </div>
            <div className="food-btns">
              <button type="button" className="food-btn" disabled={!!phase} onClick={() => labelInput.current?.click()}>{phase === 'label' ? 'Reading…' : 'Read a label photo'}</button>
              {d.image && <button type="button" className="food-btn" disabled={!!phase} onClick={() => readLabel(d.image)}>Read this photo</button>}
            </div>
            <input type="file" hidden aria-label="Package label photo" accept="image/*" ref={labelInput} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; readLabel(f) }} />
            {labelNote && <p role="status">{labelNote}</p>}
            {estimate != null ? <p>About {estimate} kcal (label × servings).</p> : (d.servings || d.labelKcal) && <p>Counted once the servings are in and the label is checked.</p>}
          </details>
          {why && <details><summary>Where this came from</summary>{why.map(([k, v]) => <p key={k}>{k}: {v}</p>)}</details>}
          {others.length > 0 && <details><summary>Earlier food</summary>
            {others.slice(0, many).map(r => <button key={r.id} type="button" className="food-past" onClick={() => select(r)}><b>{r.food}</b> <span>{SLOT_WORD[r.slot]} · {savedWhen(r)}{calorieEstimate(r) == null ? '' : ` · about ${calorieEstimate(r)} kcal`}</span></button>)}
            {others.length > many && <button type="button" className="food-quiet" onClick={() => setMany(n => n + 20)}>Show more</button>}
          </details>}
          {d.image && (!d.savedPhoto || !d.guess) && <button type="button" className="food-quiet" onClick={removePhoto}>{d.savedPhoto ? 'Remove photo from this device' : 'Remove photo'}</button>}
          {entries[d.id] && <button type="button" className="food-quiet" onClick={() => run(() => onRemove(entries[d.id], d.image), 'That didn’t delete. Try again.')}>Delete this entry</button>}
          {ask?.onNever && <button type="button" className="food-quiet" data-testid="eat-never" onClick={() => { ask.onNever(); onClose() }}>Don’t ask about meals again today</button>}
        </details>
      </fieldset></div>
      <div className="food-foot">
        {problem && <p role="alert" className="food-problem">{problem}</p>}
        <button type="button" className="food-btn" data-main="" disabled={!!phase} onClick={save}>{d.photoAt && counts && entries[d.id]?.eatenAt == null ? 'Save as eaten' : 'Save'}</button>
      </div>
    </div>
  </div>
}
