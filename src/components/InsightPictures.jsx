// The pictures on Insights, made of what Bloom already draws: your mood clouds,
// your symptoms' own icons, your goals' icons. Vivian (2026-12-25): "USE THE
// ICONS AND PICS AND INFO FROM THE APP", "use the VISUALS OF SIZE", and of
// predictions, "SHOW THE PIPELINE".
//
//   Scene       a space filled with pictures, each as big as how much was logged
//   Pic         one of them: a cloud, a battery, a heart, a symptom, a goal
//   DayRow      the last two weeks, a cloud or a battery for each day, and what
//               was recorded on the one you tap
//   Guesses     recorded days → tomorrow's range → how earlier guesses went
//   Around      what tends to come with one picture you tapped
//   Patterns    each thing patterns start from, and what tends to come with it
//
// What to draw and how big comes from lib/scene.js.
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import { MoodCloud } from '../lib/critters.jsx'
import { moodMeta, ENERGY, emotionMeta, isNeutral, weatherOf } from '../lib/wellness.js'
import { rated } from '../lib/ratingWords.js'
import { shownIconFor } from '../lib/glyphs.jsx'
import { cellPath, hugPath } from '../lib/blob.js'
import { whyOf } from '../lib/why.js'
import { wroteOn } from '../lib/dayThings.js'
import { nameOf, titleOf } from '../lib/around.js'
import { inputLabel, inputOf } from '../lib/dayInputs.js'
import { GUESSES, inRows, pack, twoLines } from '../lib/scene.js'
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

// A feeling's own face: regret doesn't smile, whatever the rest of that day was.
const faceOf = (it) => { const w = weatherOf([it.id])[0]; return w === 'glimmer' ? Math.max(it.v, 4) : w ? Math.min(it.v, 2) : it.v }
// A shape filled with the colours of what is in it, each strongest where that
// thing sits and running into the next (Vivian, 2026-12-26: "Gradients of the
// colors of the stuff inside").   spots: [{ x, y, r, color }]
export function Living({ d, w, h, spots = [], className = '', style, stretch = false, soft = .8 }) {
  const id = 'lv' + useId().replaceAll(':', '')
  return <svg className={className} style={style} aria-hidden="true" {...(stretch ? { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none' } : { width: w, height: h })}>
    <defs><clipPath id={id}><path d={d} /></clipPath><radialGradient id={`${id}-h`}><stop offset="0" stopColor="#fffdf9" stopOpacity=".85" /><stop offset=".6" stopColor="#fffdf9" stopOpacity=".5" /><stop offset="1" stopColor="#fffdf9" stopOpacity="0" /></radialGradient>{spots.map((s, i) => <radialGradient key={i} id={`${id}-${i}`}><stop offset="0" stopColor={s.color} stopOpacity={soft} /><stop offset=".45" stopColor={s.color} stopOpacity={soft * .62} /><stop offset="1" stopColor={s.color} stopOpacity="0" /></radialGradient>)}</defs>
    <path className="ground" d={d} />
    <g clipPath={`url(#${id})`}>{spots.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={`url(#${id}-${i})`} />)}
      {spots.map((s, i) => s.halo && <circle key={'h' + i} cx={s.x} cy={s.y} r={s.halo} fill={`url(#${id}-h)`} />)}</g>
    <path className="edge" d={d} fill="none" />
  </svg>
}
const MANY = ['#7CCBB2', '#8FC1EE', '#EBC97A', '#D9A5E0', '#F2A58E']
export const colorOf = (it, i = 0) => it.kind === 'mood' ? moodMeta(it.v).color : it.kind === 'feeling' ? emotionMeta(it.id)?.color || '#C9B8E8' : it.kind === 'energy' ? '#F4C26B' : it.kind === 'health' ? '#F29C93' : it.kind === 'goal' ? MANY[i % MANY.length] : it.kind === 'symptom' ? `color-mix(in srgb, ${it.color} 55%, #ffd9cf)` : it.color || '#B7A6E6'
export function Pic({ it, size, animate = false }) {
  if (it.ghost) return <span className="ghost"><MoodCloud v={it.v} size={size} emotions={[]} /></span>
  if (it.kind === 'mood') return <MoodCloud v={it.v} size={size} emotions={[]} animate={animate} />
  if (it.kind === 'feeling') return <MoodCloud v={faceOf(it)} size={size} emotions={[it.id]} />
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
    const of = [top, ...others].map((x, i) => ({ ...x, size: i ? Math.max(.17, .5 * x.n / big) : 1, wide: x.kind === 'mood' ? .8 : 1.12, tall: x.kind === 'mood' ? .66 : weatherOf([x.id]).some(k => k === 'rain' || k === 'storm') ? .94 : .74, label: wordOf(x) }))
    return [...of.filter(x => x.kind === 'mood').sort((a, b) => a.v - b.v), ...of.filter(x => x.kind !== 'mood').sort((a, b) => a.v - b.v || b.n - a.n)] }
  if (area === 'body') { const top = Math.max(1, ...scene.body.symptoms.map(s => s.n)); return [...[scene.body.energy, scene.body.health].filter(Boolean).map(x => ({ ...x, size: .84, wide: 1.02, tall: .96, label: wordOf(x) })), ...scene.body.symptoms.map(x => ({ ...x, size: Math.sqrt(x.n / top), label: wordOf(x) }))] }
  const top = Math.max(1, ...scene.goals.map(g => g.mins)); return scene.goals.slice(0, 5).map(g => ({ ...g, size: Math.sqrt(Math.max(.1, g.mins / top)), label: wordOf(g), sub: g.mins ? hm(g.mins) : '' }))
}
// With `onPick` each picture is a button, for what goes with it.
// `body` is the space round it, { w, h, x, y }: the area's own shape grows round
// everything in it.
export function Scene({ items, w, h, most, animate = false, onPick, body }) {
  // Like with like: your moods from rough to great, then your feelings; how you
  // are, then your symptoms.
  const Tag = onPick ? 'button' : 'span', first = (it) => ['mood', 'energy', 'health', 'goal'].includes(it.kind), big = Math.max(...items.map(x => x.size))
  const { placed } = inRows([{ items: items.filter(first), one: items.some(x => x.kind === 'mood'), keep: items.some(x => ['energy', 'health'].includes(x.kind)) }, { items: items.filter(x => !first(x)) }], w, h, { most, tap: onPick ? 44 : 0, floor: items.some(x => x.kind === 'mood') ? 70 : 38 })
  const cells = (l) => l.flatMap(it => { const r = Math.min(it.w, it.h) / 2, dx = Math.max(0, it.w / 2 - r), dy = Math.max(0, it.h / 2 - r); return [{ x: it.x - dx, y: it.y - dy, r }, { x: it.x + dx, y: it.y + dy, r }] })
  const second = placed.filter(it => !first(it)), off = body && { x: body.x, y: body.y }
  return <span className="pic-scene" style={{ width: w, height: h }} data-testid="pic-scene">
    {body && <Living className="bl-shape" style={{ left: -off.x, top: -off.y }} w={body.w} h={body.h} d={hugPath(cells(placed).map(c => ({ ...c, x: c.x + off.x, y: c.y + off.y })), { w: body.w, h: body.h, pad: second.length ? 22 : 18, seed: body.seed })}
      spots={placed.map((it, i) => ({ x: it.x + off.x, y: it.y + off.y, r: Math.max(it.w, it.h) * .7 + 44, color: colorOf(it, i), halo: first(it) && it.s * .72 }))} />}
    {second.length > 0 && <Living className="pic-band" w={w} h={h} d={hugPath(cells(second), { pad: 9, seed: 3 })} spots={second.map((it, i) => ({ x: it.x, y: it.y, r: Math.max(it.w, it.h) * .7 + 30, color: colorOf(it, i), halo: it.s * .8 }))} soft={.55} />}
    {placed.map(it => <Tag key={it.id} {...(onPick ? { type: 'button', onClick: () => onPick(it), 'aria-label': `${it.label}. See what goes with it` } : {})} className={`pic ${it.kind}`} data-kind={it.kind} data-id={it.id} data-n={it.n ?? it.mins ?? ''} data-s={Math.round(it.s)} style={{ left: it.x - it.w / 2, top: it.y - it.h / 2, width: it.w, height: it.h }}>
      <span className="pic-art" style={{ height: it.s * (it.tall || .84) }}><Pic it={it} size={it.s} animate={animate && it.size === big} /></span>
      <i>{it.label}</i>{it.sub && <i className="sub">{it.sub}</i>}
    </Tag>)}
  </span>
}

// Two weeks, a picture a day. A day you didn't log is worked out from the rest
// when there's enough to go on (lib/filled.js), and drawn faded with a dashed
// edge so it's never taken for one you logged. Tap a day for what was recorded,
// what a worked-out one rests on, and to say how it was.
const longDay = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }), shortDay = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const Level = ({ v, kind, size }) => (kind === 'mood' ? <MoodCloud v={step(v)} size={size} /> : <Battery v={v} size={size * .86} />)
const hours = (m) => (m < 60 ? `${Math.round(m)} minutes` : `${Math.round(m / 30) / 2} hour${Math.round(m / 30) === 2 ? '' : 's'}`)
const because = (c, kind) => (c.kind === 'like' ? `It looked most like ${c.days.map(d => `${shortDay(d.date)}, which you logged as ${rated(d.v, kind)}`).join(', and ')}.` : `You logged ${c.days.map(d => `${rated(d.v, kind)} on ${shortDay(d.date)}`).join(' and ')}.`)
export function DayRow({ days, kind, story, onSay, onJournal }) {
  const [open, setOpen] = useState(null), d = days.find(x => x.date === open), s = d && story(open), v = d && (d.v ?? d.fill?.v), Name = kind === 'mood' ? 'mood' : 'energy'
  return <>
    <div className="pic-days" role="group" data-testid={`days-${kind}`} aria-label={`The last ${days.length} days`}>
      {days.map(x => <button type="button" key={x.date} data-date={x.date} className={x.v == null && x.fill ? 'filled' : undefined} aria-expanded={open === x.date} onClick={() => setOpen(open === x.date ? null : x.date)}
        aria-label={`${longDay(x.date)}: ${x.v != null ? rated(x.v, kind) : x.fill ? `my estimate, ${rated(x.fill.v, kind)}` : `no ${kind} recorded`}`}>
        {x.v == null && !x.fill ? <em /> : <span><Level v={x.v ?? x.fill.v} kind={kind} size={30} /></span>}<small>{new Date(x.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'narrow' })}</small></button>)}
    </div>
    {d && <div className="day-open" data-testid="day-open" style={{ '--k': v == null ? '#cfc8e6' : kind === 'mood' ? moodMeta(step(v)).color : ENERGY_INK[step(v) - 1] }}>
      <b>{longDay(open)}</b>
      <p>{d.v != null ? `You felt ${rated(d.v, kind)}.` : d.fill ? `My estimate: ${rated(d.fill.v, kind)}. No ${Name} check-in.` : `No ${Name} recorded.`}</p>
      {d.v == null && d.fill?.clues.map(c => (c.kind === 'words' ? <p key={c.kind} className="day-quote">“{c.text}” <small>{c.date === open ? 'that day' : shortDay(c.date)}</small></p> : <p key={c.kind}>{because(c, kind)}</p>))}
      <div className="day-had">
        {s.felt.map(f => <span key={f.id}><EffectIcon icon={f.icon || 'pulse'} size={18} color={f.color} />{f.name}</span>)}
        {s.people.length > 0 && <span><Icon value="glyph:personAdd" size={18} color="#6d63a3" />{s.people.join(', ')}</span>}
        {s.did.map(x => <span key={x}>{x}</span>)}{s.more > 0 && <span>and {s.more} more</span>}
        {s.phone && <span><Icon value="glyph:phone" size={18} color="#6d63a3" />{hours(s.phone.mins)}, {s.phone.way} than usual</span>}
      </div>
      {s.wrote.filter(w => !d.fill?.clues.some(c => c.text && w.text.includes(c.text.replace(/…$/, '')))).map(w => (w.journal ? <button type="button" key={w.text} className="day-quote" data-testid="day-journal" onClick={onJournal}>“{w.text}” <small>Open journal</small></button> : <p key={w.text} className="day-quote">“{w.text}”</p>))}
      {d.v == null && open < days.at(-1).date && <div className="day-say" role="group" aria-label={`Log your ${Name} for ${longDay(open)}`}>{(kind === 'mood' ? [1, 2, 3, 4, 5].map(n => moodMeta(n)) : ENERGY).map(m => <button type="button" key={m.v} data-v={m.v} className={v != null && step(v) === m.v ? 'likely' : undefined} onClick={() => onSay(open, m.v)}><Level v={m.v} kind={kind} size={34} />{m.label}</button>)}</div>}
    </div>}
  </>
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
const DRIVE = { bed: 'moon', quiet: 'bed', wake: 'alarm', phone: 'phone', video: 'tv', ai: 'robot', sore: 'thermometer', well: 'heart', away: 'pin', planned: 'calendar', songs: 'headphones', slip: 'swap', sliprow: 'calendar', sun: 'sun', warm: 'thermometer', wet: 'umbrella', work: 'briefcase', done: 'check', moved: 'run', people: 'chat', wrote: 'pencil', dose: 'capsule', 'did:learning': 'book', 'did:making': 'palette', 'did:achieve': 'trophy', 'did:helping': 'heart' }
// The columns in lib/dayInputs.js, by family: music, meals, Focus, moving, study.
const INPUT_ICON = { stars: 'headphones', 'tune:': 'headphones', 'tag:': 'headphones', 'phase:': 'calendar', over: 'check', focus: 'check', pauses: 'check', bloom: 'sparkle', kcal: 'utensils', caffeine: 'utensils', sugar: 'utensils', spent: 'sparkle', off: 'briefcase', remote: 'briefcase', onway: 'run', walk: 'run', studied: 'book', moon: 'moon', 'level:': 'sparkle' }
const iconOf = (k) => DRIVE[k] || INPUT_ICON[inputOf(k)?.key] || (String(k).startsWith('meal:') ? 'utensils' : String(k).startsWith('genre:') ? 'headphones' : String(k).startsWith('task:') ? 'check' : String(k).startsWith('said:') ? 'pencil' : String(k).startsWith('med:') ? 'capsule' : 'sparkle')
// What a pattern starts from, as a picture: a task has the icon it has everywhere.
const causeOf = (k, look) => look ? look : k === 'mood' ? { kind: 'mood', v: 4 } : k === 'energy' ? { kind: 'energy', v: 4.5 } : /^(task|goal|since|before|wait|after|on):/.test(k) ? { kind: 'goal', name: k.replace(/^\w+:/, '') } : k.startsWith('with:') || k === 'people' ? { icon: 'chat', color: '#6a5fa0' } : k.startsWith('at:') ? { icon: 'map-pin', color: '#6a5fa0' } : { icon: iconOf(k), color: '#6a5fa0' }
const HIGH = { mood: ['Better mood', 'Lower mood'], energy: ['More energy', 'Less energy'], body: ['Felt physically better', 'Felt physically worse'], phone: ['More time on phone', 'Less time on phone'], done: ['More finished or logged', 'Less finished or logged'], slip: ['More skipped or moved', 'Fewer skipped or moved'], sore: ['More physical symptoms', 'Fewer physical symptoms'], well: ['More good conditions', 'Fewer good conditions'], quiet: ['Phone quiet for longer', 'Phone quiet for less time'], bed: ['On your phone later', 'Off your phone earlier'], moved: ['More exercise', 'Less exercise'], away: ['Out for longer', 'Home more'], video: ['More video', 'Less video'], ai: ['More Claude or ChatGPT', 'Less Claude or ChatGPT'], songs: ['More music', 'Less music'] }
const LIKE = { mood: 'mind', phone: 'mind', energy: 'body', body: 'body', done: 'goals', slip: 'goals', sore: 'body', well: 'body', quiet: 'body', bed: 'body', moved: 'body' }
const outOf = (t) => { const g = t.check && t.verdict ? t.check : t, up = g.with >= g.without, k = String(t.outcome), name = /^(feel|sym):/.test(k) ? (emotionMeta(k.slice(5))?.name || t.outcomeName || 'that').toLowerCase() : k.replace('genre:', '')
  const own = inputOf(k), ownLabel = own?.out ? inputLabel(k, t.outcomeName, up) : null
  return { up, area: own?.area || LIKE[k] || (k.startsWith('sym:') ? 'body' : /^(goal|task):/.test(k) ? 'goals' : 'mind'), label: ownLabel || (k.startsWith('task:') ? `${k.slice(5)} ${up ? 'more' : 'less'} often` : k.startsWith('goal:') ? `${up ? 'More' : 'Less'} progress on ${k.slice(5)}` : HIGH[k]?.[up ? 0 : 1] || `${up ? 'More' : 'Less'} ${name}`),
    it: t.outLook ? t.outLook : k === 'mood' ? { kind: 'mood', v: step(g.with) } : k === 'energy' ? { kind: 'energy', v: g.with } : k === 'body' ? { kind: 'health', v: g.with } : k.startsWith('feel:') && emotionMeta(k.slice(5)) ? { kind: 'feeling', id: k.slice(5), v: 3 } : /^(goal|task):/.test(k) ? { kind: 'goal', name: k.slice(5) } : k.startsWith('on:') ? { kind: 'goal', name: k.slice(3) } : { icon: iconOf(k), color: '#6a5fa0' } } }
// What might explain it: the likeliest first, or that nothing recorded does.
export function Why({ t, table, today, texts }) {
  const said = useMemo(() => wroteOn(t, texts), [t, texts])
  const list = useMemo(() => whyOf(t, table, { today }), [t, table, today])
  return <div className="why" data-testid="why">{said.length > 0 && <><strong>{/^(said|with):/.test(t.driver) ? 'What you wrote' : 'What you wrote those days'}</strong>{said.map(q => <blockquote key={q.date} data-testid="why-quote">{q.text}<cite>{new Date(q.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</cite></blockquote>)}</>}<strong>What else was going on</strong>{list.length ? list.map(x => <p key={x.kind} data-why={x.kind}>{x.text}</p>) : <p>Nothing else recorded explains it yet.</p>}</div>
}
// The same on the card itself, as a picture: what else may be behind it.
function Maybe({ t, table, today }) {
  const x = useMemo(() => whyOf(t, table, { today }).find(y => y.kind !== 'still'), [t, table, today]); if (!x) return null
  // A quiet line under the picture, never a box of its own: the word, the small picture, and the name as she'd know it. The open card says the rest.
  const who = x.kind === 'first' ? null : titleOf(x.driver, table.names?.[x.driver])
  return <span className="pattern-maybe" data-testid="pattern-maybe" aria-hidden="true">{x.kind === 'first' ? <>maybe already so {t.lag ? 'that day' : 'the day before'}</> : <>maybe <Pic it={causeOf(x.driver, table.looks?.[x.driver])} size={20} /> <span>{short(who.name || nameOf({ key: x.driver, name: table.names?.[x.driver] }), 30)}</span></>}</span>
}
// The patterns, one card for each thing they start from, with everything that
// tends to come with it side by side: its picture as it is then, and an arrow
// for more or less of it. Each has the colour of Mind, Body or Goals.
// A shape stretched over whatever it is behind.
export const Cell = ({ d, className = '' }) => <svg className={`cell ${className}`} aria-hidden="true" viewBox="0 0 200 200" preserveAspectRatio="none"><path d={d} /></svg>
// Where the body of one reaches: its cause on top, and an arm to each thing under it.
const ARMS = { 1: [{ x: 96, y: 62, r: 68 }, { x: 104, y: 124, r: 98 }], 2: [{ x: 100, y: 40, r: 38 }, { x: 52, y: 128, r: 54 }, { x: 148, y: 132, r: 54 }], 3: [{ x: 100, y: 34, r: 34 }, { x: 54, y: 84, r: 48 }, { x: 146, y: 88, r: 48 }, { x: 100, y: 152, r: 46 }] }
// Each kind of cause has a colour of its own.
const fromColor = (k) => { const c = causeOf(k), kind = String(k).split(':')[0]; return c.kind === 'mood' || c.kind === 'energy' ? colorOf(c) : { said: '#B9A3EC', with: '#F3A6C0', people: '#F3A6C0', at: '#8FC1EE', goal: '#7CCBB2', since: '#A9C6BC', before: '#EBC97A', wait: '#B7C2E8', after: '#F2A58E', task: '#8AD0C4', med: '#F2A58E', meal: '#EBC97A', genre: '#D9A5E0', on: '#7CCBB2', tune: '#D9A5E0', tag: '#D9A5E0', phase: '#B9A3EC' }[kind] || '#A9B4EE' }
// A year of it, a month at a time: a filled one is a month it went this way, a
// ring one it didn't, a dot one with too few days. And the days around it, from
// the day before to three days after, bigger where the difference is bigger.
export function Over({ t }) {
  const known = (t.months || []).filter(m => m.way != null), when = ['day before', 'same day', 'next day', '2 days', '3 days'], c = colorOf(outOf(t).it), name = (m) => new Date(m.to + 'T12:00:00').toLocaleDateString('en-US', { month: 'short' })
  return <div className="over" data-testid="over">
    {known.length > 1 && <div className="over-row" role="img" data-testid="over-months" aria-label={`Month by month: ${known.map(m => `${name(m)} ${m.way ? 'yes' : 'no'}`).join(', ')}`}>{t.months.map(m => <span key={m.to}><i className={m.way == null ? 'none' : m.way ? 'yes' : 'no'} style={{ '--k': c }} />{name(m)}</span>)}</div>}
    {(t.timing || []).filter(x => x.size != null).length > 2 && <div className="over-row" role="img" data-testid="over-days" aria-label={`The days around it, biggest ${when[t.timing.reduce((a, b) => ((b.size || 0) > (a.size || 0) ? b : a)).lag + 1]}`}>{t.timing.map((x, i) => <span key={x.lag}><i className={x.size ? 'yes' : 'none'} style={{ '--k': c, ...(x.size ? { width: 8 + 24 * x.size, height: 8 + 24 * x.size } : {}) }} />{when[i]}</span>)}</div>}
  </div>
}
// Links joined end to end: the thing, what tends to follow, and what follows that.
export function Chains({ list, open, onOpen, body }) {
  return list.map(({ id, steps: [a, b], way }) => { const x = outOf(a), y = outOf({ ...b, check: null, with: way > 0 ? Math.max(b.with, b.without) : Math.min(b.with, b.without), without: way > 0 ? Math.min(b.with, b.without) : Math.max(b.with, b.without) }), from = titleOf(a.driver, a.driverName)
    const cell = (it, name, over, t, label) => { const in_ = <><Pic it={it} size={46} />{over && <small>{over}</small>}<b>{name}</b></>; return t ? <button type="button" className={`chain-one ${open === t.id ? 'on' : ''}`} data-testid={label ? 'chain-cause' : 'chain-pic'} aria-expanded={open === t.id} aria-label={label || t.head} onClick={() => onOpen(t.id)}>{in_}</button> : <span className="chain-one">{in_}</span> }, shown = [a, b].find(t => t.id === open && list.find(c => c.steps.some(s => s.id === open)).id === id), go = (lag) => <span className="chain-go" aria-label={lag ? 'then, the next day' : 'and the same day'}><svg width="26" height="18" viewBox="0 0 26 18" aria-hidden="true"><path d="M2 11c5-7 10 4 20-3M17 4l6 4-5 6" fill="none" stroke="#57507f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg><small>{lag ? 'next day' : 'same day'}</small></span>
    return <Fragment key={id}><div className="chain" data-testid="chain" data-ids={`${a.id} ${b.id}`}><Living stretch className="cell pattern-body" w={300} h={120} d={hugPath([{ x: 46, y: 62, r: 44 }, { x: 150, y: 56, r: 40 }, { x: 254, y: 62, r: 44 }], { w: 300, h: 120, pad: 8, seed: 2 })} spots={[{ x: 40, y: 60, r: 120, color: fromColor(a.driver) }, { x: 150, y: 60, r: 110, color: colorOf(x.it) }, { x: 262, y: 60, r: 120, color: colorOf(y.it) }]} />
      {cell(causeOf(a.driver, a.look), from.name, from.over, a, `${from.over ? from.over + ' ' : ''}${from.name}`)}{go(a.lag)}{cell(x.it, x.label, '', a)}{go(b.lag)}{cell(y.it, y.label, '', b)}</div>{shown && <div className="pattern-card chain-open" data-testid="pattern-card" data-driver={shown.driver}>{body(shown)}</div>}</Fragment> })
}
// The ones that aren't clear yet: small, faded, and only under More.
export function Others({ list }) {
  if (!list.length) return null
  return <div className="others" data-testid="others"><p className="you-quiet">Weaker links. These could still be chance.</p>{list.map(t => { const o = outOf(t), c = titleOf(t.driver, t.driverName); return <span key={t.id} className="other"><Pic it={causeOf(t.driver, t.look)} size={28} /><span>{c.over ? `${c.over} ` : ''}{c.name}</span><span aria-hidden="true">→</span><Pic it={o.it} size={28} /><span>{o.label}{t.lag ? ', next day' : ''}</span></span> })}</div>
}
export function Patterns({ list, open, onOpen, body, table, today }) {
  const by = new Map(); for (const t of list) by.set(t.driver, [...(by.get(t.driver) || []), t])
  // The strongest first, with the ones about the same area beside it, in its colour.
  const all = [...by].map(([driver, ts]) => ({ driver, ts: [...ts].sort((a, b) => (b.salience || 0) - (a.salience || 0)), area: outOf(ts[0]).area })), at = [...new Set(all.map(x => x.area))], most = Math.max(.01, ...list.map(t => t.salience || 0))
  all.sort((a, b) => at.indexOf(a.area) - at.indexOf(b.area))
  return all.map(({ driver, ts, area }) => { const shown = ts.find(t => t.id === open), title = titleOf(driver, ts[0].driverName)
    return <div key={driver} className="pattern-card" data-testid="pattern-card" data-driver={driver}>
      <div className={`pattern-blob ${area}${ts.length > 1 ? ' wide' : ''}`}>
        <Living stretch className="cell pattern-body" w={200} h={200} d={hugPath(ARMS[Math.min(3, ts.length)], { w: 200, h: 200, pad: 4, seed: driver.length })}
          spots={[{ x: 100, y: 24, r: 130, color: fromColor(driver) }, ...ts.map((t, i) => ({ x: ts.length > 1 ? 30 + 140 * i / (ts.length - 1) : 100, y: 175, r: 130, color: colorOf(outOf(t).it) }))]} />
        <h3 className="pattern-from"><button type="button" className="pattern-cause" data-testid="pattern-cause" aria-expanded={!!shown} onClick={() => onOpen(shown ? shown.id : ts[0].id)}><Pic it={causeOf(driver, ts[0].look)} size={40} />{title.over && <small>{title.over} </small>}<span>{title.name}</span></button></h3>
        <div className="pattern-outs">{ts.map(t => { const o = outOf(t)
          return <button key={t.id} type="button" className={`pattern-out lv-say ${o.area}${t.id === open ? ' on' : ''}`} data-testid="pattern-pic" data-stage={t.verdict || 'open'} aria-expanded={t.id === open} onClick={() => onOpen(t.id)}>
            <span className="sr-only">{t.head}</span>
            <span className={`pattern-round${o.label.length > 22 ? ' long' : ''}`} data-force={(t.salience || 0).toFixed(2)} style={{ '--s': `${Math.round(114 + 30 * Math.min(1, (t.salience || 0) / most)) + (o.label.length > 22 ? 14 : 0)}px` }}><Living stretch className="cell" w={200} h={200} d={cellPath(200, 200, t.id.length + (t.lag ? 2 : 0))} spots={[{ x: 70, y: 60, r: 170, color: colorOf(o.it) }, { x: 100, y: 78, r: 0, color: '#fff', halo: 74 }, { x: 180, y: 190, r: 110, color: fromColor(driver) }]} /><span className="pattern-art" aria-hidden="true"><Pic it={o.it} size={54} /><svg className="pattern-way" width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#57507f" /><path d={o.up ? 'M12 18V7M7.5 11.5L12 7l4.5 4.5' : 'M12 6v11M7.5 12.5L12 17l4.5-4.5'} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              <b aria-hidden="true">{o.label}</b><i aria-hidden="true">{t.lag ? (t.outcome === 'quiet' ? 'that night' : 'next day') : 'same day'}</i></span>
            <Maybe t={t} table={table} today={today} /></button> })}</div>
      </div>
      {shown && <div className="pattern-more">{body(shown)}</div>}
    </div> })
}

// ── What goes with one thing ──────────────────────────────────
// The thing you tapped in the middle. Above and below it, what came with more
// and with less of it: bigger for a bigger difference that chance rarely gives,
// faded for one that could well be chance (lib/around.js).
const SIDES = { mood: ['Better mood with', 'Lower mood with'], energy: ['More energy with', 'Less energy with'], body: ['Felt physically better with', 'Felt physically worse with'] }
export const aroundOf = (it) => (it.kind === 'mood' ? 'mood' : it.kind === 'energy' ? 'energy' : it.kind === 'health' ? 'body' : it.kind === 'feeling' ? 'feel:' + it.id : it.kind === 'symptom' ? 'sym:' + it.id : null)
const STAGE = { held: 'This held up on later days.', checking: 'Bloom is checking this on new days.', seen: 'Bloom hasn’t checked this on new days yet.', loose: 'This could still be chance.' }
const levelLook = (e) => e && { kind: 'symptom', icon: e.icon || 'pulse', color: e.color || '#B5838D' }
export function Around({ it, found, w, effects, today, texts, onClose, foot, times = null }) {
  const [open, setOpen] = useState(null), box = useRef(null), names = SIDES[aroundOf(it)] || (it.kind === 'symptom' && isNeutral(effects.find(e => e.id === it.id)) ? ['Higher with', 'Lower with'] : null) || ['More often with', 'Less often with']
  useEffect(() => { box.current?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: 'nearest' }) }, [])
  const sides = [[names[0], found.more, 'more'], [names[1], found.less, 'less']]
  if (it.kind === 'mood' && it.v <= 2) sides.reverse()      // a low mood: what comes with low ones first
  const art = (f) => { const s = f.driver.startsWith('sym:') && effects.find(e => e.id === f.driver.slice(4)); return s ? { kind: 'symptom', icon: s.icon || 'pulse', color: s.color || '#B5838D' } : causeOf(f.driver, f.driver.startsWith('level:') && levelLook(effects.find(e => e.id === f.driver.slice(6)))) }
  const side = ([title, list, id]) => { if (!list.length) return null
    const tall = list.some(f => twoLines(f.name).includes('\n')), h = list.length > 3 ? (tall ? 250 : 200) : tall ? (list.length > 2 ? 220 : 164) : list.length > 1 ? 136 : 124, top = Math.max(...list.map(f => f.size)), placed = pack(list.map(f => ({ ...f, size: Math.sqrt(f.size), label: twoLines(f.name), sub: f.lag ? 'previous day' : 'same day', tall: f.driver === 'energy' ? 1 : .84 })), w, h, { most: 104 * Math.sqrt(top), least: 36, gap: 8, tap: 44 })
    return <div key={id} className={`around-side ${id}`} data-testid={`around-${id}`}><h3>{title}</h3>
      <div className="pic-scene" style={{ width: w, height: h }}>{placed.map(f => <button key={f.id} type="button" className={`pic ${f.stage}`} data-testid="around-one" data-driver={f.driver} data-size={f.size.toFixed(2)} data-s={Math.round(f.s)} aria-expanded={open === f.id} aria-label={`${f.name}, ${f.sub}. ${f.head} ${STAGE[f.stage]}`} onClick={() => setOpen(open === f.id ? null : f.id)} style={{ left: f.x - f.w / 2, top: f.y - f.h / 2, width: f.w, height: f.h }}>
        <span className="pic-art" style={{ height: f.s * f.tall }}><Pic it={art(f)} size={f.s} /></span><i>{f.label}</i><i className="sub">{f.sub}</i></button>)}</div>
      {list.filter(f => f.id === open).map(f => <div key={f.id} className="around-say" data-testid="around-say"><p><b>{f.head}</b> {f.text}</p><p className="you-quiet">{STAGE[f.stage]} From {f.nWith} days with it and {f.nWithout} without.</p><Why t={f.t} table={found.rows} today={today} texts={texts} />{foot(f.id)}</div>)}
    </div> }
  const none = !found.more.length && !found.less.length
  return <section className="around" ref={box} tabIndex={-1} data-testid="around" aria-label={`What goes with ${wordOf(it)}`}>
    {side(sides[0])}
    <button type="button" className="around-mid" data-testid="around-close" onClick={onClose} aria-label={`${wordOf(it)}. Back to all of them`}><Pic it={it} size={it.kind === 'mood' ? 96 : 74} /><b>{wordOf(it)}</b><span className="shut" aria-hidden="true">✕</span></button>
    {side(sides[1])}
    {times && <Data d={times} />}
    {none ? <p className="you-quiet pic-note" data-testid="around-none">{found.compared ? 'No clear pattern yet.' : 'Not enough comparable days yet.'}</p>
      : <p className="you-quiet pic-note">Larger icons show stronger associations. Faded links are less certain. A link doesn’t establish a cause.</p>}
  </section>
}

// What one says when it's opened. Vivian (2026-12-26): "Less than usual. What's
// usual? When I click on it, I expect that data." So: this week beside the usual,
// and each day of it. For a symptom, the times it came and what those days shared.
const LEVELS = ['mood', 'energy', 'body'], brief = (m) => clock(m).replace(':00', '').replace(/ (A|P)M/, (_, a) => a.toLowerCase())
const FROM = { wake: 'Estimated from your first recorded phone activity.', bed: 'Estimated from your last recorded phone activity.', work: 'Estimated from when your phone was recorded at work.' }
const said1 = (d, v) => (LEVELS.includes(d.key) ? cap(rated(v, d.key)) : ['wake', 'bed'].includes(d.key) ? clock(v) : `${hm(v)} a day`)
export function Data({ d }) {
  const day = (k) => new Date(k + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'narrow' }), art = (v, size) => (d.key === 'mood' ? <MoodCloud v={step(v)} size={size} /> : d.key === 'energy' ? <Battery v={v} size={size * .8} /> : null)
  if (d.kind === 'times') return <div className="data" data-testid="data-times">
    {d.counts && <div className="data-two">{[['Last 4 weeks', d.counts[0]], ['Previous 4 weeks', d.counts[1]]].map(([name, n]) => <div key={name}><small>{name}</small><b>{n ? `${n} day${n === 1 ? '' : 's'}` : 'None'}</b></div>)}</div>}
    {d.shared.length > 0 && <p>You also often logged <b>{new Intl.ListFormat('en-US').format(d.shared)}</b> on those days.</p>}
    {d.every > 1 && <p>About {d.every} days between recorded episodes.</p>}
    {d.times.map((t, i) => <div key={i} className="data-time"><b>{shortDay(t.date)}</b><span>{t.at}{t.mins ? `, for ${hm(t.mins)}` : ''}</span>
      <span className="data-with">{t.mood != null && <span><MoodCloud v={step(t.mood)} size={24} />{rated(t.mood)}</span>}{t.energy != null && <span><Battery v={t.energy} size={20} />{rated(t.energy, 'energy')}</span>}{t.also.map(n => <span key={n}>{n}</span>)}</span>
      {t.note && <span className="day-quote">“{t.note}”</span>}</div>)}
  </div>
  if (d.kind === 'two') return <div className="data" data-testid="data-two">
    <div className="data-two">{d.two.map(([name, words, dates, v]) => <div key={name}><small>{name}</small>{dates && <small className="data-dates">{shortDay(dates[0])} to {shortDay(dates[1])}</small>}{v != null && art(v, 54)}<b>{words}</b></div>)}</div>
  </div>
  const count = d.kind === 'count', times = (n) => (n === 0 ? 'None' : `${n} day${n === 1 ? '' : 's'}`)
  return <div className="data" data-testid="data-usual">
    <div className="data-two">{[['Last 7 days', d.now, [d.days[0].date, d.days.at(-1).date]], ['Usual week', d.before, d.base]].map(([name, v, dates]) => <div key={name}><small>{name}</small>{dates && <small className="data-dates">{shortDay(dates[0])} to {shortDay(dates[1])}</small>}{v != null && art(v, 54)}<b>{v == null ? 'Not enough earlier days yet' : count ? (name === 'Usual week' ? `About ${times(Math.round(v))}` : times(v)) : said1(d, v)}</b></div>)}</div>
    <div className="data-days">{d.days.map(x => <span key={x.date}>{x.v == null ? <em /> : count ? <Icon value="glyph:run" size={20} color="#6d63a3" /> : art(x.v, 30) || <b>{['wake', 'bed'].includes(d.key) ? brief(x.v) : hm(x.v).replace(/ .*/, '')}</b>}<small>{day(x.date)}</small></span>)}</div>
    {count && d.days.filter(x => x.names.length).map(x => <p key={x.date}><b>{new Date(x.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })}</b> {x.names.join(', ')}</p>)}
    {FROM[d.key] && <p className="you-quiet">{FROM[d.key]}</p>}
  </div>
}

// The picture for one thing on a page.
export function factPic(x, scene) {
  if (x.pic) return x.pic
  const id = x.id, fx = id.startsWith('fx:') && scene.body.symptoms.find(s => 'fx:' + s.id === id)
  if (fx) return fx
  if (/^(avg|change):mood$/.test(id)) return scene.mind.moods[0] || { icon: 'cloud' }
  if (/^(avg|change):energy$/.test(id)) return scene.body.energy || { icon: 'battery' }
  if (id === 'avg:body') return scene.body.health || { icon: 'heart' }
  if (id === 'felt') return scene.mind.feelings[0] || { icon: 'heart' }
  if (/^(goal|kept):/.test(id)) return scene.goals.find(g => g.id === id) || { kind: 'goal', name: x.glance?.name || '', icon: x.icon || null }
  const icon = id.startsWith('meal:') ? 'utensils' : id.startsWith('said:') || id === 'gap' ? 'pencil' : id.startsWith('change:') ? iconOf(id.slice(7)) : { sleep: 'moon', spent: 'clock', moved: 'run', dose: 'capsule', app: 'phone', song: 'headphones', work: 'briefcase', places: 'pin' }[id] || (id.startsWith('fx:') ? 'pulse' : 'sparkle')
  return { icon }
}
export { GUESSES }
