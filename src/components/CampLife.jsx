// Today, round the campfire in sleep mode. Vivian (2026-12-26): the day's clothes
// "folded next to the fire on surrounding logs", its medal on a stick beside them,
// moving with the weather, "a board of medals off to the left" for the days before,
// and the day's moods as clouds that are "cute pets", whose "behaviors reflect what
// they are". Only what was logged is there: no clothes, no medal, no clouds without it.
// Vivian (2026-12-28): "Only by tapping on it when it's by the campfire is the little synopsis
// available". So a tap on the medal shows the day's lines (`synopsis`, from lib/goodnight.js
// dayRecap), and a tap anywhere puts them away. Nothing here looks like an app's button.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { MoodCloud } from '../lib/critters.jsx'
import { asleepPet, cast, climateOf, makePets, poseOf, stepPets } from '../lib/pets.js'
import { normalizeBadge } from '../lib/goodnight.js'
import { piecesOf } from '../lib/wardrobe.js'
import { Garment, TINT } from './Clothes.jsx'
import DayCoin from './DayCoin.jsx'
import { saysWorth, stuffName, valueOf } from '../lib/coinJar.js'

// Where each log lies: its foot, length, thickness and lean. SEAT is how high its top is.
const LOG_L = { x: -122, y: 30, w: 100, r: 14, tilt: 7 }, LOG_R = { x: 101, y: 38, w: 92, r: 13.5, tilt: -3 }, SEAT = 26, MEDAL = { x: 150, y: 44 }
const SHELF = ['coat', 'jacket', 'raincoat', 'trousers', 'skirt', 'dress', 'shorts', 'sweater', 'longsleeve', 'tee', 'scarf']   // folded, bottom to top
const FEET = ['boots', 'rainboots', 'shoes', 'sandals'], TOPS = ['hat', 'sunhat', 'gloves', 'sunglasses'], THICK = { coat: 13, sweater: 11, jacket: 10, raincoat: 9 }
const box = (x, y, w, h) => ({ left: x - w / 2, top: y - h, width: w, height: h })

// A log to sit on: thick, a little crooked, tapering, with bark, a knot, the stub of
// a branch and a sawn end with its rings. Drawn once from a number, so each is its own.
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
function Log({ at, snow, moss, seed }) {
  const art = useMemo(() => {
    const rnd = seeded(seed), w = at.w, L = -w / 2, R = w / 2 - 9, n = 9, side = [], under = []
    // The far end is thinner. Its top and belly wander, as a trunk does.
    for (let i = 0; i <= n; i++) { const k = i / n, x = L + (R - L) * k, r = at.r * (.8 + .2 * k), bow = Math.sin(k * 3.1) * -2.2; side.push([x, bow - r + (rnd() - .5) * 2.4 * (i % n ? 1 : .3), r]); under.push([x, bow + r + (rnd() - .5) * 2 * (i % n ? 1 : .3)]) }
    const run = (pts) => pts.slice(1).map(([x, y], i) => { const [a, b] = pts[i]; return `Q${a.toFixed(1)} ${b.toFixed(1)} ${((a + x) / 2).toFixed(1)} ${((b + y) / 2).toFixed(1)}` }).join('') + `L${pts.at(-1)[0].toFixed(1)} ${pts.at(-1)[1].toFixed(1)}`
    const back = [...under].reverse(), r0 = at.r * .8, body = `M${L} ${side[0][1]}${run(side)}L${back[0][0]} ${back[0][1]}${run(back)}Q${L - 5} ${r0 * .3} ${L - 3} ${-r0 * .4}Q${L - 2} ${-r0} ${L} ${side[0][1]}Z`
    // Bark: broken ridges that run along it, dark in the cracks and light on their backs.
    const bark = Array.from({ length: 46 }, () => { const k = rnd() * .94, v = rnd() * 2 - 1, x = L + (R - L) * k, l = 5 + rnd() * 15, y = (q) => Math.sin(q * 3.1) * -2.2 + v * at.r * (.8 + .2 * q) * .93, k2 = Math.min(1, k + l / (R - L)), m = (rnd() - .5) * 2.6; return { d: `M${x.toFixed(1)} ${y(k).toFixed(1)}q${(l / 2).toFixed(1)} ${m.toFixed(1)} ${((k2 - k) * (R - L)).toFixed(1)} ${(y(k2) - y(k)).toFixed(1)}`, w: .6 + rnd() * 1.3, lite: rnd() < .36 && v < .35, o: .35 + rnd() * .5 } })
    const ring = (q) => { const p = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2, m = q * (1 + (Math.sin(a * 3 + seed) * .05 + Math.sin(a * 2 + 1) * .04)); return `${(R + 1 + Math.cos(a) * at.r * .56 * m).toFixed(1)} ${(Math.sin(a) * at.r * m).toFixed(1)}` }); return `M${p.join('L')}Z` }
    const cap = side.slice(0, -1).map(([x, y], i) => [x + 2, i % 8 ? y - 2 - rnd() * 2 : y + 2]), drip = side.slice(0, -1).reverse().map(([x, y], i) => [x + 2, y + (i % 8 ? 2 + rnd() * 3.6 : 2.6)])
    return { body, bark, ring, knot: L + w * (.28 + rnd() * .3), snow: `M${cap[0][0]} ${cap[0][1]}${run(cap)}L${drip[0][0]} ${drip[0][1]}${run(drip)}Z`, moss: Array.from({ length: 16 }, () => { const k = .05 + rnd() * .5; return [L + (R - L) * k, Math.sin(k * 3.1) * -2.2 - at.r * (.8 + .2 * k) * (.96 - rnd() * .3), 1.5 + rnd() * 3.4] }) }
  }, [at, seed]), id = `lg${seed}`, r = at.r
  return <svg className="cl-log" viewBox={`${-at.w / 2 - 8} ${-r - 16} ${at.w + 16} ${r * 2 + 22}`} style={box(at.x, at.y + 6, at.w + 16, r * 2 + 22)} aria-hidden="true">
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a07a5e" /><stop offset=".28" stopColor="#7a5746" /><stop offset=".68" stopColor="#46323a" /><stop offset="1" stopColor="#221a2c" /></linearGradient><clipPath id={id + 'c'}><path d={art.body} /></clipPath>
      <radialGradient id={id + 'e'} cx=".42" cy=".4"><stop offset="0" stopColor="#e2bd92" /><stop offset=".75" stopColor="#c4986f" /><stop offset="1" stopColor="#94694e" /></radialGradient></defs>
    <ellipse cx="0" cy={r - 1} rx={at.w * .5} ry="4.5" fill="#07061a" opacity=".5" />
    <g transform={`rotate(${at.tilt})`}>
      <path d={`M${art.knot + 17} ${-r + 4}q1 -9 6 -13l6.5 2.5q-3.5 5 -2.5 11Z`} fill="#6a4b40" /><ellipse cx={art.knot + 26.4} cy={-r - 7.6} rx="3.7" ry="2" transform={`rotate(21 ${art.knot + 26.4} ${-r - 7.6})`} fill="#c89d76" />
      <path d={art.body} fill={`url(#${id})`} />
      <g clipPath={`url(#${id}c)`} fill="none" strokeLinecap="round">{art.bark.map((b, i) => <path key={i} d={b.d} stroke={b.lite ? '#c09a78' : '#24182a'} strokeWidth={b.w} opacity={b.lite ? b.o * .6 : b.o} />)}
        <ellipse cx={art.knot} cy="-1" rx="6.5" ry="4.3" fill="#33232f" stroke="#8d6a55" strokeWidth="1.3" /><ellipse cx={art.knot} cy="-1" rx="3" ry="1.8" stroke="#7a5a4a" strokeWidth=".9" /><path d={`M${art.knot - 14} -3q7 -6 14 -5.500t14 5M${art.knot - 13} 2q7 5 13 4.500t13 -4`} stroke="#24182a" strokeWidth="1" opacity=".7" />
        {moss && art.moss.map(([x, y, q], i) => <ellipse key={i} cx={x} cy={y} rx={q * 1.7} ry={q * .8} fill={i % 3 ? '#6f8f55' : '#8fae69'} opacity=".8" />)}</g>
      <path d={art.ring(1.02)} fill="#4a3336" /><path d={art.ring(.87)} fill={`url(#${id}e)`} />{[.68, .5, .33, .16].map(q => <path key={q} d={art.ring(q)} fill="none" stroke="#8c6248" strokeWidth=".9" opacity=".75" />)}
      <path d={`M${at.w / 2 - 8} 0l${r * .36} ${-r * .5}M${at.w / 2 - 8} 0l${-r * .3} ${r * .4}`} stroke="#74503e" strokeWidth=".9" fill="none" opacity=".8" />
      {snow && <path d={art.snow} fill="#dfe6f7" />}
    </g>
  </svg>
}

// The pile, from what was worn. → its picture, and how high the top is.
function folded(pieces) {
  const cloth = SHELF.flatMap(k => pieces.filter(p => p.kind === k)).slice(0, 5); let y = 0
  return cloth.map((p, i) => { const h = THICK[p.kind] || 7.5, at = { p, h, y, w: 50 - i * 2.4 - (i % 2) * 2, dx: i % 2 ? 1.6 : -1.2 }; y += h - .6; return at })
}
function Clothes({ pieces, pile, top }) {
  const feet = pieces.find(p => FEET.includes(p.kind)), over = pieces.find(p => TOPS.includes(p.kind)), rain = pieces.find(p => p.kind === 'umbrella'), as = (p) => (p.color ? p : null), H = Math.max(1, top + 2)
  return <div className="cl-clothes" data-testid="camp-clothes" data-ids={pieces.map(p => p.id).join(' ')}>
    {rain && <span style={{ ...box(LOG_R.x + 44, LOG_R.y - 2, 42, 42), rotate: '24deg' }}><Garment id="umbrella" piece={as(rain)} size={42} /></span>}
    <svg viewBox={`-32 ${-H} 64 ${H}`} style={{ ...box(LOG_R.x - 6, LOG_R.y - SEAT + 1, 64, H), overflow: 'visible' }} aria-hidden="true">
      {pile.map(({ p, h, y, w, dx }) => { const c = p.color || TINT[p.kind], X = dx - w / 2, Y = -y - h, dark = `color-mix(in srgb, ${c} 66%, #2c2f58)`, lite = `color-mix(in srgb, ${c} 74%, #fff)`
        return <g key={p.id}><rect x={X} y={Y} width={w} height={h} rx={h * .46} style={{ fill: c }} /><rect x={X + 2} y={Y + .7} width={w - 5} height={h * .36} rx={h * .18} style={{ fill: lite }} opacity=".7" />
          {p.pattern === 'stripes' && [1, 2, 3, 4, 5, 6].map(i => <rect key={i} x={X + i * w / 7.4} y={Y} width="2" height={h} style={{ fill: p.color2 || '#fff' }} opacity=".7" />)}
          {(p.pattern === 'dots' || p.pattern === 'floral') && [1, 2, 3, 4, 5].map(i => <circle key={i} cx={X + i * w / 6} cy={Y + h * (i % 2 ? .4 : .66)} r="1.3" style={{ fill: p.color2 || '#fff' }} />)}
          {p.pattern === 'checks' && <path d={`M${X + 4} ${Y + h * .5}h${w - 8}M${X + w * .25} ${Y}v${h}M${X + w * .5} ${Y}v${h}M${X + w * .75} ${Y}v${h}`} style={{ stroke: p.color2 || '#fff' }} strokeWidth="1.6" opacity=".6" />}
          <path d={`M${X + 4} ${Y + h * .56}H${X + w - 6}`} style={{ stroke: dark }} strokeWidth=".9" strokeLinecap="round" opacity=".55" /><path d={`M${X + 2} ${Y + h - .5}H${X + w - 3}`} style={{ stroke: dark }} strokeWidth="1.2" opacity=".7" /></g> })}
    </svg>
    {over && <span style={box(LOG_R.x - 5, LOG_R.y - SEAT + 7 - top, 30, 30)}><Garment id={over.kind} piece={as(over)} size={30} /></span>}
    {feet && <span style={box(LOG_R.x + 24, LOG_R.y + 13, 34, 34)}><Garment id={feet.kind} piece={as(feet)} size={34} /></span>}
  </div>
}

// The month's medals up to last night. A month with none yet shows the last one that has some.
function monthOf(badges, date) {
  const has = Object.keys(badges || {}).filter(d => d < date && badges[d]?.glyph).sort(), month = has.some(d => d.slice(0, 7) === date.slice(0, 7)) || !has.length ? date.slice(0, 7) : has.at(-1).slice(0, 7), [y, m] = month.split('-').map(Number)
  return { n: has.filter(d => d.startsWith(month)).length, name: new Date(y, m - 1, 15).toLocaleDateString('en-US', { month: 'long' }), blank: new Date(y, m - 1, 1).getDay(), days: Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`) }
}
const Medals = ({ badges, month, date, size, onPick, picked }) => <span className="cl-grid">
  <b>{month.name}</b>{Array.from({ length: month.blank }, (_, i) => <i key={'b' + i} className="none" />)}
  {month.days.map(d => { const b = d < date && normalizeBadge(badges?.[d]); const coin = b && <DayCoin key={d} glyph={b.glyph} metal={b.metal} stuff={b.stuff} date={d} full={b.full === true} size={size} />
    return b ? (onPick ? <button key={d} type="button" aria-label={`${+d.slice(8)}, ${b.why}${b.stuff ? `, ${stuffName(b.stuff)}, ${saysWorth(valueOf(b.stuff))}` : ''}`} aria-pressed={picked === d} onClick={e => { e.stopPropagation(); onPick(picked === d ? '' : d) }}>{coin}</button> : coin) : <i key={d} className={d === date ? 'now' : ''}>{size > 20 ? +d.slice(8) : ''}</i> })}
</span>

// The board, taken down to look at. Under it, what the month's medals come to, or the one you tapped.
function BigBoard({ badges, month, date, onClose }) {
  const [d, setD] = useState(''), b = d && normalizeBadge(badges?.[d]), sum = month.days.reduce((n, x) => n + (x < date ? valueOf(badges?.[x]?.stuff) : 0), 0)
  return <div className="cl-big" data-testid="camp-board-big" role="dialog" aria-label={`${month.name}’s medals`} onClick={e => { e.stopPropagation(); onClose() }}>
    <Medals badges={badges} month={month} date={date} size={36} onPick={setD} picked={d} />
    {(b || sum > 0) && <p key={d} data-testid="board-worth">{b ? (b.stuff ? <>{stuffName(b.stuff)}<i>{saysWorth(valueOf(b.stuff))}</i></> : b.why) : <b>{saysWorth(sum)}</b>}</p>}
  </div>
}

const quiet = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
// They tell each other a story (lib/bedtimeStory.js): `talk` is the line being said, over whoever's saying it.
function Pets({ list, camp, climate, since, talk, over, naps, deep, onPet }) {
  const els = useRef({}), [shut, setShut] = useState(''), want = useRef(null), said = useRef(null), who = useRef({ n: -1, id: '' }), redraw = useRef(null)
  want.current = { climate, wet: camp.rain > 0, deep, naps, medal: { x: MEDAL.x - 30, y: MEDAL.y + 10 }, rnd: Math.random, over, talk }
  useEffect(() => {
    let raf = 0, last = 0, age = Math.min(400, Math.max(0, (Date.now() - since) / 1000 || 0)), t = Math.random() * 50, was = ''
    const env = () => ({ ...want.current, sleepy: Math.max(0, Math.min(1, (age - 60) / 300)) }), pets = makePets(list, env())
    const draw = () => { for (const p of pets) { const el = els.current[p.id]; if (!el) continue; const q = poseOf(p, t), foot = p.size * .73, near = 1 + Math.max(0, q.y - 50) * .004; el.style.transform = `translate(${(q.x - p.size / 2).toFixed(2)}px, ${(q.y - foot - q.lift).toFixed(2)}px) rotate(${q.rot.toFixed(2)}deg) scale(${(q.sx * near).toFixed(3)}, ${(q.sy * near).toFixed(3)})`; el.style.zIndex = Math.round(100 + (p.up > .5 ? 40 : q.y)); el.dataset.act = p.act }
      const line = want.current.talk, el = said.current
      if (line && el) {
        // Whoever is still up says the next one, and never the one who just spoke.
        if (who.current.n !== line.n) { const but = pets.filter(p => p.id !== who.current.id), up = but.filter(p => !asleepPet(p)), from = up.length ? up : but.length ? but : pets; who.current = { n: line.n, id: from[line.n % from.length].id } }
        const p = pets.find(q => q.id === who.current.id), x = Math.max(-104, Math.min(104, p.x)); el.style.transform = `translate(${x.toFixed(1)}px, ${(p.y - p.size * .8 - (p.up > .5 ? 6 : 0)).toFixed(1)}px)`
      }
      const now = pets.filter(p => asleepPet(p) || (want.current.over && p.there && ['nap', 'cuddle', 'splay'].includes(p.act))).map(p => p.id).join(); if (now !== was) setShut(was = now) }
    if (quiet()) { t = 0; redraw.current = draw; draw(); return }
    const loop = (ms) => { raf = requestAnimationFrame(loop); if (ms - last < 32) return; const dt = Math.min(.08, (ms - last) / 1000 || .03); last = ms; t += dt; age += dt; stepPets(pets, dt, env()); draw() }
    redraw.current = draw; draw(); raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf)
  }, [list, climate])   // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { redraw.current?.() }, [talk])
  const closed = shut.split(',')
  // In a pile they overlap, so it's the one whose middle is nearest your finger, not whichever is on top.
  const nearest = (e) => { if (!e.clientX && !e.clientY) return null; let best = null, d = Infinity
    for (const p of list) { const r = els.current[p.id]?.getBoundingClientRect(), n = r ? Math.hypot(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY) : Infinity; if (n < d) { d = n; best = p } }
    return best }
  return <>{list.map(p => <button key={p.id} type="button" aria-label={`What was happening: ${p.name || 'mood'}`} disabled={!onPet} onClick={e => { e.stopPropagation(); onPet(nearest(e) || p) }} ref={el => { els.current[p.id] = el }} className="cl-pet" data-testid="camp-pet" data-id={p.id} data-asleep={closed.includes(p.id) ? '1' : undefined} style={{ width: p.size, height: p.size }}><MoodCloud v={p.v} size={p.size} emotions={p.emotions} nap={closed.includes(p.id)} /></button>)}
    {talk && list.length > 0 && <p key={talk.n} ref={said} className="cl-tale" data-testid="camp-tale"><span>{talk.line}</span></p>}</>
}

export default function CampLife({ camp, temp = null, date, outfit, wardrobe, badges, checkins, since, talk = null, over = false, onPet, onPool, synopsis = null, hush = false, onSyn }) {
  const root = useRef(null), [k, setK] = useState(1), [deep, setDeep] = useState(0), [open, setOpen] = useState(false), [syn, setSyn] = useState(false)
  useEffect(() => { if (!syn) return; const off = () => setSyn(false); document.addEventListener('click', off); return () => document.removeEventListener('click', off) }, [syn])
  // One thing speaks at a time over the trees: the day's lines, or whatever else was tapped.
  useEffect(() => { onSyn?.(syn) }, [syn])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (hush) setSyn(false) }, [hush])
  useEffect(() => { const see = () => { const w = Math.min(1.25, Math.max(.84, window.innerWidth / 390)); setK(w)
    // The clouds have the ground down to just above the buttons.
    setDeep(Math.max(62, Math.min(130, ((parseFloat(getComputedStyle(root.current).bottom) || 138) - 122) / w))) }; see(); window.addEventListener('resize', see); return () => window.removeEventListener('resize', see) }, [])
  const ids = (outfit?.items || []).join(), pieces = useMemo(() => piecesOf(ids ? ids.split(',') : [], wardrobe), [ids, wardrobe]), pile = folded(pieces), top = pile.length ? pile.at(-1).y + pile.at(-1).h : 0
  // The same clouds until something about today changes, so they aren't set down afresh each minute.
  const who = JSON.stringify(cast(checkins, date)), list = useMemo(() => JSON.parse(who), [who]), medal = normalizeBadge(badges?.[date]), month = monthOf(badges, date), lines = synopsis ? [...(medal?.stuff ? [`${stuffName(medal.stuff)}, ${saysWorth(valueOf(medal.stuff))}`] : []), ...synopsis] : [], climate = climateOf({ temp, camp }), green = !camp.snow && (camp.season === 'spring' || camp.season === 'summer')
  const naps = [...(top ? [{ x: LOG_R.x - 6, y: LOG_R.y - SEAT + 2 - top }] : [{ x: LOG_R.x - 8, y: LOG_R.y - SEAT + 3 }]), { x: LOG_L.x + 22, y: LOG_L.y - SEAT + 6 }, { x: LOG_L.x - 24, y: LOG_L.y - SEAT + 1 }]
  return <>
    <div ref={root} className={`cl${camp.light > .5 ? ' day' : ''}`} data-testid="camp-life" data-climate={climate} style={{ scale: k, '--fire': camp.fire }}>
      {month.n > 0 && <button type="button" className="cl-board" disabled={!onPet} data-testid="camp-board" aria-label={`${month.n} medal${month.n === 1 ? '' : 's'} in ${month.name}`} aria-expanded={open} onClick={() => setOpen(!open)}><s /><s /><Medals badges={badges} month={month} date={date} size={11.5} />{camp.snow > 0 && <em />}</button>}
      <Log at={LOG_L} seed={41} snow={camp.snow > 0} moss={green} /><Log at={LOG_R} seed={97} snow={camp.snow > 0 && !pile.length} moss={green} />
      {pieces.length > 0 && <Clothes pieces={pieces} pile={pile} top={top} />}
      {!camp.out && deep > 0 && <button type="button" className="cl-pool" disabled={!onPool} data-testid="camp-pool" aria-label="Look in the puddle" style={{ left: 40, top: deep + 4 }} onClick={e => { e.stopPropagation(); onPool() }}><svg viewBox="0 0 128 46" width="128" height="46" aria-hidden="true">
        <defs><radialGradient id="cl-pw" cx=".4" cy=".35" r=".8"><stop offset="0" stopColor="#8fa0e8" /><stop offset=".4" stopColor="#4a55a8" /><stop offset="1" stopColor="#1d2358" /></radialGradient><clipPath id="cl-pc"><path d="M9 24C8 13 27 11 42 10C58 5 86 5 101 11C119 13 125 21 117 29C109 39 82 37 66 41C46 44 12 39 9 24Z" /></clipPath></defs>
        <path d="M5 25C3 11 26 8 42 7C58 1 88 2 103 8C124 11 131 22 121 32C111 42 84 41 67 44C44 47 8 42 5 25Z" fill="#170f22" opacity=".45" /><g clipPath="url(#cl-pc)"><rect width="128" height="46" fill="url(#cl-pw)" /><ellipse className="glow" cx="24" cy="17" rx="26" ry="9" /><path className="moon" d="M78 15q8 -2 15 0M75 19q11 -2 21 0M79 23q7 -1.500 14 0" />
          {[[34, 26], [52, 17], [62, 32], [104, 27], [46, 34]].map(([x, y], i) => <circle key={i} className="star" cx={x} cy={y} r={i % 2 ? .9 : 1.3} style={{ '--i': i }} />)}<ellipse className="wave" cx="62" cy="24" rx="30" ry="9" /><ellipse className="wave b" cx="62" cy="24" rx="30" ry="9" /></g></svg></button>}
      {medal && <div className={`cl-medal ${camp.wind >= .8 ? 'fly' : camp.snowing ? 'twist' : camp.rain ? 'rain' : ''}`} data-testid="camp-medal" style={{ left: MEDAL.x, top: MEDAL.y }}>
        <svg viewBox="-34 -112 50 114" width="50" height="114" aria-hidden="true"><path d="M4 0C3 -40 6 -70 3 -96Q0 -110 -14 -107Q-19 -105 -18 -99" fill="none" stroke="#3a2a30" strokeWidth="5.4" strokeLinecap="round" /><path d="M4 0C3 -40 6 -70 3 -96Q0 -110 -14 -107Q-19 -105 -18 -99" fill="none" stroke="#8d6652" strokeWidth="3" strokeLinecap="round" /></svg>
        <span className="cl-swing"><i />{lines.length > 0
          ? <button type="button" className="cl-tap" disabled={!onPet} data-testid="camp-medal-tap" aria-label="Your medal. Tap for the day’s synopsis" aria-expanded={syn} onClick={e => { e.stopPropagation(); setSyn(!syn); setOpen(false) }}><DayCoin glyph={medal.glyph} metal={medal.metal} stuff={medal.stuff} date={date} full={medal.full === true} size={40} live /></button>
          : <DayCoin glyph={medal.glyph} metal={medal.metal} stuff={medal.stuff} date={date} full={medal.full === true} size={40} live />}</span>
      </div>}
      {deep > 0 && <Pets list={list} camp={camp} climate={climate} since={since} talk={talk} over={over} naps={naps} deep={deep} onPet={onPet} />}
    </div>
    {open && <BigBoard badges={badges} month={month} date={date} onClose={() => setOpen(false)} />}
    {syn && lines.length > 0 && <div className="cl-syn" data-testid="camp-synopsis" onClick={e => { e.stopPropagation(); setSyn(false) }}>{lines.map((l, n) => <p key={n} style={{ '--n': n }}>{l}</p>)}</div>}
  </>
}
