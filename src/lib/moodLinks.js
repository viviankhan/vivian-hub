// src/lib/moodLinks.js
// ─────────────────────────────────────────────────────────────
// What goes with your mood. Each mood you log (a check-in, or a journal entry
// with a mood) is set beside what was recorded in the hours before it: a long
// sitting with Claude or ChatGPT, climbing or a workout, music, songs you said
// were good for you or hard on you (lib/songFeel.js), a tiring body state you
// logged. Moods logged after each one are averaged and compared with
// moods logged at other times.
//
// These are counts from your own records, not causes and not a diagnosis.
// A link is only shown once both sides have a few moods behind them, and it
// says how sure it is in the same words as the rest of the study page:
// "first guess", "early pattern", "likely". You can mark one "Not me", and
// then nothing else leans on it.
//
// The one place a link is acted on: when a found link says moods run lower
// after long sittings, and a sitting is running long now, the Look after me
// check-ins can offer a break (lib/care.js keeps its limits: two a day,
// 8 AM to 10 PM, an off switch).
//
//   moodPoints({ checkins, journal })           → [{ at, v }]
//   linkFactors({ sittings, timeLogs, episodes, effects, plays, songFeels }) → [{ id, when, spans, windowH, from }]
//   moodLinks(points, factors)                  → findings, study.js shape, level 4
//   breakAsk({ links, feedback, sittings, now }) → { id, lines } | null
//   linksFrom({ appUse, webRows, checkins, journal, timeLogs, episodes, effects, plays, songFeels, now })
//        → { links, sittings }   all of the above from the app's own data
//
// Pure: tests/moodLinks.test.mjs.
// ─────────────────────────────────────────────────────────────
import { rated, beside } from './ratingWords.js'
import { isTiring } from './care.js'
import { aiSessions } from './aiTime.js'
import { songTone, answerTones } from './songFeel.js'
import { trackKey } from './music.js'

const MIN = 60000, HOUR = 3600000
const has = (v) => v != null && Number.isFinite(v)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
const clockOf = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const hm = (mins) => { const m = Math.round(mins); return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h` }

// When a link is worth showing, and how sure it is.
export const LINK = {
  minEach: 3,          // moods needed on each side
  minDays: 2,          // days the "after" moods come from
  minDiff: 0.5,        // difference in average mood (1 to 5) worth a word
  longSittingMins: 60, // a sitting this long counts as long
  breakAfterMins: 90,  // a running sitting this long can bring the break ask
}

// Every mood you logged, with when.
//   checkins: [{ ts, mood, moodFine }]   journal: [{ at, mood }]
export function moodPoints({ checkins = [], journal = [] } = {}) {
  const out = []
  for (const c of checkins || []) { const at = Date.parse(c?.ts), v = Number(c?.moodFine ?? c?.mood); if (Number.isFinite(at) && has(v) && v > 0) out.push({ at, v }) }
  for (const j of journal || []) { const at = Number.isFinite(j?.at) ? j.at : Date.parse(j?.at), v = Number(j?.mood); if (Number.isFinite(at) && has(v) && v > 0) out.push({ at, v }) }
  return out.sort((a, b) => a.at - b.at)
}

const MOVE = /\b(climb\w*|boulder\w*|gym|workout|work out|run|running|salsa|yoga|lift\w*|swim\w*)\b/i

// The things moods are compared against, as stretches of time.
//   sittings: lib/aiTime.js aiSessions()    timeLogs: storage time logs ({ title, mins, createdAt })
//   episodes: [{ effectId, start, end }]    effects: [{ id, name }]    plays: [{ at, artist, track }]
//   songFeels: lib/songFeel.js answers ({ key, at, feels, own }); feelChoices: your own kept effects
export function linkFactors({ sittings = [], timeLogs = [], episodes = [], effects = [], plays = [], songFeels = [], feelChoices = [], now = Date.now() } = {}) {
  const out = []
  // Each factor also says from when its records go back, so moods from before
  // Bloom could see it aren't counted as "other times".
  const first = (a) => (a.length ? Math.min(...a) : null)
  const long = (sittings || []).filter(x => x && x.mins >= LINK.longSittingMins).map(x => ({ s: x.s, e: x.e }))
  out.push({ id: 'ai-long', when: 'within 3 hours after a Claude or ChatGPT sitting of an hour or more', spans: long, windowH: 3, from: first((sittings || []).map(x => x?.s).filter(Number.isFinite)) })
  const move = (timeLogs || []).filter(t => t && MOVE.test(String(t.title || '')) && t.mins > 0 && Number.isFinite(Date.parse(t.createdAt)))
    .map(t => { const e = Date.parse(t.createdAt); return { s: e - t.mins * MIN, e } })
  out.push({ id: 'move', when: 'within 6 hours after climbing or a workout', spans: move, windowH: 6, from: first((timeLogs || []).map(t => Date.parse(t?.createdAt)).filter(Number.isFinite)) })
  const tiringIds = new Set((effects || []).filter(isTiring).map(f => f.id))
  const body = (episodes || []).filter(e => e && tiringIds.has(e.effectId)).map(e => {
    const s = Date.parse(e.start), end = e.end ? Date.parse(e.end) : Math.min(now, s + 12 * HOUR)
    return { s, e: Number.isFinite(end) ? end : s + 12 * HOUR }
  }).filter(x => Number.isFinite(x.s))
  out.push({ id: 'tiring', when: 'while a tiring state such as Sleepy or Under the weather was on', spans: body, windowH: 0, from: first((episodes || []).map(e => Date.parse(e?.start)).filter(Number.isFinite)) })
  // Music: each play stands for the few minutes around it.
  const music = (plays || []).filter(p => Number.isFinite(p?.at)).map(p => ({ s: p.at, e: p.at + 4 * MIN }))
  out.push({ id: 'music', when: 'within an hour of music playing', spans: music, windowH: 1, from: first(music.map(x => x.s)) })
  // Songs you said were good for you, or hard on you: every play of a song
  // whose answers lean that way, and each answered play itself (a song rated
  // while playing may not be in the record yet).
  const feels = songFeels || []
  const toneSpans = (tone) => {
    const spans = (plays || []).filter(p => Number.isFinite(p?.at) && songTone(feels, trackKey(p.artist, p.track), feelChoices) === tone).map(p => ({ s: p.at, e: p.at + 4 * MIN }))
    for (const f of feels) if (Number.isFinite(f?.at) && answerTones(f, feelChoices).includes(tone)) spans.push({ s: f.at, e: f.at + 4 * MIN })
    return spans
  }
  const musicFrom = first([...music.map(x => x.s), ...feels.map(f => f?.at).filter(Number.isFinite)])
  out.push({ id: 'songs-good', when: 'within an hour of songs you said soothed you, lifted your mood, energized you or helped you focus', spans: toneSpans('good'), windowH: 1, from: musicFrom })
  out.push({ id: 'songs-hard', when: 'within an hour of songs you said brought you down, agitated you or made you anxious', spans: toneSpans('hard'), windowH: 1, from: musicFrom })
  return out
}

// Moods after each factor against moods at other times.
export function moodLinks(points = [], factors = []) {
  const out = []
  for (const f of factors || []) {
    if (!f.spans?.length) continue
    const w = (f.windowH || 0) * HOUR
    const near = (at) => f.spans.some(x => x.s <= at && x.e >= at - w)
    const yes = [], no = []
    for (const p of points || []) if (!(f.from > p.at)) (near(p.at) ? yes : no).push(p)
    const days = new Set(yes.map(p => dayOf(p.at))).size
    if (yes.length < LINK.minEach || no.length < LINK.minEach || days < LINK.minDays) continue
    const a = mean(yes.map(p => p.v)), b = mean(no.map(p => p.v)), diff = a - b
    if (Math.abs(diff) < LINK.minDiff) continue
    const sure = yes.length >= 10 && days >= 5 && Math.abs(diff) >= 1 ? 'likely' : yes.length >= 5 && days >= 3 ? 'early pattern' : 'first guess'
    const at = [...yes, ...no].map(p => p.at)
    out.push({
      id: `link-${f.id}`, level: 4, factor: f.id, sure, n: yes.length + no.length,
      basis: `${yes.length} mood${yes.length === 1 ? '' : 's'} on ${days} days, against ${no.length}`,
      text: `You rated your mood ${rated(a)} on average ${f.when}, compared with ${beside(b, a)} at other times.`,
      withMean: a, withoutMean: b, diff, nWith: yes.length, nWithout: no.length, days, first: Math.min(...at), last: Math.max(...at),
    })
  }
  return out
}

// The break ask: a found link (not a first guess, not marked "Not me") says
// moods run lower after long sittings, and one has been running for a while.
//   links: moodLinks()   feedback: the study page's marks ({ id: 'yes' | 'no' })
//   sittings: aiSessions() with the one under way last
export function breakAsk({ links = [], feedback = {}, sittings = [], now = Date.now() } = {}) {
  const link = (links || []).find(l => l.id === 'link-ai-long')
  if (!link || link.diff > -LINK.minDiff || link.sure === 'first guess' || (feedback || {})[link.id] === 'no') return null
  const cur = (sittings || []).filter(x => x && x.e >= now - 12 * MIN && x.s <= now).sort((a, b) => b.s - a.s)[0]
  if (!cur) return null
  const mins = Math.round((Math.min(now, cur.e) - cur.s) / MIN)
  if (mins < LINK.breakAfterMins) return null
  return {
    id: `break-${Math.floor(cur.s / MIN)}`,
    lines: [
      `Claude or ChatGPT has been open since ${clockOf(cur.s)}, ${hm(mins)} so far, with no 12-minute break.`,
      `Moods you logged within 3 hours after sittings of an hour or more were ${rated(link.withMean)} on average, and ${beside(link.withoutMean, link.withMean)} at other times (${link.sure}, ${link.basis}).`,
    ],
  }
}

// Everything above from the app's own data, so the study page and the
// Look after me check-ins read the same links.
export function linksFrom({ appUse = [], webRows = [], checkins = [], journal = [], timeLogs = [], episodes = [], effects = [], plays = [], songFeels = [], feelChoices = [], now = Date.now() } = {}) {
  const sittings = aiSessions({ appUse, webRows, now })
  const links = moodLinks(moodPoints({ checkins, journal }), linkFactors({ sittings, timeLogs, episodes, effects, plays, songFeels, feelChoices, now }))
  return { links, sittings }
}
