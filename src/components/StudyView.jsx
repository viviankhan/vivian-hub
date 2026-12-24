// src/components/StudyView.jsx
// ─────────────────────────────────────────────────────────────
// "The study of you": Informatics' front page. You are the subject and Bloom
// keeps the notebook (lib/study.js):
//
//   Day 12 of observation · 9 days with enough to read
//   THE PORTRAIT                 its theories and their tests, and what your
//                                records say about you (lib/scientist.js,
//                                StudyPortrait.jsx)
//   WHAT BLOOM THINKS IT KNOWS   findings, broad first and sharper with days;
//                                each says what it rests on and how sure it
//                                is, and you can mark it true or not-me
//   WHAT IT EXPECTS TOMORROW     predictions written down before the day
//   HOW ITS GUESSES HAVE GONE    every past prediction checked against what
//                                happened: the hit rate is how well it knows you
//   STILL OUT OF REACH           what more days of records will open up
//
// The predictions and your true/not-me marks are kept in your account
// (the `study` blob), so the score is the same on every device.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from 'react'
import { dbGet, dbSet } from '../lib/storage.js'
import { dayRecords, findings, locked, predict, score, dayKey, questions } from '../lib/study.js'
import { answer } from '../lib/ask.js'
import { buildIndex } from '../lib/searchIndex.js'
import { gatherRecallData } from '../lib/recallData.js'
import { getThoughts, getTimeLogs, getNotes } from '../lib/storage.js'
import { listPapers, papersAvailable } from '../lib/papers.js'
import { getSavedPlaces } from '../lib/places.js'
import { emotionMeta } from '../lib/wellness.js'
import { linksFrom } from '../lib/moodLinks.js'
import { getJournal } from '../lib/lifelog.js'
import { study } from '../lib/scientist.js'
import StudyPortrait from './StudyPortrait.jsx'

const DAY = 86400000
const shift = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() + n * DAY)
const nice = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
const LEVEL = { 1: 'The shape of your days', 2: 'Inside the week and the day', 3: 'What follows what', 4: 'What goes with your mood' }

export default function StudyView({ sessions = [], checkins = [], placeStops = [], recurringTasks = [], webRows = [], episodes = [], effects = [], plays = [], songFeels = [], feelChoices = [], entries = [] }) {
  const today = dayKey(Date.now())
  const [blob, setBlob] = useState(null)
  const saved = useRef(false)
  useEffect(() => { let alive = true; dbGet('study').then(v => { if (alive) setBlob(v && typeof v === 'object' ? v : {}) }).catch(() => { if (alive) setBlob({}) }); return () => { alive = false } }, [])
  // Always built on the newest copy, so two saves in a row can't undo each other.
  const latest = useRef(null)
  latest.current = blob
  const save = (next) => { latest.current = next; setBlob(next); dbSet('study', next).catch(() => {}) }

  // When you reached work each day: the first check-in there that morning.
  const arrivals = useMemo(() => {
    const work = (recurringTasks || []).find(t => t.block && t.location?.name)?.location?.name?.split(',')[0]?.trim().toLowerCase()
    const out = {}
    if (!work) return out
    for (const s of placeStops || []) {
      if (!s?.name || !String(s.name).toLowerCase().includes(work) || !Number.isFinite(s.start)) continue
      const d = new Date(s.start), mins = d.getHours() * 60 + d.getMinutes()
      if (mins < 5 * 60 || mins > 14 * 60) continue
      const k = dayKey(s.start)
      if (out[k] == null || mins < out[k]) out[k] = mins
    }
    return out
  }, [placeStops, recurringTasks])

  // Everything recorded, for the question box (the same index search uses).
  const [index, setIndex] = useState([])
  const [recall, setRecall] = useState(null)    // { data, thoughts }, for the portrait
  const [logged, setLogged] = useState([])      // time logs, for the mood links
  const [journal, setJournal] = useState([])
  useEffect(() => { let alive = true; getJournal().then(j => { if (alive) setJournal(Array.isArray(j) ? j : []) }).catch(() => {}); return () => { alive = false } }, [])
  useEffect(() => {
    let alive = true
    const safe = (p, fb) => Promise.resolve().then(p).catch(() => fb)
    Promise.all([safe(gatherRecallData, {}), safe(getThoughts, []), safe(getTimeLogs, []), safe(getNotes, ''), safe(() => (papersAvailable ? listPapers() : []), [])])
      .then(([life, thoughts, timeLogs, notes, papers]) => { if (alive) setRecall({ data: life || {}, thoughts: Array.isArray(thoughts) ? thoughts : [] }); if (alive) setLogged(Array.isArray(timeLogs) ? timeLogs : []); if (alive) setIndex(buildIndex({ ...life, thoughts, timeLogs, notes, papers: Array.isArray(papers) ? papers : [], places: (() => { try { return getSavedPlaces() } catch { return [] } })(), emotionName: (id) => emotionMeta(id)?.name || '' })) })
    return () => { alive = false }
  }, [])
  const [q, setQ] = useState('')
  const [reply, setReply] = useState(null)
  const [openRow, setOpenRow] = useState(null)
  const [typed, setTyped] = useState({})       // free-text answers being written, by question id

  const records = useMemo(() => dayRecords({ sessions, checkins, arrivals, today, days: 60 }), [sessions, checkins, arrivals, today])
  const F0 = useMemo(() => findings(records), [records])
  // What goes with your mood (lib/moodLinks.js), shown and marked like the rest.
  const links = useMemo(() => linksFrom({ appUse: sessions, webRows, checkins, journal, timeLogs: logged, episodes, effects, plays, songFeels, feelChoices, now: Date.now() }).links,
    [sessions, webRows, checkins, journal, logged, episodes, effects, plays, songFeels, feelChoices])
  const F = useMemo(() => [...F0, ...links], [F0, links])
  const L = useMemo(() => locked(records), [records])

  // Write tomorrow's predictions down once there is enough to make them, and
  // never rewrite a day's after the fact.
  useEffect(() => {
    if (!blob || saved.current) return
    const tomorrow = shift(today, 1)
    const preds = { ...(blob.predictions || {}) }
    let changed = false
    if (!preds[tomorrow]) { const p = predict(records, tomorrow); if (p.length) { preds[tomorrow] = p.map(x => ({ ...x, madeAt: Date.now() })); changed = true } }
    for (const k of Object.keys(preds)) if (k < shift(today, -60)) { delete preds[k]; changed = true }
    if (changed || !blob.since) { saved.current = true; save({ ...latest.current, since: blob.since || today, predictions: preds }) }
  }, [blob, records])   // eslint-disable-line react-hooks/exhaustive-deps

  // The scientist reads everything once it is all loaded. Its theories are kept
  // in the account, so each is tested on the same terms on every device.
  const portrait = useMemo(() => {
    if (!blob || !recall) return null
    const work = (recurringTasks || []).find(t => t.block && t.location?.name)?.location?.name || ''
    try {
      return study({ today, now: Date.now(), sessions, checkins, journal, episodes, effects, entries, plays, placeStops, workName: work, timeLogs: logged, thoughts: recall.thoughts, data: recall.data }, { ledger: blob.theories || {}, feedback: blob.feedback || {} })
    } catch (e) { console.error('The portrait could not be worked out', e); return null }
  }, [blob, recall, today, sessions, checkins, journal, episodes, effects, entries, plays, placeStops, recurringTasks, logged])
  useEffect(() => {
    if (portrait?.ledgerChanged && latest.current) save({ ...latest.current, since: latest.current.since || today, theories: portrait.ledger })
  }, [portrait])   // eslint-disable-line react-hooks/exhaustive-deps

  if (!blob) return <div className="in-empty">Opening the notebook…</div>
  const askIt = () => { if (!q.trim()) return; setOpenRow(null); setReply({ q: q.trim(), ...answer(q, { rows: index, records, findings: F, now: Date.now() }) }) }
  const answers = blob.answers || {}
  const Q = questions(F, { feedback: blob.feedback || {}, answers, max: 2 })
  const tell = (qu, choice, text = '') => save({ ...blob, answers: { ...answers, [qu.id]: { choice, text, about: qu.about, question: qu.text, at: Date.now() } } })
  const fb = blob.feedback || {}
  const mark = (id, v) => save({ ...blob, feedback: { ...fb, [id]: fb[id] === v ? undefined : v } })
  // Hide old task predictions that treated blanks as misses; don't rewrite the notebook.
  const preds = Object.fromEntries(Object.entries(blob.predictions || {}).map(([date, rows]) => [date, rows.filter(p => p.kind !== 'slip')]))
  const tomorrow = shift(today, 1)
  // Every past prediction, checked.
  const past = Object.keys(preds).filter(k => k <= today).sort().reverse().map(k => {
    const rec = records.find(r => r.date === k)
    return { date: k, items: preds[k].map(p => ({ ...p, hit: k < today || true ? score(p, rec) : null })) }
  })
  const judged = past.filter(d => d.date < today).flatMap(d => d.items).filter(p => p.hit !== null)
  const hits = judged.filter(p => p.hit).length
  const since = blob.since || today
  const dayN = Math.round((new Date(today + 'T12:00:00') - new Date(since + 'T12:00:00')) / DAY) + 1
  const agreed = F.filter(f => fb[f.id] !== 'no')

  return (
    <div className="study" data-testid="study">
      <div className="study-head">
        <div className="study-kicker">The study of you</div>
        <div className="study-title">Day {dayN} of observation</div>
        <div className="study-sub">{records.length} day{records.length === 1 ? '' : 's'} with enough recorded to read. Bloom counts, compares and guesses forward from your own records. It is not a diagnosis, and it says so when the evidence is thin.</div>
      </div>

      <StudyPortrait s={portrait} fb={blob.feedback || {}} mark={(id, v) => mark(id, v)} />

      <section className="study-sec" data-testid="study-ask">
        <h3>Ask it anything you have recorded</h3>
        <div className="study-askbar">
          <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') askIt() }} enterKeyHint="search" data-testid="study-ask-input"
            placeholder="How much time with Jacob? When did I last have a migraine? What did I do yesterday?" aria-label="Ask about anything you have recorded" />
          <button type="button" onClick={askIt} disabled={!q.trim()} data-testid="study-ask-go">Ask</button>
        </div>
        {reply && (
          <div className="study-card" data-testid="study-answer">
            <p>{reply.text}</p>
            {reply.rows?.length > 0 && (
              <div className="study-evidence">
                <div className="study-level-name">What that rests on</div>
                {reply.rows.map((r, i) => (
                  <button key={i} type="button" className="study-row study-ev" onClick={() => setOpenRow(openRow === i ? null : i)}>
                    <span className="study-dot">{r.kind[0]}</span>
                    <span><b>{r.title}</b>{r.date ? ` · ${nice(r.date)}` : ''} · {r.kind}{openRow === i && r.body ? <span className="study-evbody">{r.body}</span> : null}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {Q.length > 0 && (
        <section className="study-sec" data-testid="study-questions">
          <h3>Bloom has a question for you</h3>
          {Q.map(qu => (
            <div key={qu.id} className="study-card" data-testid="study-question">
              <p>{qu.text}</p>
              <div className="study-opts">
                {qu.options.map(o => <button key={o} type="button" onClick={() => tell(qu, o)}>{o}</button>)}
              </div>
              <div className="study-askbar small">
                <input value={typed[qu.id] || ''} onChange={e => setTyped({ ...typed, [qu.id]: e.target.value })} placeholder="or in your own words…"
                  onKeyDown={e => { if (e.key === 'Enter' && (typed[qu.id] || '').trim()) tell(qu, '', typed[qu.id].trim()) }} />
                <button type="button" disabled={!(typed[qu.id] || '').trim()} onClick={() => tell(qu, '', typed[qu.id].trim())}>Save</button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="study-sec">
        <h3>What Bloom thinks it knows</h3>
        {F.length === 0 && <p className="study-thin">Nothing yet. It needs three days with phone or mood records before it will say anything about you.</p>}
        {[1, 2, 3, 4].map(lv => {
          const rows = F.filter(f => f.level === lv)
          if (!rows.length && lv === 4 && F.length) return (
            <div key={lv} className="study-level">
              <div className="study-level-name">{LEVEL[lv]}</div>
              <p className="study-thin" data-testid="study-links-thin">Nothing to say yet. Bloom sets each mood beside what came before it (a Claude or ChatGPT sitting of an hour or more, climbing or a workout, music, songs you said were good for you or hard on you, a tiring state you logged). It speaks once at least 3 moods were logged after one, on 2 days or more, and 3 at other times, counting only from when it could see that thing.</p>
            </div>
          )
          if (!rows.length) return null
          return (
            <div key={lv} className="study-level">
              <div className="study-level-name">{LEVEL[lv]}</div>
              {rows.map(f => (
                <div key={f.id} className={`study-card ${fb[f.id] === 'no' ? 'denied' : ''}`} data-testid="study-finding">
                  <p>{f.text}</p>
                  <div className="study-meta">
                    <span className={`study-sure s-${f.sure.replace(/\s+/g, '-')}`}>{f.sure}</span>
                    <span>from {f.basis}</span>
                    <span className="study-marks">
                      <button type="button" className={fb[f.id] === 'yes' ? 'on' : ''} aria-pressed={fb[f.id] === 'yes'} onClick={() => mark(f.id, 'yes')}>True</button>
                      <button type="button" className={fb[f.id] === 'no' ? 'on no' : ''} aria-pressed={fb[f.id] === 'no'} onClick={() => mark(f.id, 'no')}>Not me</button>
                    </span>
                  </div>
                  {fb[f.id] === 'no' && <div className="study-thin">You said this isn’t you. Bloom keeps counting, but won’t lean on it.</div>}
                </div>
              ))}
            </div>
          )
        })}
      </section>

      <section className="study-sec">
        <h3>What it expects of {nice(tomorrow)}</h3>
        {(preds[tomorrow] || []).length === 0
          ? <p className="study-thin">No predictions yet. It writes them down the evening before, once it has three days to go on.</p>
          : (preds[tomorrow] || []).map(p => (
            <div key={p.id} className="study-card" data-testid="study-prediction"><p>{p.text}</p><div className="study-meta"><span>{p.basis}</span></div></div>
          ))}
        <p className="study-thin">These are written down now and checked against what actually happens. Nothing is adjusted afterwards.</p>
      </section>

      <section className="study-sec">
        <h3>How its guesses have gone</h3>
        {judged.length === 0
          ? <p className="study-thin">Nothing to score yet. The first results arrive the day after its first predictions.</p>
          : <div className="study-score" data-testid="study-score"><b>{hits} of {judged.length}</b> predictions came true ({Math.round((hits / judged.length) * 100)}%). {agreed.length < F.length ? `You have marked ${F.length - agreed.length} finding${F.length - agreed.length === 1 ? '' : 's'} as not you.` : ''}</div>}
        {past.filter(d => d.date < today).slice(0, 5).map(d => (
          <div key={d.date} className="study-day">
            <div className="study-level-name">{nice(d.date)}</div>
            {d.items.map(p => (
              <div key={p.id} className="study-row"><span className={`study-dot ${p.hit === true ? 'hit' : p.hit === false ? 'miss' : ''}`}>{p.hit === true ? '✓' : p.hit === false ? '✕' : '·'}</span><span>{p.text}{p.hit === null ? ' (nothing recorded to check it against)' : ''}</span></div>
            ))}
          </div>
        ))}
      </section>

      {Object.keys(answers).length > 0 && (
        <section className="study-sec" data-testid="study-told">
          <h3>What you have told it</h3>
          {Object.entries(answers).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).map(([id, a]) => (
            <div key={id} className="study-row"><span className="study-dot">“</span><span><span className="study-thin" style={{ display: 'block', margin: 0 }}>{a.question}</span><b>{a.text || a.choice}</b></span></div>
          ))}
        </section>
      )}

      {L.length > 0 && (
        <section className="study-sec">
          <h3>Still out of reach</h3>
          {L.map((l, i) => <div key={i} className="study-row"><span className="study-dot">{l.need}</span><span>{l.text}. Opens after {l.need} more day{l.need === 1 ? '' : 's'} of records.</span></div>)}
        </section>
      )}
    </div>
  )
}
