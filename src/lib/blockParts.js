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
// The pure parts (layout, lookup, edits on a list) are in blockPartsPure.js,
// tested in tests/blockParts.test.mjs; this file adds the store that saves them.
// ─────────────────────────────────────────────────────────────
import { dbGet, dbSet } from './storage.js'
import { BLOCK_PARTS_UI_ENABLED, partsFor, seriesOfBlock } from './blockPartsPure.js'

export * from './blockPartsPure.js'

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
export function visibleBlockParts(state, blockId) { return BLOCK_PARTS_UI_ENABLED ? partsFor(state, blockId) : [] }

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
  if (!BLOCK_PARTS_UI_ENABLED) return Promise.reject(new Error('Block parts are temporarily unavailable.'))
  return mutate(cur => {
    const target = (cur.blocks[blockId]?.length || !seriesOfBlock(blockId)) ? blockId : seriesOfBlock(blockId)
    const list = fn(Array.isArray(cur.blocks[target]) ? cur.blocks[target] : [])
    const blocks = { ...cur.blocks }
    if (list.length) blocks[target] = list
    else delete blocks[target]
    return { blocks }
  })
}
