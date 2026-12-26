// Today, round the campfire in sleep mode. Vivian (2026-12-26): the day's clothes
// "folded next to the fire on surrounding logs", its medal on a stick beside them,
// moving with the weather, "a board of medals off to the left" for the days before,
// and the day's moods as clouds that are "cute pets", whose "behaviors reflect what
// they are". Only what was logged is there: no clothes, no medal, no clouds without it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { MoodCloud } from '../lib/critters.jsx'
import { asleepPet, cast, climateOf, makePets, poseOf, stepPets } from '../lib/pets.js'
import { normalizeBadge } from '../lib/goodnight.js'
import { piecesOf } from '../lib/wardrobe.js'
import { Garment, TINT } from './Clothes.jsx'
import DayCoin from './DayCoin.jsx'

const LOG_L = { x: -112, y: 26, w: 92 }, LOG_R = { x: 99, y: 34, w: 84 }, MEDAL = { x: 150, y: 44 }
const SHELF = ['coat', 'jacket', 'raincoat', 'trousers', 'skirt', 'dress', 'shorts', 'sweater', 'longsleeve', 'tee', 'scarf']   // folded, bottom to top
const FEET = ['boots', 'rainboots', 'shoes', 'sandals'], TOPS = ['hat', 'sunhat', 'gloves', 'sunglasses'], THICK = { coat: 13, sweater: 11, jacket: 10, raincoat: 9 }
const box = (x, y, w, h) => ({ left: x - w / 2, top: y - h, width: w, height: h })

function Log({ at, snow }) {
  const w = at.w
  return <svg className="cl-log" viewBox={`0 0 ${w} 24`} style={box(at.x, at.y, w, 24)} aria-hidden="true">
    <defs><linearGradient id={`lg${w}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a6350" /><stop offset=".45" stopColor="#5b4040" /><stop offset="1" stopColor="#2a2032" /></linearGradient></defs>
    <rect x="3" y="4" width={w - 8} height="18" rx="8" fill={`url(#lg${w})`} /><path d={`M16 9h${w * .3}M${w * .52} 12h${w * .26}M22 16h${w * .22}`} stroke="#2f2230" strokeWidth="1.1" strokeLinecap="round" opacity=".6" />
    <ellipse cx={w - 8} cy="13" rx="6" ry="9" fill="#c39a78" /><ellipse cx={w - 8} cy="13" rx="3.7" ry="5.8" fill="none" stroke="#8f6a52" /><ellipse cx={w - 8} cy="13" rx="1.4" ry="2.4" fill="#8f6a52" />
    {snow && <path d={`M7 6Q${w * .2} -1 ${w * .42} 3T${w - 12} 4Q${w - 9} 8 ${w - 20} 7T8 9Q4 9 7 6Z`} fill="#dfe6f7" />}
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
    <svg viewBox={`-32 ${-H} 64 ${H}`} style={{ ...box(LOG_R.x - 6, LOG_R.y - 19, 64, H), overflow: 'visible' }} aria-hidden="true">
      {pile.map(({ p, h, y, w, dx }) => { const c = p.color || TINT[p.kind], X = dx - w / 2, Y = -y - h, dark = `color-mix(in srgb, ${c} 66%, #2c2f58)`, lite = `color-mix(in srgb, ${c} 74%, #fff)`
        return <g key={p.id}><rect x={X} y={Y} width={w} height={h} rx={h * .46} style={{ fill: c }} /><rect x={X + 2} y={Y + .7} width={w - 5} height={h * .36} rx={h * .18} style={{ fill: lite }} opacity=".7" />
          {p.pattern === 'stripes' && [1, 2, 3, 4, 5, 6].map(i => <rect key={i} x={X + i * w / 7.4} y={Y} width="2" height={h} style={{ fill: p.color2 || '#fff' }} opacity=".7" />)}
          {(p.pattern === 'dots' || p.pattern === 'floral') && [1, 2, 3, 4, 5].map(i => <circle key={i} cx={X + i * w / 6} cy={Y + h * (i % 2 ? .4 : .66)} r="1.3" style={{ fill: p.color2 || '#fff' }} />)}
          {p.pattern === 'checks' && <path d={`M${X + 4} ${Y + h * .5}h${w - 8}M${X + w * .25} ${Y}v${h}M${X + w * .5} ${Y}v${h}M${X + w * .75} ${Y}v${h}`} style={{ stroke: p.color2 || '#fff' }} strokeWidth="1.6" opacity=".6" />}
          <path d={`M${X + 4} ${Y + h * .56}H${X + w - 6}`} style={{ stroke: dark }} strokeWidth=".9" strokeLinecap="round" opacity=".55" /><path d={`M${X + 2} ${Y + h - .5}H${X + w - 3}`} style={{ stroke: dark }} strokeWidth="1.2" opacity=".7" /></g> })}
    </svg>
    {over && <span style={box(LOG_R.x - 5, LOG_R.y - 13 - top, 30, 30)}><Garment id={over.kind} piece={as(over)} size={30} /></span>}
    {feet && <span style={box(LOG_R.x + 24, LOG_R.y + 14, 34, 34)}><Garment id={feet.kind} piece={as(feet)} size={34} /></span>}
  </div>
}

// The month's medals up to last night. A month with none yet shows the last one that has some.
function monthOf(badges, date) {
  const has = Object.keys(badges || {}).filter(d => d < date && badges[d]?.glyph).sort(), month = has.some(d => d.slice(0, 7) === date.slice(0, 7)) || !has.length ? date.slice(0, 7) : has.at(-1).slice(0, 7), [y, m] = month.split('-').map(Number)
  return { n: has.filter(d => d.startsWith(month)).length, name: new Date(y, m - 1, 15).toLocaleDateString('en-US', { month: 'long' }), blank: new Date(y, m - 1, 1).getDay(), days: Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`) }
}
const Medals = ({ badges, month, date, size }) => <span className="cl-grid">
  <b>{month.name}</b>{Array.from({ length: month.blank }, (_, i) => <i key={'b' + i} className="none" />)}
  {month.days.map(d => { const b = d < date && normalizeBadge(badges?.[d]); return b ? <DayCoin key={d} glyph={b.glyph} metal={b.metal} date={d} full={b.full === true} size={size} /> : <i key={d} className={d === date ? 'now' : ''}>{size > 20 ? +d.slice(8) : ''}</i> })}
</span>

const quiet = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function Pets({ list, camp, climate, late, naps, deep }) {
  const els = useRef({}), [shut, setShut] = useState(''), want = useRef(null)
  want.current = { climate, wet: camp.rain > 0, deep, naps, medal: { x: MEDAL.x - 30, y: MEDAL.y + 10 }, rnd: Math.random }
  useEffect(() => {
    let raf = 0, last = 0, age = late ? 400 : 0, t = Math.random() * 50, was = ''
    const env = () => ({ ...want.current, sleepy: Math.max(0, Math.min(1, (age - 60) / 300)) }), pets = makePets(list, env())
    const draw = () => { for (const p of pets) { const el = els.current[p.id]; if (!el) continue; const q = poseOf(p, t), foot = p.size * .73, near = 1 + Math.max(0, q.y - 50) * .004; el.style.transform = `translate(${(q.x - p.size / 2).toFixed(2)}px, ${(q.y - foot - q.lift).toFixed(2)}px) rotate(${q.rot.toFixed(2)}deg) scale(${(q.sx * near).toFixed(3)}, ${(q.sy * near).toFixed(3)})`; el.style.zIndex = Math.round(100 + (p.up > .5 ? 40 : q.y)); el.dataset.act = p.act }
      const now = pets.filter(asleepPet).map(p => p.id).join(); if (now !== was) setShut(was = now) }
    if (quiet()) { t = 0; draw(); return }
    const loop = (ms) => { raf = requestAnimationFrame(loop); if (ms - last < 32) return; const dt = Math.min(.08, (ms - last) / 1000 || .03); last = ms; t += dt; age += dt; stepPets(pets, dt, env()); draw() }
    draw(); raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf)
  }, [list, climate])   // eslint-disable-line react-hooks/exhaustive-deps
  const closed = shut.split(',')
  return list.map(p => <span key={p.id} ref={el => { els.current[p.id] = el }} className="cl-pet" data-testid="camp-pet" data-id={p.id} data-asleep={closed.includes(p.id) ? '1' : undefined} style={{ width: p.size, height: p.size }}><MoodCloud v={p.v} size={p.size} emotions={p.emotions} nap={closed.includes(p.id)} /></span>)
}

export default function CampLife({ camp, temp = null, date, outfit, wardrobe, badges, checkins, late = false }) {
  const root = useRef(null), [k, setK] = useState(1), [deep, setDeep] = useState(0), [open, setOpen] = useState(false)
  useEffect(() => { const see = () => { const w = Math.min(1.25, Math.max(.84, window.innerWidth / 390)); setK(w)
    // The clouds have the ground down to just above the buttons.
    setDeep(Math.max(62, Math.min(130, ((parseFloat(getComputedStyle(root.current).bottom) || 138) - 122) / w))) }; see(); window.addEventListener('resize', see); return () => window.removeEventListener('resize', see) }, [])
  const ids = (outfit?.items || []).join(), pieces = useMemo(() => piecesOf(ids ? ids.split(',') : [], wardrobe), [ids, wardrobe]), pile = folded(pieces), top = pile.length ? pile.at(-1).y + pile.at(-1).h : 0
  // The same clouds until something about today changes, so they aren't set down afresh each minute.
  const who = JSON.stringify(cast(checkins, date)), list = useMemo(() => JSON.parse(who), [who]), medal = normalizeBadge(badges?.[date]), month = monthOf(badges, date), climate = climateOf({ temp, camp })
  const naps = [...(top ? [{ x: LOG_R.x - 6, y: LOG_R.y - 18 - top }] : [{ x: LOG_R.x - 8, y: LOG_R.y - 18 }]), { x: LOG_L.x + 20, y: LOG_L.y - 17 }, { x: LOG_L.x - 24, y: LOG_L.y - 17 }]
  return <>
    <div ref={root} className={`cl${camp.light > .5 ? ' day' : ''}`} data-testid="camp-life" data-climate={climate} style={{ scale: k, '--fire': camp.fire }}>
      {month.n > 0 && <button type="button" className="cl-board" data-testid="camp-board" aria-label={`${month.n} medal${month.n === 1 ? '' : 's'} in ${month.name}`} aria-expanded={open} onClick={() => setOpen(!open)}><s /><s /><Medals badges={badges} month={month} date={date} size={11.5} />{camp.snow > 0 && <em />}</button>}
      <Log at={LOG_L} snow={camp.snow > 0} /><Log at={LOG_R} snow={camp.snow > 0 && !pile.length} />
      {pieces.length > 0 && <Clothes pieces={pieces} pile={pile} top={top} />}
      {medal && <div className={`cl-medal ${camp.wind >= .8 ? 'fly' : camp.snowing ? 'twist' : camp.rain ? 'rain' : ''}`} data-testid="camp-medal" style={{ left: MEDAL.x, top: MEDAL.y }}>
        <svg viewBox="-34 -112 50 114" width="50" height="114" aria-hidden="true"><path d="M4 0C3 -40 6 -70 3 -96Q0 -110 -14 -107Q-19 -105 -18 -99" fill="none" stroke="#3a2a30" strokeWidth="5.4" strokeLinecap="round" /><path d="M4 0C3 -40 6 -70 3 -96Q0 -110 -14 -107Q-19 -105 -18 -99" fill="none" stroke="#8d6652" strokeWidth="3" strokeLinecap="round" /></svg>
        <span className="cl-swing"><i /><DayCoin glyph={medal.glyph} metal={medal.metal} date={date} full={medal.full === true} size={40} live /></span>
      </div>}
      {deep > 0 && <Pets list={list} camp={camp} climate={climate} late={late} naps={naps} deep={deep} />}
    </div>
    {open && <button type="button" className="cl-big" data-testid="camp-board-big" aria-label="Put the board back" onClick={() => setOpen(false)}><Medals badges={badges} month={month} date={date} size={36} /></button>}
  </>
}
