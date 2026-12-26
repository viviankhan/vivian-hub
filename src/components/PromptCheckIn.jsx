import { useEffect, useMemo, useState } from 'react'
import { MomentSheet, momentValues } from './DayRail.jsx'
import { isActive } from '../lib/wellness.js'
import useVisibleViewport from './useVisibleViewport.js'

export function SleepSheetClose({ onClose, label = 'Close bedtime' }) {
  return <button type="button" className="sleep-sheet-close" aria-label={label} data-testid="sleep-sheet-close" onClick={onClose}>×</button>
}

// The sheet itself: the scrim, the title, and closing with Escape or ×.
export function PromptSheet({ title, kicker, testId, onClose, scrimClass = '', children }) {
  const viewport = useVisibleViewport()
  useEffect(() => {
    if (!onClose) return
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  return (
    <div className={`mind-scrim ${scrimClass}`} style={viewport}>
      <div className={`mind-sheet check-in-sheet${onClose ? " sleep-check-in" : ""}`} role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
        {onClose && <SleepSheetClose onClose={onClose} />}
        {kicker && <div className="mind-kicker">{kicker}</div>}
        <div className="mind-title">{title}</div>
        {children}
      </div>
    </div>
  )
}

export default function PromptCheckIn({ title, reason, pastAt, eventFirst = false, testId, saveId, checkInProps, onSave, onLater, onNever, onClose,
  laterId, neverId, laterLabel = 'Not now', neverLabel = 'Not today', children, extra, allowEmpty, scrimClass = '' }) {
  return (
    <PromptSheet title={title} kicker="Check-in" testId={testId} onClose={onClose} scrimClass={scrimClass}>
      {reason && <div className="mind-sub">{reason}</div>}
      {children}
      <PromptMoments pastAt={pastAt} eventFirst={eventFirst} checkInProps={checkInProps} onSave={onSave} saveId={saveId} extra={extra} allowEmpty={allowEmpty} />
      <div className="mind-links">
        <button type="button" className="mind-link" data-testid={laterId} onClick={onLater}>{laterLabel}</button>
        {onNever && <button type="button" className="mind-link" data-testid={neverId} onClick={onNever}>{neverLabel}</button>}
      </div>
    </PromptSheet>
  )
}

function PromptMoments({ pastAt, eventFirst, checkInProps, onSave, saveId, extra, allowEmpty = false }) {
  const [view, setView] = useState(eventFirst ? 'then' : 'now')
  const [thenDraft, setThenDraft] = useState({})
  const [nowDraft, setNowDraft] = useState({})
  const [full, setFull] = useState(false)   // "Add details" was tapped: the rest of the form, and a save button
  const { effects, episodes } = checkInProps
  const byId = useMemo(() => new Map(effects.map(fx => [fx.id, fx])), [effects])
  const past = Number.isFinite(pastAt)
  const then = past && view === 'then'
  const thenValues = momentValues(thenDraft)
  const nowValues = momentValues(nowDraft)
  const clash = nowValues.condition && isActive(episodes, nowValues.condition.effectId)
  const ready = !clash && (allowEmpty || nowValues.mood || nowValues.condition || (past && (thenValues.mood || thenValues.condition)))
  const log = () => {
    const moments = []
    if (past && (thenValues.mood || thenValues.condition)) moments.push({ ...thenValues, aboutAt: pastAt })
    if (nowValues.mood || nowValues.condition) moments.push(nowValues)
    onSave(moments)
  }
  // One tap: that alone, at the time on screen.
  const logQuick = (moment) => onSave([then ? { ...moment, aboutAt: pastAt } : moment], { quick: true })
  return (
    <>
      {past && (
        <div className="check-in-perspectives" role="group" aria-label="Which time are you checking in about?">
          <button type="button" aria-pressed={then} className={then ? 'on' : ''} onClick={() => setView('then')}>{eventFirst ? 'About this event' : 'About that time'}</button>
          <button type="button" aria-pressed={!then} className={!then ? 'on' : ''} onClick={() => setView('now')}>Right now</button>
        </div>
      )}
      {then && <div className="mind-sub">{new Date(pastAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</div>}
      <MomentSheet key={then ? 'then' : 'now'} inSheet isToday={!then} retrospective={then} byId={byId} {...checkInProps} full={full} onFull={() => setFull(true)} onQuick={logQuick}
        draft={then ? thenDraft : nowDraft} onDraftChange={then ? setThenDraft : setNowDraft} />
      {extra}
      {clash && <div className="mind-sub" role="status">That condition is already running. Clear it from “Right now” before saving.</div>}
      {(full || allowEmpty) && <button type="button" className="rail-log" data-testid={saveId} disabled={!ready} onClick={log}>{eventFirst && then && !nowValues.mood && !nowValues.condition ? 'Save event check-in' : 'Save check-in'}</button>}
    </>
  )
}
