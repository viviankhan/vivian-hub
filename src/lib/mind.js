// src/lib/mind.js
// ─────────────────────────────────────────────────────────────
// What Bloom asks you about, and what it remembers of the answers.
//
// One synced blob (storage.js: wellness_mind):
//   rules    — when to ask, what's in good morning and goodnight, which words mean "studying"
//   answered — { promptKey: ms }  questions already answered or waved off
//   nights   — { 'YYYY-MM-DD': { reasons: [id], rested: id, at } }  what kept you up
//   phases   — { 'YYYY-MM-DD': 'manic'|'depressive'|'mixed'|'stable' }  your own word for a day
//   badges   — { 'YYYY-MM-DD': { glyph, metal, why, at } }  the coin a day was given at goodnight
//   mornings — { 'YYYY-MM-DD': { at, done } }  good morning, opened or put away that day
//   outfits  — { 'YYYY-MM-DD': { items, note, … } }  what you picked to wear that day (lib/daybreak.js)
//   placeLogged / placeAsked — which stays were already written down / asked about
//   songFeels — how a play of a song felt: stars, effects, a note (lib/songFeel.js)
//   feelChoices — your own effects kept as chips; songArt — your own picture for a song (lib/songFeel.js)
//
// And the questions themselves: which planned things you missed, when you got
// somewhere late, and a late night — each turned into a prompt with a stable
// key so it is asked once.
//
// Pure: tests/mind.test.mjs.
// ─────────────────────────────────────────────────────────────
import { normalizeFeels, normalizeChoices, normalizeArt } from './songFeel.js'
import { normalizeParts, normalizeOutfits } from './daybreak.js'
import { normalizeYou } from './callYou.js'
import { normalizeWardrobe } from './wardrobe.js'
import { isVideoApp } from './usage.js'

export const DEFAULT_MIND_RULES = {
  lateAfter: '01:30',        // a bedtime past this is "super late"
  askMissed: true,
  askCheckins: true,
  askApps: true,             // ask what a long stretch in an app was for, so the time gets a name
  askBody: true,             // ask how your body feels after a low mood or a rough pattern
  care: true,                // look after you from what you log: "Have you eaten?", an easier day after a rough stretch (lib/care.js)
  sleepNeedHours: 8,        // how much sleep you need before the first thing tomorrow        // offer a mood check-in when the day's behaviour gives a reason to
  missGraceMins: 30,         // how long past its end before Bloom may ask about a task
  studyWords: ['mcat'],      // a task with one of these is study
  morning: true,             // good morning is offered when you're up (components/Daybreak.jsx)
  parts: {},                 // what you added to or took out of good morning and goodnight (lib/daybreak.js PARTS)
  weather: true,             // use the forecast (lib/weather.js)
  units: '',                 // 'F' | 'C', or the usual one for where you are
  lean: '',                  // 'cold' | 'warm': how you usually feel, for what to wear
  logPlaces: true,
  goodnight: true,           // Bloom asks to go to sleep 8½ hours before you wake: a check-in, a recap, a goodnight (lib/goodnight.js)
  wakeTime: '',              // when you wake. Unset until you pick one; nothing is shown or sent before that
  latestWake: '07:30',       // a late goodnight never plans a wake-up past this (lib/morningFit.js laterMorning)
  sleepShortcut: '',         // the name of a Shortcut on the phone that Bloom opens after goodnight (blank: none)
  alarmShortcut: '',         // the name of a Shortcut that sets the iPhone alarm; Bloom hands it the wake time (blank: none)
  readyMins: 60,             // time to get ready: the alarm is this long before the morning's first thing
}

const hhmm = (t, fb) => (/^\d{1,2}:\d{2}$/.test(String(t || '')) ? t : fb)
const num = (v, lo, hi, fb) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb }
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})

export function normalizeMind(blob) {
  const b = obj(blob), r = { ...DEFAULT_MIND_RULES, ...obj(b.rules) }
  return {
    rules: {
      lateAfter: hhmm(r.lateAfter, DEFAULT_MIND_RULES.lateAfter),
      askMissed: r.askMissed !== false,
      askCheckins: r.askCheckins !== false,
      askBody: r.askBody !== false,
      care: r.care !== false,
      askApps: r.askApps !== false,
      sleepNeedHours: num(r.sleepNeedHours, 4, 12, 8),
      missGraceMins: num(r.missGraceMins, 5, 240, 30),
      studyWords: (Array.isArray(r.studyWords) ? r.studyWords : DEFAULT_MIND_RULES.studyWords).map(w => String(w || '').trim().toLowerCase()).filter(Boolean).slice(0, 12),
      morning: r.morning !== false,
      parts: normalizeParts(r.parts),
      weather: r.weather !== false,
      units: r.units === 'F' || r.units === 'C' ? r.units : '',
      lean: r.lean === 'cold' || r.lean === 'warm' ? r.lean : '',
      logPlaces: r.logPlaces !== false,
      goodnight: r.goodnight !== false,
      wakeTime: hhmm(r.wakeTime, DEFAULT_MIND_RULES.wakeTime),
      latestWake: hhmm(r.latestWake, DEFAULT_MIND_RULES.latestWake),
      sleepShortcut: String(r.sleepShortcut || '').trim().slice(0, 60),
      alarmShortcut: String(r.alarmShortcut || '').trim().slice(0, 60),
      readyMins: num(r.readyMins, 0, 180, DEFAULT_MIND_RULES.readyMins),
    },
    answered: obj(b.answered),
    nights: obj(b.nights),
    nightFix: obj(b.nightFix),
    songTags: obj(b.songTags),
    feelChoices: normalizeChoices(b.feelChoices),   // [{ id, label, tone, hidden? }] your own song effects (lib/songFeel.js)
    songArt: normalizeArt(b.songArt),               // { 'artist — track': photo id } your own picture for a song
    songFeels: normalizeFeels(b.songFeels),   // [{ key, artist, track, at, rated, stars, feels, note }] — how a play felt (lib/songFeel.js)   // { 'artist — track': 'manic' | 'depressive' | 'mixed' | 'apathetic' }
    appLabels: obj(b.appLabels),   // { App: { 'what it was for': times } } — names you have given app time, offered again
    appLabelsOff: obj(b.appLabelsOff),   // { App: ['name'] } — names you took off the one-tap answers
    hadMeals: obj(b.hadMeals),   // { 'lunch:YYYY-MM-DD': 1 } — days you said you had it, with no task to tick
    listenbrainz: { user: String(obj(b.listenbrainz).user || '').trim() },   // songs are read from here by username alone (lib/music.js)
    lastfm: { user: String(obj(b.lastfm).user || '').trim(), key: String(obj(b.lastfm).key || '').trim() },   // { 'YYYY-MM-DD': { bed, wake, at } } — your own times for a night
    myReasons: (Array.isArray(b.myReasons) ? b.myReasons : []).map(t => String(t || '').trim()).filter(Boolean).slice(0, 12),
    phases: obj(b.phases),
    badges: obj(b.badges),
    worth: obj(b.worth),   // { 'task name': 1–5 } — how much you said a task counts in the coin jar (lib/coinJar.js)
    liftLines: obj(b.liftLines),   // { kind: [lines] } — your own goodnight lines per kind of day (lib/goodnight.js)   // { 'YYYY-MM-DD': { glyph, metal, why, at } } — the coin each day was given at goodnight
    mornings: obj(b.mornings),
    outfits: normalizeOutfits(b.outfits),
    wardrobe: normalizeWardrobe(b.wardrobe),   // your own clothes (lib/wardrobe.js)
    you: normalizeYou(b.you),        // what Bloom calls you, and your pronouns
    placeLogged: obj(b.placeLogged),
    placeAsked: obj(b.placeAsked),
    meals: (Array.isArray(b.meals) ? b.meals : []).filter(m => m && Number.isFinite(m.at)).slice(-60),   // [{ at, slot, what? }] your answers to "Have you eaten?" (lib/care.js addMeal)
  }
}

// Drop what's too old to matter, so the blob stays small. Your own word for a
// day (phases) and what you said about a night are history, and are kept.
export function pruneMind(mind, now = Date.now()) {
  const m = normalizeMind(mind)
  const keepMs = (map, days) => Object.fromEntries(Object.entries(map).filter(([, at]) => now - (Number(at?.at ?? at) || 0) < days * 86400000))
  // "Don't ask about Lunch" is for good: an `…:off` answer with no date in it is
  // kept however old it is. (Day ones, like `nudge:<date>:off`, age out.)
  const forGood = Object.fromEntries(Object.entries(m.answered).filter(([k]) => /:off$/.test(k) && !/\d{4}-\d{2}-\d{2}/.test(k)))
  return { ...m, answered: { ...keepMs(m.answered, 21), ...forGood }, mornings: keepMs(m.mornings, 60), placeLogged: keepMs(m.placeLogged, 30), placeAsked: keepMs(m.placeAsked, 120) }
}

// ── Missed things ──────────────────────────────────────────────
//   tasks: [{ key, title, startMs, endMs, done, block, cat }]
// → the ones whose time is over (plus grace), not done, from the last day and a half.
export function missedTasks(tasks, { now = Date.now(), graceMins = 30, studyWords = [] } = {}) {
  const oldest = now - 36 * 3600000
  const out = []
  for (const t of tasks || []) {
    // Marked "Didn't get to it": already answered, so not asked about again.
    if (!t || t.done || t.notDone || t.block || t.openTimer || t.stepsOpen || !Number.isFinite(t.startMs)) continue
    const end = Number.isFinite(t.endMs) ? t.endMs : t.startMs + 30 * 60000
    if (end + graceMins * 60000 > now || end < oldest) continue
    out.push({ ...t, endMs: end, study: isStudy(t, studyWords) })
  }
  return out.sort((a, b) => a.startMs - b.startMs)
}
// Is there already a mood for this event? One given for it, one on its note
// for the day, or one logged while it was on. Then it isn't asked for again.
export function moodLogged(t, checkins = []) {
  if (!t) return false
  if (t.noteMood) return true
  return (checkins || []).some(c => {
    if (c?.mood == null) return false
    if (c.eventKey) return c.eventKey === t.key
    const at = Date.parse(c.ts)
    return at >= t.startMs && at <= t.endMs
  })
}
export function isStudy(t, studyWords = []) {
  const hay = `${t?.title || ''} ${t?.cat || ''} ${t?.catName || ''}`.toLowerCase()
  return (studyWords || []).some(w => w && hay.includes(w))
}

// ── The queue ──────────────────────────────────────────────────
// One prompt at a time, and it's what you missed (all of it in one
// question, never one sheet per task). A late night and a late arrival are never
// asked about: Bloom already has them. Vivian (2026-12-27): "ITS HELLA REDUNDANT
// THEN AND ALREAYD KNOWS".
//   → { kind: 'miss', key, keys: [..], ... } | null
export function nextPrompt({ misses = [], answered = {}, snoozedUntil = 0, now = Date.now(), rules = DEFAULT_MIND_RULES } = {}) {
  if (snoozedUntil > now) return null
  const open = (k) => !(k in (answered || {}))
  if (rules.askMissed) {
    const m = (misses || []).filter(x => open(`miss:${x.key}`))
    if (m.length) return { kind: 'miss', key: `miss:${m[0].key}`, keys: m.map(x => `miss:${x.key}`), items: m }
  }
  return null
}

// ── A check-in Bloom asks for, because of what the day looks like ──────
// Vivian (2026-12-27): "It has a ton of info on me and doesn't need to check in
// unless it thinks I want to be checked in on", "Or that it is curious abojt and
// needs info about me". So nothing Bloom recorded (a late night, a long video, a
// trip to the gym) is by itself a reason to ask how you are. What it can't know is
// your mood, so it asks when it has had none for MOOD_GAP_DAYS. Rough days and low
// moods are bodyAskFor and lib/care.js.
//   checkins: wellness check-ins [{ ts, date }]
// → { kind: 'nudge', key, keys, reason } | null

// When you'd need to be asleep, given the first thing on the coming morning.
//   tasks: scheduledOn(day) for the coming morning's day [{ title, startMs, block }]
// → { date, firstStart, bedBy, title, firstLabel } | null
export function sleepPlan({ tasks = [], date = '', needHours = 8, fmt = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) } = {}) {
  const dayStart = new Date(date + 'T00:00:00').getTime()
  if (!Number.isFinite(dayStart)) return null
  // The first timed thing from 4 AM on (a midnight-to-2 entry is last night's, not a start).
  const first = (tasks || []).filter(t => t && Number.isFinite(t.startMs) && t.startMs >= dayStart + 4 * 3600000 && t.startMs < dayStart + 15 * 3600000)
    .sort((a, b) => a.startMs - b.startMs)[0]
  if (!first) return null
  return { date, firstStart: first.startMs, bedBy: first.startMs - needHours * 3600000, title: first.title || 'your first thing', firstLabel: fmt(first.startMs) }
}
// "How are you?" is not asked again this soon after you answered one. Bedtime
// asked less than a minute after the up-late question did (Dec 16, 12:29 and
// 12:31 AM); the second ask is skipped and goodnight goes straight to the day.
export const JUST_ANSWERED_MS = 30 * 60000
export function justCheckedIn(checkins = [], now = Date.now(), within = JUST_ANSWERED_MS) {
  return (checkins || []).some(c => {
    // The log's timestamp can describe an older event, not when you answered.
    // Legacy retrospective entries don't tell us when the answer was entered.
    const at = Date.parse(c?.answeredAt ?? (c?.retrospective ? undefined : c?.ts))
    return Number.isFinite(at) && at <= now + 60000 && now - at < within
  })
}
// One shared budget for automatic mood sheets. Only an explicit Later
// opens another slot, and not before the snooze expires.
export function automaticMoodAllowed({ today, now, answered = {}, showing = false }) {
  const key = `mood-offer:${today}`
  if (answered[`${key}:done`]) return false
  if (showing) return true
  const offered = answered[`${key}:shown`]
  const later = answered[`${key}:later`]
  return !offered || (later >= offered && now >= later + 2 * 3600000)
}

export const MOOD_GAP_DAYS = 3
const hmText = (mins) => (mins < 60 ? `${mins} minutes` : mins % 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${Math.floor(mins / 60)} hour${mins >= 120 ? 's' : ''}`)
export function nudgeFor({ today, now = Date.now(), checkins = [], answered = {}, rules = DEFAULT_MIND_RULES, hour = new Date(now).getHours() } = {}) {
  if (!rules.askCheckins || !today || hour < 15) return null
  const key = `nudge:${today}:quiet`
  if (key in (answered || {}) || `nudge:${today}:off` in (answered || {})) return null
  const last = Math.max(0, ...(checkins || []).map(c => Date.parse(c.ts)).filter(Number.isFinite))
  if (now - last < MOOD_GAP_DAYS * 86400000) return null
  return { kind: 'nudge', key, keys: [key], reason: '' }
}

// "How is your body feeling?" Asked when a mood you logged was low, or when
// the day shows a pattern that is hard on a body: at least two of a long
// stretch on the phone after midnight, hours of video, very little sleep, and
// several planned things missed. A low mood and a rough day often arrive with
// something physical that never gets written down.
//   checkins: [{ ts, mood, moodFine }]   phone: daySummary()   night: { sleepMins, noSleep } | null
//   missed: planned things missed today   lastBodyMs: when a condition was last logged
// → { key, keys, kind: 'low'|'pattern', reason } | null. One check-in per day;
// not within three hours of you already logging a condition.
export const BODY_SNOOZE_MS = 2 * 3600000

export function bodyAskFor({ today, now = Date.now(), checkins = [], phone = null, night = null, missed = 0, lastBodyMs = 0, answered = {}, rules = DEFAULT_MIND_RULES } = {}) {
  if (rules.askBody === false || !today) return null
  if (lastBodyMs && now - lastBodyMs < 3 * 3600000) return null
  const asked = (k) => `body:${today}:${k}` in (answered || {})
  if (asked('off') || asked('check-in') || asked('low') || asked('pattern')) return null
  const later = Number(answered?.[`body:${today}:later`])
  if (later && now < later + BODY_SNOOZE_MS) return null
  if (justCheckedIn(checkins, now)) return null
  const key = `body:${today}:check-in`
  const low = (checkins || []).map(c => ({ at: Date.parse(c.ts), mood: Number(c.moodFine ?? c.mood), health: c.health }))
    .filter(c => Number.isFinite(c.at) && c.at <= now && now - c.at < 3 * 3600000 && c.mood <= 2.2)
    .sort((a, b) => b.at - a.at)[0]
  const lowHasBodyReading = low?.health != null && low.health !== '' && Number.isFinite(Number(low.health))
  // The low-mood follow-up points at this exact entry. Do not re-ask about it
  // if it already includes a physical-health reading. A separate rough-day
  // pattern may still merit a current check-in.
  if (low && !lowHasBodyReading) return { kind: 'low', key, keys: [key], reason: 'You logged a low mood a little while ago.', aboutAt: low.at }
  const signs = []
  // The phone after midnight and the short sleep are the same late night, so it counts once.
  const short = night && (night.noSleep || (Number.isFinite(night.sleepMins) && night.sleepMins < 5 * 60))
  if (!short && phone && phone.nightMins >= 30) signs.push(`${hmText(phone.nightMins)} on your phone after midnight`)
  if (phone && phone.videoMins >= 120) signs.push(`${hmText(phone.videoMins)} of video`)
  if (short) signs.push(night.noSleep ? 'no sleep last night' : `about ${hmText(Math.round(night.sleepMins))} of sleep`)
  if (missed >= 2) signs.push(`${missed} things you didn’t get to`)
  if (signs.length >= 2) return { kind: 'pattern', key, keys: [key], reason: `Today so far: ${signs.join(', ')}.` }
  return null
}

// "What was that for?" A long stretch in one app says where the time went but
// not what it went on: 35 minutes in ChatGPT could be MCAT review or a
// recipe. So when a stretch of a quarter of an hour or more in one app has
// just ended, Bloom asks once, and the answer is logged as time with a name.
//   sessions: appSessions()   answered: mind.answered
// Direct leave signals can be shown on return to Bloom. Without a leave
// signal, wait for the inferred end to settle; it is not a confirmed close.
// Keep ordinary-app prompts at 15 minutes. Only reliably ended AI and
// WhatsApp app sessions qualify at five minutes (not proof of a call).
// The names offered as one-tap answers: short ones you have used more than
// once, most used first. A sentence you wrote about one time is an answer, not
// a name for the next one, so it is never shown back to you (Vivian: some of
// these "are mentally harmful to look at"). `hidden` are ones you took off.
// "No idea" answers the question without naming anything, so it's
// never a task's name or an offered one: the stretch keeps the app's name.
// A thinking sound in front ("Hmm.. I don’t remember") names nothing either.
const NO_IDEA = /^(?:(?:h+m+|u+h*m+|u+h+|e+r+m*|well|oh|welp)\b[\s.,…!-]*)*(?:sorry,?\s+)?(?:honestly,?\s+)?(?:i\s+)?(?:(?:really\s+|honestly\s+)?(?:do\s?n[’']?t|do not|can[’']?t|cannot|can not)\s+(?:really\s+|even\s+)?(?:remember|recall|know)|idk|dunno|no idea|not sure|forgot)(?:,?\s+(?:honestly|really|tbh|anymore|sorry))?[\s.!?…]*$/i
export const appAnswerName = (what, app) => (NO_IDEA.test(String(what || '').trim()) ? app : what)
export function appAskLabels(labels = {}, hidden = []) {
  const off = new Set(hidden || [])
  return Object.entries(labels || {})
    .filter(([what, n]) => n >= 2 && !off.has(what) && !NO_IDEA.test(what.trim()) && what.length <= 24 && what.trim().split(/\s+/).length <= 3)
    .sort((a, b) => b[1] - a[1]).map(([what]) => what).slice(0, 6)
}
// Watching and scrolling are what those apps are for. And three answers that
// mostly agree are what you use an app for, so there's nothing left to ask.
const SCROLL_APP = /instagram|facebook|reddit|snapchat|pinterest|threads|twitter|tumblr|^x$/i
export const appKnown = (app, used = {}) => {
  if (isVideoApp(app) || SCROLL_APP.test(app)) return true
  const ns = Object.values(used || {}).map(Number).filter(n => n > 0), top = Math.max(0, ...ns)
  return top >= 3 && top >= 0.6 * ns.reduce((a, b) => a + b, 0)
}
const focusedApp = app => /^(?:claude|chatgpt|whatsapp)(?:\s|$)/i.test(app)
export function appAskFor({ today, now = Date.now(), sessions = [], answered = {}, labels = {}, rules = DEFAULT_MIND_RULES, minMins = 15 } = {}) {
  if (rules.askApps === false || !today) return null
  const asked = Object.keys(answered || {}).filter(k => k.startsWith(`app:${today}:`))
  if (asked.includes(`app:${today}:off`) || asked.length >= 2) return null
  // Merge nearby uses of the same app only, without counting overlapped minutes twice.
  const runs = [], lastByApp = new Map()
  for (const x of [...(sessions || [])].filter(x => x.app && !appKnown(x.app, labels?.[x.app]) && Number.isFinite(x.s) && Number.isFinite(x.e) && x.s < x.e && x.e > now - 6 * 3600000).sort((a, b) => a.s - b.s)) {
    const last = lastByApp.get(x.app)
    if (last && x.s - last.e <= 5 * 60000) {
      last.ms += Math.max(0, x.e - Math.max(last.e, x.s))
      if (x.e >= last.e) last.reportedClose = !!x.reportedClose
      last.e = Math.max(last.e, x.e)
      last.exact &&= !!x.exact
      continue
    }
    const run = { app: x.app, s: x.s, e: x.e, ms: x.e - x.s, exact: !!x.exact, reportedClose: !!x.reportedClose }
    runs.push(run); lastByApp.set(x.app, run)
  }
  const pick = runs.filter(r => {
    const paired = r.exact && r.reportedClose
    const threshold = paired && focusedApp(r.app) ? Math.min(minMins, 5) : minMins
    return r.ms >= threshold * 60000 && now - r.e >= (paired ? 0 : 2 * 60000) && now - r.e <= 3 * 3600000
  })
    .map(r => ({ ...r, key: `app:${today}:${r.app}:${Math.floor(r.s / 60000)}` }))
    .filter(r => !(r.key in (answered || {})))
    .sort((a, b) => b.e - a.e)[0]
  return pick ? { key: pick.key, keys: [pick.key], app: pick.app, s: pick.s, e: pick.e, mins: Math.round(pick.ms / 60000), estimated: !pick.exact || !pick.reportedClose } : null
}

// The line a prompt's check-in carries, so the rail can say what it was about.
export function promptAbout(p) {
  if (!p) return ''
  if (p.kind === 'nudge') return p.reason || 'Bloom asked'
  if (p.kind === 'bedtime') return 'Bedtime'
  if (p.kind === 'pattern' && p.slot) return `${p.title}: none recorded ${p.misses.length} of the last ${p.of} days`
  if (p.kind === 'pattern') return `${p.title}: not ticked ${p.misses.length} of its last ${p.of} days`
  return ''
}
