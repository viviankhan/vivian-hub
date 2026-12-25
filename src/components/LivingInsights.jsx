// The one Insights surface: the living map and the pieces that open under it.
// What is drawn and why is in lib/organism.js. Nothing here moves by itself.
import { useEffect, useMemo, useRef, useState } from 'react'
import { layout, cellsOf, sidesOf, SPAN } from '../lib/organism.js'
import { clock, dur } from '../lib/study.js'
import '../styles/living.css'

const short = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export const toSection = (id) => {
  const el = document.getElementById(id); if (!el) return
  el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  el.querySelector('h2, h3')?.focus({ preventScroll: true })
}

export function LivingMap({ org, onArea, onLink, onYou, opened = null }) {
  const box = useRef(null), [w, setW] = useState(0)
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.round(Math.min(420, e.contentRect.width)))); o.observe(box.current); return () => o.disconnect() }, [])
  const m = useMemo(() => (org && w ? layout(org, w) : null), [org, w])
  return <section className="lv-map" id="lv-map" aria-label="Map of what you’ve recorded" data-testid="lv-map">
    <h2 className="lv-sr" tabIndex={-1}>Map of what you’ve recorded</h2>
    <div ref={box} className="lv-field" style={{ minHeight: m?.height || 330 }}>
      {m && <div className="lv-inner" style={{ width: w, height: m.height }}>
        <svg width={w} height={m.height} viewBox={`0 0 ${w} ${m.height}`} aria-hidden="true">
          {m.skin.map((d, i) => <path key={i} className={`lv-skin s${i}`} d={d} />)}
          {m.strands.map(s => <path key={s.id} className={`lv-strand${s.held ? '' : ' early'}`} d={s.d} strokeWidth={s.w} />)}
          {m.lobes.map(l => <g key={l.id} className={`lv-lobe ${l.id}`}>
            {l.fill && <path className="bed" d={l.fill} />}
            {l.fill ? <path className="flesh" d={l.fill} /> : <circle className="empty" cx={l.c[0]} cy={l.c[1]} r={l.base} />}
            {l.edge.map((d, i) => <path key={i} className="edge" d={d} />)}
            {l.dots.map((d, i) => <circle key={i} className={d.today ? 'cell today' : 'cell'} cx={d.p[0]} cy={d.p[1]} r={d.today ? d.r + 1 : d.r} />)}
          </g>)}
          <circle className="lv-you" cx={m.you[0]} cy={m.you[1]} r="24" />
        </svg>
        {m.lobes.map(l => <button key={l.id} type="button" className="lv-hit" data-testid={`lv-go-${l.id}`} onClick={() => onArea(l.id)}
          style={{ left: l.c[0] - l.R, top: l.c[1] - l.R, width: l.R * 2, height: l.R * 2 }} aria-label={`${l.name}${l.says ? ` (${l.says})` : ''}${l.recorded == null ? '' : l.recorded ? `. ${l.recorded} of ${SPAN} days recorded` : '. Nothing recorded'}`}>
          <b>{l.lines.map(x => <span key={x}>{x}</span>)}</b>{l.recorded != null && <small>{l.recorded ? <><span>{l.recorded} of {SPAN} days</span><span>recorded</span></> : 'No records'}</small>}
        </button>)}
        <button type="button" className="lv-hit you" data-testid="lv-go-you" onClick={onYou} style={{ left: m.you[0] - 24, top: m.you[1] - 24, width: 48, height: 48 }} aria-label="What Bloom knows about you"><b>You</b></button>
        {m.strands.map(s => <button key={s.id} type="button" className={`lv-knot${s.held ? '' : ' early'}`} data-testid="lv-knot" aria-expanded={opened === s.id} onClick={() => onLink(s.id)} style={{ left: s.knot[0] - 22, top: s.knot[1] - 22 }} aria-label={`${s.n}. ${s.head}`}><i>{s.n}</i></button>)}
      </div>}
    </div>
    {org?.any > 0 && <div className="lv-key" data-testid="lv-key">
      <p>{short(org.days[0])} to {short(org.days.at(-1))}. Each dot = a recorded day. Gaps = no record.{org.links.length > 0 ? ' Lines = patterns, not causes. Thicker = more days compared.' : ''}</p>
      <details className="you-evidence"><summary>How to read this</summary>
        <p>Days run clockwise from the top, oldest first. The edge reaches further out on days with more logged. That is how much was recorded, not how well you were.{org.areas.some(a => a.cells.at(-1)?.level != null) ? ' The darker dot is today.' : ''}</p>
        {org.links.length > 0 && <p>A solid line showed up again on later days. A dashed one hasn’t been checked on later days yet.</p>}
      </details>
    </div>}
  </section>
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

const said = (key, v) => (['wake', 'bed'].includes(key) ? clock(v) : ['phone', 'video', 'quiet', 'work'].includes(key) ? dur(v) : String(Math.round(v * 10) / 10))
// `d` is one set of days. A ring is a day that didn’t fit.
export function BothSides({ t, table, d }) {
  const s = table && d && sidesOf(t, table, d)
  if (!s) return null
  const name = t.did ? `When ${t.did}` : 'When it happened'
  const row = (list, avg, label) => {
    // Days with the same value stack, so each one can be counted.
    const seen = {}
    return <div className="lv-side"><span>{label} <small>{list.length} days</small></span><div>
      {list.map(x => { const slot = Math.round(x.at * 24), up = seen[slot] = (seen[slot] ?? -1) + 1; return <i key={x.date} className={x.odd ? 'odd' : ''} style={{ left: `${x.at * 100}%`, bottom: 3 + (up % 5) * 7, marginLeft: -4 + Math.floor(up / 5) * 7 }} /> })}
      <u style={{ left: `${avg * 100}%` }} /></div></div>
  }
  return <div className="lv-sides" role="img" aria-label={`${name}: ${s.with.length} days. Other days: ${s.without.length}. The marks show each side’s average.`}>
    {row(s.with, s.withAvg, name)}{row(s.without, s.withoutAvg, 'Other days')}
    <p><span>{said(t.outcome, s.lo)}</span><span>A dot is a day, a ring didn’t fit. Line = average.</span><span>{said(t.outcome, s.hi)}</span></p>
  </div>
}

// One view, opened in place. It isn't built until it is opened.
export function Part({ part, open, onToggle }) {
  return <div className="lv-part" id={`lv-part-${part.id}`} data-testid={`lv-part-${part.id}`}>
    <h3 tabIndex={-1}><button type="button" aria-expanded={open} onClick={onToggle}><span>{part.title}{part.note && <small>{part.note}</small>}</span></button></h3>
    {open && <div className="lv-part-in">{part.render()}</div>}
  </div>
}
export function Section({ id, title, sub, map = true, children, testid }) {
  return <section className="lv-sec" id={id} data-testid={testid || id}>
    <div className="lv-sec-head"><h2 tabIndex={-1}>{title}</h2>{map && <button type="button" onClick={() => toSection('lv-map')}>Map</button>}</div>
    {sub && <p className="you-quiet">{sub}</p>}
    {children}
  </section>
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
