// src/components/QuietOffers.jsx
// Everything Bloom would like to ask or say above today's timeline, one quiet
// line at a time.
//
// Vivian, Dec 24: "no one likes seeing a bajillion pop ups". So nothing opens
// over the day by itself. The first line is on Today, the rest wait under
// "Things to check", and a sheet opens only when it's tapped. The order is
// lib/oneLine.js.
//
//   lines: ranked, each one of
//     { key, kind, text, sub, testId, actions: [{ label, onClick, testId }] }
//     { key, kind, text, sub, testId, body }   tap it and the rest opens under it
//     { …, body, review, onNo }   the same, but a question: `review` opens it to look at, Not now puts it away
//     { key, kind, node }                      it draws itself
//   `topic` joins two that are one conversation (Work today: the question, and what it settled).
import { useRef, useState } from 'react'
import { URGENT } from '../lib/oneLine.js'

// A line that opens in place.
export function FoldLine({ text, sub, testId, kind, body, review, onNo, open, onToggle }) {
  const [mine, setMine] = useState(false)
  const shown = open ?? mine
  const toggle = onToggle || (() => setMine(v => !v))
  // A body with its own Cancel folds the line back up.
  const inside = shown && <div className="line-body">{typeof body === 'function' ? body(toggle) : body}</div>
  if (review) return (
    <section className="work-off" data-testid={testId} data-offer={kind}>
      <p>{text}</p>
      {sub && <p className="offer-sub">{sub}</p>}
      {inside || <div className="work-off-actions">
        <button type="button" data-testid="offer-open" aria-expanded={false} onClick={toggle}>{review}</button>
        <button type="button" data-testid="offer-no" onClick={onNo}>Not now</button>
      </div>}
    </section>
  )
  return (
    <section className="work-off" data-testid={testId} data-offer={kind}>
      <button type="button" className="line-fold" data-testid="offer-open" aria-expanded={shown} onClick={toggle}>
        <span><strong>{text}</strong>{sub && <span className="offer-sub">{sub}</span>}</span>
        <span className="line-fold-mark" aria-hidden="true">›</span>
      </button>
      {inside}
    </section>
  )
}

function Line({ o, open, onToggle }) {
  if (o.node) return <div data-offer={o.kind}>{o.node}</div>
  if (o.body) return <FoldLine {...o} open={open} onToggle={onToggle} />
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

export default function QuietOffers({ lines = [] }) {
  const [open, setOpen] = useState(false)
  const [unfolded, setUnfolded] = useState(null)   // the one line opened in place
  const last = useRef([]), box = useRef(null), tapped = useRef(null)   // { key, topic, at }
  // While a task is being dragged nothing here comes or goes: that would slide
  // the day under the finger, and the task would land at the wrong time.
  let show = lines
  if (last.current.length && document.querySelector('[data-dragging="1"]')) show = last.current
  else if (last.current.length) {
    // Nor does the line change while you have it open or are typing in it.
    const line = box.current?.querySelector('[data-line]'), field = document.activeElement
    const using = line && (line.querySelector('[aria-expanded="true"]') || (line.contains(field) && /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)))
    const same = using && lines.find(o => o.key === last.current[0].key)
    // And one you just answered stays for a few minutes when it has something to
    // say back, unless something that can't wait comes up.
    const t = tapped.current
    const answered = t && !URGENT.includes(lines[0]?.kind) && Date.now() - t.at < 5 * 60000 && (lines.find(o => o.key === t.key) || lines.find(o => t.topic && o.topic === t.topic))
    const keep = same || answered
    if (keep) show = [keep, ...lines.filter(o => o !== keep)]
  }
  last.current = show
  if (!show.length) return null
  // One flat list, so a line that moves up keeps what you had open in it.
  const row = (o, first) => <div key={o.key} data-line={first ? '' : undefined}
    onClickCapture={first ? () => { tapped.current = { key: o.key, topic: o.topic, at: Date.now() } } : undefined}>
    <Line o={o} open={unfolded === o.key} onToggle={() => setUnfolded(k => k === o.key ? null : o.key)} /></div>
  return (
    <div className="today-lines" data-testid="today-lines" ref={box}>
      {[row(show[0], true),
        show.length > 1 && <button key="more" type="button" className="offer-more" data-testid="offer-more" aria-expanded={open} onClick={() => setOpen(v => !v)}>Things to check ({show.length - 1})</button>,
        ...(open ? show.slice(1).map(o => row(o)) : [])]}
    </div>
  )
}
