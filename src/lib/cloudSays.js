// src/lib/cloudSays.js
// Tap a cloud by the campfire and it says what was going on when you logged it.
// Vivian (2026-12-28): "Tapping the clouds should let me reflect on what was
// happening at that time with a short few words and Typography that represents the
// cloud's characterization."
//
//   cloudSays(pet, { checkins, date, tasks, sessions, places }) → [{ big, small }], newest first
//   voiceOf(pet)  → which lettering it speaks in (.say-… in styles/daybreak.css)
//
// Only what was recorded: what was on at that minute, else where you were, else the
// app you were in, else just its name. Her own words from then are not brought back up
// here (some of them she never wants to meet by surprise). Pure: tests/cloudSays.test.mjs.
import { moodMeta, emotionMeta } from './wellness.js'
import { nightOf } from './pets.js'

const MIN = 60000, SLEEP = /\b(sleep|bed ?time|goodnight|wind down)\b/i
const short = (s) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); if (t.length <= 30) return t; const cut = t.slice(0, 30); return cut.slice(0, Math.max(12, cut.lastIndexOf(' '))).replace(/[\s,:;–-]+$/, '') + '…' }
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const over = (list, ms, slack = 0) => (list || []).filter(x => Number.isFinite(x?.startMs) && x.startMs - slack <= ms && (x.endMs ?? x.startMs) + slack >= ms).sort((a, b) => b.startMs - a.startMs)[0]

export function wasOn(c, { tasks = [], sessions = [], places = [] } = {}) {
  const ms = Date.parse(c.ts); if (!Number.isFinite(ms)) return ''
  if (c.via === 'bedtime') return 'Bedtime'
  // A check-in that followed something you did says so itself. What Bloom asked is not what happened.
  if (c.via === 'event' && c.about) return short(c.about)
  const did = tasks.filter(t => t && !t.removed && !t.canceled && !t.notDone && !t.dose && t.title && !SLEEP.test(t.title) && (t.done || t.block))
  return short(over(did.filter(t => !t.block), ms, 10 * MIN)?.title || over(places, ms)?.name || over(sessions, ms, 2 * MIN)?.app || over(did, ms)?.title || '')
}
export function cloudSays(pet, { checkins = [], date, ...was } = {}) {
  const name = pet.kind === 'mood' ? moodMeta(pet.v).label : emotionMeta(pet.id)?.name || pet.name || ''
  const mine = checkins.filter(c => nightOf(c) === date && (pet.kind === 'mood' ? Math.max(1, Math.min(5, Math.round(c.moodFine ?? c.mood))) === pet.v : (c.emotions || []).includes(pet.id)))
  return mine.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)).map(c => { const on = wasOn(c, was), at = Date.parse(c.ts), when = Number.isFinite(at) ? clock(at) : ''; return { big: on || name, small: on ? [name, when].filter(Boolean).join(', ') : when } })
}
const VOICES = ['anxiety', 'excitement', 'regret', 'disgust', 'anger', 'sadness', 'hope', 'gratitude', 'overwhelm', 'loneliness', 'contentment', 'pride']
export const voiceOf = (pet) => (pet.kind !== 'mood' && VOICES.includes(pet.id) ? pet.id : `m${pet.v}`)
