// A scheduled timer records the span from its planned start (or when it was
// enabled if the start was already past). It does not infer prior activity.
export function newOpenTimer(task, enabledAt = Date.now()) {
  const date = task?.date
  const time = task?.time?.slice(0, 5)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time || '')) return null
  const start = Date.parse(date + 'T' + time + ':00')
  if (!Number.isFinite(start) || !Number.isFinite(enabledAt)) return null
  return { date, time, startAt: Math.max(start, enabledAt) }
}

export function currentOpenTimer(task) {
  const timer = task?.openEndedTimer
  if (!timer || timer.date !== task.date || timer.time !== task.time?.slice(0, 5) || !Number.isFinite(timer.startAt)) return null
  return timer
}

// Started, and not ended yet.
export const timerRunning = (task, now = Date.now()) => {
  const timer = currentOpenTimer(task)
  return !!timer && timer.endAt == null && timer.startAt <= now
}

// How long it has run, without the breaks taken in Focus. On a break it holds still.
export function openTimerMs(startAt, { pauses = [], pausedAt = null } = {}, now = Date.now()) {
  const end = pausedAt ?? now
  const away = (pauses || []).reduce((sum, p) => sum + Math.max(0, Math.min(p.to, end) - Math.max(p.from, startAt)), 0)
  return Math.max(0, end - startAt - away)
}

export function finishOpenTimer(task, now = Date.now()) {
  const timer = currentOpenTimer(task)
  if (!timer || timer.endAt != null || !Number.isFinite(now) || now < timer.startAt || task.done) return null
  return {
    openEndedTimer: { ...timer, endAt: now },
    durationMins: Math.round((now - timer.startAt) / 60000),
  }
}
