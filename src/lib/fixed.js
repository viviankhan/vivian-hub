// src/lib/fixed.js
// A fixed thing keeps its time when you shift your day: a class, a meeting,
// an appointment. Everything else moves with you.
//
// The task's own "Fixed time" switch decides (fixed: true / false). Where you
// have never touched it, class, meeting, deadline and urgent things count as
// fixed, the way they always have.
export const FIXED_BY_DEFAULT = new Set(['class', 'meeting', 'deadline', 'urgent'])
export function isFixed(item) {
  if (!item) return false
  if (item.fixed === true) return true
  if (item.fixed === false) return false
  return FIXED_BY_DEFAULT.has(item.tag ?? item.cat ?? '')
}

// Context clues that a new thing happens at a set time someone else chose.
// Used when a task arrives without the switch set (the assistant, an import,
// the one-time stamp of what was already on the calendar). Returns true, or
// undefined when there is nothing to go on (so it stays movable, and the
// switch in the editor has the last word either way).
const FIXED_WORDS = /\b(class|lecture|seminar|course|lab meeting|meeting|appointment|appt|consultation|consult|interview|exam|midterm|final|quiz|orientation|reception|ceremony|conference|webinar|training|workshop|rounds|clinic|shift|flight|reservation|booking|deadline|due|defen[cs]e|presentation|rehearsal|recital|session|cti)\b/i
export function guessFixed({ title = '', text = '', label = '', tag = '', cat = '', cats = [] } = {}) {
  if ([tag, cat, ...(cats || [])].some(c => FIXED_BY_DEFAULT.has(c))) return true
  return FIXED_WORDS.test(`${title} ${text} ${label}`) ? true : undefined
}
// What the assistant said wins; else the clues.
export function fixedFor(action) {
  if (typeof action?.fixed === 'boolean') return action.fixed
  return guessFixed({ title: action?.title, cats: action?.categoryIds || [], cat: action?.cat })
}
