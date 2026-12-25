// src/components/QuietOffers.jsx
// Everything Bloom would like to ask or say, one quiet line at a time.
//
// Vivian, Dec 24: "no one likes seeing a bajillion pop ups". So nothing opens
// over the day by itself. The most timely thing is one line on Today, the rest
// wait under "Things to check", and a sheet opens only when it's tapped.
//
//   offers: [{ key, kind, text, sub, testId, actions: [{ label, onClick, testId }] }], most timely first
//   hold:   something about the plan itself is on screen, so these all wait
import { useState } from 'react'

function Offer({ o }) {
  return (
    <section className="work-off" data-testid={o.testId || 'offer'} data-offer={o.kind}>
      <p>{o.text}</p>
      {o.sub && <p className="offer-sub">{o.sub}</p>}
      <div className="work-off-actions">
        {o.actions.map(a => <button key={a.label} type="button" data-testid={a.testId} onClick={a.onClick}>{a.label}</button>)}
      </div>
    </section>
  )
}

export default function QuietOffers({ offers = [], hold = false }) {
  const [open, setOpen] = useState(false)
  const now = hold ? null : offers[0], rest = hold ? offers : offers.slice(1)
  return (<>
    {now && <Offer key={now.key} o={now} />}
    {rest.length > 0 && <button type="button" className="offer-more" data-testid="offer-more" aria-expanded={open} onClick={() => setOpen(v => !v)}>Things to check ({rest.length})</button>}
    {open && rest.map(o => <Offer key={o.key} o={o} />)}
  </>)
}
