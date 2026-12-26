// src/components/SearchOverlay.jsx
// A full-screen search launched from the magnifier icon. It searches
// everything you have written or logged (lib/searchIndex.js): tasks with
// their notes, subtasks, people and places; repeating tasks; events; what you
// finished; the thought journal; day notes; the thoughts board; notes; mood
// check-ins; conditions; logged time; papers; saved places. Tap a result to
// read all of it, and jump to its day or its page from there. It also finds
// the app's own pages and settings (lib/appMap.js): tapping one opens it.
import { useState, useEffect, useRef, useMemo } from 'react'
import { buildIndex, searchIndex } from '../lib/searchIndex.js'
import { gatherRecallData } from '../lib/recallData.js'
import { getThoughts, getTimeLogs } from '../lib/storage.js'
import { listPapers, papersAvailable } from '../lib/papers.js'
import { getSavedPlaces } from '../lib/places.js'
import { emotionMeta } from '../lib/wellness.js'
import { APP_MAP } from '../lib/appMap.js'

// A crisp, modern magnifying-glass. Reused by the nav button too.
export function SearchIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="11" cy="11" r="7" />
      <line x1="16.5" y1="16.5" x2="21" y2="21" />
    </svg>
  )
}


// Highlight the matched substring inside a label.
function Highlighted({ text, q }) {
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (!q || i < 0) return text
  return (
    <>
      {text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}
    </>
  )
}

function fmtDate(d) {
  return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const KIND_TINT = { Task: '#4A9EB5', Block: '#4A9EB5', Repeating: '#6F9F8B', Event: '#7C3AED', Done: '#52B788', 'Thought journal': '#C98A3C', 'Day note': '#C98A3C', Thought: '#B5838D', Note: '#8896B0', 'Check-in': '#9A8FB0', Condition: '#C97A6D', Setting: '#2F6B4F', Page: '#2F6B4F', 'Time logged': '#4A9EB5', Paper: '#256d4b', Place: '#4A9EB5' }
const TAB_WORD = { calendar: 'Go to that day', thoughts: 'Open Thoughts', papers: 'Open Papers', wellness: 'Open Wellness', informatics: 'Open Insights', recurring: 'Open Recurring' }

export default function SearchOverlay({ open, onClose, commitments, events, log, notes = '', onJump, onOpenTab, onGo }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [openRow, setOpenRow] = useState(null)   // the result being read in full
  const [extra, setExtra] = useState(null)       // everything beyond the calendar, loaded when search opens
  const inputRef = useRef(null)

  // Reset + focus each time it opens, and gather the rest of your data.
  useEffect(() => {
    if (!open) return
    setQ(''); setActive(0); setOpenRow(null)
    const t = setTimeout(() => inputRef.current?.focus(), 60)
    let alive = true
    const safe = (p, fb) => Promise.resolve().then(p).catch(() => fb)
    Promise.all([safe(gatherRecallData, {}), safe(getThoughts, []), safe(getTimeLogs, []), safe(() => (papersAvailable ? listPapers() : []), [])])
      .then(([life, thoughts, timeLogs, papers]) => { if (alive) setExtra({ ...life, thoughts, timeLogs, papers: Array.isArray(papers) ? papers : [], places: (() => { try { return getSavedPlaces() } catch { return [] } })() }) })
    return () => { alive = false; clearTimeout(t) }
  }, [open])

  const index = useMemo(() => buildIndex({
    ...(extra || {}),
    // Before the rest has loaded (or if it can't), the calendar's own data still searches.
    commitments: extra?.commitments?.length ? extra.commitments : commitments,
    events, log, notes, app: notes?.trim() ? APP_MAP : APP_MAP.filter(a => a.go.settings !== 'notes'),
    emotionName: (id) => emotionMeta(id)?.name || '',
  }), [extra, commitments, events, log, notes])

  const results = useMemo(() => searchIndex(index, q, { limit: 60 }), [index, q])

  // Keep the active row in range as results change.
  useEffect(() => { setActive(0); setOpenRow(null) }, [q])

  const go = (r) => { if (!r) return; if (r.go) { onGo?.(r.go); onClose(); return } if (r.tab === 'calendar' && r.date) onJump(r.date); else if (onOpenTab && r.tab && r.tab !== 'journal' && r.tab !== 'notes') onOpenTab(r.tab); else if (r.date) onJump(r.date); onClose() }
  const choose = (r, i) => { if (!r) return; if (r.body && !r.app && openRow !== i) { setOpenRow(i); return } go(r) }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { onClose(); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); choose(results[active], active) }
  }

  if (!open) return null
  const first = q.trim().split(/\s+/)[0] || ''

  return (
    <div className="search-overlay" onClick={onClose}>
      <div className="search-panel" onClick={e => e.stopPropagation()}>
        <div className="search-bar">
          <SearchIcon />
          <input
            ref={inputRef}
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search everything…"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Search everything in Bloom" />
          <button className="search-esc" onClick={onClose}>Esc</button>
        </div>
        <div className="search-results">
          {!q && (
            <div className="search-hint">
              Searches everything: tasks and their notes, the thought journal, day notes, thoughts,<br />
              check-ins, conditions, papers, places, and the app itself: every page and setting<br />
              (try “dns”, “font”, “sign out”). Type any words, in any order.
            </div>
          )}
          {q && results.length === 0 && (
            <div className="search-empty">No matches for “{q}”{extra ? '' : ' yet (still loading the rest)'}.</div>
          )}
          {results.map((r, i) => (
            <div key={i} data-testid="search-row"
              className={`search-row ${i === active ? 'active' : ''} ${openRow === i ? 'open' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(r, i)}>
              <span className="search-kind" style={{ color: KIND_TINT[r.kind] || '#4A9EB5' }}>{r.kind === 'Done' ? '✓ Done' : r.kind}</span>
              <span className="search-label">
                <span className="search-title"><Highlighted text={r.title} q={first} /></span>
                {openRow === i
                  ? <span className="search-full" data-testid="search-full">{r.body}</span>
                  : r.snippet && r.snippet !== r.title && <span className="search-snip"><Highlighted text={r.snippet} q={first} /></span>}
                {openRow === i && (r.date || TAB_WORD[r.tab]) && r.tab !== 'journal' && r.tab !== 'notes' && (
                  <button type="button" className="search-go" onClick={(e) => { e.stopPropagation(); go(r) }}>{TAB_WORD[r.tab] || 'Go to that day'} ›</button>
                )}
              </span>
              {r.date && <span className="search-date">{fmtDate(r.date)}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
