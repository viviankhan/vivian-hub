// src/components/GrowField.jsx
// A text field that starts at one line, wraps, and grows to show everything in
// it. Used for steps in the task sheet. For lists and bold, RichField.jsx.
import { useLayoutEffect, useRef } from 'react'

export default function GrowField({ value, onChange, style, ...rest }) {
  const ref = useRef(null)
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
  })
  return (
    <textarea {...rest} ref={ref} rows={1} value={value} onChange={onChange}
      style={{ lineHeight:1.4, ...style, boxSizing:'border-box', resize:'none', overflow:'hidden', minHeight:0 }} />
  )
}
