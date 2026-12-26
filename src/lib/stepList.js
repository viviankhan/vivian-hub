// A repeating task's own steps: which days each shows on, and putting one in or
// taking it out without touching the rest. A step can be limited to weekdays
// (`days`), start on a day (`from`), or belong to one day only (`only`). One you
// removed keeps its place in the list, so earlier days still have it: `gone` is
// the day it was taken off from, `off` lists single days it was taken off.
import { lastRule } from './fromLast.js'
const WEEKDAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday']

// Whether it is part of the task on `day`, whatever weekday that is.
export function stepInUse(step, day) {
  if (!step || (step.gone && day >= step.gone) || step.off?.includes(day)) return false
  return step.only ? step.only === day : !(step.from && day < step.from)
}
// What a step carries besides its words, for screens that save it again.
export const stepDates = (s) => Object.fromEntries(['from', 'only', 'gone', 'off', 'fromLast', 'of'].filter(k => s?.[k]?.length).map(k => [k, s[k]]))

export function stepOnDay(step, day) {
  if (!step?.id || !stepInUse(step, day)) return false
  if (step.only) return true
  // Weekly, counted from the last time it was done (lib/fromLast.js).
  const counted = step.last && step.days?.length === 1 ? lastRule(step.last, 7, day) : null
  if (counted != null) return counted
  return !Array.isArray(step.days) || !step.days.length || step.days.includes(WEEKDAYS[new Date(day + 'T12:00:00').getDay()])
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

// Undo that: only that step, only if it still says what it said.
export function takeStep(list, step) {
  const all = list || []
  return all.some(x => x.id === step.id && x.text === step.text) ? all.filter(x => x.id !== step.id) : all
}
