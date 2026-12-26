// src/components/YouLandscape.jsx
// ─────────────────────────────────────────────────────────────
// The two pictures on Insights → You.
//
//   Stillwater   the painted water and hills at the top. Decoration only: it
//                shows nothing about you, and screen readers skip it.
//   LastDays     the last 28 days. Waves are the moods and energy you logged,
//                at the time you logged them; clouds are days you logged a
//                physical symptom; notes are days a genre was recorded. A day with nothing logged is left as a gap
//                in a wave and a small dot under the clouds. Every point is
//                also in the list underneath.
// ─────────────────────────────────────────────────────────────
import { rated, beside } from '../lib/ratingWords.js'
import { useId, useState } from 'react'
import { dayKey } from '../lib/study.js'

export function Stillwater() {
  const id = useId().replaceAll(':', '')
  return <svg className="you-landscape" viewBox="0 0 520 191" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id + 'sky'} x2=".8" y2="1"><stop stopColor="#f2d7ac" /><stop offset="1" stopColor="#faf0dd" /></linearGradient>
      <linearGradient id={id + 'water'} x2=".9" y2="1"><stop stopColor="#9fb6a3" /><stop offset="1" stopColor="#dbe5c9" /></linearGradient>
    </defs>
    <path fill={`url(#${id}sky)`} d="M0 0h520v149H0z" />
    <path fill="#fbecd4" d="M15 57C52 51 56 55 80 45c27-11 52-15 74-6 15 6 38 9 57 8-22 13-42 17-73 19-39 2-75-2-123-9Zm301 4c36-9 51-9 65-21 11-9 58-13 82 1 10 6 26 8 43 6-18 11-51 22-86 22-35 1-67-1-104-8Z" />
    <path fill="#849d88" d="M0 109C53 102 104 75 153 84c49 9 65 18 116 18 65 0 96-29 155-29 39 0 57 12 96 17v64H0Z" />
    <path fill="#bdc9ac" d="M0 112c64-21 132-18 205-2 76 17 109 11 173-2 51-11 93-12 142 1v49H0Z" />
    <path fill={`url(#${id}water)`} d="M0 120c72-7 130-2 210 11 80 13 157-12 222-12 36 0 62 6 88 11v61H0Z" />
    <path fill="none" stroke="#fbf2df" strokeWidth="2.5" strokeLinecap="round" d="M5 147c82-12 156 19 239 13 69-5 99-16 166-15m-247 29c79 13 145-7 219-10m58-27c26-2 49 3 71 9" opacity=".78" />
    <path fill="none" stroke="#557c6e" strokeWidth="1.1" strokeLinecap="round" d="M21 159c55-8 98 5 143 6m198-28c35-5 66-10 101-7m-72 46c44-5 76-6 111 1" opacity=".58" />
  </svg>
}

const W = 360, L = 26, R = 8, TOP = 12, H = 104
const short = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const when = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const one = (v) => String(Math.round(v * 10) / 10)

export function LastDays({ waves, strata, currents = null }) {
  const [near, setNear] = useState(null)
  const { from, to, days, mood, energy } = waves
  const x = (at) => L + (at - from) / (to - from) * (W - L - R), y = (v) => TOP + (5 - v) / 4 * H
  const noon = (k) => new Date(k + 'T12:00:00').getTime()
  // Each stretch is level where it meets a point, so the line never rises or
  // dips past what was logged.
  const path = (pts) => pts.map((p, i) => { if (!i) return `M${x(p.at)} ${y(p.v)}`; const q = pts[i - 1], m = (x(q.at) + x(p.at)) / 2; return `C${m} ${y(q.v)} ${m} ${y(p.v)} ${x(p.at)} ${y(p.v)}` }).join('')
  const all = [...mood.points.map(p => ({ ...p, name: 'Mood' })), ...energy.points.map(p => ({ ...p, name: 'Energy' }))]
  const music = currents?.rows || []
  if (!all.length && !strata.rows.length && !music.length) return <p className="you-quiet">No mood, energy, symptoms or music recorded in the last 28 days.</p>
  const find = (e) => {
    const b = e.currentTarget.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * W, py = (e.clientY - b.top) / b.width * W
    const best = all.map(p => ({ p, d: Math.abs(x(p.at) - px) + Math.abs(y(p.v) - py) / 3 })).sort((a, z) => a.d - z.d)[0]
    setNear(best && best.d < 30 ? best.p : null)
  }
  const line = (series, cls) => series.parts.map((pts, i) => <g key={i} className={cls}>{pts.length > 1 && <path d={path(pts)} />}{pts.map(p => <circle key={p.at} cx={x(p.at)} cy={y(p.v)} r={pts.length > 1 ? 2.4 : 3.4} />)}</g>)
  const ticks = [0, 7, 14, 21, 27].map(i => strata.keys[i]), bottom = TOP + H + 22
  const byDay = strata.keys.map(k => ({ k, m: mood.points.filter(p => dayKey(p.at) === k), e: energy.points.filter(p => dayKey(p.at) === k), s: strata.rows.filter(r => r.dates.includes(k)).map(r => r.name), g: music.filter(r => r.dates.includes(k)).map(r => r.name) })).filter(d => d.m.length || d.e.length || d.s.length || d.g.length).reverse()
  return (
    <section className="you-card" data-testid="you-days" aria-labelledby="you-days-title">
      <h3 id="you-days-title">Your last {days} days, as logged</h3>
      {all.length > 0 && <>
        <div className="you-legend"><span><i className="mood" />Mood</span>{energy.points.length > 0 && <span><i className="energy" />Energy</span>}<span className="you-quiet">{near ? `${near.name}: ${rated(near.v, near.name.toLowerCase())} · ${when(near.at)}` : 'Tap the lines for a reading'}</span></div>
        <svg className="you-waves" data-testid="you-waves" viewBox={`0 0 ${W} ${bottom}`} role="img" aria-label={`Mood logged on ${mood.days} of ${days} days${energy.points.length ? `, energy on ${energy.days}` : ''}. Every reading is in the list below.`} onPointerMove={find} onPointerDown={find}>
          {[1, 3, 5].map(v => <g key={v}><line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
          {line(energy, 'energy')}{line(mood, 'mood')}
          {near && <circle className="near" cx={x(near.at)} cy={y(near.v)} r="6" />}
          {ticks.map((k, i) => <text key={k} x={i === 4 ? W - R : x(noon(k))} y={bottom - 4} textAnchor={i === 4 ? 'end' : 'middle'}>{short(k)}</text>)}
        </svg>
        <p className="you-quiet">Mood logged on {mood.days} of {days} days{energy.points.length ? `, energy on ${energy.days}` : '. No energy readings'}. The line breaks where a day has no reading.</p>
      </>}
      {strata.rows.length > 0 && <div data-testid="you-clouds">
        <h4>Physical symptoms you logged</h4>
        {strata.rows.map(r => <div key={r.id} className="you-stratum">
          <span>{r.name} <small>logged on {r.dates.length} of {days} days</small></span>
          <svg viewBox={`0 0 ${W} 20`} role="img" aria-label={`${r.name}, logged ${r.dates.map(short).join(', ')}. Other days are unknown.`}>
            {strata.keys.map(k => { const c = x(noon(k)); return r.dates.includes(k)
              ? <path key={k} className="cloud" d={`M${c - 8} 16a4.2 4.2 0 0 1 1.6-7.8 6.4 6.4 0 0 1 11.6-.6 4.4 4.4 0 0 1 2.6 8.4Z`} />
              : <circle key={k} className="unknown" cx={c} cy="14" r="1.2" /> })}
          </svg>
        </div>)}
        <p className="you-quiet">A dot means nothing was logged that day. You may or may not have had it.</p>
      </div>}
      {music.length > 0 && <div data-testid="you-currents">
        <h4>Music that kept turning up</h4>
        {music.map(r => <div key={r.name} className="you-stratum">
          <span>{r.name} <small>on {r.dates.length} of {currents.heard.length} days with music recorded</small></span>
          <svg viewBox={`0 0 ${W} 20`} role="img" aria-label={`${r.name}, recorded ${r.dates.map(short).join(', ')}.`}>
            {strata.keys.map(k => { const c = x(noon(k)); return r.dates.includes(k)
              ? <path key={k} className="current" d={`M${c - 6.5} 11c2.2-5 4.3-5 6.5 0s4.3 5 6.5 0`} />
              : currents.heard.includes(k) ? <circle key={k} className="unknown" cx={c} cy="11" r="1.2" /> : null })}
          </svg>
          {r.mood && <p className="you-quiet">On {r.mood.with.days} days with {r.name} and a mood entry, your mood was {rated(r.mood.with.avg)} on average, compared with {beside(r.mood.without.avg, r.mood.with.avg)} on {r.mood.without.days} days with other music recorded.</p>}
        </div>)}
        <p className="you-quiet">A dot is a day with other music recorded. A blank is a day with none recorded. Genres are what listeners tagged on MusicBrainz, known for {currents.known} of {currents.plays} plays. When a song has no tag, Bloom uses its album’s or artist’s.</p>
      </div>}
      <details className="you-fold"><summary>Read it as a list</summary>
        <ul className="you-list">{byDay.map(d => <li key={d.k}><b>{short(d.k)}</b> {[d.m.length && `mood ${d.m.map(p => one(p.v)).join(', ')}`, d.e.length && `energy ${d.e.map(p => one(p.v)).join(', ')}`, d.s.length && `logged ${d.s.join(', ')}`, d.g.length && `music tagged ${d.g.join(', ')}`].filter(Boolean).join(' · ')}</li>)}</ul>
      </details>
    </section>
  )
}
