// Your recorded time against your goals for a stretch of days: what you
// finished or logged, Claude and ChatGPT sittings, and hours at work. Insights →
// Goals and the Goals blob both read it here, so they always give the same
// number. The working-out is in compass.js, aiTime.js and workHours.js.
import { useEffect, useMemo, useState } from 'react'
import { aiSessions, nameSessions, aiEntries } from './aiTime.js'
import { goalsOf, matchGoal, rankTime } from './compass.js'
import { fetchDuetActivity, fetchDuetProjects } from './duetActivity.js'
import { readCompass, setCompass } from './storage.js'
import { workPlacesOf, workStays, workEntries } from './workHours.js'

const startOf = (key) => new Date(key + 'T00:00:00').getTime()
const endOf = (key) => startOf(key) + 86400000 - 1
const hhmm = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null }

// Blocks you named yourself, with their times: tasks you finished that had a
// time and a length, and app time you named when Bloom asked.
function namedBlocks(commitments, timeLogs) {
  const out = []
  for (const c of commitments || []) {
    if (!c || !c.done || c.block || !c.date || !(c.durationMins > 0)) continue
    const m = hhmm(c.time)
    if (m == null) continue
    const s = startOf(c.date) + m * 60000
    out.push({ title: (c.text || '').trim(), s, e: s + c.durationMins * 60000 })
  }
  for (const t of timeLogs || []) {
    if (t && Number.isFinite(t.startMs) && Number.isFinite(t.endMs)) out.push({ title: t.what || t.title || '', s: t.startMs, e: t.endMs })
  }
  return out
}

export function useGoalTime({ entries = [], from, to, appUse = [], webRows = [], commitments = [], timeLogs = [], recurringTasks = [], placeStops = [] }) {
  const [blob, setBlob] = useState(undefined)          // undefined while loading, false when they couldn't be read
  const [duet, setDuet] = useState([])
  const [projects, setProjects] = useState({})
  useEffect(() => {
    let alive = true
    readCompass().then(v => { if (alive) setBlob(v) }).catch(() => { if (alive) setBlob(false) })
    fetchDuetActivity(45).then(v => { if (alive) setDuet(v) }).catch(() => {})
    fetchDuetProjects().then(v => { if (alive) setProjects(v) }).catch(() => {})
    return () => { alive = false }
  }, [])
  const goals = useMemo(() => goalsOf(blob), [blob])
  const saveGoals = (list) => { const next = { ...(blob || {}), goals: list, at: Date.now() }; setBlob(next); setCompass(next).catch(() => {}) }

  const now = Date.now()
  // Your hours at work, from the check-ins at the place your Work block
  // happens, toward the goal marked as the work-day one (lib/workHours.js).
  const workGoal = goals.find(g => g.atWork) || null
  const workPlaces = useMemo(() => workPlacesOf(recurringTasks), [recurringTasks])
  const stays = useMemo(() => workStays(placeStops, workPlaces, { now }), [placeStops, workPlaces])   // eslint-disable-line react-hooks/exhaustive-deps
  const sittings = useMemo(() => nameSessions(
    aiSessions({ appUse, webRows, now }),
    { named: namedBlocks(commitments, timeLogs), duet, projects, nameable: (t) => !!matchGoal({ title: t }, goals), counted: workGoal ? stays : [] },
  ), [appUse, webRows, commitments, timeLogs, duet, projects, goals, stays, workGoal])   // eslint-disable-line react-hooks/exhaustive-deps
  const fromMs = startOf(from), toMs = endOf(to)
  const shown = sittings.filter(x => x.s >= fromMs && x.s <= toMs)
  const extra = useMemo(() => aiEntries(sittings).filter(e => e.date >= from && e.date <= to), [sittings, from, to])
  const work = useMemo(() => {
    if (!workGoal) return []
    // Minutes each day already counted toward that goal (lab steps you
    // ticked, time you logged), so the work hours only add the rest.
    const already = {}
    for (const e of entries) if (e && e.date && matchGoal(e, goals) === workGoal.id) already[e.date] = (already[e.date] || 0) + (Number(e.mins) || 0)
    return workEntries(stays.filter(x => x.date >= from && x.date <= to), { already, title: `Hours at ${workPlaces[0]?.name || 'work'}`, goal: workGoal.id })
  }, [workGoal, entries, goals, stays, workPlaces, from, to])
  const workMins = stays.filter(x => x.date >= from && x.date <= to).reduce((a, x) => a + x.mins, 0)
  const rank = useMemo(() => rankTime([...entries, ...extra, ...work], goals), [entries, extra, work, goals])
  // Whether these goals are this person's own list, not the one Bloom starts from.
  const mine = !!blob?.goals?.length
  // Whether they could be read: until then nothing is said about them.
  const known = blob !== undefined && blob !== false
  return { goals, blob, known, saveGoals, mine, workGoal, sittings, shown, rank, workPlaces, workMins, now, fromMs, toMs }
}
