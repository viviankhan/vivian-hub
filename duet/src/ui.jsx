// Small shared pieces: status chips, times, agent health.
import React from 'react'

export function Chip({ value, kind }) {
  if (!value) return null
  return <span className={`chip chip-${kind || 'status'} chip-${String(value).replace(/[^a-z_]/gi, '')}`}>{label(value)}</span>
}

const LABELS = {
  not_set_up: 'not set up', set_up: 'set up', media_request: 'media request', media_asset: 'media',
  new: 'new', delivered: 'seen', done: 'done', failed: 'failed', held: 'held',
}
export function label(v) { return LABELS[v] || String(v).replace(/_/g, ' ') }

export function ago(ts) {
  if (!ts) return 'never'
  const s = (Date.now() - new Date(ts).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86400)} d ago`
}

export function when(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

// What an executive's last check-in says about it. Only uses what was recorded.
export function health(agent) {
  if (!agent) return { state: 'unknown', text: 'Not in DUET' }
  if (agent.setup_state === 'disconnected') return { state: 'blocked', text: 'Disconnected' }
  if (agent.setup_state === 'not_set_up' && !agent.last_checkin_at) return { state: 'queued', text: 'Not set up yet' }
  if (!agent.last_checkin_at) return { state: 'unverified', text: 'No check-in recorded yet' }
  if (agent.last_checkin_ok === false) return { state: 'blocked', text: `Last check-in failed, ${ago(agent.last_checkin_at)}` }
  const mins = (Date.now() - new Date(agent.last_checkin_at).getTime()) / 60000
  if (agent.expected_every_minutes && mins > agent.expected_every_minutes * 2) {
    return { state: 'paused', text: `Stale: last check-in ${ago(agent.last_checkin_at)}` }
  }
  return { state: 'completed', text: `Checked in ${ago(agent.last_checkin_at)}` }
}

export function Section({ title, right, children }) {
  return (
    <section className="section">
      {(title || right) && <div className="section-head"><h2>{title}</h2>{right}</div>}
      {children}
    </section>
  )
}

export function Empty({ children }) { return <p className="empty">{children}</p> }

export function List({ items }) {
  if (!items || !items.length) return <Empty>None recorded.</Empty>
  return <ul className="plain">{items.map((x, i) => <li key={i}>{typeof x === 'string' ? x : (x.label || x.title || JSON.stringify(x))}</li>)}</ul>
}
