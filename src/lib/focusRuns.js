// src/lib/focusRuns.js
// Keeping the pauses from Focus: synced, so they are on every device, past days
// included, and Insights can read them (lib/focusBreaks.js). What is going on right
// now stays on the device (`bloom_focus_pauses`, components/Today.jsx).
import { useEffect, useState } from 'react'
import { dbGet, dbMergeSet } from './storage.js'
import { mergeRun } from './focusBreaks.js'

const KEY = 'focus_breaks', EVENT = 'bloom-focus-runs'
const read = () => dbGet(KEY).then(v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {})

// One after another, so two in a row both stay.
let last = Promise.resolve()
export function saveFocusRun(key, rec) {
  const run = last.then(async () => {
    const all = await read(), next = mergeRun(all[key], rec)
    if (JSON.stringify(next) === JSON.stringify(all[key])) return
    const value = { ...all, [key]: next }
    try { window.dispatchEvent(new CustomEvent(EVENT, { detail: value })) } catch { /* no window */ }
    await dbMergeSet(KEY, value, all)
  })
  last = run.catch(() => {})
  return run
}

export function useFocusRuns() {
  const [runs, setRuns] = useState({})
  useEffect(() => {
    let live = true
    const on = (e) => { if (live) setRuns(e.detail) }
    window.addEventListener(EVENT, on)
    read().then(v => { if (live) setRuns(cur => ({ ...v, ...cur })) }).catch(() => {})
    return () => { live = false; window.removeEventListener(EVENT, on) }
  }, [])
  return runs
}
