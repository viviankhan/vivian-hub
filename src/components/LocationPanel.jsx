// src/components/LocationPanel.jsx
// ─────────────────────────────────────────────────────────────
// Where you are, and whether it lines up with the day (lib/locationCheck.js):
//
//   (Where you are and today's plans with a place live in PlacesDay.jsx.)
//   • inboxOffer — tasks that needed a place and didn't happen there: do it
//     today, it's done, or remove it.
//   • didYouDoOffer — a located task Bloom couldn't place you for: did you
//     do it? Yes ticks it; no either records that it didn't happen and leaves
//     it there, or sends it to the inbox to do later.
// ─────────────────────────────────────────────────────────────

import { CANCEL_TASK, MISSED_TASK } from '../lib/notDone.js'

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dayWord = (date) => {
  const d = new Date(), k = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  if (date === k(d)) return 'Today'
  const y = new Date(d); y.setDate(d.getDate() - 1)
  if (date === k(y)) return 'Yesterday'
  return new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}
const short = (n) => String(n || '').split(',')[0].trim()

// The inbox as one line on Today that opens in place (components/QuietOffers.jsx).
export function inboxOffer(items = [], { onToday, onDone, onRemove }) {
  if (!items.length) return null
  return {
    key: 'inbox', kind: 'inbox', testId: 'inbox-card', about: items.map(i => i.key).filter(Boolean), text: `Inbox · ${items.length} to do`,
    sub: items.every(i => i.reason === 'easier-day') ? 'Plans you set aside for later.' : items.some(i => i.reason === 'easier-day') ? 'Missed tasks, and ones you set aside for later.' : 'Tasks that needed a place and didn’t happen there.',
    body: items.map(i => (
      <div key={i.id} data-testid="inbox-item" className="line-item">
        <strong>{i.title}</strong>
        <div className="offer-sub">
          {dayWord(i.date)}{i.time ? ` ${i.time12}` : ''}{i.reason === 'easier-day' ? (i.place?.name ? ` at ${short(i.place.name)}` : '') : ` at ${short(i.place?.name) || 'its place'}`}
          {i.reason === 'elsewhere' ? ` · you were ${i.seen?.name ? `at ${short(i.seen.name)}` : 'somewhere else'}` : i.reason === 'easier-day' ? ' · set aside for an easier day' : ' · you said you didn’t'}
        </div>
        <div className="work-off-actions">
          <button type="button" data-testid="inbox-today" className="line-main" onClick={() => onToday(i)}>Do today</button>
          <button type="button" data-testid="inbox-done" onClick={() => onDone(i)}>Done</button>
          <button type="button" data-testid="inbox-remove" onClick={() => onRemove(i)}>Remove</button>
        </div>
      </div>
    )),
  }
}

// One located task Bloom couldn't place you for, as a quiet line on Today
// (components/QuietOffers.jsx).
export function didYouDoOffer(pending, { onYes, onDidnt, onNo }) {
  const t = pending?.[0]
  if (!t) return null
  return {
    key: `did:${t.key}`, kind: 'did', about: [t.key], testId: 'did-you-do', text: `Did you do ${t.title}?`,
    sub: `${dayWord(t.date)} ${clock(t.startMs)} at ${short(t.place.name)}. I couldn’t tell where you were.`,
    actions: [
      { label: 'Done', testId: 'did-yes', onClick: () => onYes(t) },
      { label: MISSED_TASK, testId: 'did-didnt', onClick: () => onDidnt(t, false) },
      { label: CANCEL_TASK, testId: 'did-cancel', onClick: () => onDidnt(t, true) },
      { label: 'Do it later', testId: 'did-no', onClick: () => onNo(t) },
    ],
  }
}
