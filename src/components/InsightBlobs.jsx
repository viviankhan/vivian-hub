// The front of Insights: one thing to read, then Body, Mind and Goals as three
// blobs with Synthesize between them. Each opens one page, best first.
//
//   BlobField   the three and the middle. Their size is a record; their outline
//               is only a shape (lib/organism.js).
//   First       the one thing at the top
//   AreaPage    what a blob opens to: three things, then More
//   LinksPage   what Synthesize opens to: what was noticed across two of them
//
// What each page says comes from lib/areaFacts.js. Any item it returns is drawn
// here, so a richer kind of finding needs nothing new on this side.
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SPAN, cell, layout, share, threads } from '../lib/organism.js'
import { glanceOf, goalGlance } from '../lib/areaFacts.js'
import { NO_PROGRESS } from '../lib/goalProgress.js'
import { DayCells } from './LivingInsights.jsx'
import { Fold, Marks, Say, Theory } from './StudyPortrait.jsx'
import '../styles/blobs.css'

// The colours each shape is filled with. Shared by the front and the pages.
function Paints({ id }) {
  return <defs>
    {['body', 'mind', 'goals'].map(a => <linearGradient key={a} id={`${id}-${a}`} className={`bl-paint ${a}`} x1=".2" y1="0" x2=".7" y2="1"><stop offset="0" className="lit" /><stop offset="1" className="deep" /></linearGradient>)}
  </defs>
}
function Blob({ b, id }) {
  const none = !b.recorded
  return <g className={`bl-blob ${b.id}${none ? ' none' : ''}`} data-area={b.id} data-r={Math.round(b.r)} data-days={b.recorded ?? ''}>
    <path className="skin" d={b.d} fill={none ? undefined : `url(#${id}-${b.id})`} />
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
  // With days recorded and nothing toward a goal, Goals says that and not a count.
  const some = facts.goals.some(x => !x.aside), quiet = (b) => b.id === 'goals' && goalsKnown && b.recorded > 0 && !some
  const label = (b) => { const room = Math.floor(b.r * 1.6 / 7.4), g = (b.id === 'goals' ? goalGlance : glanceOf)(facts[b.id], room); return quiet(b) ? (room >= 16 ? ['No goal progress', 'logged this week'] : ['No progress', 'logged', 'this week']) : g || (b.recorded === 0 ? ['Nothing', 'recorded'] : null) }
  return <section className="bl-field" ref={box} data-testid="lv-map" aria-label="Body, Mind and Goals" style={{ minHeight: size?.h || 300 }}>
    {m && <div className="bl-stage" style={{ width: m.width, height: m.height }}>
      <svg width={m.width} height={m.height} viewBox={`0 0 ${m.width} ${m.height}`} aria-hidden="true">
        <Paints id={id} />
        {m.necks.map(n => <path key={n.id} className={`bl-neck ${n.id}${n.held ? '' : ' early'}`} data-testid="bl-neck" d={n.d} />)}
        {m.blobs.map(b => <Blob key={b.id} b={b} id={id} />)}
      </svg>
      {m.blobs.map(b => { const g = label(b); return <button key={b.id} type="button" className={`bl-hit ${b.id}`} data-testid={`lv-go-${b.id}`} onClick={() => onArea(b.id)} style={{ left: b.c[0] - b.r, top: b.c[1] - b.r, width: b.r * 2, height: b.r * 2, '--size': `${Math.max(23, Math.min(34, b.r * .36))}px` }}
        aria-label={`${b.name}.${quiet(b) ? ` ${NO_PROGRESS}.` : g ? ` ${g.join(' ')}.` : ''}`}>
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

// One thing on a page: a sentence in the paragraph. Tapping it opens what it
// rests on, its days or its picture, and the way to the view that has all of it.
function Item({ x, open, onOpen, onPart, ctx }) {
  if (x.t) return <Theory t={x.t} fb={ctx.fb} mark={ctx.mark} table={ctx.table} open={open} onToggle={onOpen} />
  return <span className="lv-finding" data-testid="ins-item">
    <Say open={open} onTap={onOpen}>{x.head}{x.also && ` ${x.also}`}</Say>{' '}
    {open && <div className="lv-finding-in">{x.sub !== x.also && <p>{x.sub}</p>}
      {x.c && <><DayCells table={ctx.table} k={x.c.key} since={ctx.weekAgo} label={x.c.text} /><p className="you-quiet">{x.c.n} recorded days this week and {x.c.nBefore} before, {x.c.source}.</p></>}
      {x.part && <button type="button" className="lv-more" data-testid="ins-all" onClick={() => onPart(x.part)}>See all of it</button>}
      {x.mark && <Marks id={x.mark} fb={ctx.fb} mark={ctx.mark} />}</div>}
  </span>
}
function Items({ list, more, open, setOpen, onPart, ctx }) {
  return (more ? list : list.slice(0, 3)).map(x => <Item key={x.id} x={x} ctx={ctx} onPart={onPart} open={open === x.id} onOpen={() => setOpen(open === x.id ? null : x.id)} />)
}
const Older = ({ list, ...rest }) => <>
  {[['What showed up before', 'portrait-before', list.filter(x => x.t.verdict !== 'dropped')], ['What didn’t hold up', 'portrait-gone', list.filter(x => x.t.verdict === 'dropped')]].map(([title, id, rows]) => rows.length > 0 && <Fold key={id} title={title} count={rows.length} testid={id}><Items list={rows} more {...rest} /></Fold>)}
</>

export function AreaPage({ area, waiting, items: all, goalsKnown, before, parts, more, onMore, onPart, ctx }) {
  const id = 'a' + useId().replaceAll(':', ''), [open, setOpen] = useState(null)
  const b = useMemo(() => cell(area, [92, 92], 88 * Math.max(.72, share(area.recorded))), [area]), items = more ? all : all.filter(x => !x.aside), none = !all.some(x => !x.aside)
  return <section className={`bl-page ${area.id}`} data-testid={`ins-${area.id}`}>
    <div className="bl-hero">
      <svg width="184" height="184" viewBox="0 0 184 184" aria-hidden="true"><Paints id={id} /><Blob b={b} id={id} /></svg>
      <h1 tabIndex={-1}>{area.name}</h1>
    </div>
    <div className="bl-list">
      {none && <p className="bl-none" data-testid="ins-none">{waiting || (area.id === 'goals' && goalsKnown ? NO_PROGRESS : area.recorded ? `Nothing to point out for ${area.name} yet.` : `Nothing recorded for ${area.name} in the last ${SPAN} days.`)}</p>}
      <Items list={items} more={more} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
    </div>
    {!none && <p className="you-quiet">Tap a sentence for what’s behind it.</p>}
    <button type="button" className="lv-more" data-testid="ins-more" aria-expanded={more} onClick={onMore}>{more ? 'Show less' : 'More'}</button>
    {more && <div className="bl-more">
      <Older list={before} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
      <div className="bl-parts" data-testid="ins-parts">You can also open {parts.map((p, i) => <span key={p.id}>{i > 0 && (i === parts.length - 1 ? ' or ' : ', ')}<button type="button" data-testid={`ins-view-${p.id}`} onClick={() => onPart(p.id)}>{p.title}</button></span>)}.</div>
      {area.recorded > 0 && <p className="you-quiet">Something was recorded here on {area.recorded} of the last {SPAN} days. The shape is bigger with more days recorded. That is how much was recorded, not how well it went.</p>}
    </div>}
  </section>
}

export function LinksPage({ org, waiting, items, before, more, onMore, onPart, ctx }) {
  const id = 's' + useId().replaceAll(':', ''), [open, setOpen] = useState(null)
  const m = useMemo(() => {
    const at = { body: [58, 66], mind: [242, 58], goals: [150, 142] }, blobs = org.areas.map(a => cell(a, at[a.id], 50 * share(a.recorded)))
    const via = [150, 82], links = items.filter(x => x.from !== x.to).map(x => ({ id: x.id, from: x.from, to: x.to, held: x.t?.verdict === 'held', days: x.t ? (x.t.evidence?.withDates?.length || 0) + (x.t.evidence?.withoutDates?.length || 0) : x.days }))
    return { blobs, threads: threads(links, at, via) }
  }, [org, items])
  const shown = more ? items : items.slice(0, 3), early = shown.filter(x => x.t?.verdict !== 'held').length
  return <section className="bl-page links" data-testid="ins-links">
    <div className="bl-hero wide">
      <svg width="300" height="196" viewBox="0 0 300 196" aria-hidden="true"><Paints id={id} /><Threads list={m.threads} />{m.blobs.map(b => <Blob key={b.id} b={b} id={id} />)}</svg>
      {m.blobs.map(b => <b key={b.id} aria-hidden="true" style={{ left: b.c[0], top: b.c[1] }}>{b.name}</b>)}
    </div>
    <h1 tabIndex={-1}>{items.length ? 'What goes together' : 'Synthesize'}</h1>
    <div className="bl-list">
      {items.length === 0 && <p className="bl-none" data-testid="ins-none">{waiting || 'Nothing recorded links Body, Mind and Goals yet.'}</p>}
      <Items list={items} more={more} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
      {early > 0 && <span className="bl-early">{early === shown.length ? (early === 1 ? 'I’m still seeing whether this holds up.' : 'I’m still seeing whether these hold up.') : 'I’m still seeing whether some of these hold up.'}</span>}
    </div>
    {(items.length > 3 || before.length > 0) && <button type="button" className="lv-more" data-testid="ins-more" aria-expanded={more} onClick={onMore}>{more ? 'Show less' : 'More'}</button>}
    {more && <div className="bl-more"><Older list={before} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} /></div>}
    {items.length > 0 && <p className="you-quiet bl-foot">Tap a sentence for what’s behind it. These are things recorded together, not one causing the other. A solid line showed up again on later days; a dashed one hasn’t been checked on them yet.</p>}
  </section>
}
