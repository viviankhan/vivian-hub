// src/components/YouCard.jsx
// ─────────────────────────────────────────────────────────────
// Who you are so far, on Insights → You. lib/you.js works out what it says and
// lib/taste.js how to show it: short facts, pictures or sentences, what comes
// first, and whether personality type is there at all. It notes which parts you
// open and how long the card is in view (synced, only for this), and that
// decides the next visit. Nothing moves around while you're reading.
// ─────────────────────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dbGet, dbSet } from '../lib/storage.js'
import { tasteOf, noteSeen, nextForm, FORM_NAMES } from '../lib/taste.js'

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
  return { box, seen, opened }
}

const Tiles = ({ lines }) => <span className="you-tiles">{lines.map(l => <span key={l.id} className="you-tile"><b>{l.show.big}</b><small>{l.show.label}</small></span>)}</span>
function Bars({ line }) {
  const most = Math.max(...line.show.bars.map(b => b.of || b.v), 1)
  return <span className="you-bars">
    <small className="you-bars-name">{line.show.big}: {line.show.label}</small>
    {line.show.bars.map(b => <span key={b.name} className="you-bar"><span>{b.name}</span><i><u style={{ width: `${b.v / most * 100}%` }} /></i><span>{b.say}</span></span>)}
  </span>
}
// What a part shows while it's closed.
function First({ lines, form }) {
  if (!lines.length) return <span className="you-part-first">Hidden by you.</span>
  const chart = form === 'pictures' && lines.find(l => l.show?.bars?.length > 1)
  if (chart) return <Bars line={chart} />
  const facts = form === 'words' ? [] : lines.filter(l => l.show).slice(0, 3)
  return facts.length ? <Tiles lines={facts} /> : <span className="you-part-first">{lines[0].text}</span>
}

function TypeView({ type, told, onTell, why, onAway }) {
  const [open, setOpen] = useState(null)
  const axis = type.axes.find(a => a.id === open), q = type.question
  const answers = told.answers || {}, picks = told.picks || {}
  const answer = (v) => onTell({ ...told, answers: { ...answers, [q.id]: v } })
  const pick = (a, letter) => onTell({ ...told, picks: { ...picks, [a.id]: picks[a.id] === letter ? undefined : letter } })
  return <>
    <div className="you-type" role="group" aria-label={`Your type so far: ${type.axes.map(a => a.letter || 'open').join(' ')}`}>
      {type.axes.map(a => (
        <button key={a.id} type="button" data-testid={'axis-' + a.id} className={a.letter ? '' : 'open'} aria-expanded={open === a.id} aria-label={`${a.name}, ${a.sure}`} onClick={() => setOpen(open === a.id ? null : a.id)}>
          <b>{a.letter || '?'}</b><small>{a.letter ? a.name : 'Open'}</small>
        </button>
      ))}
    </div>
    {axis ? (
      <div className="you-axis" data-testid="you-axis">
        <div className="you-status">{axis.name}, {axis.sure}</div>
        <p className="you-quiet">This one is about {axis.about}.</p>
        {axis.clues.length ? <ul>{axis.clues.map(c => <li key={c.text}>{c.text} <span className="you-side">{c.side}</span></li>)}</ul> : <p className="you-quiet">Nothing recorded points either way yet.</p>}
        <div className="study-marks" role="group" aria-label="Correct this letter">
          {[axis.a, axis.b].map(l => <button key={l} type="button" className={picks[axis.id] === l ? 'on' : ''} aria-pressed={picks[axis.id] === l} onClick={() => pick(axis, l)}>I’m {l === 'T' || l === 'J' || l === 'P' ? 'a' : 'an'} {l}</button>)}
        </div>
      </div>
    ) : <p className="you-quiet">MBTI, tentative. From your answers and what you’ve recorded, not a personality test. Tap a letter to see why, or to change it.</p>}
    {q && !axis && <div className="you-q" data-testid="you-question">
      <p>{q.text}</p>
      <div className="study-opts"><button type="button" onClick={() => answer('a')}>{q.a}</button><button type="button" onClick={() => answer('b')}>{q.b}</button><button type="button" onClick={() => answer('c')}>Both, or it depends</button><button type="button" onClick={() => answer('s')}>Skip</button></div>
    </div>}
    <p className="you-quiet">{why}</p>
    <button type="button" className="you-not" data-testid="type-away" onClick={onAway}>Not for me</button>
  </>
}

export default function YouCard({ profile, told, onTell, fb, mark, texts, checkins, webRows, today }) {
  const parts = useMemo(() => (profile?.sections || []).map(s => s.id), [profile])
  // Decided once a visit, so only your own taps change it while you're here.
  const held = useRef(null), form = useRef('')
  const { box, seen, opened } = useSeen(today, form, !!held.current)
  const [, again] = useState(0)
  useEffect(() => { if (seen && profile && !held.current) { held.current = { told, seen }; again(n => n + 1) } }, [seen, profile])   // eslint-disable-line react-hooks/exhaustive-deps
  const start = held.current
  // Answering or opening the type mid-visit doesn't move it until next time.
  const taste = useMemo(() => start && tasteOf({ texts, checkins, webRows, seen: start.seen, told: { ...start.told, form: told.form, type: told.type }, parts }), [start, texts, checkins, webRows, told.form, told.type, parts])
  if (!profile || !taste) return null
  form.current = taste.form
  const sections = taste.order.map(id => profile.sections.find(s => s.id === id))
    .map(s => ({ ...s, all: s.lines, lines: s.lines.filter(l => fb[l.id] !== 'no'), hidden: s.lines.filter(l => fb[l.id] === 'no').length }))
  const type = <TypeView type={profile.type} told={told} onTell={onTell} why={taste.typeWhy} onAway={() => onTell({ ...told, type: 'off' })} />
  return (
    <section ref={box} className={'you-card you-who form-' + taste.form} data-testid="you-who" data-form={taste.form} aria-labelledby="you-who-title">
      <h3 id="you-who-title">Bloom’s picture of you</h3>
      {taste.type === 'lead' && <div data-testid="who-type">{type}</div>}
      {sections.map(s => (
        <details key={s.id} className="you-part" data-testid={'who-' + s.id} onToggle={e => { if (e.currentTarget.open) opened(s.id) }}>
          <summary><span className="you-part-name">{s.name}</span><First lines={s.lines} form={taste.form} /></summary>
          {s.lines.map((l, i) => <div key={l.id} className="you-part-line">
            {(i > 0 || taste.form !== 'words') && <p>{l.text}</p>}
            <p className="you-quiet">{l.basis}</p>
            <button type="button" className="you-not" onClick={() => mark(l.id, 'no')} aria-label={`Not me: ${l.text}`}>Not me</button>
          </div>)}
          {s.hidden > 0 && <button type="button" className="you-not" onClick={() => s.all.forEach(l => { if (fb[l.id] === 'no') mark(l.id, 'no') })}>Put back {s.hidden} hidden</button>}
        </details>
      ))}
      {taste.type === 'fold' && <details className="you-part" data-testid="who-type" onToggle={e => { if (e.currentTarget.open) opened('type') }}>
        <summary><span className="you-part-name">Personality type</span><span className="you-part-first">{profile.type.known ? `${profile.type.letters} so far, tentative` : 'Not enough to guess from yet'}</span></summary>
        {type}
      </details>}
      <div className="you-foot">
        <p className="you-quiet" data-testid="who-why">Shown as {FORM_NAMES[taste.form]} because {taste.formWhy}. From the last 60 days, worked out on this device.</p>
        <button type="button" className="you-not" data-testid="who-form" onClick={() => onTell({ ...told, form: nextForm(taste.form) })}>Show it as {FORM_NAMES[nextForm(taste.form)]}</button>
        {taste.type === 'off' && <button type="button" className="you-not" data-testid="type-back" onClick={() => onTell({ ...told, type: 'lead' })}>Show personality type</button>}
      </div>
    </section>
  )
}
