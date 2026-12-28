// src/lib/placeKinds.js
// ─────────────────────────────────────────────────────────────
// What kind of place a stop was, so a stay can be written down as what you
// did there and not only where you were:
//
//   Summit Climbing Gym   → exercise → "Climbing at Summit Climbing Gym"
//   Five Guys           → food     → "Ate at Five Guys"
//   Mom's place         → people   → "At Mom's place"   (a location, not an activity)
//
// The kind comes from, in order: what you chose when you labelled the place,
// OpenStreetMap's own tags for the spot (amenity=restaurant, sport=climbing),
// and failing both, the words in its name.
//
// Kinds with an `activity` are things you DO (they go in the time log as
// well); the rest are just places you were.
//
// Pure: tests/placeKinds.test.mjs.
// ─────────────────────────────────────────────────────────────

import { modeMeta } from './ride.js'
export const PLACE_KINDS = [
  { id: 'home',     label: 'Home',            emoji: 'glyph:house' },
  { id: 'people',   label: 'Family & friends', emoji: 'glyph:heart' },
  { id: 'work',     label: 'Work',            emoji: 'glyph:briefcase' },
  { id: 'study',    label: 'Study',           emoji: 'glyph:book', activity: 'Studying',  verb: 'Studied at' },
  { id: 'exercise', label: 'Exercise',        emoji: 'glyph:run', activity: 'Exercise',  verb: 'Worked out at' },
  { id: 'food',     label: 'Food & drink',    emoji: 'glyph:utensils', activity: 'Eating out', verb: 'Ate at' },
  { id: 'health',   label: 'Health',          emoji: 'glyph:stethoscope', activity: 'Appointment', verb: 'Appointment at' },
  { id: 'errand',   label: 'Shops & errands', emoji: 'glyph:cart', activity: 'Errands',   verb: 'Errand at' },
  { id: 'outdoors', label: 'Outdoors',        emoji: 'glyph:tree', activity: 'Outdoors',  verb: 'Out at' },
  { id: 'fun',      label: 'Going out',       emoji: 'glyph:ticket', activity: 'Going out', verb: 'Out at' },
  { id: 'place',    label: 'Somewhere else',  emoji: 'glyph:pin' },
]
const BY_ID = new Map(PLACE_KINDS.map(k => [k.id, k]))
export const kindMeta = (id) => BY_ID.get(id) || BY_ID.get('place')

// A sport, when the map or the name says which, names the activity better
// than "Exercise" does.
const SPORTS = [
  [/climb|boulder/i, 'Climbing', 'Climbed at'],
  [/yoga/i, 'Yoga', 'Yoga at'],
  [/pilates/i, 'Pilates', 'Pilates at'],
  [/swim|pool|aquatic/i, 'Swimming', 'Swam at'],
  [/danc/i, 'Dancing', 'Danced at'],
  [/martial|judo|karate|jiu|boxing|taekwondo/i, 'Martial arts', 'Trained at'],
  [/tennis|pickleball|squash|badminton/i, 'Racquet sports', 'Played at'],
  [/skat|hockey|rink/i, 'Skating', 'Skated at'],
  [/golf/i, 'Golf', 'Golfed at'],
]
function sportOf(text) {
  for (const [re, activity, verb] of SPORTS) if (re.test(text)) return { activity, verb }
  return null
}

const FOOD_AMENITY = ['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'food_court', 'ice_cream', 'biergarten']
const HEALTH_AMENITY = ['clinic', 'doctors', 'dentist', 'hospital', 'pharmacy', 'veterinary']
// A campus is as often where you work as where you study, so only a library
// counts as studying without being told.
const STUDY_AMENITY = ['library']
const FUN_AMENITY = ['cinema', 'theatre', 'nightclub', 'arts_centre', 'community_centre', 'casino']
const ERRAND_AMENITY = ['bank', 'post_office', 'fuel', 'car_wash', 'marketplace', 'atm']

// From OpenStreetMap: { category, type, tags } — category/type as Nominatim
// gives them (amenity / restaurant), tags any extra ones (sport=climbing).
export function kindFromOsm({ category = '', type = '', tags = {} } = {}) {
  const t = tags || {}
  const amenity = category === 'amenity' ? type : (t.amenity || '')
  const leisure = category === 'leisure' ? type : (t.leisure || '')
  const sport = String(t.sport || '')
  if (sport || ['sports_centre', 'fitness_centre', 'sports_hall', 'pitch', 'swimming_pool', 'ice_rink', 'track', 'dance', 'fitness_station', 'golf_course'].includes(leisure)) return 'exercise'
  if (FOOD_AMENITY.includes(amenity)) return 'food'
  if (HEALTH_AMENITY.includes(amenity) || category === 'healthcare' || t.healthcare) return 'health'
  if (STUDY_AMENITY.includes(amenity)) return 'study'
  if (FUN_AMENITY.includes(amenity) || category === 'tourism' || ['bowling_alley', 'amusement_arcade', 'escape_game', 'stadium'].includes(leisure)) return 'fun'
  if (['park', 'garden', 'nature_reserve', 'dog_park', 'playground', 'beach_resort'].includes(leisure) || category === 'natural') return 'outdoors'
  if (category === 'shop' || t.shop || ERRAND_AMENITY.includes(amenity)) return 'errand'
  if (category === 'office' || t.office) return 'work'
  return ''
}

const NAME_RULES = [
  ['home',     /^\s*home\s*$|\bmy (place|apartment|house|apt)\b/i],
  ['people',   /\b(mom|mum|dad|grandma|grandpa|nana|aunt|uncle|sister|brother|parents|friend)(['’]?s)?\b|['’]s (place|house|apartment)\b/i],
  ['exercise', /\b(gym|fitness|climb\w*|boulder\w*|yoga|pilates|crossfit|ymca|rec(reation)? cent(er|re)|athletic|aquatic|dojo|martial)\b/i],
  ['food',     /\b(restaurant|cafe|café|coffee|grill|diner|pizza|pizzeria|burger|taco|sushi|ramen|bistro|bakery|kitchen|eatery|bar|pub|brew\w*|deli|bbq|noodle|chipotle|starbucks|mcdonald|five guys|panera|subway)\b/i],
  ['study',    /\b(library|study (room|hall|space))\b/i],
  ['health',   /\b(clinic|hospital|pharmacy|dentist|dental|doctor|medical|therapy|therapist|urgent care)\b/i],
  ['work',     /\b(work|office|lab|laboratory)\b/i],
  ['errand',   /\b(store|market|grocery|target|walmart|costco|trader joe|mall|bank|post office|gas|pharmacy)\b/i],
  ['outdoors', /\b(park|trail|lake|beach|garden|forest|preserve)\b/i],
  ['fun',      /\b(cinema|theat(er|re)|museum|bowling|arcade|club|concert|stadium)\b/i],
]
export function kindFromName(name) {
  const n = String(name || '')
  for (const [kind, re] of NAME_RULES) if (re.test(n)) return kind
  return ''
}

// The kind of a stop. `chosen` is what you picked when you labelled it,
// `osm` the kind the map lookup found (lib/placeNames.js spotKind).
export function placeKind({ name = '', chosen = '', osm = '' } = {}) {
  return (BY_ID.has(chosen) && chosen) || (BY_ID.has(osm) && osm) || kindFromName(name) || 'place'
}

const hm = (mins) => {
  const m = Math.max(0, Math.round(mins))
  if (m < 60) return `${m}m`
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`
}

// A stay, written down.
//   → { kind, emoji, activity|null, text, title }
// text is the line on the day ("Climbed at Summit Climbing Gym"), title the
// time-log entry ("Climbing at Summit Climbing Gym").
export function describeStay({ label = '', kind = 'place', sport = '' } = {}) {
  const k = kindMeta(kind)
  const where = String(label || '').split(',')[0].trim() || 'an unnamed spot'
  let activity = k.activity || null, verb = k.verb || 'At'
  if (kind === 'exercise') {
    const s = sportOf(`${sport} ${where}`)
    if (s) { activity = s.activity; verb = s.verb }
  }
  return {
    kind: k.id, emoji: k.emoji, activity,
    text: activity ? `${verb} ${where}` : (kind === 'home' && /^home$/i.test(where) ? 'At home' : `At ${where}`),
    title: activity ? `${activity} at ${where}` : where,
  }
}

// The stays worth writing into the time log: finished, an activity kind, and
// long enough to have been one (not a drive past the restaurant).
//   rows: dayPath() rows with `kind` filled in (see PlacesDay)
// → [{ id, date, mins, title, kind, start }]
export const MIN_ACTIVITY_MINS = 15
export const MIN_RIDE_MINS = 5
// A ride that seems to end nowhere in particular may only be a phone gone
// quiet on the road (no signal). Check-ins up to 45 minutes apart still join
// into one trip (placeStamps.js TRIP_GAP_MS), so it isn't over before that.
const QUIET_RIDE_MS = 45 * 60000
export function activityLogs(rows, { dateKey, logged = {}, now = Date.now() } = {}) {
  const out = []
  for (const [i, r] of (rows || []).entries()) {
    // A finished trip is an activity too: "Bus ride", "Walk".
    // …but only once it has been over for a quarter of an hour. Logged the
    // moment the first leg stopped, a bus journey went down as the seven
    // minutes to the stop, and the rest of it was never added.
    // Nor while it only looks over: a long drive went down as its first 51
    // minutes when the check-ins paused on the way.
    const after = rows[i + 1]
    const nowhere = !!after && after.ongoing && !after.named
    if (r.kind === 'travel' && now - r.end < (nowhere ? QUIET_RIDE_MS : 15 * 60000)) continue
    if (r.kind === 'travel' && r.mode && !r.ongoing && r.mins >= MIN_RIDE_MINS) {
      const id = 'pl-' + Math.floor(r.start / 60000).toString(36)
      const title = modeMeta(r.mode).log
      if (title && !(id in logged)) out.push({ id, date: dateKey, mins: r.mins, title, kind: 'ride', start: r.start })
      continue
    }
    if (r.kind !== 'stay' || r.ongoing || r.mins < MIN_ACTIVITY_MINS) continue
    const d = describeStay({ label: r.label, kind: r.placeKind, sport: r.sport })
    if (!d.activity || r.label === 'Unnamed spot') continue
    const id = 'pl-' + Math.floor(r.start / 60000).toString(36)
    if (id in logged) continue
    out.push({ id, date: dateKey, mins: r.mins, title: d.title, kind: d.kind, start: r.start })
  }
  return out
}
export { hm as fmtStay }
