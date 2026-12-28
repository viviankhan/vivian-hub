// Steps inside a step (Floss under Brush teeth, Make bed under Drink water).
// They are kept in step_times.subs: { taskId: { stepId: [{ id, text, day,
// reuse }] } }. `reuse` says where one belongs: 'task' to the task it was
// added on, 'future' to that day and every later one, 'once' to its own day
// only, 'pending' while you haven't been asked yet. `gone` is the day you took
// it off: it shows on the days before that, with their ticks, and not after.
// `off` lists single days it is hidden on (it is a step of its own that day).
// `pos` is its place among the others, once you've dragged them into an order.
// `at` is that for single days only: { day: place }.
// `days` and `repeat` say how often it comes, as for any step (stepList.js).
import { seriesOf } from './stepTimer.js'
import { ruleOnDay, inDayOrder } from './stepList.js'
import { waits } from './fromLast.js'

const isGone = (entry, day) => (!!entry.gone && day >= entry.gone) || (Array.isArray(entry.off) && entry.off.includes(day))

// Whether one shows on `day` for the task it was saved under. Older nested
// steps had no occurrence date and remain available as before. One you were
// never asked about (still 'pending' from an earlier day) stays: only "This
// occurrence only" keeps a step to its own day.
export function nestedStepOn(entry, day) {
  if (isGone(entry, day)) return false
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
// `all`: also the ones whose repeat skips this day, for the task sheet.
export function nestedFor(subs, taskId, day, { all: every = false } = {}) {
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
          : !isGone(c, day) && (!c.day || c.day === day || (c.day < day && c.reuse !== 'once'))
        if (!on) continue
        const k1 = 'id:' + c.id, k2 = 'tx:' + sid + '\u0000' + norm(c.text)
        if (seen.has(k1) || seen.has(k2)) continue
        seen.add(k1); seen.add(k2)
        // Not due by its own repeat: another copy of it doesn't show instead.
        if (every || ruleOnDay(c, day)) (out[sid] ||= []).push(c)
      }
    }
  }
  for (const sid of Object.keys(out)) out[sid] = inDayOrder(inOrder(out[sid]), day)
  return out
}
// In the order you dragged them into; one added since comes after those.
const inOrder = (list) => {
  const at = (c) => Number.isFinite(c.pos) ? c.pos : Number.MAX_SAFE_INTEGER
  return list.some(c => Number.isFinite(c.pos)) ? [...list].sort((a, b) => at(a) - at(b)) : list
}

// What a step holds, by its words: what's in it for good, not what was taken
// off or kept to one day.
const textsIn = (list) => new Set((list || []).filter(c => c && !c.gone && c.reuse !== 'once' && (c.text || '').trim()).map(c => norm(c.text)))
const sameSet = (a, b) => a.size === b.size && [...a].every(t => b.has(t))

// Steps in other tasks that hold the same things as this one. Dental hygiene
// in Rise and Shine and in Wind down each have their own Floss, Brush teeth,
// Mouthwash and Tongue scrape; to her they are one list ("the mirrored
// subtasks", 2026-12-27), so an order kept for good goes to both. Two or more
// things, all of them the same; a step with more or fewer is left alone.
// `texts`: the things being ordered, else what this step holds.
//   → [{ key, stepId }], none from this task's own family
export function alikeSteps(subs, taskId, stepId, texts = null) {
  const all = subs || {}, fam = seriesOf(taskId)
  const mine = new Set(texts ? texts.map(norm).filter(Boolean)
    : Object.entries(all).flatMap(([key, steps]) => seriesOf(key) === fam ? [...textsIn(steps?.[stepId])] : []))
  if (mine.size < 2) return []
  const out = []
  for (const [key, steps] of Object.entries(all)) {
    if (seriesOf(key) === fam) continue
    for (const [sid, list] of Object.entries(steps || {})) if (Array.isArray(list) && sameSet(textsIn(list), mine)) out.push({ key, stepId: sid })
  }
  return out
}
// Those steps, with this task's own: each list in `subs` that a new order touches.
const touched = (subs, taskId, stepId, also) => {
  const fam = seriesOf(taskId)
  return (key, sid) => seriesOf(key) === fam ? sid === stepId : also.some(a => a.key === key && a.stepId === sid)
}
const mapTouched = (subs, touch, fn) => Object.fromEntries(Object.entries(subs || {}).map(([key, steps]) => {
  const sids = Object.keys(steps || {}).filter(sid => Array.isArray(steps[sid]) && touch(key, sid))
  return sids.length ? [key, { ...steps, ...Object.fromEntries(sids.map(sid => [sid, steps[sid].map(fn(key, sid))])) }] : [key, steps]
}))

// Put the steps inside one step in this order (`list`: those steps, in it), for
// the task and its copies. The place is kept on each one, because saved lists
// are merged between devices by id and not by where each stands. `day`: on that
// day only. Kept for good (no day), the same order goes to every other step
// that holds the same things (alikeSteps), matched by their words.
export function orderNested(subs, taskId, stepId, list, day = null) {
  const place = (c) => { const i = list.findIndex(x => x.id === c.id); return i >= 0 ? i : list.findIndex(x => norm(x.text) === norm(c.text)) }
  const also = day ? [] : alikeSteps(subs, taskId, stepId, list.map(x => x.text))
  return mapTouched(subs, touched(subs, taskId, stepId, also), () => (c) => { const i = c ? place(c) : -1; if (i < 0) return c
    if (day) return { ...c, at: { ...c.at, [day]: i } }
    const { at, ...rest } = c
    return { ...rest, pos: i } })
}
// Undo that: each one's place as it was in `was`, the same steps before it,
// in the other tasks' steps it reached too.
export function orderNestedBack(subs, was, taskId, stepId) {
  return mapTouched(subs, touched(subs, taskId, stepId, alikeSteps(was, taskId, stepId)), (key, sid) => (c) => {
    const old = (was?.[key]?.[sid] || []).find(x => x?.id === c?.id)
    if (!old) return c
    const { pos, at, ...rest } = c
    return { ...rest, ...(old.pos != null ? { pos: old.pos } : {}), ...(old.at ? { at: old.at } : {}) }
  })
}

// The same, with when each one that waits a week from its last time was last
// ticked (lib/fromLast.js). For reading only: `last` is never saved.
export function nestedWithLast(subs, completions) {
  const all = subs || {}, waiting = (c) => !!c && waits({ ...(c.repeat || { days: c.days }), fromLast: c.fromLast })
  if (!Object.values(all).some(steps => Object.values(steps || {}).some(list => (list || []).some(waiting)))) return subs
  const done = new Map()   // '<step>/<inside>' → days it was ticked on
  for (const [k, v] of Object.entries(completions || {})) {
    const m = v === true && /^(\d{4}-\d{2}-\d{2})_.*~([^~]+\/[^~]+)$/.exec(k)
    if (m) done.set(m[2], [...(done.get(m[2]) || []), m[1]])
  }
  return Object.fromEntries(Object.entries(all).map(([key, steps]) => [key, Object.fromEntries(Object.entries(steps || {}).map(([sid, list]) => [sid, (list || []).map(c => {
    if (!waiting(c)) return c
    // Its copies on the same task, by their words, are the same step.
    const ids = new Set([c.id])
    for (const [k, other] of Object.entries(all)) if (seriesOf(k) === seriesOf(key)) for (const x of other?.[sid] || []) if (x && norm(x.text) === norm(c.text)) ids.add(x.id)
    const days = [...new Set([...ids].flatMap(id => done.get(`${sid}/${id}`) || []))].sort()
    return { ...c, last: days.map(d => ({ from: d, at: d })) }
  })]))]))
}

// Change one's words, for the task and its copies. "Why the fuck can't I edit
// the text within the sub sub tasks???" (2026-12-28): a step's words are typed
// in the task sheet, and so are these. The same words under the same step on
// another copy are the same step, so they change too; otherwise nestedFor
// would show both the old and the new.
export function renameNested(subs, taskId, stepId, entry, text) {
  const clean = String(text || '').trim()
  // Nothing typed, or its own words again: nothing changes (not even a copy's capitals).
  if (!clean || clean === entry.text) return subs
  const fam = seriesOf(taskId)
  return Object.fromEntries(Object.entries(subs || {}).map(([key, steps]) => {
    if (seriesOf(key) !== fam || !steps?.[stepId]) return [key, steps]
    return [key, { ...steps, [stepId]: steps[stepId].map(c =>
      c && (c.id === entry.id || norm(c.text) === norm(entry.text)) && c.text !== clean ? { ...c, text: clean } : c) }]
  }))
}

// Take one nested step off, from `day` on. A repeating task and its one-day
// copies share theirs, so the same words under the same step go from all of
// them; otherwise another copy's would take its place.
export function removeNested(subs, taskId, stepId, entry, day) {
  const fam = seriesOf(taskId)
  return Object.fromEntries(Object.entries(subs || {}).map(([key, steps]) => {
    if (seriesOf(key) !== fam || !steps?.[stepId]) return [key, steps]
    return [key, { ...steps, [stepId]: steps[stepId].map(c =>
      c && !isGone(c, day) && (c.id === entry.id || norm(c.text) === norm(entry.text)) ? { ...c, gone: day } : c) }]
  }))
}

// Hide one on `day` only: every other day keeps it.
export function hideNestedOn(subs, taskId, stepId, entry, day) {
  const fam = seriesOf(taskId)
  return Object.fromEntries(Object.entries(subs || {}).map(([key, steps]) => {
    if (seriesOf(key) !== fam || !steps?.[stepId]) return [key, steps]
    return [key, { ...steps, [stepId]: steps[stepId].map(c =>
      c && !isGone(c, day) && (c.id === entry.id || norm(c.text) === norm(entry.text)) ? { ...c, off: [...(c.off || []), day] } : c) }]
  }))
}
export function showNestedOn(subs, taskId, stepId, entry, day) {
  const fam = seriesOf(taskId)
  return Object.fromEntries(Object.entries(subs || {}).map(([key, steps]) => {
    if (seriesOf(key) !== fam || !steps?.[stepId]) return [key, steps]
    return [key, { ...steps, [stepId]: steps[stepId].map(c => {
      if (!c?.off?.includes(day) || (c.id !== entry.id && norm(c.text) !== norm(entry.text))) return c
      const { off, ...back } = c, rest = off.filter(d => d !== day)
      return rest.length ? { ...back, off: rest } : back
    }) }]
  }))
}

// Undo removeNested: only what was taken off on `day`.
export function restoreNested(subs, taskId, stepId, entry, day) {
  const fam = seriesOf(taskId)
  return Object.fromEntries(Object.entries(subs || {}).map(([key, steps]) => {
    if (seriesOf(key) !== fam || !steps?.[stepId]) return [key, steps]
    return [key, { ...steps, [stepId]: steps[stepId].map(c => {
      if (!c || c.gone !== day || (c.id !== entry.id && norm(c.text) !== norm(entry.text))) return c
      const { gone, ...back } = c
      return back
    }) }]
  }))
}

// "Keep together": it stays one step, and Bloom doesn't offer to split it again.
export function keepWhole(subs, taskId, stepId, entry) {
  const fam = seriesOf(taskId)
  return Object.fromEntries(Object.entries(subs || {}).map(([key, steps]) => seriesOf(key) !== fam || !steps?.[stepId] ? [key, steps]
    : [key, { ...steps, [stepId]: steps[stepId].map(c => c && (c.id === entry.id || norm(c.text) === norm(entry.text)) ? { ...c, whole: true } : c) }]))
}

// Three or more short things written as one step ("Floss and mouthwash and
// tongue scrape") could be that many steps. Two could be one thing (wash and dry),
// so only three or more count. Null when it isn't such a list.
export function listedSteps(text) {
  const parts = String(text || '').split(/\s*(?:,\s*(?:and\s+)?|\s+and\s+|\s*&\s*|\s+\+\s+)\s*/i).map(x => x.trim()).filter(Boolean)
  if (parts.length < 3 || parts.some(p => p.split(/\s+/).length > 3)) return null
  return parts.map(p => p[0].toUpperCase() + p.slice(1))
}

// Put those in its place, from `day` on. Their ids come from its id, so two
// devices doing this make the same steps, not two sets.
export function splitNested(subs, taskId, stepId, entry, day) {
  const words = listedSteps(entry.text)
  if (!words) return subs
  const off = removeNested(subs, taskId, stepId, entry, day)
  const key = Object.keys(off).find(k => (off[k]?.[stepId] || []).some(c => c?.id === entry.id))
  if (!key) return subs
  const have = new Set(off[key][stepId].map(c => c.id))
  const parts = words.map((text, i) => ({ id: `${entry.id}-${i + 1}`, text, day, reuse: entry.reuse || 'future', ...(Number.isFinite(entry.pos) ? { pos: entry.pos + i / words.length } : {}) })).filter(c => !have.has(c.id))
  const at = off[key][stepId].findIndex(c => c.id === entry.id)
  const list = [...off[key][stepId]]
  list.splice(at + 1, 0, ...parts)
  return { ...off, [key]: { ...off[key], [stepId]: list } }
}

// Whether those are still as splitting left them, so Undo can take them back.
export function splitUntouched(subs, taskId, stepId, entry, day) {
  const now = nestedFor(subs, taskId, day)[stepId] || []
  return (listedSteps(entry.text) || []).every((text, i) => now.some(c => c.id === `${entry.id}-${i + 1}` && c.text === text))
}

// Undo that. `whole` says to leave it as one step from now on.
export function unsplitNested(subs, taskId, stepId, entry, day) {
  const back = restoreNested(subs, taskId, stepId, entry, day)
  const mine = new Set((listedSteps(entry.text) || []).map((_, i) => `${entry.id}-${i + 1}`))
  return Object.fromEntries(Object.entries(back).map(([key, steps]) => [key, !steps?.[stepId] ? steps
    : { ...steps, [stepId]: steps[stepId].filter(c => !mine.has(c?.id)).map(c => c?.id === entry.id ? { ...c, whole: true } : c) }]))
}

// What was typed inside steps in the task sheet, saved with the task. `sourceId`
// and `originalDay`: the task the sheet was opened on, and its day.
export function addFromEditor(subs, sourceId, originalDay, { id, day, scope, parents, draft, rules = {}, order = {}, texts = {} }, dated = subs) {
  // `dated`: the same steps from nestedWithLast, to know which are due that day.
  const due = (sid, c) => ruleOnDay((dated?.[sourceId]?.[sid] || []).find(x => x?.id === c.id) || c, originalDay)
  const current = subs?.[id] || {}, sourceSteps = subs?.[sourceId] || {}
  const next = { ...current }
  for (const sid of parents) {
    // An occurrence split has a new task ID. Keep its visible sub-steps
    // without taking them away from the old series. Date-limited items
    // must not be promoted into a future series on a different date.
    const inherited = sourceId !== id ? (sourceSteps[sid] || [])
      .filter(c => scope === 'future' ? !c.gone && (!c.day || c.reuse === 'task' || c.reuse === 'future')
        : nestedStepOn(c, originalDay) && due(sid, c))
      .map(c => {
        if (scope !== 'once') return c
        const { days, repeat, fromLast, ...one } = c   // a copy for one day has no repeat of its own
        return { ...one, day, reuse: 'task' }
      }) : []
    const additions = (draft[sid] || []).map(c => ({ ...c, day, reuse: scope }))
    const known = new Set((current[sid] || []).map(c => c.id))
    const fresh = [...inherited, ...additions].filter(c => !known.has(c.id))
    if (fresh.length) next[sid] = [...(current[sid] || []), ...fresh]
  }
  // How often one comes, changed in the sheet: { stepId: { entryId: { text, days, repeat } } }.
  // Saved for this occurrence only, it's just whether it shows that day.
  let all = { ...subs, [id]: next }
  // Words typed over in the sheet: { stepId: { entryId: { text, was } } }. For
  // one day only, that day's copy (made above) is what gets the new words; the
  // series keeps its own, and the copy stands in for it there (same id).
  for (const [sid, list] of Object.entries(texts)) for (const [cid, t] of Object.entries(list)) {
    const clean = String(t?.text ?? t ?? '').trim()
    if (!clean) continue
    if (scope === 'once') {
      const mine = all[id]?.[sid]
      if (!mine) continue
      all = { ...all, [id]: { ...all[id], [sid]: mine.map(c => c && (c.id === cid || (t?.was && norm(c.text) === norm(t.was))) ? { ...c, text: clean } : c) } }
      // Another copy's own entry with the old words would show beside it that day: hidden, that day only.
      if (t?.was) all = hideNestedOn(all, id, sid, { text: t.was }, day)
    } else all = renameNested(all, id, sid, { id: cid, text: t?.was || '' }, clean)
  }
  // Dragged into another order: { stepId: [entry, …] }. For one day only, that
  // day's copy holds them all, so no other day's order changes.
  for (const [sid, list] of Object.entries(order)) {
    if (scope !== 'once') { all = orderNested(all, id, sid, list); continue }
    const mine = all[id][sid] || [], has = (c) => mine.some(x => x.id === c.id || norm(x.text) === norm(c.text))
    const shown = nestedFor(dated, sourceId, originalDay)[sid] || []
    const rest = shown.filter(c => !has(c)).map(({ days, repeat, fromLast, last, off, ...c }) => ({ ...c, day, reuse: 'once' }))
    const put = orderNested({ [id]: { [sid]: [...mine, ...rest] } }, id, sid, list)
    all = { ...all, [id]: { ...all[id], [sid]: put[id][sid] } }
  }
  for (const [sid, list] of Object.entries(rules)) for (const [cid, r] of Object.entries(list)) {
    if (scope === 'once') { if (!ruleOnDay(r, day)) all = hideNestedOn(all, id, sid, { id: cid, text: r.text }, day) }
    else all = setNestedRule(all, id, sid, { id: cid, text: r.text }, r)
  }
  return all
}

// How often one comes, for the task and its copies.
export function setNestedRule(subs, taskId, stepId, entry, { days, repeat, fromLast }) {
  const fam = seriesOf(taskId)
  return Object.fromEntries(Object.entries(subs || {}).map(([key, steps]) => seriesOf(key) !== fam || !steps?.[stepId] ? [key, steps]
    : [key, { ...steps, [stepId]: steps[stepId].map(c => {
      if (!c || (c.id !== entry.id && norm(c.text) !== norm(entry.text))) return c
      const { days: _d, repeat: _r, fromLast: _f, ...rest } = c
      return { ...rest, ...(days?.length ? { days } : {}), ...(repeat ? { repeat } : {}), ...(fromLast ? { fromLast } : {}) }
    }) }]))
}

// The ticks kept for everything inside these steps on `day`: checking a step
// checks what is inside it.
export function insideIds(subs, taskId, stepIds, day) {
  const inside = nestedFor(subs, taskId, day)
  return [...stepIds].flatMap(sid => (inside[sid] || []).map(c => `${taskId}~${sid}/${c.id}`))
}
