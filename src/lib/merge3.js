// src/lib/merge3.js
// Putting two devices' edits together. Bloom keeps some things as one saved
// value (a map of task details, the list of task templates, the mind blob), so
// a device used to save its whole copy and undo whatever another device had
// changed in the meantime. Here a save says what this device changed, from
// `before` (what it showed) to `after` (what it now has), and that change is
// laid on top of `cloud` (what is saved now). Parts this device didn't touch
// keep the other device's version; parts both changed go to this device,
// because it is the newer edit.

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v)
// The same whatever order its fields are in: the account gives them back in an order of its own. Compared as text,
// what was saved looked like another device's change, so something taken out here came back (a photo dragged to
// another day was on both, 2026-12-28). A field with nothing in it is the same as no field.
const fields = v => Object.keys(v).filter(k => v[k] !== undefined).sort()
const plain = v => (Array.isArray(v) ? v.map(x => (x === undefined ? null : plain(x))) : isObj(v) ? Object.fromEntries(fields(v).map(k => [k, plain(v[k])])) : v)
const text = v => JSON.stringify(plain(v))
function same(a, b) {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (!isObj(a) || !isObj(b)) return JSON.stringify(a) === JSON.stringify(b)
  const ka = fields(a), kb = fields(b)
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && same(a[k], b[k]))
}
const hasId = v => isObj(v) && (typeof v.id === 'string' || typeof v.id === 'number')

export function merge3(before, after, cloud) {
  if (same(before, after)) return cloud      // this device didn't change it
  if (same(cloud, before)) return after      // nobody else did
  if (isObj(before) && isObj(after) && isObj(cloud)) {
    const out = {}
    for (const k of new Set([...Object.keys(cloud), ...Object.keys(after)])) {
      const v = merge3(before[k], after[k], cloud[k])
      if (v !== undefined) out[k] = v
    }
    // Taken out here: gone, unless the other device changed it after all.
    for (const k of Object.keys(before)) if (!(k in after) && k in out && same(cloud[k], before[k])) delete out[k]
    return out
  }
  if (Array.isArray(before) && Array.isArray(after) && Array.isArray(cloud)) {
    return [...before, ...after, ...cloud].every(hasId) ? mergeById(before, after, cloud) : mergeEntries(before, after, cloud)
  }
  if (before === undefined && after !== undefined && cloud === undefined) return after
  if (after === undefined) return same(cloud, before) ? undefined : cloud
  return after
}

// Lists of things with ids (task templates): kept in the saved order, each
// changed one in its place, new ones added at the end, removed ones dropped.
function mergeById(before, after, cloud) {
  const was = new Map(before.map(x => [x.id, x]))
  const now = new Map(after.map(x => [x.id, x]))
  const out = []
  const seen = new Set()
  for (const x of cloud) {
    seen.add(x.id)
    const v = merge3(was.get(x.id), now.get(x.id), x)
    if (v !== undefined) out.push(v)
  }
  for (const x of after) if (!seen.has(x.id) && !was.has(x.id)) out.push(x)
  return out
}

// Other lists (meals, song feelings): whole entries added or taken out.
function mergeEntries(before, after, cloud) {
  const was = new Set(before.map(text))
  const now = new Set(after.map(text))
  const removed = new Set([...was].filter(k => !now.has(k)))
  const out = cloud.filter(x => !removed.has(text(x)))
  const have = new Set(out.map(text))
  for (const x of after) if (!was.has(text(x)) && !have.has(text(x))) { out.push(x); have.add(text(x)) }
  return out
}
