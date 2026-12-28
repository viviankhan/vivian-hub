// src/lib/coinJar.js
// The coin jar at the bottom of Today. Vivian (2026-12-26): a finished task "can be
// added to a coin jar at the bottom of the page that adds up tasks, weighted by
// importance to the user, to buy the end of the day medal", and the medal "can be
// different precious metals or other fantastical things". The jar only decides what
// the medal's rim is made of; its symbol and its day's color stay as they are
// (lib/goodnight.js). Pure: tests/coinJar.test.mjs.

import { isPlainMeal, tokens } from './predictLabel.js'

// The five coins, for a task that counts 1 to 5, each with its light, middle and dark.
// The jar draws them (components/jarScene.js) and tapping one offers all five (Ground.jsx).
export const COINS = [
  { name: 'Copper', tones: ['#ffd9bd', '#d98d5f', '#8a4a28'] }, { name: 'Silver', tones: ['#ffffff', '#bcc5d2', '#6f7a8a'] }, { name: 'Gold', tones: ['#fff3b8', '#e8b83a', '#97690a'] },
  { name: 'Rose gold', tones: ['#ffe6de', '#e59c8c', '#9b5347'] }, { name: 'Opal', tones: ['#ffffff', '#cfe3f5', '#8d86c4'] },
]
export const OPAL = ['#ffc4dc', '#ffe9b0', '#c2f5d8', '#b7dcff', '#d9c4ff', '#ffc4dc']   // the colors in an opal's face

// What a medal can be made of, cheapest first. `at` is the share of a usual day of hers.
export const STUFFS = [
  { id: 'copper', name: 'Copper', at: .12 }, { id: 'silver', name: 'Silver', at: .3 }, { id: 'gold', name: 'Gold', at: .5 },
  { id: 'rosegold', name: 'Rose gold', at: .68 }, { id: 'platinum', name: 'Platinum', at: .85 }, { id: 'opal', name: 'Opal', at: 1 },
  { id: 'moonstone', name: 'Moonstone', at: 1.2 }, { id: 'meteorite', name: 'Meteorite', at: 1.45 }, { id: 'aurora', name: 'Aurora', at: 1.75 }, { id: 'stardust', name: 'Stardust', at: 2.1 },
]
// Vivian (2026-12-28): "the medals should have some currency attributed to them so the
// user can tell which medals are worth more". A usual day of hers is 100, whatever the
// month, so two medals can always be compared. What it's called is only said here:
// "Life, something to describe that. Soul, perhaps." (2026-12-28)
export const CURRENCY = 'soul'
export const valueOf = (id) => Math.round((STUFFS.find(s => s.id === id)?.at || 0) * 100)
export const saysWorth = (n) => `${n.toLocaleString('en-US')} ${CURRENCY}`
export const stuffRank = (id) => STUFFS.findIndex(s => s.id === id)
export const stuffName = (id) => STUFFS[stuffRank(id)]?.name || ''

// Vivian (2026-12-27): the glowing medals "are for like special or productive days". So
// that look is for a day everything planned got done, or one well over her usual: this and up.
export const GRAND = 'moonstone'
export const isGrand = (id) => stuffRank(id) >= stuffRank(GRAND)

export const worthKey = (title) => String(title || '').toLowerCase().replace(/\s+/g, ' ').trim()
// What she said about things like this one. Vivian (2026-12-28), of the coins she picks:
// "It better be remembering these selections and applying them to similar events."
// Most of the same words, or one plain meal and another, is alike. Failing that, a word in
// common and the same goal ("MCAT study" and "Khan Academy MCAT Prep"). The closest
// ones count, and when they differ, the middle of them. null when nothing is like it.
export function likeHers(title, hers, goal = () => -1) {
  const mine = tokens(title), meal = isPlainMeal(title)
  let top = 0, near = [], kin = []
  for (const [name, said] of Object.entries(hers || {})) {
    const n = Number(said); if (!(n >= 1 && n <= 5)) continue
    const its = tokens(name), both = its.filter(w => mine.includes(w)).length
    const alike = both ? 2 * both / (its.length + mine.length) : meal && isPlainMeal(name) ? .6 : 0
    if (alike > .5) { if (alike > top) { top = alike; near = [] } if (alike === top) near.push(n) }
    else if (both) kin.push([name, n])
  }
  if (!near.length && kin.length) { const g = goal({ title }); if (g >= 0) near = kin.filter(([name]) => goal({ title: name }) === g).map(([, n]) => n) }
  return near.length ? Math.round(near.reduce((a, b) => a + b, 0) / near.length) : null
}
// How much a finished task counts, 1 to 5: what she said, if she did (tap the coin),
// about it or else about something like it.
// Otherwise from what Bloom knows: meds, a set time or a person or a place, one of
// her goals (the first one most), and how long it takes.
export function worthOf(t, { hers = {}, goal = () => -1 } = {}) {
  const said = Number(hers?.[worthKey(t.title)])
  if (said >= 1 && said <= 5) return Math.round(said)
  const like = likeHers(t.title, hers, goal)
  if (like) return like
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
