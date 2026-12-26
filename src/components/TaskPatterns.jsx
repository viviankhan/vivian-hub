import { useEffect, useMemo, useState } from 'react'
import { rated, beside } from '../lib/ratingWords.js'
import { recordedTaskPatterns } from '../lib/taskOutcomes.js'
import { useMissing, MISSING_TITLE, MISSING_LINE } from '../lib/useCoverage.js'
import { taskMoodPattern } from '../lib/taskMoodPattern.js'
import { dayKey, dayKeysBetween, keyToDate } from '../lib/wellness.js'

const fmtDay = key => keyToDate(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const showDates = keys => keys.map(fmtDay).join(', ')

export default function TaskPatterns({ scheduledOn, from, to, checkins = [], openTaskDate }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [])
  const dates = useMemo(() => dayKeysBetween(from, to), [from, to])
  const days = useMemo(() => Object.fromEntries(dates.map(d => [d, scheduledOn(d, {forInsights:true})])), [scheduledOn, dates])
  const { patterns, totals, oneOffMisses } = useMemo(() => recordedTaskPatterns(days, { now }), [days, now])
  const { marked, unchecked, done, auto, ambiguous } = totals
  const today = dayKey(new Date(now))
  const comparison = useMemo(() => taskMoodPattern(patterns, checkins, { today, now }), [patterns, checkins, today, now])
  // A tick that didn't load would look like a miss.
  const loaded = useMissing('completions', 'commitments', 'recurring_tasks')
  if (loaded !== 'no') return loaded === 'yes' ? <section className="in-card task-patterns" data-testid="cut-off"><p className="task-patterns-empty">{MISSING_TITLE} {MISSING_LINE}</p></section> : null
  return (
    <section className="in-card task-patterns" aria-labelledby="task-patterns-title">
      <div className="task-patterns-kicker">Task records</div>
      <h2 id="task-patterns-title">What keeps going unchecked?</h2>
      <p className="task-patterns-intro">
        Bloom shows repeating patterns after three missed dates. An unchecked task counts toward that threshold, but you may have done it without checking it off.
      </p>
      <p className="task-patterns-coverage" data-testid="task-patterns-coverage">
        {marked + unchecked} missed ({marked} marked, {unchecked} unchecked) · {done} checked off · {auto} auto-checked
        {!!ambiguous && <> · {ambiguous} with conflicting records</>}
      </p>
      {!comparison && patterns.length > 0 && dates.length < 10 &&
        <p className="task-patterns-empty">Choose 30 days to see whether there are enough logged moods to compare.</p>}
      {comparison && <details className="task-pattern-row" data-testid="task-mood-pattern">
        <summary>
          <b>{comparison.title}: logged mood</b>
          <span>Compare checked-off and explicitly marked missed days</span>
        </summary>
        <div className="task-pattern-evidence">
          <div><b>Checked off:</b> mood {rated(comparison.done.mean)} on average, from {comparison.done.dates.length} of {comparison.done.recorded} days.</div>
          <div><b>Marked missed:</b> mood {beside(comparison.missed.mean, comparison.done.mean)} on average, from {comparison.missed.dates.length} of {comparison.missed.recorded} days.</div>
          <p>Same-day check-ins on past days only. This comparison excludes unchecked tasks, automatic checkmarks and days with no logged mood. Each day counts once.</p>
          <p>This doesn’t tell us whether mood and the task affected each other, or what came first.</p>
        </div>
      </details>}
      {patterns.length === 0 ? <p className="task-patterns-empty">No repeated misses in this range yet.</p> :
        patterns.map(row => <details className="task-pattern-row" key={row.id} data-testid="task-pattern">
          <summary>
            <b>{row.title}</b>
            <span>{row.missedDates.length} of {row.eligible} ended occurrences not checked off</span>
          </summary>
          <div className="task-pattern-evidence">
            {!!row.markedMissedDates.length && <div><b>Marked missed:</b> {showDates(row.markedMissedDates)}</div>}
            {!!row.uncheckedDates.length && <div><b>Unchecked when time ended:</b> {showDates(row.uncheckedDates)}</div>}
            {!!row.doneDates.length && <div><b>Checked off:</b> {showDates(row.doneDates)}</div>}
            {!!row.autoDates.length && <div><b>Auto-checked:</b> {showDates(row.autoDates)}</div>}
            {openTaskDate && <ul aria-label={`Review ${row.title} dates in Timeline`}>
              {row.missedDates.map(date => <li key={date}><button type="button" className="in-log-btn" onClick={() => openTaskDate(date, row.id)}>Review {fmtDay(date)} in Timeline</button></li>)}
            </ul>}
            {!!row.unknownDates.length && <div><b>Excluded, conflicting records:</b> {showDates(row.unknownDates)}</div>}
          </div>
        </details>)}
      {!!oneOffMisses.length && <details className="task-pattern-row" data-testid="task-one-offs">
        <summary><b>One-off tasks missed</b><span>{oneOffMisses.length} in this range</span></summary>
        <ul className="task-pattern-evidence">
          {oneOffMisses.map(row => <li key={row.id + ':' + row.date}>{row.title}, {fmtDay(row.date)}: {row.type === 'marked' ? 'marked missed' : 'unchecked when time ended'}</li>)}
        </ul>
      </details>}
    </section>
  )
}
