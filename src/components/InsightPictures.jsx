// The pictures on Insights, made of what Bloom already draws: your mood clouds,
// your symptoms' own icons, your goals' icons. Vivian (2026-12-25): "USE THE
// ICONS AND PICS AND INFO FROM THE APP", "use the VISUALS OF SIZE", and of
// predictions, "SHOW THE PIPELINE".
//
//   Scene       a space filled with pictures, each as big as how much was logged
//   Pic         one of them: a cloud, a battery, a heart, a symptom, a goal
//   DayRow      the last two weeks, a cloud or a battery for each day
//   DayRows     the same two weeks of everything else, bigger for more
//   Guesses     recorded days → tomorrow's range → how earlier guesses went
//   Around      what tends to come with one picture you tapped
//   PatternPic  one pattern: what you did → how the day went, with and without
//
// What to draw and how big comes from lib/scene.js.
import { useEffect, useId, useRef, useState } from 'react'
import { MoodCloud } from '../lib/critters.jsx'
import { moodMeta, ENERGY, emotionMeta } from '../lib/wellness.js'
import { rated } from '../lib/ratingWords.js'
import { shownIconFor } from '../lib/glyphs.jsx'
import { RULES } from '../lib/scientist.js'
import { GUESSES, pack, stageOf, twoLines } from '../lib/scene.js'
import { EffectIcon, Icon } from './IconPicker.jsx'

const ENERGY_INK = ['#A9B4C6', '#C9BB9C', '#EDBE6E', '#F0A550', '#EE8C3A'], step = (v) => Math.max(1, Math.min(5, Math.round(v)))
// Filled to your level. The small notch is where yours usually is.
export function Battery({ v, usual = null, size = 40 }) {
  const y = (n) => 88 - (Math.max(1, Math.min(5, n)) / 5) * 70, id = 'bt' + useId().replaceAll(':', '')
  return <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" data-level={v == null ? '' : step(v)}>
    <defs><clipPath id={id}><rect x="24" y="18" width="52" height="70" rx="13" /></clipPath></defs>
    <rect x="39" y="6" width="22" height="12" rx="5" fill="#8d88a6" />
    <g clipPath={`url(#${id})`}><rect x="24" y="18" width="52" height="70" fill="#fffdf9" />{v != null && <rect x="24" y={y(v)} width="52" height="80" fill={ENERGY_INK[step(v) - 1]} />}</g>
    <rect x="24" y="18" width="52" height="70" rx="13" fill="none" stroke="#8d88a6" strokeWidth="5" strokeDasharray={v == null ? '7 7' : undefined} />
    {usual != null && <path d={`M80 ${y(usual)}l10 -6v12z`} fill="#57507f" />}
  </svg>
}
const HEART = 'M50 88C22 68 10 53 10 35a21 21 0 0 1 40 -9a21 21 0 0 1 40 9c0 18 -12 33 -40 53z'
export function Heart({ v, usual = null, size = 40 }) {
  const y = (n) => 88 - (Math.max(1, Math.min(5, n)) / 5) * 76, id = 'ht' + useId().replaceAll(':', '')
  return <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" data-level={v == null ? '' : step(v)}>
    <defs><clipPath id={id}><path d={HEART} /></clipPath></defs>
    <g clipPath={`url(#${id})`}><rect width="100" height="100" fill="#fffdf9" />{v != null && <rect y={y(v)} width="100" height="100" fill="#EE9C8C" />}</g>
    <path d={HEART} fill="none" stroke="#c9776b" strokeWidth="5" strokeLinejoin="round" strokeDasharray={v == null ? '7 7' : undefined} />
    {usual != null && <path d={`M91 ${y(usual)}l9 -6v12z`} fill="#57507f" />}
  </svg>
}
const Disc = ({ size, color, children }) => <span className="pic-disc" style={{ width: size, height: size, '--c': color }}>{children}</span>

export function Pic({ it, size, animate = false }) {
  if (it.kind === 'mood') return <MoodCloud v={it.v} size={size} emotions={[]} animate={animate} />
  if (it.kind === 'feeling') return <MoodCloud v={it.v} size={size} emotions={[it.id]} />
  if (it.kind === 'energy') return <Battery v={it.v} usual={it.usual} size={size} />
  if (it.kind === 'health') return <Heart v={it.v} usual={it.usual} size={size} />
  if (it.kind === 'symptom') return <Disc size={size * .84} color={it.color}><EffectIcon icon={it.icon} size={size * .5} color={it.color} /></Disc>
  if (it.kind === 'goal') return <Disc size={size * .84} color="#5fa58d"><Icon value={it.icon || shownIconFor(it.name, null, null) || 'glyph:target'} size={size * .5} color="#2f7763" /></Disc>
  return <Disc size={size * .84} color={it.color || '#8b82b8'}><Icon value={'glyph:' + it.icon} size={size * .5} color={it.color || '#5c5490'} /></Disc>
}
const cap = (s) => s[0].toUpperCase() + s.slice(1), hm = (m) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m` }
const short = (s, n) => (s.length > n ? s.slice(0, n - 1).trim() + '…' : s)
export const energyWord = (v) => ENERGY[step(v) - 1].label
export const wordOf = (it) => it.kind === 'mood' ? moodMeta(it.v).label : it.kind === 'energy' ? energyWord(it.v) : it.kind === 'health' ? cap(rated(step(it.v), 'body')) : it.kind === 'goal' ? short(it.name, 16) : it.name

// What goes in each space. A cloud is as wide as its number of check-ins, so the
// one you logged most is plainly the biggest. A symptom's or a goal's area is its
// days or its time. Energy and how you felt are levels, so they keep one size.
// `most` is how many moods and feelings there is room to tell apart.
export function itemsFor(area, scene, most = 12) {
  if (area === 'mind') { const [top, ...rest] = scene.mind.moods; if (!top) return []
    const others = [...rest, ...scene.mind.feelings].sort((a, b) => b.n - a.n).slice(0, most - 1), big = Math.max(top.n, ...others.map(x => x.n))
    return [top, ...others].map((x, i) => ({ ...x, size: i ? Math.max(.17, .5 * x.n / big) : 1, wide: x.kind === 'mood' ? .8 : 1.12, tall: x.kind === 'mood' ? .66 : .74, label: wordOf(x) })) }
  if (area === 'body') { const top = Math.max(1, ...scene.body.symptoms.map(s => s.n)); return [...[scene.body.energy, scene.body.health].filter(Boolean).map(x => ({ ...x, size: .84, wide: 1.02, tall: .96, label: wordOf(x) })), ...scene.body.symptoms.map(x => ({ ...x, size: Math.sqrt(x.n / top), label: wordOf(x) }))] }
  const top = Math.max(1, ...scene.goals.map(g => g.mins)); return scene.goals.slice(0, 5).map(g => ({ ...g, size: Math.sqrt(Math.max(.1, g.mins / top)), label: wordOf(g), sub: g.mins ? hm(g.mins) : '' }))
}
// With `onPick` each picture is a button, for what goes with it.
export function Scene({ items, w, h, most, clear, animate = false, onPick }) {
  const Tag = onPick ? 'button' : 'span'
  return <span className="pic-scene" style={{ width: w, height: h }} data-testid="pic-scene">
    {pack(items, w, h, { most, clear, tap: onPick ? 44 : 0 }).map((it, i) => <Tag key={it.id} {...(onPick ? { type: 'button', onClick: () => onPick(it), 'aria-label': `${it.label}. See what goes with it` } : {})} className={`pic ${it.kind}`} data-kind={it.kind} data-id={it.id} data-n={it.n ?? it.mins ?? ''} data-s={Math.round(it.s)} style={{ left: it.x - it.w / 2, top: it.y - it.h / 2, width: it.w, height: it.h }}>
      <span className="pic-art" style={{ height: it.s * (it.tall || .84) }}><Pic it={it} size={it.s} animate={animate && i === 0} /></span>
      <i>{it.label}</i>{it.sub && <i className="sub">{it.sub}</i>}
    </Tag>)}
  </span>
}

// Two weeks, a picture a day. A day with nothing is a small dot, not a zero.
export function DayRow({ days, kind }) {
  return <div className="pic-days" role="img" data-testid={`days-${kind}`} aria-label={`The last ${days.length} days. ${days.filter(d => d.v != null).map(d => `${new Date(d.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })} ${rated(step(d.v), kind)}`).join(', ')}`}>
    {days.map(d => <span key={d.date}>{d.v == null ? <em /> : kind === 'mood' ? <MoodCloud v={step(d.v)} size={30} /> : <Battery v={d.v} size={26} />}<small>{new Date(d.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'narrow' })}</small></span>)}
  </div>
}

// A row for each kind of thing, with its own icon. A dot's area is the amount
// that day beside the most in the row; a day it was only logged has one size.
const INKS = { body: '#d98a7d', mind: '#8f84c4', goals: '#5fa58d' }
const amountOf = (r, v) => (r.amount === 'mins' ? hm(v) : r.amount === 'count' ? `${v}` : '')
export function DayRows({ rows, area, onPart, more, letters = false }) {
  const list = more ? rows : rows.slice(0, 5)
  return list.length > 0 && <div className="day-rows" data-testid={`rows-${area}`} style={{ '--ink': INKS[area] }}>
    {list.map(r => { const got = r.days.filter(d => d.v > 0), top = Math.max(...got.map(d => d.v)), Tag = r.part ? 'button' : 'div'
      return <Tag key={r.id} type={r.part ? 'button' : undefined} className="day-line" data-testid="day-line" data-row={r.id} onClick={r.part ? () => onPart(r.part) : undefined} aria-label={r.part ? `${r.name}, recorded on ${got.length} of the last ${r.days.length} days${r.amount ? `, ${amountOf(r, Math.min(...got.map(d => d.v)))} to ${amountOf(r, top)}` : ''}. Open all of it` : undefined}>
        <span className="day-name">{r.fx ? <EffectIcon icon={r.fx} size={18} color={r.color} /> : <Icon value={'glyph:' + r.icon} size={18} color="var(--ink)" />}<b>{r.name}</b></span>
        <span className="day-dots" aria-hidden="true">{r.days.map(d => <span key={d.date}>{d.v > 0 ? <i style={{ width: `${Math.round(100 * (r.amount ? Math.max(.3, Math.sqrt(d.v / top)) : .72))}%`, background: r.color }} /> : <em />}</span>)}</span>
      </Tag> })}
    {letters && <div className="day-line letters" aria-hidden="true"><span className="day-dots">{list[0].days.map(d => <small key={d.date}>{new Date(d.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'narrow' })}</small>)}</span></div>}
  </div>
}

// ── The guesses ───────────────────────────────────────────────
const clock = (m) => { const t = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440, h = Math.floor(t / 60); return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')}` }
const ICON = { wake: 'alarm', phone: 'phone', arrive: 'briefcase' }, INK = { mood: '#a08bd0', wake: '#e0a040', phone: '#6fa3c8', arrive: '#5fa58d' }
const said = (g) => { if (g.kind === 'mood') { const a = moodMeta(step(g.lo)).label, b = moodMeta(step(g.hi)).label; return a === b ? [a] : [a, 'to ' + b.toLowerCase()] } return g.kind === 'phone' ? [hm(Math.max(0, g.lo)), 'to ' + hm(g.hi)] : [clock(g.lo), 'to ' + clock(g.hi)] }
function Flow({ g }) {
  const W = 190, H = 62, x1 = 138, vals = [...g.days.map(d => d.v), g.lo, g.hi], lo = g.kind === 'mood' ? 1 : Math.min(...vals), hi = g.kind === 'mood' ? 5 : Math.max(...vals), y = (v) => 50 - ((v - lo) / (hi - lo || 1)) * 38
  const x = (i) => (g.days.length < 2 ? x1 - 22 : 10 + i * (x1 - 32) / (g.days.length - 1)), last = g.days.at(-1), mid = (g.lo + g.hi) / 2, ink = INK[g.kind]
  return <svg viewBox={`0 0 ${W} ${H}`} className="flow" aria-hidden="true" style={{ '--ink': ink }}>
    {last && <path className="flow-fan" d={`M${x(g.days.length - 1)} ${y(last.v)}C${x1} ${y(last.v)} ${x1 - 4} ${y(g.hi)} ${x1 + 18} ${y(g.hi)}H${W - 4}V${y(g.lo)}H${x1 + 18}C${x1 - 4} ${y(g.lo)} ${x1} ${y(last.v)} ${x(g.days.length - 1)} ${y(last.v)}Z`} />}
    <path className="flow-line" d={g.days.map((d, i) => `${i ? 'L' : 'M'}${x(i)} ${y(d.v)}`).join('')} />
    {g.days.map((d, i) => g.kind === 'mood' ? <g key={d.date} transform={`translate(${x(i) - 13} ${y(d.v) - 14})`}><MoodCloud v={step(d.v)} size={26} /></g> : <circle key={d.date} cx={x(i)} cy={y(d.v)} r="4" className="flow-dot" />)}
    {g.kind === 'mood' ? <g transform={`translate(${W - 44} ${y(mid) - 24})`}><MoodCloud v={step(mid)} size={42} /></g> : <g transform={`translate(${W - 32} ${y(mid) - 9})`}><Icon value={'glyph:' + ICON[g.kind]} size={18} color="#3f3a5c" /></g>}
  </svg>
}
export function Guesses({ rows }) {
  const [open, setOpen] = useState(null)
  return <section className="guesses" data-testid="guesses" aria-label="What Bloom expects tomorrow">
    {rows.length ? <div className="guess-head" aria-hidden="true"><span>Recorded</span><b>Tomorrow</b><span>Earlier predictions</span></div> : <div className="guess-head"><b style={{ margin: 0 }}>Tomorrow</b></div>}
    {rows.length === 0 && <p className="you-quiet" data-testid="guess-none">There aren’t enough days recorded to guess from yet.</p>}
    {rows.map(g => <div key={g.kind} className="guess" data-testid="guess" data-kind={g.kind}>
      <button type="button" aria-expanded={open === g.kind} onClick={() => setOpen(open === g.kind ? null : g.kind)} aria-label={`${g.name}. ${g.p.text} ${g.tried.length ? `Earlier predictions: ${g.tried.map(t => (t.hit ? 'within range' : 'outside range')).join(', ')}.` : 'No earlier prediction checked yet.'}`}>
        <small>{g.name}</small><Flow g={g} />
        <strong>{said(g).map(l => <span key={l}>{l}</span>)}</strong>
        <span className="tried">{g.tried.length ? g.tried.map(t => <i key={t.date} className={t.hit ? 'hit' : 'miss'} />) : <em>new</em>}</span>
      </button>
      {open === g.kind && <p data-testid="study-prediction">{g.p.text} <span className="you-quiet">{g.p.basis}</span></p>}
    </div>)}
    {rows.some(g => g.tried.length) && <p className="guess-key" aria-hidden="true"><i className="hit" /> Within range <i className="miss" /> Outside range</p>}
  </section>
}

// ── A pattern ─────────────────────────────────────────────────
const DRIVE = { bed: 'moon', quiet: 'bed', wake: 'alarm', phone: 'phone', video: 'tv', work: 'briefcase', done: 'check', moved: 'run', people: 'chat', wrote: 'pencil', dose: 'capsule', 'did:learning': 'book', 'did:making': 'palette', 'did:achieve': 'trophy', 'did:helping': 'heart' }
const iconOf = (k) => DRIVE[k] || (String(k).startsWith('meal:') ? 'utensils' : String(k).startsWith('genre:') ? 'headphones' : 'sparkle')
function Side({ k, v, big }) {
  if (k === 'mood') return <MoodCloud v={step(v)} size={big ? 74 : 52} />
  if (k === 'energy') return <Battery v={v} size={big ? 62 : 48} />
  if (k === 'body') return <Heart v={v} size={big ? 62 : 48} />
  if (String(k).startsWith('feel:')) { const id = k.slice(5); return emotionMeta(id) ? <MoodCloud v={3} emotions={[id]} size={big ? 74 : 44} /> : <Pic it={{ icon: 'sparkle' }} size={big ? 62 : 40} /> }
  return <Pic it={{ icon: iconOf(k) }} size={big ? 66 : 40} />
}
// What you did on the left; on the right the day with it, and under that the
// day without. The bigger one is only the higher of the two.
export function PatternPic({ t, icon }) {
  const g = t.check && t.verdict ? t.check : t, st = stageOf(t, RULES.testSide), what = t.driver === 'mood' ? <MoodCloud v={4} size={64} /> : t.driver === 'energy' ? <Battery v={4.5} size={56} /> : <Pic it={{ icon: icon || iconOf(t.driver), color: '#6a5fa0' }} size={64} />
  return <span className="pattern" data-testid="pattern-pic" data-stage={st.at} aria-hidden="true">
    <span className="pattern-row"><span className="pattern-in">{what}</span>
      <svg viewBox="0 0 60 90" preserveAspectRatio="none" className={t.verdict === 'held' ? '' : 'early'}><path d="M2 45C30 45 28 24 56 24" strokeWidth="6" vectorEffect="non-scaling-stroke" /><path d="M2 45C30 45 28 70 56 70" strokeWidth="2.5" opacity=".5" vectorEffect="non-scaling-stroke" /></svg>
      <span className="pattern-out"><span><Side k={t.outcome} v={g.with} big={g.with >= g.without} /><i>with it</i></span><span className="off"><Side k={t.outcome} v={g.without} big={g.without > g.with} /><i>without</i></span></span></span>
    {!t.past && t.verdict !== 'dropped' && <span className="stage"><i className="on">Noticed</i><u><b style={{ width: `${Math.round((st.at === 2 ? 1 : st.part) * 100)}%` }} /></u><i className={st.at >= 1 ? 'on' : ''}>Checking new days</i><u><b style={{ width: st.at === 2 ? '100%' : 0 }} /></u><i className={st.at === 2 ? 'on' : ''}>Held up</i></span>}
  </span>
}

// ── What goes with one thing ──────────────────────────────────
// The thing you tapped in the middle. Above and below it, what came with more
// and with less of it: bigger for a bigger difference that chance rarely gives,
// faded for one that could well be chance (lib/around.js).
const SIDES = { mood: ['Better mood with', 'Lower mood with'], energy: ['More energy with', 'Less energy with'], body: ['Felt physically better with', 'Felt physically worse with'] }
export const aroundOf = (it) => (it.kind === 'mood' ? 'mood' : it.kind === 'energy' ? 'energy' : it.kind === 'health' ? 'body' : it.kind === 'feeling' ? 'feel:' + it.id : it.kind === 'symptom' ? 'sym:' + it.id : null)
const STAGE = { held: 'This held up on later days.', checking: 'Bloom is checking this on new days.', seen: 'Bloom hasn’t checked this on new days yet.', loose: 'This could still be chance.' }
export function Around({ it, found, w, effects, onClose, foot }) {
  const [open, setOpen] = useState(null), box = useRef(null), names = SIDES[aroundOf(it)] || ['More often with', 'Less often with']
  useEffect(() => { box.current?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: 'nearest' }) }, [])
  const sides = [[names[0], found.more, 'more'], [names[1], found.less, 'less']]
  if (it.kind === 'mood' && it.v <= 2) sides.reverse()      // a low mood: what comes with low ones first
  const art = (f) => { const s = f.driver.startsWith('sym:') && effects.find(e => e.id === f.driver.slice(4)); return s ? { kind: 'symptom', icon: s.icon || 'pulse', color: s.color || '#B5838D' } : f.driver === 'mood' ? { kind: 'mood', v: 4 } : f.driver === 'energy' ? { kind: 'energy', v: 4.5 } : { icon: iconOf(f.driver), color: '#6a5fa0' } }
  const side = ([title, list, id]) => { if (!list.length) return null
    const tall = list.some(f => twoLines(f.name).includes('\n')), h = list.length > 3 ? (tall ? 250 : 200) : tall ? (list.length > 2 ? 220 : 164) : list.length > 1 ? 136 : 124, top = Math.max(...list.map(f => f.size)), placed = pack(list.map(f => ({ ...f, size: Math.sqrt(f.size), label: twoLines(f.name), sub: f.lag ? 'previous day' : 'same day', tall: f.driver === 'energy' ? 1 : .84 })), w, h, { most: 104 * Math.sqrt(top), least: 36, gap: 8, tap: 44 })
    return <div key={id} className={`around-side ${id}`} data-testid={`around-${id}`}><h3>{title}</h3>
      <div className="pic-scene" style={{ width: w, height: h }}>{placed.map(f => <button key={f.id} type="button" className={`pic ${f.stage}`} data-testid="around-one" data-driver={f.driver} data-size={f.size.toFixed(2)} data-s={Math.round(f.s)} aria-expanded={open === f.id} aria-label={`${f.name}, ${f.sub}. ${f.head} ${STAGE[f.stage]}`} onClick={() => setOpen(open === f.id ? null : f.id)} style={{ left: f.x - f.w / 2, top: f.y - f.h / 2, width: f.w, height: f.h }}>
        <span className="pic-art" style={{ height: f.s * f.tall }}><Pic it={art(f)} size={f.s} /></span><i>{f.label}</i><i className="sub">{f.sub}</i></button>)}</div>
      {list.filter(f => f.id === open).map(f => <div key={f.id} className="around-say" data-testid="around-say"><p><b>{f.head}</b> {f.text}</p><p className="you-quiet">{STAGE[f.stage]} From {f.nWith} days with it and {f.nWithout} without.</p>{foot(f.id)}</div>)}
    </div> }
  const none = !found.more.length && !found.less.length
  return <section className="around" ref={box} tabIndex={-1} data-testid="around" aria-label={`What goes with ${wordOf(it)}`}>
    {side(sides[0])}
    <button type="button" className="around-mid" data-testid="around-close" onClick={onClose} aria-label={`${wordOf(it)}. Back to all of them`}><Pic it={it} size={it.kind === 'mood' ? 96 : 74} /><b>{wordOf(it)}</b><span className="shut" aria-hidden="true">✕</span></button>
    {side(sides[1])}
    {none ? <p className="you-quiet pic-note" data-testid="around-none">{found.compared ? 'No clear pattern yet.' : 'Not enough comparable days yet.'}</p>
      : <p className="you-quiet pic-note">Larger icons show stronger associations. Faded links are less certain. A link doesn’t establish a cause.</p>}
  </section>
}

// The picture for one thing on a page.
export function factPic(x, scene) {
  const id = x.id, fx = id.startsWith('fx:') && scene.body.symptoms.find(s => 'fx:' + s.id === id)
  if (fx) return fx
  if (/^(avg|change):mood$/.test(id)) return scene.mind.moods[0] || { icon: 'cloud' }
  if (/^(avg|change):energy$/.test(id)) return scene.body.energy || { icon: 'battery' }
  if (id === 'avg:body') return scene.body.health || { icon: 'heart' }
  if (id === 'felt') return scene.mind.feelings[0] || { icon: 'heart' }
  if (/^(goal|kept):/.test(id)) return scene.goals.find(g => g.id === id) || { kind: 'goal', name: x.glance?.name || '' }
  const icon = id.startsWith('meal:') ? 'utensils' : id.startsWith('said:') || id === 'gap' ? 'pencil' : id.startsWith('change:') ? iconOf(id.slice(7)) : { sleep: 'moon', moved: 'run', dose: 'capsule', app: 'phone', song: 'headphones', work: 'briefcase', places: 'pin' }[id] || (id.startsWith('fx:') ? 'pulse' : 'sparkle')
  return { icon }
}
export { GUESSES }
