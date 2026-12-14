// src/components/McatReport.jsx
// ─────────────────────────────────────────────────────────────
// The MCAT tab: where Vivian stands against her MCAT plan.
//
// Bloom does not compute any of this. The MCAT engine (a Claude scheduled task
// that keeps her MCAT 528 Tracker sheet) writes a summary into kv_store under
// the key `mcat_progress` every night and every early morning. This screen only
// reads that summary and shows it. If the summary is missing or old, it says so
// instead of guessing.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { dbGet } from '../lib/storage.js'
import { mcatSnapshot } from '../lib/mcatSnapshot.js'

const KEY = 'mcat_progress'

const STATUS_CLS = { DONE: 'is-done', OVERDUE: 'is-overdue', 'in progress': 'is-active', upcoming: 'is-upcoming' }

function fmtDate(s) {
  if (typeof s !== 'string' || !s) return ''
  const d = new Date(s.length === 10 ? s + 'T12:00:00' : s)
  if (isNaN(d)) return s
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function fmtUpdated(s) {
  const d = new Date(s)
  if (isNaN(d)) return s || ''
  return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

// Links in the reading cells are plain text with URLs inside; turn each URL into a link.
function Linky({ text }) {
  if (!text) return null
  const parts = String(text).split(/(https?:\/\/[^\s;]+)/g)
  return parts.map((p, i) => /^https?:\/\//.test(p)
    ? <a key={i} href={p} target="_blank" rel="noreferrer">{p.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}</a>
    : <span key={i}>{p}</span>)
}

export default function McatReport() {
  const [data, setData] = useState(undefined)   // undefined = loading, null = none yet
  const [err, setErr] = useState('')
  const [refresh, setRefresh] = useState(0)
  const refetch = () => { setErr(''); setData(undefined); setRefresh(n=>n+1) }
  const refreshButton = <button type="button" className="screen-guard-btn" onClick={refetch}>Refresh report</button>

  useEffect(() => {
    let live = true
    dbGet(KEY)
      .then(v => { if (live) setData(v || null) })
      .catch(e => { if (live) setErr(e?.message || 'Could not load the MCAT report.') })
    return () => { live = false }
  }, [refresh])

  if (err) return <div className="mcat-page"><div className="card mcat-card" role="status">Couldn’t load the MCAT report. {refreshButton}</div></div>
  if (data === undefined) return <div className="mcat-page"><div className="card mcat-card" role="status">Loading…</div></div>
  const { state, mode, updated, counts } = mcatSnapshot(data)
  if (state === 'missing') return <div className="mcat-page"><div className="card mcat-card" role="status">
    No MCAT report yet. {refreshButton}
  </div></div>
  const isCurrent = state === 'current'
  const pct = counts ? Math.round((counts.done / counts.total) * 100) : 0
  const duePct = counts ? Math.round((counts.due / counts.total) * 100) : 0
  const tracker = typeof data.tracker === 'string' && /^https:\/\//i.test(data.tracker) ? data.tracker : null
  const next = data.next && typeof data.next.lesson === 'string' ? data.next : null
  const milestones = Array.isArray(data.milestones) ? data.milestones.filter(m=>typeof m?.name==='string') : []
  const gates = Array.isArray(data.gates) ? data.gates.filter(g=>typeof g?.name==='string') : []

  return (
    <div className="mcat-page">
      <div className="mcat-head">
        <h2>MCAT</h2>
        <span className="mcat-updated">{updated == null ? 'Update time unavailable' : `Updated ${fmtUpdated(updated)}`}</span>
      </div>

      <div className={`card mcat-card mcat-mode ${mode?.cls || ''}`} role="status">
        <div className="mcat-mode-label">{mode?.label || 'Current pacing unavailable'}</div>
        <div className="mcat-mode-text">{isCurrent
          ? (typeof data.mode_text === 'string' ? data.mode_text : '')
          : state === 'stale' ? 'This snapshot is from an earlier day. The figures below are historical.'
            : 'The tracker snapshot is missing a valid update time, pacing status, or lesson count.'}</div>
        {!isCurrent && refreshButton}
      </div>

      {counts && <div className="card mcat-card">
        <div className="mcat-row"><span>{isCurrent ? 'Lessons done' : 'Lessons done in last snapshot'}</span><b>{counts.done} of {counts.total}</b></div>
        <div className="mcat-bar" aria-label={`${pct}% done`}>
          <div className="mcat-bar-due" style={{ width: duePct + '%' }} />
          <div className="mcat-bar-done" style={{ width: pct + '%' }} />
        </div>
        <div className="mcat-row mcat-sub"><span>{isCurrent ? 'Planned by today' : 'Planned at that update'}: {counts.due}</span>{isCurrent && Number.isFinite(Number(data.buffer_days)) && data.buffer_days != null && <span>Buffer: {data.buffer_days} days</span>}</div>
        {isCurrent && <div className="mcat-row mcat-sub"><span>Content done by {fmtDate(data.content_deadline)}</span><span>Test: {data.test_target}</span></div>}
      </div>}

      {isCurrent && next && (
        <div className="card mcat-card">
          <div className="mcat-section">Next reading</div>
          <div className="mcat-next-title">{next.lesson}</div>
          <div className="mcat-sub">Planned for {fmtDate(next.planned)}</div>
          <div className="mcat-links"><Linky text={next.reading} /></div>
          {next.text && <div className="mcat-links"><Linky text={next.text} /></div>}
        </div>
      )}

      <div className="mcat-section">{isCurrent ? 'Milestones' : 'Milestones in last snapshot'}</div>
      <div className="mcat-list">
        {milestones.map(m => (
          <div key={m.name} className="card mcat-card mcat-ms">
            <div className="mcat-row">
              <b>{m.name.replace(/^\d+\.\s*/, '')}</b>
              <span className={`mcat-pill ${STATUS_CLS[m.status] || ''}`}>{m.status}</span>
            </div>
            <div className="mcat-row mcat-sub"><span>Due {fmtDate(m.due)}</span><span>{m.progress} lessons</span></div>
            <div className="mcat-goal">{m.goal}</div>
            {m.result && <div className="mcat-result">Result: {m.result}</div>}
          </div>
        ))}
      </div>

      <div className="mcat-section">{isCurrent ? 'Gates' : 'Gates in last snapshot'}</div>
      <div className="mcat-list">
        {gates.map(g => (
          <div key={g.name} className="card mcat-card mcat-ms">
            <div className="mcat-row"><b>{g.name}</b><span className="mcat-sub">{fmtDate(g.date)}</span></div>
            <div className="mcat-goal">{g.goal}</div>
            {g.result && <div className="mcat-result">Result: {g.result}</div>}
          </div>
        ))}
      </div>

      {tracker && <a className="mcat-tracker" href={tracker} target="_blank" rel="noreferrer">Open the MCAT Tracker</a>}
    </div>
  )
}
