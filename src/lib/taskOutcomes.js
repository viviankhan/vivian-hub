// What is known about a task whose time is over:
//   'done' ticked   'auto' ticked by the clock   'marked' you didn't get to it
//   'unchecked' an empty circle: you forgot, or weren't on Bloom. It is never
//               counted as not done (lib/notDone.js).
export function taskOutcome(t, now = Date.now()) {
  if (!t || t.block || t.openTimer || t.canceled || t.cancelled || t.deferred || t.cut || t.removed ||
      t.endKnown === false || !Number.isFinite(t.startMs) || !Number.isFinite(t.endMs) ||
      t.endMs <= t.startMs || t.endMs > now) return null
  // Explicit completion supersedes an older miss note if note cleanup is late.
  if (t.explicitCompletion === true) return 'done'
  if (t.notDone === true) return 'marked'
  // A dose with no answer is unknown, never missed (lib/doseRecords.js).
  if (t.dose) return null
  if (t.pausedFocus) return null
  // A current template doesn't prove its window existed before creation.
  if (Number.isFinite(t.createdMs) && t.createdMs >= t.endMs) return null
  if (t.done === true) return t.hasRecord && !t.assumed ? 'done' : 'auto'
  return 'unchecked'
}

// Include eligible one-offs in totals, but only trend the same repeating
// series across days. Never infer a series by grouping titles.
export function recordedTaskPatterns(days, { now = Date.now(), minMisses = 3 } = {}) {
  const byId = new Map()
  for (const [date, tasks] of Object.entries(days || {}).sort(([a], [b]) => a.localeCompare(b))) {
    for (const t of tasks || []) {
      if (!t?.id || !['recurring','commitment'].includes(t.kind)) continue
      const outcome = taskOutcome(t, now)
      if (!outcome) continue
      const key = t.kind + ':' + t.id
      if (!byId.has(key)) byId.set(key, { id:t.id, kind:t.kind, title:'Task', days:new Map() })
      const row = byId.get(key)
      row.title = t.title || row.title
      if (!row.days.has(date)) row.days.set(date, new Set())
      row.days.get(date).add(outcome)
    }
  }
  const totals = { marked:0, unchecked:0, done:0, auto:0, ambiguous:0 }
  const patterns = []
  const oneOffMisses = []
  for (const row of byId.values()) {
    const markedMissedDates = [], uncheckedDates = [], doneDates = [], autoDates = [], unknownDates = []
    for (const [date, outcomes] of row.days) {
      // Contradictory duplicate data is neither.
      const missed = outcomes.has('marked') || outcomes.has('unchecked')
      const checked = outcomes.has('done') || outcomes.has('auto')
      const type = missed && checked ? 'ambiguous' : missed ? (outcomes.has('marked') ? 'marked' : 'unchecked') : (outcomes.has('done') ? 'done' : 'auto')
      totals[type]++
      const target = { marked:markedMissedDates, unchecked:uncheckedDates, done:doneDates, auto:autoDates, ambiguous:unknownDates }[type]
      target.push(date)
      if (row.kind === 'commitment' && type === 'marked') oneOffMisses.push({ id:row.id, title:row.title, date, type })
    }
    const missedDates = markedMissedDates.sort()
    const eligible = missedDates.length + doneDates.length + autoDates.length
    if (row.kind === 'recurring' && missedDates.length >= minMisses) {
      patterns.push({ id:row.id, title:row.title, missedDates, markedMissedDates, uncheckedDates, doneDates, autoDates, unknownDates, eligible })
    }
  }
  patterns.sort((a, b) => b.missedDates.length - a.missedDates.length ||
    b.missedDates.at(-1).localeCompare(a.missedDates.at(-1)) || a.id.localeCompare(b.id))
  oneOffMisses.sort((a,b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title))
  return { patterns, totals, oneOffMisses }
}
