// src/components/MomentNote.jsx
// The two offers on Today (lib/moments.js): a shorter one after low energy,
// and an earlier time for something that goes better earlier.
import { useState } from 'react'
import { clock, undoWords } from '../lib/undoWords.js'

const dayName = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export function ShorterNote({ offer, made, onShort, onKeep, onLater, onUndo, onSeen }) {
  const [asking, setAsking] = useState(false)   // something else took the freed time: ask before putting it back
  if (made) return (
    <section className="work-off" data-testid="shorter-done">
      <p><strong>I’ve set aside 25 minutes for {made.name} today instead of {made.was}.</strong> You can keep going if you feel up to it.</p>
      {asking && made.canUndo && made.taken && <p>{made.taken}</p>}
      <div className="work-off-actions">{asking && made.canUndo && made.taken
        ? <><button type="button" onClick={onUndo}>Put it back anyway</button><button type="button" onClick={() => setAsking(false)}>Keep 25 min</button></>
        : <>{made.canUndo && <button type="button" onClick={() => (made.taken ? setAsking(true) : onUndo())}>Undo</button>}<button type="button" onClick={onSeen}>Okay</button></>}</div>
    </section>
  )
  if (!offer) return null
  return (
    <section className="work-off" data-testid="shorter-ask">
      <p>You rated your energy low earlier. You’ve got {offer.dur} minutes set aside for {offer.name}. <strong>Shorten today’s block to {offer.to}?</strong></p>
      <div className="work-off-actions">
        <button type="button" onClick={onShort}>Shorten to {offer.to} min</button>
        <button type="button" onClick={onKeep}>Keep {offer.dur} min</button>
        <button type="button" onClick={onLater}>Ask later</button>
      </div>
    </section>
  )
}

export function EarlierNote({ offer, gone, tried, wall = null, moved = false, canUndo = true, onTry, onNo, onUndo, onSeen }) {
  const [open, setOpen] = useState(false)
  const [asking, setAsking] = useState(false)   // something is at the old time now
  // You moved it yourself since: nothing to undo.
  if (tried && moved) return (
    <section className="work-off" data-testid="earlier-moved">
      <p>You’ve already moved {tried.name}, so I left it where it is.</p>
      <div className="work-off-actions"><button type="button" onClick={onSeen}>Okay</button></div>
    </section>
  )
  const words = tried && asking && wall && canUndo ? undoWords(wall, { name: tried.name, from: tried.from, tomorrow: true }) : null
  if (tried) return (
    <section className="work-off" data-testid="earlier-done">
      <p><strong>{tried.name} is at {clock(tried.to)} tomorrow</strong> instead of {clock(tried.from)}.</p>
      {words && <p>{words.said} {words.ask}</p>}
      <div className="work-off-actions">{words
        ? <><button type="button" onClick={onUndo}>Put it back</button><button type="button" onClick={() => setAsking(false)}>Keep current time</button></>
        : <>{canUndo && <button type="button" onClick={() => (wall ? setAsking(true) : onUndo())}>Undo</button>}<button type="button" onClick={onSeen}>Okay</button></>}</div>
    </section>
  )
  if (!offer) return null
  if (gone) return <section className="work-off" data-testid="earlier-gone"><p>Something else is at {clock(offer.to)} tomorrow now, so I left {offer.name} where it is.</p></section>
  const { early, late, cut, first, then } = offer
  return (
    <section className="work-off" data-testid="earlier-ask">
      <p>You tended to check off {offer.name} more often when it was planned earlier: {early.done} of {early.of} times before {clock(cut)}, compared with {late.done} of {late.of} later.
        {offer.last ? ` You checked it off the last time you tried it earlier (${dayName(offer.last.date)}).` : ''} You’ve got it at {clock(offer.from)} tomorrow. <strong>Want to try {clock(offer.to)} instead?</strong></p>
      <div className="work-off-actions">
        <button type="button" onClick={onTry}>Try it</button>
        <button type="button" onClick={onNo}>Not a pattern</button>
        <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>See evidence</button>
      </div>
      {open && <ul className="fit-list">{offer.days.slice(-12).reverse().map((d, i) => <li key={i}>{dayName(d.date)}, {clock(d.mins)}: {d.done ? 'done' : 'didn’t get to it'}</li>)}
        {offer.days.length > 12 && <li>and {offer.days.length - 12} earlier</li>}</ul>}
      {open && <p>Older days: {first.early.done} of {first.early.of} earlier, {first.late.done} of {first.late.of} later. Newer days: {then.early.done} of {then.early.of} earlier, {then.late.done} of {then.late.of} later.</p>}
      {open && <p>If something wasn’t ticked off, it might still have happened. I’m comparing what you marked, not assuming the rest didn’t get done.</p>}
    </section>
  )
}
