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

const KEY = 'mcat_progress'

// How each day mode is labeled and coloured. The words describe the plan's
// arithmetic (lessons done against lessons planned so far), nothing more.
const MODES = {
  push:   { label: 'Push day',   cls: 'is-push' },
  behind: { label: 'Slightly behind', cls: 'is-behind' },
  on:     { label: 'On track',   cls: 'is-on' },
  flex:   { label: 'Flex day',   cls: 'is-flex' },
}

const STATUS_CLS = { DONE: 'is-done', OVERDUE: 'is-overdue', 'in progress': 'is-active', upcoming: 'is-upcoming' }

function fmtDate(s) {
  if (!s) return ''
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

  useEffect(() => {
    let live = true
    dbGet(KEY)
      .then(v => { if (live) setData(v || null) })
      .catch(e => { if (live) setErr(e?.message || 'Could not load the MCAT report.') })
    return () => { live = false }
  }, [])

  if (err) return <div className="mcat-page"><div className="card mcat-card">{err}</div></div>
  if (data === undefined) return <div className="mcat-page"><div className="card mcat-card">Loading…</div></div>
  if (!data) return (
    <div className="mcat-page"><div className="card mcat-card">
      No MCAT report yet. The tracker writes one every night.
    </div></div>
  )

  const mode = MODES[data.mode] || MODES.on
  const pct = data.total ? Math.round((data.done / data.total) * 100) : 0
  const duePct = data.total ? Math.round((data.due / data.total) * 100) : 0
  const ageH = (Date.now() - new Date(data.updated).getTime()) / 36e5

  return (
    <div className="mcat-page">
      <div className="mcat-head">
        <h2>MCAT</h2>
        <span className="mcat-updated">Updated {fmtUpdated(data.updated)}{ageH > 30 ? ' · over a day old' : ''}</span>
      </div>

      <div className={`card mcat-card mcat-mode ${mode.cls}`}>
        <div className="mcat-mode-label">{mode.label}</div>
        <div className="mcat-mode-text">{data.mode_text}</div>
      </div>

      <div className="card mcat-card">
        <div className="mcat-row"><span>Lessons done</span><b>{data.done} of {data.total}</b></div>
        <div className="mcat-bar" aria-label={`${pct}% done`}>
          <div className="mcat-bar-due" style={{ width: duePct + '%' }} />
          <div className="mcat-bar-done" style={{ width: pct + '%' }} />
        </div>
        <div className="mcat-row mcat-sub"><span>Planned by today: {data.due}</span><span>Buffer: {data.buffer_days} days</span></div>
        <div className="mcat-row mcat-sub"><span>Content done by {fmtDate(data.content_deadline)}</span><span>Test: {data.test_target}</span></div>
      </div>

      {data.next && (
        <div className="card mcat-card">
          <div className="mcat-section">Next reading</div>
          <div className="mcat-next-title">{data.next.lesson}</div>
          <div className="mcat-sub">Planned for {fmtDate(data.next.planned)}</div>
          <div className="mcat-links"><Linky text={data.next.reading} /></div>
          {data.next.text && <div className="mcat-links"><Linky text={data.next.text} /></div>}
        </div>
      )}

      <div className="mcat-section">Milestones</div>
      <div className="mcat-list">
        {(data.milestones || []).map(m => (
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

      <div className="mcat-section">Gates</div>
      <div className="mcat-list">
        {(data.gates || []).map(g => (
          <div key={g.name} className="card mcat-card mcat-ms">
            <div className="mcat-row"><b>{g.name}</b><span className="mcat-sub">{fmtDate(g.date)}</span></div>
            <div className="mcat-goal">{g.goal}</div>
            {g.result && <div className="mcat-result">Result: {g.result}</div>}
          </div>
        ))}
      </div>

      {data.tracker && <a className="mcat-tracker" href={data.tracker} target="_blank" rel="noreferrer">Open the MCAT Tracker</a>}
    </div>
  )
}
