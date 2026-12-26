// The front of Insights: Mind, Body and Goals as pictures, with Synthesize
// between them. Your moods are the biggest thing on it. Each opens one page.
//
//   First       the one thing at the top
//   BlobField   the three spaces and the middle
//   AreaPage    what one opens to: the same pictures bigger, each day, then the
//               things found, a picture each
//   LinksPage   what Synthesize opens to: each pattern, drawn
//
// The pictures are InsightPictures.jsx, and how big each is comes from
// lib/scene.js. What was found comes from lib/areaFacts.js.
import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SPAN } from '../lib/organism.js'
import { MoodCloud } from '../lib/critters.jsx'
import { Around, aroundOf, DayRow, DayRows, Heart, Chains, Living, Others, Over, colorOf, Patterns, Why, Pic, Scene, factPic, itemsFor } from './InsightPictures.jsx'
import { Icon } from './IconPicker.jsx'
import { NO_PROGRESS } from '../lib/goalProgress.js'
import { cellPath } from '../lib/blob.js'
import { DayCells } from './LivingInsights.jsx'
import { Fold, Marks, Theory } from './StudyPortrait.jsx'
import '../styles/blobs.css'

// The room there is under what's above it, down to the bar at the bottom.
function useSpace(box, key) {
  const [size, setSize] = useState(null)
  useLayoutEffect(() => {
    const measure = () => { const el = box.current; if (!el) return
      const bar = document.querySelector('.bottom-nav')?.getBoundingClientRect(), floor = bar?.height ? innerHeight - bar.height : innerHeight - 24
      const w = Math.round(Math.min(460, el.clientWidth)), top = el.getBoundingClientRect().top + window.scrollY
      const h = Math.round(Math.max(330, Math.min(w * 1.4, floor - top - 40)))
      setSize(s => (s && s.w === w && s.h === h ? s : { w, h })) }
    measure()
    const o = new ResizeObserver(measure); o.observe(box.current); if (box.current.previousElementSibling) o.observe(box.current.previousElementSibling)
    window.addEventListener('resize', measure); document.fonts?.ready?.then(measure)
    return () => { o.disconnect(); window.removeEventListener('resize', measure) }
  }, [box, key])
  return size
}

// Your moods get the most room. Each space is one button to its own page.
export function BlobField({ org, scene, goalsKnown, waiting, onArea, onLinks, fitKey }) {
  const box = useRef(null), size = useSpace(box, fitKey)
  const w = size?.w || 0, h = size?.h || 0, top = Math.round(h * .56), low = h - top, side = Math.round(w / 2 - 6)
  const days = (id) => org.areas.find(a => a.id === id)?.recorded
  const spot = (id, name, at) => { const all = itemsFor(id, scene, 6), items = id === 'mind' ? all : id === 'goals' ? all.slice(0, 2) : [...all.filter(x => x.kind !== 'symptom'), ...all.filter(x => x.kind === 'symptom').slice(0, 2)], none = !items.length, words = waiting ? '' : id === 'goals' && goalsKnown && days('goals') > 0 ? 'No progress logged this week' : days(id) ? 'Nothing to draw yet' : 'Nothing recorded'
    return <button type="button" className={`bl-hit ${id}`} data-testid={`lv-go-${id}`} data-days={days(id) ?? ''} onClick={() => onArea(id)} style={{ left: at.x, top: at.y, width: at.w, height: at.h }}
      aria-label={`${name}.${none ? (words ? ` ${words}.` : '') : ` ${items.map(x => (x.sub ? `${x.label} ${x.sub}` : x.label)).join(', ')}.`}`}>
      {none && <svg className="bl-shape" aria-hidden="true" width={at.w} height={at.h}><path d={cellPath(at.w, at.h, { mind: 1, body: 2.2, goals: 5 }[id])} /></svg>}
      <b className="sr-only">{name}</b>
      {none ? <span className="pic-none">{id === 'mind' ? <span className="ghost"><MoodCloud v={3} size={120} /></span> : id === 'body' ? <Heart v={null} size={64} /> : <span className="pic-disc none" style={{ width: 62, height: 62 }}><Icon value="glyph:target" size={32} color="#7a9a90" /></span>}{words && <i>{words}</i>}</span>
        : <Scene items={items} w={Math.round(at.w * (id === 'mind' ? .86 : .84))} h={at.h - at.head - at.foot} most={at.most} animate={id === 'mind'} body={{ w: at.w, h: at.h, x: Math.round((at.w - Math.round(at.w * (id === 'mind' ? .86 : .84))) / 2), y: at.head, seed: { mind: 1, body: 2.2, goals: 5 }[id] }} />}
    </button> }
  return <section className="bl-field" ref={box} data-testid="lv-map" aria-label="Mind, Body and Goals" style={{ minHeight: h || 300 }}>
    {size && <div className="bl-stage" style={{ width: w, height: h }}>
      {spot('mind', 'Mind', { x: 0, y: 0, w, h: top - 4, head: 10, foot: 56, most: Math.round(w * .52) })}
      {spot('body', 'Body', { x: 0, y: top + 6, w: side + 1, h: low - 6, head: w < 360 ? 52 : 60, foot: 8, most: Math.min(96, Math.round(w * .24)) })}
      {spot('goals', 'Goals', { x: w - side - 1, y: top + 6, w: side + 1, h: low - 6, head: 60, foot: 8, most: Math.min(96, Math.round(w * .24)) })}
      <button type="button" className="bl-hub" data-testid="lv-synth" onClick={onLinks} style={{ left: w / 2 - 41, top: top - 34 }} aria-label="Synthesize: what links Body, Mind and Goals">
        {/* Made of the three it joins: Mind above, Body to the left, Goals to the right. */}
        <Living className="hub-shape" w={82} h={82} d={cellPath(82, 82, 4)} soft={1} spots={[{ x: 41, y: 6, r: 56, color: '#C9B6F2' }, { x: 8, y: 66, r: 52, color: '#F9BFA6' }, { x: 74, y: 66, r: 52, color: '#9FDCC3' }, { x: 41, y: 41, r: 0, color: '#fff', halo: 46 }]} /><span>Synthesize</span></button>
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

// One thing on a page: its picture and a few words. Tapping it opens what it
// says in full, what it rests on, and the way to the view that has all of it.
const few = (x) => (typeof x.glance === 'string' ? x.glance : x.glance?.text) || x.head.replace(/\.$/, '')
function Item({ x, open, onOpen, onPart, ctx }) {
  // A goal's picture is as big as the time it got.
  const pic = factPic(x, ctx.scene), side = pic?.kind === 'goal' ? 46 + 64 * Math.sqrt((pic.mins || 0) / Math.max(1, ...ctx.scene.goals.map(g => g.mins))) : 66
  return <div className={`tile${open ? ' open' : ''}`} data-testid="ins-item">
    {!open && <Living stretch className="cell" w={200} h={200} d={cellPath(200, 200, x.id.length)} spots={[{ x: 100, y: 70, r: 150, color: colorOf(pic || {}) }]} />}
    <button type="button" className="lv-say" aria-expanded={open} onClick={onOpen}><span className="tile-art"><Pic it={pic} size={side} /></span><span>{few(x)}</span></button>
    {open && <div className="lv-finding-in"><p><b>{x.head}</b>{x.sub && ` ${x.sub}`}</p>
      {x.c && <><DayCells table={ctx.table} k={x.c.key} since={ctx.weekAgo} label={x.c.text} /><p className="you-quiet">{x.c.n} recorded days this week and {x.c.nBefore} before, {x.c.source}.</p></>}
      {x.part && <button type="button" className="lv-more" data-testid="ins-all" onClick={() => onPart(x.part)}>See all of it</button>}
      {x.mark && <Marks id={x.mark} fb={ctx.fb} mark={ctx.mark} />}</div>}
  </div>
}
// The days behind one, and what might explain it.
const days = (ctx) => t => <Theory t={t} fb={ctx.fb} mark={ctx.mark} table={ctx.table} open bare why={!t.past && t.verdict !== 'dropped' && <><Over t={t} /><Why t={t} table={ctx.table} today={ctx.today} texts={ctx.texts} /></>} />
function Items({ list, more, open, setOpen, onPart, ctx, parted = false }) {
  const shown = more ? list : list.slice(0, list[0]?.t ? 6 : 4), ts = shown.filter(x => x.t).map(x => x.t), held = ts.filter(t => t.verdict === 'held'), rest = ts.filter(t => t.verdict !== 'held'), tap = (id) => setOpen(open === id ? null : id)
  const cards = (l) => <Patterns table={ctx.table} today={ctx.today} list={l} open={open} onOpen={tap} body={days(ctx)} />
  return <>{parted ? [['Keeps showing up', held], ['Still checking', rest]].map(([name, l]) => l.length > 0 && <Fragment key={name}><h2 className="sr-only">{name}</h2>{cards(l)}</Fragment>) : cards(ts)}
    {shown.filter(x => !x.t).map(x => <Item key={x.id} x={x} ctx={ctx} onPart={onPart} open={open === x.id} onOpen={() => tap(x.id)} />)}</>
}
const Older = ({ list, ...rest }) => <>
  {[['What showed up before', 'portrait-before', list.filter(x => x.t.verdict !== 'dropped')], ['What didn’t hold up', 'portrait-gone', list.filter(x => x.t.verdict === 'dropped')]].map(([title, id, rows]) => rows.length > 0 && <Fold key={id} title={title} count={rows.length} testid={id}><Items list={rows} more {...rest} /></Fold>)}
</>

export function AreaPage({ area, waiting, items: all, goalsKnown, before, parts, more, onMore, onPart, ctx }) {
  const [open, setOpen] = useState(null), box = useRef(null), [w, setW] = useState(0)
  useLayoutEffect(() => { const el = box.current, see = () => setW(Math.round(el.clientWidth)); see(); const o = new ResizeObserver(see); o.observe(el); return () => o.disconnect() }, [])
  const items = (more ? all : all.filter(x => !x.aside)).filter(x => x.id !== 'felt'), none = !all.some(x => !x.aside), pics = area.id === 'goals' ? [] : itemsFor(area.id, ctx.scene), days = ctx.days[area.id]
  const [picked, setPicked] = useState(null), what = picked && aroundOf(picked), found = useMemo(() => (what ? ctx.around(what) : null), [what, ctx.around])
  // Known before it is measured, so Back finds the page as long as it was.
  const high = !pics.length ? 0 : area.id === 'mind' ? Math.min(330, Math.round(window.innerWidth * .8)) : pics.length > 2 ? 230 : 170
  return <section className={`bl-page ${area.id}`} data-testid={`ins-${area.id}`}>
    <h1 tabIndex={-1} className="sr-only">{area.name}</h1>
    <div ref={box} style={{ minHeight: high }}>{w > 0 && found ? <Around key={picked.id} it={picked} found={found} w={w} today={ctx.today} texts={ctx.texts} effects={ctx.effects} onClose={() => setPicked(null)} foot={id => <Marks id={id} fb={ctx.fb} mark={ctx.mark} />} /> : w > 0 && pics.length > 0 && <Scene onPick={setPicked} items={pics} w={w} h={high} most={area.id === 'mind' ? 280 : 170} animate body={{ w, h: high + 24, x: 0, y: 12, seed: area.id === 'mind' ? 1 : 2.2 }} />}</div>
    {pics.length > 0 && !found && <p className="you-quiet pic-note">{area.id === 'mind' ? `${ctx.scene.mind.name}. Bigger clouds mean you logged that mood more often.` : area.id === 'body' ? `${ctx.scene.body.symptoms.length ? 'A bigger symptom was logged on more of the last 28 days. ' : ''}${ctx.scene.body.energy?.usual != null || ctx.scene.body.health?.usual != null ? 'Marker: your usual level.' : ''}` : ''}</p>}
    {area.id === 'goals' && ctx.scene.goals.length > 1 && <p className="you-quiet pic-note">This week. Bigger means more time.</p>}
    {days?.some(d => d.v != null) && <DayRow days={days} kind={area.id === 'mind' ? 'mood' : 'energy'} />}
    {(area.id !== 'goals' || more) && <DayRows rows={ctx.rows[area.id]} area={area.id} more={more} onPart={onPart} letters={!days?.some(d => d.v != null)} />}
    <div className="bl-list">
      {none && <p className="bl-none" data-testid="ins-none">{waiting || (area.id === 'goals' && goalsKnown ? NO_PROGRESS : area.recorded ? `Nothing to point out for ${area.name} yet.` : `Nothing recorded for ${area.name} in the last ${SPAN} days.`)}</p>}
      <Items list={items} more={more} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
    </div>
    <button type="button" className="lv-more" data-testid="ins-more" aria-expanded={more} onClick={onMore}>{more ? 'Show less' : 'More'}</button>
    {more && <div className="bl-more">
      <Older list={before} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
      <div className="bl-parts" data-testid="ins-parts">You can also open {parts.map((p, i) => <span key={p.id}>{i > 0 && (i === parts.length - 1 ? ' or ' : ', ')}<button type="button" data-testid={`ins-view-${p.id}`} onClick={() => onPart(p.id)}>{p.title}</button></span>)}.</div>
      {area.recorded > 0 && <p className="you-quiet">Something was recorded here on {area.recorded} of the last {SPAN} days.</p>}
    </div>}
  </section>
}

export function LinksPage({ waiting, items: all, before, more, onMore, onPart, ctx }) {
  // One that is part of a joined-up link is said there, not again underneath.
  const [open, setOpen] = useState(null), joined = new Set(ctx.chains.flatMap(c => c.steps.map(t => t.id))), items = all.filter(x => !joined.has(x.t?.id))
  return <section className="bl-page links" data-testid="ins-links">
    <h1 tabIndex={-1} className="sr-only">{all.length ? 'What goes together' : 'Synthesize'}</h1>
    <div className="bl-list">
      {all.length === 0 && <p className="bl-none" data-testid="ins-none">{waiting || 'Nothing recorded links Body, Mind and Goals yet.'}</p>}
      <Chains list={ctx.chains} open={open} onOpen={id => setOpen(open === id ? null : id)} body={days(ctx)} />
      <Items parted list={items} more={more} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
    </div>
    {(items.length > (items[0]?.t ? 6 : 4) || before.length > 0 || ctx.others.length > 0) && <button type="button" className="lv-more" data-testid="ins-more" aria-expanded={more} onClick={onMore}>{more ? 'Show less' : 'More'}</button>}
    {more && <div className="bl-more"><Others list={ctx.others} /><Older list={before} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} /></div>}
    {all.length > 0 && <p className="you-quiet bl-foot">Tap one for the days behind it. These are things recorded together, not one causing the other.</p>}
  </section>
}
