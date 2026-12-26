// src/components/FollowUp.jsx
// "How did it go?" for an exam or an interview, as one of the quiet lines on
// Today (lib/followUp.js says which and when). What you answer is saved as that
// thing's own "How did it go?" note, so it's the same answer everywhere and
// Insights reads it.
import { useEffect, useMemo, useState } from 'react'
import { dbGet, dbSet, getThoughts } from '../lib/storage.js'
import { getJournal, LIFELOG_EVENT, setDayNote, snapshot as lifelogSnapshot } from '../lib/lifelog.js'
import { nextFollowUp } from '../lib/followUp.js'
import { writings } from '../lib/scientist.js'
import { MOODS } from '../lib/wellness.js'
import { MoodCloud } from '../lib/critters.jsx'

const STORE = 'follow_ups'
const day = (ms) => new Date(ms).toLocaleDateString('en-CA')
const said = (d, today) => { const n = Math.round((Date.parse(today + 'T12:00:00') - Date.parse(d + 'T12:00:00')) / 86400000); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) }

function Answer({ onSave, onCancel, more }) {
  const [text, setText] = useState(''), [mood, setMood] = useState(null)
  return <div className="went">
    <div className="went-moods" role="group" aria-label="How it went">{MOODS.map(m => <button key={m.v} type="button" data-testid={`went-${m.v}`} aria-label={m.label} aria-pressed={mood === m.v} onClick={() => setMood(v => v === m.v ? null : m.v)}><MoodCloud v={m.v} size={38} /></button>)}</div>
    <textarea aria-label="How it went, in your words" placeholder="In your words, or your score" rows={2} value={text} onChange={e => setText(e.target.value)} />
    <div className="work-off-actions"><button type="button" data-testid="went-save" disabled={!mood && !text.trim()} onClick={() => onSave({ ...(text.trim() ? { text: text.trim() } : {}), ...(mood ? { mood } : {}) })}>Save</button><button type="button" onClick={onCancel}>Cancel</button></div>
    <div className="went-more">{more.map(m => <button key={m.testId} type="button" data-testid={m.testId} onClick={m.onClick}>{m.label}</button>)}</div>
  </div>
}

// → one line for components/QuietOffers.jsx, or null.
// Your own one-off tasks and the calendars you subscribe to, as one list.
export function eventsFor(commitments, spans) {
  const at = (d, t) => Date.parse(`${d}T${t && /^\d\d?:\d\d/.test(t) ? t.slice(0, 5).padStart(5, '0') : '18:00'}:00`)
  return [...(commitments || []).filter(c => c.date && c.text).map(c => ({ id: c.id, date: c.date, title: c.text, end: at(c.date, c.time) + (c.time ? (c.durationMins || 60) * 60000 : 0), off: !!(c.canceled || c.cancelled) })),
    ...(spans || []).filter(s => s.startDate && s.label).map(s => ({ id: 'ext:' + (s.uid || s.label), date: s.endDate || s.startDate, title: s.label, end: at(s.endDate || s.startDate, s.allDay ? '' : s.endTime || s.startTime) }))]
}
export function useFollowUp({ events, checkins, episodes, now, pushUndo }) {
  const [thoughts, setThoughts] = useState([])
  const [asked, setAsked] = useState(null), [journal, setJournal] = useState(null), [tick, setTick] = useState(0)
  useEffect(() => {
    let on = true
    const read = () => { getThoughts().then(v => { if (on && Array.isArray(v)) setThoughts(v) }).catch(() => {}); getJournal().then(j => { if (on) setJournal(j || []) }).catch(() => {}); setTick(n => n + 1) }
    dbGet(STORE).then(v => { if (on) setAsked(v && typeof v === 'object' ? v : {}) }).catch(() => {})
    read(); window.addEventListener(LIFELOG_EVENT, read)
    return () => { on = false; window.removeEventListener(LIFELOG_EVENT, read) }
  }, [])
  const minute = Math.floor(now / 600000)
  const it = useMemo(() => {
    const notes = lifelogSnapshot().dayNotes
    if (!asked || !journal || !notes) return null
    return nextFollowUp({ events, texts: writings({ journal, checkins, episodes, dayNotes: notes, thoughts }).map(t => ({ ...t, date: day(t.at) })), notes, asked, now })
  }, [events, checkins, episodes, thoughts, journal, asked, tick, minute])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!it) return null
  const today = day(now), rec = asked[it.key] || {}
  const put = (patch) => { const next = { ...asked, [it.key]: { ...rec, ...patch } }; setAsked(next); return dbSet(STORE, next) }
  const quiet = (patch, words) => { put(patch).catch(() => {}); pushUndo?.(words, () => { setAsked(asked); return dbSet(STORE, asked).catch(() => {}) }, { sentence: true }) }
  const save = async (patch) => { try { await setDayNote(it.date, it.id, patch, { title: it.title }); await put({ answered: today }) } catch { pushUndo?.('That didn’t save. Check your connection.', null, { sentence: true }) } }
  const wrote = it.from === 'wrote'
  const more = [{ label: wrote ? 'It hasn’t happened yet' : 'It didn’t happen', testId: 'went-notyet', onClick: () => quiet(wrote ? { notYet: today, seen: [] } : { never: today }, wrote ? 'I’ll ask again in a week.' : 'I won’t ask about it.') },
    { label: 'Don’t ask about this', testId: 'went-never', onClick: () => quiet({ never: today }, 'I won’t ask about it again.') }]
  return {
    key: it.key, kind: 'went', testId: 'went', about: [`${it.date}_${it.id}`],
    text: `How did ${/^(my|the|your)\b/i.test(it.title) ? it.title : wrote ? `your ${it.title}` : it.title} go?`,
    sub: wrote ? `You last wrote about it ${said(it.date, today).replace('Yesterday', 'yesterday')}. I don’t have a date for it.` : said(it.date, today),
    body: (close) => <Answer onSave={save} onCancel={close} more={more} />, review: 'Answer', onNo: () => quiet({ later: today, seen: [...new Set([...(rec.seen || []), today])] }, 'I’ll ask again another day.'),
    // Shown as the line today: the next time is counted from here.
    onSeen: () => { if (!(rec.seen || []).includes(today)) put({ seen: [...(rec.seen || []), today].slice(-12) }).catch(() => {}) },
  }
}
