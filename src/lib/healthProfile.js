// src/lib/healthProfile.js
// ─────────────────────────────────────────────────────────────
// Your health profile: everything you have logged about your body and mind
// over a stretch of days, in one place. Physical and mental conditions, each
// with how often, how long, how strong, when in the day, and the words you
// wrote about it; your moods; your medications, and the notes and journal
// entries that mention them; your meals.
//
// And what came together. For each condition, Bloom counts the times it
// coincided with something else it knows about: a weekday with no breakfast or
// lunch recorded (lib/meals.js), a dose marked skipped that day or the day
// before, a low mood logged the same day. It only says so when that happened
// at least twice and on at least half the times, and it says it as a count
// ("on 2 of the 3 times"). It does not say why.
//
// Also: a medicine you wrote about in your journal or notes that isn't on your
// med list in Bloom ("I took prednisone this morning"), how your mood ran by
// time of day, and conditions that ran so long they were probably left on.
//
// Pure: takes what gatherRecallData() returns. tests/healthProfile.test.mjs.
// ─────────────────────────────────────────────────────────────
import { recurringOccurrencesForDate, splitTimePrefix } from './occurrences.js'
import { medTasks, medAdherence } from './recall.js'
import { isGoodState, DEFAULT_EFFECTS, emotionMeta } from './wellness.js'
import { mealRecord, SLOTS } from './meals.js'
import { mealTexts } from './care.js'
import { calorieEstimate, mealEvidenceFromFood, nutritionWords } from './foodIntake.js'

const DAY = 86400000
const LEFT_ON = 16 * 3600000
const keyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const startOf = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getTime() }
const shift = (key, n) => keyOf(startOf(key) + n * DAY + 12 * 3600000)
const minsOf = (hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null }

export function partOfDay(ms) {
  const h = new Date(ms).getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 17) return 'afternoon'
  if (h >= 17 && h < 22) return 'evening'
  return 'night'
}

// The words to look for in notes when asking "did I write about a med?": each
// med task's own name, and the names in its checklist (Calovan, Folic
// Acid…). "Take meds" alone is too vague to search for, so "take", "meds" and
// "medication" are dropped from a title.
export function medNames(data) {
  const out = new Set()
  for (const m of medTasks(data)) {
    const t = String(m.title || '').replace(/\b(take|took|my|meds?|medications?|pills?|the|and|\+)\b/gi, ' ').replace(/\s+/g, ' ').trim()
    if (t.length >= 4) out.add(t)
    const subs = m.rec?.subtasks || (data.commitments || []).find(c => c.id === m.id)?.subtasks || []
    for (const s of subs) { const n = String(s?.text || '').trim(); if (n.length >= 3) out.add(n) }
  }
  return [...out]
}
// A word that looks like a medicine's name: the endings drug names share
// (prednisone, lisinopril, novaline, ibuprofen…), or any word right before
// a dose in mg. It is a guess from spelling, so it is only ever shown as a
// word you wrote, with the days you wrote it.
const DRUG_END = /^[a-z]{4,}(sone|solone|olone|pril|sartan|olol|statin|mab|nib|azole|prazole|tidine|cillin|mycin|cycline|floxacin|oxetine|aline|ipramine|azepam|zolam|triptan|profen|fenac|coxib|dronate|gliptin|xaban|parin|lukast|terol|tadine|trexate|salazine|quine|tonin|codone|morphone|adol|pentin|gabalin|formin|thyroxine|amphetamine|phenidate)$/i
const NOT_DRUG = /^(someone|anyone|everyone|ozone|cologne|telephone|microphone|headphone|baseline|airline|deadline|online|outline|discipline|machine|routine|medicine|caffeine|vaccine|nicotine|protein|define|decline|guideline|streamline|pipeline|timeline|hairline|landline|skyline|gasoline|feline|saline|alkaline|trampoline|masculine|feminine|adrenaline)$/i
export function newMedMentions(texts, known = []) {
  const knownLow = known.map(k => k.toLowerCase())
  const isKnown = (w) => knownLow.some(k => k.split(/\s+/).includes(w.toLowerCase()))
  const seen = new Map()
  for (const x of texts) {
    const words = String(x.text || '').match(/[A-Za-z]+(?:\s*\d+\s?mg)?/g) || []
    for (const raw of words) {
      const dosed = /\d+\s?mg$/i.test(raw)
      const w = raw.replace(/\s*\d+\s?mg$/i, '')
      if (w.length < 5 || NOT_DRUG.test(w) || isKnown(w)) continue
      if (!dosed && !DRUG_END.test(w)) continue
      const name = w[0].toUpperCase() + w.slice(1).toLowerCase()
      if (!seen.has(name)) seen.set(name, [])
      seen.get(name).push(x)
    }
  }
  return [...seen].map(([name, xs]) => ({ name, times: xs.length, dates: [...new Set(xs.map(x => keyOf(Date.parse(x.at))))].sort(), texts: xs.map(x => ({ at: x.at, text: x.text, from: x.from })) }))
}

// Words that say a note is about medicine even without a name in it.
export const MED_WORDS = /\b(new med(ication)?s?|started (taking|on)|prescribed|prescription|dose|dosage|\d+\s?mg|refill|side effects?|pharmacy)\b/i

//   data: gatherRecallData()   from/to: 'YYYY-MM-DD' (inclusive)   now: ms
export function healthProfile(data, { from, to, now = Date.now() }) {
  const a = startOf(from), b = startOf(to) + DAY
  const effects = (data.effects && data.effects.length) ? data.effects : DEFAULT_EFFECTS
  const fxById = new Map(effects.map(f => [f.id, f]))
  const inRange = (ms) => ms >= a && ms < b
  const days = []
  for (let k = from; k <= to; k = shift(k, 1)) days.push(k)

  // ── What was on each day, and what you wrote ─────────────────
  const comp = data.completions || {}
  const itemsOn = (k) => {
    const out = []
    for (const o of recurringOccurrencesForDate(data.recurring || [], k, data.exceptions || {})) {
      const m = minsOf(o._time || splitTimePrefix(o.label || '').time)
      // Ticked by you: the stored tick. The clock's tick is never stored.
      out.push({ id: o.id, kind: 'recurring', date: k, title: o.title || splitTimePrefix(o.label || o.text || '').title, startMs: m == null ? NaN : startOf(k) + m * 60000, done: comp[`${k}_${o.id}`] === true || comp[`occ-${o.id}-${k}`] === true, assumed: false })
    }
    for (const c of data.commitments || []) {
      if (c.date !== k) continue
      const m = minsOf(c.time)
      out.push({ id: c.id, kind: 'commitment', date: k, title: c.text || '', startMs: m == null ? NaN : startOf(k) + m * 60000, done: !!c.done || comp[c.id] === true, assumed: false })
    }
    return out
  }
  const textsByDay = new Map()
  const addText = (at, text, from) => { const t = Date.parse(at); if (!Number.isFinite(t) || !String(text || '').trim()) return; const k = keyOf(t); if (!textsByDay.has(k)) textsByDay.set(k, []); textsByDay.get(k).push({ at, text: String(text).trim(), from }) }
  for (const j of data.journal || []) addText(j.at, j.text, 'journal')
  for (const n of Object.values(data.dayNotes || {})) addText(n.at || (n.date ? n.date + 'T12:00:00' : ''), n.text, n.title || 'a task')
  for (const c of data.checkins || []) addText(c.ts, c.note, 'mood')
  for (const e of data.episodes || []) addText(e.start, e.note, 'condition')
  // What you said you ate, from the food log and the "Have you eaten?" answers.
  const foods = (data.foodLog || []).filter(f => f && Number.isFinite(f.eatenAt))
  for (const x of [...mealEvidenceFromFood(foods, () => true), ...(data.mealAnswers || []).filter(m => Number.isFinite(m?.at)).flatMap(m => mealTexts([m], keyOf(m.at)))]) addText(new Date(x.at).toISOString(), x.text, 'food')
  const textsOn = (k) => textsByDay.get(k) || []
  // A day you used Bloom: a tick or an answer, a mood, a condition, a note.
  const activeOn = (k) => Object.keys(comp).some(x => x.startsWith(k + '_') || x.endsWith('-' + k)) || textsOn(k).length > 0
    || (data.checkins || []).some(c => keyOf(Date.parse(c.ts)) === k) || (data.episodes || []).some(e => keyOf(Date.parse(e.start)) === k)
    || (data.commitments || []).some(c => c.date === k && (c.done || comp[c.id] === true))

  // ── Meals: what says you had them (lib/meals.js) ─────────────
  const dayItems = {}
  for (const k of days) if (startOf(k) <= now) dayItems[k] = itemsOn(k)
  const meals = mealRecord(dayItems, { now, textsOn, activeOn })
  const mealMisses = new Map()   // date → [slot] breakfast/lunch with nothing recorded
  for (const m of meals) for (const d of m.missedDates) mealMisses.set(d, [...(mealMisses.get(d) || []), SLOTS.find(x => x.id === m.slot)])

  // What was eaten, newest first. Calories are an estimate, or a label's
  // where you checked one, and never added up as if they were the whole day.
  const food = foods.filter(f => inRange(f.eatenAt)).sort((x, y) => y.eatenAt - x.eatenAt)
    .map(f => ({ id: f.id, at: f.eatenAt, name: f.foodNameMissing ? '' : f.food, slot: f.slot, kcal: calorieEstimate(f), facts: nutritionWords(f)?.main || '' }))

  // ── Medications ──────────────────────────────────────────────
  const meds = medAdherence(data, a, b, now).filter(m => m.due)
  const skippedDose = new Set()   // dates a dose was marked skipped
  for (const m of meds) for (const s of m.skipped) skippedDose.add(s.date)
  const names = medNames(data)
  const nameRe = names.length ? new RegExp(`\\b(${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i') : null
  const medNotes = []
  for (const j of data.journal || []) {
    const t = Date.parse(j.at)
    if (!inRange(t) || !j.text) continue
    if ((nameRe && nameRe.test(j.text)) || MED_WORDS.test(j.text)) medNotes.push({ at: j.at, text: j.text, from: 'journal' })
  }
  for (const n of Object.values(data.dayNotes || {})) {
    const t = Date.parse(n.at || (n.date ? n.date + 'T12:00:00' : ''))
    if (!inRange(t) || !n.text) continue
    if ((nameRe && nameRe.test(n.text)) || MED_WORDS.test(n.text)) medNotes.push({ at: n.at || n.date + 'T12:00:00', text: n.text, from: n.title || 'a task' })
  }
  medNotes.sort((x, y) => Date.parse(y.at) - Date.parse(x.at))
  // A medicine you wrote about that isn't on your med list.
  const written = []
  for (const k of days) for (const x of textsOn(k)) if (x.from !== 'condition' && x.from !== 'food') written.push(x)
  const newMeds = newMedMentions(written, names)

  // ── Moods ────────────────────────────────────────────────────
  const moods = (data.checkins || []).filter(c => c.mood != null && inRange(Date.parse(c.ts)))
  const lowDays = new Set(moods.filter(c => Number(c.moodFine ?? c.mood) <= 2).map(c => keyOf(Date.parse(c.ts))))
  const feelingCount = new Map()
  for (const c of moods) for (const id of c.emotions || []) feelingCount.set(id, (feelingCount.get(id) || 0) + 1)
  const mood = {
    count: moods.length,
    days: new Set(moods.map(c => keyOf(Date.parse(c.ts)))).size,
    avg: moods.length ? Math.round((moods.reduce((s, c) => s + Number(c.moodFine ?? c.mood), 0) / moods.length) * 10) / 10 : null,
    lowDays: [...lowDays].sort(),
    feelings: [...feelingCount].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([id, n]) => ({ id, name: emotionMeta(id)?.name || id, n })),
    notes: moods.filter(c => (c.note || '').trim()).map(c => ({ at: c.ts, text: c.note.trim(), mood: c.mood })).sort((x, y) => Date.parse(y.at) - Date.parse(x.at)),
    byPart: {},
  }
  // By time of day: the average in each part with a check-in in it, shown
  // once at least two parts have 3 or more. Just the numbers.
  const avgOf = (xs) => xs.length ? Math.round(xs.reduce((s, c) => s + Number(c.moodFine ?? c.mood), 0) / xs.length * 10) / 10 : null
  for (const part of ['morning', 'afternoon', 'evening', 'night']) {
    const xs = moods.filter(c => partOfDay(Date.parse(c.ts)) === part)
    if (xs.length) mood.byPart[part] = { avg: avgOf(xs), n: xs.length }
  }
  if (Object.values(mood.byPart).filter(x => x.n >= 3).length < 2) mood.byPart = {}

  // ── Conditions ───────────────────────────────────────────────
  const byFx = new Map()
  for (const e of data.episodes || []) {
    const s = Date.parse(e.start)
    const end = e.end ? Date.parse(e.end) : now
    if (!Number.isFinite(s) || end < a || s >= b) continue
    if (!byFx.has(e.effectId)) byFx.set(e.effectId, [])
    byFx.get(e.effectId).push({ ...e, s, end })
  }
  const conditions = []
  for (const [id, eps] of byFx) {
    const fx = fxById.get(id) || { id, name: 'A condition', kind: 'physical' }
    eps.sort((x, y) => x.s - y.s)
    const rated = eps.map(e => Number(e.intensity)).filter(n => n > 0)
    const parts = { morning: 0, afternoon: 0, evening: 0, night: 0 }
    for (const e of eps) parts[partOfDay(e.s)]++
    const usual = Object.entries(parts).sort((x, y) => y[1] - x[1])[0]
    // What came with it, counted over the times it was logged.
    const n = eps.length
    const meal = new Map(), dose = { n: 0 }, low = { n: 0 }
    for (const e of eps) {
      const k = keyOf(e.s), at = Math.round((e.s - startOf(k)) / 60000)
      // A meal counts against it once its window had begun.
      for (const m of mealMisses.get(k) || []) if (m.from <= at) meal.set(m.title, (meal.get(m.title) || 0) + 1)
      if (skippedDose.has(k) || skippedDose.has(shift(k, -1))) dose.n++
      if (lowDays.has(k)) low.n++
    }
    const counts = (x) => x >= 2 && x >= n / 2
    const with_ = []
    for (const [title, x] of meal) if (counts(x)) with_.push({ kind: 'meal', what: title, n: x, of: n, line: `No ${title.toLowerCase()} was recorded that day on ${x} of the ${n} times.` })
    if (counts(dose.n)) with_.push({ kind: 'dose', n: dose.n, of: n, line: `A dose was marked skipped that day or the day before on ${dose.n} of the ${n} times.` })
    if (counts(low.n)) with_.push({ kind: 'low', n: low.n, of: n, line: `A low mood was logged the same day on ${low.n} of the ${n} times.` })
    conditions.push({
      id, name: fx.name, kind: fx.kind === 'mental' ? 'mental' : 'physical', good: isGoodState(fx), color: fx.color, icon: fx.icon,
      times: n, days: new Set(eps.map(e => keyOf(e.s))).size,
      // One that ran 16 hours or more was most likely left on: its length isn't counted.
      mins: Math.round(eps.filter(e => e.end - e.s < LEFT_ON).reduce((s, e) => s + Math.max(0, Math.min(e.end, b) - Math.max(e.s, a)), 0) / 60000),
      leftOn: eps.filter(e => e.end - e.s >= LEFT_ON).length,
      intensity: rated.length ? { avg: Math.round(rated.reduce((s, x) => s + x, 0) / rated.length * 10) / 10, peak: Math.max(...rated), rated: rated.length } : null,
      usual: usual && usual[1] >= 2 && usual[1] >= n / 2 ? usual[0] : null,
      last: eps[eps.length - 1].start, running: eps.some(e => !e.end),
      notes: eps.filter(e => (e.note || '').trim()).map(e => ({ at: e.start, text: e.note.trim(), intensity: e.intensity ?? null })).reverse(),
      with: with_,
    })
  }
  conditions.sort((x, y) => y.times - x.times || y.mins - x.mins)

  return {
    from, to,
    physical: conditions.filter(c => c.kind === 'physical'),
    mental: conditions.filter(c => c.kind === 'mental'),
    mood, meds, hasMeds: medTasks(data).length > 0, medNotes, newMeds, meals, food,
    empty: !conditions.length && !moods.length && !meds.length && !medNotes.length && !newMeds.length && !meals.length && !food.length,
  }
}

// The raw entries behind the profile for [from, to], to save as a file: what
// you logged, not Bloom's summary of it. Places and photos are left out.
export function profileExport(data, { from, to, now = Date.now() }) {
  const a = startOf(from), b = startOf(to) + DAY
  const inR = (iso) => { const t = Date.parse(iso); return t >= a && t < b }
  const keyIn = (k) => { const d = String(k).slice(0, 10); return d >= from && d <= to }
  const strip = ({ photos, place, ...rest }) => rest
  const effects = (data.effects && data.effects.length) ? data.effects : DEFAULT_EFFECTS
  const usedFx = new Set((data.episodes || []).filter(e => inR(e.start) || (e.end && inR(e.end))).map(e => e.effectId))
  return {
    exportedAt: new Date(now).toISOString(), from, to,
    conditions: effects.filter(f => usedFx.has(f.id)).map(f => ({ id: f.id, name: f.name, kind: f.kind || 'physical' })),
    episodes: (data.episodes || []).filter(e => inR(e.start) || (e.end && inR(e.end))).map(strip),
    checkins: (data.checkins || []).filter(c => inR(c.ts)).map(strip),
    journal: (data.journal || []).filter(j => inR(j.at)).map(strip),
    dayNotes: Object.values(data.dayNotes || {}).filter(n => n.date && n.date >= from && n.date <= to).map(strip),
    food: (data.foodLog || []).filter(f => f && inR(new Date(f.eatenAt ?? f.photoAt ?? 0).toISOString())),
    medications: medTasks(data).map(m => ({ id: m.id, title: m.title, items: (m.rec?.subtasks || []).map(x => x.text) })),
    ticks: Object.fromEntries(Object.entries(data.completions || {}).filter(([k]) => keyIn(k))),
    repeatingTasks: (data.recurring || []).map(r => ({ id: r.id, title: splitTimePrefix(r.label || r.text || '').title, time: splitTimePrefix(r.label || '').time || '', freq: r.freq || '', days: r.days || [], block: !!r.block })),
    profile: healthProfile(data, { from, to, now }),
  }
}
