// src/lib/firstUp.js
// The day's first task, for the last page of good morning. Vivian (2026-12-26):
// "The campfire should be what I see when I first open bloom, then the morning
// sequence, then the first block/task of the day should be my 'start now?' And
// then enter focus mode for that."
//
// Today works out what's next (the same task Do this now points to) and puts it
// here; good morning shows it (components/Daybreak.jsx), and Start hands it back
// to Today, which starts it and opens Focus.
import { useSyncExternalStore } from 'react'

export const SOON_MINS = 90

// Worth asking "Start now?" about: its time has come or is near. Something with a
// set time (a meeting) isn't started early.
export function firstUpFrom(item, nowMins) {
  if (!item || !Number.isFinite(item.start) || item.start - nowMins > (item.fixed ? 5 : SOON_MINS)) return null
  return { key: item.key, title: item.title, icon: item.icon || '', color: item.color || null }
}

let first = null, start = null
const subs = new Set()
export function publishFirstUp(next, onStart) {
  start = onStart || null
  if (JSON.stringify(next) === JSON.stringify(first)) return
  first = next; subs.forEach(f => f())
}
export const startFirstUp = (key) => start?.(key)
export const useFirstUp = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => first)
