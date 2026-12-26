// src/components/WellnessInsights.jsx
// ─────────────────────────────────────────────────────────────
// Mood and energy over the chosen days, as one chart. What goes with what,
// feelings and symptoms are on Insights itself, and only there.
// ─────────────────────────────────────────────────────────────
import { Glyph } from '../lib/glyphs.jsx'
import MoodChart from './MoodChart.jsx'

export default function MindBody({ checkins = [], episodes = [], phrase = '', series = [], summary, fxRows = [] }) {
  // Nothing at all, ever: say what the view is for. Nothing in this window:
  // say so.
  const nothingEver = !(checkins || []).length && !(episodes || []).length
  const nothingHere = !summary?.days && !fxRows.length
  if (nothingEver) {
    return (
      <section className="in-card in-empty">
        <Glyph id="pulse" size={22} color="var(--muted)" />
        <p>Moods you check in with show up here.</p>
      </section>
    )
  }

  return (
    <>
      {nothingHere ? (
        <section className="in-card in-empty">
          <Glyph id="pulse" size={22} color="var(--muted)" />
          <p>No check-ins or conditions {phrase}. Widen the timeframe above to see more.</p>
        </section>
      ) : (
      <section className="in-card">
        <div className="in-card-head">
          <h3 className="serif">Mood &amp; energy</h3>
        </div>
        <MoodChart series={series} label={phrase} emptyText={`No check-ins ${phrase}.`} />
      </section>
      )}
    </>
  )
}
