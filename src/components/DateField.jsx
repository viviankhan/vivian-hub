// src/components/DateField.jsx
// Picking a day, everywhere but a task's own date: it reads "Sun, Dec 27", and a
// tap opens Bloom's calendar on it, never the phone's. With a keyboard it can be
// typed. `typed` is the plain box above a task's calendar: you type the digits and
// slashes are inserted for you (07252026 → 07/25/2026).
// It stores the app's canonical 'YYYY-MM-DD' string, and also accepts
// 2026-07-25 or a typed month name like "Jul 25 2026".
import { useState, useEffect, useRef } from 'react'
import MiniCalendar from './MiniCalendar.jsx'

const pad = n => String(n).padStart(2, '0')

// 'YYYY-MM-DD' → 'MM/DD/YYYY' for display; anything else passes through.
export function isoToDisplay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  return m ? `${m[2]}/${m[3]}/${m[1]}` : (iso || '')
}

// 'YYYY-MM-DD' → 'Sun, Dec 27', with the year when it isn't this one.
export function dayWords(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || ''
  const d = new Date(iso + 'T12:00')
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
}

// Format what the user is typing. Pure-digit entry is grouped as MM/DD/YYYY.
// Anything containing a letter (a month name) is left untouched so the
// natural-language parser can handle it.
function autoSlash(raw) {
  if (/[a-z]/i.test(raw)) return raw
  const d = raw.replace(/\D/g, '').slice(0, 8)
  if (d.length > 4) return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
  if (d.length > 2) return `${d.slice(0, 2)}/${d.slice(2)}`
  return d
}

// Parse a typed string → 'YYYY-MM-DD', or null when it isn't a real date yet.
// Numeric input must match a full, unambiguous shape — partial entries like
// "07/25/2" return null rather than being coerced into a wrong date.
export function parseTypedDate(raw) {
  const s = (raw || '').trim()
  if (!s) return null
  let y, mo, d, m
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) {
    y = +m[1]; mo = +m[2]; d = +m[3]
  } else if ((m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/.exec(s))) {
    mo = +m[1]; d = +m[2]; y = +m[3] < 100 ? +m[3] + 2000 : +m[3]
  } else if ((m = /^(\d{2})(\d{2})(\d{4})$/.exec(s))) {
    mo = +m[1]; d = +m[2]; y = +m[3]           // 8 bare digits: MMDDYYYY
  } else if (/[a-z]/i.test(s)) {
    // "Jul 25 2026", or "Sun, Jul 25", which is this year's.
    if (!/\d{4}/.test(s) && !/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}$/i.test(s)) return null
    const t = new Date(/\d{4}/.test(s) ? s : `${s} ${new Date().getFullYear()}`)
    if (isNaN(t.getTime())) return null
    y = t.getFullYear(); mo = t.getMonth() + 1; d = t.getDate()
  } else {
    return null                                 // numeric but incomplete
  }
  // Reject impossible dates (month 13, Feb 30, …) by round-tripping.
  const check = new Date(y, mo - 1, d)
  if (check.getFullYear() !== y || check.getMonth() !== mo - 1 || check.getDate() !== d) return null
  return `${y}-${pad(mo)}-${pad(d)}`
}

export default function DateField({ value, onChange, style, placeholder, disabled, typed = false, min = '', max = '', ...rest }) {
  const show = typed ? isoToDisplay : dayWords
  const [text, setText] = useState(() => show(value))
  const [open, setOpen] = useState(false), [toLeft, setToLeft] = useState(false)
  const wrap = useRef(null), pop = useRef(null)
  // Tracks the ISO value this field last emitted, so the effect below can tell
  // an external change apart from the echo of our own onChange — without the
  // echo, syncing `value` back into `text` would overwrite mid-typing.
  const lastEmit = useRef(value || '')

  useEffect(() => {
    if ((value || '') !== lastEmit.current) {
      setText(show(value))
      lastEmit.current = value || ''
    }
  }, [value])   // eslint-disable-line react-hooks/exhaustive-deps

  // On the right half of a phone it opens leftwards, so it stays on the screen.
  // A tap anywhere else puts it away.
  useEffect(() => {
    if (!open) return
    const r = wrap.current.getBoundingClientRect()
    setToLeft(r.left + 290 > window.innerWidth - 8 && r.right - 290 >= 8)
    pop.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const away = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  const read = (raw) => { const iso = parseTypedDate(raw); return iso && !(min && iso < min) && !(max && iso > max) ? iso : null }
  const handle = (raw) => {
    const shown = autoSlash(raw)
    setText(shown)
    const iso = read(shown)
    if (iso) { lastEmit.current = iso; onChange(iso) }
    else if (!shown.trim()) { lastEmit.current = ''; onChange('') }
    // partially typed / not yet valid: leave the stored value as-is
  }
  const pick = (iso) => { setText(show(iso)); lastEmit.current = iso; onChange(iso); setOpen(false) }

  const invalid = text.trim() !== '' && text !== show(value) && !read(text)
  const input = (more) => (
    <input
      type="text"
      inputMode={typed ? 'numeric' : 'none'}
      autoComplete="off"
      value={text}
      disabled={disabled}
      aria-invalid={invalid}
      placeholder={placeholder ?? (typed ? 'MM/DD/YYYY' : 'Pick a day')}
      onChange={e => handle(e.target.value)}
      onBlur={() => { const iso = read(text); if (iso) setText(show(iso)) }}
      {...rest}
      {...more}
      style={{ ...style, ...more?.style, ...(invalid ? { borderColor: '#EF4444' } : {}) }}
    />
  )
  if (typed) return input()
  return (
    <div ref={wrap} className="day-field" style={{ width: style?.width || '100%' }}>
      {input({ onClick: e => { if (window.matchMedia?.('(pointer: fine)').matches) e.target.select(); setOpen(true) }, style: { width: '100%', paddingRight: 34 } })}
      <button type="button" className="day-field-mark" aria-label="Pick a day" tabIndex={-1} disabled={disabled} data-on={open || undefined} onClick={() => setOpen(o => !o)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="5.5" width="16" height="15" rx="3.5"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/></svg>
      </button>
      {/* preventDefault: inside a <label>, a tap here would be sent on to the box. */}
      {open && <div ref={pop} className={`day-field-pop${toLeft ? ' left' : ''}`} data-no-swipe onClick={e => e.preventDefault()}><MiniCalendar bare value={value} min={min} max={max} onChange={pick} /></div>}
    </div>
  )
}
