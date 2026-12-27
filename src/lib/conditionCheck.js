// src/lib/conditionCheck.js
// ─────────────────────────────────────────────────────────────
// When the blob thinks of a physical condition that's still going: its thought
// has the condition's own icon, and a tap opens its 1 to 10. Slid to zero, it's
// over. Vivian (2026-12-27): "Bloom should check in on a physical condition
// that's a status effect every couple of hours", then "Couple of hours or
// longer, it should be smart about those check ins".
//
// So two hours is the soonest, and what's known about it says how much longer:
//   • how long it usually lasts for her: the first check is about halfway there
//   • the same answer again: twice as long until the next. A real change: back to two
//   • strong is never left past four hours, and nearly gone is asked about soon
//   • closed with ×: twice as long
//   • going for days: once a day
//   • it ran through the night: once she's been up a little while
//   • in the middle of something fixed, like a class: after it
//
// An answer anywhere (the mood sheet, its mark on the timeline) counts here.
// Pure: tests/conditionCheck.test.mjs.
// ─────────────────────────────────────────────────────────────
import { clampIntensity, isOnce, patchEpisode } from './wellness.js'

const MIN = 60000, HOUR = 3600000
export const CHECK = { least: 2 * HOUR, first: 8 * HOUR, strong: 4 * HOUR, most: 24 * HOUR, days: 3, up: 30 * MIN, same: 10 * MIN, left: 16 * HOUR, seen: 3 }

const at = (v) => Date.parse(v)
// Every strength said so far, with when. The one it was logged with is the first.
const said = (ep) => (ep.ratings?.length ? ep.ratings : ep.intensity ? [{ at: ep.start, n: ep.intensity }] : [])
const lastHeard = (ep) => Math.max(at(ep.start), at(ep.checkedAt) || 0)

// How long it usually lasts, from the times it had an end. One past 16 hours was probably left on.
export function usualLength(episodes, effectId) {
  const all = (episodes || []).filter(e => e.effectId === effectId && e.end && !isOnce(e)).map(e => at(e.end) - at(e.start)).filter(ms => ms > 0 && ms < CHECK.left).sort((a, b) => a - b)
  return all.length < CHECK.seen ? null : all[Math.floor(all.length / 2)]
}

// How long to leave it before asking, from when it was last heard about.
export function gapFor(ep, episodes, now) {
  const all = said(ep), last = all.at(-1)?.n ?? null, answers = ep.checks || 0
  let gap = CHECK.least
  if (!answers) gap = Math.min(CHECK.first, Math.max(gap, (usualLength(episodes, ep.effectId) || 0) / 2))
  else if (last == null || last > 2) {
    let steady = 0
    for (let i = all.length - 1; i > 0 && steady < answers && Math.abs(all[i].n - all[i - 1].n) <= 1; i--) steady++
    gap *= 2 ** (last == null ? answers : steady)
  }
  if (now - at(ep.start) > CHECK.days * CHECK.most) gap = CHECK.most
  else if (last >= 7) gap = Math.min(gap, CHECK.strong)
  return Math.min(CHECK.most, gap * 2 ** (ep.skips || 0))
}

//   wokeAt: when she got up today (ms), or null    busyUntil: the end of something fixed she's in, or null
// → { ep, fx } for the one waiting longest, or null
export function dueCheck({ episodes = [], effects = [], now, wokeAt = null, busyUntil = null }) {
  if (busyUntil && busyUntil > now) return null
  const by = new Map(effects.map(f => [f.id, f])), due = []
  for (const ep of episodes) {
    const fx = by.get(ep?.effectId), heard = ep && !ep.end ? lastHeard(ep) : NaN
    if (!fx || fx.kind === 'mental' || !Number.isFinite(heard)) continue
    const overnight = wokeAt && !ep.skips && heard < wokeAt - CHECK.least ? wokeAt + CHECK.up : Infinity
    const when = Math.max(Math.min(heard + gapFor(ep, episodes, now), overnight), wokeAt && heard < wokeAt ? wokeAt + CHECK.up : 0)
    if (when <= now) due.push({ ep, fx, when })
  }
  return due.sort((a, b) => a.when - b.when)[0] || null
}

// A strength said now. While it's going, each one is kept, so how it changed isn't
// lost; two within ten minutes are one. On one that's over it's a correction.
// `null` is "still going", with no number.
export function rateEpisode(episodes, epId, n, now = Date.now()) {
  const ep = (episodes || []).find(e => e.id === epId), v = clampIntensity(n)
  if (!ep) return episodes
  if (ep.end) return patchEpisode(episodes, epId, { intensity: v, ...(ep.ratings?.length && v ? { ratings: [...ep.ratings.slice(0, -1), { ...ep.ratings.at(-1), n: v }] } : {}) })
  const again = now - lastHeard(ep) < CHECK.same, stamp = new Date(now).toISOString()
  const before = said(ep).filter(r => now - at(r.at) >= CHECK.same)
  return patchEpisode(episodes, epId, { checkedAt: stamp, skips: 0, checks: again ? ep.checks || 0 : (ep.checks || 0) + 1,
    ...(v ? { intensity: v, ratings: [...before, { at: stamp, n: v }] } : {}) })
}
// × on the question: not now, and longer until the next.
export const skipCheck = (episodes, epId, now = Date.now()) => patchEpisode(episodes, epId, { checkedAt: new Date(now).toISOString(), skips: ((episodes || []).find(e => e.id === epId)?.skips || 0) + 1 })
