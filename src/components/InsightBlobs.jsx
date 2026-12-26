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
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SPAN } from '../lib/organism.js'
import { MoodCloud } from '../lib/critters.jsx'
import { Around, aroundOf, DayRow, DayRows, Heart, PatternPic, Pic, Scene, factPic, itemsFor } from './InsightPictures.jsx'
import { Icon } from './IconPicker.jsx'
import { NO_PROGRESS } from '../lib/goalProgress.js'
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
      const h = Math.round(Math.max(330, Math.min(w * 1.32, floor - top - 40)))
      setSize(s => (s && s.w === w && s.h === h ? s : { w, h })) }
    measure()
    const o = new ResizeObserver(measure); o.observe(box.current); if (box.current.previousElementSibling) o.observe(box.current.previousElementSibling)
    window.addEventListener('resize', measure); document.fonts?.ready?.then(measure)
    return () => { o.disconnect(); window.removeEventListener('resize', measure) }
  }, [box, key])
  return size
}

// Your moods get the most room. Each space is one button to its own page.
export function BlobField({ org, scene, goalsKnown, waiting, onArea, onLinks, fitKey, corner = 0 }) {
  const box = useRef(null), size = useSpace(box, fitKey)
  const w = size?.w || 0, h = size?.h || 0, top = Math.round(h * .55), low = h - top, side = Math.round(w / 2 - 6)
  const days = (id) => org.areas.find(a => a.id === id)?.recorded
  const spot = (id, name, at) => { const items = itemsFor(id, scene, 6), none = !items.length, words = waiting ? '' : id === 'goals' && goalsKnown && days('goals') > 0 ? 'No progress logged this week' : days(id) ? 'Nothing to draw yet' : 'Nothing recorded'
    return <button type="button" className={`bl-hit ${id}`} data-testid={`lv-go-${id}`} data-days={days(id) ?? ''} onClick={() => onArea(id)} style={{ left: at.x, top: at.y, width: at.w, height: at.h }}
      aria-label={`${name}.${none ? (words ? ` ${words}.` : '') : ` ${items.map(x => (x.sub ? `${x.label} ${x.sub}` : x.label)).join(', ')}.`}`}>
      <b>{name}</b>
      {none ? <span className="pic-none">{id === 'mind' ? <span className="ghost"><MoodCloud v={3} size={120} /></span> : id === 'body' ? <Heart v={null} size={64} /> : <span className="pic-disc none" style={{ width: 62, height: 62 }}><Icon value="glyph:target" size={32} color="#7a9a90" /></span>}{words && <i>{words}</i>}</span>
        : <Scene items={items} w={at.w} h={at.h - at.head} most={at.most} clear={at.clear} animate={id === 'mind'} />}
    </button> }
  return <section className="bl-field" ref={box} data-testid="lv-map" aria-label="Mind, Body and Goals" style={{ minHeight: h || 300 }}>
    {size && <div className="bl-stage" style={{ width: w, height: h }}>
      {spot('mind', 'Mind', { x: 0, y: 0, w, h: top - 26, head: 0, most: 260, clear: { w: 84, h: 38, corner } })}
      {spot('body', 'Body', { x: 0, y: top + 12, w: side, h: low - 12, head: 34, most: 104, clear: { right: true, w: 38, h: 16 } })}
      {spot('goals', 'Goals', { x: w - side, y: top + 12, w: side, h: low - 12, head: 34, most: 116, clear: { w: 38, h: 16 } })}
      <button type="button" className="bl-hub" data-testid="lv-synth" onClick={onLinks} style={{ left: w / 2 - 41, top: top - 24 }} aria-label="Synthesize: what links Body, Mind and Goals"><span>Synthesize</span></button>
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
  const pic = !x.t && factPic(x, ctx.scene), side = pic?.kind === 'goal' ? 46 + 64 * Math.sqrt((pic.mins || 0) / Math.max(1, ...ctx.scene.goals.map(g => g.mins))) : 66
  if (x.t) return <div className={`pattern-card${open ? ' open' : ''}`}><button type="button" tabIndex={-1} aria-hidden="true" className="pattern-tap" onClick={onOpen}><PatternPic t={x.t} /></button><Theory t={x.t} fb={ctx.fb} mark={ctx.mark} table={ctx.table} open={open} onToggle={onOpen} /></div>
  return <div className={`tile${open ? ' open' : ''}`} data-testid="ins-item">
    <button type="button" className="lv-say" aria-expanded={open} onClick={onOpen}><span className="tile-art"><Pic it={pic} size={side} /></span><span>{few(x)}</span></button>
    {open && <div className="lv-finding-in"><p><b>{x.head}</b>{x.sub && ` ${x.sub}`}</p>
      {x.c && <><DayCells table={ctx.table} k={x.c.key} since={ctx.weekAgo} label={x.c.text} /><p className="you-quiet">{x.c.n} recorded days this week and {x.c.nBefore} before, {x.c.source}.</p></>}
      {x.part && <button type="button" className="lv-more" data-testid="ins-all" onClick={() => onPart(x.part)}>See all of it</button>}
      {x.mark && <Marks id={x.mark} fb={ctx.fb} mark={ctx.mark} />}</div>}
  </div>
}
function Items({ list, more, open, setOpen, onPart, ctx }) {
  return (more ? list : list.slice(0, list[0]?.t ? 3 : 4)).map(x => <Item key={x.id} x={x} ctx={ctx} onPart={onPart} open={open === x.id} onOpen={() => setOpen(open === x.id ? null : x.id)} />)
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
    <h1 tabIndex={-1}>{area.name}</h1>
    <div ref={box} style={{ minHeight: high }}>{w > 0 && found ? <Around key={picked.id} it={picked} found={found} w={w} effects={ctx.effects} onClose={() => setPicked(null)} foot={id => <Marks id={id} fb={ctx.fb} mark={ctx.mark} />} /> : w > 0 && pics.length > 0 && <Scene onPick={setPicked} items={pics} w={w} h={high} most={area.id === 'mind' ? 280 : 170} animate />}</div>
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

export function LinksPage({ waiting, items, before, more, onMore, onPart, ctx }) {
  const [open, setOpen] = useState(null)
  return <section className="bl-page links" data-testid="ins-links">
    <h1 tabIndex={-1}>{items.length ? 'What goes together' : 'Synthesize'}</h1>
    <div className="bl-list">
      {items.length === 0 && <p className="bl-none" data-testid="ins-none">{waiting || 'Nothing recorded links Body, Mind and Goals yet.'}</p>}
      <Items list={items} more={more} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} />
    </div>
    {(items.length > 3 || before.length > 0) && <button type="button" className="lv-more" data-testid="ins-more" aria-expanded={more} onClick={onMore}>{more ? 'Show less' : 'More'}</button>}
    {more && <div className="bl-more"><Older list={before} open={open} setOpen={setOpen} onPart={onPart} ctx={ctx} /></div>}
    {items.length > 0 && <p className="you-quiet bl-foot">Tap one for the days behind it. These are things recorded together, not one causing the other. A solid line showed up again on later days; a dashed one hasn’t been checked on them yet.</p>}
  </section>
}
