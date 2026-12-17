// src/lib/savedTasks.js
// The saved tasks (the Task Menu templates) as the Saved tasks sheet shows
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
// notes, steps and person, with no date or time. Steps come back unticked.
export function templateFromTask(task, now = new Date()) {
  const cats = (Array.isArray(task?.cats) && task.cats.length) ? task.cats.filter(Boolean)
    : (task?.cat || task?.tag) ? [task.cat || task.tag] : []
  const subtasks = (Array.isArray(task?.subtasks) ? task.subtasks : [])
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

// Suggestions use explicit day-level checkmarks only, never clock-based "done".
export function repeatSaveSuggestions(tasks = [], completions = {}, exceptions = {}, templates = [], now = new Date()) {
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
  return tasks.flatMap(task => {
    const name = key(taskName(task))
    if (!task?.id || task.block || !name || (task.endDate && task.endDate < today) ||
      seen.has(name) || savedMatch(templates, { ...task, sourceRecurringId: task.id })) return []
    const days = (checkedDays.get(task.id) || []).filter(day => !exceptions[occKey(task.id, day)] && recurringActiveOn(task, day)).sort()
    if (days.length < 3) return []
    seen.add(name)
    return [{ task, count:days.length, days }]
  }).sort((a, b) => b.count - a.count || taskName(a.task).localeCompare(taskName(b.task)))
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

export function savedTaskLook(item, categories = []) {
  const category = categories.find(c => c.id === (item.cats?.[0] || item.cat || item.tag))
  return { color: item.color || category?.color || '#C9D3DE', icon: item.icon || category?.icon || '' }
}

// Folder names in use, A to Z.
export function savedFolders(templates = []) {
  const seen = new Map()
  for (const t of templates || []) { const f = clean(t.folder); if (f && !seen.has(key(f))) seen.set(key(f), f) }
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
}

// What the sheet lists. A search looks in every folder, at the name, the
// folder, the notes and the steps. Without one, `folder` narrows it to one
// folder ('' = everything). Each group is { folder, items }, unfiled first,
// then folders A to Z; inside a group the tasks keep the order they were saved.
// Does a task match every word of a search? Looks at the name, the folder,
// the notes and the steps.
function matches(t, q) {
  const words = key(q).split(/\s+/).filter(Boolean)
  const hay = [taskName(t), t.folder, t.description, ...(Array.isArray(t.subtasks) ? t.subtasks.map(s => s?.text) : [])].map(key).join(' ')
  return words.every(w => hay.includes(w))
}
export function savedGroups(templates = [], { query = '', folder = '' } = {}) {
  const q = key(query)
  let list = [...(templates || [])]
  if (q) {
    list = list.filter(t => matches(t, q))
  } else if (folder) {
    list = list.filter(t => key(t.folder) === key(folder))
  }
  const groups = new Map()
  for (const t of list) {
    const f = clean(t.folder)
    const g = key(f)
    if (!groups.has(g)) groups.set(g, { folder: f, items: [] })
    groups.get(g).items.push(t)
  }
  return [...groups.values()].sort((a, b) => (a.folder ? 1 : 0) - (b.folder ? 1 : 0) || a.folder.localeCompare(b.folder))
}

// The search box shows once the list is this long.
export const SEARCH_AT = 8

// The Inbox tasks (no day yet) the sheet lists under the Inbox folder: all of
// them, or the ones a search matches.
export function inboxShown(inbox = [], query = '') {
  const list = [...(inbox || [])]
  return key(query) ? list.filter(t => matches(t, query)) : list
}

// While you search, what else on the sheet matches: the After work group and
// today's tasks with no time. Nothing when there is no search.
export function alsoMatching(list = [], query = '') {
  return key(query) ? (list || []).filter(t => matches(t, query)) : []
}
