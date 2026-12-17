// A greeting, not a timed session. Keep the date-based rotation and the user's line.
import { morningLine } from '../lib/morningWords.js'

export default function MorningAffirmation({ dateKey, mantra, onDismiss }) {
  return (
    <aside className="morning-greeting" aria-label="Good morning" data-testid="morning-affirmation">
      <div className="morning-greeting-sun" aria-hidden="true" />
      <div>
        <p className="morning-greeting-title">Good morning.</p>
        <p className="morning-greeting-line" data-testid="morning-line">{morningLine(dateKey, mantra)}</p>
      </div>
      <button type="button" aria-label="Dismiss morning affirmation" onClick={onDismiss}>×</button>
    </aside>
  )
}
