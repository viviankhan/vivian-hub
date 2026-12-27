// src/lib/recallData.js
// Loads everything recall.js answers from — notes, journal, meds, tasks,
// completions, moods, conditions and the visit log — from the same
// offline-first mirrors the app itself reads, so it works with no signal.
import { getVisits, knownPlaces, trackingEnabled } from './visits.js'
import { loadLifelog } from './lifelog.js'
import { getCommitments, getCommitmentMeta, getRecurringTasks, getRecurringMeta, getCompletions, getWellnessCheckins, getWellnessEpisodes, getWellnessEffects, getRecurringExceptions, getCategories, getWellnessMind, getLogEntries, getStepTimes, dbGet } from './storage.js'
import { DEFAULT_EFFECTS } from './wellness.js'
import { readFoodEntries } from './foodIntake.js'
import { withLast } from './fromLast.js'
import { withWorkOff, workOffSkips } from './timeOff.js'

export async function gatherRecallData() {
  const safe = (p, fb) => Promise.resolve(p).catch(() => fb)
  const [life, commitments, cmeta, recurring, rmeta, completions, checkins, episodes, effects, tracking, exceptions, categories, mind, food, stepTimes, log] = await Promise.all([
    safe(loadLifelog(), {}), safe(getCommitments(), []), safe(getCommitmentMeta(), {}), safe(getRecurringTasks(), []), safe(getRecurringMeta(), {}),
    safe(getCompletions(), {}), safe(getWellnessCheckins(), []), safe(getWellnessEpisodes(), []), safe(getWellnessEffects(), null),
    safe(trackingEnabled(), false), safe(getRecurringExceptions(), {}), safe(getCategories(), []),
    safe(getWellnessMind(), null), safe(dbGet('wellness_food_intake'), null),
    safe(getStepTimes(), {}),
    safe(getLogEntries(), []),   // which step ticks you tapped yourself (doseReport in lib/doseRecords.js)
  ])
  const oneOff = (commitments || []).map(c => ({ ...c, ...((cmeta || {})[c.id] || {}) }))
  // With when each thing that counts from its last time was last done.
  const meta = withLast({ meta: rmeta || {}, completions: completions || {}, dayNotes: life?.dayNotes, medIds: life?.medIds, log: log || [], commitments: oneOff })
  return {
    ...life, log: log || [],
    commitments: oneOff,
    recurring: (recurring || []).map(r => ({ ...r, ...(meta[r.id] || {}) })),
    completions: completions || {}, stepTimes: stepTimes || {}, checkins: checkins || [], episodes: episodes || [],
    effects: effects || DEFAULT_EFFECTS, exceptions: withWorkOff(exceptions || {}, workOffSkips()), categories: categories || [],
    foodLog: Object.values(readFoodEntries(food)), mealAnswers: Array.isArray(mind?.meals) ? mind.meals : [],
    stays: getVisits(), places: knownPlaces(), tracking,
  }
}
