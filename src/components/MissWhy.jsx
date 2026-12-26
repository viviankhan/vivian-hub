// src/components/MissWhy.jsx
// Why something didn't get done (lib/missWhy.js). When the day already says, it's
// kept with that task's note, and its details show it with a tap to take it off
// (GuessedWhy). When it doesn't, and it's a good moment, it's one of the quiet
// lines on Today. Nothing opens by itself.
import { useEffect, useMemo, useState } from 'react'
import { dbGet, dbSet } from '../lib/storage.js'
import { addJournalEntry, isMedSync, setDayNote, snapshot, LIFELOG_EVENT } from '../lib/lifelog.js'
import { guessWhy, MISS, nextWhy, told, WHY } from '../lib/missWhy.js'
import { saidNotDone } from '../lib/notDone.js'
import { isStepTickId } from '../lib/blockPartsPure.js'
import { isTiring } from '../lib/care.js'
import { tripMode } from '../lib/ride.js'
import { DEFAULT_EFFECTS } from '../lib/wellness.js'

const STORE = 'miss_asks', DAYS = 14
const day = (ms) => new Date(ms).toLocaleDateString('en-CA')
const at = (d, t) => /^\d\d?:\d\d/.test(t || '') ? Date.parse(`${d}T${t.slice(0, 5).padStart(5, '0')}:00`) : NaN

// "Ran short on time", in a task's details.
export function GuessedWhy({ note, onWrong }) {
  if (!note?.why || !WHY[note.why.id] || !saidNotDone(note) || (note.text || '').trim()) return null
  return <div className="work-off-more" data-testid="guessed-why">
    <p><strong>{WHY[note.why.id]}?</strong> {note.why.say}</p>
    <button type="button" className="mind-link" data-testid="why-wrong" onClick={onWrong}>That’s not it</button>
  </div>
}

function Ask({ ask, sub, onSave, onNo }) {
  const [text, setText] = useState(''), [busy, setBusy] = useState(false)
  return <section className="work-off went" data-testid="miss-why">
    <p><strong>{ask}</strong></p>
    {sub && <p className="offer-sub">{sub}</p>}
    <textarea data-testid="why-text" aria-label={ask} rows={2} value={text} onChange={e => setText(e.target.value)} />
    <div className="work-off-actions">
      {text.trim() && <button type="button" data-testid="why-save" disabled={busy} onClick={() => { setBusy(true); onSave(text.trim()).finally(() => setBusy(false)) }}>Save</button>}
      <button type="button" data-testid="why-no" onClick={onNo}>No thanks</button>
    </div>
  </section>
}

export function useMissWhy({ on = true, planOf, stops, sessions, texts, checkins, episodes, effects, now, pushUndo }) {
  const [asked, setAsked] = useState(null), [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    const read = () => setTick(n => n + 1)
    dbGet(STORE).then(v => { if (live) setAsked(v && typeof v === 'object' ? v : {}) }).catch(() => {})
    window.addEventListener(LIFELOG_EVENT, read)
    return () => { live = false; window.removeEventListener(LIFELOG_EVENT, read) }
  }, [])
  const minute = Math.floor(now / 300000)
  const ctx = useMemo(() => {
    if (!asked) return null
    const today = day(now), yesterday = day(new Date(now).setHours(12) - 86400000), from = day(now - DAYS * 86400000)
    const plan = { [today]: planOf(today), [yesterday]: planOf(yesterday) }
    const misses = Object.values(snapshot().dayNotes || {}).filter(n => n && n.date >= from && n.date <= today && saidNotDone(n) && !isStepTickId(n.taskId)).map(n => {
      const row = plan[n.date]?.find(p => p.id === n.taskId), startMs = row?.startMs ?? at(n.date, n.time)
      return { id: n.taskId, date: n.date, title: n.title || row?.title || 'Task', dose: isMedSync(String(n.taskId).split('~')[0]), startMs, endMs: row?.endMs ?? startMs + (n.durationMins || 30) * 60000, note: n }
    })
    const name = new Map((effects?.length ? effects : DEFAULT_EFFECTS).map(e => [e.id, e]))
    const sick = (episodes || []).filter(e => isTiring(name.get(e.effectId))).map(e => ({ name: name.get(e.effectId).name, at: Date.parse(e.start), end: e.end ? Date.parse(e.end) : Infinity }))
    const here = stops?.at(-1), riding = here?.trip && now - (here.lastAt ?? here.start) < 15 * 60000 ? tripMode(here) : ''
    return { misses, plan, stops, sessions, sick, texts: (texts || []).map(t => ({ at: Date.parse(t.at), text: t.text })), checkins, asked, riding, now }
  }, [asked, tick, minute, planOf, stops, sessions, texts, checkins, episodes, effects])   // eslint-disable-line react-hooks/exhaustive-deps
  // What the day already says is kept with the task, once.
  useEffect(() => {
    if (!ctx) return
    const first = day(new Date(ctx.now).setHours(12) - 86400000)
    for (const m of ctx.misses) {
      if (m.date < first || m.note.why || m.note.whyNot || told(m, ctx.texts)) continue
      const why = guessWhy(m, ctx)
      if (why) { setDayNote(m.date, m.id, { why }).catch(() => {}); return }   // the next one on the next look
    }
  }, [ctx])
  const it = useMemo(() => (on && ctx ? nextWhy(ctx) : null), [on, ctx])
  // A place to vent takes the place of "How are you feeling?" about the same low mood.
  const vented = asked?.[`vent:${day(now)}`], quietMood = it?.kind === 'vent' || (!!vented && now - vented.at < MISS.low)
  if (!it) return { line: null, quietMood }
  const put = (patch) => { const next = { ...asked, [it.key]: { ...asked[it.key], ...patch } }; setAsked(next); return dbSet(STORE, next).catch(() => {}) }
  const failed = () => pushUndo?.('That didn’t save. Check your connection.', null, { sentence: true })
  const m = it.miss, vent = it.kind === 'vent'
  const save = async (text) => { try { if (vent) await addJournalEntry({ text }); else await setDayNote(m.date, m.id, { text }, { title: m.title }); await put({ at: asked[it.key]?.at || now, done: true }) } catch { failed() } }
  const when = m && `${m.date === day(now) ? 'Today' : 'Yesterday'}${Number.isFinite(m.startMs) ? `, ${new Date(m.startMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`
  return { quietMood, line: {
    key: it.key, kind: 'why', about: m ? [`${m.date}_${m.id}`] : [],
    node: <Ask key={it.key} ask={vent ? 'Want to vent?' : `What got in the way of ${m.title}?`} sub={vent ? 'It goes in your Thought journal.' : when} onSave={save} onNo={() => put({ at: asked[it.key]?.at || now, done: true })} />,
    onSeen: () => { if (!asked[it.key]) put({ at: now }) },
  } }
}
