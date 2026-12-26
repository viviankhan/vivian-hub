// The ring on the Focus page, as lengths of time. Vivian (2026-12-26): "sub
// segments are beneath and when they are completed, they fuse and commit to the
// bigger segment piece", and that piece "expands or shrinks to accommodate the
// extra or less time it took". So a step's piece is as long as what is done in
// it really took, plus what is still planned. The drawing is FocusRing.jsx.
//
// Pure. tests/focusRing.test.mjs.
import { subKey, timeOn } from './stepTimer.js'

// list: [{ id, done, subs: [{ id, done }] }]   shares: { [step or step/sub]: planned ms }
//   → [{ id, done, now, len, fill, subs: [{ id, now, len, fill }] }]   the subs still open, each in ms
export function ringPieces(list, sess, shares, clock) {
  const took = (key, plan) => sess.done[key] > 0 ? sess.done[key] : plan
  const isDone = (key, x) => x.done || sess.done[key] != null
  // Nothing gets too thin to see, however quick it was.
  const least = 0.02 * list.reduce((sum, s) => sum + (shares[s.id] || 0), 0)
  return list.map(s => {
    const plan = shares[s.id] || 0
    if (isDone(s.id, s)) { const len = Math.max(least, took(s.id, plan)); return { id: s.id, done: true, now: false, len, fill: len, subs: [] } }
    const now = !!sess.cur && sess.cur.split('/')[0] === s.id
    if (!s.subs.length) { const used = timeOn(sess, s.id, clock); return { id: s.id, done: false, now, len: Math.max(least, plan, used), fill: used, subs: [] } }
    const each = s.subs.map(c => ({ c, key: subKey(s.id, c.id) }))
    const open = each.filter(({ c, key }) => !isDone(key, c)).map(({ c, key }) => {
      const used = timeOn(sess, key, clock)
      return { id: c.id, now: sess.cur === key, len: Math.max(least / 2, shares[key] || 0, used), fill: used }
    })
    const fused = each.filter(({ c, key }) => isDone(key, c)).reduce((sum, { key }) => sum + Math.max(least / 2, took(key, shares[key] || 0)), 0)
    // Time on the step itself, outside anything in it.
    const fill = fused + timeOn(sess, s.id, clock)
    // Everything in it is done but the step isn't ticked: it still has a piece.
    const len = Math.max(least, fill + open.reduce((sum, c) => sum + c.len, 0), open.length === s.subs.length ? plan : 0)
    return { id: s.id, done: false, now, len, fill, subs: open }
  })
}

// Where each piece goes, as fractions of the way round. A step's open subs sit
// under the part of it that isn't filled yet.
//   → { [step or step/sub]: { a, b, f } }   from a to b, filled to f
export function placePieces(pieces, gap = 0.006) {
  const total = pieces.reduce((sum, p) => sum + p.len, 0) || 1
  const g = pieces.length > 1 ? gap / 2 : 0, out = {}
  let at = 0
  for (const p of pieces) {
    const a = at / total + g, b = (at + p.len) / total - g, k = (b - a) / p.len
    out[p.id] = { a, b, f: a + p.fill * k }
    let from = out[p.id].f
    const left = b - from, need = p.subs.reduce((sum, c) => sum + c.len, 0) || 1
    for (const c of p.subs) {
      const to = from + left * c.len / need, h = p.subs.length > 1 ? Math.min(0.002, (to - from) / 8) : 0
      out[subKey(p.id, c.id)] = { a: from + h, b: to - h, f: from + h + (to - from - 2 * h) * Math.min(1, c.fill / c.len) }
      from = to
    }
    at += p.len
  }
  return out
}
