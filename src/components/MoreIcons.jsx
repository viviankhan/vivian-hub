// src/components/MoreIcons.jsx
// "More icons" under a search in an icon picker: matches from the whole filled
// Material set (lib/iconsMore.js), after the curated icons that matched. The
// set is fetched the first time you type a search.
import { useMoreIcons, searchMoreIcons } from '../lib/iconsMore.js'

// term: the search; render(id): the picker's own button for "glyph:<id>";
// curatedCount: how many curated icons matched (for the "no match" line).
export default function MoreIconResults({ term, render, curatedCount = 0 }) {
  const all = useMoreIcons(!!term)
  if (!term) return null
  if (!all) return <div style={{ fontSize:12, color:'var(--muted)', padding:'14px 0 4px' }}>Looking through more icons…</div>
  const names = searchMoreIcons(term)
  if (!names.length) {
    return curatedCount ? null : <div style={{ fontSize:13, color:'var(--muted)', padding:'20px 0', textAlign:'center' }}>No icons match “{term}”.</div>
  }
  return (
    <div data-testid="more-icons">
      <div style={{ fontSize:11, color:'var(--muted)', fontWeight:700, letterSpacing:.6, textTransform:'uppercase', margin:'14px 0 8px' }}>More icons</div>
      <div style={{ display:'flex', flexWrap:'wrap', gap:10 }}>
        {names.map(n => render('mdi:' + n))}
      </div>
    </div>
  )
}
