// "Log food": the one place food is logged, opened by the blob's food button,
// by "Log it" on "Have you had lunch?", and for changing an entry.
//
// Vivian, Dec 25: "Overwhelming interface and the text box is cut off for when
// eaten. tapping the empty space above should exit this screen." So: what it
// was, a photo if you like, the meal and time Bloom worked out, and Save.
// Dec 26: "NO ONE wants to log any of that information": the package label and
// the rest of "More" are gone. Calories and nutrients are filled in from the
// photo or the word once it's saved (FoodPhoto.jsx), and never asked for.
//
// Dec 27, of a meal she tapped on the timeline: "I already logged it but it feels
// like it's asking me to relog it". So one that's logged opens as what you had:
// no box, its words changed right where they are, and no Save until something is changed.
//
// Closing it saves nothing and loses nothing: what you'd started is there the
// next time it's opened. Only Save writes, and Save has an Undo.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { currentStorageUser } from '../lib/storage.js'
import { writeFoodPhoto, readFoodPhoto, removeFoodPhoto } from '../lib/foodPhotoCache.js'
import { foodAiOn } from '../lib/foodPhoto.js'
import { FOOD_AMOUNTS, FOOD_SLOTS, calorieEstimate, knownFoodColor, knownFoodIcon, localFoodTime, nutritionWords } from '../lib/foodIntake.js'
import { draftOf, draftTime, isStarted, newDraft, setDraft, toRecord, willCount, withPhoto, withoutPhoto } from '../lib/foodDraft.js'
import { FOOD_AI_LINE, SLOT_WORD, pickPhoto, useFoodAi, whenWords } from './FoodPhoto.jsx'
import { Icon, InlineIcon } from './IconPicker.jsx'
import ColorIconPicker from './ColorIconPicker.jsx'
import { foodColor, foodGlyph, foodLook } from '../lib/glyphs.jsx'
import { MovePhoto, PhotoFace } from './PhotoFace.jsx'
import { photoIcon } from '../lib/photoFace.js'
import GrowField from './GrowField.jsx'
import TimeField from './TimeField.jsx'
import DateField from './DateField.jsx'
import useVisibleViewport from './useVisibleViewport.js'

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
  const [phase, setPhase] = useState('')   // 'photo' | 'save'
  const [moving, setMoving] = useState(false)   // the photo, in its circle on the timeline
  const [picking, setPicking] = useState(false)   // choosing its icon
  const [editing, setEditing] = useState(false)   // the words of a logged one were tapped; the camera is there then
  const [problem, setProblem] = useState('')
  const [note, setNote] = useState('')
  const [many, setMany] = useState(0)   // how many earlier foods are showing
  const viewport = useVisibleViewport()
  const aiReady = useFoodAi()
  const access = { allowed: () => owner === currentStorageUser() }
  const live = useRef(true), busy = useRef(false)
  const box = useRef(null), name = useRef(null), body = useRef(null)

  // The icon you picked, here or the last time you had this. Without one the
  // timeline shows the photo, or the icon Bloom picks from the name.
  const icon = d.icon ?? (d.updatedAt || d.photoAt ? '' : knownFoodIcon(entries, d.food))
  const color = d.color ?? (d.updatedAt || d.photoAt ? '' : knownFoodColor(entries, d.food))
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
      live.current = false
      const back = opener?.isConnected && opener !== document.body ? opener : document.querySelector('.rail-blob-btn')
      setTimeout(() => {
        if (document.activeElement === document.body || !document.activeElement) back?.focus({ preventScroll: true })
        if (window.scrollY !== y) window.scrollTo(0, y)
      })
    }
  }, [first])
  useEffect(() => {
    const key = e => {
      if (picking) { if (e.key === 'Escape') { e.preventDefault(); setPicking(false) } return }
      if (e.key === 'Escape') { e.preventDefault(); if (!busy.current) onClose(); return }
      if (e.key !== 'Tab') return
      const all = [...box.current.querySelectorAll('button, input, select, textarea')].filter(x => !x.disabled && x.tabIndex >= 0 && x.offsetParent)
      const end = e.shiftKey ? all[0] : all[all.length - 1]
      if (document.activeElement === end || !box.current.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose, picking])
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
    setD(next); setResumed(false); setProblem(''); setNote(''); setWhen(!next.time); setMany(0); setEditing(false)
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
    try { record = toRecord({ ...d, icon, color }) }
    catch (e) {
      setProblem(e.message)
      if (/time/.test(e.message)) setWhen(true); else if (/Type what/.test(e.message)) name.current?.focus()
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
  // Already in the log as eaten: shown as it is, not asked for again.
  const logged = !!d.updatedAt && !d.bare && entries[d.id]?.eatenAt != null, changed = isStarted(d)
  // Its words are changed right where they are, so it looks the same while you do.
  const plain = logged && !entries[d.id].foodNameMissing
  const title = logged ? SLOT_WORD[d.slot] : ask?.say || 'Log food'
  const line = [logged && !changed ? 'Logged' : SLOT_WORD[d.slot], at != null ? whenWords(at) : 'add the time'].join(' · ')
  const facts = nutritionWords(d), label = d.updatedAt ? calorieEstimate(entries[d.id]) : null
  const others = Object.values(entries).filter(r => r?.id && r.food && r.id !== d.id).sort((a, b) => (b.eatenAt ?? b.photoAt) - (a.eatenAt ?? a.photoAt))
  const aside = (words, label, go) => <p className="food-note"><span>{words}</span>{label && <button type="button" onClick={go}>{label}</button>}</p>
  return <div className="mind-scrim food-scrim" style={viewport} data-testid="food-scrim" onPointerDown={onDown} onClick={onTap}>
    <div className="mind-sheet food-sheet" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}>
      <div className="food-head">
        <button type="button" className="food-icon" data-testid="food-icon" aria-label="Change icon" disabled={phase === 'save'} onClick={() => setPicking(true)}><span style={foodLook({ food: d.food, icon, color })}>
          {!icon && d.image && !d.savedPhoto ? <img src={d.image} alt="" /> : !icon && d.face ? <PhotoFace value={photoIcon(d.face)} size={34} fallback={<Icon value={foodGlyph(d.food)} size={19} />} /> : <Icon value={icon || foodGlyph(d.food)} size={19} />}
        </span></button>
        <div className="mind-title">{title}</div><button type="button" className="rail-sheet-close" aria-label="Close" onClick={() => !busy.current && onClose()}>×</button></div>
      <div className="food-body" ref={body}><fieldset disabled={phase === 'save'}>
        <div className="food-what" data-plain={plain ? '' : undefined}>
          {plain ? <label className="food-had" data-pencil={editing ? undefined : ''} data-words={d.food}><textarea ref={name} data-testid="food-had" aria-label="Food" rows={1} value={d.food} maxLength={100} placeholder="What did you have?" autoComplete="off" enterKeyHint="done" onFocus={() => setEditing(true)}
            onChange={e => set('food', e.target.value.replace(/\n/g, ' '))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />{!editing && <InlineIcon id="pencil" size={18} />}</label>
          : <input ref={name} aria-label="Food" value={d.food} maxLength={100} placeholder="What did you have?" autoComplete="off" enterKeyHint="done"
            onChange={e => set('food', e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />}
          {plain && !editing && !d.image && !d.face ? null : d.savedPhoto ? d.image ? <button type="button" className="food-shoot" aria-label="Move photo" onClick={() => setMoving(true)}><img src={d.image} alt="Food photo" /></button> : d.face && <PhotoFace value={photoIcon(d.face)} size={36} style={{ width: 36, borderRadius: 8 }} />
            : <button type="button" className="food-shoot" aria-label={d.image ? 'Change photo' : 'Add a photo'} aria-busy={phase === 'photo'} disabled={phase === 'photo'} onClick={addPhoto}>
              {d.image ? <img src={d.image} alt="" /> : <InlineIcon id="camera" size={20} />}</button>}
        </div>
        {note ? aside(note)
          : resumed ? aside(logged ? 'Your change isn’t saved yet.' : 'This isn’t saved yet.', logged ? 'Undo it' : 'Start over', () => { drop(d); show(logged ? draftOf(entries[d.id]) : start()) })
          : d.bare ? aside(`Adding to the ${d.slot} you logged at ${whenWords(entries[d.id]?.eatenAt)}.`, 'Separate entry', () => { drop(d); show({ ...start(), food: d.food, touched: d.food ? ['food'] : [] }) })
          : d.guess && !d.food && aiReady === false ? aside('Bloom can’t name food from a photo yet.')
          : ask?.reason && !d.updatedAt && !d.food ? <p className="food-note" data-testid="eat-reason">{ask.reason}</p>
          : aiReady && foodAiOn(owner) && (!logged || d.touched.includes('food')) ? aside(FOOD_AI_LINE) : null}
        {facts ? <p className="food-facts" data-testid="food-facts">{facts.main}<small>{[facts.rest, `Estimated${facts.portion ? ` for ${facts.portion}` : ''}`].filter(Boolean).join(' · ')}</small></p>
          : label != null && <p className="food-facts">About {label} kcal<small>From the package label</small></p>}
        <div className="food-line">
          <button type="button" className="food-when" data-testid="food-when" aria-expanded={when} aria-label={`Meal and time: ${line}. Change`} onClick={() => setWhen(v => !v)}>{line}</button>
          {others.length > 0 && !(logged && d.id === editId) && <button type="button" className="food-earlier" aria-expanded={many > 0} onClick={() => setMany(n => n ? 0 : 4)}>Earlier</button>}
        </div>
        <GrowField className="rail-note food-own-note" rows={1} aria-label="Note" placeholder="Note" data-testid="food-note" maxLength={2000} value={d.note || ''} onChange={e => set('note', e.target.value)} />
        {when && <div className="food-rows">
          <label><span>Meal</span><select value={d.slot} onChange={e => set('slot', e.target.value)}>{FOOD_SLOTS.map(s => <option key={s} value={s}>{SLOT_WORD[s]}</option>)}</select></label>
          <div className="food-time"><span>Time</span><TimeField value={d.time} onChange={v => set('time', v)} aria-label="Time" placeholder="12:30 PM" /></div>
          <div className="food-time"><span>Day</span><DateField value={d.day} onChange={v => set('day', v)} aria-label="Day" /></div>
          {(d.photoAt || d.nutrition) && <label><span>How much</span><select value={d.amount} onChange={e => set('amount', e.target.value)}>
            <option value="">Not said</option>{(d.guess || d.nutrition) && FOOD_AMOUNTS.map(([id, w]) => <option key={id} value={id}>{w}</option>)}
            {d.photoAt && <option value="later">Not eaten yet</option>}{d.guess && <option value="none">None, just a photo</option>}</select></label>}
          {d.guess && <label><span>Where</span><input value={d.place} maxLength={80} placeholder="Not known" onChange={e => set('place', e.target.value)} /></label>}
        </div>}
        {many > 0 && <div className="food-rows" data-testid="food-earlier-list">
          {others.slice(0, many).map(r => <button key={r.id} type="button" className="food-past" onClick={() => select(r)}><b>{r.food}</b> <span>{SLOT_WORD[r.slot]} · {savedWhen(r)}</span></button>)}
          {others.length > many && <button type="button" className="food-past" onClick={() => setMany(n => n + 20)}>Show more</button>}
        </div>}
      </fieldset></div>
      <div className="food-foot">
        {problem && <p role="alert" className="food-problem">{problem}</p>}
        {(!logged || changed) && <button type="button" className="rail-log" disabled={!!phase} onClick={save}>Save</button>}
        <div className="mind-links">
          {when && d.image && (!d.savedPhoto || !d.guess) && <button type="button" className="mind-link" disabled={phase === 'save'} onClick={removePhoto}>{d.savedPhoto ? 'Remove photo from this device' : 'Remove photo'}</button>}
          {entries[d.id] && !d.bare && <button type="button" className="mind-link" disabled={phase === 'save'} onClick={() => run(() => onRemove(entries[d.id], d.image), 'That didn’t delete. Try again.')}>Delete</button>}
          {ask?.onNo && <button type="button" className="mind-link" data-testid="eat-later" onClick={() => { ask.onNo('not yet'); onClose() }}>Not yet</button>}
          {ask?.onNever && <button type="button" className="mind-link" data-testid="eat-never" onClick={() => { ask.onNever(); onClose() }}>No more today</button>}
        </div>
      </div>
    </div>
    {picking && <ColorIconPicker over icon={icon || foodGlyph(d.food)} color={color || foodColor({ food: d.food, icon })} first="Food & Drink" upload={false} removable={false}
      onColor={v => set('color', v)} onAuto={icon || color ? () => { set('icon', ''); set('color', '') } : null} autoLabel={d.photoAt ? 'Use the photo' : 'Let Bloom pick'} onIcon={v => set('icon', v)} onClose={() => setPicking(false)} />}
    {moving && <MovePhoto src={d.image} crop={d.crop} onClose={() => setMoving(false)} onDone={at => { set('crop', at); setMoving(false) }} />}
  </div>
}
