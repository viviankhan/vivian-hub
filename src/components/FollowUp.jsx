// src/components/FollowUp.jsx
// "How did it go?" for an exam or an interview, asked by the blob
// (DayRail.jsx; lib/followUp.js senses what and when). What you answer is saved as that
// thing's own "How did it go?" note, so it's the same answer everywhere and
// Insights reads it.
import { useEffect, useMemo, useState } from 'react'
import { dbGet, dbSet, getThoughts } from '../lib/storage.js'
import { getJournal, LIFELOG_EVENT, setDayNote, snapshot as lifelogSnapshot } from '../lib/lifelog.js'
import { FOLLOW, isScored, nextFollowUp } from '../lib/followUp.js'
import { writings } from '../lib/scientist.js'

const STORE = 'follow_ups'
const day = (ms) => new Date(ms).toLocaleDateString('en-CA')
const said = (d, today) => { const n = Math.round((Date.parse(today + 'T12:00:00') - Date.parse(d + 'T12:00:00')) / 86400000); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) }

// "your qualifying exam", "the MCAT", "Mara's recital".
const called = (t) => /^(my|the|your)\b|[’']s\b/i.test(t) ? t.replace(/^my\b/i, 'your') : /^[A-Z]{3,}$|^(mcat|gre|lsat)$/i.test(t) && t.length < 5 ? `the ${t.toUpperCase()}` : `your ${/^(qualifying|final|midterm|oral|written|job|phone|thesis|lab|math|physics|biology|chem\w*|driving|road|first|second)\b/i.test(t) ? t[0].toLowerCase() + t.slice(1) : t}`
// Your own one-off tasks and the calendars you subscribe to, as one list.
export function eventsFor(commitments, spans) {
  const at = (d, t) => Date.parse(`${d}T${t && /^\d\d?:\d\d/.test(t) ? t.slice(0, 5).padStart(5, '0') : '18:00'}:00`)
  return [...(commitments || []).filter(c => c.date && c.text).map(c => ({ id: c.id, date: c.date, title: c.text, end: at(c.date, c.time) + (c.time ? (c.durationMins || 60) * 60000 : 0), off: !!(c.canceled || c.cancelled) })),
    ...(spans || []).filter(s => s.startDate && s.label).map(s => ({ id: 'ext:' + (s.uid || s.label), date: s.endDate || s.startDate, title: s.label, end: at(s.endDate || s.startDate, s.allDay ? '' : s.endTime || s.startTime) }))]
}
export function useFollowUp({ events, repeats, checkins, episodes, planOf, now, pushUndo }) {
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
    return nextFollowUp({ events, repeats, texts: writings({ journal, checkins, episodes, dayNotes: notes, thoughts }).map(t => ({ ...t, date: day(t.at) })), notes, asked, checkins, plan: planOf(day(now)), now })
  }, [events, repeats, checkins, episodes, thoughts, journal, asked, tick, minute])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!it) return null
  const today = day(now), rec = asked[it.key] || {}
  const put = (patch) => { const next = { ...asked, [it.key]: { ...rec, ...patch } }; setAsked(next); return dbSet(STORE, next) }
  // The score and the day are kept as such for Insights, and in words in the note you can read.
  const scored = isScored(it.title)
  const save = async ({ text: got, mood, found }) => { const was = lifelogSnapshot().dayNotes?.[`${it.date}_${it.id}`], had = was?.text?.trim(), nice = found && new Date(found + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const line = scored ? `Score: ${got}.${nice ? ` Found out ${nice}.` : ''}` : got
    try { await setDayNote(it.date, it.id, { text: [had, line].filter(Boolean).join('\n'), ...(mood ? { mood } : {}), ...(scored ? { score: got, foundOut: found || '', undated: it.from === 'wrote' } : {}) }, { title: it.title }); await put({ answered: now })
      return async () => { await setDayNote(it.date, it.id, { text: was?.text || '', mood: was?.mood || null }); await put({ answered: undefined }) } } catch { pushUndo?.('That didn’t save. Check your connection.', null, { sentence: true }) } }
  const name = called(it.title)
  return {
    key: it.key, about: [`${it.date}_${it.id}`], think: scored ? 'Your score?' : 'How’d it go?',
    say: scored ? `What score did you get on ${name}?` : `How did ${name} go?`,
    sub: it.quote ? `${said(it.quote.date, today)} you wrote “${it.quote.text}”` : it.from === 'wrote' ? '' : said(it.date, today),
    score: scored, clouds: !scored, title: it.title, at: it.from === 'wrote' ? undefined : it.end,
    onSave: save, onClose: () => { put({ closed: now }).catch(() => {}) },
    // Up beside the blob: it has been asked, so the next time needs more of an opening.
    onSeen: () => { if (!(now - rec.at < FOLLOW.open)) put({ at: now, asks: (rec.asks || 0) + 1, later: false }).catch(() => {}) },
  }
}
