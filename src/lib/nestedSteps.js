// Steps inside a step (Floss under Brush teeth, Make bed under Drink water).
// They are kept in step_times.subs: { taskId: { stepId: [{ id, text, day,
// reuse }] } }. `reuse` says where one belongs: 'task' to the task it was
// added on, 'future' to that day and every later one, 'once' to its own day
// only, 'pending' while you haven't been asked yet.
import { seriesOf } from './stepTimer.js'

// Whether one shows on `day` for the task it was saved under. Older nested
// steps had no occurrence date and remain available as before. One you were
// never asked about (still 'pending' from an earlier day) stays: only "This
// occurrence only" keeps a step to its own day.
export function nestedStepOn(entry, day) {
  return !entry.day || entry.reuse === 'task' || entry.day === day
    || ((entry.reuse === 'future' || entry.reuse === 'pending') && entry.day < day)
}

const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')

// Every step's nested steps for a task on one day, as the checklist, the
// editor and Focus Now show them. A repeating task and its one-day copies
// ("occ-<series id>-<date>", made when one day is edited) have the same steps,
// so what sits inside those steps is shared: the task's own, then the
// series', then what was added on another copy on or before this day (not
// one kept to its own day). The same step twice (same id, or same words under
// the same step) shows once.
//   → { [stepId]: [entry, …] }
export function nestedFor(subs, taskId, day) {
  const all = subs || {}
  const fam = seriesOf(taskId)
  const keys = [taskId, ...(fam !== taskId ? [fam] : []),
    ...Object.keys(all).filter(k => k !== taskId && k !== fam && seriesOf(k) === fam).sort()]
  const out = {}
  const seen = new Set()
  for (const key of keys) {
    const own = key === taskId || key === fam
    for (const [sid, list] of Object.entries(all[key] || {})) {
      for (const c of list || []) {
        if (!c || !(c.text || '').trim()) continue
        const on = own ? nestedStepOn(c, day)
          : (!c.day || c.day === day || (c.day < day && c.reuse !== 'once'))
        if (!on) continue
        const k1 = 'id:' + c.id, k2 = 'tx:' + sid + '\u0000' + norm(c.text)
        if (seen.has(k1) || seen.has(k2)) continue
        seen.add(k1); seen.add(k2)
        ;(out[sid] ||= []).push(c)
      }
    }
  }
  return out
}

export function pendingNestedSteps(subs, day) {
  return Object.entries(subs || {}).flatMap(([parent, children]) =>
    (children || []).filter(c => c.day === day && c.reuse === 'pending').map(c => ({ ...c, parent })))
}

// Declining reuse does not delete the item or its completion from this day.
export function chooseNestedReuse(subs, day, selected, offered) {
  return Object.fromEntries(Object.entries(subs || {}).map(([parent, children]) =>
    [parent, (children || []).map(c => c.day === day && c.reuse === 'pending' && (!offered || offered.has(c.id))
      ? { ...c, reuse: selected.has(c.id) ? 'future' : 'once' } : c)]))
}
