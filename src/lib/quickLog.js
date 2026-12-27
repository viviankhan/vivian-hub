// src/lib/quickLog.js
// ─────────────────────────────────────────────────────────────
// After a face, conditions, or both are saved: the words the message says, and
// changing that same entry afterwards.
// Pure: tests/quickLog.test.mjs.
// ─────────────────────────────────────────────────────────────
import { addEpisode, atTimeOn, dayKey, moodMeta, patchCheckin, timeOf } from './wellness.js'
import { energyOf, energyToSave } from './energy.js'

// What `next` holds that `was` didn't, one per time it is about: a mood and
// conditions saved together are one moment. A check-in about an earlier time and
// about now makes two. Earliest first.
export function addedMoments(was, next) {
  const had = new Set([...(was.checkins || []), ...(was.episodes || [])].map(x => x.id))
  const at = m => Date.parse(m.checkin?.ts || m.episodes[0].start)
  const out = (next.checkins || []).filter(c => !had.has(c.id)).map(checkin => ({ checkin, episodes: [] }))
  for (const episode of (next.episodes || []).filter(e => !had.has(e.id))) {
    // Saved together, the two clocks can be a moment apart.
    const same = out.find(m => Math.abs(at(m) - Date.parse(episode.start)) < 2000)
    if (same) same.episodes.push(episode)
    else out.push({ checkin: null, episodes: [episode] })
  }
  return out.sort((a, b) => at(a) - at(b))
}

const clock = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
// More than two things would run off the message, so the conditions are counted.
// "Good, 3:42 PM" · "Migraine, yesterday 2:00 PM to 4:00 PM"
export function savedWords({ checkin = null, episodes = [], effects = [], now = new Date() }) {
  const n = episodes.length, face = checkin ? [moodMeta(checkin.mood).label] : []
  const what = [...face, ...(face.length + n > 2 ? [`${n} conditions`] : episodes.map(e => effects.find(f => f.id === e.effectId)?.name || 'Condition'))].join(' and ')
  const start = checkin?.ts || episodes[0]?.start, end = checkin ? checkin.endTs : episodes[0]?.end
  const day = dayKey(new Date(start)), y = new Date(now); y.setDate(y.getDate() - 1)
  const on = day === dayKey(now) ? '' : day === dayKey(y) ? 'yesterday '
    : new Date(start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', '
  return `${what}, ${on}${clock(start)}${end && end !== start ? ` to ${clock(end)}` : ''}`
}

// The form as it should open on an entry that is already saved. Photos on it
// stay on it; the form only adds more.
export function draftFrom(checkin) {
  return checkin ? { mood: checkin.mood, fine: checkin.moodFine ?? checkin.mood, health: checkin.health ?? null, energy: energyOf(checkin), emotions: checkin.emotions || [], note: checkin.note || '' } : {}
}

// Put the form back onto the same mood. `times` are the form's clock times on
// `date`; one left as it was keeps its exact second. Conditions picked there are
// added at the same time.
export function applyDetails({ checkins = [], episodes = [], checkinId, mood, conditions = [], times = null, date, savePhotos = p => p || [] }) {
  const c = checkins.find(x => x.id === checkinId)
  const out = { checkins, episodes }
  if (!c) return out
  const wasStart = c.ts
  const at = (was, hhmm) => (hhmm === timeOf(was) ? was : atTimeOn(date, hhmm))
  const start = times?.start ? at(wasStart, times.start) : wasStart
  const endTs = !times ? c.endTs || null : times.end ? (c.endTs ? at(c.endTs, times.end) : atTimeOn(date, times.end)) : null
  if (mood) {
    const patch = {
      ts: start, mood: mood.mood, moodFine: mood.fine != null && mood.fine !== mood.mood ? mood.fine : undefined,
      health: mood.health ?? undefined, emotions: mood.emotions || [], note: String(mood.note || '').trim(),
      photos: [...(c.photos || []), ...savePhotos(mood.photos)],
      ...(mood.energy != null && mood.energy !== energyOf(c) ? energyToSave(mood.energy) : {}),
      ...(endTs || c.endTs ? { endTs } : {}),
    }
    out.checkins = patchCheckin(checkins, c.id, patch)
  }
  for (const f of conditions) {
    out.episodes = addEpisode(out.episodes, f.effectId, {
      note: String(f.note || '').trim(), intensity: f.intensity ?? null, photos: savePhotos(f.photos),
      start, end: endTs || (date === dayKey() && !c.retrospective && !f.once ? null : start),
    })
  }
  return out
}
