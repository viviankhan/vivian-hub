import { createContext, useContext, useMemo, useState } from 'react'
import { AskFrame, MomentSheet, momentValues } from './DayRail.jsx'
import { isActive } from '../lib/wellness.js'

export function SleepSheetClose({ onClose, label = 'Close bedtime' }) {
  return <button type="button" className="sleep-sheet-close" aria-label={label} data-testid="sleep-sheet-close" onClick={onClose}>×</button>
}

// The blob's own sheet (AskFrame in DayRail.jsx), for a question with answers of
// its own. Who opened it says how it closes: a tap outside leaves the question
// for later, and × means don't ask that one again.
export const AskClose = createContext(null)
export function PromptSheet({ title, sub, testId, onClose, children }) {
  const by = useContext(AskClose), close = onClose || by?.close
  return <AskFrame title={title} sub={sub} testId={testId} onClose={close} onNo={onClose || by?.no || close}>{children}</AskFrame>
}

export default function PromptCheckIn({ title, reason, pastAt, eventFirst = false, testId, saveId, checkInProps, onSave, onLater, onNever, onClose,
  laterId, neverId, laterLabel = 'Not now', neverLabel = 'Not today', children, extra, allowEmpty }) {
  return (
    <PromptSheet title={title} sub={reason} testId={testId} onClose={onClose}>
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
  const { effects, episodes } = checkInProps
  const byId = useMemo(() => new Map(effects.map(fx => [fx.id, fx])), [effects])
  const past = Number.isFinite(pastAt)
  const then = past && view === 'then'
  const thenValues = momentValues(thenDraft)
  const nowValues = momentValues(nowDraft)
  const any = v => !!v.mood || v.conditions.length > 0
  const clash = nowValues.conditions.some(c => isActive(episodes, c.effectId))
  const ready = !clash && (allowEmpty || any(nowValues) || (past && any(thenValues)))
  const log = () => {
    const moments = []
    if (past && any(thenValues)) moments.push({ ...thenValues, aboutAt: pastAt })
    if (any(nowValues)) moments.push(nowValues)
    onSave(moments)
  }
  return (
    <>
      {past && (
        <div className="check-in-perspectives" role="group" aria-label="Which time are you checking in about?">
          <button type="button" aria-pressed={then} className={then ? 'on' : ''} onClick={() => setView('then')}>{eventFirst ? 'About this event' : 'About that time'}</button>
          <button type="button" aria-pressed={!then} className={!then ? 'on' : ''} onClick={() => setView('now')}>Right now</button>
        </div>
      )}
      {then && <div className="mind-sub">{new Date(pastAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</div>}
      <MomentSheet key={then ? 'then' : 'now'} inSheet isToday={!then} retrospective={then} byId={byId} {...checkInProps}
        draft={then ? thenDraft : nowDraft} onDraftChange={then ? setThenDraft : setNowDraft} />
      {extra}
      {clash && <div className="mind-sub" role="status">That condition is already running. Clear it from “Right now” before saving.</div>}
      <div className="rail-save"><button type="button" className="rail-log" data-testid={saveId} disabled={!ready} onClick={log}>{eventFirst && then && !any(nowValues) ? 'Save event check-in' : 'Save check-in'}</button></div>
    </>
  )
}
