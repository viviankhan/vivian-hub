// src/lib/travelList.js
// ─────────────────────────────────────────────────────────────
// The list under the map on Insights → Places: which order, and what a search finds.
//
//   SORTS                                   the orders, in pairs, each with its opposite
//                                           (`places` is its name for places, if different)
//   listed(rows, { sort, find, from }) →    [{ row, rank }], rank being its place in
//                                           that order before the search
//
// Rows are lib/travels.js's places or routes. How far a place is, is how far it is
// from `from` (Home); how far a route is, is how far apart its two ends are.
// Pure: tests/travelList.test.mjs.
// ─────────────────────────────────────────────────────────────
import { metres } from './travels.js'

export const SORTS = [
  { id: 'most', label: 'Most traveled', places: 'Most visited' }, { id: 'least', label: 'Least traveled', places: 'Least visited' },
  { id: 'recent', label: 'Most recent' }, { id: 'oldest', label: 'Least recent' },
  { id: 'far', label: 'Furthest' }, { id: 'near', label: 'Shortest', places: 'Nearest' },
]
// What an order goes by: 'n' trips or visits, 'last' when, 'far' distance.
export const sortedBy = (sort) => ({ most: 'n', least: 'n', recent: 'last', oldest: 'last', far: 'far', near: 'far' })[sort] || 'n'
const DOWN = new Set(['most', 'recent', 'far'])

export const farOf = (r, from) => (r.a ? r.far : from ? metres(r, from) : 0)
const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase()
const namesOf = (r) => plain((r.a ? [r.a, r.b] : [r]).map(p => p.name || 'Unnamed spot').join(' '))

export function listed(rows, { sort = 'most', find = '', from = null } = {}) {
  const by = sortedBy(sort), value = (r) => (by === 'far' ? farOf(r, from) : by === 'last' ? r.last : r.n ?? r.visits), way = DOWN.has(sort) ? -1 : 1
  const words = plain(find).split(/\s+/).filter(Boolean)
  return [...rows].sort((a, b) => way * (value(a) - value(b)) || b.mins - a.mins)
    .map((row, i) => ({ row, rank: i + 1 }))
    .filter(({ row }) => { const names = namesOf(row); return words.every(w => names.includes(w)) })
}
