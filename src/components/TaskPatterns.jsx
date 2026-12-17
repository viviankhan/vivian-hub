import { useMemo } from 'react'
import { recordedTaskPatterns } from '../lib/taskOutcomes.js'
import { taskMoodPattern } from '../lib/taskMoodPattern.js'
import { dayKey, dayKeysBetween, keyToDate } from '../lib/wellness.js'

const fmtDay = key => keyToDate(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const showDates = keys => keys.map(fmtDay).join(', ')

export default function TaskPatterns({ scheduledOn, from, to, checkins = [] }) {
  const { patterns, observed, unknown } = useMemo(() => {
    const days = Object.fromEntries(dayKeysBetween(from, to).map(d => [d, scheduledOn(d)]))
    return recordedTaskPatterns(days)
  }, [scheduledOn, from, to])
  const today = dayKey()
  const comparison = useMemo(() => taskMoodPattern(patterns, checkins, { today }), [patterns, checkins, today])
  return (
    <section className="in-card task-patterns" aria-labelledby="task-patterns-title">
      <div className="task-patterns-kicker">Task records</div>
      <h2 id="task-patterns-title">What keeps getting missed?</h2>
      <p className="task-patterns-intro">
        Bloom looks for three or more days when you marked the same repeating task “Didn’t get to it.” Unchecked tasks and automatic checkmarks don’t count as recorded outcomes.
      </p>
      <p className="task-patterns-coverage" data-testid="task-patterns-coverage">
        {observed} recorded {observed === 1 ? 'outcome' : 'outcomes'} · {unknown} without a confirmed outcome
      </p>
      {!comparison && patterns.length > 0 && dayKeysBetween(from, to).length < 10 &&
        <p className="task-patterns-empty">Choose 30 days to see whether there are enough logged moods to compare.</p>}
      {comparison && <details className="task-pattern-row" data-testid="task-mood-pattern">
        <summary>
          <b>{comparison.title}: logged mood</b>
          <span>Compare finished and missed days</span>
        </summary>
        <div className="task-pattern-evidence">
          <div><b>Recorded done:</b> {comparison.done.mean.toFixed(1)}/5 average mood, from {comparison.done.dates.length} of {comparison.done.recorded} days.</div>
          <div><b>Marked missed:</b> {comparison.missed.mean.toFixed(1)}/5 average mood, from {comparison.missed.dates.length} of {comparison.missed.recorded} days.</div>
          <p>Same-day check-ins on past days only. Days with no logged mood are excluded. Each day counts once.</p>
          <p>This doesn’t tell us whether mood and the task affected each other, or what came first.</p>
        </div>
      </details>}
      {patterns.length === 0 ? <p className="task-patterns-empty">No repeated misses recorded in this range yet.</p> :
        patterns.map(row => <details className="task-pattern-row" key={row.id} data-testid="task-pattern">
          <summary>
            <b>{row.title}</b>
            <span>{row.missedDates.length} of {row.recorded} recorded outcomes marked missed</span>
          </summary>
          <div className="task-pattern-evidence">
            <div><b>Marked missed:</b> {showDates(row.missedDates)}</div>
            {!!row.doneDates.length && <div><b>Recorded done:</b> {showDates(row.doneDates)}</div>}
            {!!row.unknownDates.length && <div><b>Without a confirmed outcome:</b> {showDates(row.unknownDates)}</div>}
          </div>
        </details>)}
    </section>
  )
}
