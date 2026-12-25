// src/components/GoalsView.jsx
// ─────────────────────────────────────────────────────────────
// Insights → Goals. Where your recorded time went against your goals, the
// Claude and ChatGPT sittings Bloom recorded without being told, and one
// change to try for each thing that stands out. The working-out lives in
// lib/aiTime.js and lib/compass.js; this file loads what they need and lays
// it out. The goals list at the bottom is yours to change.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from 'react'
import { aiSessions, nameSessions, aiEntries } from '../lib/aiTime.js'
import { goalsOf, matchGoal, rankTime, advice, hrs, TOOLS_WEIGHT, FLOOR, STEP } from '../lib/compass.js'
import { fetchDuetActivity, fetchDuetProjects } from '../lib/duetActivity.js'
import { readCompass, setCompass } from '../lib/storage.js'
import { workPlacesOf, workStays, workEntries } from '../lib/workHours.js'

const startOf = (key) => new Date(key + 'T00:00:00').getTime()
const endOf = (key) => startOf(key) + 86400000 - 1
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const dayLabel = (ms) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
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

export default function GoalsView({ entries = [], from, to, phrase = '', appUse = [], webRows = [], commitments = [], timeLogs = [], recurringTasks = [], placeStops = [], Log = null }) {
  const [blob, setBlob] = useState(undefined)          // undefined while loading, false when they couldn't be read
  const [duet, setDuet] = useState([])
  const [projects, setProjects] = useState({})
  const [open, setOpen] = useState(null)
  const [editing, setEditing] = useState(false)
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
  const tips = useMemo(() => advice({ rank, goals, sittings, now, phrase, from: fromMs, to: toMs }), [rank, goals, sittings, phrase, fromMs, toMs])   // eslint-disable-line react-hooks/exhaustive-deps
  const maxScore = Math.max(1, ...rank.rows.map(r => r.mins))
  const aiTotal = shown.reduce((a, x) => a + x.mins, 0)
  const rankOf = (id) => goals.findIndex(g => g.id === id) + 1

  return (
    <>
      <section className="in-card gl-tips">
        <div className="in-card-head"><h3 className="serif">What to try</h3></div>
        {tips.length === 0
          ? <p className="gl-quiet">Nothing stands out {phrase}.</p>
          : tips.map(t => (
            <div key={t.id} className="gl-tip">
              <p className="gl-said">{t.said}</p>
              <p className="gl-try"><b>Try:</b> {t.tryThis}</p>
            </div>
          ))}
      </section>

      <section className="in-card">
        <div className="in-card-head">
          <h3 className="serif">Against your goals</h3>
          <span className="in-card-meta">{hrs(rank.totalMins)} recorded</span>
        </div>
        {rank.totalMins === 0 ? <p className="gl-quiet">No time recorded {phrase}.</p> : (
          <div className="in-rows">
            {rank.rows.filter(r => r.mins > 0 || r.kind === 'goal').map(r => {
              const isOpen = open === r.id
              const meta = r.kind === 'goal' ? `goal ${rankOf(r.id)}${goals.find(g => g.id === r.id)?.atWork ? (workPlaces.length ? ` · ${hrs(workMins)} at work` : ' · no work place set') : ''}` : r.kind === 'tools' ? 'tools' : ''
              return (
                <div key={r.id}>
                  <button type="button" className="in-row tappable" onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen} disabled={!r.n}>
                    <div className="in-row-top wrap">
                      <span className="in-row-name wrap">{r.name}</span>
                      {meta && <span className="in-row-meta">{meta}</span>}
                      <span className="in-row-val">{r.mins ? hrs(r.mins) : '—'}</span>
                      {r.n > 0 && <span className={`in-chevron ${isOpen ? 'open' : ''}`} aria-hidden="true">›</span>}
                    </div>
                    <div className="in-bar" aria-hidden="true">
                      <div className="in-bar-fill" style={{ width: `${Math.max(r.mins ? 2 : 0, (r.mins / maxScore) * 100)}%`, background: r.kind === 'goal' ? 'var(--forest)' : r.kind === 'tools' ? '#C6A15B' : 'var(--border)' }} />
                    </div>
                  </button>
                  {isOpen && Log && <div className="in-row-detail"><Log entries={[...r.entries].sort((a, b) => String(b.date).localeCompare(String(a.date)))} /></div>}
                </div>
              )
            })}
          </div>
        )}
        <div className="in-card-foot">
          Goals used, most important first: {goals.map((g, i) => `${i + 1}. ${g.name}`).join(' · ')}.
          {' '}Rows are ordered by minutes × the goal's weight: goal 1 weighs 1, each goal down the list {STEP} less (never under {FLOOR}), Bloom and DUET building {TOOLS_WEIGHT}, time that matches no goal nothing.
          {' '}A session matches a goal by its DUET project, then by the words in its title and notes, then by its label.
          {workGoal && (workPlaces.length
            ? <> Your hours at work count toward {workGoal.name}: the time your phone's check-ins had you at {workPlaces.map(p => p.name).join(' or ')}, where your Work block happens. Lab steps you ticked are part of those hours, not added on top, and Claude or ChatGPT time during them is not added again.</>
            : <> {workGoal.name} would count your hours at work once your Work block has a place with Start on arrival.</>)}
        </div>
      </section>

      <section className="in-card">
        <div className="in-card-head">
          <h3 className="serif">Time with Claude &amp; ChatGPT</h3>
          <span className="in-card-meta">{hrs(aiTotal)} · {shown.length} sitting{shown.length === 1 ? '' : 's'}</span>
        </div>
        {shown.length === 0 ? <p className="gl-quiet">None recorded {phrase}.</p> : (
          <div className="in-rank">
            {[...shown].reverse().slice(0, 30).map(x => (
              <div key={x.s} className="in-rank-row">
                <span className="in-rank-name">
                  {x.title}
                  <small>{dayLabel(x.s)} · {clock(x.s)}–{clock(x.e)} · {x.tools.join(' and ')} · {x.devices.join(', ')}{x.by === 'you' ? ' · named by you' : x.by === 'duet' ? ' · from DUET' : ''}</small>
                </span>
                <span className="in-rank-val">{hrs(x.mins)}</span>
              </div>
            ))}
          </div>
        )}
        <div className="in-card-foot">
          Recorded from the phone's opened and closed signals for the Claude and ChatGPT apps and the website log (NextDNS), so it needs nothing from you. Stretches under {12} minutes apart are one sitting. Where you had already named the time (“Duet Development”), only the minutes past your own block are added.
        </div>
      </section>

      <section className="in-card">
        <div className="in-card-head">
          <h3 className="serif">Your goals</h3>
          {/* Only once your saved list has been read, so an edit can never go over it. */}
          {(blob || blob === null) && <button type="button" className="in-link" onClick={() => setEditing(e => !e)}>{editing ? 'Done' : 'Change'}</button>}
        </div>
        {blob === false ? <p className="in-card-foot">Your goals didn’t load. Open this again to retry.</p> : !editing ? (
          <ol className="gl-goals">
            {goals.map(g => <li key={g.id}><b>{g.name}</b>{g.why ? <small>{g.why}</small> : null}</li>)}
          </ol>
        ) : (
          <GoalEditor goals={goals} onSave={saveGoals} />
        )}
        {blob === null && <div className="in-card-foot">This is a starting list. Change it to yours.</div>}
      </section>
    </>
  )
}

function GoalEditor({ goals, onSave }) {
  const move = (i, d) => { const next = [...goals]; const [g] = next.splice(i, 1); next.splice(i + d, 0, g); onSave(next) }
  const edit = (i, patch) => onSave(goals.map((g, j) => (j === i ? { ...g, ...patch } : g)))
  const remove = (i) => onSave(goals.filter((_, j) => j !== i))
  const add = () => onSave([...goals, { id: 'g-' + Date.now().toString(36), name: 'New goal', why: '', words: '', projects: [], cats: [] }])
  return (
    <div className="gl-edit">
      {goals.map((g, i) => (
        <div key={g.id} className="gl-edit-row">
          <div className="gl-edit-top">
            <span className="in-rank-n">{i + 1}</span>
            <input className="gl-input" value={g.name} aria-label="Goal" onChange={e => edit(i, { name: e.target.value })} />
            <button type="button" className="gl-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
            <button type="button" className="gl-btn" disabled={i === goals.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
            <button type="button" className="gl-btn" onClick={() => remove(i)} aria-label="Remove goal">✕</button>
          </div>
          <input className="gl-input gl-words" value={g.words} placeholder="Words that mean this goal, separated by commas" aria-label="Words for this goal" onChange={e => edit(i, { words: e.target.value })} />
        </div>
      ))}
      <div className="gl-edit-foot">
        <button type="button" className="in-link" onClick={add}>Add a goal</button>
      </div>
    </div>
  )
}
