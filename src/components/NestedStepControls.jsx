import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import StepMinutes from './StepMinutes.jsx'
import './nestedSteps.css'

// Which days a change to a repeating task is for. Nothing is chosen until one
// is tapped. onPick('today' | 'later').
export function StepScope({ heading, onPick, onCancel }) {
  return <>
    <div className="step-menu-head"><span>{heading}</span>
      <button type="button" onClick={e => { e.stopPropagation(); onCancel() }}>Cancel</button></div>
    <button type="button" className="step-menu-row" onClick={e => { e.stopPropagation(); onPick('today') }}>Just today</button>
    <button type="button" className="step-menu-row" onClick={e => { e.stopPropagation(); onPick('later') }}>Today and later days</button>
  </>
}

// `ask`: on a repeating task, which days it is for. onAdd(text, scope).
export function NestedStepEntry({ label, onAdd, ask = false, variant = 'timeline' }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [when, setWhen] = useState(false)
  const close = () => { setOpen(false); setDraft(''); setWhen(false) }
  if (!open) return <button type="button" data-testid={variant === 'editor' ? 'editor-nested-add' : 'timeline-nested-add'} className={`nested-step-add nested-step-add--${variant}`}
    aria-label={`Add nested step to ${label}`} title="Add nested step"
    onClick={e => { e.stopPropagation(); setOpen(true) }}
    >{variant === 'editor' ? '+ Add step inside' : '+'}</button>
  if (when) return <div className="step-menu step-menu--inline" data-testid="step-scope" onClick={e => e.stopPropagation()}>
    <StepScope heading="Add this step to your routine?" onCancel={close} onPick={scope => { onAdd(draft.trim(), scope); close() }} />
  </div>
  return <form className="nested-step-form" onClick={e => e.stopPropagation()} onSubmit={e => {
    e.preventDefault(); const t = draft.trim(); if (!t) return
    if (ask) setWhen(true); else { onAdd(t); close() }
  }}>
    <input autoFocus value={draft} onChange={e => setDraft(e.target.value)} aria-label={`New nested step for ${label}`}
      placeholder="New nested step" />
    <button type="submit" disabled={!draft.trim()} >Add</button>
    <button type="button" onClick={close} aria-label="Cancel adding step">✕</button>
  </form>
}

// What you can do with a step that sits inside another. It lies over the
// screen beside its ⋯, so nothing under it moves; a tap anywhere else only
// closes it. `ask`: a repeating task, so moving it asks for which days.
// `time`: { minutes, onSave } to offer Set time.
export function NestedStepMenu({ label, parent = '', ask = false, onOwnStep = null, onRemove, time = null }) {
  const [mode, setMode] = useState(null)   // null | 'menu' | 'when' | 'time'
  const [at, setAt] = useState(null)
  const dots = useRef(null), box = useRef(null)
  const close = () => { setMode(null); setAt(null); dots.current?.focus({ preventScroll: true }) }
  useLayoutEffect(() => {
    if (!mode) return
    const place = () => {
      const r = dots.current?.getBoundingClientRect(), b = box.current
      if (!r || !b) return
      const vh = window.visualViewport?.height || window.innerHeight, w = b.offsetWidth, h = b.offsetHeight
      const top = r.bottom + 4 + h <= vh - 12 ? r.bottom + 4 : r.top - 4 - h
      setAt({ left: Math.max(12, Math.min(r.right - w, window.innerWidth - w - 12)), top: Math.max(12, Math.min(top, vh - h - 12)) })
    }
    place()
    window.addEventListener('resize', place)
    window.visualViewport?.addEventListener('resize', place)
    return () => { window.removeEventListener('resize', place); window.visualViewport?.removeEventListener('resize', place) }
  }, [mode])
  useEffect(() => {
    if (!mode) return
    if (mode !== 'time') box.current?.focus({ preventScroll: true })
    const key = (e) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [mode])
  const row = (fn, words, extra = {}) => <button type="button" className="step-menu-row" onClick={e => { e.stopPropagation(); fn() }} {...extra}>{words}</button>
  return <>
    <button ref={dots} type="button" className="nested-step-more" data-testid="nested-step-more" aria-expanded={!!mode} aria-label={`Change ${label}`}
      onClick={e => { e.stopPropagation(); setMode('menu') }}>⋯</button>
    {mode && createPortal(
      <div className="step-menu-scrim" data-testid="step-menu-scrim" onClick={e => { e.stopPropagation(); close() }}>
        <div ref={box} tabIndex={-1} role="dialog" aria-label={`Change ${label}`} className="step-menu" data-testid="nested-step-menu"
          style={{ left: at?.left ?? 12, top: at?.top ?? 12, visibility: at ? 'visible' : 'hidden' }} onClick={e => e.stopPropagation()}>
          {mode === 'when' ? <StepScope heading="Change this routine?" onCancel={close} onPick={scope => { close(); onOwnStep(scope) }} />
            : mode === 'time' ? <div className="step-menu-time"><StepMinutes startOpen label={label} minutes={time.minutes} explicit={time.minutes}
                onSave={v => { close(); time.onSave(v) }} onCancel={close} /></div>
            : <>
              {time && row(() => setMode('time'), 'Set time')}
              {onOwnStep && row(() => { if (ask) setMode('when'); else { close(); onOwnStep() } }, 'Move out', { 'aria-label': `Move ${label} out of ${parent}` })}
              {row(() => { close(); onRemove() }, 'Remove', { 'data-remove': '' })}
            </>}
        </div>
      </div>, document.body)}
  </>
}

// A step that lists several things can become that many. Offered once, under
// it, and only done if you say so.
export function SplitOffer({ words, onSplit, onKeep }) {
  return <div className="step-menu step-menu--inline step-split" data-testid="split-offer" onClick={e => e.stopPropagation()}>
    <div className="step-menu-head"><span>Split this into {words.length} steps?</span></div>
    <ul>{words.map(w => <li key={w}>{w}</li>)}</ul>
    <div className="step-split-btns">
      <button type="button" onClick={onSplit}>Split</button>
      <button type="button" onClick={onKeep}>Keep together</button>
    </div>
  </div>
}
