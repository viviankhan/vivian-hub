// A task and everything inside it, however deep: steps, steps inside steps
// (kept in step_times.subs, lib/nestedSteps.js), and steps that hold a list of
// their own. Each one is itself, with its own id, tick, time and days. A tick
// on the task is never taken as a tick on what's inside it.
//
//   nodesOf(task, { date, subs, comp, runs }) → [{ id, path, step, parent, depth, what, ticked, mins }]
//     ticked   true or false as saved for that one, undefined when there's no answer
//     mins     time recorded on it that day, not counting what's inside it twice
//   A list that loops back on itself stops there, and the same id twice under
//   one parent is read once. Both are counted in `odd`.
import { stepOnDay } from '../stepList.js'
import { nestedFor } from '../nestedSteps.js'
import { seriesOf } from '../stepTimer.js'

const MIN = 60000
export function nodesOf(t, { date, key, subs = {}, comp = {}, runs = [] }) {
  const inside = nestedFor(subs, t.id, date), out = [], mine = runs.filter(r => r?.day === date && r.ms > 0 && seriesOf(r.task) === seriesOf(t.id))
  let odd = 0
  const walk = (list, parent, path, above) => {
    const seen = new Set()
    for (const s of list || []) {
      const what = String(s?.text ?? s?.title ?? '').trim(), id = s?.id
      if (!what || id == null || !stepOnDay({ ...s, id: String(id) }, date)) continue
      if (seen.has(id) || above.includes(id) || path.length > 40) { odd++; continue }
      seen.add(id)
      const at = [...path, id], up = above[above.length - 1]
      // The app saves a nested tick as task~step/sub. Deeper ones may be saved
      // under the whole path or under the two last.
      const keys = [`${key}~${at.join('/')}`, ...(up ? [`${key}~${up}/${id}`] : [])], saved = keys.map(k => comp[k]).find(v => v !== undefined)
      const ran = mine.filter(r => r.step === id && (!r.parent || r.parent === up)).reduce((n, r) => n + r.ms, 0)
      const node = { id: keys[0], keys, step: id, parent, depth: at.length, what, ticked: saved !== undefined ? saved === true : s.done === true ? true : s.done === false ? false : undefined, mins: ran ? ran / MIN : null, note: s.note || '' }
      out.push(node)
      walk([...(s.subtasks || s.steps || []), ...(inside[id] || [])], node.id, at, [...above, id])
    }
  }
  walk(t.steps, key, [], [])
  return { nodes: out, odd }
}

// Is this the name of an area, or something done? A block is a container
// because it's saved as one. A task with things inside it is one when its name
// is only a goal's or a label's, or says nothing but when it is. Anything else
// with a list may well have been done itself, so it stays an action.
const WHEN = /^(?:(?:early|late|mid|this|my|the)\s+)*(?:morning|afternoon|evening|night|day|week|weekend|today|routine|chores|errands|to ?dos?|tasks|admin|misc|other)(?:\s+(?:routine|tasks?|list|stuff|block|chores|errands|to ?dos?))*$/i
export function roleOf({ what, block, kids }, names) {
  if (block) return { is: 'container', from: 'saved as a time block' }
  if (!kids) return { is: 'action', from: 'nothing inside it' }
  const w = what.toLowerCase().trim()
  if (names.has(w)) return { is: 'container', from: 'named only after a goal or a label' }
  if (WHEN.test(w)) return { is: 'container', from: 'its name only says when' }
  return { is: 'action', from: 'it names something to do' }
}

// Minutes really covered by stretches of time: two at once count once.
export function covered(spans) {
  let n = 0, end = -Infinity
  for (const [a, b] of spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) { n += Math.max(0, b - Math.max(a, end)); end = Math.max(end, b) }
  return n / MIN
}
// Minutes recorded for a set of episodes: clock times are laid over each other,
// lengths with no clock time are added, and what's inside a task isn't added
// to a task that already holds it.
export function effort(list) {
  const mine = new Map(list.map(e => [e.id, e])), inside = (e) => { for (let p = e.parent; p && p !== e.id;) { const x = mine.get(p); if (x?.actual?.mins > 0) return true; p = x?.parent } return false }
  const own = list.filter(e => e.actual?.mins > 0 && !e.actual.multi && !inside(e)), clock = own.filter(e => e.actual.at != null && e.actual.end != null)
  return covered(clock.map(e => [e.actual.at, e.actual.end])) + own.filter(e => !clock.includes(e)).reduce((n, e) => n + e.actual.mins, 0)
}
