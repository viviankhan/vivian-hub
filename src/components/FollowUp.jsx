// src/components/FollowUp.jsx
// "How did it go?" for an exam or an interview, as one of the quiet lines on
// Today (lib/followUp.js senses what and when). What you answer is saved as that
// thing's own "How did it go?" note, so it's the same answer everywhere and
// Insights reads it.
import { useEffect, useMemo, useState } from 'react'
import { dbGet, dbSet, getThoughts } from '../lib/storage.js'
import { getJournal, LIFELOG_EVENT, setDayNote, snapshot as lifelogSnapshot } from '../lib/lifelog.js'
import { FOLLOW, isScored, nextFollowUp } from '../lib/followUp.js'
import { writings } from '../lib/scientist.js'
import DateField from './DateField.jsx'

const STORE = 'follow_ups'
const day = (ms) => new Date(ms).toLocaleDateString('en-CA')
const said = (d, today) => { const n = Math.round((Date.parse(today + 'T12:00:00') - Date.parse(d + 'T12:00:00')) / 86400000); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) }

// "your qualifying exam", "the MCAT", "Mara's recital".
const called = (t) => /^(my|the|your)\b|[’']s\b/i.test(t) ? t.replace(/^my\b/i, 'your') : /^[A-Z]{3,}$|^(mcat|gre|lsat)$/i.test(t) && t.length < 5 ? `the ${t.toUpperCase()}` : `your ${/^(qualifying|final|midterm|oral|written|job|phone|thesis|lab|math|physics|biology|chem\w*|driving|road|first|second)\b/i.test(t) ? t[0].toLowerCase() + t.slice(1) : t}`
function Ask({ it, ask, quote, onSave, onClose }) {
  const scored = isScored(it.title), [got, setGot] = useState(''), [found, setFound] = useState('')
  return <section className="work-off went" data-testid="went">
    <button type="button" className="went-x" data-testid="went-close" aria-label="Close, and don’t ask again" onClick={onClose}>×</button>
    <p><strong>{ask}</strong></p>
    {quote && <p className="offer-sub">{quote}</p>}
    <input data-testid="went-got" aria-label={ask} value={got} onChange={e => setGot(e.target.value)} enterKeyHint="next" />
    {scored && <label>When did you find out? If you know.<DateField value={found} onChange={setFound} aria-label="When you found out" /></label>}
    <div className="work-off-actions"><button type="button" data-testid="went-save" disabled={!got.trim()} onClick={() => onSave(got.trim(), found)}>Save</button></div>
  </section>
}

// Your own one-off tasks and the calendars you subscribe to, as one list.
export function eventsFor(commitments, spans) {
  const at = (d, t) => Date.parse(`${d}T${t && /^\d\d?:\d\d/.test(t) ? t.slice(0, 5).padStart(5, '0') : '18:00'}:00`)
  return [...(commitments || []).filter(c => c.date && c.text).map(c => ({ id: c.id, date: c.date, title: c.text, end: at(c.date, c.time) + (c.time ? (c.durationMins || 60) * 60000 : 0), off: !!(c.canceled || c.cancelled) })),
    ...(spans || []).filter(s => s.startDate && s.label).map(s => ({ id: 'ext:' + (s.uid || s.label), date: s.endDate || s.startDate, title: s.label, end: at(s.endDate || s.startDate, s.allDay ? '' : s.endTime || s.startTime) }))]
}
export function useFollowUp({ events, checkins, episodes, planOf, now, pushUndo }) {
  const [thoughts, setThoughts] = useState([])
  const [asked, setAsked] = useState(null), [journal, setJournal] = useState(null), [tick, setTick] = useState(0)
  useEffect(() => {
    let on = true
    const read = () => { getThoughts().then(v => { if (on && Array.isArray(v)) setThoughts(v) }).catch(() => {}); getJournal().then(j => { if (on) setJournal(j || []) }).catch(() => {}); setTick(n => n + 1) }
    dbGet(STORE).then(v => { if (on) setAsked(v && typeof v === 'object' ? v : {}) }).catch(() => {})
    read(); window.addEventListener(LIFELOG_EVENT, read)
    return () => { on = false; window.removeEventListener(LIFELOG_EVENT, read) }
  }, [])
  const minute = Math.floor(now / 300000)
  const it = useMemo(() => {
    const notes = lifelogSnapshot().dayNotes
    if (!asked || !journal || !notes) return null
    return nextFollowUp({ events, texts: writings({ journal, checkins, episodes, dayNotes: notes, thoughts }).map(t => ({ ...t, date: day(t.at) })), notes, asked, checkins, plan: planOf(day(now)), now })
  }, [events, checkins, episodes, thoughts, journal, asked, tick, minute])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!it) return null
  const today = day(now), rec = asked[it.key] || {}
  const put = (patch) => { const next = { ...asked, [it.key]: { ...rec, ...patch } }; setAsked(next); return dbSet(STORE, next) }
  // The score and the day are kept as such for Insights, and in words in the note you can read.
  const save = async (got, found) => { const had = lifelogSnapshot().dayNotes?.[`${it.date}_${it.id}`]?.text?.trim(), nice = found && new Date(found + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const line = isScored(it.title) ? `Score: ${got}.${nice ? ` Found out ${nice}.` : ''}` : got
    try { await setDayNote(it.date, it.id, { text: [had, line].filter(Boolean).join('\n'), ...(isScored(it.title) ? { score: got, foundOut: found || '', undated: it.from === 'wrote' } : {}) }, { title: it.title }); await put({ answered: now }) } catch { pushUndo?.('That didn’t save. Check your connection.', null, { sentence: true }) } }
  const wrote = it.from === 'wrote', name = called(it.title)
  return {
    key: it.key, kind: 'went', about: [`${it.date}_${it.id}`],
    node: <Ask key={it.key} it={it} ask={isScored(it.title) ? `What score did you get on ${name}?` : `How did ${name} go?`} onSave={save} onClose={() => put({ closed: now }).catch(() => {})}
      quote={it.quote ? `${said(it.quote.date, today)} you wrote “${it.quote.text}”` : wrote ? '' : said(it.date, today)} />,
    // Up as the line: it has been asked, so the next time needs more of an opening.
    onSeen: () => { if (!(now - rec.at < FOLLOW.open)) put({ at: now, asks: (rec.asks || 0) + 1, later: false }).catch(() => {}) },
  }
}
