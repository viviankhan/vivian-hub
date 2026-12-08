// src/lib/dayMoves.js
// ─────────────────────────────────────────────────────────────
// The times you moved for one day ("push the morning an hour") used to live
// only on the device you moved them on, so the phone showed the shifted day
// and the computer still showed the plan, with Clock In back at 8:30. This
// keeps them in your account:
//
//   day_moves (synced blob) = { 'YYYY-MM-DD': { shifts: { taskId: minutes }, at: ms } }
//
// Each device still reads its own localStorage copy (vivian_timeshift_<date>),
// exactly as before; this only carries that copy across. Whoever changed a
// day last wins for that day.
//
//   pullDayMoves()             fetch, and overwrite any local day that is older
//   pushDayMoves(date, shifts) record this device's change and upload it
//   mirroredShifts(date)       what was last pulled or pushed for a day
//   dayMovesPulled()           true once the first pull has finished (or failed)
// ─────────────────────────────────────────────────────────────
import { dbGet, dbSet } from './storage.js'
import { prune, newerDays } from './dayMovesPure.js'

const MIRROR = 'bloom_day_moves'
export const DAY_MOVES_EVENT = 'bloom-day-moves'
let pulled = false

const readMirror = () => { try { const v = JSON.parse(localStorage.getItem(MIRROR) || '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
const writeMirror = (m) => { try { localStorage.setItem(MIRROR, JSON.stringify(m)) } catch {} }
const same = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {})
const announce = () => { try { window.dispatchEvent(new Event(DAY_MOVES_EVENT)); window.dispatchEvent(new Event('bloom-day-edits')) } catch {} }

export const dayMovesPulled = () => pulled
export function mirroredShifts(date) { return readMirror()[date]?.shifts || null }

export async function pullDayMoves() {
  try {
    const remote = await dbGet('day_moves')
    const mirror = readMirror()
    const take = newerDays(remote, mirror)
    for (const date of take) {
      mirror[date] = remote[date]
      try { localStorage.setItem('vivian_timeshift_' + date, JSON.stringify(remote[date].shifts || {})) } catch {}
    }
    if (take.length) writeMirror(prune(mirror))
  } catch {}
  pulled = true
  announce()
}

export function pushDayMoves(date, shifts) {
  if (!date) return
  const mirror = readMirror()
  if (same(mirror[date]?.shifts, shifts)) return
  // Nothing moved and nothing recorded for the day: no need to say so.
  if (!mirror[date] && !Object.keys(shifts || {}).length) return
  mirror[date] = { shifts: { ...(shifts || {}) }, at: Date.now() }
  const next = prune(mirror)
  writeMirror(next)
  dbSet('day_moves', next).catch(() => {})
}
