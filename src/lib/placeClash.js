// src/lib/placeClash.js
// Two things in different places can't overlap, and going from one to the
// other takes time. Coffee with Ann at 9:00 and Thaw at the lab at 9:50 can't
// both happen, and neither can Stain at the lab until 8:55 and coffee at 9:00.
//
// Where something happens comes from what the task says about itself:
//   a place set on the task (its location), or a "Location: …" line in its note
//   lab work by its name (thaw, stain, blocking, flow, comps…) → the lab
//   "… at Bravo" in the name → Bravo
//   going out by its name (coffee, lunch, dinner, drinks, happy hour…) → out
// Anything else (breakfast, check email, a Zoom chat) has no known place and is
// never flagged here. Time blocks (Work) hold other things and are left out by
// the caller.
//
// A lab step you start and leave running (a "timer" step: Thaw, Start
// thawing, Incubate, Spin down) needs you only at its start and its end, HANDS_MINS
// each. Between those you can be somewhere else, if there is time to get there
// and back.
//
// How long getting between two places takes: with a location set on both, an
// estimate from the distance; otherwise TRAVEL_MINS. The same place takes none.
//
// Pure: tests/placeClash.test.mjs. Minutes count from midnight of the day.

export const TRAVEL_MINS = 15
export const HANDS_MINS = 10

const LAB = /\b(thaw\w*|stain\w*|blocking|fc block|run flow|flow run|cell sort\w*|sorting cells|cell counts?|count (cells|samples)|isolat\w*|comps|compensation|aurora|cytometer|plating|harvest\w*|spin down|centrifug\w*|incubat\w*|cell culture|pcr|elisa|western blot|lyse|lysis|pipett\w*|cells|samples|ln2|eyewash\w*)\b/i
const TIMER = /^\s*start\b|\b(thaw\w*|incubat\w*|spin down|centrifug\w*)\b/i
// Classes and meetings have their own rooms; lab words in their names
// (Flow Class) don't put them at the bench.
const NOT_LAB_CATS = new Set(['class', 'meeting'])
const OUT = /\b(coffee|lunch|dinner|brunch|breakfast with|drinks?|happy hour|pub|bar|party|date night|movie|concert|game night|salsa|dance)\b/i

const plain = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// "Coffee at Bravo" → "Bravo"; "Happy hour at the Irish pub" → "Irish pub".
// "at 9", "at noon" and the like are times, not places.
function placeInTitle(title) {
  const m = /\bat\s+(?:the\s+)?([^,;:()!?]+?)\s*(?:$|[,;:()!?]|\s+(?:with|for|from|until|by|on|before|after|around)\b)/i.exec(String(title || ''))
  if (!m) return null
  const name = m[1].trim()
  if (!name || /^\d|^(noon|midnight|night|home time|least|most|once|first|last|all)\b/i.test(name)) return null
  return name
}

function placeInNote(note) {
  const m = /(?:^|\n)\s*(?:location|where|place)\s*:\s*([^\n]+)/i.exec(String(note || ''))
  return m ? m[1].trim().slice(0, 80) : null
}

// Where a task happens, as { key, name, kind, lat, lng } or null when it can't
// be told. key is what two places are compared by.
export function placeOf(t) {
  if (!t) return null
  const title = t.title || t.text || t.label || ''
  const loc = t.location
  if (loc && (loc.name || Number.isFinite(loc.lat))) {
    const name = loc.name || 'the place set on it'
    return { key: 'loc:' + (loc.name ? plain(loc.name) : `${loc.lat},${loc.lng}`), name, kind: 'set', lat: loc.lat, lng: loc.lng }
  }
  const noted = placeInNote(t.note || t.notes)
  if (noted) return { key: 'loc:' + plain(noted), name: noted, kind: 'set' }
  if (LAB.test(title) && !NOT_LAB_CATS.has(t.cat || t.tag)) return { key: 'lab', name: 'the lab', kind: 'lab' }
  const at = placeInTitle(title)
  if (at && !/^(home|the house)$/i.test(at)) return { key: 'loc:' + plain(at), name: at, kind: 'set' }
  if (at) return { key: 'home', name: 'home', kind: 'home' }
  if (OUT.test(title)) return { key: 'out:' + plain(title), name: title, kind: 'out' }
  return null
}

// A lab step you start and leave running.
export function isTimerStep(t) {
  if (!t) return false
  if (t.timer === true) return true
  const title = t.title || t.text || t.label || ''
  return LAB.test(title) && TIMER.test(title)
}

// The stretches you have to be there for: all of it, or for a timer step its
// start and its end.
export function presence(t) {
  const s = t.mins, e = t.mins + t.dur
  if (t.timer && t.dur > 2 * HANDS_MINS) return [{ s, e: s + HANDS_MINS }, { s: e - HANDS_MINS, e }]
  return [{ s, e }]
}

// Minutes to get from one place to the other.
export function travelBetween(p, q) {
  if (!p || !q || p.key === q.key) return 0
  if (Number.isFinite(p.lat) && Number.isFinite(q.lat) && Number.isFinite(p.lng) && Number.isFinite(q.lng)) {
    const R = 6371, rad = Math.PI / 180
    const dLat = (q.lat - p.lat) * rad, dLng = (q.lng - p.lng) * rad
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(dLng / 2) ** 2
    const km = 2 * R * Math.asin(Math.sqrt(h))
    // Roads aren't straight and parking takes a while: about 1.5 min a km plus 5.
    return Math.max(5, Math.ceil((km * 1.5 + 5) / 5) * 5)
  }
  return TRAVEL_MINS
}

const usable = (items) => (items || [])
  .filter(t => t && t.id != null && Number.isFinite(t.mins) && t.dur > 0 && t.place)
  .map((t, i) => ({ ...t, _i: i }))
  .sort((a, b) => a.mins - b.mins || a._i - b._i)

// How a and b (a starting first) clash, or null when they don't:
//   { kind: 'overlap' }                          both need you at once
//   { kind: 'travel', gap, travel }              too little time between
// `timerOnly` is set when one of them is a timer step, so it is its start or
// end that clashes.
export function pairClash(a, b) {
  if (!a.place || !b.place || a.place.key === b.place.key) return null
  const travel = travelBetween(a.place, b.place)
  const pa = presence(a), pb = presence(b)
  let worst = null
  for (const x of pa) for (const y of pb) {
    if (x.s < y.e && y.s < x.e) return { kind: 'overlap', travel, timerOnly: !!(a.timer || b.timer) }
    const gap = x.e <= y.s ? y.s - x.e : x.s - y.e
    if (gap < travel && (!worst || gap < worst.gap)) worst = { kind: 'travel', gap, travel }
  }
  if (worst) worst.timerOnly = !!(a.timer || b.timer)
  return worst
}

// Can a and b share time? True for two things in different places when one is
// a timer step whose start and end, with the trip each way, stay clear of the
// other. The timeline then draws them side by side and doesn't flag them.
export function canShareTime(a, b) {
  if (!a || !b || !a.place || !b.place || a.place.key === b.place.key) return false
  if (!a.timer && !b.timer) return false
  const [x, y] = a.mins <= b.mins ? [a, b] : [b, a]
  return !pairClash(x, y)
}

// Every clash between things in different places, flagged once on the one
// that starts later. Returns Map(laterId → { withId, kind, gap, travel,
// timerOnly }). When a task clashes with several, the nearest earlier one.
export function findPlaceClashes(items) {
  const list = usable(items)
  const out = new Map()
  for (let j = 0; j < list.length; j++) {
    const b = list[j]
    for (let i = j - 1; i >= 0; i--) {
      const a = list[i]
      const c = pairClash(a, b)
      if (c) { out.set(b.id, { withId: a.id, ...c }); break }
    }
  }
  return out
}
