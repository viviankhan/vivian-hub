// A repeating task's own steps: which days each shows on, and putting one in or
// taking it out without touching the rest. A step can be limited to weekdays
// (`days`), start on a day (`from`), or belong to one day only (`only`). One you
// removed keeps its place in the list, so earlier days still have it: `gone` is
// the day it was taken off from, `off` lists single days it was taken off.
// One that repeats any other way (every 2 days, monthly) has `repeat`, in the
// same shape as a task's rule: { freq, interval, days, monthDay, startDate,
// endDate }. It counts from the day it was set, `since`; the days before that
// go by `days`, as they did then, so nothing already recorded disappears.
// `at` is its place on single days it was dragged into another order: { day: n }.
import { recurringActiveOn } from './repeatRule.js'
import { waits } from './fromLast.js'

// Whether it is part of the task on `day`, whatever weekday that is.
export function stepInUse(step, day) {
  if (!step || (step.gone && day >= step.gone) || step.off?.includes(day)) return false
  return step.only ? step.only === day : !(step.from && day < step.from)
}
// What a step carries besides its words, for screens that save it again.
export const stepDates = (s) => Object.fromEntries(['from', 'only', 'gone', 'off', 'fromLast', 'of'].filter(k => s?.[k]?.length).map(k => [k, s[k]]).concat(s?.repeat ? [['repeat', s.repeat]] : [], s?.at ? [['at', s.at]] : []))

// How a step repeats, or null when it comes every time its task does.
export const stepRule = (s) => s?.repeat || (s?.days?.length ? { freq: 'weekly', days: s.days } : null)

// The step with a new rule. `was`: the step as saved, or null for a new one.
// Weekly with no day picked waits until it's done (lib/fromLast.js).
// `day`: the day it is being changed on. Every day, and plain weekdays, are kept
// the way they always were; a rule that has to be counted from a day gets one.
export function withStepRule(step, rule, was, day) {
  const { repeat, days, fromLast, ...rest } = step
  const every = Math.max(1, Number(rule.interval) || 1), weekly = rule.freq === 'weekly'
  const waited = waits({ ...stepRule(was), fromLast: was?.fromLast })
  if (weekly && !rule.days?.length) rest.fromLast = waited ? was.fromLast : day
  else if (was?.fromLast && !waited) rest.fromLast = was.fromLast
  if (every === 1 && !rule.startDate && !rule.endDate && (rule.freq === 'daily' || (weekly && rule.days?.length)))
    return { ...rest, days: weekly ? rule.days : null }
  const start = rule.startDate || (every > 1 || !['daily', 'weekly'].includes(rule.freq) ? day : null)
  const since = was ? (was.repeat ? was.repeat.since : day) : null
  return { ...rest, days: was?.days?.length ? was.days : null, repeat: {
    freq: rule.freq,
    ...(every > 1 ? { interval: every } : {}),
    ...(weekly ? { days: rule.days || [] } : {}),
    ...(['monthly', 'yearly'].includes(rule.freq) ? { monthDay: Number(start.slice(8, 10)) } : {}),
    ...(start ? { startDate: start } : {}),
    ...(rule.endDate ? { endDate: rule.endDate } : {}),
    ...(since ? { since } : {}),
  } }
}

export function stepOnDay(step, day) {
  if (!step?.id || !stepInUse(step, day)) return false
  return step.only ? true : ruleOnDay(step, day)
}
// Only its own repeat, for a step or one inside a step (nestedSteps.js).
export function ruleOnDay(step, day) {
  const { repeat } = step, days = Array.isArray(step.days) && step.days.length ? step.days : null
  const rule = repeat && !(repeat.since && day < repeat.since) ? repeat : days && { freq: 'weekly', days }
  // `last`: counted from the last time it was done (lib/fromLast.js).
  return !rule || recurringActiveOn({ ...rule, last: step.last, fromLast: step.fromLast }, day)
}

// The next day after `day` it comes up, or null when that's over two months off.
export function nextStepDay(step, day) {
  const d = new Date(day + 'T12:00:00')
  for (let i = 0; i < 62; i++) {
    d.setDate(d.getDate() + 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (stepOnDay(step, key)) return key
  }
  return null
}

// The steps as they stand on `day`: in the order they were dragged into for that
// day, if they were. One added since comes after those.
export function inDayOrder(list, day) {
  const at = (s) => s?.at?.[day] ?? Number.MAX_SAFE_INTEGER
  return (list || []).some(s => s?.at?.[day] != null) ? [...list].sort((a, b) => at(a) - at(b)) : list
}
// Put the steps `ids` in that order: on `day` only, or (no day) for good. Steps
// that aren't among them, like ones for other weekdays, stay where they are.
export function orderSteps(list, ids, day = null) {
  const all = list || [], place = new Map(ids.map((id, i) => [id, i]))
  const mine = all.filter(s => place.has(s.id))
  if (!mine.length) return all
  if (day) return all.map(s => place.has(s.id) ? { ...s, at: { ...s.at, [day]: place.get(s.id) } } : s)
  const next = mine.sort((a, b) => place.get(a.id) - place.get(b.id))[Symbol.iterator]()
  return all.map(s => place.has(s.id) ? next.next().value : s).map(({ at, ...s }) => s)
}
// Undo that: the order `was` had. Anything else changed since stays.
export function orderBack(list, was) {
  const all = list || [], old = new Map(was.map(s => [s.id, s]))
  if (!all.some(s => old.has(s.id))) return all
  return orderSteps(all, was.map(s => s.id)).map(s => old.get(s.id)?.at ? { ...s, at: old.get(s.id).at } : s)
}

// Something added to one day from the inventory (FocusShelf.jsx) is a step with
// this id. It isn't in the routine on other days, so it has no order to keep
// there. Its inventory entry remembers where it goes instead: `after`, the
// routine's own step it follows ('' for first).
export const guestId = (item, day) => `inv-${item}-${day}`
export const isGuest = (id) => String(id).startsWith('inv-')
export function guestSpots(inventory, ids, day) {
  const at = new Map()
  let after = ''
  for (const id of ids) if (isGuest(id)) at.set(id, after); else after = id
  const moved = (x) => at.has(guestId(x.id, day)) && at.get(guestId(x.id, day)) !== x.after
  return (inventory || []).some(moved) ? inventory.map(x => moved(x) ? { ...x, after: at.get(guestId(x.id, day)) } : x) : inventory
}
// The day's steps with that one put where it goes. `all`: the routine's own
// steps, for when the one it follows isn't on that day: then the one before that.
export function placeGuest(ids, id, after, all) {
  const rest = ids.filter(x => x !== id)
  if (after == null) return [...rest, id]
  const own = (all || []).map(s => s.id), i = own.indexOf(after)
  if (after && i < 0) return [...rest, id]
  const before = after && own.slice(0, i + 1).reverse().find(x => rest.includes(x))
  const to = before ? rest.indexOf(before) + 1 : 0
  return [...rest.slice(0, to), id, ...rest.slice(to)]
}

// Take one off a repeating task: on `day` only, or from `day` on. The same list
// back when it isn't there or is already off then.
export function dropStep(list, id, day, todayOnly) {
  const all = list || []
  if (!all.some(x => x.id === id && stepInUse(x, day))) return all
  return all.map(x => x.id !== id ? x : todayOnly ? { ...x, off: [...(x.off || []), day] } : { ...x, gone: day })
}
// Undo that. The same list back when it has been changed since. `was`: the
// step as it was, with any later end it had.
export function undropStep(list, was, day, todayOnly) {
  const all = list || []
  const same = (x) => x.id === was.id && x.text === was.text && (todayOnly ? !!x.off?.includes(day) : x.gone === day)
  if (!all.some(same)) return all
  return all.map(x => {
    if (!same(x)) return x
    const { gone, off, ...rest } = x
    const days = todayOnly ? off.filter(d => d !== day) : off || []
    const end = todayOnly ? gone : was.gone
    return { ...rest, ...(end ? { gone: end } : {}), ...(days.length ? { off: days } : {}) }
  })
}
// Put one back where it was in a one-day task's list, after the step it followed.
export function restoreStep(list, was, before) {
  const all = list || []
  if (all.some(x => x.id === was.id)) return all
  const i = before ? all.findIndex(x => x.id === before) : -1
  return [...all.slice(0, i + 1), was, ...all.slice(i + 1)]
}

// Right after `afterId`. The same list back when that isn't there, or the step
// already is (another device put it in first).
export function putStep(list, afterId, step) {
  const all = list || []
  if (all.some(x => x.id === step.id) || !all.some(x => x.id === afterId)) return all
  return all.flatMap(x => x.id === afterId ? [x, step] : [x])
}

// Give one step new words, wherever it is in the list (a step hidden on some
// days is still the same step). The same list back when it isn't there or
// already says that.
export function nameStep(list, id, text) {
  const all = list || [], words = String(text || '').trim()
  if (!words || !all.some(x => x.id === id && x.text !== words)) return all
  return all.map(x => x.id === id && x.text !== words ? { ...x, text: words } : x)
}

// Undo that: only that step, only if it still says what it said.
export function takeStep(list, step) {
  const all = list || []
  return all.some(x => x.id === step.id && x.text === step.text) ? all.filter(x => x.id !== step.id) : all
}

// Which of these ticks came with the tick of what holds them, and not from a tap
// of their own: a tap is written in the log, a tick that came along isn't.
export function tickedWithIt(keys, completions, log) {
  const tapped = new Set((log || []).map(e => e?.storageKey))
  return keys.filter(k => completions?.[k] === true && !tapped.has(k))
}
// A one-off task keeps its ticks in its own list, so there the ones that came
// along say so (`withTask`). One you then tap yourself is yours.
export function tickedByHand(list, was) {
  if (!Array.isArray(list) || !list.some(s => s?.withTask)) return list
  return list.map(s => {
    if (!s?.withTask || !!was?.find(x => x.id === s.id)?.done === !!s.done) return s
    const { withTask, ...rest } = s
    return rest
  })
}

// Whether the clock has to leave a task alone because its steps say it isn't done.
// Time going by ticks what's in a block or a routine, but never something with a
// step still open: not 3 of 5 (Vivian, 2026-12-27), and not 0 of 5 ("I didn't do any
// of the subtasks and it showed up as complete", 2026-12-30). It waits for a tap.
// The task's own "Auto-complete when it's over" switch still ticks one with no step
// ticked, as that is what the switch is for. Every screen that ticks by the clock
// asks this: Today, the Calendar, App's scheduledOn and recall.js.
//   isDone(step) → ticked that day
export function stepsWait(steps, isDone = s => !!s.done, { autoComplete = false } = {}) {
  const list = (steps || []).filter(s => (s?.text || '').trim())
  const open = list.filter(s => !isDone(s)).length
  return open > 0 && !(autoComplete && open === list.length)
}

// Whether ticking the last step leaves the task going. Ticking it finishes the task,
// but not when every step it has was put in while it was on: "I added a subtask, get
// soup and bread, then checked the subtask off. However, I'm still eating lunch"
// (Vivian, 2026-12-28). One step that was there before it began, and the last tick
// finishes it as always (Wind down). Once its time is up, so does this.
// A step's id holds when it was made; one that doesn't say counts as there before. So
// do the steps of a task made just now: they came with it, and the last one finishes it.
export function stepMadeAt(step) {
  const m = /^st-(?:(\d{13})|([0-9a-z]{8}))/.exec(String(step?.id || ''))
  return m ? (m[1] ? Number(m[1]) : parseInt(m[2], 36)) : null
}
//   task: what the screen has of it, so its time is _time, time or the one its label opens with
export function stillOn(task, date, steps, now = Date.now()) {
  const list = (steps || []).filter(s => (s?.text || '').trim())
  const time = task?._time || task?.time || /^(\d{1,2}:\d{2})\b/.exec(task?.label || '')?.[1], mins = Number(task?._dur || task?.durationMins)
  const made = Date.parse(task?.createdAt)
  if (!list.length || !date || !time || !(mins > 0) || !made) return false
  const began = new Date(task.startedAt ?? NaN).getTime() || new Date(`${date}T${String(time).slice(0, 5).padStart(5, '0')}:00`).getTime(), ends = began + mins * 60000
  return now >= began && now < ends && list.every(s => { const at = stepMadeAt(s); return at != null && at >= began && at > made && at <= now })
}

// The ticks on a repeating task's own steps for one day, for its sheet: the same
// ones Today shows, read and written as you tap. Ticking the last one ticks the task.
export function stepTicks(task, date, { todos, syncToggle, taskDone = false, row = null }) {
  if (!task || !date || !syncToggle) return null
  const done = (id) => (todos || {})[`${date}_${task.id}~${id}`] === true
  return {
    has: (id) => (task.subtasks || []).some(s => s.id === id),
    done,
    set: (step, next) => {
      const cat = task.tag || task.cat || null
      syncToggle(`${task.id}~${step.id}`, step.text, cat, date, !!next, { quiet: true })
      const due = (task.subtasks || []).filter(s => stepOnDay(s, date))
      if (next && !taskDone && due.length && due.every(s => s.id === step.id || done(s.id)) && !stillOn(row ? { ...row, createdAt: row.createdAt || task.createdAt } : task, date, due)) syncToggle(task.id, task.title || task.label, cat, date, true, { keepSteps: true })
    },
  }
}
