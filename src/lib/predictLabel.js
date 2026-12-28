// src/lib/predictLabel.js
// ─────────────────────────────────────────────────────────────
// Which label a new task should start with, worked out from what you've labeled
// before. With no real evidence it stays unlabeled.
//
// Vivian (2026-12-27): "blooms suggested labels are pretty off bc tell me why I
// labeled breakfast a meeting and didn't add the health label". One conference
// had "Check-In, Breakfast, and T-Shirt Pickup" as a meeting, "break" was taken
// for the same word as "breakfast", and a label used less often counted for more.
// So now:
//   the same title, labeled before, settles it; the last few times count most;
//   else its words do. A word says as much as its share of the title it was in,
//     and only by where it usually goes: one that has gone with everything says little;
//   a plain meal (Breakfast, Lunch, Eat dinner) is learned from the other plain meals;
//   when labels are close, nothing is guessed.
//
// Pure: tests/predictLabel.test.mjs.
// ─────────────────────────────────────────────────────────────

// Filler words that shouldn't drive a prediction (mirrors the glyph stopwords).
const STOPWORDS = new Set(('a an the to of in on at for with and or but my me your our this that these those ' +
  'is be am are do does go get got set make made take give given have has had new some any it its ' +
  'up out off via about into from over again more less week day today tomorrow morning night ' +
  'call meeting appt appointment session').split(/\s+/))

// Fold a word toward a stem so plurals / verb forms line up ("meetings" →
// "meeting", "running" → "run"). Same shape as glyphs.jsx's stem().
function stem(w) {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3)
  if (w.length > 5 && w.endsWith('ed'))  return w.slice(0, -2)
  if (w.length > 4 && w.endsWith('es'))  return w.slice(0, -2)
  if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}

// Pull the meaningful, stemmed words out of a title.
export function tokens(title) {
  const raw = String(title || '').toLowerCase().match(/[a-z]+/g) || []
  return [...new Set(raw.filter(w => w.length >= 3 && !STOPWORDS.has(w)).map(stem))]
}

// Strip a leading "9:30 AM — " time prefix a recurring label may carry, so the
// prefix words don't pollute the learned vocabulary.
function stripTimePrefix(label) {
  return String(label || '').replace(/^~?\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*[—–-]\s*/i, '')
}

// A title that is only a meal: "Lunch", "Eat dinner". Not "Lunch with Ann", which
// is about her, or "Check-in, breakfast and pickup".
const MEAL = /^(?:(?:eat|have|make|get|quick|late|early|my)\s+)*(?:breakfast|brunch|lunch|dinner|supper|snacks?)$/
const plain = (title) => String(title || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const isPlainMeal = (title) => MEAL.test(plain(title))

const addTo = (map, key, cat, n) => {
  let counts = map.get(key)
  if (!counts) { counts = new Map(); map.set(key, counts) }
  counts.set(cat, (counts.get(cat) || 0) + n)
}

// history: [{ title, cat, at }], at being when it was made (ms), if that's known.
//   titles  Map(title -> [{ cat, at }]), the newest first
//   words   Map(word -> Map(label -> how much it was about that word))
//   meals   Map(label -> how many plain meals had it)
export function buildLabelModel(history = []) {
  const titles = new Map(), words = new Map(), meals = new Map()
  for (const item of history) {
    if (!item || !item.cat) continue
    const key = plain(item.title), ws = tokens(item.title)
    if (key) titles.set(key, [...(titles.get(key) || []), { cat: item.cat, at: item.at || 0 }])
    for (const w of ws) addTo(words, w, item.cat, 1 / ws.length)
    if (isPlainMeal(item.title)) meals.set(item.cat, (meals.get(item.cat) || 0) + 1)
  }
  for (const list of titles.values()) list.sort((a, b) => b.at - a.at)
  return { titles, words, meals }
}

// Turn the app's raw data into the history the model wants.
export function historyFromData({ commitments = [], recurring = [] } = {}) {
  const out = []
  for (const c of commitments) {
    if (c && c.cat && (c.text || '').trim()) out.push({ title: c.text, cat: c.cat, at: Date.parse(c.createdAt) || 0 })
  }
  for (const r of recurring) {
    const cat = r && (r.cat || r.tag)
    const label = r && (r.label != null ? r.label : r.text)
    if (cat && label) out.push({ title: stripTimePrefix(label), cat, at: Date.parse(r.createdAt) || 0 })
  }
  return out
}

const LAST = 5            // how many of the same title are looked at
const ENOUGH = 0.5        // this much evidence, about one task half about that word
const LEAD = 0.6          // the best label's share of all of it

// The label with a clear lead, or null.
function clearest(counts, valid, enough = ENOUGH) {
  let best = null, top = 0, all = 0
  for (const [cat, n] of counts) {
    if (!valid(cat)) continue
    all += n
    if (n > top) { top = n; best = cat }
  }
  return top >= enough && top / all >= LEAD ? best : null
}

// A label id for a title, or null when there isn't enough to go on.
// `validIds` (when given) keeps it to labels that still exist.
export function predictLabel(title, model, validIds = null) {
  if (!model?.words) return null
  const valid = (cat) => !validIds || validIds.has(cat)

  // The same title before: each one back counts a bit less than the one after it.
  const same = (model.titles.get(plain(title)) || []).filter(x => valid(x.cat)).slice(0, LAST)
  const before = new Map()
  same.forEach((x, i) => before.set(x.cat, (before.get(x.cat) || 0) + 0.75 ** i))

  if (isPlainMeal(title)) {
    // Your meals together, with this one's own label counted on top.
    for (const [cat, n] of model.meals) before.set(cat, (before.get(cat) || 0) + n / 2)
    return clearest(before, valid)
  }
  if (same.length) return clearest(before, valid, 0)

  const score = new Map()
  for (const w of tokens(title)) {
    const counts = [...(model.words.get(w) || [])].filter(([cat]) => valid(cat))
    const all = counts.reduce((n, [, c]) => n + c, 0)
    // n × its share: a word split between labels counts for less than one that isn't.
    for (const [cat, n] of counts) score.set(cat, (score.get(cat) || 0) + Math.min(n, 3) * (n / all))
  }
  return clearest(score, valid)
}
