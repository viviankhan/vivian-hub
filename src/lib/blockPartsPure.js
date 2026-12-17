// src/lib/blockPartsPure.js
// The pure half of lib/blockParts.js (parts inside a time block): ids, lookup,
// layout and edits on one block's list. Kept apart from the synced store so
// tests/blockParts.test.mjs can run them in plain Node.
export const PART_DEFAULT_MINS = 15

// Parts are on (Vivian asked for them, 2026-12-17). A part made from a fixed
// task or one already ticked doesn't move it: that task keeps its own time and
// the part is left out of the block. Today, Calendar and reminders all lay a
// day's parts out with dayParts() below, so they agree.
// tests/blockParts.browser.test.mjs checks this; don't switch parts off to
// fix a part bug, fix the bug.
export const BLOCK_PARTS_UI_ENABLED = true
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

// One day's parts, laid out the same way wherever they are shown.
//   hosts: the day's blocks, [{ id, start }] (start in minutes, moved for the day if it was)
//   anchored(taskId): true when the task a part was made from keeps its own
//     time (fixed, or already ticked); that part is left out and the task stays.
//   skipped(occId): true when this part was taken off this day.
// Gives { items: [{ id, blockId, part, start, dur }], hides: Set of the task
// ids that a part stands in for, which are not shown on their own that day,
// lens: { blockId: minutes } for blocks whose length comes from their parts }.
export function dayParts(state, hosts, { anchored = () => false, skipped = () => false } = {}) {
  const items = [], hides = new Set(), lens = {}
  if (!BLOCK_PARTS_UI_ENABLED) return { items, hides, lens }
  for (const b of hosts || []) {
    const parts = partsFor(state, b.id)
    if (!parts.length || !Number.isFinite(b.start)) continue
    const left = (p) => !!(p.from && anchored(p.from))
    for (const p of parts) if (p.from && !left(p)) hides.add(p.from)
    const laid = layoutParts(parts, b.start, p => left(p) || skipped(partOccId(b.id, p.id)))
    if (!laid.length) continue
    lens[b.id] = laid.reduce((n, x) => n + x.dur, 0)
    for (const x of laid) items.push({ id: partOccId(b.id, x.part.id), blockId: b.id, ...x })
  }
  return { items, hides, lens }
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

// A tick on a step inside a task is saved under "<task id>~<step id>". A part's
// own id has "~" in it too (part~<block>~<part>), so a part counts as a step
// only when something follows its part id.
export function isStepTickId(id) {
  const s = String(id ?? '')
  if (isPartOccId(s)) return s.split('~').length > 3
  return s.includes('~')
}

// The part a day id points at, or null.
export function partForOccId(state, id) {
  const ref = parsePartOccId(id)
  if (!ref) return null
  return partsFor(state, ref.blockId).find(p => p && p.id === ref.partId) || null
}
