// What the Log food sheet holds before Save (components/FoodLog.jsx): what it
// was, which meal, and when. Nothing here is saved: toRecord() makes the entry,
// in the same shape the food log has always kept (lib/foodIntake.js).
//
//   at        the exact moment, as long as the time shown is still that one
//   day, time what's shown, as 'YYYY-MM-DD' and 'HH:MM'
//   touched   what you set yourself: 'food', 'slot', 'when', 'place', 'amount', 'note'
//   keepSlot  the meal is settled, so a new time doesn't change it
//   updatedAt only there when the entry is already in the log
//
// Pure: tests/foodDraft.test.mjs.
import { foodRecord, localFoodTime, readLocalFoodTime } from './foodIntake.js'

const newId = () => 'food-' + (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random())
const shown = ms => { const [day = '', time = ''] = localFoodTime(ms).split('T'); return { at: ms ?? null, day, time } }
const NO_LABEL = { servings: '', labelKcal: '', servingSize: '', labelConfirmed: false }
const NO_PHOTO = { guess: null, photoAt: null, photoSource: null, nutrition: null, face: null, crop: null, place: '', placeNear: false, timeFrom: null, checked: [], inferred: false }

export function newDraft({ now = Date.now(), slot = 'meal', keepSlot = false } = {}) {
  const id = newId()
  return { key: id, id, food: '', note: '', slot, keepSlot, amount: '', touched: [], image: '', fresh: true, ...shown(now), ...NO_LABEL, ...NO_PHOTO }
}

// An "I ate" that says no more than that: the meal and the time.
export const isBare = r => !!r && !!r.foodNameMissing && !r.guess && r.eatenAt != null

// An entry already in the log. A photo's own time is only a suggestion until
// it's saved as eaten; one added with no time of its own suggests none.
export function draftOf(r) {
  const known = r.guess ? r.timeFrom !== 'added' : r.photoSource === 'camera'
  return {
    ...NO_PHOTO, note: '', ...r, key: r.id, food: r.foodNameMissing ? '' : r.food, keepSlot: !r.guess, touched: [], image: '',
    amount: r.answer === 'no' ? 'none' : r.amount || '', savedPhoto: r.photoAt != null, bare: isBare(r), ...shown(r.eatenAt ?? (known ? r.photoAt : null)),
    servings: r.servings ?? '', labelKcal: r.labelKcal ?? '', servingSize: r.servingSize || '', labelConfirmed: r.labelSource === 'package-confirmed',
  }
}

export function draftTime(d) {
  const s = `${d.day}T${d.time}`
  return d.at != null && localFoodTime(d.at) === s ? d.at : readLocalFoodTime(s)
}

// key: 'food' | 'slot' | 'time' | 'day' | 'place' | 'amount'.
// infer(at) → { slot, place }: the meal and the place follow a new time, unless you set them.
export function setDraft(d, key, value, { now = Date.now(), infer = null } = {}) {
  const part = key === 'time' || key === 'day' ? 'when' : key
  const next = { ...d, [key]: value, touched: d.touched.includes(part) ? d.touched : [...d.touched, part] }
  if (key === 'place') next.placeNear = false
  if (key === 'crop') next.face = null   // cut again when it's saved
  // Another food: what was worked out, or read off a label, was for the last one.
  if (key === 'food' && value.trim() !== d.food.trim()) Object.assign(next, NO_LABEL, { nutrition: null })
  if (key === 'day') next.dayPicked = true
  if (part !== 'when') return next
  // 11 PM set just after midnight, with no day picked, was last night.
  if (key === 'time' && ((d.fresh && !d.dayPicked && !d.guess) || !d.day)) {
    next.day = shown(!d.day && d.photoAt ? d.photoAt : now).day
    if (draftTime(next) > now) { const y = new Date(now); y.setDate(y.getDate() - 1); next.day = shown(y.getTime()).day }
  }
  const at = draftTime(next)
  if (at == null || !infer) return next
  const g = infer(at), mine = k => next.touched.includes(k) || d.checked?.includes(k)
  if (!d.keepSlot && !mine('slot')) next.slot = g.slot
  if (d.guess && !mine('place')) { next.place = g.place?.name || ''; next.placeNear = !!g.place?.near }
  return next
}

// A photo joins what's already there. photo: guessFood()'s draft, never read by
// anyone. Its own time and meal are used, unless you set yours or the entry has them.
export function withPhoto(d, photo, image) {
  const base = d.guess ? withoutPhoto(d) : d
  const timed = photo.timeFrom !== 'added' && !base.touched.includes('when') && !base.updatedAt
  return {
    ...base, note: base.note || photo.note || '', id: base.updatedAt ? base.id : photo.id, image, noPhoto: { at: base.at, day: base.day, time: base.time, slot: base.slot },
    guess: photo.guess, nutrition: photo.nutrition || base.nutrition, face: null, crop: null, inferred: true, photoAt: photo.photoAt, photoSource: photo.photoSource, place: photo.place, placeNear: photo.placeNear,
    timeFrom: base.updatedAt ? 'you' : photo.timeFrom, checked: base.updatedAt ? ['slot', 'when'] : [],
    ...(timed ? { ...shown(photo.photoAt), slot: base.keepSlot || base.touched.includes('slot') ? base.slot : photo.slot } : {}),
  }
}
export function withoutPhoto(d) {
  const { at, day, time, slot } = d.noPhoto || d
  return { ...d, ...NO_PHOTO, amount: '', image: '', noPhoto: null, id: d.updatedAt ? d.id : newId(),
    ...(d.touched.includes('when') ? {} : { at, day, time }), ...(d.touched.includes('slot') ? {} : { slot }) }
}

// Is there anything to keep if the sheet is closed now?
export const isStarted = d => d.touched.length > 0 || (!!d.photoAt && !d.savedPhoto)
// Will Save count it as eaten?
export const willCount = d => d.amount !== 'none' && d.amount !== 'later'

// The entry Save writes. Throws, in words for the person, when something it needs is missing.
export function toRecord(d, { now = Date.now() } = {}) {
  const eaten = willCount(d), at = draftTime(d), name = d.food.trim()
  if (!name && !d.photoAt && !d.bare && !d.mayBeBare) throw new Error('Type what you had, or add a photo.')
  if (eaten && at == null) throw new Error('Add the time you had it.')
  if (eaten && at > now) throw new Error('That time hasn’t come yet.')
  const slotName = d.slot[0].toUpperCase() + d.slot.slice(1)
  const record = foodRecord({
    ...d, food: name || (d.photoAt ? 'Food photo' : slotName), eatenAt: eaten ? at : null, maybe: '', amount: eaten ? d.amount : '',
    answer: eaten ? 'yes' : d.amount === 'none' ? 'no' : 'notyet',
    // Saved with the time in view, a time nobody recorded becomes yours.
    timeFrom: d.touched.includes('when') || (eaten && d.timeFrom === 'added') ? 'you' : d.timeFrom,
    checked: [...new Set([...(d.checked || []), ...d.touched.filter(k => ['food', 'slot', 'when', 'place', 'amount'].includes(k))])],
  }, { now: Math.max(now, (d.updatedAt || 0) + 1), confirm: eaten })
  return name ? record : { ...record, foodNameMissing: true }
}
