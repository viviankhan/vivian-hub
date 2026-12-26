// src/components/Informatics.jsx
// ─────────────────────────────────────────────────────────────
// The "Insights" tab — where your time, your skills and your wellbeing went,
// read from everything you finished and every check-in you made.
//
// The front is one thing to read and three blobs (StudyView.jsx). This file has
// the longer views behind them, each under Body, Mind or Goals. The dated ones
// share one timeframe: the past 7 days unless you set another. The arithmetic
// lives in lib/insights.js, lib/skills.js, lib/wellness.js and lib/timeframe.js.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from 'react'
import PlacesDay from './PlacesDay.jsx'
import StudyView from './StudyView.jsx'
import TaskPatterns from './TaskPatterns.jsx'
import { Icon } from './IconPicker.jsx'
import { HoldRow, PickerRemoveBar, PickerRemoveButton, usePickerRemoveMode } from './PickerRemove.jsx'
import { Glyph } from '../lib/glyphs.jsx'
import { useTimeframe, TimeframePicker } from './Timeframe.jsx'
import MindBody from './WellnessInsights.jsx'
import LifeCards from './LifeCards.jsx'
import HealthProfile from './HealthProfile.jsx'
import { ScreenInsights } from './ScreenDay.jsx'
import PlacesInsights, { usePlaceInsights, useTravels, fmtHM } from './PlacesInsights.jsx'
import GoalsView from './GoalsView.jsx'
import { goalProgress, lastProgress } from '../lib/goalProgress.js'
import { useGoalTime } from '../lib/useGoalTime.js'
import { computeEntries, filterByDates, aggregate, answerQuestion, fmtHours, decimalHours } from '../lib/insights.js'
import { computeSkills, skillCoverage, skillTrend } from '../lib/skills.js'
import { computeTopics } from '../lib/topics.js'
import { tagPeople, computePeople, findPerson } from '../lib/people.js'
import {
  DEFAULT_EFFECTS, moodMeta, fmtDuration, keyToDate, dayKey,
  moodSeriesBetween, moodSummary, effectTotalsBetween,
} from '../lib/wellness.js'

const VIEWS = ['study', 'sleep', 'goals', 'time', 'skills', 'places', 'screen', 'body', 'state', 'recent', 'music', 'records']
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

// One headline number. Tapping a tile opens the view it summarizes.
function StatTile({ label, value, sub, delta, good, swatch, onClick, wide = false }) {
  const dir = delta == null || Math.abs(delta) < 0.05 ? null : delta > 0 ? 'up' : 'down'
  const tone = dir == null ? 'flat' : (dir === 'up') === (good !== false) ? 'good' : 'watch'
  return (
    <button type="button" className={`in-tile${wide ? ' in-tile-wide' : ''}`} onClick={onClick}>
      <span className="in-tile-label">{label}</span>
      <span className="in-tile-value">
        {swatch && <span className="in-tile-swatch" style={{ background: swatch }} />}
        <span className="in-tile-num">{value}</span>
        {dir && <span className={`in-tile-delta ${tone}`}>{dir === 'up' ? '↑' : '↓'} {Math.abs(delta)}</span>}
      </span>
      {sub && <span className="in-tile-sub">{sub}</span>}
    </button>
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
export default function Informatics({ commitments = [], recurringTasks = [], completions = {}, log = [], categories = [], timeLogs = [], addTimeLog, deleteTimeLog, wlCheckins = [], wlEffects, wlEpisodes = [], placeStops = [], mapStops = placeStops, appUse = [], webRows = [], nights = [], genres = {}, plays = [], songFeels = [], feelChoices = [], stateCard = null, placesExtras = null, scheduledOn = null, patternAnswers, openTaskDate }) {
  const tf = useTimeframe()
  // A link from elsewhere in Bloom leaves the view it wants here. It opens once,
  // and the next visit starts at the top.
  const [first] = useState(() => { try { const v = localStorage.getItem('bloom_insights_open'); return VIEWS.includes(v) ? v : null } catch { return null } })
  useEffect(() => { try { localStorage.removeItem('bloom_insights_open') } catch { /* private mode */ } }, [])
  const opener = useRef(() => {}), setView = (v) => opener.current(v)
  const [asked, setAsked] = useState('')      // the submitted question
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
  // What the Goals blob says is always about the last 7 days, whatever dates a view is set to.
  const week = useMemo(() => { const d = new Date(); d.setDate(d.getDate() - 6); return { from: dayKey(d), to: todayStr() } }, [allEntries])   // eslint-disable-line react-hooks/exhaustive-deps
  const weekEntries = useMemo(() => filterByDates(allEntries, week.from, week.to), [allEntries, week])
  const { rank: goalRank, mine: goalsMine, known: goalsKnown, goals: myGoals } = useGoalTime({ entries: weekEntries, ...week, appUse, webRows, commitments, timeLogs, recurringTasks, placeStops })
  const goalTime = useMemo(() => { const goals = goalsMine ? myGoals : [], now = goalProgress({ week: weekEntries, all: allEntries, rank: goalRank, goals, recurringTasks, today: week.to }); return { known: goalsKnown, goals, progress: [...now, ...lastProgress({ all: allEntries, goals, today: week.to, not: now.map(x => x.id) })] } }, [weekEntries, allEntries, goalRank, goalsMine, goalsKnown, myGoals, recurringTasks, week])
  const answerFor = (asked) => {
    if (!asked) return null
    // "Jacob", "Jacob Ray CLL": everything logged with that person, narrowed
    // by any other words in the question.
    const who = findPerson(people, asked)
    if (who) {
      const text = (e) => `${e.title} ${e.desc || ''} ${e.subs || ''}`.toLowerCase()
      const mine = who.person.entries.filter(e => who.words.every(w => text(e).includes(w)))
      if (mine.length) {
        const agg = aggregate(mine, categories)
        return { type: 'topic', topic: [who.person.name, ...who.words.map(w => w.toUpperCase())].join(' · '), totalMins: agg.totalMins, sessions: mine.length, days: agg.days,
          byCategory: agg.byCategory, byTask: agg.byTask.slice(0, 8), skills: computeSkills(mine, categories).slice(0, 6), entries: mine }
      }
    }
    return answerQuestion(entries, asked, categories, { topics })
  }
  const answer = useMemo(() => answerFor(asked), [asked, entries, categories, topics, people])   // eslint-disable-line react-hooks/exhaustive-deps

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
  const fxMins = fxRows.reduce((a, r) => a + r.mins, 0)

  // ── Places (the same window) ──────────────────────────────────
  const travelIn = useTravels({ stops: mapStops, checkins: wlCheckins, episodes: wlEpisodes, effects: effectList, commitments, recurringTasks, completions, timeLogs })
  const placeData = usePlaceInsights({ placeStops, checkins: wlCheckins, fromKey: tf.from, toKey: tf.to })

  const hasHours = agg.totalMins > 0
  const totalSessions = entries.length
  const maxCatV = Math.max(1, ...agg.byCategory.map(c => hasHours ? c.mins : c.count))
  const maxSkillV = Math.max(1, ...skills.map(s => hasHours ? s.mins : s.count))
  const maxTopicV = Math.max(1, ...topics.map(t => hasHours ? t.mins : t.count))
  const rangeLabel = tf.label
  const inRange = tf.phrase

  // Suggestions of what to ask: a couple of self-questions, then the top
  // topics (short ones — a long cluster label is not a question), skills and
  // areas — the things there's data for.
  const suggestions = [
    ...(skills.length ? ['What skills am I using?'] : []),
    ...(totalSessions ? ['Where does my time go?'] : []),
    ...topics.filter(t => !t.fallback && t.label.length <= 28 && !/[:,]/.test(t.label)).slice(0, 3).map(t => t.label),
    ...skills.slice(0, 3).map(s => s.label),
    ...agg.byCategory.slice(0, 2).map(c => c.label),
  ].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 9)

  // The one question box (StudyView) hands a question here first. It is taken
  // when it asks where time went or names a topic, skill, area or person, and
  // there is something in the chosen dates to answer with. A question with its
  // own dates in it is left to the box, which reads every record.
  const ask = (text, always = false) => {
    const q = text.trim(), low = q.toLowerCase()
    const named = [...topics, ...skills, ...agg.byCategory].some(x => x.label?.toLowerCase() === low) || people.some(p => p.name.toLowerCase() === low)
    const dated = /\b(?:yesterday|today|tonight|last|past|since|between|this (?:week|month|year)|on (?:mon|tue|wed|thu|fri|sat|sun))/i.test(q)
    if (!always && !(named || (/\bhow many hours\b|\bskills?\b|where (?:does|did|is) .*time/i.test(q) && !dated))) return false
    const a = answerFor(q)
    if (!always && !(a && (a.type === 'skills' ? a.skills.length : a.sessions))) return false
    setAsked(q); return true
  }
  const clearAnswer = () => setAsked('')

  // Manual logs within the current range, most recent first (for the list + delete).
  const rangeLogs = filterByDates((timeLogs || []).map(t => ({ ...t })), tf.from, tf.to)
    .slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  const removingLogs = usePickerRemoveMode(rangeLogs.length)   // hold a row and each shows a ×

  const topCat = agg.byCategory[0]

  // The answer to a question about time, shown under the question box.
  const timeAnswer = answer && ((answer.type === 'skills' ? answer.skills.length > 0 : answer.sessions > 0) ? (
        <section className="in-answer" aria-live="polite">
          <button type="button" className="in-answer-x" onClick={clearAnswer} aria-label="Dismiss answer">✕</button>
          {answer.type === 'skills' ? (() => {
            const totalMins = answer.totalMins
            const pct = totalMins > 0 ? Math.round(coverage.mins / totalMins * 100) : Math.round(coverage.count / Math.max(1, answer.sessions) * 100)
            const maxV = Math.max(1, ...answer.skills.map(s => totalMins > 0 ? s.mins : s.count))
            return (
              <>
                <div className="in-kicker">Skills you’ve been using · {rangeLabel}</div>
                <div className="serif in-hero-serif">
                  Mostly {answer.skills.slice(0, 3).map(s => s.label.split(' & ')[0].toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' & $1')}
                </div>
                <div className="in-answer-sub">
                  {totalMins > 0
                    ? <>{fmtHours(coverage.mins)} of your {fmtHours(totalMins)} ({pct}%) reads as a skill — the rest had titles too vague to tell.</>
                    : <>{coverage.count} of {sessions(answer.sessions)} ({pct}%) read as a skill.</>}
                </div>
                {(skillMoves.rising.length > 0 || skillMoves.fading.length > 0) && (
                  <div className="in-answer-moves">
                    {skillMoves.rising.length > 0 && <div><span>Picking up</span> <b>{skillMoves.rising.map(s => `${s.label} (${delta(trend.get(s.id)).text})`).join(', ')}</b></div>}
                    {skillMoves.fading.length > 0 && <div><span>Dropped off</span> <b>{skillMoves.fading.map(s => `${s.label} (last ${ago(s.lastDate)})`).join(', ')}</b></div>}
                    <div className="in-note">{trendDays} days vs the {trendDays} before</div>
                  </div>
                )}
                <div className="in-answer-rows">
                  {answer.skills.map(s => {
                    const d = delta(trend.get(s.id))
                    const open = openSkill === s.id
                    const share = totalMins > 0 && s.mins > 0 ? Math.round(s.mins / totalMins * 100) : null
                    return (
                      <div key={s.id} className="in-arow-wrap">
                        <button type="button" className="in-arow" onClick={() => setOpenSkill(open ? null : s.id)} aria-expanded={open}>
                          <Icon value={s.icon} size={14} color="currentColor" />
                          <span className="in-arow-body">
                            <span className="in-arow-name">{s.label}</span>
                            <span className="in-arow-sub">{s.tasks.slice(0, 2).map(t => t.title).join(', ')}{s.lastDate ? ` · last ${ago(s.lastDate)}` : ''}</span>
                          </span>
                          {d && <span className={`in-arow-delta ${d.up ? 'up' : 'down'}`}>{d.text}</span>}
                          <span className="in-arow-val">
                            {s.mins > 0 ? fmtHours(s.mins) : sessions(s.count)}
                            {share != null && <small>{share}%</small>}
                          </span>
                        </button>
                        <div className="in-bar dark"><div className="in-bar-fill" style={{ width: `${Math.max(2, (totalMins > 0 ? s.mins : s.count) / maxV * 100)}%` }} /></div>
                        {open && <EntryLog entries={s.entries} dark />}
                      </div>
                    )
                  })}
                </div>
                <div className="in-note">Tap a skill to see everything you logged for it, with your notes. One task can count toward several skills, so the rows overlap.</div>
              </>
            )
          })() : answer.type === 'overview' ? (
            <>
              <div className="in-kicker">Where your time went · {rangeLabel}</div>
              <div className="in-hero">{answer.totalMins > 0 ? fmtHours(answer.totalMins) : sessions(answer.sessions)}</div>
              <div className="in-answer-sub">{answer.totalMins > 0 ? <>{decimalHours(answer.totalMins)} hours · </> : null}{sessions(answer.sessions)} across {answer.days} day{answer.days === 1 ? '' : 's'}</div>
              {answer.byCategory.length > 0 && (
                <div className="in-answer-rows">
                  {answer.byCategory.map(c => (
                    <div key={c.id} className="in-arow static">
                      {c.icon && <Icon value={c.icon} size={13} color="currentColor" />}
                      <span className="in-arow-name">{c.label}</span>
                      <span className="in-arow-val">{c.mins > 0 ? fmtHours(c.mins) : sessions(c.count)}</span>
                    </div>
                  ))}
                </div>
              )}
              {answer.topics && answer.topics.length > 0 && (
                <div className="in-chips">
                  <span className="in-chips-label">Topics</span>
                  {answer.topics.map(t => <span key={t.id} className="in-chip"><span className="in-chip-text">{t.label}</span> · {t.mins > 0 ? fmtHours(t.mins) : sessions(t.count)}</span>)}
                </div>
              )}
              {answer.skills.length > 0 && (
                <div className="in-chips faint">
                  <span className="in-chips-label">Skills</span>
                  {answer.skills.map(s => <span key={s.id} className="in-chip"><Icon value={s.icon} size={12} color="currentColor" />{s.label}</span>)}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="in-kicker">{answer.totalMins > 0 ? 'Time on' : 'Worked on'} “{answer.topic}” · {rangeLabel}</div>
              <div className="in-hero">{answer.totalMins > 0 ? fmtHours(answer.totalMins) : sessions(answer.sessions)}</div>
              <div className="in-answer-sub">
                {answer.totalMins > 0
                  ? <>{decimalHours(answer.totalMins)} hours · {sessions(answer.sessions)} across {answer.days} day{answer.days === 1 ? '' : 's'}</>
                  : <>{sessions(answer.sessions)} across {answer.days} day{answer.days === 1 ? '' : 's'} · no time estimate on these</>}
              </div>
              {answer.byCategory.length > 0 && (
                <div className="in-chips">
                  {answer.byCategory.map(c => (
                    <span key={c.id} className="in-chip">{c.icon && <Icon value={c.icon} size={12} color="currentColor" />}{c.label} · {c.mins > 0 ? fmtHours(c.mins) : sessions(c.count)}</span>
                  ))}
                </div>
              )}
              {answer.skills && answer.skills.length > 0 && (
                <div className="in-chips faint">
                  <span className="in-chips-label">Skills</span>
                  {answer.skills.map(s => <span key={s.id} className="in-chip"><Icon value={s.icon} size={12} color="currentColor" />{s.label}</span>)}
                </div>
              )}
              {answer.entries && answer.entries.length > 0 && <EntryLog entries={answer.entries} dark />}
            </>
          )}
        </section>
      ) : (
        <section className="in-card in-noanswer">
          <button type="button" className="in-answer-x muted" onClick={clearAnswer} aria-label="Dismiss">✕</button>
          {answer.type === 'skills'
            ? <>No skills inferred {inRange}. Add descriptions or subtasks to your tasks — the more detail, the more the page can pick up.</>
            : <>No tracked time matches “{answer.topic}” {inRange}. Try an area, task or skill name, or widen the range.</>}
        </section>
      ))

  return (
    <div className="in-wrap">
      {(() => {
        const dated = <div className="in-toolbar"><TimeframePicker /></div>
        const areas = {
          body: [
            { id: 'body', title: 'Health, mood and food', note: 'Symptoms, medicine and check-ins', words: 'doses meals calories conditions symptoms energy emotions migraine period', render: () => <>{dated}
        <HealthProfile from={tf.from} to={tf.to} phrase={inRange} />
        <MindBody checkins={wlCheckins} effects={effectList} episodes={wlEpisodes} log={log}
          days={days} rangeLabel={rangeLabel} phrase={inRange} series={series} summary={mood} fxRows={fxRows} />
        <LifeCards from={tf.from} to={tf.to} phrase={inRange} />
      </> },
            { id: 'sleep', title: 'Sleep and waking', note: 'Nights, and when your phone was last and first used', words: 'bed bedtime wake morning night rest', render: () => null },
          ],
          mind: [
            { id: 'recent', title: 'The last 28 days', note: 'Mood, energy and symptoms, day by day', words: 'chart list feelings', render: () => null },
            { id: 'state', title: 'How you’re running', note: 'Today, from sleep, phone and songs', words: 'sleep tired readiness state mood', render: () => stateCard || <div className="in-empty">Nothing to read yet.</div> },
            { id: 'screen', title: 'Phone', note: 'When it’s in use, and which apps', words: 'screen time apps night video', render: () => <>{dated}<ScreenInsights sessions={appUse} from={tf.from} to={tf.to} phrase={inRange} /></> },
            { id: 'music', title: 'Music that kept turning up', words: 'songs genres listening spotify', render: () => null },
          ],
          goals: [
            { id: 'goals', title: 'Goals', words: 'targets progress', render: () => <>{dated}<GoalsView entries={entries} from={tf.from} to={tf.to} phrase={inRange} appUse={appUse} webRows={webRows} commitments={commitments} timeLogs={timeLogs} recurringTasks={recurringTasks} placeStops={placeStops} Log={EntryLog} /></> },
            { id: 'time', title: 'Time', note: 'Areas, topics and projects', words: 'hours log work people topics', render: () => <>{dated}
              {addTimeLog && !logOpen && <button type="button" className="in-log-btn" onClick={() => setLogOpen(true)}><Glyph id="plus" size={13} /> Log time</button>}
              {logOpen && <LogTimeCard categories={categories} onSave={addTimeLog} onClose={() => setLogOpen(false)} />}
              {totalSessions === 0 ? (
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
                <PickerRemoveBar mode={removingLogs} />
                <div className="in-rank">
                  {rangeLogs.map(t => {
                    const c = categories.find(x => x.id === t.cat)
                    return (
                      <HoldRow key={t.id} data-testid="time-log-row" mode={removingLogs} className="in-rank-row">{control => <>
                        <span className="in-dot" style={{ background: c?.color || '#C6A15B' }} />
                        <span className="in-rank-name">
                          {t.title}
                          <small>{shortDate(t.date)}{c ? ` · ${c.label}` : ''}</small>
                        </span>
                        <span className="in-rank-val">{fmtHours(t.mins)}</span>
                        {control.shown ? <PickerRemoveButton control={control} label={t.title || 'logged time'} onRemove={() => deleteTimeLog && deleteTimeLog(t.id)} />
                          : <button type="button" className="in-del" onClick={() => deleteTimeLog && deleteTimeLog(t.id)} title="Remove" aria-label="Remove logged time">✕</button>}
                      </>}</HoldRow>
                    )
                  })}
                </div>
              </section>
            )}
          </>
        )}</> },
            { id: 'skills', title: 'Skills', note: 'What your tasks have used', words: 'practice learning momentum', render: () => <>{dated}{skills.length === 0 ? (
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
        )}</> },
            { id: 'records', title: 'Task records', note: 'Plans beside what got done', words: 'dates history completed skipped late tasks totals', render: () => <>{dated}
          {scheduledOn && <TaskPatterns scheduledOn={scheduledOn} from={tf.from} to={tf.to} checkins={wlCheckins} answered={patternAnswers} openTaskDate={openTaskDate} />}
          {/* Headline tiles: each opens the view that explains it. */}
      <div className="in-tiles">
        <StatTile label="Time tracked" onClick={() => setView('time')}
          value={hasHours ? fmtHours(agg.totalMins) : totalSessions ? sessions(totalSessions) : '—'}
          sub={totalSessions ? `${hasHours ? sessions(totalSessions) + ' · ' : ''}${agg.days} active day${agg.days === 1 ? '' : 's'}` : `Nothing finished ${inRange}`} />
        <StatTile label="Top area" onClick={() => setView('time')}
          value={topCat ? topCat.label : '—'} swatch={topCat?.color}
          sub={topCat ? (topCat.mins > 0 ? fmtHours(topCat.mins) : sessions(topCat.count)) : 'Finish a task to see one'} />
        <StatTile label="Mood" onClick={() => setView('body')}
          value={mood.avg != null ? `${mood.avg}` : '—'} delta={mood.days >= 4 ? mood.direction : null} good
          sub={mood.avg != null ? `${moodMeta(Math.round(mood.avg)).label} · ${mood.days} of ${days} days` : 'No check-ins ' + inRange} />
        <StatTile label="Conditions" onClick={() => setView('body')}
          value={fxRows.length ? fmtDuration(fxMins) : '—'}
          sub={fxRows.length ? `${fxRows[0].fx.name} most${fxRows.length > 1 ? ` · ${fxRows.length} tracked` : ''}` : 'None running ' + inRange} />
        <StatTile wide label="Most time at" onClick={() => setView('places')}
            value={placeData.top ? placeData.top.name : placeData.totalMins ? 'Somewhere else' : '—'}
            sub={placeData.top ? `${fmtHM(placeData.top.mins)} · ${placeData.places.filter(p => !p.elsewhere).length} place${placeData.places.filter(p => !p.elsewhere).length === 1 ? '' : 's'} ${inRange}`
              : placeData.totalMins ? `${fmtHM(placeData.totalMins)} at places you haven’t named` : 'No check-ins ' + inRange} />
      </div>
</> },
          ],
          // Not under a blob: the globe in the corner of Insights opens it.
          places: [
            { id: 'places', title: 'Places', note: 'A globe of where you’ve been, and your routes', words: 'location map globe home work stops trips routes drive check-ins', render: () => <>{dated}
        {/* Today's places, moved here from the top of the day. */}
        <PlacesDay stops={placeStops} dateKey={new Date().toLocaleDateString('en-CA')} extras={placesExtras} />
        <PlacesInsights data={placeData} travel={travelIn(tf.from, tf.to)} cut={Date.now() - Date.parse(tf.from + 'T00:00:00') > 29 * 86400000} phrase={inRange} />
      </> },
          ],
        }
        return <StudyView areas={areas} start={first} onOpened={opener} nights={nights} sessions={appUse} checkins={wlCheckins} placeStops={placeStops} mapStops={mapStops} travelIn={travelIn} recurringTasks={recurringTasks} webRows={webRows} episodes={wlEpisodes} effects={effectList} plays={plays} genres={genres} songFeels={songFeels} feelChoices={feelChoices} entries={allEntries} goalTime={goalTime}
        time={{ ask, clear: clearAnswer, people: people.slice(0, 6), suggestions, answer: timeAnswer && <div className="you-time-answer">{timeAnswer}<TimeframePicker compact /></div> }} />
      })()}
    </div>
  )
}
