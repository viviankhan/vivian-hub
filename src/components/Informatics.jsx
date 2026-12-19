// src/components/Informatics.jsx
// ─────────────────────────────────────────────────────────────
// The "Insights" tab — where your time, your skills and your wellbeing went,
// read from everything you finished and every check-in you made.
//
// The page is built so no two numbers on it can disagree: one timeframe at the
// top — the past 7 days unless you set another — scopes everything below it,
// and nothing on it is cumulative. Under that, a row of headline tiles (time
// tracked, top area, mood, conditions), the question box — "how many hours on
// MCAT?", "what skills am I using?", "where does my time go?" — and then three
// views, Time · Skills · Mind & body, so each is a screen you can take in rather
// than a scroll you give up on. The arithmetic lives in lib/insights.js,
// lib/skills.js, lib/wellness.js and lib/timeframe.js; this file only lays it out.
// ─────────────────────────────────────────────────────────────
import { useMemo, useState } from 'react'
import PlacesDay from './PlacesDay.jsx'
import StudyView from './StudyView.jsx'
import TaskPatterns from './TaskPatterns.jsx'
import { Icon } from './IconPicker.jsx'
import { Glyph } from '../lib/glyphs.jsx'
import { useRememberedView } from './Segmented.jsx'
import { useTimeframe, TimeframePicker } from './Timeframe.jsx'
import MindBody from './WellnessInsights.jsx'
import LifeCards from './LifeCards.jsx'
import HealthProfile from './HealthProfile.jsx'
import { ScreenInsights } from './ScreenDay.jsx'
import PlacesInsights, { usePlaceInsights } from './PlacesInsights.jsx'
import GoalsView from './GoalsView.jsx'
import { computeEntries, filterByDates, aggregate, answerQuestion, fmtHours, decimalHours } from '../lib/insights.js'
import { computeSkills, skillCoverage, skillTrend } from '../lib/skills.js'
import { computeTopics } from '../lib/topics.js'
import { tagPeople, computePeople, findPerson } from '../lib/people.js'
import {
  DEFAULT_EFFECTS, keyToDate,
  moodSeriesBetween, moodSummary, effectTotalsBetween,
} from '../lib/wellness.js'

const VIEWS = [
  { id: 'study',  label: 'You',         glyph: 'sparkle' },
  { id: 'goals',  label: 'Goals',       glyph: 'star' },
  { id: 'time',   label: 'Time',        glyph: 'clock' },
  { id: 'skills', label: 'Skills',      glyph: 'target' },
  { id: 'places', label: 'Places',      glyph: 'pin' },
  { id: 'screen', label: 'Phone',       glyph: 'phone' },
  { id: 'body',   label: 'Mind & body', glyph: 'pulse' },
  { id: 'state',  label: 'How you’re running', glyph: 'sparkle' },
]
const DUR_CHIPS = [15, 30, 45, 60, 90, 120]
const sessions = (n) => `${n} session${n === 1 ? '' : 's'}`

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
function shortDate(date) {
  return date ? new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''
}
// "3 days ago" style label for a YYYY-MM-DD date.
function ago(date) {
  if (!date) return ''
  const days = Math.round((new Date(todayStr() + 'T12:00:00') - new Date(date + 'T12:00:00')) / 86400000)
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 14 ? `${days} days ago` : days < 60 ? `${Math.round(days / 7)} weeks ago` : `${Math.round(days / 30)} months ago`
}
// Change between two windows, in hours when either has hours, else in sessions.
function delta(t) {
  if (!t) return null
  const useMins = t.recentMins > 0 || t.priorMins > 0
  const d = useMins ? t.recentMins - t.priorMins : t.recentCount - t.priorCount
  if (!d) return null
  const label = useMins ? fmtHours(Math.abs(d)) : `${Math.abs(d)}×`
  return { up: d > 0, size: useMins ? d : d * 30, text: `${d > 0 ? '↑' : '↓'} ${label}` }
}

// ── Small pieces ───────────────────────────────────────────────

// A thin bar, filled to `frac` of the row, in the thing's own colour.
function Bar({ frac, color }) {
  return (
    <div className="in-bar" aria-hidden="true">
      <div className="in-bar-fill" style={{ width: `${Math.max(2, Math.min(100, frac * 100))}%`, background: color }} />
    </div>
  )
}

// The actual entries behind a number — date, title, hours, and the description
// and subtasks you wrote — newest first. `dark` inside the answer card.
function EntryLog({ entries = [], dark = false, initial = 8 }) {
  const [all, setAll] = useState(false)
  const shown = all ? entries : entries.slice(0, initial)
  if (!entries.length) return null
  return (
    <div className={`in-entries ${dark ? 'dark' : ''}`}>
      {shown.map((e, i) => (
        <div key={(e.date || '') + (e.title || '') + i} className="in-entry">
          <div className="in-entry-top">
            <span className="in-entry-date">{shortDate(e.date)}</span>
            <span className="in-entry-title">{e.title}</span>
            {e.mins > 0 && <span className="in-entry-mins">{fmtHours(e.mins)}</span>}
          </div>
          {e.desc && e.desc.trim() && <div className="in-entry-desc">{e.desc.trim()}</div>}
          {e.subList && e.subList.length > 0 && (
            <ul className="in-entry-subs">{e.subList.map((t, j) => <li key={j}>{t}</li>)}</ul>
          )}
        </div>
      ))}
      {entries.length > initial && (
        <button type="button" className="in-more" onClick={() => setAll(a => !a)}>
          {all ? 'Show fewer' : `Show all ${entries.length}`}
        </button>
      )}
    </div>
  )
}

// A row with a bar under it: icon · name · value, then the bar.
// `wrap` lets a long name take two lines instead of cutting off the part
// that says what the work was.
function BarRow({ icon, color, name, meta, value, frac, onClick, open, wrap = false }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} className={`in-row ${onClick ? 'tappable' : ''}`} onClick={onClick} aria-expanded={onClick ? !!open : undefined}>
      <div className={`in-row-top ${wrap ? 'wrap' : ''}`}>
        <span className="in-row-ico" style={{ color }}>{icon}</span>
        <span className={`in-row-name ${wrap ? 'wrap' : ''}`}>{name}</span>
        {meta && <span className="in-row-meta">{meta}</span>}
        <span className="in-row-val">{value}</span>
        {onClick && <span className={`in-chevron ${open ? 'open' : ''}`} aria-hidden="true">›</span>}
      </div>
      <Bar frac={frac} color={color} />
    </Tag>
  )
}

// Record hours for something that had no timed task.
function LogTimeCard({ categories, onSave, onClose }) {
  const [title, setTitle] = useState('')
  const [cat, setCat] = useState('')
  const [mins, setMins] = useState(0)
  const [date, setDate] = useState(todayStr())
  const save = () => {
    if (!(mins > 0)) return
    onSave({ date: date || todayStr(), mins, cat, title: title.trim() || (categories.find(c => c.id === cat)?.label || 'Logged time') })
    onClose()
  }
  return (
    <section className="in-card in-log">
      <div className="in-card-head">
        <h3 className="serif">Log time on something</h3>
        <button type="button" className="in-link" onClick={onClose}>Cancel</button>
      </div>
      <p className="in-card-sub">For work that never was a task — a study session, a shift, a long call. It counts toward the hours here like anything you checked off.</p>
      <input className="in-input" value={title} onChange={e => setTitle(e.target.value)} placeholder="What did you work on? (e.g. MCAT biochem)" />
      {categories.length > 0 && (
        <div className="in-pills">
          <button type="button" className={`in-pill ${cat === '' ? 'on' : ''}`} onClick={() => setCat('')}>No area</button>
          {categories.map(c => (
            <button type="button" key={c.id} className={`in-pill ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}
              style={cat === c.id ? { borderColor: c.color, color: c.color, background: `${c.color}18` } : undefined}>
              {c.icon && <Icon value={c.icon} size={12} color={cat === c.id ? c.color : 'var(--muted)'} />}{c.label}
            </button>
          ))}
        </div>
      )}
      <div className="in-pills">
        {DUR_CHIPS.map(m => (
          <button type="button" key={m} className={`in-pill ${mins === m ? 'on' : ''}`} onClick={() => setMins(m)}>{fmtHours(m)}</button>
        ))}
        <span className="in-hm">
          <input type="number" min="0" className="in-num" value={Math.floor(mins / 60) || ''} aria-label="Hours"
            onChange={e => setMins(Math.max(0, +e.target.value || 0) * 60 + (mins % 60))} /><span>h</span>
          <input type="number" min="0" max="59" className="in-num" value={mins % 60 || ''} aria-label="Minutes"
            onChange={e => setMins(Math.floor(mins / 60) * 60 + Math.min(59, Math.max(0, +e.target.value || 0)))} /><span>m</span>
        </span>
      </div>
      <div className="in-form-row">
        <input type="date" className="in-date" value={date} onChange={e => setDate(e.target.value)} max={todayStr()} aria-label="Date" />
        <button type="button" className="in-primary" disabled={!(mins > 0)} onClick={save}>Log {mins > 0 ? fmtHours(mins) : 'time'}</button>
      </div>
    </section>
  )
}

// ── The tab ────────────────────────────────────────────────────
export default function Informatics({ commitments = [], recurringTasks = [], completions = {}, log = [], categories = [], timeLogs = [], addTimeLog, deleteTimeLog, wlCheckins = [], wlEffects, wlEpisodes = [], placeStops = [], appUse = [], webRows = [], plays = [], songFeels = [], feelChoices = [], stateCard = null, placesExtras = null, scheduledOn = null }) {
  const tf = useTimeframe()
  const [view, setView] = useRememberedView('bloom_insights_view2', 'study', VIEWS.map(v => v.id))
  const [logOpen, setLogOpen] = useState(false)
  const [openSkill, setOpenSkill] = useState(null)   // expanded skill row (shows its tasks)
  const [openTopic, setOpenTopic] = useState(null)   // expanded topic row (shows its sessions)
  const [allTopics, setAllTopics] = useState(false)  // show every topic row, not just the top ones

  // ── Time & skills ────────────────────────────────────────────
  // Every entry also carries who it was with (lib/people.js), so a person can
  // be looked up like a topic.
  const allEntries = useMemo(
    () => tagPeople(computeEntries({ log, commitments, recurringTasks, completions, timeLogs }), (commitments || []).map(c => c.person).filter(Boolean)),
    [log, commitments, recurringTasks, completions, timeLogs],
  )
  const entries = useMemo(() => filterByDates(allEntries, tf.from, tf.to), [allEntries, tf.from, tf.to])
  const agg = useMemo(() => aggregate(entries, categories), [entries, categories])
  const skills = useMemo(() => computeSkills(entries, categories), [entries, categories])
  // The things you worked on, read from titles, descriptions and subtasks — a
  // task called "Work" with a description about the grant proposal counts
  // toward "Grant proposal", not toward "Work".
  const topics = useMemo(() => computeTopics(entries, { max: Infinity }), [entries])
  const namedTopics = topics.filter(t => !t.fallback).length
  // Asking for a topic by its exact name answers with that row's own sessions.
  const people = useMemo(() => computePeople(entries), [entries])
  // The single Ask form can answer time and skills questions as well as
  // searches through other records. Time totals use the explicit date filter.
  const askAboutTime = (asked) => {
    const q = asked.trim()
    const asksTime = /how (?:much time|long|many hours)|where (?:does|did|is) .*time|time breakdown|\bskills?\b|\btime (?:on|with)\b/i.test(q)
      || topics.some(t => t.label.toLowerCase() === q.toLowerCase())
      || people.some(t => t.name.toLowerCase() === q.toLowerCase())
    if (!asksTime || /^how long was i at\b/i.test(q) || /\b(?:yesterday|today|last (?:night|week|month)|since|between|this (?:week|month))\b/i.test(q)) return null
    let response
    const who = findPerson(people, q)
    if (who) {
      const extra = who.words.filter(w => !['how','much','time','hours','did','i','spend','with','long','spent'].includes(w))
      const mine = who.person.entries.filter(e => extra.every(w => `${e.title} ${e.desc || ''} ${e.subs || ''}`.toLowerCase().includes(w)))
      if (mine.length) {
        const amount = aggregate(mine, categories)
        response = { type:'topic', topic:who.person.name, totalMins:amount.totalMins, sessions:mine.length, entries:mine }
      }
    }
    response ||= answerQuestion(entries, q, categories, { topics })
    if (!response?.sessions) return null
    const suffix = ` (${tf.label.toLowerCase()})`
    const rows = (response.entries || []).slice(0, 8).map(e => ({
      kind:'task', date:e.date, title:e.title, body:[e.mins > 0 ? fmtHours(e.mins) : '', e.desc].filter(Boolean).join(' · '),
    }))
    if (response.type === 'skills') {
      if (!response.skills.length) return null
      return { text:`Bloom tagged ${response.skills.slice(0,3).map(x=>x.label).join(', ')} from your recorded work${suffix}.`,
        rows:response.skills.flatMap(s=>s.entries || []).filter((e,i,all)=>all.indexOf(e)===i).slice(0,8).map(e=>({kind:'task',title:e.title,date:e.date,body:e.desc})) }
    }
    return { text:`${response.totalMins > 0 ? fmtHours(response.totalMins) + ' recorded across ' : ''}${sessions(response.sessions)}${response.type === 'topic' && response.topic ? ' for ' + response.topic : ''}${suffix}.`, rows }
  }

  // Momentum: the window against the same number of days before it (a week
  // against the week before, by default); and how much of the tracked time
  // maps to a skill at all (rows overlap, so their sum overstates it).
  const trendDays = Math.max(7, Math.min(90, tf.days))
  const trend = useMemo(() => skillTrend(allEntries, categories, trendDays, keyToDate(tf.to)), [allEntries, categories, trendDays, tf.to])
  const coverage = useMemo(() => skillCoverage(entries, categories), [entries, categories])
  const skillMoves = useMemo(() => {
    const withDelta = skills.map(s => ({ s, d: delta(trend.get(s.id)) })).filter(x => x.d)
    const rising = withDelta.filter(x => x.d.up).sort((a, b) => b.d.size - a.d.size).slice(0, 2).map(x => x.s)
    const fading = skills.filter(s => { const t = trend.get(s.id); return t && t.priorCount > 0 && t.recentCount === 0 })
      .sort((a, b) => (b.mins - a.mins) || (b.count - a.count)).slice(0, 2)
    return { rising, fading }
  }, [skills, trend])

  // ── Mind & body (the same window, in days) ───────────────────
  const effectList = (wlEffects && wlEffects.length) ? wlEffects : DEFAULT_EFFECTS
  const days = tf.days
  const series = useMemo(() => moodSeriesBetween(wlCheckins, tf.from, tf.to), [wlCheckins, tf.from, tf.to])
  const mood = useMemo(() => moodSummary(series), [series])
  const fxTotals = useMemo(() => effectTotalsBetween(wlEpisodes, tf.from, tf.to), [wlEpisodes, tf.from, tf.to])
  const fxRows = useMemo(() => [...fxTotals.values()]
    .map(r => ({ ...r, fx: effectList.find(f => f.id === r.effectId) }))
    .filter(r => r.fx).sort((a, b) => b.mins - a.mins), [fxTotals, effectList])

  // ── Places (the same window) ──────────────────────────────────
  const placeData = usePlaceInsights({ placeStops, checkins: wlCheckins, fromKey: tf.from, toKey: tf.to })

  const hasHours = agg.totalMins > 0
  const totalSessions = entries.length
  const maxCatV = Math.max(1, ...agg.byCategory.map(c => hasHours ? c.mins : c.count))
  const maxSkillV = Math.max(1, ...skills.map(s => hasHours ? s.mins : s.count))
  const maxTopicV = Math.max(1, ...topics.map(t => hasHours ? t.mins : t.count))
  const rangeLabel = tf.label
  const inRange = tf.phrase

  // Manual logs within the current range, most recent first (for the list + delete).
  const rangeLogs = filterByDates((timeLogs || []).map(t => ({ ...t })), tf.from, tf.to)
    .slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''))


  return (
    <div className="in-wrap">
      <div className="in-head">
        <div className="page-title">Insights</div>
        <div className="page-sub">A reflection of what Bloom has recorded.</div>
      </div>

      {/* The front page: findings about you, predictions, and how they have gone. */}
      {view === 'study' && <StudyView answerTime={askAboutTime} sessions={appUse} checkins={wlCheckins} placeStops={placeStops} recurringTasks={recurringTasks} webRows={webRows} episodes={wlEpisodes} effects={effectList} plays={plays} songFeels={songFeels} feelChoices={feelChoices} />}

      <label className="reflection-section-label" htmlFor="insights-section">Explore records</label>
      <select id="insights-section" className="reflection-section-picker" value={view} onChange={e => setView(e.target.value)}>
        {VIEWS.map(v => <option key={v.id} value={v.id}>{v.id === 'study' ? 'Reflection' : v.label}</option>)}
      </select>

      <details className="reflection-disclosure" open={view !== 'study' && view !== 'state' ? true : undefined}>
        <summary>Records date range · {rangeLabel}</summary>
        <TimeframePicker />
      </details>
      {view === 'time' && !logOpen && addTimeLog && (
        <button type="button" className="in-log-btn" onClick={() => setLogOpen(true)}><Glyph id="plus" size={13} /> Log time</button>
      )}
      {view === 'time' && logOpen && <LogTimeCard categories={categories} onSave={addTimeLog} onClose={() => setLogOpen(false)} />}
      {scheduledOn && <details className="reflection-disclosure">
        <summary>Task patterns</summary>
        <TaskPatterns scheduledOn={scheduledOn} from={tf.from} to={tf.to} checkins={wlCheckins} />
      </details>}

      {view === 'goals' && <GoalsView entries={entries} from={tf.from} to={tf.to} phrase={inRange} appUse={appUse} webRows={webRows} commitments={commitments} timeLogs={timeLogs} recurringTasks={recurringTasks} placeStops={placeStops} Log={EntryLog} />}

      {view === 'time' && (
        totalSessions === 0 ? (
          <section className="in-card in-empty">
            <Glyph id="clock" size={22} color="var(--muted)" />
            <p>Nothing logged {inRange}. Check tasks off as you finish them and they’ll show up here — with hours wherever you gave the task a duration — or log time by hand above.</p>
          </section>
        ) : (
          <>
            <section className="in-card">
              <div className="in-card-head">
                <h3 className="serif">By area</h3>
                <span className="in-card-meta">{hasHours ? `${fmtHours(agg.totalMins)} · ` : ''}{sessions(totalSessions)}</span>
              </div>
              <div className="in-rows">
                {agg.byCategory.slice(0, 12).map(c => (
                  <BarRow key={c.id} color={c.color} name={c.label}
                    icon={c.icon ? <Icon value={c.icon} size={14} color={c.color} /> : <span className="in-dot" style={{ background: c.color }} />}
                    meta={hasHours && c.mins > 0 ? sessions(c.count) : null}
                    value={c.mins > 0 ? fmtHours(c.mins) : sessions(c.count)}
                    frac={(hasHours ? c.mins : c.count) / maxCatV} />
                ))}
              </div>
            </section>

            <section className="in-card">
              <div className="in-card-head">
                <h3 className="serif">Topics &amp; projects</h3>
                <span className="in-card-meta">
                  {namedTopics} topic{namedTopics === 1 ? '' : 's'}
                  {topics.length > namedTopics ? ` · ${topics.length - namedTopics} one-off${topics.length - namedTopics === 1 ? '' : 's'}` : ''}
                </span>
              </div>
              <div className="in-rows">
                {(allTopics ? topics : topics.slice(0, 14)).map(t => {
                  const c = categories.find(x => x.id === t.cat)
                  const open = openTopic === t.id
                  // A one-off already says everything about itself in its row,
                  // so it shows its date and does not open.
                  const oneOff = t.fallback && t.count === 1
                  return (
                    <div key={t.id}>
                      <BarRow color={c?.color || 'var(--muted)'} name={t.label} wrap
                        icon={<span className="in-dot" style={{ background: c?.color || 'var(--border)' }} />}
                        meta={oneOff ? shortDate(t.entries[0]?.date) : sessions(t.count)}
                        value={t.mins > 0 ? fmtHours(t.mins) : `${t.days} day${t.days === 1 ? '' : 's'}`}
                        frac={(hasHours ? t.mins : t.count) / maxTopicV}
                        onClick={oneOff ? undefined : () => setOpenTopic(open ? null : t.id)} open={open} />
                      {open && !oneOff && t.entries.length > 0 && <div className="in-row-detail"><EntryLog entries={t.entries} /></div>}
                    </div>
                  )
                })}
              </div>
              {topics.length > 14 && (
                <button type="button" className="in-more" onClick={() => setAllTopics(a => !a)}>
                  {allTopics ? 'Show fewer' : `Show all ${topics.length}`}
                </button>
              )}
              <div className="in-card-foot">
                Read from the titles, descriptions and subtasks of what you finished, so a task called “Work” counts toward what its notes say it was. One session can count toward several topics, so the rows overlap. A one-off is a session nothing else matched, listed by its title and note. Tap a topic to see what fed it.
              </div>
            </section>

            {rangeLogs.length > 0 && (
              <section className="in-card">
                <div className="in-card-head">
                  <h3 className="serif">Time you logged</h3>
                  <span className="in-card-meta">{fmtHours(rangeLogs.reduce((a, t) => a + (t.mins || 0), 0))}</span>
                </div>
                <div className="in-rank">
                  {rangeLogs.map(t => {
                    const c = categories.find(x => x.id === t.cat)
                    return (
                      <div key={t.id} className="in-rank-row">
                        <span className="in-dot" style={{ background: c?.color || '#C6A15B' }} />
                        <span className="in-rank-name">
                          {t.title}
                          <small>{shortDate(t.date)}{c ? ` · ${c.label}` : ''}</small>
                        </span>
                        <span className="in-rank-val">{fmtHours(t.mins)}</span>
                        <button type="button" className="in-del" onClick={() => deleteTimeLog && deleteTimeLog(t.id)} title="Remove" aria-label="Remove logged time">✕</button>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </>
        )
      )}

      {view === 'skills' && (
        skills.length === 0 ? (
          <section className="in-card in-empty">
            <Glyph id="target" size={22} color="var(--muted)" />
            <p>No skills inferred {inRange}. Skills are read from the words in what you finish — titles, descriptions, subtasks. The more you write down, the more shows up here.</p>
          </section>
        ) : (
          <>
            {(skillMoves.rising.length > 0 || skillMoves.fading.length > 0) && (
              <section className="in-card in-momentum">
                <div className="in-card-head">
                  <h3 className="serif">Momentum</h3>
                  <span className="in-card-meta">{trendDays} days vs the {trendDays} before</span>
                </div>
                {skillMoves.rising.length > 0 && (
                  <div className="in-momentum-row">
                    <span className="in-momentum-k up">Picking up</span>
                    <span>{skillMoves.rising.map(s => <span key={s.id} className="in-momentum-item"><Icon value={s.icon} size={13} color={s.color} />{s.label} <b className="up">{delta(trend.get(s.id)).text}</b></span>)}</span>
                  </div>
                )}
                {skillMoves.fading.length > 0 && (
                  <div className="in-momentum-row">
                    <span className="in-momentum-k down">Dropped off</span>
                    <span>{skillMoves.fading.map(s => <span key={s.id} className="in-momentum-item"><Icon value={s.icon} size={13} color={s.color} />{s.label} <b>last {ago(s.lastDate)}</b></span>)}</span>
                  </div>
                )}
              </section>
            )}

            <section className="in-card">
              <div className="in-card-head">
                <h3 className="serif">Skills you’ve practiced</h3>
                <span className="in-card-meta">{skills.length} skill{skills.length === 1 ? '' : 's'}</span>
              </div>
              <div className="in-rows">
                {skills.slice(0, 14).map(s => {
                  const open = openSkill === s.id
                  return (
                    <div key={s.id}>
                      <BarRow color={s.color} name={s.label}
                        icon={<Icon value={s.icon} size={15} color={s.color} />}
                        meta={sessions(s.count)}
                        value={s.mins > 0 ? fmtHours(s.mins) : `${s.days} day${s.days === 1 ? '' : 's'}`}
                        frac={(hasHours ? s.mins : s.count) / maxSkillV}
                        onClick={() => setOpenSkill(open ? null : s.id)} open={open} />
                      {open && s.entries.length > 0 && <div className="in-row-detail"><EntryLog entries={s.entries} /></div>}
                    </div>
                  )
                })}
              </div>
              <div className="in-card-foot">
                {hasHours
                  ? <>{fmtHours(coverage.mins)} of {fmtHours(agg.totalMins)} reads as a skill; the rest had titles too vague to tell. </>
                  : <>{coverage.count} of {sessions(totalSessions)} read as a skill. </>}
                One task can count toward several skills, so the rows overlap. Tap one to see what fed it.
              </div>
            </section>
          </>
        )
      )}

      {view === 'places' && (<>
        {/* Today's places, moved here from the top of the day. */}
        <PlacesDay stops={placeStops} dateKey={new Date().toLocaleDateString('en-CA')} extras={placesExtras} />
        <PlacesInsights data={placeData} phrase={inRange} />
      </>)}
      {/* Bloom's read on how you're running, with sleep, phone, songs and its
          settings. It used to sit at the top of Today. */}
      {view === 'state' && (stateCard || <div className="in-empty">Nothing to read yet.</div>)}
      {view === 'screen' && <ScreenInsights sessions={appUse} from={tf.from} to={tf.to} phrase={inRange} />}

      {view === 'body' && (<>
        <HealthProfile from={tf.from} to={tf.to} phrase={inRange} />
        <MindBody checkins={wlCheckins} effects={effectList} episodes={wlEpisodes} log={log}
          days={days} rangeLabel={rangeLabel} phrase={inRange} series={series} summary={mood} fxRows={fxRows} />
        <LifeCards from={tf.from} to={tf.to} phrase={inRange} />
      </>)}
    </div>
  )
}
