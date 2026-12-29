// src/lib/putOn.js
// A photo or a meal you put on a task, a step, or a step inside a step, by
// dragging it there from the line. Vivian (2026-12-28): "if I drag it from the time
// line, I can assign it to a task or subtask or sub subtask". It's kept on the
// photo or the meal itself, whose own time never changes:
//   on: '<task>' | '<task>~<step>' | '<task>~<step>/<step inside>' | '' (on none: you took it off)
// With no `on`, a meal goes to its meal's task as before (lib/meals.js foodOnTasks).
// Pure: tests/putOn.test.mjs.

// A repeating task changed for one day has an id of its own that day: it's still that task.
const base = (id) => String(id || '').replace(/^occ-(.+)-\d{4}-\d{2}-\d{2}$/, '$1')
export const spotOf = (task, step = '') => base(task) + (step ? `~${step}` : '')
const split = (on) => { const i = on.indexOf('~'); return i < 0 ? [on, ''] : [on.slice(0, i), on.slice(i + 1)] }

// → Map(spot → what's on it, earliest first). tasks: the day's; stepsOf(task): the
// ids of its steps, those inside one as '<step>/<id>'. One whose step is gone is on
// the task; one whose task isn't on this day isn't in it.
export function putOn(items, tasks, stepsOf = () => []) {
  const out = new Map(), byId = new Map((tasks || []).map(t => [base(t.id), t]))
  for (const x of [...(items || [])].sort((a, b) => a.at - b.at)) {
    if (!x.on) continue
    const [id, step] = split(x.on), task = byId.get(id)
    if (!task) continue
    // Moved out of the step it was inside, or into one: the same step.
    const steps = step ? stepsOf(task) : [], last = step.split('/').at(-1), at = steps.includes(step) ? step : steps.find(s => s.split('/').at(-1) === last) || ''
    const spot = spotOf(id, at)
    out.set(spot, [...(out.get(spot) || []), x])
  }
  return out
}
// Where on the line it shows, in minutes of the day: at the time of the task it was
// dragged onto, wherever that task is now. null: at its own time, as when it was never
// dragged, was taken off, or its task has no time or isn't on this day. Vivian
// (2026-12-28): "The associated task time point should dictate where the task shows up
// on the line if it's been dragged from the line into a task."
export function lineMins(on, tasks) {
  if (!on) return null
  const m = (tasks || []).find(t => base(t.id) === split(on)[0] && Number.isFinite(t._mins))?._mins
  return m == null ? null : Math.max(0, Math.min(1439, m))
}
// With its steps open, it shows beside the step it's on instead. Vivian (2026-12-28): "Expanding should have it
// appearing next to its assigned" subtask "on the line". seen: Map(spot → place) of the steps on the page.
// One inside a folded step is beside that step. null: none of them is on the page.
export function seenAt(on, seen) {
  const [id, step] = split(on || '')
  if (!step || !seen?.size) return null
  if (seen.has(on)) return seen.get(on)
  const last = step.split('/').at(-1), moved = [...seen].find(([k]) => { const [i, s] = split(k); return i === id && s.split('/').at(-1) === last })
  return moved ? moved[1] : seen.get(spotOf(id, step.split('/')[0])) ?? null
}
// Is it on one of the day's tasks, or taken off? Then it isn't guessed where it goes.
export const isPut = (on, tasks) => on === '' || (typeof on === 'string' && (tasks || []).some(t => base(t.id) === split(on)[0]))
