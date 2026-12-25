// src/components/StudyView.jsx
// ─────────────────────────────────────────────────────────────
// Insights, one page about you, from the top:
//
//   THE LEAD        one pattern or change to read (lib/scientist.js)
//   THE MAP         the last 28 days as one living shape (lib/organism.js,
//                   LivingInsights.jsx). It is the way to everything below.
//   WHAT IS NOTICED each finding once, with the days behind it, then changes
//   YOU             the profile (YouCard.jsx, lib/you.js), the folded sections
//                   (StudyPortrait.jsx) and the older notebook (lib/study.js):
//                   Bloom's questions, predictions and how they held up
//   EACH VIEW       under the part of life it belongs to (`areas`, from
//                   Informatics.jsx), opened in place
//   SEARCH          finds a view or answers a question. Questions about where
//                   time went are answered by Insights (`time`), the rest from
//                   everything recorded (lib/ask.js)
//
// The predictions and your marks are kept in your account
// (the `study` blob), so the score is the same on every device.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from 'react'
import { dbGet, dbSet } from '../lib/storage.js'
import { dayRecords, findings, locked, predict, score, dayKey, questions, howItWent, madeLate } from '../lib/study.js'
import { workOffSkips } from '../lib/timeOff.js'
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
import StudyPortrait, { PortraitLead, Theory, Recent, theoriesOf, Marks, Fold } from './StudyPortrait.jsx'
import { LivingMap, DayCells, SleepWake, Part, Section, toSection } from './LivingInsights.jsx'
import { organism, resting } from '../lib/organism.js'
import { putAway } from '../lib/scientist.js'
import YouCard from './YouCard.jsx'
import { topicsOf } from '../lib/taste.js'
import '../styles/you.css'

const DAY = 86400000
const shift = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() + n * DAY)
const nice = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
const short = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const LEVEL = { 1: 'The rhythm of your days', 2: 'How your days differ', 3: 'What tends to follow', 4: 'What shows up alongside your mood' }

export default function StudyView({ sessions = [], checkins = [], placeStops = [], mapStops = placeStops, recurringTasks = [], webRows = [], episodes = [], effects = [], plays = [], genres = {}, songFeels = [], feelChoices = [], entries = [], areas = {}, nights = [], start = null, onOpened, time = null }) {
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
    if (!preds[tomorrow]) { const p = predict(records, tomorrow, { notIn: Object.keys(workOffSkips()).some(k => k.endsWith(tomorrow)) }); if (p.length) { preds[tomorrow] = p.map(x => ({ ...x, madeAt: Date.now() })); changed = true } }
    for (const k of Object.keys(preds)) if (k < shift(today, -60)) { delete preds[k]; changed = true }
    if (changed || !blob.since) { saved.current = true; save({ ...latest.current, since: blob.since || today, predictions: preds }) }
  }, [blob, records])   // eslint-disable-line react-hooks/exhaustive-deps

  // The scientist reads everything once it is all loaded. Its theories are kept
  // in the account, so each is tested on the same terms on every device.
  const portrait = useMemo(() => {
    if (!blob || !recall) return null
    const work = (recurringTasks || []).find(t => t.block && t.location?.name)?.location?.name || ''
    try {
      return study({ today, now: Date.now(), sessions, checkins, journal, episodes, effects, entries, plays, genres, placeStops, workName: work, timeLogs: logged, thoughts: recall.thoughts, data: recall.data }, { ledger: blob.theories || {}, feedback: blob.feedback || {}, told: blob.told || {} })
    } catch (e) { console.error('The portrait could not be worked out', e); return null }
  }, [blob, recall, today, sessions, checkins, journal, episodes, effects, entries, plays, genres, placeStops, recurringTasks, logged])
  useEffect(() => {
    if (portrait?.ledgerChanged && latest.current) save({ ...latest.current, since: latest.current.since || today, theories: portrait.ledger })
  }, [portrait])   // eslint-disable-line react-hooks/exhaustive-deps

  const feed = blob?.feedback || null
  const org = useMemo(() => (portrait ? organism({ table: portrait.table, symptomDays: portrait.strata.rows.flatMap(r => r.dates), stops: mapStops, genres, theories: portrait.theories, hidden: id => putAway(feed || {}, id) }) : null), [portrait, mapStops, genres, feed])
  const spot = (id) => (id === 'study' ? 'lv-you' : 'lv-part-' + id)   // where a link from elsewhere in Bloom lands
  const [openParts, setOpenParts] = useState(() => new Set(start ? [start] : []))
  const [more, setMore] = useState(false)
  const [openFinding, setOpenFinding] = useState(null)
  const [searching, setSearching] = useState(false)
  const openPart = (id) => { setOpenParts(s => new Set(s).add(id)); setSearching(false); setTimeout(() => toSection(spot(id)), 60) }
  onOpened.current = openPart
  const arrived = useRef(false)
  useEffect(() => { if (org && start && !arrived.current) { arrived.current = true; setTimeout(() => toSection(spot(start)), 120) } }, [org, start])

  if (!blob) return <div className="in-empty">Opening the notebook…</div>
  const askIt = () => {
    if (!q.trim()) return
    window.dispatchEvent(new CustomEvent('you-asked', { detail: topicsOf(q) }))   // what you ask about moves up in the profile
    setOpenRow(null)
    if (time?.ask(q.trim())) { setReply(null); return }
    time?.clear()
    setReply({ q: q.trim(), ...answer(q, { rows: index, records, findings: F, now: Date.now() }) })
  }
  const askTime = (text) => { setQ(text); setReply(null); time.ask(text, true) }
  const answers = blob.answers || {}
  const Q = questions(F, { feedback: blob.feedback || {}, answers, max: 2 })
  const tell = (qu, choice, text = '') => save({ ...blob, answers: { ...answers, [qu.id]: { choice, text, about: qu.about, question: qu.text, at: Date.now() } } })
  const fb = blob.feedback || {}
  const mark = (id, v) => { const f = latest.current?.feedback || {}; save({ ...latest.current, feedback: { ...f, [id]: f[id] === v ? undefined : v } }) }
  // Hide old task predictions that treated blanks as misses; don't rewrite the notebook.
  const preds = Object.fromEntries(Object.entries(blob.predictions || {}).map(([date, rows]) => [date, rows.filter(p => p.kind !== 'slip')]))
  const tomorrow = shift(today, 1)
  // Every past prediction, checked.
  const past = Object.keys(preds).filter(k => k <= today).sort().reverse().map(k => {
    const rec = records.find(r => r.date === k)
    return { date: k, rec, items: preds[k].map(p => ({ ...p, hit: k < today || true ? score(p, rec) : null, late: madeLate(p) })) }
  })
  const judged = past.filter(d => d.date < today).flatMap(d => d.items).filter(p => p.hit !== null)
  const hits = judged.filter(p => p.hit).length, missed = past.filter(d => d.date < today).flatMap(d => d.items).filter(p => !p.late).length - judged.length
  const since = blob.since || today

  const table = portrait?.table || [], T = theoriesOf(portrait, fb), lead = portrait?.lead
  const changed = (portrait?.changes || []).filter(c => c.key !== lead?.change?.key)
  // Each finding is on the page once: the lead at the top, the rest in one list,
  // with the ones drawn on the map first and under the same numbers.
  const numbers = new Map((org?.links || []).map(l => [l.id, l.n]))
  const showing = T.open.filter(t => t.id !== lead?.theory).sort((a, b) => (numbers.get(a.id) || 9) - (numbers.get(b.id) || 9)), weekAgo = shift(today, -7), before = T.before.filter(t => t.id !== lead?.theory)
  // Opens the finding itself, with its numbers and days, and brings it into view.
  const toFinding = (id) => {
    if (id !== lead?.theory) { setOpenFinding(id); if (showing.findIndex(t => t.id === id) > 2) setMore(true) }
    setTimeout(() => {
      const el = document.getElementById(id === lead?.theory ? 'lv-lead' : 'lv-' + id); if (!el) return
      const fold = el.closest('.you-fold'); if (fold) fold.open = true
      const d = el.querySelector('.you-evidence'); if (d) d.open = true
      el.scrollIntoView({ block: 'start' }); el.querySelector('.lv-row, .you-evidence > summary')?.focus({ preventScroll: true })
    }, 60)
  }
  const show = (t) => <Theory key={t.id} t={t} fb={fb} mark={mark} table={table} n={numbers.get(t.id)} open={openFinding === t.id} onToggle={() => setOpenFinding(openFinding === t.id ? null : t.id)} />
  const all = Object.values(areas).flatMap(a => a.map(p => p))
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean), hit = (s) => words.every(w => s.toLowerCase().includes(w))
  const found = words.length ? [
    ...all.filter(p => hit(`${p.title} ${p.note || ''} ${p.words || ''}`)).map(p => ({ id: p.id, text: p.title, go: () => openPart(p.id) })),
    ...[...T.open, ...T.before].filter(t => hit(`${t.head} ${t.text}`)).slice(0, 4).map(t => ({ id: t.id, text: t.head, kind: t.past ? 'Before' : 'Noticed', go: () => { setSearching(false); setTimeout(() => toFinding(t.id), 60) } })),
  ].slice(0, 7) : all.map(p => ({ id: p.id, text: p.title, go: () => openPart(p.id) }))

  // Until everything has loaded nothing is called empty.
  const shape = org || resting(), quiet = shape.areas.filter(a => a.recorded === 0)
  const row = (p) => <Part key={p.id} part={p.id === 'recent' || p.id === 'music' ? { ...p, render: () => <Recent s={portrait} /> } : p.id === 'sleep' ? { ...p, render: () => <SleepWake nights={nights} table={table} since={weekAgo} go={openPart} /> } : p} open={openParts.has(p.id)}
    onToggle={() => setOpenParts(s => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n })} />

  return (
    <div className="study you living" data-testid="study">
      <div className="lv-top"><h1>Insights</h1><button type="button" onClick={() => setSearching(v => !v)} aria-expanded={searching} aria-label={searching ? 'Close search' : 'Search Insights'} data-testid="lv-search"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">{searching ? <path d="M6 6l12 12M18 6L6 18" /> : <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20 20" /></>}</svg></button></div>
      {searching && <section className="you-ask" data-testid="study-ask">
        <div className="study-askbar">
          <input autoFocus value={q} onChange={e => { setQ(e.target.value); setReply(null); time?.clear() }} onKeyDown={e => { if (e.key === 'Enter') askIt() }} enterKeyHint="search" data-testid="study-ask-input"
            placeholder="Find or ask anything" aria-label="Find or ask about anything you’ve recorded" />
          <button type="button" onClick={askIt} disabled={!q.trim()} data-testid="study-ask-go">Ask</button>
        </div>
        {!reply && !time?.answer && <div className="lv-found" data-testid="lv-found">{found.map(x => <button key={x.id} type="button" onClick={x.go}><span>{x.text}</span>{x.kind && <small>{x.kind}</small>}</button>)}</div>}
        {time?.answer}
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
        {(time?.people.length > 0 || time?.suggestions.length > 0) && <Fold title="Things you can ask" testid="study-ask-ideas">
          <div className="in-try">
            {time.suggestions.map(t => <button type="button" key={t} className="in-pill" onClick={() => askTime(t)}>{t}</button>)}
            {time.people.map(p => <button type="button" key={p.name} className="in-pill" onClick={() => askTime(p.name)}>{p.name}</button>)}
          </div>
        </Fold>}
      </section>}

      <div id="lv-lead"><PortraitLead s={portrait} ready={!!recall} since={since} recorded={records.length} fb={fb} mark={mark}
        table={table} n={numbers.get(lead?.theory)} picture={lead?.change ? <DayCells table={table} k={lead.change.key} since={weekAgo} label={lead.change.text} /> : null} /></div>

      <LivingMap org={shape} opened={openFinding} onArea={id => toSection(quiet.some(a => a.id === id) ? 'lv-area-quiet' : 'lv-area-' + id)} onYou={() => toSection('lv-you')} onLink={toFinding} />

      {(showing.length > 0 || before.length > 0 || T.gone.length > 0) && <Section id="lv-showing" title={showing.length > 0 ? 'What keeps showing up' : 'From before'} testid="portrait-theories">
        {showing.slice(0, more ? undefined : 3).map(show)}
        {showing.length > 3 && <button type="button" className="lv-more" onClick={() => setMore(v => !v)}>{more ? 'Show fewer' : `Show ${showing.length - 3} more`}</button>}
        {before.length > 0 && <Fold title="What showed up before" count={before.length} testid="portrait-before">{before.map(show)}</Fold>}
        {T.gone.length > 0 && <Fold title="What didn’t hold up" count={T.gone.length} testid="portrait-gone">{T.gone.map(show)}</Fold>}
      </Section>}

      {changed.length > 0 && <Section id="lv-changed" title="What changed lately" sub={`${short(weekAgo)} to ${short(shift(today, -1))}, beside the four weeks before.`} testid="portrait-changes">
        {changed.slice(0, 2).map(c => <div key={c.key} className="lv-finding change"><p className="head">{c.head}</p><p>{c.text}</p>
          <DayCells table={table} k={c.key} since={weekAgo} label={c.text} />
          <p className="you-quiet">{c.n} recorded days this week and {c.nBefore} before, {c.source}.</p></div>)}
        {changed.length > 2 && <Fold title="More that changed" count={changed.length - 2}>{changed.slice(2).map(c => <div key={c.key} className="lv-finding change"><p className="head">{c.head}</p><p>{c.text}</p></div>)}</Fold>}
      </Section>}

      <Section id="lv-you" title="What Bloom knows about you">
      <YouCard profile={portrait?.who} texts={portrait?.texts} checkins={checkins} today={today} told={blob.told || {}} onTell={told => save({ ...latest.current, told })} fb={fb} mark={mark} />
        <StudyPortrait s={portrait} fb={fb} mark={mark} />
      <Fold title="Look a little closer" testid="study-more">
      {Q.length > 0 && (
        <section className="study-sec" data-testid="study-questions">
          <h3>Something I’m wondering</h3>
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
        <h3>Other things I’ve noticed</h3>
        {F.length === 0 && <p className="study-thin">I’ll get a clearer picture as you go about your days.</p>}
        {[1, 2, 3, 4].map(lv => {
          const rows = F.filter(f => f.level === lv)
          if (!rows.length && lv === 4 && F.length) return (
            <div key={lv} className="study-level">
              <div className="study-level-name">{LEVEL[lv]}</div>
              <p className="study-thin" data-testid="study-links-thin">Nothing stands out just yet.</p>
            </div>
          )
          if (!rows.length) return null
          return (
            <div key={lv} className="study-level">
              <div className="study-level-name">{LEVEL[lv]}</div>
              {rows.map(f => (
                <div key={f.id} className={`study-card ${fb[f.id] === 'no' ? 'denied' : ''}`} data-testid="study-finding">
                  <p>{f.text}</p>
                  {f.note && <p className="you-quiet">{f.note}</p>}
                  <div className="study-meta">
                    <span>{lv > 2 && /guess|early/.test(f.sure) ? 'A tentative connection, from' : 'From'} {f.basis}{lv < 4 ? ' with records' : ''}.</span>
                    <Marks id={f.id} fb={fb} mark={mark} hide={false} />
                  </div>
                  {fb[f.id] === 'no' && <div className="study-thin">You’ve corrected this. I won’t use it to make suggestions.</div>}
                </div>
              ))}
            </div>
          )
        })}
      </section>

      <section className="study-sec">
        <h3>A guess about tomorrow</h3>
        {(preds[tomorrow] || []).length === 0
          ? <p className="study-thin">I don’t have enough to make a useful guess yet.</p>
          : (preds[tomorrow] || []).map(p => (
            <div key={p.id} className="study-card" data-testid="study-prediction"><p>{p.text}</p><div className="study-meta"><span>{p.basis}</span></div></div>
          ))}
        {(preds[tomorrow] || []).length > 0 && <p className="study-thin">I saved these guesses before the day began. I’ll compare them with what you actually record.</p>}
      </section>

      <section className="study-sec">
        <h3>How my guesses have held up</h3>
        {judged.length === 0
          ? <p className="study-thin">Nothing to compare just yet.</p>
          : <div className="study-score" data-testid="study-score">So far, <b>{hits} of {judged.length}</b> guesses landed in the range I gave you ({Math.round((hits / judged.length) * 100)}%).{missed > 0 ? ` There wasn’t enough recorded to check ${missed} other${missed === 1 ? '' : 's'}.` : ''}</div>}
        {past.filter(d => d.date < today).slice(0, 5).map(d => (
          <div key={d.date} className="study-day">
            <div className="study-level-name">{nice(d.date)}</div>
            {d.items.map(p => (
              <div key={p.id} className="study-row"><span>{howItWent(p, d.rec)} <b>{p.hit === true ? 'In range' : p.hit === false ? 'Outside the range' : p.late ? 'Not a prior guess' : 'Couldn’t check'}</b></span></div>
            ))}
          </div>
        ))}
      </section>

      {Object.keys(answers).length > 0 && (
        <section className="study-sec" data-testid="study-told">
          <h3>Things you’ve told me</h3>
          {Object.entries(answers).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).map(([id, a]) => (
            <div key={id} className="study-row"><span className="study-dot">“</span><span><span className="study-thin" style={{ display: 'block', margin: 0 }}>{a.question}</span><b>{a.text || a.choice}</b></span></div>
          ))}
        </section>
      )}

      {L.length > 0 && (
        <section className="study-sec">
          <h3>What I’m still learning</h3>
          {L.map(l => <p key={l.text}>{l.text}</p>)}
          <p className="study-thin">I need more comparable records before saying anything useful.</p>
        </section>
      )}
      </Fold>
      </Section>

      {/* Every view, by the part of life it belongs to. A part with nothing
          recorded lately has no heading of its own, but its views stay. */}
      {shape.areas.filter(a => a.recorded !== 0).map(a => <Section key={a.id} id={'lv-area-' + a.id} title={a.name}>{(areas[a.id] || []).map(row)}</Section>)}
      {quiet.length > 0 && <Section id="lv-area-quiet" title="Nothing recorded lately">{quiet.flatMap(a => areas[a.id] || []).map(row)}</Section>}

      <p className="you-quiet">This picture comes from your own records. You can correct anything that doesn’t fit.</p>
    </div>
  )
}
