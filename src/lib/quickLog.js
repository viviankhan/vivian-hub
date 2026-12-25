// src/lib/quickLog.js
// ─────────────────────────────────────────────────────────────
// One tap on a face, or on a condition, saves it. This is what goes round that
// tap: the words the message says, the few conditions worth showing first, and
// adding details to that same entry afterwards.
// Pure: tests/quickLog.test.mjs.
// ─────────────────────────────────────────────────────────────
import { addEpisode, atTimeOn, dayKey, isActive, moodMeta, patchCheckin, patchEpisode, timeOf } from './wellness.js'
import { energyOf, energyToSave } from './energy.js'

// The conditions to show with the faces: the ones you log most, then your own
// order. Ones already running are left out, and so are ones you removed.
export function commonEffects(effects = [], episodes = [], n = 4) {
  const count = new Map()
  for (const e of episodes || []) count.set(e.effectId, (count.get(e.effectId) || 0) + 1)
  return effects.map((f, i) => ({ f, i, c: count.get(f.id) || 0 }))
    .filter(({ f }) => !f.hidden && !isActive(episodes, f.id))
    .sort((a, b) => b.c - a.c || a.i - b.i).slice(0, n).map(x => x.f)
}

// What `next` holds that `was` didn't.
export function addedIds(was, next) {
  const had = new Set([...(was.checkins || []), ...(was.episodes || [])].map(x => x.id))
  return {
    checkinId: (next.checkins || []).find(c => !had.has(c.id))?.id || null,
    epId: (next.episodes || []).find(e => !had.has(e.id))?.id || null,
  }
}

const clock = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
// "Good, 3:42 PM" · "Migraine, yesterday 2:00 PM to 4:00 PM"
export function savedWords({ checkin = null, episode = null, effect = null, now = new Date() }) {
  const what = [checkin && moodMeta(checkin.mood).label, episode && (effect?.name || 'Condition')].filter(Boolean).join(' and ')
  const start = checkin?.ts || episode?.start, end = checkin ? checkin.endTs : episode?.end
  const day = dayKey(new Date(start)), y = new Date(now); y.setDate(y.getDate() - 1)
  const on = day === dayKey(now) ? '' : day === dayKey(y) ? 'yesterday '
    : new Date(start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', '
  return `${what}, ${on}${clock(start)}${end && end !== start ? ` to ${clock(end)}` : ''}`
}

// The form as it should open on an entry that is already saved. Photos on it
// stay on it; the form only adds more.
export function draftFrom(checkin, episode) {
  return {
    ...(checkin ? { mood: checkin.mood, fine: checkin.moodFine ?? checkin.mood, health: checkin.health ?? null, energy: energyOf(checkin), emotions: checkin.emotions || [], note: checkin.note || '' } : {}),
    ...(episode ? { pick: episode.effectId, intensity: episode.intensity ?? null, fxNote: episode.note || '' } : {}),
  }
}
// A condition kept as one moment, not one that is still going.
export const isPoint = (ep) => !!ep?.end && ep.end === ep.start

// Put the form back onto the same entry. `times` are the form's clock times on
// `date`; one left as it was keeps its exact second. What wasn't there before (a
// mood on a condition, or the other way round) is added at the same time.
export function applyDetails({ checkins = [], episodes = [], checkinId = null, epId = null, mood, condition, times = null, date, savePhotos = p => p || [], newId = () => 'ci-' + Date.now().toString(36) }) {
  const c = checkins.find(x => x.id === checkinId), e = episodes.find(x => x.id === epId)
  const wasStart = c?.ts || e?.start
  const at = (was, hhmm) => (hhmm === timeOf(was) ? was : atTimeOn(date, hhmm))
  const start = times?.start ? at(wasStart, times.start) : wasStart
  const endFor = (was) => (!times ? was || null : times.end ? (was ? at(was, times.end) : atTimeOn(date, times.end)) : null)
  const out = { checkins, episodes }
  if (mood) {
    const endTs = endFor(c?.endTs)
    const patch = {
      ts: start, mood: mood.mood, moodFine: mood.fine != null && mood.fine !== mood.mood ? mood.fine : undefined,
      health: mood.health ?? undefined, emotions: mood.emotions || [], note: String(mood.note || '').trim(),
      photos: [...(c?.photos || []), ...savePhotos(mood.photos)],
      ...(mood.energy != null && mood.energy !== energyOf(c) ? energyToSave(mood.energy) : {}),
      ...(endTs || c?.endTs ? { endTs } : {}),
    }
    out.checkins = c ? patchCheckin(checkins, c.id, patch) : [...checkins, { id: newId(), date, ...patch }]
  }
  if (condition) {
    const own = { note: String(condition.note || '').trim(), intensity: condition.intensity ?? null }
    if (e) {
      const end = isPoint(e) && !times?.end ? start : endFor(e.end)
      out.episodes = patchEpisode(episodes, e.id, { ...own, effectId: condition.effectId, start, end, photos: [...(e.photos || []), ...savePhotos(condition.photos)] })
    } else {
      out.episodes = addEpisode(episodes, condition.effectId, { ...own, start, end: endFor(c?.endTs) || (date === dayKey() && !c?.retrospective ? null : start), photos: savePhotos(condition.photos) })
    }
  } else if (e) out.episodes = episodes.filter(x => x.id !== e.id)
  return out
}
