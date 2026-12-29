// Folders for conditions and for feelings, in the blob's sheet (ConditionBubbles.jsx).
// Vivian (2026-12-27): "modeled like insights with bubbles that operate like
// folders and whose sizes relate to most commons vs least common", and "I
// should be able to add them my fucking self". So a folder is made and filled
// by hand. Its name is kept on each condition in it (`folder`), so one with
// nothing in it is gone, and what was logged is never touched.
//
//   loggedDays   on how many of the last 28 days each was logged, as Insights counts
//   feelingDays  the same for feelings, from the moods they were tagged on
//   suggestFor   what's already ticked when you've just named a new folder. Nothing moves until Done.
//   layOut       where each bubble goes, with none left out
// Pure: tests/fxFolders.test.mjs.
import { EFFECT_COLORS, dayKey, effectOnDay } from './wellness.js'
import { shiftKey } from './timeframe.js'
import { boxOf, pack, twoLines } from './scene.js'

const SPAN = 28
export const foldersOf = (list) => [...new Set(list.map(f => f.folder).filter(Boolean))]
export function loggedDays(list, episodes, today) {
  const keys = Array.from({ length: SPAN }, (_, i) => shiftKey(today, -i))
  return new Map(list.map(f => { const own = (episodes || []).filter(e => e.effectId === f.id); return [f.id, new Set(own.length ? keys.filter(k => effectOnDay(own, f.id, k)) : [])] }))
}
export function feelingDays(list, checkins, today) {
  const from = shiftKey(today, 1 - SPAN), days = new Map(list.map(f => [f.id, new Set()]))
  for (const c of checkins || []) {
    const key = c?.date || (c?.ts ? dayKey(new Date(c.ts)) : '')
    if (key >= from && key <= today) for (const id of c?.emotions || []) days.get(id)?.add(key)
  }
  return days
}
const count = (days, f) => days.get(f.id)?.size || 0
export const topOf = (list, days) => [...list].sort((a, b) => count(days, b) - count(days, a))[0]

const out = ({ folder, ...f }) => f
export const putIn = (list, ids, folder) => list.map(f => (!ids.includes(f.id) ? f : folder ? { ...f, folder } : out(f)))
export const fillFolder = (list, name, ids) => list.map(f => (ids.includes(f.id) ? { ...f, folder: name } : f.folder === name ? out(f) : f))
// Called the same as another one, the two become one. No name lets everything out.
export function renameFolder(list, from, to) {
  const same = to && foldersOf(list).find(n => n !== from && n.toLowerCase() === to.toLowerCase())
  return list.map(f => (f.folder !== from ? f : to ? { ...f, folder: same || to } : out(f)))
}

// [what a folder is called, what goes in it, what to call one made by dropping]
const KINDS = [
  [/\b(arthritis|ra|rheum\w*|joints?|aches?|pains?|muscles?|body|fibro\w*|eds|lupus)\b/i, /\b(ach(e|es|y|ing|in)|sore\w*|stiff\w*|pain\w*|joints?|elbows?|knees?|wrists?|fingers?|shoulders?|hips?|swollen|swelling|cramp\w*)\b/i, 'Aches'],
  [/\b(stomach|tummy|gut|digesti\w*|belly|food|ibs)\b/i, /\b(nause\w*|bloat\w*|hungry|stomach|gassy|constipat\w*|heartburn|full|queasy|reflux)\b/i, 'Stomach'],
  [/\b(energy|sleep|tired|rest)\b/i, /\b(fatigue\w*|sleepy|tired|exhausted|(well-?)?rested|energi[sz]ed|energetic|drained|wired)\b/i, 'Energy'],
  [/\b(head|heads|migraines?|neuro\w*)\b/i, /\b(migraine\w*|headache\w*|dizz\w*|brain fog|foggy|aura)\b/i, 'Head'],
  [/\b(mind|mental|mood|feelings?)\b/i, null],
]
// The same for feelings.
export const FEELING_KINDS = [
  [/\b(good|happy|light|bright|nice|positive|joy\w*|up|highs?)\b/i, /\b(excite\w*|hope\w*|grat\w*|content\w*|pride|proud|happy|happiness|joy\w*|calm|peace\w*|love\w*|determin\w*|relie\w*|confiden\w*)\b/i, 'Good'],
  [/\b(worr\w*|anxi\w*|fears?|stress\w*|nerv\w*|scared)\b/i, /\b(anxi\w*|dread\w*|overwhelm\w*|fear\w*|worr\w*|nerv\w*|stress\w*|panic\w*|insecur\w*|scared)\b/i, 'Worry'],
  [/\b(sad\w*|low|lows|down|blue|heavy)\b/i, /\b(sad\w*|lone\w*|regret\w*|disappoint\w*|weltschmerz|apath\w*|grie\w*|numb\w*|empty|emptiness|hopeless\w*|guilt\w*|shame\w*)\b/i, 'Sad'],
  [/\b(ang\w*|mad|rage)\b/i, /\b(anger|angry|frustrat\w*|disgust\w*|irritat\w*|annoy\w*|rage|resent\w*|jealous\w*)\b/i, 'Anger'],
]
export function suggestFor(name, list, kinds = KINDS) {
  const free = list.filter(f => !f.folder), kind = kinds.find(([called]) => called.test(name)); if (!kind) return []
  const fits = free.filter(f => (kind[1] ? kind[1].test(f.name) : f.kind === 'mental' || f.kind === 'both'))
  // The color most of them were given is a clue to the rest, unless it's the one a new
  // condition starts with, or the name already fits another kind. A feeling's color is often picked by chance.
  const elsewhere = f => kinds.some(k => k !== kind && k[1]?.test(f.name))
  const seen = {}; for (const f of fits) seen[f.color] = (seen[f.color] || 0) + 1
  const [color, n] = Object.entries(seen).sort((a, b) => b[1] - a[1])[0] || []
  return free.filter(f => fits.includes(f) || (kinds === KINDS && kind[1] && n >= 3 && color !== EFFECT_COLORS[3] && f.color === color && !elsewhere(f))).map(f => f.id)
}

// What to call a folder made by dropping one on another, until it's changed. Never the name of one that's there.
export function nameFor(two, taken, kinds = KINDS) {
  const base = kinds.find(k => k[1] && two.every(f => k[1].test(f.name)))?.[2] || 'Folder', used = taken.map(n => n.toLowerCase())
  for (let i = 1; ; i++) { const name = i > 1 ? `${base} ${i}` : base; if (!used.includes(name.toLowerCase())) return name }
}

// Folders and what's in none, as things to place. A folder's days are the days anything in it was logged.
export function bubblesOf(list, days, { flat = false, add = false } = {}) {
  const one = (f) => ({ id: f.id, fx: f, n: count(days, f), label: twoLines(f.name), wide: .84 })
  const all = flat ? list.map(one) : [
    ...foldersOf(list).map(name => { const own = list.filter(f => f.folder === name).sort((a, b) => count(days, b) - count(days, a)); return { id: 'folder:' + name, folder: name, list: own, n: new Set(own.flatMap(f => [...(days.get(f.id) || [])])).size, label: '', wide: 1, tall: 1, least: 86 } }),
    ...list.filter(f => !f.folder).map(one)]
  const top = Math.max(1, ...all.map(x => x.n))
  return [...all.map(x => ({ ...x, size: Math.max(.3, Math.sqrt(x.n / top)) })), ...(add ? [{ id: 'add', add: true, n: 0, label: '', wide: 1, tall: 1, size: .3, least: 48 }] : [])]
}
// Every one is on it, however tall that makes it.
export function layOut(items, w) {
  if (!items.length || w < 120) return { placed: [], h: 0 }
  const most = items.some(x => x.folder) ? w * .5 : w * .34
  // Starts with room to spare, so what's logged most can be plainly bigger.
  const room = items.reduce((a, x) => { const b = boxOf(x, x.least || 46); return a + (Math.max(46, b.w) + 4) * (Math.max(46, b.h) + 4) }, 0)
  for (let h = Math.max(items.length > 6 ? 330 : 150, Math.ceil(room / w / .62 / 30) * 30); h < 4000; h += 30) {
    const placed = pack(items, w, h, { most, least: 46, gap: 4, tap: 46, all: true }); if (placed.length === items.length) return { placed, h }
  }
  return { placed: [], h: 0 }
}

// Folders feelings were in before they were lost, for those in none now. `past` is
// earlier saved copies, newest first. What she has since grouped always wins, and an
// old folder she has remade under another name goes into that one.
export function foldersBack(now, past) {
  const cur = now?.folders || {}, was = {}
  for (const p of past || []) for (const [id, f] of Object.entries(p?.folders || {})) if (f && !was[id]) was[id] = f
  const goesTo = (f) => {
    const n = {}
    for (const id of Object.keys(was)) if (was[id] === f && cur[id]) n[cur[id]] = (n[cur[id]] || 0) + 1
    return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || f
  }
  const off = new Set(now?.hidden || [])
  return Object.fromEntries(Object.keys(was).filter(id => !cur[id] && !off.has(id)).map(id => [id, goesTo(was[id])]))
}
