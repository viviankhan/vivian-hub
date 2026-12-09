// src/components/GoodnightStrip.jsx
// One picture of the day for the goodnight recap (ChatGPT's direction, thread
// #12): check-in clouds above, logged body states below, on one time scale.
// Built from lib/goodnight.js dayState. Clouds close together share a place
// with a count; tapping one lists its check-ins. "See check-ins" lists them all.

import { useState } from 'react'
import { MoodCloud } from '../lib/critters.jsx'
import { stripAnchors as anchors } from '../lib/goodnight.js'

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })


export default function GoodnightStrip({ state, emotionName = (id) => id }) {
  const [open, setOpen] = useState(null)       // the group whose check-ins are listed
  const [all, setAll] = useState(false)
  const span = Math.max(1, state.endMs - state.startMs)
  const x = (ms) => `${Math.max(0, Math.min(100, ((ms - state.startMs) / span) * 100))}%`
  const nothing = !state.marks.length && !state.states.length && !state.health.length
  const row = (c) => (
    <li key={c.id || c.ms}>
      <b>{clock(c.ms)}</b>
      {c.mood != null && <span> · mood {Math.round(c.mood)} of 5</span>}
      {c.health != null && <span> · How healthy the mood felt: {Math.round(c.health)} of 5</span>}
      {c.emotions.length > 0 && <span> · {c.emotions.map(e => String(emotionName(e) || e).toLowerCase()).join(', ')}</span>}
      {c.note && <span className="gs-note"> · “{c.note}”</span>}
    </li>
  )
  return (
    <div className="gs" data-testid="goodnight-strip">
      {!nothing && (
        <div className="gs-pic" role="group" aria-label="Your day">
          {/* What the picture shows, for a screen reader: the lines, then every status drawn. */}
          <p className="sr-only">{(state.described || state.lines).join(' ')}</p>
          <div className="gs-lane gs-clouds">
            {state.groups.map((g, i) => (
              <button key={i} type="button" className="gs-cloud" style={{ left: x(g.ms) }} aria-expanded={open === i}
                aria-label={g.items.length > 1 ? `${g.items.length} check-ins, ${clock(g.items[0].ms)} to ${clock(g.items[g.items.length - 1].ms)}` : `Check-in at ${clock(g.items[0].ms)}`}
                data-testid="gs-cloud" onClick={() => setOpen(open === i ? null : i)}>
                <span aria-hidden="true"><MoodCloud v={g.last.mood} size={40} emotions={g.last.emotions} health={g.last.health} /></span>
                {g.items.length > 1 && <span className="gs-count" aria-hidden="true">{g.items.length}</span>}
              </button>
            ))}
            {state.health.map(h => <span key={h.ms} className="gs-dot" data-testid="gs-dot" style={{ left: x(h.ms) }} title={`How healthy the mood felt: ${Math.round(h.health)} of 5, at ${clock(h.ms)}`} />)}
          </div>
          <div className="gs-lane gs-body" aria-hidden="true">
            {state.states.map((st, k) => (
              <div key={st.id} className={`gs-track ${st.kind}`} style={{ '--c': st.color, top: `${4 + k * 22}px` }} data-testid="gs-state">
                {st.spans.map((sp, j) => (
                  <span key={j} className={`gs-span ${sp.open ? 'open' : ''}`} style={{ left: x(sp.s), width: `calc(${x(sp.e)} - ${x(sp.s)})` }} />
                ))}
                <span className="gs-name" style={{ left: x(st.spans[0].s) }}>{st.name}</span>
              </div>
            ))}
          </div>
          <div className="gs-axis" aria-hidden="true">
            {anchors(state.startMs, state.endMs).map(([label, ms]) => <span key={label} style={{ left: x(ms) }}>{label}</span>)}
          </div>
        </div>
      )}
      {open != null && state.groups[open] && <ul className="gs-list" data-testid="gs-group">{state.groups[open].items.map(row)}</ul>}
      <div className="gs-lines" data-testid="goodnight-lines">{state.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
      {state.record.length > 0 && (
        <button type="button" className="gs-more" aria-expanded={all} data-testid="gs-see" onClick={() => setAll(v => !v)}>
          {all ? 'Hide check-ins' : 'See check-ins'}
        </button>
      )}
      {all && <ul className="gs-list" data-testid="gs-all">{state.record.map(row)}</ul>}
    </div>
  )
}
