// What the campfire answers with when something there is tapped (Daybreak.jsx SleepMode).
//   SkySays  a few words over the trees, in lettering that behaves like what said them:
//            a mood cloud (lib/cloudSays.js), the moon, or tonight's medal
//   Pool     the puddle, up close: the coming day's sky as a chart, and its horoscope,
//            against your own birth chart once you've given it (lib/astro.js)
import { useEffect, useMemo, useState } from 'react'

// Each letter is its own, so it can shiver, droop or hop. Words never break in the middle.
export function SkySays({ says, moonY }) {
  const { big, small, voice, color, key } = says; let i = 0
  const n = Math.max(1, big.replace(/\s/g, '').length - 1)
  return <div key={key} className={`says say-${voice}`} data-testid="sky-says" data-voice={voice} role="status" style={{ '--c': color || 'var(--teal)', top: moonY > .3 || !moonY ? '15%' : `${Math.round(moonY * 100 + 10)}%` }}>
    <p aria-label={big}>{big.split(' ').map((w, k) => <span key={k} className="word" aria-hidden="true">{[...w].map((ch, m) => <b key={m} style={{ '--i': i, '--k': (i++ / n).toFixed(2) }}>{ch}</b>)}</span>)}</p>
    {small && <small>{small}</small>}
  </div>
}

const COLOR = { Sun: '#ffd27a', Moon: '#f4f0e2', Mercury: '#e9d9c4', Venus: '#fff3c9', Mars: '#ff9f6e', Jupiter: '#ffdcae', Saturn: '#f4dc9f', Uranus: '#a9e4e6', Neptune: '#9db4ff', Pluto: '#cbb0e6', Rising: '#ffffff' }
const SIZE = { Sun: 8.5, Moon: 8, Jupiter: 6, Venus: 5.6, Saturn: 5.4, Mars: 5, Mercury: 4.4 }
const R = { name: 157, sky: 134, yours: 112 }
// Two that stand together are drawn side by side.
function spread(list, gap) {
  const s = list.map(p => ({ ...p, at: p.lon })).sort((a, b) => a.lon - b.lon)
  for (let k = 0; k < 40; k++) for (let i = 0; i < s.length; i++) { const a = s[i], b = s[(i + 1) % s.length], d = ((b.at - a.at) % 360 + 540) % 360 - 180; if (s.length > 1 && d < gap) { const m = (gap - d) / 2; a.at -= m; b.at += m } }
  return s
}
export function Pool({ date, birth, onBirthday, onClose }) {
  const [astro, setAstro] = useState(null), [pick, setPick] = useState(null)
  useEffect(() => { let on = true; import('../lib/astro.js').then(m => on && setAstro(m)).catch(() => on && onClose()); return () => { on = false } }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const day = useMemo(() => { const [y, m, d] = date.split('-').map(Number), n = new Date(y, m - 1, d + 1); return { date: `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`, name: n.toLocaleDateString('en-US', { weekday: 'long' }) } }, [date])
  const read = useMemo(() => astro && astro.reading({ date: day.date, birth }), [astro, day.date, birth])
  const spot = (lon, r) => { const a = (180 + lon - read.turn) * Math.PI / 180; return [Math.cos(a) * r, -Math.sin(a) * r] }
  const sky = useMemo(() => read && spread(read.sky, 10), [read]), yours = useMemo(() => read && spread(read.yours, 11), [read])
  const dot = (p, own) => { const [x, y] = spot(p.at, own ? R.yours : R.sky), id = (own ? 'y' : 's') + p.id, s = own ? 3.6 : SIZE[p.id] || 4.2, held = pick ? pick.key === id : read.top && (own ? read.top.to : read.top.by) === p.id
    return <g key={id} role="button" tabIndex={0} aria-label={p.under} data-body={id} className={`pl-body${held ? ' on' : ''}${own ? ' own' : ''}`} style={{ '--c': COLOR[p.id], '--d': `${(p.at % 7) * -.6}s` }} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
      onClick={e => { e.stopPropagation(); setPick(pick?.key === id ? null : { ...p, key: id }) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.dispatchEvent(new MouseEvent('click', { bubbles: true })) }}>
      <circle r="13" fill="transparent" /><circle className="halo" r={s * 2.3} /><circle className="core" r={s} /></g> }
  const from = read?.top && !pick && sky.find(p => p.id === read.top.by), to = from && yours.find(p => p.id === read.top.to), say = pick ? pick : read && { text: read.main, under: read.under }
  return <div className="pl" data-testid="pool" onClick={e => { e.stopPropagation(); onClose() }}>
    <div className="pl-water" role="dialog" aria-label={`${day.name}’s horoscope`} onClick={e => { e.stopPropagation(); setPick(null) }}>
      <i /><i /><i />
      {read && <svg viewBox="-180 -180 360 360" data-testid="pool-chart" data-turn={Math.round(read.turn)}>
        <circle r="146" className="ring" /><circle r="123" className="ring" />
        {astro.SIGNS.map((name, k) => { const [x, y] = spot(k * 30, 146), [a, b] = spot(k * 30, 172), mid = spot(k * 30 + 15, R.name), t = Math.atan2(mid[1], mid[0]) * 180 / Math.PI + 90, up = mid[1] > 0
          return <g key={name}><path d={`M${x} ${y}L${a} ${b}`} className="ring" /><text transform={`translate(${mid[0].toFixed(1)} ${mid[1].toFixed(1)}) rotate(${(up ? t + 180 : t).toFixed(1)})`} dy="4">{name}</text></g> })}
        {to && <path className="tie" d={`M${spot(from.at, R.sky - 8)}L${spot(to.at, R.yours - 6)}`} />}
        {yours.map(p => dot(p, true))}{sky.map(p => dot(p, false))}
      </svg>}
      {say && <div className="pl-says" key={say.text + say.under} data-testid="horoscope"><b>{pick ? '' : day.name}</b><p>{say.text}</p><small>{say.under}</small>
        {!read.natal && !pick && <button type="button" data-testid="pool-birthday" onClick={e => { e.stopPropagation(); onBirthday() }}>Your birthday</button>}</div>}
    </div>
  </div>
}
