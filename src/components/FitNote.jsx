// src/components/FitNote.jsx
// What Bloom moved today to make room (lib/fitDay.js), in one line on Today,
// with an Undo. When there was no room, one question instead.
import { useState } from 'react'

const clock = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m % 1440 < 720 ? 'AM' : 'PM'}`

// moves: [{ id, name, from, to, at, wall }]   stuck: { id, name, wall, at } | null
export default function FitNote({ moves = [], stuck = null, onUndo, onSeen, onTomorrow, onLeave }) {
  const [open, setOpen] = useState(false)
  if (moves.length) {
    const m = moves[0], same = moves.every(x => x.at === m.at)
    return (
      <section className="work-off" data-testid="fit-note">
        <p>{same && m.wall ? <>{m.wall} is at {clock(m.at)}, so I moved </> : <>I moved </>}
          <strong>{moves.length === 1 ? `${m.name} to ${clock(m.to)}` : `${moves.length} things`}</strong>{moves.length > 1 ? ' to make room' : ''}.</p>
        {open && <ul className="fit-list">{moves.map(x => <li key={x.id}>{x.name}: {clock(x.from)} → {clock(x.to)}</li>)}</ul>}
        <div className="work-off-actions">
          <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>See changes</button>
          <button type="button" onClick={onUndo}>Undo</button>
          <button type="button" onClick={onSeen}>Okay</button>
        </div>
      </section>
    )
  }
  if (!stuck) return null
  return (
    <section className="work-off" data-testid="fit-ask">
      <p><strong>{stuck.name} won’t fit around {stuck.wall || 'what’s'} at {clock(stuck.at)}.</strong> There’s no room for it later today.</p>
      <div className="work-off-actions">
        <button type="button" onClick={onTomorrow}>Move to tomorrow</button>
        <button type="button" onClick={onLeave}>Leave as is</button>
      </div>
    </section>
  )
}
