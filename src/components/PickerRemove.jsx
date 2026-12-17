import { useEffect, useRef, useState } from 'react'

// The button beside each selectable item stays reachable without a gesture.
export function usePickerRemove(enabled) {
  const [shown, setShown] = useState(false)
  const press = useRef(null)
  const suppress = useRef(false)
  const stop = () => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
  }
  useEffect(() => () => { if (press.current) clearTimeout(press.current.timer) }, [])
  if (!enabled) return { shown: false, buttonProps: {}, toggle: () => {}, allow: () => true }
  const reveal = () => { suppress.current = true; setShown(true) }
  return {
    shown,
    toggle: () => setShown(v => !v),
    allow: event => {
      if (!suppress.current) return true
      // Consume the click emitted after a held tap without consuming keyboard clicks.
      suppress.current = false
      return event.detail === 0 && !event.nativeEvent?.pointerType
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
        if (p?.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) stop()
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      onContextMenu: e => { e.preventDefault(); stop(); reveal() },
      onKeyDown: e => {
        if (e.key === 'Escape' && shown) { e.stopPropagation(); setShown(false) }
      },
    },
  }
}

export function PickerRemoveButton({ control, label, verb = 'Remove', onRemove }) {
  const action = control.shown ? verb : 'Actions for'
  return <button type="button" className="picker-remove-action" data-revealed={control.shown}
    aria-label={action + ' ' + label}
    onClick={() => control.shown ? onRemove() : control.toggle()}>
    <span aria-hidden="true">{control.shown ? '×' : '⋯'}</span>
  </button>
}
