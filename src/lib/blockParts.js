// src/lib/blockParts.js
// ─────────────────────────────────────────────────────────────
// Parts inside a time block (Vivian, Dec 17: add tasks from the day or Saved
// tasks to a block like Morning routine, in an order she sets).
//
// A block's parts are an ordered list. They sit back to back from the block's
// start, so moving the block moves them and changing the order changes their
// times. The block is as long as its parts together. A repeating block's parts
// come back every day it does. A part made from a task already on the day
// stands in for that task, so the task isn't shown twice; taking the part out
// brings the task back.
//
// One synced kv blob: { blocks: { [blockId]: [part, ...] } }
//   part: { id, text, durationMins, icon, color, cat, subtasks: [{id,text}], from }
//   from: the id of the task it was made from (null for a Saved task).
//
// The pure parts (layout, lookup, edits on a list) are tested in
// tests/blockParts.test.mjs; the store at the bottom saves them.
// ─────────────────────────────────────────────────────────────
import { dbGet, dbSet } from './storage.js'

export const PART_DEFAULT_MINS = 15
// What a part is called on the day, so a tick or a skip on it is its own.
export const partOccId = (blockId, partId) => `part~${blockId}~${partId}`
export const isPartOccId = (id) => typeof id === 'string' && id.startsWith('part~')
export function parsePartOccId(id) {
  if (!isPartOccId(id)) return null
  const rest = id.slice(5), i = rest.lastIndexOf('~')
  return i > 0 ? { blockId: rest.slice(0, i), partId: rest.slice(i + 1) } : null
}

const mins = (p) => (Number.isFinite(p?.durationMins) && p.durationMins > 0 ? Math.round(p.durationMins) : PART_DEFAULT_MINS)

// A one-day copy of a repeating block (occ-<series>-<date>) uses the series'
// parts unless it was given its own.
export function seriesOfBlock(blockId) {
  const m = /^occ-(.+)-\d{4}-\d{2}-\d{2}$/.exec(String(blockId || ''))
  return m ? m[1] : null
}
export function partsFor(state, blockId) {
  const blocks = state?.blocks || {}
  if (Array.isArray(blocks[blockId]) && blocks[blockId].length) return blocks[blockId]
  const series = seriesOfBlock(blockId)
  return series && Array.isArray(blocks[series]) ? blocks[series] : []
}

// Total length of the parts (minutes), or null when there are none.
export function partsLength(parts) {
  if (!Array.isArray(parts) || !parts.length) return null
  return parts.reduce((s, p) => s + mins(p), 0)
}

// [{ part, start, dur }] back to back from `startMins`, skipping any taken off
// this day (`skipped(part)` true). A skipped part leaves no gap.
export function layoutParts(parts, startMins, skipped = () => false) {
  const out = []
  let at = startMins
  for (const p of parts || []) {
    if (!p || skipped(p)) continue
    const dur = mins(p)
    out.push({ part: p, start: at, dur })
    at += dur
  }
  return out
}

// A part made from a task on the day or a Saved task.
export function partFromTask(task, { id = null } = {}) {
  const text = String(task?.text || task?.title || '').replace(/^~?\s*\d{1,2}:\d{2}\s*(AM|PM)?\s*[—–-]\s*/i, '').trim() || 'Part'
  const dur = Number(task?.durationMins ?? task?._dur)
  const subs = (Array.isArray(task?.subtasks) ? task.subtasks : [])
    .filter(s => s && String(s.text || '').trim())
    .map((s, i) => ({ id: s.id || `ps${i}-${Math.random().toString(36).slice(2, 6)}`, text: String(s.text).trim() }))
  return {
    id: id || ('p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)),
    text,
    durationMins: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : PART_DEFAULT_MINS,
    icon: task?.icon || null,
    color: task?.color || null,
    cat: task?.cat || task?.tag || null,
    subtasks: subs,
    from: task?.fromId ?? null,
  }
}

// Edits on one block's list. Each returns a new list.
export function addPartTo(list, part) { return [...(list || []), part] }
export function removePartFrom(list, partId) { return (list || []).filter(p => p.id !== partId) }
export function movePartIn(list, partId, dir) {
  const l = [...(list || [])]
  const i = l.findIndex(p => p.id === partId), j = i + (dir < 0 ? -1 : 1)
  if (i < 0 || j < 0 || j >= l.length) return l
  ;[l[i], l[j]] = [l[j], l[i]]
  return l
}
export function setPartMins(list, partId, m) {
  const v = Math.max(1, Math.min(600, Math.round(Number(m) || 0)))
  return (list || []).map(p => p.id === partId ? { ...p, durationMins: v } : p)
}

// ── The synced store ─────────────────────────────────────────
export const BLOCK_PARTS_EVENT = 'bloom-block-parts'
const KEY = 'block_parts'
let state = null
let loading = null
const emit = () => { try { window.dispatchEvent(new Event(BLOCK_PARTS_EVENT)) } catch {} }
const clean = (v) => ({ blocks: v?.blocks && typeof v.blocks === 'object' ? v.blocks : {} })

export async function loadBlockParts({ fresh = false } = {}) {
  if (state && !fresh) return state
  if (!loading) loading = dbGet(KEY).then(v => { state = clean(v); emit(); return state })
    .catch(() => (state = state || clean(null))).finally(() => { loading = null })
  return loading
}
export function blockPartsSnapshot() { return state || clean(null) }

// One queue, so two quick edits can't each read the old list and lose one.
let chain = Promise.resolve()
function mutate(fn) {
  const run = chain.then(async () => {
    const cur = await loadBlockParts({ fresh: true })
    const next = fn(cur)
    state = next
    emit()
    await dbSet(KEY, next)
    return next
  })
  chain = run.catch(() => {})
  return run
}
// Change one block's list. A one-day copy of a repeating block edits the series'
// list, so the change comes back with the block (what Vivian asked for).
export function editBlockParts(blockId, fn) {
  return mutate(cur => {
    const target = (cur.blocks[blockId]?.length || !seriesOfBlock(blockId)) ? blockId : seriesOfBlock(blockId)
    const list = fn(Array.isArray(cur.blocks[target]) ? cur.blocks[target] : [])
    const blocks = { ...cur.blocks }
    if (list.length) blocks[target] = list
    else delete blocks[target]
    return { blocks }
  })
}
