// src/components/YouCard.jsx
// ─────────────────────────────────────────────────────────────
// Who you are so far, in Insights → Mind → What Bloom knows about you. lib/you.js works out what it says and
// lib/taste.js how to show it: quick facts, charts or short summaries,
// and what comes first. Personality type is not shown; what was once answered or
// picked for it stays saved with the rest of `told`. It notes which parts you
// open and how long the card is in view (synced, only for this), and that
// decides the next visit. Nothing moves around while you're reading.
// ─────────────────────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dbGet, dbSet } from '../lib/storage.js'
import { putAway } from '../lib/scientist.js'
import { tasteOf, withChoice, noteSeen, FORMS, FORM_NAMES } from '../lib/taste.js'

const KEY = 'you_seen'

// The card's use this visit: seconds on screen and the parts opened.
function useSeen(today, formRef, ready) {
  const box = useRef(null), log = useRef(null), run = useRef({ since: 0, open: new Set() }), at = useRef({})
  at.current = { today }
  const [seen, setSeen] = useState(null)     // as it was when the page opened
  useEffect(() => { let alive = true; dbGet(KEY).catch(() => null).then(v => { if (!alive) return; const ok = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; log.current = ok; setSeen(ok) }); return () => { alive = false } }, [])
  const flush = useCallback(() => {
    const r = run.current, secs = r.since ? (Date.now() - r.since) / 1000 : 0
    if (!log.current || (secs < 2 && !r.open.size)) return
    log.current = noteSeen(log.current, at.current.today, { form: formRef.current, seconds: secs, open: [...r.open] })
    if (r.since) r.since = Date.now()
    r.open.clear()
    dbSet(KEY, log.current).catch(() => {})
  }, [])
  useEffect(() => {
    const el = box.current
    if (!ready || !el || typeof IntersectionObserver === 'undefined') return
    let inView = false
    const set = () => { const on = inView && document.visibilityState === 'visible', r = run.current; if (on && !r.since) r.since = Date.now(); if (!on && r.since) { flush(); r.since = 0 } }
    const io = new IntersectionObserver(es => { inView = es[es.length - 1].isIntersecting; set() }, { rootMargin: '-25% 0px -25% 0px' })
    io.observe(el); document.addEventListener('visibilitychange', set)
    const asked = (e) => { for (const k of e.detail || []) run.current.open.add(k); flush() }
    window.addEventListener('you-asked', asked)
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', set); window.removeEventListener('you-asked', asked); flush(); run.current.since = 0 }
  }, [ready, flush])
  const opened = (id) => { run.current.open.add(id); flush() }
  return { box, seen, opened, flush }
}

const Tiles = ({ lines }) => <span className="you-tiles">{lines.map(l => <span key={l.id} className="you-tile"><b>{l.show.big}</b><small>{l.show.label}</small></span>)}</span>
function Bars({ line }) {
  const most = Math.max(...line.show.bars.map(b => b.of || b.v), 1)
  return <span className="you-bars">
    <small className="you-bars-name">{line.show.big}: {line.show.label}</small>
    {line.show.bars.map(b => <span key={b.name} className="you-bar"><span>{b.name}</span><i><u style={{ width: `${b.v / most * 100}%` }} /></i><span>{b.say}</span></span>)}
  </span>
}
// What a part shows while it's closed. A line about today is a sentence in every form.
function First({ lines, form }) {
  if (!lines.length) return <span className="you-part-first">Hidden by you.</span>
  const now = form !== 'words' && lines[0].id === 'me:today' ? <span className="you-part-first">{lines[0].text}</span> : null
  if (now) return now
  const chart = form === 'pictures' && lines.find(l => l.show?.bars?.length > 1)
  if (chart) return <Bars line={chart} />
  const facts = form === 'words' ? [] : lines.filter(l => l.show).slice(0, 2)
  return facts.length ? <Tiles lines={facts} /> : <span className="you-part-first">{lines[0].text}</span>
}

export default function YouCard({ profile, told, onTell, fb, mark, texts, checkins, today }) {
  const parts = useMemo(() => (profile?.sections || []).map(s => s.id), [profile])
  // Decided once a visit, so only your own taps change it while you're here.
  const held = useRef(null), form = useRef('')
  const { box, seen, opened, flush } = useSeen(today, form, !!held.current)
  const [, again] = useState(0)
  // Worked out once a visit. After that only your own taps change it.
  useEffect(() => { if (seen && profile && !held.current) { held.current = tasteOf({ texts, checkins, seen, told, parts }); again(n => n + 1) } }, [seen, profile])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!profile || !held.current) return null
  const taste = withChoice(held.current, told)
  form.current = taste.form
  const choose = (v) => { flush(); onTell({ ...told, form: v === 'auto' ? undefined : v }) }
  const sections = [...taste.order, ...parts.filter(p => !taste.order.includes(p))].map(id => profile.sections.find(s => s.id === id)).filter(Boolean)
    .map(s => ({ ...s, all: s.lines, lines: s.lines.filter(l => !putAway(fb, l.id)), hidden: s.lines.filter(l => putAway(fb, l.id)).length }))
  const part = (s) => (
    <details key={s.id} className="you-part" data-testid={'who-' + s.id} onToggle={e => { if (e.currentTarget.open && e.target === e.currentTarget) opened(s.id) }}>
      <summary><span className="you-part-name">{s.name}</span><First lines={s.lines} form={taste.form} /></summary>
      {s.lines.map((l, i) => <div key={l.id} className="you-part-line">
        {(i > 0 || (taste.form !== 'words' && l.id !== 'me:today')) && <p>{l.text}</p>}
        <p className="you-quiet">{l.basis}</p>
        <span className="you-nots"><button type="button" className="you-not" onClick={() => mark(l.id, 'no')} aria-label={`This is wrong: ${l.text}`}>This is wrong</button>
          <button type="button" className="you-not" onClick={() => mark(l.id, 'hide')} aria-label={`Hide this: ${l.text}`}>Hide this</button></span>
      </div>)}
      {s.hidden > 0 && <button type="button" className="you-not" onClick={() => s.all.forEach(l => { if (putAway(fb, l.id)) mark(l.id, fb[l.id]) })}>Put back {s.hidden} hidden</button>}
    </details>
  )
  return (
    <section ref={box} className={'you-card you-who form-' + taste.form} data-testid="you-who" data-form={taste.form} aria-labelledby="you-who-title">
      <div className="you-who-head">
        <h3 id="you-who-title">What I’m learning about you</h3>
        <select aria-label="View as" data-testid="who-form" value={FORMS.includes(told.form) ? told.form : 'auto'} onChange={e => choose(e.target.value)}>
          <option value="auto">Let Bloom adapt</option>
          {FORMS.map(f => <option key={f} value={f}>{FORM_NAMES[f]}</option>)}
        </select>
      </div>
      {sections.slice(0, 2).map(part)}
      <details className="you-part you-more" data-testid="who-more">
        <summary><span className="you-part-name">More about you</span></summary>
        {sections.slice(2).map(part)}
        <details className="you-part" data-testid="who-why">
          <summary><span className="you-part-name">Why I’ve shown it this way</span></summary>
          <p className="you-quiet">{taste.formWhy} This is from your last 60 days, worked out on this device.</p>
        </details>
      </details>
    </section>
  )
}
