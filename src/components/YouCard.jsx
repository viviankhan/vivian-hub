// src/components/YouCard.jsx
// ─────────────────────────────────────────────────────────────
// Who you are so far, at the top of Insights → You (lib/you.js works it out).
// The four letters, then one line each for how much a day holds, your habits,
// your body and what you go for. Tap a letter for the clues behind it, or a
// line for the rest. You can correct any letter or line, and it's remembered.
// When the clues leave a letter open, one question sits here. It never pops up.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react'

export default function YouCard({ profile, told, onTell, fb, mark }) {
  const [open, setOpen] = useState(null)
  if (!profile) return null
  const { type } = profile, axis = type.axes.find(a => a.id === open), q = type.question
  const answers = told.answers || {}, picks = told.picks || {}
  const answer = (v) => onTell({ ...told, answers: { ...answers, [q.id]: v } })
  const pick = (a, letter) => onTell({ ...told, picks: { ...picks, [a.id]: picks[a.id] === letter ? undefined : letter } })
  const sections = profile.sections.map(s => ({ ...s, lines: s.lines.filter(l => fb[l.id] !== 'no'), hidden: s.lines.filter(l => fb[l.id] === 'no').length })).filter(s => s.lines.length || s.hidden)
  return (
    <section className="you-card you-who" data-testid="you-who" aria-labelledby="you-who-title">
      <h3 id="you-who-title">Who you are so far</h3>
      <div className="you-type" role="group" aria-label={`Your type so far: ${type.axes.map(a => a.letter || 'open').join(' ')}`}>
        {type.axes.map(a => (
          <button key={a.id} type="button" data-testid={'axis-' + a.id} className={a.letter ? '' : 'open'} aria-expanded={open === a.id} aria-label={`${a.name}, ${a.sure}`} onClick={() => setOpen(open === a.id ? null : a.id)}>
            <b>{a.letter || '?'}</b><small>{a.letter ? a.name : 'Open'}</small>
          </button>
        ))}
      </div>
      {axis ? (
        <div className="you-axis" data-testid="you-axis">
          <div className="you-status">{axis.name}, {axis.sure}</div>
          <p className="you-quiet">This one is about {axis.about}.</p>
          <div className="you-lean" aria-hidden="true"><span>{axis.a}</span><i><u style={{ left: `${50 + axis.lean * 46}%` }} /></i><span>{axis.b}</span></div>
          {axis.clues.length ? <ul>{axis.clues.map(c => <li key={c.text}>{c.text} <span className="you-side">{c.side}</span></li>)}</ul> : <p className="you-quiet">Nothing recorded points either way yet.</p>}
          <div className="study-marks" role="group" aria-label="Correct this letter">
            {[axis.a, axis.b].map(l => <button key={l} type="button" className={picks[axis.id] === l ? 'on' : ''} aria-pressed={picks[axis.id] === l} onClick={() => pick(axis, l)}>I’m {l === 'T' || l === 'J' || l === 'P' ? 'a' : 'an'} {l}</button>)}
          </div>
        </div>
      ) : <p className="you-quiet">MBTI, guessed from your records. Tap a letter to see why, or to correct it.</p>}
      {q && !axis && <div className="you-q" data-testid="you-question">
        <p>{q.text}</p>
        <div className="study-opts"><button type="button" onClick={() => answer('a')}>{q.a}</button><button type="button" onClick={() => answer('b')}>{q.b}</button></div>
      </div>}
      {sections.map(s => (
        <details key={s.id} className="you-part" data-testid={'who-' + s.id}>
          <summary><span className="you-part-name">{s.name}</span><span className="you-part-first">{s.lines[0]?.text || 'Hidden by you.'}</span></summary>
          {s.lines.map((l, i) => <div key={l.id} className="you-part-line">
            {i > 0 && <p>{l.text}</p>}
            <p className="you-quiet">{l.basis}</p>
            <button type="button" className="you-not" onClick={() => mark(l.id, 'no')} aria-label={`Not me: ${l.text}`}>Not me</button>
          </div>)}
          {s.hidden > 0 && <button type="button" className="you-not" onClick={() => profile.sections.find(x => x.id === s.id).lines.forEach(l => { if (fb[l.id] === 'no') mark(l.id, 'no') })}>Put back {s.hidden} hidden</button>}
        </details>
      ))}
      <p className="you-quiet you-foot">From the last 60 days, worked out on this device. It changes as you do.</p>
    </section>
  )
}
