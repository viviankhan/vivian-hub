// src/lib/wellness.js
// ─────────────────────────────────────────────────────────────
// The brain behind Bloom's wellness tab — a Finch/Quabble-style companion you
// grow by checking in, a DnD-style set of "status effects" you can toggle on and
// off (each toggle records a real time span), and the pattern analysis that ties
// mood, energy, conditions and finished tasks back together.
//
// Everything here is pure — no React, no storage — so it can be reasoned about
// (and unit-tested) on its own. The component wires it to the synced kv_store
// blobs (see storage.js: wellness_checkins / wellness_effects / wellness_episodes
// / wellness_game) and to the app's existing task/log data.
// ─────────────────────────────────────────────────────────────

// ── Dates ──────────────────────────────────────────────────────
// The app keys every day as local YYYY-MM-DD; we match that exactly so a
// wellness day lines up with the same day on the calendar and the task log.
import { energyOf, energyToSave } from './energy.js'
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
export function keyToDate(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}
// The last `n` day-keys ending today, oldest first (…, yesterday, today).
export function recentDayKeys(n) {
  const out = []
  const base = new Date(); base.setHours(0, 0, 0, 0)
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base); d.setDate(base.getDate() - i)
    out.push(dayKey(d))
  }
  return out
}
export function daysBetween(aKey, bKey) {
  const a = keyToDate(aKey), b = keyToDate(bKey)
  return Math.round((b - a) / 86400000)
}

// ── Clock times on a given day ─────────────────────────────────
// Backdating speaks two languages: the pickers deal in "HH:MM" clock time, the
// stored moments in ISO timestamps. These convert between them *on a named
// day*, so a time typed while looking at last Tuesday lands on last Tuesday.
export function atTimeOn(key, hhmm) {
  const d = keyToDate(key)
  const [h, m] = String(hhmm || '').split(':').map(Number)
  d.setHours(Number.isFinite(h) ? h : 12, Number.isFinite(m) ? m : 0, 0, 0)
  return d.toISOString()
}
// An ISO timestamp → the "HH:MM" a TimeField wants. Empty for anything unset.
export function timeOf(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
// Is this span the right way round? An end before its start is the one thing
// the time editors refuse to save.
export function spanOk(startIso, endIso) {
  if (!startIso || !endIso) return true
  return Date.parse(endIso) > Date.parse(startIso)
}
// Minutes between two ISO stamps (or to `now` while the span is still open).
export function spanMinutes(startIso, endIso, now = Date.now()) {
  const s = Date.parse(startIso)
  if (Number.isNaN(s)) return 0
  const e = endIso ? Date.parse(endIso) : now
  return Math.max(0, Math.round((e - s) / 60000))
}

// ── Mood & energy scales ───────────────────────────────────────
// Five steps, warm and legible. `color` is the watercolor pigment of that mood's
// cloud — reused for legends and the sparkline so everything reads as one palette.
export const MOODS = [
  { v: 1, label: 'Rough', color: '#A9CFEE' },   // blue
  { v: 2, label: 'Low',   color: '#B9A6E2' },   // purple
  { v: 3, label: 'Okay',  color: '#EFCB8C' },   // cream
  { v: 4, label: 'Good',  color: '#A9D68C' },   // green
  { v: 5, label: 'Great', color: '#F2A7C1' },   // pink
]
export const ENERGY = [
  { v: 1, label: 'Drained' },
  { v: 2, label: 'Tired' },
  { v: 3, label: 'Steady' },
  { v: 4, label: 'Lively' },
  { v: 5, label: 'Buzzing' },
]
export function moodMeta(v) { return MOODS.find(m => m.v === v) || MOODS[2] }
// The mood scale as one gradient, low to high — what the pickers show under
// the clouds in place of a word per cloud. The words are still each cloud's
// accessible name; the feelings underneath say what kind of low or high it is.
export const MOOD_GRADIENT = `linear-gradient(90deg, ${MOODS.map(m => m.color).join(', ')})`

// ── Complex emotions (the cloud "linings") ─────────────────────
// A mood (the cloud's body color) answers "how good/bad"; a complex emotion is
// the nuance layered on top — the shimmering lining around the cloud. A check-in
// can carry several. Each has its own watercolor pigment.
export const COMPLEX_EMOTIONS = [
  { id: 'anxiety',     name: 'Anxiety',     color: '#8E9BC4' },
  { id: 'excitement',  name: 'Excitement',  color: '#F4B24C' },
  { id: 'regret',      name: 'Regret',      color: '#9E8AA6' },
  { id: 'disgust',     name: 'Disgust',     color: '#8FB27A' },
  { id: 'anger',       name: 'Anger',       color: '#DB8A73' },
  { id: 'sadness',     name: 'Sadness',     color: '#7FA8C9' },
  { id: 'hope',        name: 'Hope',        color: '#9FD3C2' },
  { id: 'gratitude',   name: 'Gratitude',   color: '#EAD79A' },
  { id: 'overwhelm',   name: 'Overwhelm',   color: '#B0A0C8' },
  { id: 'loneliness',  name: 'Loneliness',  color: '#97A9B8' },
  { id: 'contentment', name: 'Contentment', color: '#F2B7CB' },
  { id: 'pride',       name: 'Pride',       color: '#F0C06A' },
]

// Custom emotions the user has added, and the ids they've hidden, live in a
// synced blob (see storage.js: wellness_emotions). They're mirrored into these
// module-level registers so emotionMeta() — which is called deep inside the
// cloud art, well away from the React tree — can resolve a custom emotion's
// name and colour everywhere the built-ins resolve, with no prop threading.
//   • Hiding an emotion only removes it from the *selectable* palette; its
//     metadata is kept so clouds already tagged with it still render correctly.
let CUSTOM_EMOTIONS = []
let HIDDEN_EMOTIONS = new Set()
let EMOTION_FOLDERS = {}   // which folder a feeling is kept in, by its id (lib/fxFolders.js)
// A soft palette a freshly-added emotion borrows its cloud-lining colour from,
// and the swatch set both pickers offer for choosing one.
export const EMOTION_PALETTE = [
  '#8E9BC4', '#F4B24C', '#9E8AA6', '#8FB27A', '#DB8A73', '#7FA8C9',
  '#9FD3C2', '#EAD79A', '#B0A0C8', '#97A9B8', '#F2B7CB', '#F0C06A',
]
// Sync the registers from the persisted prefs blob { custom:[{id,name,color}], hidden:[id], folders:{id:name} }.
export function registerEmotionPrefs(prefs) {
  const p = prefs || {}
  CUSTOM_EMOTIONS = Array.isArray(p.custom) ? p.custom.filter(e => e && e.id && e.name) : []
  HIDDEN_EMOTIONS = new Set(Array.isArray(p.hidden) ? p.hidden : [])
  EMOTION_FOLDERS = p.folders || {}
}
// The emotions offered in a picker: built-ins + custom, minus the hidden ones.
export function selectableEmotions() {
  return [...COMPLEX_EMOTIONS, ...CUSTOM_EMOTIONS].filter(e => !HIDDEN_EMOTIONS.has(e.id))
    .map(e => (EMOTION_FOLDERS[e.id] ? { ...e, folder: EMOTION_FOLDERS[e.id] } : e))
}
// Adding a feeling, taking one off the list, and moving them between folders,
// for every place that shows the mood sheet. Taking one off only hides it, so
// clouds already tagged with it still read back. `options` is what's offered now.
export function emotionEdits(prefs, options, save) {
  if (!save) return {}
  const was = { custom: prefs?.custom || [], hidden: prefs?.hidden || [], folders: prefs?.folders || {} }
  return {
    onAddEmotion: (name, color, folder) => {
      const nm = (name || '').trim()
      if (!nm || options.some(e => e.name.toLowerCase() === nm.toLowerCase())) return
      const made = makeEmotion(nm, color)
      save({ ...was, custom: [...was.custom, made], folders: folder ? { ...was.folders, [made.id]: folder } : was.folders })
      return made.id
    },
    onDeleteEmotion: (id) => save({ ...was, hidden: [...new Set([...was.hidden, id])] }),
    // `change` takes the list and gives it back with each one's `folder` as it should be.
    onEditEmotions: (change) => {
      const folders = { ...was.folders }
      for (const e of change(options)) { if (e.folder) folders[e.id] = e.folder; else delete folders[e.id] }
      save({ ...was, folders })
    },
  }
}
// Mint a new custom emotion. Colour is optional; otherwise one is borrowed from
// the palette so its cloud lining reads distinctly.
export function makeEmotion(name, color) {
  return {
    id: 'emo-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: (name || 'Emotion').trim().slice(0, 24) || 'Emotion',
    color: color || EMOTION_PALETTE[Math.floor(Math.random() * EMOTION_PALETTE.length)],
    custom: true,
  }
}
// Which way a built-in feeling leans, so a picker can put the ones that fit
// the mood you just chose first: the lows after a low cloud, the highs after
// a high one. Feelings you added yourself have no lean and keep their place.
const EMOTION_LEAN = {
  anxiety: -1, regret: -1, disgust: -1, anger: -1, sadness: -1, overwhelm: -1, loneliness: -1,
  excitement: 1, hope: 1, gratitude: 1, contentment: 1, pride: 1,
}
// Every option, always — only the order changes with the mood.
export function emotionsForMood(options, mood) {
  const list = [...(options || [])]
  if (mood == null || mood === 3) return list
  const want = mood < 3 ? -1 : 1
  const rank = (e) => { const l = EMOTION_LEAN[e.id] || 0; return l === want ? 0 : l === 0 ? 1 : 2 }
  return list.map((e, i) => ({ e, i })).sort((a, b) => rank(a.e) - rank(b.e) || a.i - b.i).map(x => x.e)
}
// ── What a cloud looks like ────────────────────────────────────
// A cloud starts as its mood: the shape, face and colour of that step on the
// low-to-high slider, as it always has. Each extra thing you say takes over
// one part of it, and only when you say it:
//   energy (optional slider, 1–5)     → it puffs up or shrinks (3 leaves it)
//   healthy ↔ sick (optional slider)  → it lightens or darkens
//   a feeling tagged underneath       → it takes that feeling's COLOUR, and its WEATHER
// A sad feeling rains, a happy one glimmers, an anxious one is windswept,
// anger carries a bolt, disgust hangs as fog. Feelings you added yourself
// colour the cloud but bring no weather.
export const EMOTION_WEATHER = {
  sadness: 'rain', loneliness: 'rain', regret: 'rain',
  excitement: 'glimmer', gratitude: 'glimmer', contentment: 'glimmer', pride: 'glimmer', hope: 'glimmer',
  anxiety: 'wind', overwhelm: 'wind',
  anger: 'storm', disgust: 'fog',
}
export function weatherOf(emotions) {
  const out = []
  for (const id of emotions || []) { const w = EMOTION_WEATHER[id]; if (w && !out.includes(w)) out.push(w) }
  return out.slice(0, 2)
}
export const CLOUD_PLAIN = '#DDE2EA'       // no feeling tagged yet: an uncoloured cloud
const hexRgb = (hex) => { const n = String(hex || '#ffffff').replace('#', ''); return [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16)) }
const rgbHex = (rgb) => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
// The tagged feelings' colours, mixed evenly.
export function cloudTint(emotions) {
  const cols = (emotions || []).map(id => emotionMeta(id)?.color).filter(Boolean).slice(0, 4).map(hexRgb)
  if (!cols.length) return CLOUD_PLAIN
  return rgbHex([0, 1, 2].map(i => cols.reduce((a, c) => a + c[i], 0) / cols.length))
}
// Healthy lightens the colour, sick darkens it; unsaid (or the middle) leaves it.
export function cloudShade(hex, health) {
  if (health == null || !Number.isFinite(Number(health))) return hex
  const t = Math.max(-1, Math.min(1, (Number(health) - 3) / 2))
  const [r, g, b] = hexRgb(hex)
  return t >= 0 ? rgbHex([r, g, b].map(v => v + (255 - v) * t * 0.55)) : rgbHex([r, g, b].map(v => v * (1 + t * 0.5)))
}
// Energy 1–5 → how much the cloud puffs up or shrinks. 3 (or unsaid) is its
// ordinary size.
export function cloudScale(energy) {
  const e = Math.max(1, Math.min(5, Number(energy) || 3))
  return 1 + 0.15 * (e - 3)
}
// The energy slider: blue for drained to pink for buzzing (Vivian, 2026-12-26),
// each blended with the theme's own colours so it still changes with the theme.
export const ENERGY_GRADIENT = 'linear-gradient(90deg, color-mix(in srgb, var(--bloom-header-start) 40%, #8FBCE6), var(--bloom-header-mid), color-mix(in srgb, var(--bloom-header-rose) 40%, #F0709E))'
export function energyMeta(v) { return ENERGY.find(m => m.v === v) || ENERGY[2] }

// Resolve an id to its metadata — built-in first, then any custom emotion.
// Hidden emotions still resolve here, so previously tagged clouds never break.
// One not saved yet can be given as itself, { color }.
export function emotionMeta(id) {
  if (id?.color) return id
  return COMPLEX_EMOTIONS.find(e => e.id === id) || CUSTOM_EMOTIONS.find(e => e.id === id) || null
}

// A rotating set of gentle reflection prompts — the "story"/therapist nudge that
// gives a check-in something to answer beyond a number. Seeded by day so the
// prompt is stable within a day but moves on tomorrow.
export const REFLECTION_PROMPTS = [
  'What is one thing that went okay today?',
  'What is taking up the most space in your head right now?',
  'What would make tomorrow 1% easier?',
  'What is your body asking for right now?',
  'Who or what are you grateful for today?',
  'What is one thing you can let go of tonight?',
  'When did you feel most like yourself today?',
  'What drained you today, and what refilled you?',
  'What is a small win worth naming?',
  'What do you need more of this week?',
]
export function promptForDay(key = dayKey()) {
  // Sum the digits of the date for a cheap, stable per-day index.
  const n = key.replace(/\D/g, '').split('').reduce((a, c) => a + (+c), 0)
  return REFLECTION_PROMPTS[n % REFLECTION_PROMPTS.length]
}

// ── The companion (gamified growth) ────────────────────────────
// A little plant that grows as you tend to it. Each stage is unlocked by level;
// the emoji is the reward you watch change. Kept deliberately plant-themed to
// match Bloom's whole metaphor.
export const COMPANION_STAGES = [
  { level: 1,  emoji: '🌱', name: 'Seedling' },
  { level: 3,  emoji: '🌿', name: 'Sprout' },
  { level: 6,  emoji: '☘️', name: 'Growing' },
  { level: 10, emoji: '🪴', name: 'Potted' },
  { level: 15, emoji: '🌷', name: 'Budding' },
  { level: 22, emoji: '🌸', name: 'Blooming' },
  { level: 30, emoji: '🌻', name: 'Radiant' },
  { level: 42, emoji: '🌳', name: 'Flourishing' },
]
export function stageForLevel(level) {
  let s = COMPANION_STAGES[0]
  for (const st of COMPANION_STAGES) if (level >= st.level) s = st
  return s
}
// The next growth milestone (for "3 levels to 🌷"), or null once fully grown.
export function nextStage(level) {
  return COMPANION_STAGES.find(s => s.level > level) || null
}

// Leveling curve: gently rising XP cost so early levels come fast and later ones
// feel earned. Level n needs this much XP banked to reach n+1.
export function xpForLevel(level) {
  return 40 + (level - 1) * 20
}
// Turn a running XP total into { level, into, need, pct } for the progress ring.
export function levelFromXp(totalXp) {
  let level = 1, xp = Math.max(0, Math.floor(totalXp || 0))
  while (xp >= xpForLevel(level)) { xp -= xpForLevel(level); level++ }
  const need = xpForLevel(level)
  return { level, into: xp, need, pct: Math.round((xp / need) * 100) }
}

// Reward sizes (petals == XP == the single soft currency, kept simple).
export const REWARDS = {
  checkIn: 12,       // a daily mood check-in
  reflection: 6,     // …with a written reflection
  streakBonus: 3,    // per consecutive day, capped
  streakBonusCap: 21,
  logEffect: 2,      // toggling a status effect on (self-awareness nudge)
}

// The default, freshly-seeded game state.
export function freshGame() {
  // `stars` is the spendable Voyage currency: it rises exactly like petals (both
  // are earned together) but, unlike petals/xp, it is spent to unlock planets
  // and fund expeditions.
  return { xp: 0, petals: 0, stars: 0, streak: 0, best: 0, lastCheckIn: null, companionName: 'Sprout', totalCheckIns: 0 }
}

// Apply a daily check-in to the game state and return { game, earned, leveledTo }.
// Streak counts consecutive calendar days; a same-day re-check never double-pays.
export function applyCheckIn(game, { key = dayKey(), hasReflection = false } = {}) {
  const g = { ...freshGame(), ...(game || {}) }
  const beforeLevel = levelFromXp(g.xp).level
  if (g.lastCheckIn === key) {
    // Already checked in today — editing doesn't re-award, just returns state.
    return { game: g, earned: 0, leveledTo: null }
  }
  const gap = g.lastCheckIn ? daysBetween(g.lastCheckIn, key) : null
  g.streak = gap === 1 ? (g.streak || 0) + 1 : 1
  g.best = Math.max(g.best || 0, g.streak)
  const streakBonus = Math.min(REWARDS.streakBonusCap, (g.streak - 1) * REWARDS.streakBonus)
  const earned = REWARDS.checkIn + (hasReflection ? REWARDS.reflection : 0) + streakBonus
  g.xp = (g.xp || 0) + earned
  g.petals = (g.petals || 0) + earned
  g.stars = (g.stars || 0) + earned
  g.lastCheckIn = key
  g.totalCheckIns = (g.totalCheckIns || 0) + 1
  const afterLevel = levelFromXp(g.xp).level
  return { game: g, earned, leveledTo: afterLevel > beforeLevel ? afterLevel : null }
}
// Award a small amount for any other tended action (e.g. logging an effect).
export function awardPetals(game, amount) {
  const g = { ...freshGame(), ...(game || {}) }
  g.xp = (g.xp || 0) + amount
  g.petals = (g.petals || 0) + amount
  g.stars = (g.stars || 0) + amount
  return g
}
// Grant stars only (no petals/xp) — e.g. a small consolation when an expedition
// comes back empty-handed.
export function grantStars(game, amount) {
  const g = { ...freshGame(), ...(game || {}) }
  g.stars = (g.stars || 0) + amount
  return g
}
// Spend stars (planet unlock / expedition). Returns the new game, or null when
// there aren't enough — the caller uses null to refuse the action.
export function spendStars(game, amount) {
  const g = { ...freshGame(), ...(game || {}) }
  if ((g.stars || 0) < amount) return null
  g.stars = g.stars - amount
  return g
}
// If today has passed with no check-in for 2+ days, the visible streak is stale;
// this reports the streak the user actually still holds (0 once it's broken).
export function liveStreak(game, todayKey = dayKey()) {
  if (!game || !game.lastCheckIn) return 0
  const gap = daysBetween(game.lastCheckIn, todayKey)
  return gap <= 1 ? (game.streak || 0) : 0
}

// ── Status effects (DnD-style conditions) ──────────────────────
// A toggleable condition — physical or mental — you can flip on when it starts
// and off when it lifts. Each is a definition; the on/off spans live as episodes.
// `kind` sorts them into the two columns; `icon` is a glyph id (see glyphs.jsx).
export const DEFAULT_EFFECTS = [
  { id: 'fx-migraine',  name: 'Migraine',    icon: 'brain',   color: '#B5838D', kind: 'physical' },
  { id: 'fx-nausea',    name: 'Nauseous',    icon: 'droplet', color: '#89B0AE', kind: 'physical' },
  { id: 'fx-fatigue',   name: 'Fatigued',    icon: 'battery', color: '#9A8FB0', kind: 'physical' },
  { id: 'fx-pain',      name: 'In pain',     icon: 'flame',   color: '#C97A6D', kind: 'physical' },
  { id: 'fx-sick',      name: 'Under weather',icon: 'cloud',  color: '#8FA9C0', kind: 'physical' },
  { id: 'fx-rested',    name: 'Well-rested', icon: 'sun',     color: '#6F9F8B', kind: 'physical' },
  { id: 'fx-anxious',   name: 'Anxious',     icon: 'storm',   color: '#8896B0', kind: 'mental' },
  { id: 'fx-low',       name: 'Low mood',    icon: 'rain',    color: '#7E92A6', kind: 'mental' },
  { id: 'fx-foggy',     name: 'Brain fog',   icon: 'cloud',   color: '#A79CB5', kind: 'mental' },
  { id: 'fx-wired',     name: 'Overstimulated', icon: 'flame',color: '#D0956B', kind: 'mental' },
  { id: 'fx-calm',      name: 'Calm',        icon: 'meditation', color: '#7BB0A6', kind: 'mental' },
  { id: 'fx-focused',   name: 'Focused',     icon: 'target',  color: '#6F9F8B', kind: 'mental' },
]
// A couple of effects read as "good" — used only to phrase insights kindly and
// to tint the chip; it never changes the math.
export const POSITIVE_EFFECTS = new Set(['fx-rested', 'fx-calm', 'fx-focused'])
// A good or steady state (well-rested, calm, healthy, fine) is not something
// with a severity: asking "how strong, 1 to worst it gets" of "Healthy" is
// backwards. The built-in good ones, and any you add whose name says so.
const GOOD_STATE = /\b(health(y|ier)?|well|rested|calm|relaxed|fine|okay|ok|good|great|stable|steady|normal|focused|energi[sz]ed|energetic|happy|content|clear(-| )?headed|refreshed|peaceful|better)\b/i
// "Pain free" and "No nausea" are good. "Not rested" and "Less energetic" aren't.
const WITHOUT_BAD = /\b(pain|ache|nausea|migraine|headache|symptom|cramp)s?[- ]?(free|less)\b|^no (more )?(pain|aches?|nausea|migraines?|headaches?|symptoms?|cramps?|fever|bloating)$/i
const TURNED = /\b(not|never|no|less|poorly|barely|hardly|isn[’']?t|don[’']?t|can[’']?t|trouble|hard to)\b/i
// Good only as the whole name: "Strong" is, "Strong headache" isn't.
const GOOD_ALONE = /^(feeling |feel |well[- ])?(strong|fit|hydrated|flexible|recovered|alert|awake|comfortable|limber|loose)$/i
// Neither good nor bad to have, only more or less of it (attractiveness): `good` is
// 'neutral'. Vivian (2026-12-29): "a neutral thing I can slide 1-10 on".
export const isNeutral = (fx) => fx?.good === 'neutral'
// Which way its 1 to 10 reads: true, false or 'neutral'.
export const goodOf = (fx) => (isNeutral(fx) ? 'neutral' : isGoodState(fx))
// Physical, mental, or 'both' when it's some of each.
export const FX_KINDS = [['physical', 'Physical'], ['mental', 'Mental'], ['both', 'Both']]
export function isGoodState(fx) {
  if (!fx) return false
  if (typeof fx.good === 'boolean') return fx.good          // you said so when you made it
  if (isNeutral(fx)) return false
  if (POSITIVE_EFFECTS.has(fx.id)) return true
  const name = String(fx.name || '').trim()
  if (WITHOUT_BAD.test(name)) return true
  return !TURNED.test(name) && (GOOD_STATE.test(name) || GOOD_ALONE.test(name))
}

// A soft swatch palette for custom conditions — muted, on-brand, all legible
// with white or dark text (iconColorOn picks per swatch). Shared by both the
// rail's quick-add and the wellness tab's full editor.
export const EFFECT_COLORS = ['#B5838D', '#C97A6D', '#D0956B', '#89B0AE', '#6F9F8B', '#7BB0A6', '#8896B0', '#9A8FB0', '#A79CB5', '#8FA9C0']
// Legacy default-condition icon ids (bare hand-drawn glyphs). Kept so the
// built-in DEFAULT_EFFECTS still resolve; custom conditions now pick from the
// full searchable icon set (see ColorIconPicker) and store "glyph:<id>" values.
export const EFFECT_ICONS = ['brain', 'droplet', 'battery', 'flame', 'cloud', 'rain', 'storm', 'sun', 'moon', 'heart', 'pulse', 'meditation', 'yoga', 'target', 'sparkle', 'bed', 'coffee', 'bulb', 'star', 'shield', 'flower', 'leaf']

// Some things happen and are over: they're logged at that time and never run.
// That is Status off (`once`). It's what you last left it on, and until then Bloom goes by the name.
const HAPPENS = /\b(bowel|bm|poop\w*|pooed|stools?|pee(d|ing)?|urinat\w*|vomit\w*|threw up|throw(ing)? up|puk(e|ed|ing)|nose ?bleeds?|bloody nose|hot flash(es)?|sneez\w*|faint(ed)?|passed out|seizures?|fell|falls?|spotting)\b/i
export const happensOnce = (name) => HAPPENS.test(String(name || ''))
// Logged as one moment: it ends when it starts.
export const isOnce = (ep) => !!ep?.end && ep.end === ep.start
// Every strength said for one, or none. While it was going there can be several.
export const strengthsOf = (ep) => { const all = (ep?.ratings || []).map(r => Number(r.n)).filter(n => n > 0); return all.length ? all : Number(ep?.intensity) > 0 ? [Number(ep.intensity)] : [] }

export function makeEffect({ name, icon, color, kind, good, folder, once }) {
  return {
    ...(typeof once === 'boolean' ? { once } : happensOnce(name) ? { once: true } : {}),
    ...(folder ? { folder } : {}),   // the bubble it's kept in (lib/fxFolders.js)
    // Whether it is a good thing to have (Healthy, Calm), a bad one (Migraine) or neither:
    // you say so when you make it. Decides how its 1–10 reads.
    ...(typeof good === 'boolean' || good === 'neutral' ? { good } : {}),
    id: 'fx-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: (name || 'New condition').trim(),
    icon: icon || 'sparkle',
    color: color || '#89B0AE',
    kind: kind === 'mental' || kind === 'both' ? kind : 'physical',
  }
}

// ── Intensity (the 1–10 scale a condition is felt at) ──────────
// Health tracking is only worth much to a clinician if it carries *how bad*, not
// just *whether*. Ten steps, matching the 0–10 scale a doctor already asks in —
// so a span read back from the rail can be quoted straight into a visit.
export const INTENSITY_MAX = 10
// How a condition's 1–10 reads, on its slider and everywhere after. It says how
// much of it there is now, never against a usual: something that happens once
// has no usual (Vivian, 2026-12-27). Good and bad read the same but for that word.
export function strengthLabel(n, good = false) {
  const v = Math.round(n || 0)
  if (v <= 0) return ''
  if (v <= 2) return 'Barely there'
  if (v <= 4) return 'A little'
  if (good === 'neutral') return v <= 6 ? 'Some' : v <= 9 ? 'A lot' : 'Most it gets'
  if (v <= 6) return good ? 'Pretty good' : 'Pretty bad'
  if (v <= 9) return good ? 'Really good' : 'Really bad'
  return good ? 'Best it gets' : 'Worst it gets'
}
export function strengthColor(n, good = false) {
  if (!good) return intensityColor(n)
  const t = Math.max(0, Math.min(1, ((n || 1) - 1) / 9))
  if (good === 'neutral') return `color-mix(in srgb, var(--forest) ${Math.round(t * 100)}%, var(--teal))`   // the theme's, as no end of it is the bad one
  const mix = (a, b) => Math.round(a + (b - a) * t)
  return `rgb(${mix(170, 62)}, ${mix(200, 150)}, ${mix(180, 110)})`
}
// The colour and words for a condition's 1–10, by whether it is a good thing to
// have. A strong migraine reads hot (orange, red); a strong Healthy or Calm
// reads green, because more of it is better.
export function conditionIntensityColor(n, fx) { return strengthColor(n, goodOf(fx)) }
export function conditionIntensityLabel(n, fx) { return strengthLabel(n, goodOf(fx)) }
// The scale runs cool → hot, so the row of dots reads as a ramp at a glance and
// a severe day is visibly a severe day in the journal.
export function intensityColor(n) {
  const v = Math.round(n || 0)
  if (v <= 0) return '#CFD6DE'
  if (v <= 3) return '#7BB0A6'
  if (v <= 6) return '#D9A05B'
  if (v <= 8) return '#C97A6D'
  return '#A8524C'
}

// ── Episodes (the recorded on/off spans) ───────────────────────
// Each episode is { id, effectId, start:ISO, end:ISO|null }. An open episode
// (end === null) is "active now". Toggling on opens one; toggling off closes the
// open one. Kept newest-relevant but never mutated in place by callers.
export function activeEpisode(episodes, effectId) {
  return (episodes || []).find(e => e.effectId === effectId && !e.end) || null
}
export function isActive(episodes, effectId) {
  return !!activeEpisode(episodes, effectId)
}
export function startEpisode(episodes, effectId, at = new Date(), note = '', photos = []) {
  if (isActive(episodes, effectId)) return episodes || []
  // `photos` holds ids only — the images themselves live one row each, well
  // away from this blob (see lib/photos.js).
  return [{ id: 'ep-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), effectId, start: at.toISOString(), end: null, note: note || '', photos: [...(photos || [])] }, ...(episodes || [])]
}
// Attach / update the free-text description on an effect's active episode.
export function setEpisodeNote(episodes, effectId, note) {
  let done = false
  return (episodes || []).map(e => {
    if (!done && e.effectId === effectId && !e.end) { done = true; return { ...e, note: note || '' } }
    return e
  })
}
// Set (or clear, with null) how hard an effect's active episode is being felt.
export function setEpisodeIntensity(episodes, effectId, n) {
  let done = false
  return (episodes || []).map(e => {
    if (!done && e.effectId === effectId && !e.end) { done = true; return { ...e, intensity: clampIntensity(n) } }
    return e
  })
}
// 1..10, or null for "not rated" — anything else is refused rather than stored.
export function clampIntensity(n) {
  const v = Math.round(Number(n))
  if (!Number.isFinite(v) || v < 1) return null
  return Math.min(INTENSITY_MAX, v)
}
// Attach / replace the photo ids on an effect's active episode.
export function setEpisodePhotos(episodes, effectId, photos) {
  let done = false
  return (episodes || []).map(e => {
    if (!done && e.effectId === effectId && !e.end) { done = true; return { ...e, photos: [...(photos || [])] } }
    return e
  })
}
// Change one recorded episode by its own id — how a photo is removed from a
// span that has already been logged (or long since ended).
export function patchEpisode(episodes, epId, patch) {
  return (episodes || []).map(e => (e.id === epId ? { ...e, ...patch } : e))
}
// The same, for one check-in in the check-ins array.
export function patchCheckin(checkins, id, patch) {
  return (checkins || []).map(c => (c.id === id ? { ...c, ...patch } : c))
}
// Record a span whose start — and possibly end — you are choosing yourself:
// how a condition gets logged after the fact, for a day that has already gone
// by, or for a stretch of this morning you only got round to writing down now.
// Unlike startEpisode this never refuses a second span, except where it would
// leave two open-ended episodes of the same condition running at once.
export function addEpisode(episodes, effectId, { start, end = null, note = '', photos = [], intensity = null } = {}) {
  if (!end && isActive(episodes, effectId)) return episodes || []
  const ep = {
    id: 'ep-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
    effectId,
    start: start || new Date().toISOString(),
    end: end || null,
    note: note || '',
    photos: [...(photos || [])],
    intensity: clampIntensity(intensity),
  }
  // Kept newest-first, like startEpisode leaves it, so "the open one" resolves
  // to the most recent span rather than whichever was appended last.
  return [ep, ...(episodes || [])].sort((a, b) => String(b.start).localeCompare(String(a.start)))
}
// Save one check-in, whether it came from a prompt or was logged directly.
export function checkInRecords({ mood, conditions = [], episodes = [], checkins = [], game, now = new Date(),
  aboutAt, via, about, eventKey, savePhotos = photos => photos || [] }) {
  const out = {}
  const retrospective = Number.isFinite(aboutAt)
  const at = retrospective ? new Date(aboutAt) : now
  const ts = at.toISOString()
  const date = dayKey(at)
  for (const condition of conditions) {
    if (!retrospective && !condition.once && isActive(episodes, condition.effectId)) continue
    out.episodes = addEpisode(out.episodes || episodes, condition.effectId, {
      start: ts, end: retrospective || condition.once ? ts : null, intensity: condition.intensity,
      note: String(condition.note || '').trim(), photos: savePhotos(condition.photos),
    })
  }
  if (mood?.mood != null) {
    const note = String(mood.note || '').trim()
    const entry = {
      id: 'ci-' + now.getTime().toString(36) + (retrospective ? '-then' : ''), date, ts,
      mood: mood.mood, ...energyToSave(mood.energy), emotions: mood.emotions || [], note, photos: savePhotos(mood.photos),
      ...(mood.fine != null && mood.fine !== mood.mood ? { moodFine: mood.fine } : {}),
      ...(mood.health != null ? { health: mood.health } : {}),
      ...(via ? { via } : {}), ...(about ? { about } : {}), ...(eventKey ? { eventKey } : {}),
      ...(retrospective ? { retrospective: true, answeredAt: now.toISOString() } : {}),
    }
    out.checkins = [...checkins, entry]
    if (game) {
      const count = checkins.filter(c => c.date === date && !c.retrospective).length
      if (retrospective && date !== dayKey(now)) out.game = awardPetals(game, 3)
      else if (!retrospective && count === 0) {
        const reward = applyCheckIn(game, { key: date, hasReflection: !!note })
        out.game = reward.game
        out.reward = { earned: reward.earned, leveledTo: reward.leveledTo }
      } else if (!retrospective && count < 5) {
        out.game = awardPetals(game, 3)
        out.reward = { earned: 3, leveledTo: null }
      }
    }
  }
  return out
}

export function endEpisode(episodes, effectId, at = new Date()) {
  let done = false
  return (episodes || []).map(e => {
    if (!done && e.effectId === effectId && !e.end) { done = true; return { ...e, end: at.toISOString() } }
    return e
  })
}
// Total open-ended or closed duration of an episode, in minutes.
export function episodeMinutes(ep, now = Date.now()) {
  const start = Date.parse(ep.start)
  const end = ep.end ? Date.parse(ep.end) : now
  return Math.max(0, Math.round((end - start) / 60000))
}
// "3h 20m" / "45m" / "2d 4h" — compact human duration from minutes.
export function fmtDuration(mins) {
  const m = Math.max(0, Math.round(mins || 0))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60), rm = m % 60
  if (h < 24) return rm ? `${h}h ${rm}m` : `${h}h`
  const d = Math.floor(h / 24), rh = h % 24
  return rh ? `${d}d ${rh}h` : `${d}d`
}

// Does any episode of `effectId` overlap the calendar day `key`?
export function effectOnDay(episodes, effectId, key) {
  const dayStart = keyToDate(key).getTime()
  const dayEnd = dayStart + 86400000
  return (episodes || []).some(e => {
    if (e.effectId !== effectId) return false
    const s = Date.parse(e.start)
    const en = e.end ? Date.parse(e.end) : Date.now()
    return s < dayEnd && en >= dayStart
  })
}
// Roll episodes up per effect: count of spans + total tracked minutes.
export function effectTotals(episodes) {
  const by = new Map()
  for (const e of episodes || []) {
    const row = by.get(e.effectId) || { effectId: e.effectId, count: 0, mins: 0 }
    row.count += 1; row.mins += episodeMinutes(e)
    by.set(e.effectId, row)
  }
  return by
}

// ── Check-in helpers (many per day) ────────────────────────────
// A day can hold several timestamped mood check-ins. This returns one day's,
// oldest first.
export function checkinsForDay(checkins, key = dayKey()) {
  return (checkins || []).filter(c => c.date === key)
    .sort((a, b) => String(a.ts).localeCompare(String(b.ts)))
}

// Turn a day's check-ins into time-proportional mood segments: each check-in's
// mood is treated as lasting from its timestamp until the next one (the last
// extends to `nowMs`, clamped to the day's end). This is what lets the end-of-
// day cloud blend the mood colors in proportion to how long each was present.
// Returns { segments:[{v,pct}], props:[{v,pct}] (by mood, desc), emotions:[id],
//           dominant, count }.
export function daySegments(checkins, key = dayKey(), nowMs = Date.now()) {
  const list = checkinsForDay(checkins, key)
  if (!list.length) return { segments: [], props: [], emotions: [], dominant: null, count: 0 }
  const dayStart = keyToDate(key).getTime()
  const dayEnd = dayStart + 86400000
  const first = Date.parse(list[0].ts)
  const end = Math.min(dayEnd, Math.max(nowMs, first + 60000))
  const raw = list.map((c, i) => {
    const t = Date.parse(c.ts)
    const tNext = i + 1 < list.length ? Date.parse(list[i + 1].ts) : end
    return { v: c.mood, weight: Math.max(60000, tNext - t) }   // ≥1min each
  })
  const total = raw.reduce((a, s) => a + s.weight, 0) || 1
  const segments = raw.map(s => ({ v: s.v, pct: s.weight / total }))
  const byMood = new Map()
  segments.forEach(s => byMood.set(s.v, (byMood.get(s.v) || 0) + s.pct))
  const props = [...byMood.entries()].map(([v, pct]) => ({ v, pct })).sort((a, b) => b.pct - a.pct)
  const emotions = [...new Set(list.flatMap(c => c.emotions || []))]
  // The overall mood is the time-weighted average across the day (rounded to a
  // 1..5 face), which can differ from the single most-present (dominant) mood.
  const overall = Math.max(1, Math.min(5, Math.round(segments.reduce((a, s) => a + s.v * s.pct, 0))))
  return { segments, props, emotions, dominant: props[0]?.v ?? null, overall, count: list.length }
}

// How present each complex emotion was across a day, normalized to sum ≈ 1
// (by how many of the day's moments carried it). Drives the proportion of each
// emotion's colour in the cloud's star-mist. Sorted most-present first.
export function emotionWeights(checkins, key = dayKey()) {
  const list = checkinsForDay(checkins, key)
  const counts = new Map()
  for (const c of list) for (const e of (c.emotions || [])) counts.set(e, (counts.get(e) || 0) + 1)
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  if (!total) return []
  return [...counts.entries()]
    .map(([id, n]) => ({ id, weight: n / total }))
    .sort((a, b) => b.weight - a.weight)
}

// The dates that have any check-in, newest first (the "past skies" journal).
export function pastDayKeys(checkins, n = 21) {
  return [...new Set((checkins || []).map(c => c.date))].sort().reverse().slice(0, n)
}

function mean(nums) {
  const xs = nums.filter(n => typeof n === 'number' && !Number.isNaN(n))
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
}
function round1(n) { return n == null ? null : Math.round(n * 10) / 10 }

function cap(s) { return (s || '').charAt(0).toUpperCase() + (s || '').slice(1) }

// A tiny 14-day mood trend for the sparkline: [{ date, mood|null }], where a
// day's mood is the average across all its check-ins.
export function moodTrend(checkins, n = 14) {
  const byDay = new Map()
  ;(checkins || []).forEach(c => {
    if (c.mood == null) return
    const a = byDay.get(c.date) || []
    a.push(c.mood); byDay.set(c.date, a)
  })
  return recentDayKeys(n).map(key => {
    const a = byDay.get(key)
    return { date: key, mood: a && a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : null }
  })
}

// The shareable progress summary (plain text) — used by the Web Share sheet and
// the copy button, so "share with a friend" works with no social backend.
// `tracked` is how many of the last seven days have a check-in — the share
// card carries the same week the scene does, never an all-time count.
export function shareText({ game, tracked, stage }) {
  const lv = levelFromXp(game?.xp || 0)
  const streak = liveStreak(game)
  const lines = [
    `${stage.emoji} My Bloom companion is a level ${lv.level} ${stage.name}!`,
    `🔥 ${streak}-day check-in streak · 🌸 ${game?.petals || 0} petals`,
    `📈 ${tracked} of the last 7 days checked in`,
    `Growing a calmer week, one check-in at a time.`,
  ]
  return lines.join('\n')
}

// ── Looking back over a window ─────────────────────────────────
// The Insights tab and the wellness journal both read the same few shapes: a
// day-by-day series, its headline numbers, and what each condition cost inside
// a window. They live here, pure, so a chart and a stat tile can never disagree.

// Every day-key from `fromKey` to `toKey`, inclusive, oldest first.
export function dayKeysBetween(fromKey, toKey) {
  const out = []
  const d = keyToDate(fromKey), end = keyToDate(toKey)
  while (d <= end) { out.push(dayKey(d)); d.setDate(d.getDate() + 1) }
  return out
}

// One row per day from `fromKey` to `toKey`, oldest first: the day's average
// mood and energy, how many moments it holds, and the complex emotions tagged
// on it. Days with nothing logged keep nulls so a chart can leave an honest gap.
export function moodSeriesBetween(checkins, fromKey, toKey) {
  const byDay = new Map()
  for (const c of checkins || []) {
    if (c.mood == null) continue
    const a = byDay.get(c.date) || { mood: [], energy: [], emotions: new Set() }
    a.mood.push(c.mood)
    if (energyOf(c) != null) a.energy.push(energyOf(c))
    for (const e of c.emotions || []) a.emotions.add(e)
    byDay.set(c.date, a)
  }
  return dayKeysBetween(fromKey, toKey).map(key => {
    const a = byDay.get(key)
    return {
      date: key,
      mood: a ? round1(mean(a.mood)) : null,
      energy: a && a.energy.length ? round1(mean(a.energy)) : null,
      count: a ? a.mood.length : 0,
      emotions: a ? [...a.emotions] : [],
    }
  })
}
// The same over the last `n` days ending today.
export function moodSeries(checkins, n = 30) {
  const keys = recentDayKeys(n)
  return moodSeriesBetween(checkins, keys[0], keys[keys.length - 1])
}

// The headline numbers for a mood series: how many days have anything, the
// average mood and energy, which way the later half moved against the earlier
// (in mood points; + is up), and the best and hardest days.
export function moodSummary(series) {
  const days = (series || []).filter(d => d.mood != null)
  if (!days.length) return { days: 0, moments: 0, avg: null, energy: null, direction: 0, best: null, worst: null }
  const avg = round1(mean(days.map(d => d.mood)))
  const withEnergy = days.filter(d => d.energy != null)
  const energy = withEnergy.length ? round1(mean(withEnergy.map(d => d.energy))) : null
  const half = Math.floor(days.length / 2)
  const first = days.slice(0, half), last = days.slice(half)
  const direction = first.length && last.length ? round1(mean(last.map(d => d.mood)) - mean(first.map(d => d.mood))) : 0
  let best = days[0], worst = days[0]
  for (const d of days) { if (d.mood > best.mood) best = d; if (d.mood < worst.mood) worst = d }
  return { days: days.length, moments: days.reduce((a, d) => a + d.count, 0), avg, energy, direction, best, worst }
}

// Which complex emotions kept coming up across a series — one count per day
// they were tagged, most-present first.
export function emotionTally(series) {
  const counts = new Map()
  for (const d of series || []) for (const e of d.emotions || []) counts.set(e, (counts.get(e) || 0) + 1)
  return [...counts.entries()].map(([id, days]) => ({ id, days })).sort((a, b) => b.days - a.days)
}

// effectTotals, but only the part of each span that fell between two days —
// a migraine that started before the window counts from the window's first
// morning, not from when it began, and one still running stops counting at
// the window's end (or now, whichever comes first). Carries the worst
// intensity rated.
export function effectTotalsBetween(episodes, fromKey, toKey, now = Date.now()) {
  const from = keyToDate(fromKey).getTime()
  // Step a calendar day for the end edge: on a clock-change day 24 hours lands
  // an hour either side of midnight.
  const endDay = keyToDate(toKey); endDay.setDate(endDay.getDate() + 1)
  const to = Math.min(now, endDay.getTime())
  const by = new Map()
  for (const e of episodes || []) {
    const s = Date.parse(e.start)
    if (Number.isNaN(s)) continue
    const en = e.end ? Date.parse(e.end) : now
    const a = Math.max(s, from), b = Math.min(en, to)
    if (isOnce(e) ? s < from || s >= to : b <= a) continue   // one moment has no length, and still counts
    const row = by.get(e.effectId) || { effectId: e.effectId, count: 0, mins: 0, peak: 0 }
    row.count += 1
    row.mins += Math.round((b - a) / 60000)
    row.peak = Math.max(row.peak, ...strengthsOf(e))
    by.set(e.effectId, row)
  }
  return by
}
// The same over the last `n` days ending today.
export function effectTotalsWithin(episodes, n, now = Date.now()) {
  const keys = recentDayKeys(n)
  return effectTotalsBetween(episodes, keys[0], keys[keys.length - 1], now)
}

// The last `weeks` calendar weeks as rows of seven day-keys, Monday first,
// ending with the week that holds today. The grid stays rectangular, so the
// days after today come back too — flagged `future` for the UI to leave blank.
export function calendarWeeks(weeks = 6, todayKey = dayKey()) {
  const today = keyToDate(todayKey)
  const dow = (today.getDay() + 6) % 7            // Monday → 0
  const end = new Date(today); end.setDate(today.getDate() + (6 - dow))
  const start = new Date(end); start.setDate(end.getDate() - weeks * 7 + 1)
  const rows = []
  for (let w = 0; w < weeks; w++) {
    const row = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + w * 7 + i)
      const key = dayKey(d)
      row.push({ key, day: d.getDate(), first: d.getDate() === 1, future: key > todayKey })
    }
    rows.push(row)
  }
  return rows
}
