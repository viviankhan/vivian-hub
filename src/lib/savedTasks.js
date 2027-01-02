// src/lib/savedTasks.js
// The saved tasks (stored as `task_templates`) as the Saved tasks sheet shows
// them: turning a task from the day into a saved one, the folders they are
// filed in, and the search box. Pure, so it is unit-tested.
import { occKey, recurringActiveOn, splitTimePrefix } from './occurrences.js'

const clean = (s) => String(s || '').trim()
const key = (s) => clean(s).toLowerCase()

// The name a task shows on the day. A repeating task keeps its start time as a
// "9:50 AM — " prefix on its label; that is not part of the name.
export function taskName(task) {
  if (!task) return ''
  return splitTimePrefix(task.text ?? task.label ?? task.title ?? '').title
}

// The length a saved task takes from a task on the day: the length it was
// planned for. A task run with no end time ("Run until I tap End now") holds
// how long that one run went on, which can be hours when End now was tapped
// late, so it gives no length; set one on the saved task instead.
export function plannedLength(task) {
  if (task?.openEndedTimer) return null
  const mins = Number(task?.durationMins || task?._dur)
  return Number.isFinite(mins) && mins > 0 ? Math.round(mins) : null
}

// A saved task built from a task on the day: its name, length, labels, look,
// notes, steps and person, with no date or time. Steps come back unticked, and
// one that was added for a single day isn't among them.
export function templateFromTask(task, now = new Date()) {
  const cats = (Array.isArray(task?.cats) && task.cats.length) ? task.cats.filter(Boolean)
    : (task?.cat || task?.tag) ? [task.cat || task.tag] : []
  const subtasks = (Array.isArray(task?.subtasks) ? task.subtasks : []).filter(s => !s?.gone && !s?.only)
    .map(s => clean(typeof s === 'string' ? s : s?.text)).filter(Boolean)
    .map(text => ({ text }))
  return {
    id: 'tpl-' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 5),
    text: taskName(task) || 'Task',
    durationMins: plannedLength(task),
    cat: cats[0] || null,
    cats,
    color: task?.color || null,
    icon: task?.icon || null,
    description: clean(task?.description),
    subtasks,
    person: clean(task?.person) || null,
    createdAt: now.toISOString(),
  }
}

// The saved task that already has this task's name, if there is one.
export function savedMatch(templates = [], task) {
  const n = key(taskName(task))
  const source = task?.sourceRecurringId
  return (templates || []).find(t => (source && t.sourceRecurringId === source) || (n && key(t.text) === n)) || null
}

// Save a task from the day, unless one with its name is saved already.
// Returns 'added' or 'already'.
export function saveTaskToSaved(templates, addTemplate, task) {
  if (savedMatch(templates, task)) return 'already'
  addTemplate(templateFromTask(task))
  return 'added'
}

// Sleep is a band over the night, not a task to reuse.
const SLEEP_WORD = /\b(sleep|bedtime|lights out)\b/i
const WAKE_WORD = /\b(wake|wake-?up|get up|alarm|rise and shine)\b/i
function isSleep(task) {
  const cats = [task?.cat, task?.tag, ...(Array.isArray(task?.cats) ? task.cats : [])].map(key)
  if (cats.includes('sleep')) return true
  const name = taskName(task)
  return SLEEP_WORD.test(name) && !WAKE_WORD.test(name)
}

// Repeating tasks ticked off on enough days to become saved tasks (Vivian,
// 2026-12-17: "Recurring tasks that have been kept and ticked off for several
// days should be made into saved tasks."). The rules:
//   • ticked on at least 3 different days in the last 30, today included; only
//     explicit day-level checkmarks count, never clock-based "done", and a day
//     the task was skipped (an exception) or wasn't on doesn't count;
//   • never time blocks, sleep, or a series that has ended (medications are
//     left out by the caller);
//   • one per name: two repeating tasks with one name give one copy.
// → { add, covered }. `add` is what to copy, most-ticked first. `covered` is
// what qualified but already has a saved task with its name (in `templates`):
// it gets no copy, and is remembered so deleting that saved task later doesn't
// bring a copy back.
export function repeatSaveReview(tasks = [], completions = {}, exceptions = {}, templates = [], now = new Date()) {
  const dateKey = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
  const today = dateKey(now)
  const start = new Date(now)
  start.setDate(start.getDate() - 29)
  const first = dateKey(start)
  const checkedDays = new Map()
  for (const [stored, checked] of Object.entries(completions || {})) {
    if (checked !== true || stored[10] !== '_') continue
    const day = stored.slice(0, 10), id = stored.slice(11)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < first || day > today) continue
    if (!checkedDays.has(id)) checkedDays.set(id, [])
    checkedDays.get(id).push(day)
  }
  const seen = new Set()
  const add = [], covered = []
  for (const task of tasks || []) {
    const name = key(taskName(task))
    if (!task?.id || task.block || task.container || !name || isSleep(task) || (task.endDate && task.endDate < today) || seen.has(name)) continue
    const days = (checkedDays.get(task.id) || []).filter(day => !exceptions[occKey(task.id, day)] && recurringActiveOn(task, day)).sort()
    if (days.length < 3) continue
    seen.add(name)
    if (savedMatch(templates, { ...task, sourceRecurringId: task.id })) covered.push({ task, count:days.length, days })
    else add.push({ task, count:days.length, days })
  }
  add.sort((a, b) => b.count - a.count || taskName(a.task).localeCompare(taskName(b.task)))
  return { add, covered }
}

// What to copy into Saved tasks now (repeatSaveReview's `add`).
export function repeatSaveSuggestions(tasks = [], completions = {}, exceptions = {}, templates = [], now = new Date()) {
  return repeatSaveReview(tasks, completions, exceptions, templates, now).add
}

export function templateFromRepeat(task) {
  // A stable id means simultaneous acceptance on two devices still targets
  // one saved template. Never reuse the schedule id itself.
  return {
    ...templateFromTask({ ...task, description: task.description || task.note }),
    id: 'tpl-repeat-' + task.id,
    sourceRecurringId: task.id,
  }
}

// The grey a saved task shows when neither it nor its labels have a color.
export const SAVED_GREY = '#C9D3DE'

// How a saved task looks in a list: its own color and icon, else those of its
// first label that has a color (its labels are `cats`, or `cat`/`tag` on older
// rows), else `fallback`. Vivian (2026-12-17): "Saved tasks are all grey rn
// which makes no sense bc they are supposed to be colored according to their
// category."
export function savedTaskLook(item, categories = [], fallback = SAVED_GREY) {
  const ids = [...(Array.isArray(item?.cats) ? item.cats : []), item?.cat, item?.tag].filter(Boolean)
  const found = ids.map(id => (categories || []).find(c => c && c.id === id)).filter(Boolean)
  const category = found.find(c => c.color) || found[0] || null
  return { color: item?.color || category?.color || fallback, icon: item?.icon || category?.icon || '' }
}

// Folder names in use, A to Z.
export function savedFolders(templates = []) {
  const seen = new Map()
  for (const t of templates || []) { const f = clean(t.folder); if (f && !seen.has(key(f))) seen.set(key(f), f) }
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
}

// Does a task match every word of a search? Looks at the name, the folder,
// the notes and the steps.
function matches(t, q) {
  const words = fold(q).split(/\s+/).filter(Boolean)
  const hay = fold([taskName(t), t.folder, t.description, ...(Array.isArray(t.subtasks) ? t.subtasks.map(s => s?.text) : [])].join(' '))
  const whole = new Set(hay.split(/[^\p{L}\p{N}]+/u))
  return words.every(w => hay.includes(w) || (ALIASES.find(a => a.includes(w)) || []).some(a => whole.has(a)))
}
// Upper or lower case, é or e: the same.
const fold = (s) => clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
// Everyday words for the same thing. Only a whole word you typed brings in the
// others, and only as whole words.
const ALIASES = [
  ['gym', 'workout', 'exercise', 'training'], ['doctor', 'dr', 'physician'], ['meds', 'medication', 'medications', 'medicine', 'pills'],
  ['laundry', 'washing'], ['groceries', 'grocery', 'supermarket'], ['email', 'emails', 'mail', 'inbox'], ['call', 'phone', 'ring'],
  ['tidy', 'clean', 'cleaning'], ['study', 'revise', 'revision'], ['appointment', 'appt'], ['meeting', 'mtg'],
]
// What the sheet lists. `folder` narrows it to one folder ('' = everything),
// with or without a search. Each group is { folder, items }, unfiled first,
// then folders A to Z; inside a group the tasks keep the order they were saved.
export function savedGroups(templates = [], { query = '', folder = '' } = {}) {
  const q = key(query)
  let list = [...(templates || [])]
  if (folder) list = list.filter(t => key(t.folder) === key(folder))
  if (q) list = list.filter(t => matches(t, q))
  const groups = new Map()
  for (const t of list) {
    const f = clean(t.folder)
    const g = key(f)
    if (!groups.has(g)) groups.set(g, { folder: f, items: [] })
    groups.get(g).items.push(t)
  }
  return [...groups.values()].sort((a, b) => (a.folder ? 1 : 0) - (b.folder ? 1 : 0) || a.folder.localeCompare(b.folder))
}

// The Inbox tasks (no day yet): all of them, or the ones a search matches.
export function inboxShown(inbox = [], query = '') {
  const list = [...(inbox || [])]
  return key(query) ? list.filter(t => matches(t, query)) : list
}

// While you search, what else on the sheet matches: the After work group and
// today's tasks with no time. Nothing when there is no search.
export function alsoMatching(list = [], query = '') {
  return key(query) ? (list || []).filter(t => matches(t, query)) : []
}
