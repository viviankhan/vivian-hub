// src/components/PickerRemove.jsx
// Hold to delete, in lists that sit in menus and sheets (Saved tasks, Inbox
// tasks, the add sheet's saved-task presets). Vivian (2026-12-17): "Tap and
// holding to show xs and delete them would be good."
//
//   const mode = usePickerRemoveMode(rows)      one per list
//   const control = usePickerRemove(true, mode) one per row
//   <button {...control.buttonProps} onClick={e => { if (control.allow(e)) open() }}>
//   <PickerRemoveButton control={control} label="Walk Prince" onRemove={...} />
//   <PickerRemoveBar mode={mode} />             "Tap × to delete" and Done
//
// Holding any row for half a second shows a × on every row of that list; × deletes
// the row without opening it. The tap that ends a hold never opens the row, and a
// finger that moves (a scroll) is not a hold. While the ×s show, a tap on a row,
// Done, or Escape puts the list back. Each row also has a ⋯ that does the same
// as a hold, so it can be done without a gesture or from the keyboard.
// Without `mode` a row keeps its own × (one row at a time).
//
// <HoldRow> is the same hold for a whole row, card or tile. A row whose delete
// asks first passes `onHold`, and holding opens that same question instead of
// the ×s; without it, holding shows the ×s as above. A press that starts on
// something inside the row (a button, a field, a photo) is left to that thing.
import { useEffect, useRef, useState } from 'react'

// `count` is how many rows can be deleted; the ×s go away once there are none.
export function usePickerRemoveMode(count = Infinity) {
  const [shown, setShown] = useState(false)
  const holdClick = useRef(false)
  useEffect(() => { if (shown && !count) setShown(false) }, [shown, count])
  useEffect(() => {
    if (!shown) return
    // Escape puts the list back before it can close the sheet around it.
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); setShown(false) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [shown])
  return { shown, setShown, holdClick, done: () => setShown(false) }
}

// A press on a button, field, link or photo inside the row, or in a window the
// row opened, belongs to that and is never a hold on the row.
const INNER = 'button, a, input, textarea, select, label, summary, [role="switch"], [contenteditable="true"], .photo-row'
const onInner = e => {
  const row = e.currentTarget, el = e.target
  if (!row.contains(el)) return true
  const inner = el.closest?.(INNER)
  return !!inner && inner !== row && row.contains(inner)
}

// Showing the ×s moves the list, so the finger can come up over something else:
// a folder, or a button outside the list. That one tap is swallowed wherever it
// lands. A new press, or a click from the keyboard, is a click of its own.
function swallowRelease() {
  const off = () => {
    window.removeEventListener('click', eat, true)
    for (const k of ['pointerdown', 'touchstart']) window.removeEventListener(k, off, true)
  }
  const eat = e => {
    if (e.detail === 0 && !e.pointerType) return
    off(); e.preventDefault(); e.stopPropagation()
  }
  window.addEventListener('click', eat, true)
  for (const k of ['pointerdown', 'touchstart']) window.addEventListener(k, off, true)
}

export function usePickerRemove(enabled, mode = null, onHold = null) {
  const own = useState(false)
  const [shown, setShown] = mode ? [mode.shown, mode.setShown] : own
  const press = useRef(null)
  const held = useRef(false)   // this press has already counted as a hold
  const ownHoldClick = useRef(false)
  const suppress = mode?.holdClick ?? ownHoldClick
  const newPointer = e => { if (e.isPrimary && e.button === 0) suppress.current = false }
  const newTouch = e => { if (e.touches?.length === 1) suppress.current = false }
  const consumeHoldClick = event => {
    if (!suppress.current) return false
    suppress.current = false
    // Reflow can aim the release at a different row or its ×. A keyboard
    // click or a deliberate new press isn't the click from the held gesture.
    return !(event.detail === 0 && !event.nativeEvent?.pointerType)
  }
  const ownedPointer = e => press.current && press.current.id === e.pointerId
  const stop = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
  }
  useEffect(() => () => { if (press.current) clearTimeout(press.current.timer) }, [])
  if (!enabled) return {
    shown: false, buttonProps: { onPointerDown:newPointer, onTouchStart:newTouch },
    toggle: () => {}, allow: e => !consumeHoldClick(e),
  }
  const reveal = () => {
    if (held.current) return
    held.current = true
    suppress.current = true
    swallowRelease()
    try { navigator.vibrate?.(12) } catch {}
    if (onHold) onHold(); else setShown(true)
  }
  return {
    shown,
    toggle: () => setShown(v => !v),
    consumeHoldClick, newPointer, newTouch,
    allow: event => {
      if (consumeHoldClick(event)) return false
      // While the ×s show, a tap on a row puts the list back; it never opens the row.
      if (shown) { setShown(false); return false }
      return true
    },
    buttonProps: {
      className: 'picker-hold-target',
      onPointerDown: e => {
        if (onInner(e)) return
        if (!press.current) held.current = false
        if (!e.isPrimary || e.button !== 0) return
        if (press.current?.touch && e.pointerType !== 'touch') return
        stop()
        suppress.current = false
        press.current = { id: e.pointerId, touch: e.pointerType === 'touch', x: e.clientX, y: e.clientY, timer: setTimeout(reveal, 500) }
      },
      onPointerMove: e => {
        const p = press.current
        if (ownedPointer(e) && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) stop()
      },
      onPointerUp: e => { if (ownedPointer(e)) stop() },
      // Only the initiating pointer can end a mouse/pen hold. Browsers can
      // send a mouse leave while a finger is still down, or cancel the touch
      // pointer without lifting a finger. The real touch events handle that.
      onPointerLeave: e => { if (ownedPointer(e) && !press.current.touch) stop() },
      onPointerCancel: e => { if (ownedPointer(e) && !press.current.touch) stop() },
      onTouchStart: e => {
        if (onInner(e)) return
        const t = e.touches?.[0]
        if (!t || e.touches.length > 1) { if (press.current?.touch) stop(); return }
        if (press.current) return
        held.current = false
        suppress.current = false
        press.current = { id: null, touch: true, x: t.clientX, y: t.clientY, timer: setTimeout(reveal, 500) }
      },
      onTouchMove: e => {
        const p = press.current, t = e.touches?.[0]
        if (p?.touch && t && Math.hypot(t.clientX - p.x, t.clientY - p.y) > 10) stop()
      },
      onTouchEnd: () => { if (press.current?.touch) stop() },
      onTouchCancel: () => { if (press.current?.touch) stop() },
      // Android sends this for the same press the timer above already counted.
      onContextMenu: e => { if (onInner(e)) return; e.preventDefault(); stop(); reveal() },
      onKeyDown: e => {
        if (e.key === 'Escape' && shown) { e.stopPropagation(); setShown(false) }
      },
    },
  }
}

// A whole row you can hold. `children` can be a function, given the row's
// control, to swap the row's own ✕ for the × while they show.
export function HoldRow({ as: As = 'div', mode = null, onHold = null, onClick = null, className = '', children, ...rest }) {
  const control = usePickerRemove(true, mode, onHold)
  return <As {...rest} {...control.buttonProps} className={(className + ' picker-hold-target picker-hold-row').trim()}
    onClick={e => { if (!onInner(e) && control.allow(e)) onClick?.(e) }}>
    {typeof children === 'function' ? children(control) : children}
  </As>
}

// The button at the end of a row: ⋯ until the ×s show, then × (delete).
// `quiet` leaves the ⋯ out, for rows that already have buttons of their own; the
// × then sits on the row's corner. Either way, showing it never moves the row.
export function PickerRemoveButton({ control, label, verb = 'Remove', onRemove, quiet = false }) {
  if (quiet && !control.shown) return null
  const action = control.shown ? verb : 'Actions for'
  return <button type="button" className={'picker-remove-action' + (quiet ? ' on-corner' : '')} data-revealed={control.shown}
    aria-label={action + ' ' + label}
    onPointerDown={control.newPointer} onTouchStart={control.newTouch}
    onClick={e => {
      e.stopPropagation()
      if (control.consumeHoldClick?.(e)) return
      control.shown ? onRemove() : control.toggle()
    }}>
    <span aria-hidden="true">{control.shown ? '×' : '⋯'}</span>
  </button>
}

// Above a list while its ×s show.
export function PickerRemoveBar({ mode, words = 'Tap × to delete.' }) {
  if (!mode?.shown) return null
  return <div className="picker-remove-bar" data-testid="picker-remove-bar"><div>
    <span>{words}</span>
    <button type="button" className="picker-remove-done" data-testid="picker-remove-done"
      onClick={e => { e.stopPropagation(); mode.done() }}>Done</button>
  </div></div>
}
