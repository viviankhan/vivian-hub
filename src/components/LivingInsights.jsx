// The small pictures behind a finding on Insights: a cell for each day, the two
// sides of a comparison, and your nights. What is drawn is in lib/organism.js.
import { useState } from 'react'
import { cellsOf, sidesOf, pack } from '../lib/organism.js'
import { clock, dur } from '../lib/study.js'
import '../styles/living.css'

const short = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
// "Nov 28, 30 · Dec 2, 5": the month once, then its days.
export const dates = (ks) => {
  const by = new Map()
  for (const k of [...ks].sort()) { const [m, d] = short(k).split(' '); by.set(m, [...(by.get(m) || []), d]) }
  return [...by].map(([m, ds]) => `${m} ${ds.join(', ')}`).join(' · ') || 'none'
}

// One cell a day: taller is higher, and a day with nothing recorded is left empty.
export function DayCells({ table, k, since, label }) {
  const cells = cellsOf(table, k)
  if (!cells.some(c => c.v != null)) return null
  return <div className="lv-cells" role="img" aria-label={label}>
    <div>{cells.map(c => <i key={c.date} className={c.date >= since ? 'new' : ''}>{c.level != null && <u style={{ height: `${26 + c.level * 74}%` }} />}</i>)}</div>
    <p><span>{short(cells[0].date)}</span><span>{short(since)} to now</span></p>
  </div>
}

const said = (key, v) => (['wake', 'bed'].includes(key) ? clock(v) : ['phone', 'video', 'ai', 'sun', 'away', 'planned', 'quiet', 'work'].includes(key) ? dur(v) : String(Math.round(v * 10) / 10))
// `d` is one set of days. A ring is a day that didn’t fit. Tap a side for the
// dates behind its dots, one line for each value.
export function BothSides({ t, table, d }) {
  const s = table && d && sidesOf(t, table, d), [open, setOpen] = useState(null)
  if (!s) return null
  const name = t.did ? `When ${t.did}` : 'When it happened'
  const piles = { on: pack(s.with.map(x => x.at)), off: pack(s.without.map(x => x.at)) }
  const row = (id, list, avg, label) => {
    const { dots, rows } = piles[id], shown = open === id, by = new Map()
    if (shown) for (const x of [...list].sort((a, b) => b.v - a.v || a.date.localeCompare(b.date))) { const v = said(t.outcome, x.v); by.set(v, [...(by.get(v) || []), x.date]) }
    return <div className={`lv-side ${id}`}>
      <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? null : id)} aria-label={`${label}: ${list.length} days. ${shown ? 'Hide' : 'Show'} the dates`}>
        <span className="name">{label} <small>{list.length} {list.length === 1 ? 'day' : 'days'}</small></span><span className="more">{shown ? 'Hide dates' : 'Dates'}</span>
        <span className="row" style={{ height: Math.max(42, rows * 7 + 8) }}>
          {list.map((x, i) => <i key={x.date} className={x.odd ? 'odd' : ''} style={{ left: `${dots[i].x * 100}%`, bottom: 3 + dots[i].row * 7 }} />)}
          <u style={{ left: `${avg * 100}%` }} /></span>
      </button>
      {shown && <dl>{[...by].map(([v, ks]) => <div key={v}><dt>{v} <small>{ks.length} {ks.length === 1 ? 'day' : 'days'}</small></dt><dd>{dates(ks)}</dd></div>)}</dl>}
    </div>
  }
  return <div className="lv-sides">
    {row('on', s.with, s.withAvg, name)}{row('off', s.without, s.withoutAvg, 'Other days')}
    <p><span>{said(t.outcome, s.lo)}</span><span>A dot is a day, a ring didn’t fit. Line = average.</span><span>{said(t.outcome, s.hi)}</span></p>
    {(piles.on.wide || piles.off.wide) && <p>Dots in one block are days with about the same number.</p>}
  </div>
}

// When you slept, as it was recorded, under the phone times it is worked out from.
export function SleepWake({ nights = [], table = [], since, go }) {
  const from = new Date(); from.setDate(from.getDate() - 28)
  const rows = nights.filter(n => (n.bedMs || n.wakeMs) && new Date(n.date + 'T12:00:00') >= from).slice().reverse(), [all, setAll] = useState(false)
  const at = (ms) => (ms ? new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : 'not known')
  const has = (k) => table.slice(-35).some(r => r[k] != null)
  return <div className="lv-sleep">
    {rows.length > 0 ? <>
      <p className="you-quiet">{rows.length} nights in the last 28 days. A time you didn’t set yourself is when your phone last or first showed you were up.</p>
      <ul>{(all ? rows : rows.slice(0, 7)).map(n => <li key={n.date}><b>{short(n.date)}</b><span>{at(n.bedMs)} to {at(n.wakeMs)}{n.said ? ', set by you' : ''}</span></li>)}</ul>
      {rows.length > 7 && <button type="button" className="lv-more" onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </> : <p>No nights recorded in the last 28 days.</p>}
    {[['wake', 'First phone use'], ['bed', 'Last phone use at night']].filter(([k]) => has(k)).map(([k, name]) => <div key={k}><b>{name}</b><DayCells table={table} k={k} since={since} label={`${name}, last 35 days. Taller is later.`} /></div>)}
    {(has('wake') || has('bed')) && <p className="you-quiet">Taller is later. A gap is a day with no phone record.</p>}
    <button type="button" className="lv-more" onClick={() => go('state')}>See how you’re running today</button>
  </div>
}
