import { dayKeyOf } from './alreadyOver.js'
import { autoBlockIds } from './autoBlocks.js'
import { duringPairs } from './during.js'

// Current timeline exclusions that have not been saved as a schedule change.
// These are not task outcomes and are never written to task history.
let visibleDay = null
let takenOff = new Set()
let observedEnds = new Map()
export function publishInsightExclusions(date, ids, ends = []) {
  visibleDay = date
  takenOff = new Set(ids || [])
  observedEnds = new Map(ends.map(([id, startMs, nominal, endMs]) => [id, { startMs, nominal, endMs }]))
}
export function temporaryInsightExclusions(date) {
  return date === visibleDay ? takenOff : null
}


// Use the visible Timeline window only for the same day, task, start, and
// nominal duration. A plan changed elsewhere must not inherit its old end.
export function observedInsightEnd(date, id, startMs, nominal) {
  const item = date === visibleDay ? observedEnds.get(id) : null
  return item?.startMs === startMs && item.nominal === nominal && item.endMs > startMs ? item.endMs : null
}

// Only the current day's live pause suppresses an inferred miss. Closing
// Focus leaves its paused span in place but stops marking it as active.
export function activeFocusPause(date, id, pauses, now = Date.now()) {
  if (date !== dayKeyOf(new Date(now))) return false
  const record = pauses?.[`${date}:${id}`]
  return Number.isFinite(record?.pausedAt) && record.pausedAt > 0 && record.pausedAt <= now && record.closedAt == null
}

// Split pieces are one task. Its first projected start comes from the plan;
// later pieces use their own saved times.
export function finalInsightEnd(task, { startMs, at, timerEnd } = {}) {
  const firstDuration = task.durationMins
  let known = Number.isFinite(timerEnd) || (Number.isFinite(firstDuration) && firstDuration > 0)
  let end = Number.isFinite(timerEnd) ? timerEnd : startMs + (known ? firstDuration * 60000 : 0)
  const slots = (Array.isArray(task.extraSlots) ? task.extraSlots : []).filter(s => s?.time)
  slots.forEach((s) => {
    const start = at(s.time)
    if (!Number.isFinite(start) || !Number.isFinite(s.durationMins) || s.durationMins <= 0) { known = false; return }
    end = Math.max(end, start + s.durationMins * 60000)
  })
  return { endMs:end, endKnown:known && Number.isFinite(end) }
}

// Timeline can render a plain event as a block, without changing its saved
// kind. Build that layout from planned spans, not split/observed outcome ends.
export function insightAutoBands(rows) {
  const layout = (rows || []).filter(r => !r.removed && !r.cut && !r.deferred &&
    !r.openTimer && Number.isFinite(r.start) && r.id != null)
  const riding = duringPairs(layout.filter(r => !r.block).map(r => ({ ...r, mins:r.start })))
  const candidates = layout.filter(r => !r.timer && !riding.has(r.id))
  const autoIds = autoBlockIds(candidates)
  return {
    autoIds,
    bands: candidates.filter(r => (r.block || autoIds.has(r.id)) && r.dur > 0 && !r.partsHost),
  }
}
