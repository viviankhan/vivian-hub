// src/lib/kept.js
// Long lists that only grow: check-ins and web visits. This device keeps what it
// has read and asks only for what's new. Before, every return to Bloom read two
// weeks of check-ins from the start, twice, which was most of what the server did.
//
// Once a day it is all read again, so a row deleted or corrected elsewhere
// doesn't stay here.
import { readTable } from './paging.js'
import { cacheRead, cacheWrite } from './offline.js'
import { currentStorageUser } from './storage.js'

const WHOLE_EVERY = 24 * 3600 * 1000
const held = new Map()   // key → { rows, whole }; the same list object while nothing changed

//   name          what the copy is called
//   key           columns, unique all together
//   at, since     the time column, and how far back the list goes (ISO). `to` ends it.
//   only(q)          leaves out rows that aren't wanted at all
//   newer(q, rows)   narrows the question to what `rows` might not have
// → { rows, status, total, error, requests }, like readTable. Cut short, the rows
// are still everything this device has.
export async function readKept(supabase, table, { name = table, columns, order, key, at, since, to = null, newer, only = (q) => q }) {
  const user = currentStorageUser(), copyKey = `${user || ''}:kept:${name}`
  const range = (q) => only(to ? q.gte(at, since).lt(at, to) : q.gte(at, since))
  const idOf = (r) => JSON.stringify(key.map(k => r[k]))
  const from = Date.parse(since), until = to ? Date.parse(to) : Infinity
  const inRange = (r) => { const t = Date.parse(r[at]); return t >= from && t < until }

  let copy = held.get(copyKey) || await cacheRead(copyKey)
  const age = copy ? Date.now() - copy.whole : Infinity
  // One that doesn't reach back far enough can't be added to.
  const usable = !!copy?.rows?.length && copy.since <= from
  const topUp = usable && age >= 0 && age < WHOLE_EVERY
  const r = await readTable(supabase, table, { columns, order, where: topUp ? (q) => newer(range(q), copy.rows) : range })
  if (!usable) copy = null
  if (r.status !== 'complete' && !copy) return r

  let rows = r.rows
  if (topUp || r.status !== 'complete') {
    const kept = copy.rows.every(inRange) ? copy.rows : copy.rows.filter(inRange)
    const was = new Map(kept.map(x => [idOf(x), x]))
    const fresh = r.rows.filter(x => JSON.stringify(was.get(idOf(x))) !== JSON.stringify(x))
    if (!fresh.length) rows = kept
    else {
      for (const x of fresh) was.set(idOf(x), x)
      const less = (a, b) => { for (const c of order) { if (a[c] !== b[c]) return a[c] < b[c] ? -1 : 1 } return 0 }
      rows = [...was.values()].sort(less)
    }
  }
  if (r.status === 'complete' && currentStorageUser() === user) {
    const next = { rows, whole: topUp ? copy.whole : Date.now(), since: from }
    held.set(copyKey, next)
    if (!topUp || rows !== copy.rows) cacheWrite(copyKey, next).catch(() => {})
  }
  return { ...r, rows, total: r.status === 'complete' ? rows.length : r.total }
}
