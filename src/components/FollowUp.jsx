// src/components/FollowUp.jsx
// "How did it go?" for an exam or an interview, asked by the blob
// (DayRail.jsx; lib/followUp.js senses what and when). What you answer is saved as that
// thing's own "How did it go?" note, so it's the same answer everywhere and
// Insights reads it.
import { useEffect, useMemo, useState } from 'react'
import { dbGet, dbMergeSet, dbSet, getThoughts, readCompass } from '../lib/storage.js'
import { getJournal, isMedSync, LIFELOG_EVENT, setDayNote, snapshot as lifelogSnapshot } from '../lib/lifelog.js'
import { FOLLOW, isScored, nextFollowUp } from '../lib/followUp.js'
import { nextJoy, pictureLike, toLook } from '../lib/joy.js'
import { loadPhoto } from '../lib/photos.js'
import { writings } from '../lib/scientist.js'
import { nextWho } from '../lib/whoAsk.js'
import { goalsOf } from '../lib/compass.js'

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
export function useFollowUp({ events, repeats, checkins, episodes, feels, quiet = false, entriesOf = null, feelings, planOf, now, pushUndo }) {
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
  // With none of those either, something about you that Bloom can't work out (lib/whoAsk.js).
  const [known, setKnown] = useState(null)   // { goals, answers }: not asked until both are read
  useEffect(() => { let on = true; Promise.all([readCompass(), dbGet('study')]).then(([c, s]) => { if (on) setKnown({ goals: c ? goalsOf(c) : [], answers: s?.answers || {} }) }).catch(() => {}); return () => { on = false } }, [])
  const who = useMemo(() => (!it && !joy && !quiet && asked && known && entriesOf ? nextWho({ entries: entriesOf(), ...known, feelings, checkins, asked, plan: planOf(day(now)), now }) : null), [it, joy, quiet, asked, known, checkins, entriesOf, minute])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!it && joy) return askJoy(joy, { asked, setAsked, now, pushUndo })
  if (!it && who) return askWho(who, { asked, setAsked, setKnown, now, pushUndo })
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
    key: it.key, about: [`${it.date}_${it.id}`], think: '?',
    say: scored ? `What score did you get on ${name}?` : `How did ${name} go?`,
    // The day it was comes first, so the day you wrote about it isn't taken for it.
    sub: it.quote ? `${it.from === 'wrote' || it.quote.date === it.date ? '' : `${said(it.date, today)}. `}${said(it.quote.date, today)} you wrote “${it.quote.text}”` : it.from === 'wrote' ? '' : said(it.date, today),
    score: scored, clouds: !scored, title: it.title, at: it.from === 'wrote' ? undefined : it.end,
    onSave: save, onClose: () => { put({ closed: now }).catch(() => {}) },
    // Up beside the blob: it has been asked, so the next time needs more of an opening.
    onSeen: () => { if (!(now - rec.at < FOLLOW.open)) put({ at: now, asks: (rec.asks || 0) + 1, later: false }).catch(() => {}) },
  }
}

// "Who's Mara to you?", in the words sheet. The answer is kept with the things you've told
// Bloom (the `study` blob, Insights → What Bloom knows about you), and Insights reads it like anything else you write.
function askWho(x, { asked, setAsked, setKnown, now, pushUndo }) {
  const rec = asked[x.key] || {}, put = (patch) => { const next = { ...asked, [x.key]: { ...rec, ...patch } }; setAsked(next); return dbSet(STORE, next) }
  const keep = async (a) => {
    const was = (await dbGet('study')) || {}, answers = { ...(was.answers || {}) }
    if (a) answers[x.key] = a; else delete answers[x.key]
    await dbMergeSet('study', { ...was, answers }, was); setKnown(k => k && { ...k, answers })
  }
  return {
    key: x.key, about: [], think: '?', say: x.say,
    onSave: async ({ text }) => {
      try {
        await keep({ choice: '', text, about: x.key, question: x.say, at: Date.now() }); await put({ answered: now })
        pushUndo?.('Saved.', () => { keep(null).then(() => put({ answered: undefined })).catch(() => {}) }, { sentence: true })
      } catch { pushUndo?.('That didn’t save. Check your connection.', null, { sentence: true }) }
    },
    onClose: () => { put({ closed: now }).catch(() => {}) },
    onSeen: () => { if (!(now - rec.at < 3600000)) put({ at: now, asks: (rec.asks || 0) + 1 }).catch(() => {}) },
  }
}

// "What is it about snow?", with her own words or picture, in the normal menu. What she says goes with the thing it's about.
function askJoy(x, { asked, setAsked, now, pushUndo }) {
  const rec = asked[x.key] || {}, put = (patch) => { const next = { ...asked, [x.key]: { ...rec, about: x.about, ...patch } }; setAsked(next); return dbSet(STORE, next) }
  const date = x.from === 'task' ? x.id.slice(0, 10) : day(x.at), taskId = x.id.slice(11), when = said(date, day(now)), song = x.from === 'song'
  const done = () => put({ at: rec.at || now, answered: now })
  const save = async ({ text, mood }) => {
    try {
      const was = x.from === 'task' ? lifelogSnapshot().dayNotes?.[x.id] : null
      if (was && (text || mood)) await setDayNote(date, taskId, { text: [was.text, text].filter(Boolean).join('\n'), ...(mood ? { mood } : {}) })
      await done()
      return async () => { if (was) await setDayNote(date, taskId, { text: was.text || '', mood: was.mood || null }); await put({ answered: undefined }) }
    } catch { pushUndo?.('That didn’t save. Check your connection.', null, { sentence: true }) }
  }
  const often = x.seen.n > 1 && !song && x.from !== 'task' ? `${x.about[0].toUpperCase() + x.about.slice(1)}: ${x.seen.n} happy moments since ${new Date(x.seen.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. ` : ''
  return {
    key: x.key, about: x.from === 'task' ? [x.id] : [], think: '?', full: true,
    say: `What is it about ${x.about || (x.quote ? 'this' : 'this one')}?`,
    sub: song ? `${x.artist} · 5 stars` : `${often}${x.quote ? `${when} you wrote “${x.quote}”` : when}`, photos: x.photos,
    clouds: true, begin: x.mood ? { mood: x.mood, fine: x.mood } : null, title: x.about || (x.quote ? `“${x.quote}”` : 'a picture'), at: x.at, keepNote: x.from !== 'task',
    // Already a mood of its own: the menu opens on that one, and what she adds stays with it.
    checkinId: x.from === 'mood' ? x.id : null, onDone: () => { done().catch(() => {}) },
    onSave: save, onClose: () => { put({ closed: now }).catch(() => {}) },
    onSeen: () => { if (!rec.at) put({ at: now, asks: 1 }).catch(() => {}) },
  }
}
