// src/lib/coinJar.js
// The coin jar at the bottom of Today. Vivian (2026-12-26): a finished task "can be
// added to a coin jar at the bottom of the page that adds up tasks, weighted by
// importance to the user, to buy the end of the day medal", and the medal "can be
// different precious metals or other fantastical things". The jar only decides what
// the medal's rim is made of; its symbol and its day's color stay as they are
// (lib/goodnight.js). Pure: tests/coinJar.test.mjs.

// What a medal can be made of, cheapest first. `at` is the share of a usual day of hers.
export const STUFFS = [
  { id: 'copper', name: 'Copper', at: .12 }, { id: 'silver', name: 'Silver', at: .3 }, { id: 'gold', name: 'Gold', at: .5 },
  { id: 'rosegold', name: 'Rose gold', at: .68 }, { id: 'platinum', name: 'Platinum', at: .85 }, { id: 'opal', name: 'Opal', at: 1 },
  { id: 'moonstone', name: 'Moonstone', at: 1.2 }, { id: 'meteorite', name: 'Meteorite', at: 1.45 }, { id: 'aurora', name: 'Aurora', at: 1.75 }, { id: 'stardust', name: 'Stardust', at: 2.1 },
]
export const stuffRank = (id) => STUFFS.findIndex(s => s.id === id)
export const stuffName = (id) => STUFFS[stuffRank(id)]?.name || ''

// Vivian (2026-12-27): the glowing medals "are for like special or productive days". So
// that look is for a day everything planned got done, or one well over her usual: this and up.
export const GRAND = 'moonstone'
export const isGrand = (id) => stuffRank(id) >= stuffRank(GRAND)

export const worthKey = (title) => String(title || '').toLowerCase().replace(/\s+/g, ' ').trim()
// How much a finished task counts, 1 to 5: what she said, if she did (tap the coin).
// Otherwise from what Bloom knows: meds, a set time or a person or a place, one of
// her goals (the first one most), and how long it takes.
export function worthOf(t, { hers = {}, goal = () => -1 } = {}) {
  const said = Number(hers?.[worthKey(t.title)])
  if (said >= 1 && said <= 5) return Math.round(said)
  const mins = Number.isFinite(t.startMs) && Number.isFinite(t.endMs) ? (t.endMs - t.startMs) / 60000 : 0
  const at = goal(t)   // where it comes in her own order of goals, 0 first
  return Math.min(5, 1 + (t.dose ? 2 : 0) + (t.stays ? 1 : 0) + (at === 0 ? 2 : at > 0 ? 1 : 0) + (mins >= 45 ? 1 : 0) + (mins >= 120 ? 1 : 0))
}

// The day's coins: only what she ticked. A time block is a frame, and a tick the
// clock made is Bloom's guess, so neither is a coin (the same as the day's recap).
export function coinsFrom(tasks, how) {
  const seen = new Set(), out = []
  for (const t of tasks || []) {
    if (!t?.done || t.assumed || t.block || t.canceled || seen.has(t.id)) continue
    seen.add(t.id); out.push({ id: String(t.id), title: t.title || 'Task', worth: worthOf(t, how) })
  }
  return out
}
export const totalOf = (coins) => coins.reduce((n, c) => n + c.worth, 0)

// Her usual day, from the days that had any coins. Too few days to know: a plain guess.
export function usualTotal(totals) {
  const xs = (totals || []).filter(n => n > 0).sort((a, b) => a - b)
  if (xs.length < 4) return 12
  const m = xs.length >> 1
  return Math.max(6, xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2)
}
// Each material's price in coins today, always rising.
export function pricesFor(usual) {
  let last = 0
  return STUFFS.map(s => ({ ...s, price: (last = Math.max(last + 1, Math.round(s.at * usual))) }))
}
// → { coins, total, can: [ids she can buy, best last], best, next: { id, name, needs } | null }
export function jarOf(coins, usual) {
  const total = totalOf(coins), prices = pricesFor(usual), can = prices.filter(p => p.price <= total).map(p => p.id), up = prices.find(p => p.price > total)
  return { coins, total, can, best: can.at(-1) || null, next: up ? { id: up.id, name: up.name, needs: up.price - total } : null }
}
