// So Insights has something to show at once, and doesn't work it out again when
// nothing has changed.
//
//   makeKeeper()(input)   the same result back when no record changed. When only
//                         today changed, the patterns are kept and the rest is new.
//   keepLast / readLast   today's findings saved on this device, for the first
//                         moment after opening. Only the same day's, for the same
//                         account, and never one you've put away since.
import { findings } from './findings.js'
import { missing, EVIDENCE } from '../coverage.js'

export function makeKeeper() {
  const memo = {}; let was = null, out = null
  return (given) => {
    // `now` only matters for what's over by now, so a quarter of an hour is close enough.
    const input = { ...given, missing: given.missing ?? missing(EVIDENCE) }, { data = {}, now, putAway, ...rest } = input, parts = { ...rest, ...Object.fromEntries(Object.entries(data).map(([k, v]) => ['data.' + k, v])), now: Math.floor((now ?? Date.now()) / 900000), putAway }
    const keys = Object.keys(parts), same = was && keys.length === Object.keys(was).length && keys.every(k => was[k] === parts[k])
    if (!same) { out = findings(input, memo); was = parts }
    return out
  }
}

const KEY = 'bloom_insights_last', V = 1
const store = () => { try { return globalThis.localStorage } catch { return null } }
export function keepLast(r, { account, today, at = Date.now(), box = store() }) {
  if (!account || !box || r.held) return   // nothing from a history that was cut short
  const part = (l) => l.slice(0, 12)
  try { box.setItem(KEY, JSON.stringify({ v: V, account, today, at, body: part(r.body), mind: part(r.mind), goals: part(r.goals), across: part(r.across) })) } catch {}   // full or blocked: it's only a head start
}
export function readLast({ account, today, putAway = () => false, box = store() }) {
  if (!account || !box) return null
  try {
    const s = JSON.parse(box.getItem(KEY) || 'null')
    if (!s || s.v !== V || s.account !== account || s.today !== today) { if (s) box.removeItem(KEY); return null }
    const left = (l) => (l || []).filter(f => !putAway(f.id))
    return { at: s.at, today, body: left(s.body), mind: left(s.mind), goals: left(s.goals), across: left(s.across), saved: true }
  } catch { return null }
}
