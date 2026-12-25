// src/components/FitNote.jsx
// What Bloom moved today to make room (lib/fitDay.js), in one line on Today,
// with an Undo. When there was no room, one question instead.
import { useState } from 'react'

const clock = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m % 1440 < 720 ? 'AM' : 'PM'}`

const NO_ROOM = {
  block: 'I couldn’t find room for it in this block.',
  near: 'I couldn’t find a nearby opening today.',
  day: 'I couldn’t find another time for it today without moving your other plans.',
}
// moves: [{ id, name, from, to, at, wall }]   stuck: { id, name, wall, at } | null
export default function FitNote({ moves = [], stuck = null, onUndo, onSeen, onTomorrow, onLeave }) {
  const [open, setOpen] = useState(false)
  if (moves.length) {
    const m = moves[0], same = moves.every(x => x.at === m.at)
    return (
      <section className="work-off" data-testid="fit-note">
        {moves.length > 1
          ? <p><strong>I moved {['two', 'three', 'four', 'five'][moves.length - 2] || moves.length} flexible things</strong> to make room{same && m.wall ? ` for ${m.wall} at ${clock(m.at)}` : ''}.</p>
          : <p>{same && m.wall ? <>{m.wall} is at {clock(m.at)}, so I moved </> : <>I moved </>}
          <strong>{m.name} to {clock(m.to)}</strong>.</p>}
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
      <p><strong>{stuck.wall || 'Something else'} at {clock(stuck.at)} overlaps {stuck.name}.</strong> {NO_ROOM[stuck.why] || NO_ROOM.day}</p>
      <div className="work-off-actions">
        <button type="button" onClick={onTomorrow}>Tomorrow instead</button>
        <button type="button" onClick={onLeave}>Leave it here</button>
      </div>
    </section>
  )
}
