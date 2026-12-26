// src/components/BlobAsk.jsx
// The blob asking you something. Vivian (2026-12-26), of a question that sat in
// a card at the top of Today: "It should be from the blob not a top of the
// screen thing."
//
// First it's only a thought beside the blob (DayRail.jsx). Tapped, the blob says
// it, and how it went is one tap on a cloud. Words are there if you want them.
// A tap outside leaves it for now; × puts it away for good.
//
//   ask: { key, think, say, sub, clouds, score, hint, onSave({ text, mood, found }), onClose, onSeen }
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { GuideBlob, MoodCloud } from '../lib/critters.jsx'
import { MOODS } from '../lib/wellness.js'
import DateField from './DateField.jsx'
import useVisibleViewport from './useVisibleViewport.js'

export default function BlobAsk({ ask, anchor, onDone }) {
  const [text, setText] = useState(''), [found, setFound] = useState(''), [tall, setTall] = useState(0)
  const box = useRef(null), sent = useRef(false), seen = useVisibleViewport()
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onDone() }
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key)
  }, [onDone])
  useLayoutEffect(() => {
    const el = box.current, see = () => setTall(el.offsetHeight), o = new ResizeObserver(see)
    see(); o.observe(el); return () => o.disconnect()
  }, [])
  const send = (mood = null) => { if (sent.current) return; sent.current = true; ask.onSave({ text: text.trim(), mood, found }); onDone() }
  // The blob stays where it was, and moves only as far as the keyboard or an edge makes it.
  const top = seen?.top || 0, height = seen?.height || window.innerHeight
  const y = Math.max(top + 12, Math.min(anchor.top + 27 - tall, top + height - tall - 12))
  return (
    <div className="blob-ask" ref={box} role="dialog" aria-label={ask.say} tabIndex={-1} data-testid="blob-ask" style={{ top: y, visibility: tall ? 'visible' : 'hidden' }}>
      <div className="blob-ask-say">
        <button type="button" className="blob-ask-x" data-testid="ask-close" aria-label="Close, and don’t ask again" onClick={() => { ask.onClose(); onDone() }}>×</button>
        <p>{ask.say}</p>
        {ask.sub && <small>{ask.sub}</small>}
        {ask.clouds && <div className="blob-ask-clouds">{MOODS.map((m, i) => (
          <button key={m.v} type="button" data-testid={`ask-mood-${m.v}`} aria-label={m.label} style={{ animationDelay: `${.08 + i * .04}s` }} onClick={() => send(m.v)}><MoodCloud v={m.v} size={58} /></button>))}</div>}
        <div className="blob-ask-words">
          <textarea rows={1} data-testid="ask-text" aria-label={ask.say} placeholder={ask.hint} value={text} inputMode={ask.score ? 'text' : undefined}
            onChange={e => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px` }} />
          {text.trim() && <button type="button" data-testid="ask-save" aria-label="Save" onClick={() => send()}>↑</button>}
        </div>
        {ask.score && text.trim() && <label>When did you find out? If you know.<DateField value={found} onChange={setFound} aria-label="When you found out" /></label>}
      </div>
      <div className="blob-ask-blob" aria-hidden="true" style={{ marginLeft: Math.max(0, anchor.left - 27 - 12) }}><i /><i /><GuideBlob size={54} tint="#8FB0D8" speaking /></div>
    </div>
  )
}
