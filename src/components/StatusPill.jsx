// src/components/StatusPill.jsx
// The small coloured word that says how a connection is doing.
export const TONE = { ok: ['#E7F3EC', '#2F6B4F'], bad: ['#FBE4E1', '#A63A2B'], wait: ['#FDEFD9', '#9A4B0B'], off: ['#EEF0F3', '#5F6B7A'] }
export default function StatusPill({ tone = 'off', children, testid }) {
  const [bg, fg] = TONE[tone] || TONE.off
  return <span data-testid={testid} style={{ display: 'inline-block', padding: '2px 9px', borderRadius: 12, background: bg, color: fg, fontSize: 11.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{children}</span>
}
