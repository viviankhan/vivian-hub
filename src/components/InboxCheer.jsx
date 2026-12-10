// src/components/InboxCheer.jsx
// ─────────────────────────────────────────────────────────────
// The bigger celebration for finishing a task that sat in the Inbox for a
// while (lib/inboxWait.js decides when). A card drops in at the top with the
// task's name and how long it waited, and a ring of season blooms opens
// around it, one after another. Tap it, or wait a few seconds, and it goes.
// It only says what was recorded: the name, the days, done.
// ─────────────────────────────────────────────────────────────
import { useEffect, useRef } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import { bloomBurst } from '../lib/bloom.js'

const SHOW_MS = 4500

export default function InboxCheer({ cheer, onDone }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!cheer) return
    const timers = []
    // Bursts around the card, staggered, so it reads as more than one tick.
    const spots = [[0.5, 0.5], [0.08, 0.2], [0.92, 0.2], [0.2, 0.95], [0.8, 0.95], [0.5, -0.1]]
    spots.forEach(([fx, fy], i) => timers.push(setTimeout(() => {
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      bloomBurst({ getBoundingClientRect: () => ({ left: r.left + r.width * fx, top: r.top + r.height * fy, width: 0, height: 0 }) })
    }, 120 + i * 170)))
    timers.push(setTimeout(onDone, SHOW_MS))
    return () => timers.forEach(clearTimeout)
  }, [cheer?.key])
  if (!cheer) return null
  return (
    <div className="inbox-cheer" role="status" data-testid="inbox-cheer" ref={ref} onClick={onDone}>
      <div className="inbox-cheer-ico" aria-hidden="true"><InlineIcon id="inbox" size={30} color="#1F6A7E" /></div>
      <div className="inbox-cheer-body">
        <div className="inbox-cheer-title">{cheer.title}</div>
        <div className="inbox-cheer-line">{cheer.line}</div>
      </div>
    </div>
  )
}
