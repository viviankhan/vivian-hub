// src/lib/todoCatch.js
// ─────────────────────────────────────────────────────────────
// Catching to-dos written down in passing. While doing something else (a step
// of the morning routine, a task's checklist, the Notes page) you jot
// "I need to order sunscreen". Once that step or task is finished, Bloom saves
// the to-do as a task in the Inbox, or adds it to the open shopping list when
// it is something to buy, unless a saved task already covers it.
//
// Pure: no storage, no clock. The App side is lib/useTodoCatcher.js.
// tests/todoCatch.test.mjs.
// ─────────────────────────────────────────────────────────────
import { splitTimePrefix } from './occurrences.js'

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s

// Words that start a to-do you are writing down for yourself.
const LEADS = [
  /\b(?:i\s+)?(?:still\s+|really\s+|also\s+)?need\s+to\s+(?:remember\s+to\s+)?/i,
  /\bi\s+(?:have|has|got|'ve\s+got|ve\s+got)\s+to\s+/i,
  /\bi\s+(?:gotta|must|should)\s+/i,
  /^\s*(?:gotta|must)\s+/i,
  /\b(?:remember|remind\s+me)\s+to\s+/i,
  /\bdon'?t\s+forget\s+to\s+/i,
  /^\s*(?:to-?\s?do|todo|reminder)\s*[:\-–—]\s*/i,
  /^\s*note\s+to\s+self\s*[:\-–—]?\s*/i,
]

// Asides to Bloom, not part of the to-do: "and make that a note",
// "add it to my list", "(save this)".
const ASIDES = [
  /\s*\((?:[^)]*\b(?:note|task|to-?do|reminder|list)\b[^)]*)\)\s*$/i,
  /\s*(?:,|and|&)?\s*(?:please\s+)?(?:make|turn|put|add|save|write)\s+(?:that|this|it)(?:\s+down)?(?:\s+(?:as|into|in|on|to))?\s+(?:a\s+|my\s+|the\s+)?(?:note|task|to-?\s?do|reminder|list)s?\b.*$/i,
  /\s*(?:,|and|&)?\s*(?:please\s+)?(?:save|note|remember)\s+(?:that|this|it)\b.*$/i,
]

// The to-do in a piece of text, or null: { todo, title }.
//   "I need to order sunscreen. and make that a note." → order sunscreen
export function findTodo(text) {
  const s = clean(text)
  if (!s) return null
  for (const re of LEADS) {
    const m = s.match(re)
    if (!m) continue
    let rest = s.slice(m.index + m[0].length)
    // The to-do runs to the end of its sentence.
    rest = rest.split(/(?<=[a-z0-9)\]])[.!?;](?:\s|$)|\n/i)[0]
    for (const a of ASIDES) rest = rest.replace(a, '')
    rest = rest.replace(/[\s,.;:!?(–—-]+$/, '').replace(/^(?:to|and)\s+/i, '').trim()
    // "I need to be able to…", "I should probably…": too vague to be a task.
    if (!rest || rest.split(' ').length > 14 || /^(?:be\s+able|probably|maybe|really|just\b\s*$)/i.test(rest)) return null
    if (!/[a-z]{2,}/i.test(rest)) return null
    return { todo: rest, title: cap(rest) }
  }
  return null
}

// Words that say what is done, not what it is done to; dropped when comparing.
const ACTIONS = new Set(['buy', 'order', 'get', 'grab', 'pick', 'up', 'purchase', 'restock', 'refill', 'reorder',
  'make', 'do', 'go', 'take', 'call', 'email', 'text', 'message', 'send', 'ask', 'tell', 'book', 'schedule',
  'set', 'put', 'write', 'finish', 'start', 'check', 'look', 'find', 'more', 'new', 'some', 'another'])
const STOP = new Set(['a', 'an', 'the', 'to', 'for', 'of', 'and', 'or', 'my', 'me', 'i', 'it', 'on', 'in', 'at', 'with',
  'from', 'this', 'that', 'be', 'is', 'some', 'any', 'about', 'by', 'off', 'out', 'into', 'today', 'tomorrow', 'soon', 'again'])
const stem = (w) => w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.replace(/ies$/, 'y').replace(/s$/, '') : w

// The words that say what a to-do is about: "order sunscreen" → {sunscreen}.
export function coreWords(text) {
  const words = clean(text).toLowerCase().replace(/[^a-z0-9\s']/g, ' ').split(/\s+/).filter(Boolean)
    .map(w => w.replace(/'s$/, '').replace(/'/g, ''))
  const kept = words.filter(w => w && !STOP.has(w) && !ACTIONS.has(w)).map(stem)
  return new Set(kept.length ? kept : words.filter(w => !STOP.has(w)).map(stem))
}

// Two to-dos that are the same thing, give or take a word or two.
//   "order sunscreen" ~ "Sunscreen"; "call mom" ≁ "buy mom a birthday gift"
export function sameTodo(a, b) {
  const A = coreWords(a), B = coreWords(b)
  if (!A.size || !B.size) return false
  let both = 0
  for (const w of A) if (B.has(w)) both++
  if (!both) return false
  if (both === A.size && B.size <= A.size + (A.size <= 2 ? 1 : 2)) return true
  if (both === B.size && A.size <= B.size + 1) return true
  return both / (A.size + B.size - both) >= 0.6
}

const nameOf = (t) => splitTimePrefix(t?.text ?? t?.label ?? t?.title ?? '').title
const stepsOf = (t) => (Array.isArray(t?.subtasks) ? t.subtasks : []).filter(s => !s?.gone).map(s => clean(typeof s === 'string' ? s : s?.text)).filter(Boolean)

// Where a to-do is already saved, or null: { where, text }.
//   tasks: the open tasks (Inbox and dated, with their checklists),
//   templates: the saved tasks, recurring: the repeating tasks.
//   skip: { taskId, text } of the place the to-do was written, so it never
//   counts as covering itself.
export function findSaved(todo, { tasks = [], templates = [], recurring = [] } = {}, skip = null) {
  const lists = [
    ...(tasks || []).filter(t => t && !t.done).map(t => ({ t, kind: 'task' })),
    ...(templates || []).map(t => ({ t, kind: 'saved' })),
    ...(recurring || []).map(t => ({ t, kind: 'repeating' })),
  ]
  for (const { t } of lists) {
    const name = nameOf(t)
    if (name && !(skip && skip.taskId === t.id) && sameTodo(todo, name)) return { where: name, text: name, id: t.id }
  }
  for (const { t } of lists) {
    const name = nameOf(t)
    for (const step of stepsOf(t)) {
      if (skip && skip.text && clean(step) === clean(skip.text)) continue
      if (sameTodo(todo, step)) return { where: name, text: step, id: t.id }
    }
  }
  return null
}

// Something to buy: "order sunscreen" → "Sunscreen". Null otherwise.
const BUY = /^(?:buy|order|reorder|re-order|get|grab|pick\s+up|purchase|restock|refill)\s+(?!to\b|back\b|ready\b|up\b|done\b|started\b|in\b|out\b|on\b|off\b|rid\b|home\b|my\s+(?:life|act)\b)(.+)$/i
export function buyItem(todo) {
  const m = clean(todo).match(BUY)
  if (!m) return null
  const item = m[1].replace(/^(?:(?:some|more|a|an|the|new)\s+)+/i, '').trim()
  return item && item.split(' ').length <= 6 ? cap(item) : null
}

// The open list a thing to buy goes on: an undated, unfinished task named
// Shopping, Groceries, Errands, To buy or the like.
const LIST_NAME = /^(?:shopping(?:\s+list)?|groceries|grocery(?:\s+list)?|errands|to\s+buy|things\s+to\s+buy|buy\s+list)$/i
export function shoppingList(tasks = []) {
  return (tasks || []).find(t => t && !t.done && !t.date && LIST_NAME.test(nameOf(t).trim())) || null
}

// What to do with one to-do: { kind: 'already', where, text } |
// { kind: 'step', listId, listName, text } | { kind: 'task', title }.
export function placeTodo(found, data, skip = null) {
  const saved = findSaved(found.todo, data, skip)
  if (saved) return { kind: 'already', where: saved.where, text: saved.text }
  const item = buyItem(found.todo)
  const list = item ? shoppingList(data?.tasks) : null
  if (list) return { kind: 'step', listId: list.id, listName: nameOf(list), text: item }
  return { kind: 'task', title: found.title }
}

// ── Where the to-dos are written, and when each is finished ──

// When a sub-step id (ss-<base36 time>) was made, in ms, or null.
export function subMadeAt(id) {
  const m = String(id || '').match(/^ss-([0-9a-z]+)$/)
  const ms = m ? parseInt(m[1], 36) : NaN
  return Number.isFinite(ms) && ms > 1.5e12 && ms < 4e12 ? ms : null
}

// Done records on or after `fromDay` (YYYY-MM-DD) for a key: any "<day>_<key>"
// that is true.
function doneSince(completions, key, fromDay) {
  for (const [k, v] of Object.entries(completions || {})) {
    if (!v || k.length < 12 || k[10] !== '_') continue
    if (k.slice(11) === key && k.slice(0, 10) >= fromDay) return true
  }
  return false
}

// Every to-do waiting to be caught, with whether its step is finished.
//   stepSubs:    step_times.subs, { taskId: { stepId: [{ id, text }] } }
//   tasks:       commitments with their checklist and notes (description)
//   completions: the day's ticks, { "<date>_<id>": true }
//   notes:       the Notes page text; notesSettled: it hasn't changed lately
//   today:       YYYY-MM-DD; caught: keys already dealt with
//   dayOf:       ms → YYYY-MM-DD in your time zone
//   maxAgeDays:  older sub-steps and tasks are left alone
// → [{ key, todo, title, from, ready, skip, sub? }]
export function pendingTodos({ stepSubs = {}, tasks = [], completions = {}, notes = '', notesSettled = false, today, nowMs, caught = {}, maxAgeDays = 3, dayOf = null } = {}) {
  const dayAt = dayOf || ((ms) => new Date(ms - 6 * 3600000).toISOString().slice(0, 10))
  const out = []
  const oldest = new Date(new Date(today + 'T12:00:00').getTime() - maxAgeDays * 86400000).toISOString().slice(0, 10)
  const byId = new Map((tasks || []).map(t => [t.id, t]))
  // 1. Sub-steps added inside a step (Focus Now or the day's checklist).
  for (const [taskId, steps] of Object.entries(stepSubs || {})) {
    for (const [stepId, list] of Object.entries(steps || {})) {
      for (const c of list || []) {
        const key = `sub:${taskId}/${stepId}/${c?.id}`
        // New checklist entries are deliberate, not informal notes to pull out.
        if (!c?.id || c.day || c.gone || caught[key]) continue
        const found = findTodo(c.text)
        if (!found) continue
        const made = subMadeAt(c.id)
        const madeDay = made ? dayAt(made) : oldest
        if (made && nowMs && nowMs - made > maxAgeDays * 86400000) continue
        const host = byId.get(taskId)
        const ready = !!host?.done || madeDay < today
          || doneSince(completions, `${taskId}~${stepId}/${c.id}`, madeDay)
          || doneSince(completions, `${taskId}~${stepId}`, madeDay)
          || doneSince(completions, taskId, madeDay)
          || !!(host?.subtasks || []).find(s => s?.id === stepId && s.done)
        out.push({ key, ...found, from: { kind: 'sub', taskId, stepId, subId: c.id, text: c.text }, ready, skip: { taskId, text: c.text } })
      }
    }
  }
  // 2. The checklist and notes of a task on a day (not the Inbox: those are
  //    saved tasks already). Caught once the box or the task is ticked.
  for (const t of tasks || []) {
    if (!t?.date || t.date < oldest || t.date > today || t.block) continue
    for (const s of t.subtasks || []) {
      const key = `chk:${t.id}/${s?.id}`
      if (!s?.id || caught[key]) continue
      const found = findTodo(s.text)
      if (!found) continue
      out.push({ key, ...found, from: { kind: 'check', taskId: t.id, subId: s.id, text: s.text }, ready: !!(s.done || t.done), skip: { taskId: t.id, text: s.text } })
    }
    const lines = String(t.description || '').split(/\n+/)
    lines.forEach((line) => {
      const found = findTodo(line)
      if (!found) return
      const key = `desc:${t.id}/${found.todo.toLowerCase()}`
      if (caught[key]) return
      out.push({ key, ...found, from: { kind: 'desc', taskId: t.id, text: line }, ready: !!t.done || t.date < today, skip: { taskId: t.id } })
    })
  }
  // 3. The Notes page, a line at a time, once you've stopped typing.
  for (const line of String(notes || '').split(/\n+/)) {
    const found = findTodo(line.replace(/^\s*(?:[-*•>]|\d+[.)])\s*/, ''))
    if (!found) continue
    const key = `note:${found.todo.toLowerCase()}`
    if (caught[key]) continue
    out.push({ key, ...found, from: { kind: 'note', text: line }, ready: !!notesSettled, skip: null })
  }
  return out
}

// The words of the note Bloom shows once a to-do is caught.
export function caughtWords(place) {
  if (place.kind === 'already') return place.where && place.where !== place.text
    ? `Already saved: ${place.text}, in ${place.where}` : `Already saved: ${place.text}`
  if (place.kind === 'step') return `Added to ${place.listName}: ${place.text}`
  return `Saved as a task: ${place.title}`
}
