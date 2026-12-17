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
import { useEffect, useRef, useState } from 'react'

// `count` is how many rows can be deleted; the ×s go away once there are none.
export function usePickerRemoveMode(count = Infinity) {
  const [shown, setShown] = useState(false)
  useEffect(() => { if (shown && !count) setShown(false) }, [shown, count])
  useEffect(() => {
    if (!shown) return
    // Escape puts the list back before it can close the sheet around it.
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); setShown(false) } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [shown])
  return { shown, setShown, done: () => setShown(false) }
}

export function usePickerRemove(enabled, mode = null) {
  const own = useState(false)
  const [shown, setShown] = mode ? [mode.shown, mode.setShown] : own
  const press = useRef(null)
  const suppress = useRef(false)
  const stop = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
  }
  useEffect(() => () => { if (press.current) clearTimeout(press.current.timer) }, [])
  if (!enabled) return { shown: false, buttonProps: {}, toggle: () => {}, allow: () => true }
  const reveal = () => {
    suppress.current = true
    setShown(true)
    try { navigator.vibrate?.(12) } catch {}
  }
  return {
    shown,
    toggle: () => setShown(v => !v),
    allow: event => {
      if (suppress.current) {
        // Consume the click emitted after a held tap without consuming keyboard clicks.
        suppress.current = false
        if (!(event.detail === 0 && !event.nativeEvent?.pointerType)) return false
      }
      // While the ×s show, a tap on a row puts the list back; it never opens the row.
      if (shown) { setShown(false); return false }
      return true
    },
    buttonProps: {
      className: 'picker-hold-target',
      onPointerDown: e => {
        stop()
        if (!e.isPrimary || e.button !== 0) return
        suppress.current = false
        press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(reveal, 500) }
      },
      onPointerMove: e => {
        const p = press.current
        if (p && (p.id === e.pointerId || p.id === 'touch') && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) stop()
      },
      onPointerUp: stop,
      // A finger's press is ended by the touch events below: the browser can
      // cancel the pointer as a long press starts, which isn't a lift.
      onPointerLeave: e => { if (e.pointerType !== 'touch') stop() },
      onPointerCancel: e => { if (e.pointerType !== 'touch') stop() },
      onTouchStart: e => {
        const t = e.touches?.[0]
        if (!t || e.touches.length > 1) { stop(); return }
        if (press.current) return
        suppress.current = false
        press.current = { id: 'touch', x: t.clientX, y: t.clientY, timer: setTimeout(reveal, 500) }
      },
      onTouchMove: e => {
        const p = press.current, t = e.touches?.[0]
        if (p && t && Math.hypot(t.clientX - p.x, t.clientY - p.y) > 10) stop()
      },
      onTouchEnd: stop,
      onTouchCancel: stop,
      onContextMenu: e => { e.preventDefault(); stop(); reveal() },
      onKeyDown: e => {
        if (e.key === 'Escape' && shown) { e.stopPropagation(); setShown(false) }
      },
    },
  }
}

// The button at the end of a row: ⋯ until the ×s show, then × (delete).
// `quiet` leaves the ⋯ out, for rows that already have buttons of their own.
export function PickerRemoveButton({ control, label, verb = 'Remove', onRemove, quiet = false }) {
  if (quiet && !control.shown) return null
  const action = control.shown ? verb : 'Actions for'
  return <button type="button" className="picker-remove-action" data-revealed={control.shown}
    aria-label={action + ' ' + label}
    onClick={e => { e.stopPropagation(); control.shown ? onRemove() : control.toggle() }}>
    <span aria-hidden="true">{control.shown ? '×' : '⋯'}</span>
  </button>
}

// Above a list while its ×s show.
export function PickerRemoveBar({ mode }) {
  if (!mode?.shown) return null
  return <div className="picker-remove-bar" data-testid="picker-remove-bar">
    <span>Tap × to delete.</span>
    <button type="button" className="picker-remove-done" data-testid="picker-remove-done"
      onClick={e => { e.stopPropagation(); mode.done() }}>Done</button>
  </div>
}
