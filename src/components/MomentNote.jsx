// src/components/MomentNote.jsx
// The two offers on Today (lib/moments.js): a shorter one after low energy,
// and an earlier time for something that goes better earlier.
import { useState } from 'react'

const clock = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m % 1440 < 720 ? 'AM' : 'PM'}`
const minsOf = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }
const dayName = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export function ShorterNote({ offer, made, onShort, onKeep, onLater, onUndo, onSeen }) {
  if (made) return (
    <section className="work-off" data-testid="shorter-done">
      <p><strong>{made.name} is 25 minutes today</strong>, down from {made.was}.</p>
      <div className="work-off-actions"><button type="button" onClick={onUndo}>Undo</button><button type="button" onClick={onSeen}>Okay</button></div>
    </section>
  )
  if (!offer) return null
  return (
    <section className="work-off" data-testid="shorter-ask">
      <p>You logged low energy at {clock(minsOf(offer.loggedAt))}. {offer.name} is next, and it’s {offer.dur} minutes. <strong>Would a shorter first block help today?</strong></p>
      <div className="work-off-actions">
        <button type="button" onClick={onShort}>Make it {offer.to} min</button>
        <button type="button" onClick={onKeep}>Keep it</button>
        <button type="button" onClick={onLater}>Ask later</button>
      </div>
    </section>
  )
}

export function EarlierNote({ offer, tried, onTry, onNo, onUndo, onSeen }) {
  const [open, setOpen] = useState(false)
  if (tried) return (
    <section className="work-off" data-testid="earlier-done">
      <p><strong>{tried.name} is at {clock(tried.to)} tomorrow</strong> instead of {clock(tried.from)}.</p>
      <div className="work-off-actions"><button type="button" onClick={onUndo}>Undo</button><button type="button" onClick={onSeen}>Okay</button></div>
    </section>
  )
  if (!offer) return null
  const { early, late, cut } = offer
  return (
    <section className="work-off" data-testid="earlier-ask">
      <p>{offer.name} planned before {clock(cut)} got ticked off {early.done} of {early.of} times. At {clock(cut)} or later, {late.done} of {late.of}.
        {offer.last ? ` It got ticked off the last time you tried it earlier (${dayName(offer.last.date)}).` : ''} <strong>It’s at {clock(offer.from)} tomorrow. Try {clock(offer.to)}?</strong></p>
      <div className="work-off-actions">
        <button type="button" onClick={onTry}>Try it</button>
        <button type="button" onClick={onNo}>Not a pattern</button>
        <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>See evidence</button>
      </div>
      {open && <ul className="fit-list">{offer.days.slice(-12).reverse().map((d, i) => <li key={i}>{dayName(d.date)}, {clock(d.mins)}: {d.done ? 'ticked' : 'not ticked'}</li>)}
        {offer.days.length > 12 && <li>and {offer.days.length - 12} earlier</li>}</ul>}
      {open && <p>Not ticked can also mean it was done and not logged.</p>}
    </section>
  )
}
