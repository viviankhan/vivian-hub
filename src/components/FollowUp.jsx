// src/components/FollowUp.jsx
// "How did it go?" for an exam or an interview, asked by the blob
// (DayRail.jsx; lib/followUp.js senses what and when). What you answer is saved as that
// thing's own "How did it go?" note, so it's the same answer everywhere and
// Insights reads it.
import { useEffect, useMemo, useState } from 'react'
import { dbGet, dbSet, getThoughts } from '../lib/storage.js'
import { addToJournalEntry, getJournal, isMedSync, LIFELOG_EVENT, setDayNote, snapshot as lifelogSnapshot } from '../lib/lifelog.js'
import { FOLLOW, isScored, nextFollowUp } from '../lib/followUp.js'
import { nextJoy, pictureLike, toLook } from '../lib/joy.js'
import { loadPhoto } from '../lib/photos.js'
import { patchCheckin } from '../lib/wellness.js'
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
// Whether a photo looks like a picture, not a page or a screenshot (lib/joy.js). Worked out here on the phone.
async function lookAt(id) {
  try {
    const img = new Image(); img.src = await loadPhoto(id); await img.decode()
    const c = document.createElement('canvas'); c.width = c.height = 48
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 48, 48)
    return pictureLike(g.getImageData(0, 0, 48, 48).data)
  } catch { return false }
}
export function useFollowUp({ events, repeats, checkins, persistCheckins, episodes, feels, rateSong, quiet = false, planOf, now, pushUndo }) {
  const [thoughts, setThoughts] = useState([])
  const [asked, setAsked] = useState(null), [journal, setJournal] = useState(null), [tick, setTick] = useState(0)
  useEffect(() => {
    let on = true
    const read = () => { getThoughts().then(v => { if (on && Array.isArray(v)) setThoughts(v) }).catch(() => {}); getJournal().then(j => { if (on) setJournal(j || []) }).catch(() => {}); setTick(n => n + 1) }
    dbGet(STORE).then(v => { if (on) setAsked(v && typeof v === 'object' ? v : {}) }).catch(() => {})
    const back = () => { if (document.visibilityState === 'visible') read() }
    read(); window.addEventListener(LIFELOG_EVENT, read); document.addEventListener('visibilitychange', back)
    return () => { on = false; window.removeEventListener(LIFELOG_EVENT, read); document.removeEventListener('visibilitychange', back) }
  }, [])
  const minute = Math.floor(now / 300000)
  const it = useMemo(() => {
    const notes = lifelogSnapshot().dayNotes
    if (!asked || !journal || !notes) return null
    return nextFollowUp({ events, repeats, texts: writings({ journal, checkins, episodes, dayNotes: notes, thoughts }).map(t => ({ ...t, date: day(t.at) })), notes, asked, checkins, plan: planOf(day(now)), now })
  }, [events, repeats, checkins, episodes, thoughts, journal, asked, tick, minute])   // eslint-disable-line react-hooks/exhaustive-deps
  // With nothing like that to ask, one of the small good things.
  const [looks, setLooks] = useState({})
  const good = useMemo(() => {
    const notes = lifelogSnapshot().dayNotes
    if (!asked || !journal || !notes) return null
    return { journal, thoughts, checkins, feels, notes: Object.fromEntries(Object.entries(notes).filter(([, n]) => !isMedSync(String(n?.taskId || '').split('~')[0]))) }
  }, [checkins, thoughts, journal, asked, feels, tick])   // eslint-disable-line react-hooks/exhaustive-deps
  const joy = useMemo(() => (!it && !quiet && good ? nextJoy({ ...good, asked, looks, plan: planOf(day(now)), now }) : null), [it, quiet, good, looks, minute])   // eslint-disable-line react-hooks/exhaustive-deps
  const unseen = good && !it ? toLook(good, now).find(id => !(id in looks)) : null
  useEffect(() => { if (!unseen) return; let on = true; lookAt(unseen).then(v => { if (on) setLooks(l => ({ ...l, [unseen]: v })) }); return () => { on = false } }, [unseen])
  if (!it && joy) return askJoy(joy, { asked, setAsked, checkins, persistCheckins, feels, rateSong, now, pushUndo })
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

// "How was this?", with her own words or picture. What she says goes with the thing it's about.
function askJoy(x, { asked, setAsked, checkins, persistCheckins, feels, rateSong, now, pushUndo }) {
  const rec = asked[x.key] || {}, put = (patch) => { const next = { ...asked, [x.key]: { ...rec, ...patch } }; setAsked(next); return dbSet(STORE, next) }
  const date = x.from === 'task' ? x.id.slice(0, 10) : day(x.at), taskId = x.id.slice(11), when = said(date, day(now)), song = x.from === 'song'
  const save = async ({ text, mood }) => {
    try {
      let back = null
      if (x.from === 'task') { const was = lifelogSnapshot().dayNotes?.[x.id]; await setDayNote(date, taskId, { text: [was?.text, text].filter(Boolean).join('\n'), ...(mood ? { mood } : {}) }); back = () => setDayNote(date, taskId, { text: was?.text || '', mood: was?.mood || null }) }
      else if (song) { const f = (feels || []).find(y => y.key === x.id && y.at === x.at); if (f) rateSong(f, { ...f, note: [f.note, text].filter(Boolean).join(' ') }) }
      else if (x.from === 'mood') persistCheckins(patchCheckin(checkins, x.id, { note: [x.note, text].filter(Boolean).join('\n') }))
      else if (x.rated) await addToJournalEntry(x.id, text)
      await put({ at: rec.at || now, answered: now })
      return async () => { await back?.(); await put({ answered: undefined }) }
    } catch { pushUndo?.('That didn’t save. Check your connection.', null, { sentence: true }) }
  }
  return {
    key: x.key, joy: true, about: x.from === 'task' ? [x.id] : [], think: song ? '5 stars?' : x.rated ? 'Tell me more?' : 'How was this?',
    say: song ? `Why 5 stars for “${x.title}”?` : x.rated ? 'Tell me more?' : x.title ? `How was ${x.title}?` : 'How was this?',
    sub: song ? x.artist : x.quote ? `${when} you wrote “${x.quote}”` : when, photos: x.photos,
    clouds: !x.rated, title: x.title || (x.quote ? `“${x.quote}”` : 'a picture'), at: x.at, keepNote: x.from !== 'task',
    onSave: save, onClose: () => { put({ closed: now }).catch(() => {}) },
    onSeen: () => { if (!rec.at) put({ at: now, asks: 1 }).catch(() => {}) },
  }
}
