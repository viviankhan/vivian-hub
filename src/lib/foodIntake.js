// The food log's entries. One is made from what you type, or worked out from a
// photo (lib/foodGuess.js); then `guess` keeps what was worked out, `place`
// where it was, and `photoKcal` a rough range that is never a label's number.
export const FOOD_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack', 'meal']

export const foodAmount = (v) => {
  const t = String(v ?? '').trim()
  if (!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+|[0-9]+\s*\/\s*[0-9]+)$/.test(t)) return null
  const [numerator, denominator] = t.split('/').map(Number)
  const n = denominator === undefined ? numerator : numerator / denominator
  return Number.isFinite(n) && n >= 0 ? n : null
}

// Accept only a single, plainly labeled Calories value. Dual-column labels,
// kcal/kJ conversions, conflicting or missing values require manual checking.
export function suggestLabelCalories(text) {
  const lines = String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const calorieLines = lines.map((line, i) => [line,i]).filter(([line]) => /^Calories\b/i.test(line) && !/^Calories from\b/i.test(line))
  if (calorieLines.length !== 1) return null
  const [line,i] = calorieLines[0]
  const bare = /^Calories\s*:?$/i.test(line)
  const nextRow = lines[i + (bare ? 2 : 1)]
  if (/^[0-9]+(?:\s*kcal)?$/i.test(nextRow || '')) return null
  const source = bare ? lines[i+1] : line.replace(/^Calories\s*:?\s*/i, '')
  if (!/^[0-9]{1,4}(?:\s*kcal)?$/i.test(source || '')) return null
  const n = parseInt(source, 10)
  return n <= 5000 ? n : null
}

export function calorieEstimate(record) {
  if (record?.eatenAt == null || record?.servings == null || record?.labelKcal == null ||
      record?.labelSource !== 'package-confirmed' || !Number.isFinite(record.servings) ||
      record.servings <= 0 || !Number.isFinite(record.labelKcal) || record.labelKcal < 0) return null
  const result = record.servings * record.labelKcal
  return Math.round(result * 10) / 10
}

// The rough range read off a photo: [low, high] kcal, or null.
export function photoRange(record) {
  const [lo, hi] = Array.isArray(record?.photoKcal) ? record.photoKcal : []
  return Number.isFinite(lo) && Number.isFinite(hi) && lo > 0 && hi >= lo && hi <= 6000 ? [lo, hi] : null
}

// What an entry made from a photo carries on top of the rest.
//   inferred: Bloom worked it out and you haven't confirmed it
//   checked:  the parts you set yourself ('food', 'slot', 'when', 'place', 'amount')
//   answer:   'yes' | 'notyet' | 'no', to "Did you eat or drink this?"
//   timeFrom: 'photo' | 'camera' | 'added' (no known time) | 'you'
//   maybe:    an "I ate" logged around then that this may be; you're asked
//   amount:   how much of it you said you ate; never guessed
export const FOOD_AMOUNTS = [['all', 'All of it'], ['most', 'Most of it'], ['half', 'About half'], ['little', 'A little']]
function fromPhoto(d) {
  if (!d?.guess || typeof d.guess !== 'object') return {}
  return {
    guess: d.guess, inferred: !!d.inferred, checked: Array.isArray(d.checked) ? d.checked : [],
    timeFrom: d.timeFrom || 'added', place: String(d.place || '').trim().slice(0, 80), placeNear: !!d.placeNear,
    ...(['yes', 'notyet', 'no'].includes(d.answer) ? { answer: d.answer } : {}),
    ...(d.maybe ? { maybe: String(d.maybe) } : {}),
    ...(FOOD_AMOUNTS.some(([id]) => id === d.amount) ? { amount: d.amount } : {}),
    ...(photoRange(d) ? { photoKcal: photoRange(d) } : {}),
  }
}
// The entry itself. It can be saved with no name, and with no time eaten.
export function photoRecord(draft, { now = Date.now() } = {}) {
  const food = String(draft.food || '').trim().slice(0, 100)
  const past = ms => Number.isFinite(ms) && ms > 0 && ms <= now
  return {
    id: String(draft.id), food: food || 'Food photo', foodNameMissing: !food, slot: FOOD_SLOTS.includes(draft.slot) ? draft.slot : 'meal',
    recordedAt: past(draft.recordedAt) ? draft.recordedAt : now, updatedAt: now,
    photoAt: past(draft.photoAt) ? draft.photoAt : now, photoSource: draft.photoSource === 'camera' ? 'camera' : 'import',
    eatenAt: draft.answer !== 'no' && past(draft.eatenAt) ? draft.eatenAt : null,
    servings: null, labelKcal: null, servingSize: '', labelSource: null, ...fromPhoto(draft),
  }
}
// Where an entry from a photo stands:
//   'eaten' counted; 'same' it may be a meal already logged; 'when' eaten, but at no known time; 'ask' not clear it was
//   eaten; 'notyet'; 'no' only a photo; 'unread' no name yet. Only 'eaten' counts.
export function photoState(r) {
  if (r?.eatenAt != null) return 'eaten'
  if (r?.answer === 'no' || r?.answer === 'notyet') return r.answer
  if (r?.maybe) return 'same'
  if (r?.answer === 'yes') return 'when'
  if (r?.foodNameMissing) return 'unread'
  return r?.guess?.clear ? 'when' : 'ask'
}

export function foodRecord(draft, { now = Date.now(), confirm = false } = {}) {
  const label = String(draft?.food ?? '').trim().slice(0, 100)
  if ((confirm && !label) || !draft?.id || !FOOD_SLOTS.includes(draft.slot)) throw new Error('Enter the food and type of meal.')
  const usableTime = ms => Number.isFinite(ms) && ms > 0 && ms <= now
  const photoAt = usableTime(draft.photoAt) && ['camera', 'import'].includes(draft.photoSource) ? draft.photoAt : null
  const eatenAt = confirm && usableTime(draft.eatenAt) ? draft.eatenAt : null
  if (confirm && eatenAt == null) throw new Error('Choose when you ate it. The photo time is not used automatically.')
  if (!confirm && photoAt == null) throw new Error('Take or choose a food photo to keep a photo note.')
  const servings = confirm ? foodAmount(draft.servings) : null
  if (confirm && String(draft.servings ?? '').trim() && (servings == null || servings <= 0 || servings > 100))
    throw new Error('Enter the amount in label servings, such as 0.5 or 1/2.')
  const kcal = foodAmount(draft.labelKcal)
  if (draft.labelConfirmed && (kcal == null || kcal > 5000))
    throw new Error('Enter the calorie number per serving shown on the package.')
  return {
    id: String(draft.id), food:label || 'Food photo', foodNameMissing:!label, slot:draft.slot, recordedAt: usableTime(draft.recordedAt) ? draft.recordedAt : now, updatedAt: now,
    photoAt, photoSource: photoAt == null ? null : draft.photoSource, eatenAt,
    servings, labelKcal: draft.labelConfirmed ? kcal : null,
    servingSize: draft.labelConfirmed ? String(draft.servingSize || '').trim().slice(0, 80) : '',
    labelSource: draft.labelConfirmed ? 'package-confirmed' : null,
    ...fromPhoto(draft),
  }
}

// The words an unsettled photo leaves among a day's notes (lib/meals.js reads it).
export const FOOD_PHOTO = 'food photo, not confirmed'

// A plain "I ate" from the meal question: the meal and the time, and what it
// was if that was said. Portion and calories stay unknown until added.
export function ateRecord({ slot, what = '', at = Date.now() }) {
  const food = String(what).trim().slice(0, 100), meal = FOOD_SLOTS.includes(slot) ? slot : 'snack'
  return { ...foodRecord({ id: `food-ate-${at}`, food: food || meal[0].toUpperCase() + meal.slice(1), slot: meal, eatenAt: at }, { now: at, confirm: true }), foodNameMissing: !food }
}

export function mealEvidenceFromFood(entries, belongsToDay) {
  const said = { snack: 'ate a snack', meal: 'ate a meal' }
  return Object.values(entries || {}).filter(x => x && FOOD_SLOTS.includes(x.slot)).flatMap(x => {
    if (Number.isFinite(x.eatenAt)) return belongsToDay(x.eatenAt) ? [{ at: x.eatenAt, text: said[x.slot] || `ate ${x.slot}` }] : []
    // A photo not settled either way: no meal, but no missing meal either.
    return x.guess && x.answer !== 'no' && x.answer !== 'notyet' && Number.isFinite(x.photoAt) && belongsToDay(x.photoAt) ? [{ at: x.photoAt, text: FOOD_PHOTO, unsure: true }] : []
  })
}

export function localFoodTime(ms) {
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms)
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function readLocalFoodTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || '')) return null
  const ms = Date.parse(value)
  return value === localFoodTime(ms) ? ms : null
}


// Only food metadata enters the synced key. Serialize each row atomically
// within that map so different devices cannot merge one version's portion
// with another version's checked package label. No learned retention cutoff.
export function readFoodEntries(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return Object.fromEntries(Object.entries(raw).flatMap(([id, value]) => {
    let row = value
    try { if (typeof row === 'string') row = JSON.parse(row) } catch { return [] }
    return row && row.id === id && typeof row.food === 'string' ? [[id,row]] : []
  }))
}

export function updateFoodEntry(raw, id, record, expectedUpdatedAt) {
  const current = readFoodEntries(raw)[id]
  if ((current?.updatedAt ?? null) !== (expectedUpdatedAt ?? null)) return null
  const next = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {}
  if (record) next[id] = JSON.stringify(record)
  else delete next[id]
  return next
}
