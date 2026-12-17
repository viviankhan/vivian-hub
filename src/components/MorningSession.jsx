// src/components/MorningSession.jsx
// ─────────────────────────────────────────────────────────────
// Good morning: when Bloom sees you're up, one short card with the day's
// affirmation (lib/morningWords.js) and a button to get on with the day.
// It replaced the ten-minute mantra session (Vivian, Dec 17: "Cut it").
// ─────────────────────────────────────────────────────────────
import { morningLine } from '../lib/morningWords.js'

export function MorningPrompt({ dateKey, mantra = '', onClose }) {
  return (
    <div className="mind-scrim">
      <div className="mind-sheet morning-ask" role="dialog" aria-label="Good morning" data-testid="morning-prompt">
        <div className="morning-sun" aria-hidden="true" />
        <div className="mind-title">Good morning.</div>
        <div className="mind-sub morning-line" data-testid="morning-line">{morningLine(dateKey, mantra)}</div>
        <button type="button" className="rail-log" data-testid="morning-ok" onClick={onClose}>Start the day</button>
      </div>
    </div>
  )
}
