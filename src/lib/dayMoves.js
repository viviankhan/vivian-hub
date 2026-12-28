// src/lib/dayMoves.js
// ─────────────────────────────────────────────────────────────
// The times you moved for one day ("push the morning an hour") used to live
// only on the device you moved them on, so the phone showed the shifted day
// and the computer still showed the plan, with Clock In back at 8:30. This
// keeps them in your account, and with them the tasks taken off that day
// (unchecked in the off-work card, or sent on to tomorrow by a shift), which
// were also stuck on one device: Take meds left one phone's evening and stayed
// on the other's.
//
//   day_moves (synced blob) = { 'YYYY-MM-DD': { shifts: { taskId: minutes }, removed: [taskId], at: ms } }
//
// Each device still reads its own localStorage copies (vivian_timeshift_<date>,
// vivian_deleted_<date>), exactly as before; this only carries them across.
// Whoever changed a day last wins for that day. A day saved before `removed`
// was carried has none, and leaves this device's list alone.
//
//   pullDayMoves()                      fetch, and overwrite any local day that is older
//   pushDayMoves(date, shifts, removed) record this device's change and upload it
//   mirroredShifts(date)       what was last pulled or pushed for a day
//   dayMovesPulled()           true once the first pull has finished (or failed)
// ─────────────────────────────────────────────────────────────
import { dbGetChanged, dbSet } from './storage.js'
import { prune, newerDays } from './dayMovesPure.js'

const MIRROR = 'bloom_day_moves'
export const DAY_MOVES_EVENT = 'bloom-day-moves'
let pulled = false

const readMirror = () => { try { const v = JSON.parse(localStorage.getItem(MIRROR) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
const writeMirror = (m) => { try { localStorage.setItem(MIRROR, JSON.stringify(m)) } catch {} }
const same = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {})
const sameList = (a, b) => JSON.stringify([...new Set(a || [])].sort()) === JSON.stringify([...new Set(b || [])].sort())
const announce = () => { try { window.dispatchEvent(new Event(DAY_MOVES_EVENT)); window.dispatchEvent(new Event('bloom-day-edits')) } catch {} }

export const dayMovesPulled = () => pulled
export function mirroredShifts(date) { return readMirror()[date]?.shifts || null }

// The cloud copy's stamp last read, so a pull every minute while Bloom is open
// (App.jsx) costs one small check, and the days are read only when it changed.
let seenAt = null
export async function pullDayMoves() {
  let changed = false
  try {
    const res = await dbGetChanged('day_moves', seenAt)
    if (res.status === 'changed') {
      seenAt = res.updatedAt
      const remote = res.value
      const mirror = readMirror()
      const take = newerDays(remote, mirror)
      for (const date of take) {
        mirror[date] = remote[date]
        try { localStorage.setItem('vivian_timeshift_' + date, JSON.stringify(remote[date].shifts || {})) } catch {}
        if (Array.isArray(remote[date].removed)) { try { localStorage.setItem('vivian_deleted_' + date, JSON.stringify(remote[date].removed)) } catch {} }
      }
      if (take.length) { writeMirror(prune(mirror)); changed = true }
    }
  } catch {}
  const first = !pulled
  pulled = true
  // Said when a day came in, and the first time, so the minute's pull doesn't
  // redraw a day that didn't change.
  if (changed || first) announce()
}

export function pushDayMoves(date, shifts, removed = []) {
  if (!date) return
  const mirror = readMirror()
  if (same(mirror[date]?.shifts, shifts) && sameList(mirror[date]?.removed, removed)) return
  // Nothing moved or taken off, and nothing recorded for the day: no need to say so.
  if (!mirror[date] && !Object.keys(shifts || {}).length && !(removed || []).length) return
  mirror[date] = { shifts: { ...(shifts || {}) }, removed: [...new Set(removed || [])], at: Date.now() }
  const next = prune(mirror)
  writeMirror(next)
  dbSet('day_moves', next).catch(() => {})
}
