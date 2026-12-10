// src/components/ScreenDay.jsx
// ─────────────────────────────────────────────────────────────
// What your phone was used for, shown quietly.
//
//   <ScreenDay>       one line under the place line on a day:
//                       📱 2h 10m on your phone · Crunchyroll 1h 12m, Claude 31m   ▾
//                     opening it shows the day as a 24-hour strip, one colour
//                     per app, and the apps by time. Nothing at all on a day
//                     with no data.
//   <ScreenInsights>  the Informatics page's "Phone" view: the same over a
//                     range of days.
//
// The data is lib/usage.js (app opens and closes the phone reports itself).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import { sessionsOnDay, daySummary, appColor, isVideoApp } from '../lib/usage.js'
import { shiftDay } from '../lib/sleep.js'

const hm = (mins) => (mins < 60 ? `${mins}m` : mins % 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${Math.floor(mins / 60)}h`)
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

// The day as one bar, midnight to midnight; a block of colour wherever an app was open.
export function DayStrip({ sessions, dateKey, height = 14 }) {
  const { rows, dayStart, dayEnd } = sessionsOnDay(sessions, dateKey)
  const span = dayEnd - dayStart
  return (
    <div data-testid="screen-strip" aria-hidden="true">
      <div style={{ position: 'relative', height, borderRadius: 6, background: 'color-mix(in srgb, var(--border) 55%, transparent)', overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <span key={i} title={`${r.app} ${clock(r.s)}–${clock(r.e)}`} style={{
            position: 'absolute', top: 0, bottom: 0, left: `${((r.s - dayStart) / span) * 100}%`,
            width: `max(2px, ${((r.e - r.s) / span) * 100}%)`, background: appColor(r.app), opacity: .9,
          }} />
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: 'var(--muted)', marginTop: 2, letterSpacing: .3 }}>
        <span>12a</span><span>6a</span><span>noon</span><span>6p</span><span>12a</span>
      </div>
    </div>
  )
}

export function AppRows({ apps, max = 8 }) {
  const [all, setAll] = useState(false)
  const top = Math.max(1, ...apps.map(a => a.mins))
  const rows = all ? apps : apps.slice(0, max)
  return (
    <>
      {rows.map(a => (
        <div key={a.app} data-testid="screen-app" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '4px 0' }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: appColor(a.app), flexShrink: 0 }} />
          <span style={{ width: 104, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text)' }}>{a.app}</span>
          <span style={{ flex: 1, height: 5, borderRadius: 3, background: 'color-mix(in srgb, var(--border) 55%, transparent)', overflow: 'hidden' }}>
            <span style={{ display: 'block', height: '100%', width: `${Math.max(3, (a.mins / top) * 100)}%`, background: appColor(a.app), borderRadius: 3 }} />
          </span>
          <span style={{ width: 86, flexShrink: 0, textAlign: 'right', color: 'var(--muted)', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{a.mins ? hm(a.mins) : '<1m'} · {a.opens}×</span>
        </div>
      ))}
      {apps.length > max && <button type="button" onClick={() => setAll(v => !v)} style={{ border: 'none', background: 'none', padding: '4px 0 0', color: 'var(--muted)', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer' }}>{all ? 'Show fewer' : `All ${apps.length} apps`}</button>}
    </>
  )
}

export default function ScreenDay({ sessions = [], dateKey }) {
  const [open, setOpen] = useState(false)
  const day = daySummary(sessions, dateKey)
  if (!day) return null
  const lead = day.apps.filter(a => a.app !== 'Phone' && a.mins > 0).slice(0, 2).map(a => `${a.app} ${hm(a.mins)}`).join(', ')
  return (
    <section data-testid="screen-day" style={{ margin: '0 0 12px', padding: open ? '11px 14px 13px' : '9px 14px', borderRadius: 16, background: 'var(--card, white)', border: '1px solid var(--border)', fontFamily: 'DM Sans,sans-serif' }}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} data-testid="screen-line"
        style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 8, padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
        <span aria-hidden="true" style={{ flexShrink: 0, display: 'inline-flex' }}><InlineIcon id="phoneIphone" size={13} /></span>
        <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 13.5 }}>
          <b style={{ fontWeight: 650, color: 'var(--text)' }}>{hm(day.mins)} on your phone</b>
          {lead && <span style={{ color: 'var(--muted)', fontSize: 12.5 }}> · {lead}</span>}
        </span>
        <span style={{ fontSize: 10, color: 'var(--muted)', flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>▾</span>
      </button>
      {open && (
        <div style={{ marginTop: 11 }}>
          <DayStrip sessions={sessions} dateKey={dateKey} />
          <div style={{ fontSize: 11.5, color: 'var(--muted)', margin: '8px 0 6px', lineHeight: 1.45 }}>
            {day.opens} open{day.opens === 1 ? '' : 's'} · {clock(day.firstMs)} to {clock(day.lastMs)}
            {day.videoMins > 0 ? ` · ${hm(day.videoMins)} of video` : ''}
            {day.nightMins > 0 ? ` · ${hm(day.nightMins)} between midnight and 5 AM` : ''}
          </div>
          <AppRows apps={day.apps} />
        </div>
      )}
    </section>
  )
}

// ── Informatics: a range of days ───────────────────────────────
export function ScreenInsights({ sessions = [], from, to, phrase = '' }) {
  const keys = []
  for (let k = from, i = 0; k <= to && i < 400; k = shiftDay(k, 1), i++) keys.push(k)
  const days = keys.map(k => ({ key: k, d: daySummary(sessions, k) })).filter(x => x.d)
  if (!days.length) {
    return (
      <section className="in-card in-empty" data-testid="screen-empty">
        <p>No phone use recorded {phrase}. It comes from the app automations on your phone, and Bloom keeps about two weeks of it.</p>
      </section>
    )
  }
  const total = days.reduce((a, x) => a + x.d.mins, 0)
  const video = days.reduce((a, x) => a + x.d.videoMins, 0)
  const night = days.reduce((a, x) => a + x.d.nightMins, 0)
  const by = new Map()
  for (const x of days) for (const a of x.d.apps) { const r = by.get(a.app) || { app: a.app, mins: 0, opens: 0 }; r.mins += a.mins; r.opens += a.opens; by.set(a.app, r) }
  const apps = [...by.values()].sort((a, b) => b.mins - a.mins || b.opens - a.opens)
  const maxDay = Math.max(1, ...days.map(x => x.d.mins))
  const tile = (label, value, sub) => (
    <div className="in-tile" style={{ cursor: 'default' }}>
      <span className="in-tile-label">{label}</span>
      <span className="in-tile-value"><span className="in-tile-num">{value}</span></span>
      {sub && <span className="in-tile-sub">{sub}</span>}
    </div>
  )
  return (
    <div data-testid="screen-insights" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12 }}>
      <div className="in-tiles">
        {tile('On your phone', hm(total), `${hm(Math.round(total / days.length))} a day over ${days.length} day${days.length === 1 ? '' : 's'}`)}
        {tile('Video', hm(video), total ? `${Math.round((video / total) * 100)}% of it` : '')}
        {tile('After midnight', hm(night), 'between midnight and 5 AM')}
        {tile('Most used', apps[0]?.app || '—', apps[0] ? hm(apps[0].mins) : '')}
      </div>
      <section className="in-card">
        <div className="in-card-head"><h3 className="in-card-title">Apps</h3><span className="in-card-meta">{apps.length} app{apps.length === 1 ? '' : 's'}</span></div>
        <AppRows apps={apps} max={10} />
      </section>
      <section className="in-card">
        <div className="in-card-head"><h3 className="in-card-title">Day by day</h3><span className="in-card-meta">when in the day, and how much</span></div>
        {[...days].reverse().map(x => (
          <div key={x.key} data-testid="screen-dayrow" style={{ padding: '7px 0', borderTop: '1px solid color-mix(in srgb, var(--border) 60%, transparent)' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 12.5, marginBottom: 4 }}>
              <span style={{ width: 84, flexShrink: 0, color: 'var(--text)', fontWeight: 600 }}>{new Date(x.key + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
              <span style={{ flex: 1, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {x.d.apps.filter(a => a.mins > 0).slice(0, 2).map(a => `${a.app} ${hm(a.mins)}`).join(', ')}
                {x.d.nightMins > 0 ? ` · ${hm(x.d.nightMins)} after midnight` : ''}
              </span>
              <span style={{ flexShrink: 0, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{hm(x.d.mins)}</span>
            </div>
            <DayStrip sessions={sessions} dateKey={x.key} height={9} />
          </div>
        ))}
        <div className="in-card-foot" style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>
          Time is counted from when an app opens to when it closes. A show playing under another app counts once toward the total.{apps.some(a => isVideoApp(a.app)) ? '' : ' No video apps yet.'}
        </div>
      </section>
    </div>
  )
}
