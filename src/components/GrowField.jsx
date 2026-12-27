// src/components/GrowField.jsx
// A text field that starts at one line, wraps, and grows to show everything in
// it. With `lists`, "- " and "1. " carry on when Enter is pressed
// (lib/listTyping.js). Used for steps in the task sheet and for Thoughts.
import { useLayoutEffect, useRef } from 'react'
import { carryList } from '../lib/listTyping.js'

export default function GrowField({ value, onChange, style, lists = false, ...rest }) {
  const ref = useRef(null)
  const caret = useRef(null)
  // Re-measure after every render (before paint, so no flicker): collapse to 0
  // then grow to the content's scroll height. minHeight:0 is essential — the
  // global `textarea { min-height:160px }` rule would otherwise pin every
  // field to a giant 160px box.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const y = window.scrollY
    el.style.height = '0px'
    el.style.height = el.scrollHeight + (el.offsetHeight - el.clientHeight) + 'px'
    // Collapsing it near the end of the page can move the page.
    if (window.scrollY !== y) window.scrollTo(0, y)
    if (caret.current != null) { el.setSelectionRange(caret.current, caret.current); caret.current = null }
  })
  // Read from what was typed, not the key: phone keyboards don't always say which key it was.
  const type = e => {
    const el = e.target, kind = e.nativeEvent?.inputType || ''
    const enter = lists && el.value.length > value.length && /^insert(LineBreak|Paragraph|Text)$/.test(kind)
    const next = enter ? carryList(el.value, el.selectionStart) : null
    if (!next) return onChange(e)
    caret.current = next.caret
    onChange({ target: { value: next.value } })
  }
  return (
    <textarea {...rest} ref={ref} rows={1} value={value} onChange={type}
      style={{ lineHeight:1.4, ...style, boxSizing:'border-box', resize:'none', overflow:'hidden', minHeight:0 }} />
  )
}
