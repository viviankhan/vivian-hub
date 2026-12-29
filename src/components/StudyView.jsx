// src/components/StudyView.jsx
// ─────────────────────────────────────────────────────────────
// Insights. The front is one thing to read, then Body, Mind and Goals as three
// blobs with Synthesize between them (InsightBlobs.jsx). Everything else is one
// page at a time behind those, with Back at the top:
//
//   A BLOB          its three most important recorded things, then More, which
//                   also has the longer views (`areas`, from Informatics.jsx)
//   SYNTHESIZE      what has been noticed across two of them
//   THE FIRST THING its days, and your marks (StudyPortrait.jsx)
//   YOU             under Mind: the profile (YouCard.jsx, lib/you.js), the
//                   folded sections and the older notebook (lib/study.js)
//   SEARCH          finds a view or answers a question. Questions about where
//                   time went are answered by Insights (`time`), the rest from
//                   everything recorded (lib/ask.js). Where you were, and what
//                   goes with a place, is lib/placeAnswer.js
//
// The predictions and your marks are kept in your account
// (the `study` blob), so the score is the same on every device.
// ─────────────────────────────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { dbGet, dbMergeSet, dbSet } from '../lib/storage.js'
import { dayRecords, findings, locked, predict, score, dayKey, questions, howItWent, madeLate } from '../lib/study.js'
import { workOffSkips } from '../lib/timeOff.js'
import { affectAnswer, answer } from '../lib/ask.js'
import { LittleGlobe } from './TravelMap.jsx'
import { placeAnswer } from '../lib/placeAnswer.js'
import { buildIndex } from '../lib/searchIndex.js'
import { gatherRecallData } from '../lib/recallData.js'
import { getThoughts, getTimeLogs, getNotes, getTrackerEntries, getTrackerFolders, getVacations, getStudyTimes } from '../lib/storage.js'
import { getRoutes, tripMode } from '../lib/ride.js'
import { studyOffThread } from '../lib/studyWorker.js'
import { listPapers, papersAvailable } from '../lib/papers.js'
import { getSavedPlaces } from '../lib/places.js'
import { emotionMeta } from '../lib/wellness.js'
import { useMissing, MISSING_TITLE, MISSING_LINE } from '../lib/useCoverage.js'
import { allMoods, linksFrom } from '../lib/moodLinks.js'
import { pastWeather, useWeather } from '../lib/weatherStore.js'
import { dayStory, filler } from '../lib/filled.js'
import { makeDayReflection } from '../lib/dayRecall.js'
import { getJournal } from '../lib/lifelog.js'
import { study } from '../lib/scientist.js'
import StudyPortrait, { PortraitLead, Recent, theoriesOf, Marks, Fold } from './StudyPortrait.jsx'
import { DayCells, SleepWake } from './LivingInsights.jsx'
import { BlobField, First, AreaPage, LinksPage } from './InsightBlobs.jsx'
import { areaFacts, firstThing } from '../lib/areaFacts.js'
import { organism, resting } from '../lib/organism.js'
import { Guesses } from './InsightPictures.jsx'
import { around } from '../lib/around.js'
import { bodyScene, goalScene, guessRows, moodScene } from '../lib/scene.js'
import { putAway } from '../lib/scientist.js'
import YouCard from './YouCard.jsx'
import Journal from './Journal.jsx'
import { useLifelogVersion } from './DayNote.jsx'
import { createPortal } from 'react-dom'
import { topicsOf } from '../lib/taste.js'
import '../styles/you.css'

const DAY = 86400000
const PLACE_ASKS = ['Which routes do I drive most?', 'Where do I spend the most time?', 'Where is my mood best?', 'Where do I feel worst physically?']
const shift = (key, n) => dayKey(new Date(key + 'T12:00:00').getTime() + n * DAY)
const nice = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
const LEVEL = { 1: 'The rhythm of your days', 2: 'How your days differ' }

export default function StudyView({ sessions = [], checkins: checked = [], placeStops = [], mapStops = placeStops, travelIn = null, recurringTasks = [], webRows = [], focusRuns = {}, episodes = [], effects = [], plays = [], genres = {}, songFeels = [], feelChoices = [], songTags = {}, phases = {}, nightFix = {}, entries = [], areas = {}, nights = [], goalTime = null, start = null, onOpened, time = null }) {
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
  const [journal, setJournal] = useState([]), [journalOpen, setJournalOpen] = useState(false), written = useLifelogVersion()
  useEffect(() => { let alive = true; getJournal().then(j => { if (alive) setJournal(Array.isArray(j) ? j : []) }).catch(() => {}); return () => { alive = false } }, [written])
  useEffect(() => {
    let alive = true
    const safe = (p, fb) => Promise.resolve().then(p).catch(() => fb)
    Promise.all([safe(gatherRecallData, {}), safe(getThoughts, []), safe(getTimeLogs, []), safe(getNotes, ''), safe(() => (papersAvailable ? listPapers() : []), []), safe(getTrackerEntries, []), safe(getTrackerFolders, []), safe(getVacations, []), safe(getStudyTimes, {}), safe(() => Promise.all(Array.from({ length: 120 }, (_, i) => dbGet('wellness_day_recall_' + shift(today, -i)))), [])])
      .then(([life, thoughts, timeLogs, notes, papers, records, folders, vacations, studyTimes, remembered]) => { if (alive) setRecall({ data: life || {}, thoughts: Array.isArray(thoughts) ? thoughts : [], records, folders, vacations, studyTimes, remembered: remembered.flat().filter(Boolean) }); if (alive) setLogged(Array.isArray(timeLogs) ? timeLogs : []); if (alive) setIndex(buildIndex({ ...life, thoughts, timeLogs, notes, papers: Array.isArray(papers) ? papers : [], places: (() => { try { return getSavedPlaces() } catch { return [] } })(), emotionName: (id) => emotionMeta(id)?.name || '' })) })
    return () => { alive = false }
  }, [])
  // Every mood you kept, on a check-in, a journal entry or a task's own note.
  const checkins = useMemo(() => allMoods({ checkins: checked, journal, dayNotes: recall?.data?.dayNotes }), [checked, journal, recall])
  // What each day was like outside, while Weather is on.
  const wx = useWeather(), wxAt = wx.on && wx.spot ? `${wx.spot.lat},${wx.spot.lng}` : '', [weather, setWeather] = useState({})
  useEffect(() => { if (!wxAt) { setWeather({}); return } let alive = true; pastWeather({ spot: wx.spot, today }).then(v => { if (alive) setWeather(v) }).catch(() => {}); return () => { alive = false } }, [wxAt, today])   // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState('')
  const [reply, setReply] = useState(null)
  const [openRow, setOpenRow] = useState(null)
  const [typed, setTyped] = useState({})       // free-text answers being written, by question id

  // Nothing is worked out, or written in the notebook, from a history that was
  // cut off (lib/coverage.js).
  const loaded = useMissing('completions', 'log', 'commitments', 'recurring_tasks', 'place_events', 'place_events:older?', 'web_visits?'), whole = loaded === 'no'
  const records = useMemo(() => dayRecords({ sessions, checkins, arrivals, today, days: 60 }), [sessions, checkins, arrivals, today])
  const F0 = useMemo(() => (whole ? findings(records) : []), [records, whole])
  // What goes with your mood (lib/moodLinks.js), shown and marked like the rest.
  const links = useMemo(() => !whole ? [] : linksFrom({ appUse: sessions, webRows, checkins, journal, timeLogs: logged, episodes, effects, plays, songFeels, feelChoices, tasks: entries, goals: goalTime?.goals || [], now: Date.now() }).links,
    [sessions, webRows, checkins, journal, logged, episodes, effects, plays, songFeels, feelChoices, entries, goalTime, whole])
  const F = useMemo(() => [...F0, ...links], [F0, links])
  const L = useMemo(() => locked(records), [records])

  // Write tomorrow's predictions down once there is enough to make them, and
  // never rewrite a day's after the fact.
  useEffect(() => {
    if (!blob || saved.current || !whole) return
    const tomorrow = shift(today, 1)
    const preds = { ...(blob.predictions || {}) }
    let changed = false
    if (!preds[tomorrow]) { const p = predict(records, tomorrow, { notIn: Object.keys(workOffSkips()).some(k => k.endsWith(tomorrow)) }); if (p.length) { preds[tomorrow] = p.map(x => ({ ...x, madeAt: Date.now() })); changed = true } }
    for (const k of Object.keys(preds)) if (k < shift(today, -60)) { delete preds[k]; changed = true }
    if (changed || !blob.since) { saved.current = true; save({ ...latest.current, since: blob.since || today, predictions: preds }) }
  }, [blob, records, whole])   // eslint-disable-line react-hooks/exhaustive-deps

  // How a past day was, said afterwards. Ones said in Look back, before it was taken out, still count.
  const recalled = useMemo(() => { const out = {}; for (const r of recall?.remembered || []) for (const k of ['mood', 'energy']) if (r?.[k] != null) (out[r.date] ||= {})[k] = r[k]; return out }, [recall])
  const sayDay = async (date, k, v) => {
    const entry = makeDayReflection(date, { [k]: v }, { id: `rcl-${k}-${date}` }), key = 'wellness_day_recall_' + date; if (!entry) return
    try { const had = await dbGet(key), was = Array.isArray(had) ? had : []; await dbMergeSet(key, [...was.filter(r => r.id !== entry.id), entry], was); setRecall(r => r && { ...r, remembered: [...r.remembered.filter(x => x.id !== entry.id), entry] }) }
    catch (e) { console.warn('That day could not be saved', e) }
  }

  // The scientist reads everything once it is all loaded. Its theories are kept
  // in the account, so each is tested on the same terms on every device.
  // The study runs off the main thread (lib/studyWorker.js), so the screen never
  // freezes while the records are read. The last portrait stays up until the new one
  // is ready; an answer to an older question is dropped.
  const [portrait, setPortrait] = useState(null), job = useRef(0)
  useEffect(() => {
    if (!blob || !recall || !whole) { setPortrait(null); return }
    const work = (recurringTasks || []).find(t => t.block && t.location?.name)?.location?.name || ''
    const routes = getRoutes(), modes = (placeStops || []).map(s => { try { return tripMode(s, routes) } catch { return null } })
    const id = ++job.current
    studyOffThread({ today, now: Date.now(), sessions, checkins, journal, episodes, effects, entries, plays, genres, placeStops, workName: work, timeLogs: logged, thoughts: recall.thoughts, data: recall.data, songFeels, feelChoices, songTags, phases, nightFix, focusRuns, vacations: recall.vacations, studyTimes: recall.studyTimes, modes, goals: goalTime?.goals || [], remembered: recall.remembered, records: recall.records, folders: recall.folders, recalled, weather }, { ledger: blob.theories || {}, feedback: blob.feedback || {}, told: blob.told || {} })
      .then(p => { if (job.current === id) setPortrait(p) })
      .catch(e => { console.error('The portrait could not be worked out', e); if (job.current === id) setPortrait(null) })
  }, [blob, recall, today, sessions, checkins, journal, episodes, effects, entries, plays, genres, placeStops, recurringTasks, logged, songFeels, feelChoices, songTags, phases, nightFix, focusRuns, goalTime, whole, weather])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (portrait?.ledgerChanged && latest.current) save({ ...latest.current, since: latest.current.since || today, theories: portrait.ledger })
  }, [portrait])   // eslint-disable-line react-hooks/exhaustive-deps

  const feed = blob?.feedback || null
  const org = useMemo(() => (portrait ? organism({ table: portrait.table, symptomDays: portrait.strata.rows.flatMap(r => r.dates), stops: mapStops, genres, theories: portrait.theories, hidden: id => putAway(feed || {}, id) }) : null), [portrait, mapStops, genres, feed])
  // What was on the calendar, to say what a quiet stretch came after.
  const events = useMemo(() => (recall?.data?.commitments || []).filter(c => c.date && c.text).map(c => ({ title: c.text, date: c.date, off: !!(c.canceled || c.cancelled) })), [recall])
  const facts = useMemo(() => areaFacts({ portrait, today, sessions, nights, plays, entries, effects, episodes, stops: mapStops, links, goalTime, focusRuns, webRows, checkins, events, feedback: feed || {} }), [checkins, events, portrait, today, sessions, nights, plays, entries, effects, episodes, mapStops, links, goalTime, focusRuns, webRows, feed])
  // The pictures, and a row of days for Mind and Body. Nothing is drawn from a history still loading, or cut off.
  const scene = useMemo(() => (!portrait ? { mind: moodScene([], today), body: bodyScene({ today }), goals: [] } : { mind: moodScene(checkins, today), body: bodyScene({ checkins, episodeDays: portrait?.strata.rows || [], effects, today }), goals: goalScene(goalTime?.progress) }), [checkins, portrait, effects, goalTime, today])
  // Days you didn't log, worked out from the rest, and what was recorded on a day.
  const fill = useMemo(() => (portrait ? filler({ table: portrait.table, texts: portrait.texts, today }) : null), [portrait, today])
  const storyOf = (date) => dayStory(date, { table: portrait?.table, texts: portrait?.texts, entries, episodes, effects })
  // What tends to come with a picture you tap. Worked out only when you do.
  const aroundIt = useCallback((what, only) => around(what, { only, table: portrait?.table || [], checkins, episodes, effects, theories: portrait?.theories || [], feedback: feed || {}, today }), [portrait, checkins, episodes, effects, feed, today])
  // Where you are: the front, then each page opened from it. Back goes to the
  // one before, at the place you left it. A blob's page is 'area-' and its id,
  // since Goals is also the name of a view.
  const parentOf = (id) => (id === 'study' ? 'mind' : Object.keys(areas).find(k => areas[k].some(p => p.id === id)))
  const [trail, setTrail] = useState(() => (start && parentOf(start) ? [{ id: 'front' }, ...(parentOf(start) === 'places' ? [] : [{ id: 'area-' + parentOf(start) }]), { id: start }] : [{ id: 'front' }]))
  const [more, setMore] = useState(() => new Set())
  const [searching, setSearching] = useState(false)
  const at = trail.at(-1).id, moved = useRef(false), page = useRef(null)
  // The journal is the same sheet Today opens, over this page.
  const go = (id) => { if (id === 'journal') { setJournalOpen(true); return } setSearching(false); if (id === at) return; moved.current = true; const y = window.scrollY; setTrail(t => [...t.slice(0, -1), { ...t.at(-1), y }, { id }]) }
  const back = () => { moved.current = true; setTrail(t => (t.length > 1 ? t.slice(0, -1) : t)) }
  onOpened.current = go
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    const { y } = trail.at(-1)
    window.scrollTo(0, y || 0)
    if (y == null) page.current?.querySelector('h1')?.focus({ preventScroll: true })
  }, [trail])

  if (!blob) return <div className="in-empty">Opening the notebook…</div>
  const askIt = () => {
    if (!q.trim()) return
    window.dispatchEvent(new CustomEvent('you-asked', { detail: topicsOf(q) }))   // what you ask about moves up in the profile
    setOpenRow(null)
    const where = travelIn && placeAnswer(q, travelIn)
    if (where) { time?.clear(); setReply({ q: q.trim(), ...where }); return }
    const does = affectAnswer(q, (what, only) => aroundIt(what, only))
    if (does) { time?.clear(); setReply({ q: q.trim(), ...(portrait ? does : { text: 'Your records are still loading. Ask again in a moment.', rows: [] }) }); return }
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
  const since = blob.since || today

  const table = portrait?.table || [], T = theoriesOf(portrait, fb), lead = portrait?.lead, weekAgo = shift(today, -7)
  const all = [{ id: 'study', title: 'What Bloom knows about you', note: 'Your profile, your words and Bloom’s guesses', words: 'you profile portrait patterns predictions' }, ...Object.values(areas).flat()]
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean), hit = (s) => words.every(w => s.toLowerCase().includes(w))
  const whereIs = (id) => ['body', 'mind', 'goals', 'links'].find(k => facts[k].some(x => x.id === id) || facts.before[k].some(x => x.id === id))
  const found = words.length ? [
    ...all.filter(p => hit(`${p.title} ${p.note || ''} ${p.words || ''}`)).map(p => ({ id: p.id, text: p.title, go: () => go(p.id) })),
    ...[...T.open, ...T.before].filter(t => whereIs(t.id) && hit(`${t.head} ${t.text}`)).slice(0, 4).map(t => ({ id: t.id, text: t.head, kind: t.past ? 'Before' : 'Noticed', go: () => { const k = whereIs(t.id), id = k === 'links' ? k : 'area-' + k; setMore(m => new Set(m).add(id)); go(id) } })),
  ].slice(0, 7) : []

  // Until everything has loaded nothing is called empty.
  const cutOff = loaded === 'yes', stillLoading = !recall || loaded === 'reading' ? 'One moment…' : 'Nothing could be worked out just now.'
  const waiting = cutOff ? `${MISSING_TITLE} ${MISSING_LINE}` : portrait ? null : stillLoading   // what a blob’s page says instead of a count
  const shape = org || resting(), first = cutOff ? { kind: 'none', cutOff, title: MISSING_TITLE, note: MISSING_LINE } : firstThing({ portrait, facts, org }), area = shape.areas.find(a => 'area-' + a.id === at), part = all.find(p => p.id === at)
  const lastDays = (k) => Array.from({ length: 14 }, (_, i) => { const date = shift(today, i - 13), v = table.find(r => r.date === date)?.[k]; return { date, v: Number.isFinite(v) ? v : null, fill: Number.isFinite(v) ? null : fill?.(date, k) || null } })
  const ctx = { story: storyOf, onJournal: () => setJournalOpen(true), say: { mind: (d, v) => sayDay(d, 'mood', v), body: (d, v) => sayDay(d, 'energy', v) }, fb, mark, table, weekAgo, scene, effects, today, texts: portrait?.texts, chains: (portrait?.chains || []).filter(c => !c.steps.some(t => putAway(feed || {}, t.id))), others: (portrait?.others || []).filter(t => !putAway(feed || {}, t.id)), around: aroundIt, days: { mind: lastDays('mood'), body: lastDays('energy') } }, toggle = (id) => setMore(m => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const partsOf = (id) => [...(areas[id] || []), ...(id === 'mind' ? [all[0]] : [])]
  const NAMES = { front: 'Insights', links: 'Synthesize', ...Object.fromEntries(shape.areas.map(a => ['area-' + a.id, a.name])), ...Object.fromEntries(all.map(p => [p.id, p.title])) }
  const known = trail.length > 1 && NAMES[trail.at(-2).id]
  const body = !part ? null : part.id === 'music' && portrait && !portrait.currents?.rows?.length ? <p className="you-quiet">No kind of music kept turning up in the last 28 days.</p> : part.id === 'recent' || part.id === 'music' ? <Recent s={portrait} /> : part.id === 'sleep' ? <SleepWake nights={nights} table={table} since={weekAgo} go={go} /> : part.id === 'study' ? you() : part.render()

  return (
    <div className="study you living" data-testid="study">
      {journalOpen && createPortal(<Journal reading onClose={() => setJournalOpen(false)} />, document.body)}
      <div className="lv-top">{at === 'front' ? <h1>Insights</h1> : <button type="button" className="lv-back" data-testid="ins-back" onClick={back}><svg width="11" height="18" viewBox="0 0 11 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 2L2 9l7 7" /></svg><span className="lv-sr">Back to </span>{known}</button>}<button type="button" onClick={() => setSearching(v => !v)} aria-expanded={searching} aria-label={searching ? 'Close search' : 'Search Insights'} data-testid="lv-search"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">{searching ? <path d="M6 6l12 12M18 6L6 18" /> : <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20 20" /></>}</svg></button></div>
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
        {(travelIn || time?.people.length > 0 || time?.suggestions.length > 0) && <Fold title="Things you can ask" testid="study-ask-ideas">
          <div className="in-try">
            {travelIn && PLACE_ASKS.map(t => <button type="button" key={t} className="in-pill" onClick={() => { setQ(t); time?.clear(); setReply({ q: t, ...placeAnswer(t, travelIn) }) }}>{t}</button>)}
            {(time?.suggestions || []).map(t => <button type="button" key={t} className="in-pill" onClick={() => askTime(t)}>{t}</button>)}
            {(time?.people || []).map(p => <button type="button" key={p.name} className="in-pill" onClick={() => askTime(p.name)}>{p.name}</button>)}
          </div>
        </Fold>}
      </section>}

      {!searching && <div key={at} className="bl-turn" ref={page}>
        {at === 'front' && <>
          {travelIn && areas.places && <LittleGlobe regions={travelIn().regions} onOpen={() => go('places')} />}
          {first?.kind !== 'fact' && <First first={first} loading={stillLoading} onOpen={() => go(first.kind === 'lead' ? 'first' : 'area-' + first.area)} />}
          <BlobField org={shape} waiting={!!waiting} scene={scene} goalsKnown={goalTime?.known} onArea={id => go('area-' + id)} onLinks={() => go('links')} fitKey={first?.title} />
          {!waiting && <Guesses rows={guessRows({ predictions: preds[tomorrow] || [], records, past, today })} />}
        </>}
        {at === 'first' && <PortraitLead s={portrait} ready={!!recall && loaded !== 'reading'} cutOff={cutOff} since={since} recorded={records.length} fb={fb} mark={mark} table={table}
          picture={lead?.change ? <DayCells table={table} k={lead.change.key} since={weekAgo} label={lead.change.text} /> : null} />}
        {area && <AreaPage area={area} waiting={waiting} items={facts[area.id]} goalsKnown={goalTime?.known} before={facts.before[area.id]} parts={partsOf(area.id)} more={more.has(at)} onMore={() => toggle(at)} onPart={go} ctx={ctx} />}
        {at === 'links' && <LinksPage waiting={waiting} items={facts.links} before={facts.before.links} more={more.has('links')} onMore={() => toggle('links')} onPart={go} ctx={ctx} />}
        {part && <section className="lv-part" id={`lv-part-${part.id}`} data-testid={`lv-part-${part.id}`}><h1 tabIndex={-1}>{part.title}</h1><div className="lv-part-in">{body}</div></section>}
      </div>}
    </div>
  )

  // What Bloom knows about you, and the older notebook.
  function you() {
    return <>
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
        {[1, 2].map(lv => {   /* what goes with what is under Synthesize, and only there */
          const rows = F.filter(f => f.level === lv)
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
    </>
  }
}
