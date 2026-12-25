// The one Insights surface: the living map and the pieces that open under it.
// What is drawn and why is in lib/organism.js. Nothing here moves by itself.
import { useEffect, useMemo, useRef, useState } from 'react'
import { layout, cellsOf, sidesOf, pack, SPAN } from '../lib/organism.js'
import { clock, dur } from '../lib/study.js'
import '../styles/living.css'

const short = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
// "Nov 28, 30 · Dec 2, 5": the month once, then its days.
export const dates = (ks) => {
  const by = new Map()
  for (const k of [...ks].sort()) { const [m, d] = short(k).split(' '); by.set(m, [...(by.get(m) || []), d]) }
  return [...by].map(([m, ds]) => `${m} ${ds.join(', ')}`).join(' · ') || 'none'
}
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
        {m.strands.map(s => m.tap
          ? <button key={s.id} type="button" className={`lv-knot${s.held ? '' : ' early'}`} data-testid="lv-knot" aria-expanded={opened === s.id} onClick={() => onLink(s.id)} style={{ left: s.knot[0] - 22, top: s.knot[1] - 22 }} aria-label={`${s.n}. ${s.head}`}><i>{s.n}</i></button>
          : <span key={s.id} className={`lv-knot mark${s.held ? '' : ' early'}`} data-testid="lv-mark" aria-hidden="true" style={{ left: s.knot[0] - 11, top: s.knot[1] - 11 }}><i>{s.n}</i></span>)}
      </div>}
    </div>
    {/* When the numbers would be too close together to tap, they are marks and this is what opens each one. */}
    {m && !m.tap && m.strands.length > 0 && <ol className="lv-lines" data-testid="lv-lines">{m.strands.map(s => <li key={s.id}><button type="button" data-testid="lv-knot" aria-expanded={opened === s.id} onClick={() => onLink(s.id)} aria-label={`${s.n}. ${s.head}`}><i className={s.held ? '' : 'early'}>{s.n}</i><span>{s.head}</span></button></li>)}</ol>}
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
