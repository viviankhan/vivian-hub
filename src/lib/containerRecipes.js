// Components that come back each day a repeating block repeats.
//
// A block's day layout (containerParts.js) only covers one date. When the
// block itself repeats, the order of its components is also kept here, as a
// "recipe" for that block. On each later day the block is on, Bloom copies
// the recipe's tasks onto that day and saves the day's layout from them, so
// Today, Calendar and reminders all read the same thing they read for a day
// you arranged by hand. A day you already arranged, or cleared, keeps what you
// did; the recipe only fills a day that has nothing saved for that block.
import { packRunning, partLen } from './containerParts.js'

export const RECIPE_KEY = 'container-recipes:v1'

const DATE = /^\d{4}-\d{2}-\d{2}$/

// The id of a copied task: the same shape the "Saved tasks" picker uses, so a
// saved task added by hand today and the copy made from the recipe are the
// same task and never doubled.
export const recipeTaskId = (uid, date, partKey) =>
  'cp:' + (uid || 'local') + ':' + date + ':' + encodeURIComponent(partKey)

// A component's lasting key. A copied task keeps the key it was copied under;
// a task made for this day only is keyed by its own id.
export function partKeyOf(id) {
  if (typeof id !== 'string' || !id) return null
  const m = /^cp:[^:]*:\d{4}-\d{2}-\d{2}:(.+)$/.exec(id)
  if (m) { try { return decodeURIComponent(m[1]) } catch { return m[1] } }
  return 'copy:' + id
}

// A repeating task in the block is kept by reference: it's already on the days
// it repeats, so it is never copied.
const REC = 'rec:'
export const recurringPartKey = id => REC + id

// What the recipe keeps about each component: what's needed to make the task
// again on another day, with its checklist unticked.
export function recipePart(partKey, src) {
  const dur = Number(src?.durationMins ?? src?.dur)
  if (!partKey || !Number.isInteger(dur) || dur <= 0) return null
  return {
    key: partKey,
    text: src.text || src.title || 'Task',
    dur,
    ...(Number.isInteger(src.off) && src.off >= 0 ? { off: src.off } : {}),   // minutes after the block starts
    ...(src.cat != null ? { cat: src.cat } : {}),
    ...(Array.isArray(src.cats) ? { cats: src.cats } : {}),
    ...(src.color ? { color: src.color } : {}),
    ...(src.icon ? { icon: src.icon } : {}),
    ...(src.description ? { description: src.description } : {}),
    subtasks: (src.subtasks || []).filter(s => s && s.text).map(s => ({ text: s.text })),
  }
}

// Whether a block's later days would already look like this one.
export const sameRecipe = (a, b) => {
  const of = r => JSON.stringify((r?.parts || []).map(p => [p.key, p.dur, p.off ?? null]))
  return of(a) === of(b)
}

export function makeRecipe(from, parts) {
  const clean = (parts || []).filter(Boolean)
  if (!DATE.test(from || '') || !clean.length) return null
  return { from, parts: clean }
}

// Store the recipe for one block. An empty one stops the block's components
// coming back; days already arranged keep what they have.
export function withRecipe(recipes, hostId, recipe) {
  const next = { ...(recipes || {}) }
  if (recipe) next[hostId] = recipe
  else delete next[hostId]
  return next
}

// The task to add for one recipe component on `date`.
export function recipeCommitment(uid, date, part) {
  return {
    id: recipeTaskId(uid, date, part.key),
    text: part.text, date, time: null, durationMins: part.dur,
    cat: part.cat ?? part.cats?.[0] ?? null,
    ...(part.cats ? { cats: part.cats } : {}),
    ...(part.color ? { color: part.color } : {}),
    ...(part.icon ? { icon: part.icon } : {}),
    ...(part.description ? { description: part.description } : {}),
    subtasks: (part.subtasks || []).map((s, i) => ({ id: 'cp-step-' + i, text: s.text, done: false })),
    done: false,
  }
}

// One with a fixed time keeps it.
const fixedAt = (o, from) => {
  if (!o.fixed || !o.time) return {}
  const [h, m] = o.time.split(':').map(Number)
  return h * 60 + m >= from ? { at: h * 60 + m, fixed: true } : {}
}

// What to do for one repeating block on one day. Returns null when there is
// nothing to fill: no recipe yet, the block isn't on that day, or that day
// already has a layout for the block (one you made, or one you cleared).
//   hostStart   the block's start that day, in minutes (with any shift for the day)
//   dayEntry    containerPartRows[key].value.blocks[hostId], if any
//   existing    that day's tasks, by id
export function recipeFill({ uid, date, hostId, recipe, hostStart, hostLen = 0, dayEntry, existing = new Map(), repeats = new Map() }) {
  if (!recipe?.parts?.length || !DATE.test(date || '') || !DATE.test(recipe.from || '')) return null
  if (date < recipe.from) return null
  if (dayEntry) return null
  if (!Number.isInteger(hostStart)) return null
  const adds = []
  const rows = []
  // Each keeps the time you gave it in the block (Wind down at 10:00, not right
  // after the meds), unless a length changed since and two would now overlap.
  const offs = recipe.parts.map(p => { const o = p.key.startsWith(REC) ? repeats.get(p.key.slice(REC.length)) : null; return { off: p.off, end: p.off + (o ? partLen(o) : p.dur) } })
    .sort((a, b) => a.off - b.off)
  const spaced = offs.every((x, i) => Number.isInteger(x.off) && hostStart + x.end <= 1440 && (!i || offs[i - 1].end <= x.off))
  const placeOf = part => (spaced ? { at: hostStart + part.off } : {})
  for (const part of recipe.parts) {
    if (part.key.startsWith(REC)) {
      const o = repeats.get(part.key.slice(REC.length))
      if (!o) continue                 // not on this day
      if (o.done) return null          // you've taken this day in hand
      rows.push({ id: o.id, dur: partLen(o), baseTime: o.time ? o.time.slice(0, 5) : null, title: part.text, ...placeOf(part), ...fixedAt(o, hostStart) })
      continue
    }
    const c = recipeCommitment(uid, date, part)
    const have = existing.get(c.id)
    // A copy that's already there is used as it is; one you since changed or
    // ticked off means you've taken this day in hand, so Bloom leaves it.
    if (have && (have.done || have.time || Number(have.durationMins) !== part.dur || have.text !== c.text || (have.cat || '') !== (c.cat || ''))) return null
    if (!have) adds.push(c)
    rows.push({ id: c.id, dur: part.dur, baseTime: null, title: part.text, ...placeOf(part) })
  }
  if (!rows.length) return null
  // Recorded and fixed times are checked when the day is read, the same as
  // for a layout you saved by hand, so nothing else is passed in here.
  const { error, layout } = packRunning(hostStart, rows, [])
  if (error) return null
  delete layout.until
  return { adds, layout: { ...layout, auto: true, ...(hostLen > 0 ? { until: hostStart + hostLen } : {}) } }
}
