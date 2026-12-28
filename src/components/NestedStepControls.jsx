import { addWords } from './addWords.js'
import { useEffect, useRef, useState } from 'react'
import StepMinutes from './StepMinutes.jsx'
import { useDragReorder } from '../lib/reorder.js'
import { useRename } from './useRename.jsx'
import './nestedSteps.css'

// A step's name as a box to type in, after Rename in its ⋯: Enter or tapping away
// keeps it (onSave), Escape leaves it. Either way it closes (onClose). The same
// rename as a record's folder (useRename, TrackerFolder.jsx). Anything else on it
// (className, data-testid, onPointerDown) goes on the box.
export function StepNameBox({ value, onSave, onClose, style = undefined, ...rest }) {
  const naming = useRename(value, onSave, { startOpen: true, onClose })
  return naming.field(style, rest)
}

// While something is open, a tap anywhere outside it only closes it: whatever
// was under the finger doesn't get the tap. The Undo note still does.
export function useOutside(box, open, close) {
  const cb = useRef(close)
  cb.current = close
  useEffect(() => {
    if (!open) return
    const out = (e) => !(e.target instanceof Element && (box.current?.contains(e.target) || e.target.closest('.bloom-undo-toast')))
    const down = (e) => { if (out(e)) e.stopPropagation() }
    const click = (e) => { if (out(e)) { e.stopPropagation(); e.preventDefault(); cb.current() } }
    const key = (e) => { if (e.key === 'Escape') cb.current() }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('click', click, true)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('click', click, true); window.removeEventListener('keydown', key) }
  }, [open])
}

// The steps inside a step in the task sheet, and every step in Focus. Hold one and
// drag it up or down to change their order. `row(c, hold)` draws one; `hold` goes
// on what you press. No `onReorder`: they stay put.
export function NestedStepRows({ items, onReorder, row, className = 'editor-nested-row', scrolls = false }) {
  const byId = new Map(items.map(c => [c.id, c]))
  const drag = useDragReorder({ ids: items.map(c => c.id), onReorder: (ids, id) => onReorder(ids.map(x => byId.get(x)), byId.get(id)), disabled: !onReorder || items.length < 2, scrolls })
  return drag.order.map(id => {
    const { ref, ...hold } = drag.itemProps(id)
    return <div key={id} ref={ref} className={`${className}${drag.dragId === id ? ' lifted' : ''}`}>{row(byId.get(id), drag.disabled ? {} : hold)}</div>
  })
}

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
// `startOpen`, `onClose`: opened from a step's ⋯ instead of its own +.
// `onDraft`: told what is typed so far, for a screen that may close first.
export function NestedStepEntry({ label, items = [], onAdd, ask = false, variant = 'timeline', onDraft = null, startOpen = false, onClose = null }) {
  const [open, setOpen] = useState(startOpen)
  const [draft, setDraft] = useState('')
  const [when, setWhen] = useState(false)
  const type = (v) => { setDraft(v); onDraft?.(v) }
  const close = () => { setOpen(false); type(''); setWhen(false); onClose?.() }
  if (!open) return <button type="button" data-testid={variant === 'editor' ? 'editor-nested-add' : 'timeline-nested-add'} className={`nested-step-add nested-step-add--${variant}`}
    aria-label={`Add nested step to ${label}`} title="Add nested step"
    onClick={e => { e.stopPropagation(); setOpen(true) }}
    >{variant === 'editor' ? `+ ${addWords(label, items, 'step inside')}` : '+'}</button>
  if (when) return <div className="step-menu" data-testid="step-scope" onClick={e => e.stopPropagation()}>
    <StepScope heading="Add this step to your routine?" onCancel={close} onPick={scope => { onAdd(draft.trim(), scope); close() }} />
  </div>
  return <form className="nested-step-form" onClick={e => e.stopPropagation()} onSubmit={e => {
    e.preventDefault(); const t = draft.trim(); if (!t) return
    if (ask) setWhen(true); else { onAdd(t); close() }
  }}>
    <input autoFocus value={draft} onChange={e => type(e.target.value)} aria-label={`New nested step for ${label}`}
      placeholder="New nested step" />
    <button type="submit" disabled={!draft.trim()} >Add</button>
    <button type="button" onClick={close} aria-label="Cancel adding step">✕</button>
  </form>
}

// What you can do with a step, on Today's checklist and in Focus. It opens in its own
// space under the step, over nothing. `ask`: a repeating task, so moving it
// asks for which days; `askRemove`: so does removing it, onRemove(scope).
// `own`: one of the task's own steps on Today; `onAdd`: to put a step inside it
// (`onAddTap` instead: the screen opens its own box for that, as Focus does).
// `time`: { minutes, onSave } to offer Set time. `onRename`: to offer Rename; the
// screen then shows the name as a box (StepNameBox). No `onRemove`: no Remove.
export function NestedStepMenu({ label, items = [], parent = '', ask = false, askRemove = false, own = false, onOwnStep = null, onAdd = null, onAddTap = null, onRename = null, onRemove = null, time = null }) {
  const [mode, setMode] = useState(null)   // null | 'menu' | 'when' | 'remove' | 'time' | 'add'
  const box = useRef(null)
  const close = () => setMode(null)
  useOutside(box, !!mode && mode !== 'add', close)
  useEffect(() => { if (mode) box.current?.scrollIntoView({ block: 'nearest' }) }, [mode])
  const row = (fn, words, extra = {}) => <button type="button" className="step-menu-row" onClick={e => { e.stopPropagation(); fn() }} {...extra}>{words}</button>
  if (mode === 'add') return <NestedStepEntry startOpen label={label} ask={ask} onAdd={onAdd} onClose={close} />
  return <>
    <button type="button" className={`nested-step-more${own ? ' nested-step-more--own' : ''}`} data-testid="nested-step-more" aria-expanded={!!mode} aria-label={`Change ${label}`}
      onClick={e => { e.stopPropagation(); setMode('menu') }}>⋯</button>
    {mode && <div ref={box} role="group" aria-label={`Change ${label}`} className="step-menu step-menu--under" data-testid="nested-step-menu" onClick={e => e.stopPropagation()}>
      {mode === 'when' ? <StepScope heading="Change this routine?" onCancel={close} onPick={scope => { close(); onOwnStep(scope) }} />
        : mode === 'remove' ? <StepScope heading={`Remove ${label}?`} onCancel={close} onPick={scope => { close(); onRemove(scope) }} />
        : mode === 'time' ? <div className="step-menu-time"><StepMinutes startOpen label={label} minutes={time.minutes} explicit={time.minutes}
            onSave={v => { close(); time.onSave(v) }} onCancel={close} /></div>
        : <>
          {onRename && row(() => { close(); onRename() }, 'Rename', { 'aria-label': `Rename ${label}` })}
          {time && row(() => setMode('time'), 'Set time')}
          {onOwnStep && row(() => { if (ask) setMode('when'); else { close(); onOwnStep() } }, 'Move out', { 'aria-label': `Move ${label} out of ${parent}` })}
          {(onAddTap || onAdd) && row(() => { if (onAddTap) { close(); onAddTap() } else setMode('add') }, addWords(label, items, 'a step inside'))}
          {onRemove && row(() => { if (askRemove) setMode('remove'); else { close(); onRemove() } }, 'Remove', { 'data-remove': '' })}
        </>}
    </div>}
  </>
}

// A step that lists several things can become that many. Offered once, under
// it, and only done if you say so.
export function SplitOffer({ words, onSplit, onKeep }) {
  // Whether its choices are in the strip where Today's round buttons and the
  // layers arrow float.
  const box = useRef(null)
  const [under, setUnder] = useState(false)
  useEffect(() => {
    const inIt = new Set()
    const watch = new IntersectionObserver(seen => {
      for (const s of seen) if (s.isIntersecting) inIt.add(s.target); else inIt.delete(s.target)
      setUnder(inIt.size > 0)
    }, { rootMargin: `-${Math.max(0, window.innerHeight - 360)}px 0px -70px 0px` })
    box.current?.querySelectorAll('button').forEach(b => watch.observe(b))
    return () => watch.disconnect()
  }, [])
  return <div ref={box} data-under={under ? '' : undefined} className="step-menu step-split" data-testid="split-offer" onClick={e => e.stopPropagation()}>
    <div className="step-menu-head"><span>Split this into {words.length} steps?</span></div>
    <ul>{words.map(w => <li key={w}>{w}</li>)}</ul>
    <button type="button" className="step-menu-row" onClick={onSplit}>Split</button>
    <button type="button" className="step-menu-row" onClick={onKeep}>Keep together</button>
  </div>
}
