// src/components/LocationPanel.jsx
// ─────────────────────────────────────────────────────────────
// Where you are, and whether it lines up with the day (lib/locationCheck.js):
//
//   (Where you are and today's plans with a place live in PlacesDay.jsx.)
//   • <InboxCard> — tasks that needed a place and didn't happen there: do it
//     today, it's done, or remove it.
//   • didYouDoOffer — a located task Bloom couldn't place you for: did you
//     do it? Yes ticks it; no either records that it didn't happen and leaves
//     it there, or sends it to the inbox to do later.
// ─────────────────────────────────────────────────────────────
import { InlineIcon } from './IconPicker.jsx'

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dayWord = (date) => {
  const d = new Date(), k = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  if (date === k(d)) return 'Today'
  const y = new Date(d); y.setDate(d.getDate() - 1)
  if (date === k(y)) return 'Yesterday'
  return new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}
const short = (n) => String(n || '').split(',')[0].trim()

const card = { background: '#fff', border: '1px solid var(--border)', borderRadius: 16, padding: '12px 14px', margin: '0 0 12px', boxShadow: '0 4px 14px rgba(60,72,88,.05)' }
const head = { fontSize: 10.5, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--muted)' }
const smallBtn = (primary) => ({
  padding: '6px 11px', borderRadius: 12, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'DM Sans,sans-serif',
  border: primary ? 'none' : '1px solid var(--border)', background: primary ? 'var(--forest)' : 'white', color: primary ? 'var(--green-light)' : 'var(--text)',
})

export function InboxCard({ items = [], onToday, onDone, onRemove }) {
  if (!items.length) return null
  return (
    <section style={{ ...card, borderColor: '#F0D2A8', background: '#FFFBF4' }} data-testid="inbox-card">
      <div style={head}><InlineIcon id="inbox" /> Inbox · {items.length} to do</div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
        {items.every(i => i.reason === 'easier-day') ? 'Plans you set aside for later.' : items.some(i => i.reason === 'easier-day') ? 'Plans that didn’t happen, and ones you set aside for later.' : 'Tasks that needed a place and didn’t happen there.'}
      </div>
      {items.map(i => (
        <div key={i.id} data-testid="inbox-item" style={{ borderTop: '1px solid #F3E4CF', marginTop: 9, paddingTop: 9 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{i.title}</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2, lineHeight: 1.4 }}>
            {dayWord(i.date)}{i.time ? ` ${i.time12}` : ''}{i.reason === 'easier-day' ? (i.place?.name ? ` at ${short(i.place.name)}` : '') : ` at ${short(i.place?.name) || 'its place'}`}
            {i.reason === 'elsewhere' ? ` · you were ${i.seen?.name ? `at ${short(i.seen.name)}` : 'somewhere else'}` : i.reason === 'easier-day' ? ' · set aside for an easier day' : ' · you said you didn’t'}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 7, flexWrap: 'wrap' }}>
            <button type="button" data-testid="inbox-today" style={smallBtn(true)} onClick={() => onToday(i)}>Do today</button>
            <button type="button" data-testid="inbox-done" style={smallBtn(false)} onClick={() => onDone(i)}>Done</button>
            <button type="button" data-testid="inbox-remove" style={{ ...smallBtn(false), color: 'var(--muted)' }} onClick={() => onRemove(i)}>Remove</button>
          </div>
        </div>
      ))}
    </section>
  )
}

// One located task Bloom couldn't place you for, as a quiet line on Today
// (components/QuietOffers.jsx).
export function didYouDoOffer(pending, { onYes, onDidnt, onNo, onLater }) {
  const t = pending?.[0]
  if (!t) return null
  return {
    key: `did:${t.key}`, kind: 'did', testId: 'did-you-do', text: `Did you do ${t.title}?`,
    sub: `${dayWord(t.date)} ${clock(t.startMs)} at ${short(t.place.name)}. I couldn’t tell where you were.`,
    actions: [
      { label: 'Yes', testId: 'did-yes', onClick: () => onYes(t) },
      { label: 'It didn’t happen', testId: 'did-didnt', onClick: () => onDidnt(t) },
      { label: 'Do it later', testId: 'did-no', onClick: () => onNo(t) },
      { label: 'Ask later', testId: 'did-later', onClick: () => onLater(t) },
    ],
  }
}
