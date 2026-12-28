// src/components/FitNote.jsx
// What Bloom moved today to make room (lib/fitDay.js), in one line on Today,
// with an Undo. When there was no room, one question instead.
import { useState } from 'react'
import { clock, undoWords } from '../lib/undoWords.js'

const NO_ROOM = {
  block: 'I couldn’t find room for it in this block.',
  near: 'I couldn’t find a nearby opening today.',
  day: 'I couldn’t find another time for it today without moving your other plans.',
}
// moves: [{ id, name, from, to, at, wall }]   stuck: { id, name, wall, at } | null
// splits: [{ id, name, wall, wallAt, pauseAt, at, can }]   a task split around something fixed (lib/fixed.js splitAround)
export default function FitNote({ moves = [], stuck = null, ask = null, splits = [], onPutBack, onKeep, onUndo, onSeen, onTomorrow, onLeave }) {
  const [open, setOpen] = useState(false)
  // Undo, when something is at the old time now.
  const words = ask?.wall ? undoWords(ask.wall, ask) : null
  if (splits.length) {
    const p = splits[0]
    return (
      <section className="work-off" data-testid="fit-split">
        <p>{p.wall && p.wallAt != null ? <>{p.wall} is at {clock(p.wallAt)}, so </> : <>Something fixed is in the way, so </>}
          <strong>{p.name} pauses at {clock(p.pauseAt)} and goes on at {clock(p.at)}</strong>{splits.length > 1 ? `, and ${splits.length - 1} more.` : '.'}</p>
        {open && splits.length > 1 && <ul className="fit-list">{splits.map(x => <li key={x.id}>{x.name}: pauses {clock(x.pauseAt)}, goes on {clock(x.at)}</li>)}</ul>}
        <div className="work-off-actions">
          {splits.length > 1 && <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>See changes</button>}
          {splits.some(x => x.can) && <button type="button" onClick={onUndo}>Undo</button>}
          <button type="button" onClick={onSeen}>Okay</button>
        </div>
      </section>
    )
  }
  if (ask) return (
    <section className="work-off" data-testid="fit-back">
      <p>{words ? <>{words.said}{words.ask && <> <strong>{words.ask}</strong></>}</> : <strong>{clock(ask.from)} is free. Put {ask.name} back?</strong>}</p>
      <div className="work-off-actions">
        <button type="button" onClick={onPutBack}>Put it back</button>
        <button type="button" onClick={onKeep}>Keep current time</button>
      </div>
    </section>
  )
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
          {moves.some(x => x.can) && <button type="button" onClick={onUndo}>Undo</button>}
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

// What Bloom moved today, once its own note is gone: one small line that opens
// to a list. It's a record, so nothing about it asks for an answer. Undo is there only while it can still be done.
export function MoveHistory({ moves = [], onUndo }) {
  const [open, setOpen] = useState(false)
  if (!moves.length) return null
  return (<>
    <button type="button" className="offer-more" data-testid="move-history" aria-expanded={open} onClick={() => setOpen(v => !v)}>Changes Bloom made ({moves.length})</button>
    {open && <ul className="work-off move-list" data-testid="move-list">{moves.map(m => (
      <li key={m.id}><span>Moved {m.name} from {clock(m.from)} to {clock(m.to)}{m.wall ? ` · made room for ${m.wall}` : ''}</span>
        {m.can && <button type="button" onClick={() => onUndo(m)}>Undo</button>}</li>))}</ul>}
  </>)
}
