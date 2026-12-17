// Task outcomes are facts only when Bloom has an explicit mark or completion.
// A blank, untick or clock tick is coverage information, not a missed task.
export function taskOutcome(t, now = Date.now()) {
  if (!t || t.block || t.openTimer || t.canceled || t.cancelled || t.deferred || t.endKnown === false ||
      !Number.isFinite(t.startMs) || !Number.isFinite(t.endMs) || t.startMs > now || t.endMs > now) return null
  // A current explicit check supersedes an older miss note if note cleanup is late.
  if (t.explicitCompletion === true) return 'done'
  if (t.notDone === true) return 'missed'
  if (t.done === true && t.hasRecord === true && !t.assumed) return 'done'
  return 'unknown'
}

// Count at most one day per repeating task, never group different tasks by title.
export function recordedTaskPatterns(days, { now = Date.now(), minMisses = 3 } = {}) {
  const byId = new Map()
  for (const [date, tasks] of Object.entries(days || {}).sort(([a], [b]) => a.localeCompare(b))) {
    for (const t of tasks || []) {
      if (t?.kind !== 'recurring' || !t.id) continue
      const outcome = taskOutcome(t, now)
      if (!outcome) continue
      if (!byId.has(t.id)) byId.set(t.id, { id: t.id, title: 'Repeating task', days: new Map() })
      const row = byId.get(t.id)
      row.title = t.title || row.title
      if (!row.days.has(date)) row.days.set(date, new Set())
      row.days.get(date).add(outcome)
    }
  }
  let unknown = 0, observed = 0
  const patterns = []
  for (const row of byId.values()) {
    const missedDates = [], doneDates = [], unknownDates = []
    for (const [date, outcomes] of row.days) {
      // If contradictory repeats ever survive schedule reconciliation, don't guess.
      const missed = outcomes.has('missed'), done = outcomes.has('done')
      const target = missed === done ? unknownDates : missed ? missedDates : doneDates
      target.push(date)
    }
    const recorded = missedDates.length + doneDates.length
    unknown += unknownDates.length
    observed += recorded
    if (missedDates.length >= minMisses) patterns.push({ id: row.id, title: row.title, missedDates, doneDates, unknownDates, recorded })
  }
  patterns.sort((a, b) => b.missedDates.length - a.missedDates.length ||
    b.missedDates.at(-1).localeCompare(a.missedDates.at(-1)) || a.id.localeCompare(b.id))
  return { patterns, observed, unknown }
}
