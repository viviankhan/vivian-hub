// The front of Insights: one thing to read, then Body, Mind and Goals as three
// blobs with Synthesize between them. Each opens one page, best first.
//
//   BlobField   the three and the middle. Their size and outline are records
//               (lib/organism.js); the slow ripple is not, and stops when the
//               phone asks for less motion.
//   First       the one thing at the top
//   AreaPage    what a blob opens to: three things, then More
//   LinksPage   what Synthesize opens to: what was noticed across two of them
//
// What each page says comes from lib/areaFacts.js. Any item it returns is drawn
// here, so a richer kind of finding needs nothing new on this side.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SPAN, cell, layout, membrane, share, threads } from '../lib/organism.js'
import { glanceOf } from '../lib/areaFacts.js'
import { NO_PROGRESS } from '../lib/goalProgress.js'
import { DayCells } from './LivingInsights.jsx'
import { Fold, Marks, Theory } from './StudyPortrait.jsx'
import '../styles/blobs.css'

const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// One clock for every edge on screen, about 24 times a second, only while it can be seen.
function useRipple(box, blobs) {
  useEffect(() => {
    if (!box.current || !blobs || still()) return
    const paths = [...box.current.querySelectorAll('[data-edge]')].map(el => { const i = Number(el.dataset.edge), inner = Number(el.dataset.inner); return { el, b: blobs[i], inner, seed: i * 2.1 + inner } })
    let raf = 0, last = 0, seen = true
    const tick = (now) => { raf = requestAnimationFrame(tick); if (!seen || document.hidden || now - last < 41) return; last = now
      for (const p of paths) p.el.setAttribute('d', membrane(p.b.shape, p.b.c, p.b.r * p.inner, now / 1000, p.seed)) }
    const eye = new IntersectionObserver(es => { seen = es.at(-1).isIntersecting }); eye.observe(box.current)
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); eye.disconnect() }
  }, [box, blobs])
}

// The colours each blob is lit with. Shared by the front and the pages.
function Paints({ id }) {
  return <defs>
    {['body', 'mind', 'goals'].map(a => <radialGradient key={a} id={`${id}-${a}`} className={`bl-paint ${a}`} cx=".42" cy=".34" r=".72"><stop offset="0" className="lit" /><stop offset=".55" className="mid" /><stop offset="1" className="deep" /></radialGradient>)}
    <radialGradient id={`${id}-heart`}><stop offset="0" stopColor="#fff" stopOpacity=".82" /><stop offset=".55" stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
    <radialGradient id={`${id}-shade`}><stop offset=".6" className="bl-shade" stopOpacity=".14" /><stop offset="1" className="bl-shade" stopOpacity="0" /></radialGradient>
    <linearGradient id={`${id}-sheet`} x1="0" y1="0" x2=".7" y2="1"><stop offset="0" className="bl-sheet a" /><stop offset=".5" className="bl-sheet b" /><stop offset="1" className="bl-sheet c" /></linearGradient>
  </defs>
}
function Blob({ b, i, id }) {
  const [x, y] = b.c, r = b.r, none = !b.specks.length
  return <g className={`bl-blob ${b.id}${none ? ' none' : ''}`} data-area={b.id} data-r={Math.round(r)} style={{ transformOrigin: `${x}px ${y}px` }}>
    {!none && <ellipse className="glow" cx={x} cy={y + r * .13} rx={r * 1.1} ry={r * 1.06} fill={`url(#${id}-shade)`} />}
    <path className="skin" data-edge={i} data-inner="1" d={b.d} fill={none ? undefined : `url(#${id}-${b.id})`} />
    {!none && <path className="flesh" data-edge={i} data-inner=".9" d={membrane(b.shape, b.c, r * .9)} />}
    {!none && <circle cx={x} cy={y} r={r * .72} fill={`url(#${id}-heart)`} />}
    {b.specks.map((s, k) => <circle key={k} className="speck" cx={s.p[0]} cy={s.p[1]} r={s.r} />)}
    {!none && <path className="shine" d={`M${x - r * .66} ${y - r * .3}A${r * .74} ${r * .74} 0 0 1 ${x - r * .16} ${y - r * .71}`} strokeWidth={r * .07} />}
  </g>
}
const Threads = ({ list }) => list.map(t => <g key={t.k} className={`bl-thread${t.held ? '' : ' early'}`} data-testid="bl-thread" data-k={t.k}><path d={t.d} strokeWidth={t.w + 4} className="halo" /><path d={t.d} strokeWidth={t.w} /></g>)

// The room there is under what's above it, down to the bar at the bottom.
function useSpace(box, key) {
  const [size, setSize] = useState(null)
  useLayoutEffect(() => {
    const measure = () => { const el = box.current; if (!el) return
      const bar = document.querySelector('.bottom-nav')?.getBoundingClientRect(), floor = bar?.height ? innerHeight - bar.height : innerHeight - 24
      const w = Math.round(Math.min(460, el.clientWidth)), top = el.getBoundingClientRect().top + window.scrollY
      const h = Math.round(Math.max(258, Math.min(w * 1.22, floor - top - 6)))
      setSize(s => (s && s.w === w && s.h === h ? s : { w, h })) }
    measure()
    const o = new ResizeObserver(measure); o.observe(box.current); if (box.current.previousElementSibling) o.observe(box.current.previousElementSibling)
    window.addEventListener('resize', measure); document.fonts?.ready?.then(measure)
    return () => { o.disconnect(); window.removeEventListener('resize', measure) }
  }, [box, key])
  return size
}

export function BlobField({ org, facts, goalsKnown, onArea, onLinks, fitKey }) {
  const box = useRef(null), id = 'b' + useId().replaceAll(':', ''), size = useSpace(box, fitKey)
  const m = useMemo(() => (size ? layout(org, size.w, size.h) : null), [org, size])
  useRipple(box, m?.blobs)
  // With days recorded and nothing toward a goal, Goals says that and not a count.
  const some = facts.goals.some(x => !x.aside), quiet = (b) => b.id === 'goals' && goalsKnown && b.recorded > 0 && !some
  const label = (b) => { const room = Math.floor(b.r * 1.6 / 7.4), g = glanceOf(facts[b.id], room); return quiet(b) ? (room >= 16 ? ['No goal progress', 'recorded', 'this week'] : ['No progress', 'recorded', 'this week']) : g || (b.id === 'goals' && some ? ['Progress', 'recorded', 'this week'] : b.recorded ? [`${b.recorded} of ${SPAN}`, 'days'] : b.recorded == null ? null : ['Nothing', 'recorded']) }
  return <section className="bl-field" ref={box} data-testid="lv-map" aria-label="Body, Mind and Goals" style={{ minHeight: size?.h || 300 }}>
    {m && <div className="bl-stage" style={{ width: m.width, height: m.height }}>
      <svg width={m.width} height={m.height} viewBox={`0 0 ${m.width} ${m.height}`} aria-hidden="true">
        <Paints id={id} />
        {m.tissue.map((d, i) => <path key={i} className={`bl-tissue t${i}`} d={d} fill={`url(#${id}-sheet)`} />)}
        {m.necks.map(n => <path key={n.id} className={`bl-neck ${n.id}${n.held ? '' : ' early'}`} data-testid="bl-neck" d={n.d} />)}
        {m.blobs.map((b, i) => <Blob key={b.id} b={b} i={i} id={id} />)}
      </svg>
      {m.blobs.map(b => { const g = label(b); return <button key={b.id} type="button" className={`bl-hit ${b.id}`} data-testid={`lv-go-${b.id}`} onClick={() => onArea(b.id)} style={{ left: b.c[0] - b.r, top: b.c[1] - b.r, width: b.r * 2, height: b.r * 2, '--size': `${Math.max(23, Math.min(34, b.r * .36))}px` }}
        aria-label={`${b.name}. ${b.recorded ? `${b.recorded} of ${SPAN} days recorded.` : b.recorded === 0 ? 'Nothing recorded.' : ''}${quiet(b) ? ` ${NO_PROGRESS}.` : g && b.recorded ? ` ${g.join(', ')}.` : ''}`}>
        <b>{b.name}</b>{g && <span>{g.map((line, i) => <i key={i}>{line}</i>)}</span>}
      </button> })}
      <button type="button" className="bl-hub" data-testid="lv-synth" onClick={onLinks} style={{ left: m.hub.c[0] - m.hub.r, top: m.hub.c[1] - m.hub.r, width: m.hub.r * 2, height: m.hub.r * 2 }} aria-label="Synthesize: what links Body, Mind and Goals"><span>Synthesize</span></button>
    </div>}
  </section>
}

export function First({ first, loading, onOpen }) {
  const Tag = first && first.kind !== 'none' ? 'button' : 'div', long = (first?.title || '').length
  return <Tag type={Tag === 'button' ? 'button' : undefined} className={`bl-first${long > 78 ? ' longer' : long > 58 ? ' long' : ''}`} data-testid="ins-first" onClick={Tag === 'button' ? onOpen : undefined}>
    <strong role="heading" aria-level="2">{first ? first.title : loading}</strong>
    {first?.note && <span data-testid={first.cutOff ? 'cut-off' : undefined}>{first.note}</span>}
  </Tag>
}

// One thing on a page. A pattern opens to its days, a change to its picture, and
// anything else to the view that has all of it.
function Item({ x, open, onOpen, onPart, ctx }) {
  if (x.t) return <Theory t={x.t} fb={ctx.fb} mark={ctx.mark} table={ctx.table} open={open} onToggle={onOpen} />
  if (x.c || x.mark) return <div className="lv-finding" data-testid="ins-item">
    <button type="button" className="lv-row" aria-expanded={open} onClick={onOpen}><span>{x.head}<small>{x.sub}</small></span></button>
    {open && <div className="lv-finding-in">{x.c && <><DayCells table={ctx.table} k={x.c.key} since={ctx.weekAgo} label={x.c.text} /><p className="you-quiet">{x.c.n} recorded days this week and {x.c.nBefore} before, {x.c.source}.</p></>}{x.mark && <Marks id={x.mark} fb={ctx.fb} mark={ctx.mark} />}</div>}
  </div>
  return <div className="lv-finding" data-testid="ins-item"><button type="button" className="lv-row go" onClick={() => onPart(x.part)}><span>{x.head}<small>{x.sub}</small></span></button></div>
}
function Items({ list, more, open, setOpen, onPart, ctx }) {
  return (more ? list : list.slice(0, 3)).map(x => <Item key={x.id} x={x} ctx={ctx} onPart={onPart} open={open === x.id} onOpen={() => setOpen(open === x.id ? null : x.id)} />)
}
const Older = ({ list, ...rest }) => <>
  {[['What showed up before', 'portrait-before', list.filter(x => x.t.verdict !== 'dropped')], ['What didn’t hold up', 'portrait-gone', list.filter(x => x.t.verdict === 'dropped')]].map(([title, id, rows]) => rows.length > 0 && <Fold key={id} title={title} count={rows.length} testid={id}><Items list={rows} more {...rest} /></Fold>)}
</>

export function AreaPage({ area, waiting, items: all, goalsKnown, before, parts, more, onMore, onPart, ctx }) {
  const box = useRef(null), id = 'a' + useId().replaceAll(':', ''), [open, setOpen] = useState(null)
  const b = useMemo(() => cell(area, [92, 92], 88 * Math.max(.72, share(area.recorded))), [area]), one = useMemo(() => [b], [b]), items = more ? all : all.filter(x => !x.aside), none = !all.some(x => !x.aside)
  useRipple(box, one)
  return <section className={`bl-page ${area.id}`} data-testid={`ins-${area.id}`}>
    <div className="bl-hero" ref={box}>
      <svg width="184" height="184" viewBox="0 0 184 184" aria-hidden="true"><Paints id={id} /><Blob b={b} i={0} id={id} /></svg>
      <h1 tabIndex={-1}>{area.name}</h1>
    </div>
    <div className="bl-list">
      {none && <p className="bl-none" data-testid="ins-none">{waiting || (area.id === 'goals' && goalsKnown ? NO_PROGRESS : area.recorded ? `Something was recorded for ${area.name} on ${area.recorded} of the last ${SPAN} days.` : `Nothing recorded for ${area.name} in the last ${SPAN} days.`)}</p>}
      <Items list={items} more={more} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
    </div>
    <button type="button" className="lv-more" data-testid="ins-more" aria-expanded={more} onClick={onMore}>{more ? 'Show less' : 'More'}</button>
    {more && <div className="bl-more">
      <Older list={before} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
      <div className="bl-parts" data-testid="ins-parts">{parts.map(p => <button key={p.id} type="button" className="lv-row go" data-testid={`ins-view-${p.id}`} onClick={() => onPart(p.id)}><span>{p.title}{p.note && <small>{p.note}</small>}</span></button>)}</div>
      {area.recorded > 0 && <p className="you-quiet">The blob is {area.recorded} of the last {SPAN} days. It is bigger with more days recorded, and reaches further out on the days with the most. That is how much was recorded, not how well it went.</p>}
    </div>}
  </section>
}

export function LinksPage({ org, waiting, items, before, more, onMore, onPart, ctx }) {
  const box = useRef(null), id = 's' + useId().replaceAll(':', ''), [open, setOpen] = useState(null)
  const m = useMemo(() => {
    const at = { body: [58, 66], mind: [242, 58], goals: [150, 142] }, blobs = org.areas.map(a => cell(a, at[a.id], 50 * share(a.recorded)))
    const via = [150, 82], links = items.filter(x => x.from !== x.to).map(x => ({ id: x.id, from: x.from, to: x.to, held: x.t?.verdict === 'held', days: x.t ? (x.t.evidence?.withDates?.length || 0) + (x.t.evidence?.withoutDates?.length || 0) : x.days }))
    return { blobs, threads: threads(links, at, via) }
  }, [org, items])
  useRipple(box, m.blobs)
  return <section className="bl-page links" data-testid="ins-links">
    <div className="bl-hero wide" ref={box}>
      <svg width="300" height="196" viewBox="0 0 300 196" aria-hidden="true"><Paints id={id} /><Threads list={m.threads} />{m.blobs.map((b, i) => <Blob key={b.id} b={b} i={i} id={id} />)}</svg>
      {m.blobs.map(b => <b key={b.id} aria-hidden="true" style={{ left: b.c[0], top: b.c[1] }}>{b.name}</b>)}
    </div>
    <h1 tabIndex={-1}>{items.length ? 'What goes together' : 'Synthesize'}</h1>
    <div className="bl-list">
      {items.length === 0 && <p className="bl-none" data-testid="ins-none">{waiting || 'Nothing recorded links Body, Mind and Goals yet.'}</p>}
      <Items list={items} more={more} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
    </div>
    {(items.length > 3 || before.length > 0) && <button type="button" className="lv-more" data-testid="ins-more" aria-expanded={more} onClick={onMore}>{more ? 'Show less' : 'More'}</button>}
    {more && <div className="bl-more"><Older list={before} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} /></div>}
    {items.length > 0 && <p className="you-quiet bl-foot">Two things recorded together, not one causing the other. A solid line showed up again on later days; a dashed one hasn’t been checked on them yet.</p>}
  </section>
}
