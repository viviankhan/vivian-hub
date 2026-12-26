// src/lib/missWhy.js
// Why something didn't get done, worked out before it's asked. Vivian
// (2026-12-26): Bloom "should be able to notice what the reason is or know when
// it should ask for clarification. If it's like a really scheduled thing or I end
// up transitioning to a different location pretty quickly after the task, it can
// guess I just ran short on time", and it can ask "when it's helpful ... for me
// emotionally especially if perhaps I just want to vent and it notices I'm not in
// a productive app and in a bus".
//
//   guessWhy(miss, ctx) → { id, say } or null
//     Clues add up, and it takes MISS.sure of them. `say` is only what was
//     recorded. The words for each are WHY. A dose is never guessed at.
//   nextWhy(ctx) → { kind: 'why' | 'vent', key, miss } or null
//     At most one question a day, each one once. A miss with a reason isn't
//     asked about; one without needs a good moment as well. 'vent' is when your
//     mood is low and your hands are free, whether or not the reason is known.
//
//   miss: { id, date, title, startMs, endMs, dose, note }
//   ctx:  { misses, plan: { date: rows }, stops, sessions, sick: [{ name, at, end }],
//           texts: [{ at, text }], checkins, asked: { key: { at, done } }, riding, now }
//     riding: 'bus' | 'train' | 'car' | 'bike' | 'walk' | '' right now
//
// Pure: no clock, no storage. tests/missWhy.test.mjs.
import { firstUseOn } from './usage.js'
import { mattered, names } from './followUp.js'

const MIN = 60000, HOUR = 60 * MIN
export const MISS = { sure: 2, need: 3, near: 15 * MIN, left: 30 * MIN, open: HOUR, low: 4 * HOUR, just: 45 * MIN, often: 3, from: 8, to: 23 }
export const WHY = { short: 'Ran short on time', sick: 'Wasn’t feeling well', asleep: 'Not up yet' }
// Something you'd be in the middle of. Not Bloom: you're in it when this is asked.
export const WORKING = /\b(outlook|teams|slack|zoom|webex|excel|word|powerpoint|onenote|sharepoint|gmail|mail|docs|sheets|slides|notion|canvas|anki\w*|uworld|quizlet|claude|chatgpt|flowjo|benchling|zotero|pubmed|github)\b/i

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const dayOf = (ms) => new Date(ms).toLocaleDateString('en-CA')
const keyOf = (m) => `why:${m.date}_${m.id}`
const timed = (m) => Number.isFinite(m.startMs) && Number.isFinite(m.endMs)

export function guessWhy(m, { plan = {}, stops = [], sessions = [], sick = [], now }) {
  // Where you went next can still be coming in.
  if (m.dose || !timed(m) || m.endMs + MISS.left > now) return null
  const found = []
  const ill = sick.find(x => x.at <= m.endMs && x.at >= m.startMs - 6 * HOUR && !(x.end < m.startMs))
  if (ill) found.push({ id: 'sick', n: 2, say: `You logged ${ill.name} at ${clock(ill.at)}.` })
  // Up late: a morning plan, over before the phone was first used.
  const day0 = new Date(m.startMs).setHours(0, 0, 0, 0), first = firstUseOn(sessions, day0)
  if (first != null && first >= m.endMs && new Date(m.startMs).getHours() < 11) found.push({ id: 'asleep', n: 2, say: `Your phone was first used at ${clock(first)}.` })
  // Off somewhere else about when it ended, from where you'd been since before it.
  const at = [...stops].sort((a, b) => a.start - b.start)
  const i = at.findIndex(s => !s.trip && s.start <= m.startMs && Number.isFinite(s.end) && s.end >= m.startMs - MISS.near && s.end <= m.endMs + MISS.left)
  const next = i < 0 ? null : at[i + 1], went = next && (next.trip || !next.key || next.key !== at[i].key)
  // Other plans right up against it, on one side or both.
  const rows = (plan[m.date] || []).filter(p => p.id !== m.id && !p.block && !p.notDone && !p.removed && !p.canceled && timed(p))
  const before = rows.find(p => p.startMs < m.startMs && p.endMs >= m.startMs - MISS.near), after = rows.find(p => p.startMs >= m.startMs && p.startMs <= m.endMs + MISS.near)
  const says = [
    went && `You’d left ${at[i].name || 'where you were'} by ${clock(at[i].end)}.`,
    before && after ? `It was planned right between ${before.title} and ${after.title}.` : after ? `${after.title} was planned right after.` : before ? `${before.title} was planned right before.` : '',
  ].filter(Boolean)
  const n = (went ? 2 : 0) + (before ? 1 : 0) + (after ? 1 : 0)
  if (n) found.push({ id: 'short', n, say: says.join(' ') })
  const best = found.filter(f => f.n >= MISS.sure).sort((a, b) => b.n - a.n)[0]
  return best ? { id: best.id, say: best.say } : null
}

// You've said why: on the task that day, or in anything you wrote after it.
export const told = (m, texts = []) => !!(m.note?.text || '').trim() || !!m.note?.mood || !!m.note?.unavailableReason
  || texts.some(t => t.at >= (m.startMs ?? Infinity) && t.at < (m.startMs ?? 0) + 36 * HOUR && names(t.text, m.title))

export function nextWhy(ctx) {
  const { misses = [], plan = {}, sessions = [], texts = [], checkins = [], asked = {}, riding = '', now } = ctx
  const today = dayOf(now), up = (k) => { const r = asked[k]; return r && !r.done && now - r.at >= 0 && now - r.at < MISS.open }
  const recent = misses.filter(m => now - (m.endMs ?? Date.parse(m.date + 'T12:00:00')) < 36 * HOUR && now >= (m.endMs ?? 0))
  // Driving or cycling, or in the middle of work: not now, whatever it is.
  if (!recent.length || riding === 'car' || riding === 'bike') return null
  const last = sessions.filter(s => s.app && !/bloom/i.test(s.app) && s.s <= now).sort((a, b) => b.s - a.s)[0]
  if (last && now - last.e < 10 * MIN && WORKING.test(last.app)) return null
  // It's up now, so it stays a while. Otherwise one a day.
  const vent = `vent:${today}`
  if (up(vent)) return { kind: 'vent', key: vent }
  const still = recent.find(m => up(keyOf(m)) && !told(m, texts))
  if (still) return { kind: 'why', key: keyOf(still), miss: still }
  if (Object.values(asked).some(r => r?.at && dayOf(r.at) === today)) return null
  const rows = (plan[today] || []).filter(p => !p.block && !p.done && !p.notDone && !p.removed && timed(p)), passenger = riding === 'bus' || riding === 'train'
  const busy = rows.some(p => p.startMs <= now && p.endMs > now), free = passenger || !busy && !rows.some(p => p.startMs > now && p.startMs < now + 30 * MIN)
  if (!free) return null
  const felt = checkins.map(c => ({ at: Date.parse(c.ts), mood: c.mood })).filter(c => c.mood && c.at <= now).sort((a, b) => b.at - a.at)[0]
  // Already wrote it out since then: nothing more to ask for.
  if (felt && felt.mood <= 2 && now - felt.at < MISS.low && !texts.some(t => t.at > felt.at && t.at <= now)) return { kind: 'vent', key: vent }
  const h = new Date(now).getHours()
  if (h < MISS.from || h >= MISS.to) return null
  const just = (felt && now - felt.at < MISS.just) || texts.some(t => t.at <= now && now - t.at < MISS.just)
  const big = texts.map(t => ({ ...t, date: dayOf(t.at) }))
  const best = recent.filter(m => !asked[keyOf(m)] && !m.note?.askedWhy && !m.note?.why && !m.note?.whyNot && !told(m, texts)
      // Not while the clues for it can still come in.
      && (m.dose || !timed(m) || m.endMs + MISS.left <= now) && !guessWhy(m, ctx))
    .map(m => ({ m, n: 1 + (passenger ? 2 : 0) + (just ? 1 : 0) + (m.dose ? 1 : 0)
      + (misses.filter(x => x.id === m.id).length >= MISS.often ? 1 : 0) + (timed(m) && mattered({ title: m.title, date: m.date, end: m.endMs }, big) ? 1 : 0) }))
    .filter(x => x.n >= MISS.need).sort((a, b) => b.n - a.n || (b.m.endMs || 0) - (a.m.endMs || 0))[0]
  return best ? { kind: 'why', key: keyOf(best.m), miss: best.m } : null
}
