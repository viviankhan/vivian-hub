// src/lib/doseRecords.js
// ─────────────────────────────────────────────────────────────
// Every scheduled dose in a stretch of days, and what you said about it. One
// answer per dose, read here by everything that needs it, so the medication
// card, Health and Insights can't disagree.
//
//   doseRecords({ recurring, exceptions, completions, dayNotes, medIds, from, to, now })
//     recurring   repeating tasks, already joined with their meta
//     from, to    'YYYY-MM-DD', both included, by this device's calendar
//   → oldest first: { key, taskId, stepId, title, date, time, dueMs, intervalDays,
//       status, reason, takenAtMs, delayedMs, taskTicked, plannedTime }
//     plannedTime  the time on the plan, also for one reminded on arrival (whose `time` is null)
//
// status, always from your own taps, never from the clock or a place:
//   taken        ticked. takenAtMs is when, only if you gave a time.
//   skipped      you said you skipped it.
//   unavailable  you couldn't take it (`reason` 'notWithMe', 'other' or null).
//                It stays open: if you take it later, the same dose becomes
//                taken, with its real time and the reason kept.
//   notYet       its time hasn't come (an untimed dose: its day isn't over).
//   unanswered   its time has gone by and you haven't said. Not a missed dose.
//
// A step of a medication with days of its own (a weekly one inside "Morning
// meds") is a dose of its own. Ticking the task doesn't say you took it: it
// stays unanswered, with taskTicked true. Other steps are part of the task's.
//
// One that waits until it's taken (weekly, on no particular day: lib/fromLast.js) is
// one dose however many days it waits. Only the latest of those days is open.
//
// delayedMs is takenAtMs − dueMs when both are known. A late dose never moves
// the ones after it.
//
// Not covered: a hold from a doctor (nothing records one); medications that
// are one-off tasks; nested steps; and what the schedule used to be. The days
// come from the schedule as it is now, with its start, end and `from` dates,
// so changing a weekday changes which past days count as due.
//
// What looks back over days (Ask, Insights, the health profile) reads doseReport,
// at the end of this file, so a changed schedule never rewrites what you recorded.
//
// Pure: tested in tests/doseRecords.test.mjs and tests/doseReport.test.mjs.
// ─────────────────────────────────────────────────────────────
import { occKey, recurringActiveOn, splitTimePrefix } from './occurrences.js'
import { stepOnDay, stepRule } from './stepList.js'
import { everyDays, waits } from './fromLast.js'
import { doseTakenAt } from './doseTime.js'
import { seriesOf } from './stepTimer.js'

const pad = (n) => String(n).padStart(2, '0')
const nextDay = (key) => { const [y, m, d] = key.split('-').map(Number), x = new Date(y, m - 1, d + 1, 12); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` }
const dayNumber = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000 }
const atTime = (key, h, min) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, h, min).getTime() }

export const UNAVAILABLE_REASONS = ['notWithMe', 'other']

// The id a dose is ticked and noted under: the task's own, or its step's.
export const doseId = (taskId, stepId = null) => stepId ? `${taskId}~${stepId}` : taskId

// Is this step a dose of its own? Only when it has days of its own that
// aren't simply the task's days.
export function isOwnDose(task, step) {
  const days = step?.days
  if (!step?.id || !String(step.text || '').trim() || step.only) return false
  if (step.repeat) return !(step.repeat.freq === 'daily' && !(step.repeat.interval > 1))
  if (!Array.isArray(days) || !days.length || new Set(days).size >= 7) return false
  const taskDays = (task?.freq || 'weekly') === 'weekly' ? task?.days || [] : null
  return !(taskDays?.length && taskDays.every(d => days.includes(d)))
}
export const ownDoseSteps = (task) => (Array.isArray(task?.subtasks) ? task.subtasks : []).filter(s => isOwnDose(task, s))

// What you said about a dose, or null. An un-tick by itself says nothing.
export function doseAnswer({ done, note } = {}) {
  if (note?.skipped) return 'skipped'
  if (done === true) return 'taken'
  return note?.unavailable ? 'unavailable' : null
}

const ruleOf = (task, step) => step ? { ...stepRule(step), fromLast: step.fromLast } : task
// The next day that asks for the same waiting dose: after the day you moved it to, if you did.
const movedDay = (note) => { const t = Date.parse(note?.movedTo || ''); if (!Number.isFinite(t)) return null; const x = new Date(t); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` }

// Days between doses when they are evenly spaced, else null.
function spacing(task, step, from) {
  const counted = (step?.fromLast || waits(task)) && everyDays(ruleOf(task, step))
  if (counted) return counted
  const open = { ...task, endDate: null }
  let day = [task.startDate, step?.from].filter(Boolean).sort().at(-1) || from, last = null, gap = null, same = 0
  for (let i = 0; i < 800 && same < 4; i++, day = nextDay(day)) {
    if (!recurringActiveOn(open, day) || (step && !stepOnDay(step, day))) continue
    if (last != null) {
      const g = dayNumber(day) - last
      if (gap != null && g !== gap) return null
      gap = g; same++
    }
    last = dayNumber(day)
  }
  return same >= 2 ? gap : null
}

export function doseRecords({ recurring = [], exceptions = {}, completions = {}, dayNotes = {}, medIds = {}, from, to, now = Date.now() } = {}) {
  const out = []
  if (!from || !to) return out
  for (const task of recurring || []) {
    if (!task?.id || !medIds?.[task.id] || task.block) continue
    const { time: labelTime, title } = splitTimePrefix(task.label != null ? task.label : task.text || '')
    // Reminded on arrival: it is due when you get there, so it has no clock time.
    const time = task.location?.remindOnArrival ? null : labelTime
    for (const step of [null, ...ownDoseSteps(task)]) {
      const id = doseId(task.id, step?.id), every = spacing(task, step, from), waiting = waits(ruleOf(task, step))
      const dueAt = (date) => time ? atTime(date, ...time.split(':').map(Number)) : null
      const said = (date) => doseAnswer({ done: completions?.[`${date}_${id}`], note: dayNotes?.[`${date}_${id}`] })
      for (let date = from; date <= to; date = nextDay(date)) {
        if (!recurringActiveOn(task, date) || (step && !stepOnDay(step, date)) || exceptions?.[occKey(task.id, date)]) continue
        const key = `${date}_${id}`, done = completions?.[key], note = dayNotes?.[key]
        const dueMs = dueAt(date)
        const answer = doseAnswer({ done, note })
        if (waiting && !answer) {
          const moved = movedDay(note), next = nextDay(moved > date ? moved : date), open = (d) => recurringActiveOn(task, d) && (!step || stepOnDay(step, d))
          if (said(next) || (now >= (dueAt(next) ?? atTime(next, 0, 0)) && open(next))) continue
          // Moved from an earlier day to this one or later: still that day's dose.
          let held = false
          for (let i = 1, d = new Date(atTime(date, 12, 0)); i <= every && !held; i++) { d.setDate(d.getDate() - 1); const k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; held = !said(k) && movedDay(dayNotes?.[`${k}_${id}`]) >= date }
          if (held) continue
        }
        const takenAtMs = doseTakenAt({ done, note })
        out.push({
          key, taskId: task.id, stepId: step?.id || null, title: step ? step.text.trim() : title || 'Medication',
          date, time, plannedTime: labelTime || null, dueMs, intervalDays: every,
          status: answer || (now < (dueMs ?? atTime(nextDay(date), 0, 0)) ? 'notYet' : 'unanswered'),
          reason: (answer === 'unavailable' || answer === 'taken') && UNAVAILABLE_REASONS.includes(note?.unavailableReason) ? note.unavailableReason : null,
          takenAtMs, delayedMs: takenAtMs != null && dueMs != null ? takenAtMs - dueMs : null,
          taskTicked: completions?.[`${date}_${task.id}`] === true,
        })
      }
    }
  }
  const at = (d) => d.dueMs ?? atTime(d.date, 23, 59)
  return out.sort((a, b) => at(a) - at(b))
}

// ── Looking back ─────────────────────────────────────────────
// What is known about each medication's past doses, from what was recorded
// rather than from the schedule as it is now:
//
//   doseReport({ recurring, commitments, exceptions, completions, dayNotes, medIds, log, from, to, now })
//   → { [dose id]: { doses: [{ date, status, reason, takenAtMs, note }], known } }   oldest first
//
//   • An answer you gave counts on the day you gave it for, whatever the
//     schedule says now.
//   • unconfirmed: a step's tick that nothing shows you tapped. Ticking a
//     medication used to tick its weekly steps too. A tap leaves its own line in
//     the log (`log`), and a time is only ever given by you; a tick with neither
//     isn't counted as taken.
//   • unanswered: nothing was said, on a day known to have been scheduled. The
//     schedule's old days aren't saved, so that takes evidence: something
//     recorded on the same weekday by then, and since the last answer that
//     doesn't fit the schedule. Other days with nothing on them are left out.
//   • known: every scheduled day in the range has that evidence, and every
//     answer is on one of them. Only then is "of N scheduled doses" true.
//
// Not covered: a tick on a step that is no longer a dose of its own, which can't
// be told from an ordinary step's; and a change in how many weeks apart.
//
// One recorded answer, by the rules above. `tapped` holds the log's own keys.
export function recordedDose({ date, id, done, note = null, tapped = new Set(), key = `${date}_${id}` }) {
  const takenAtMs = doseTakenAt({ done, note })
  let status = doseAnswer({ done, note })
  if (status === 'taken' && id.includes('~') && takenAtMs == null && !tapped.has(key)) status = 'unconfirmed'
  return { date, status, takenAtMs, note, reason: note?.unavailable && UNAVAILABLE_REASONS.includes(note.unavailableReason) ? note.unavailableReason : null }
}
export function doseReport({ recurring = [], commitments = [], exceptions = {}, completions = {}, dayNotes = {}, medIds = {}, log = [], from, to, now = Date.now() } = {}) {
  const out = {}, d = new Date(now), today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, last = to < today ? to : today
  if (!from || !to) return out
  const tapped = new Set((log || []).map(l => l?.storageKey).filter(Boolean))
  const read = (date, id, done = completions?.[`${date}_${id}`]) => recordedDose({ date, id, done, note: dayNotes?.[`${date}_${id}`] || null, tapped })
  // Every day with something recorded, by dose.
  const recorded = new Map()
  for (const key of new Set([...Object.keys(completions || {}), ...Object.keys(dayNotes || {})])) {
    const m = /^(\d{4}-\d{2}-\d{2})_(.+)$/.exec(key)
    if (!m || m[1] > last) continue
    const dose = read(m[1], m[2])
    if (dose.status) recorded.set(m[2], [...(recorded.get(m[2]) || []), dose])
  }
  const row = (id) => (out[id] ||= { doses: [], known: true })
  for (const task of recurring || []) {
    if (!task?.id || !medIds?.[task.id] || task.block) continue
    // A step that isn't a dose of its own now still was one where you skipped it,
    // couldn't take it or gave it a time: only a dose can be answered like that.
    const own = new Set(ownDoseSteps(task).map(s => s.id)), was = [...recorded].filter(([id, xs]) => id.startsWith(task.id + '~') && !id.includes('/') && xs.some(x => x.takenAtMs != null || x.status === 'skipped' || x.status === 'unavailable')).map(([id]) => id.slice(task.id.length + 1))
    for (const stepId of [null, ...new Set([...own, ...was])]) {
      const id = doseId(task.id, stepId), step = stepId && (task.subtasks || []).find(s => s?.id === stepId), isOwn = !stepId || own.has(stepId), waiting = waits(ruleOf(task, step))
      const due = (date) => isOwn && recurringActiveOn(task, date) && (!step || stepOnDay(step, date))
      const all = (recorded.get(id) || []).filter(x => isOwn || x.status !== 'unconfirmed'), r = row(id)
      // It has no days of its own to have been missed on: only what you said.
      if (waiting) { r.doses.push(...all.filter(x => x.date >= from)); r.known = false; continue }
      const within = (date) => !(task.startDate && date < task.startDate) && !(task.endDate && date > task.endDate) && !(step?.from && date < step.from)
      const changed = all.filter(x => within(x.date) && !due(x.date)).map(x => x.date).sort().at(-1) || ''
      const byWeekday = step?.repeat ? step.repeat.freq === 'weekly' && !(step.repeat.interval > 1) && !step.last : (task.freq || 'weekly') === 'weekly' || task.freq === 'daily' && !(Number(task.interval) > 1) || (!!step?.days?.length && !step.last)
      const slot = (date) => byWeekday ? dayNumber(date) % 7 : 0
      const since = new Map()   // slot → the first day it was answered on, as scheduled now
      for (const x of all) if (due(x.date) && x.date > changed && !(since.get(slot(x.date)) <= x.date)) since.set(slot(x.date), x.date)
      const answers = new Map(all.filter(x => x.date >= from).map(x => [x.date, x]))
      if ([...answers.keys()].some(date => !due(date) || date <= changed)) r.known = false
      for (let date = from; date <= last; date = nextDay(date)) {
        const x = answers.get(date)
        if (x) r.doses.push(x)
        else if (date < today && due(date) && !exceptions?.[occKey(task.id, date)]) {
          if (since.get(slot(date)) <= date) r.doses.push({ ...read(date, id), status: 'unanswered' })
          else r.known = false
        }
      }
    }
  }
  // One-offs, and a repeating medication moved for one day: each has its own
  // date. An answer kept under a day it was on before still counts.
  for (const c of commitments || []) {
    const series = seriesOf(c?.id), id = medIds?.[c?.id] ? c.id : medIds?.[series] ? series : null
    if (!id || c.block) continue
    const r = row(id)
    for (const x of c.id === id ? recorded.get(id) || [] : []) if (x.date !== c.date && x.date >= from) { r.doses.push(x); r.known = false }
    if (!c.date || c.date < from || c.date > last) continue
    const x = read(c.date, c.id, completions?.[`${c.date}_${c.id}`] ?? completions?.[c.id] ?? c.done)
    if (x.status || c.date < today) r.doses.push({ ...x, status: x.status || 'unanswered' })
  }
  for (const r of Object.values(out)) { r.doses.sort((a, b) => a.date.localeCompare(b.date)); if (!r.doses.length) r.known = false }
  return out
}
