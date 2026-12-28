// Settings → Your name: what Bloom calls you, your pronouns, and when and where you were born.
import { useEffect, useState } from 'react'
import DateField from './DateField.jsx'
import TimeField from './TimeField.jsx'
import { findPlaces } from '../lib/birthPlace.js'
import { SETS, called } from '../lib/callYou.js'
import '../styles/daybreak.css'

// For the horoscope in the campfire's puddle. A birthday is enough; the time and the place add the moon and the rising sign.
function Birth({ birth, onBirth }) {
  const [text, setText] = useState(birth?.place?.name || ''), [found, setFound] = useState([]), [none, setNone] = useState('')
  const keep = (patch) => onBirth({ date: '', time: '', place: null, ...birth, ...patch })
  // A birthday typed with two digits for the year is never in the future.
  const past = (d) => { const now = new Date(), today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; return d > today ? `${+d.slice(0, 4) - 100}${d.slice(4)}` : d }
  useEffect(() => {
    if (text.trim().length < 3 || text === birth?.place?.name) { setFound([]); setNone(''); return }
    const c = new AbortController(), t = setTimeout(() => findPlaces(text, c.signal).then(l => { setFound(l); setNone(l.length ? '' : 'No place by that name.') }).catch(() => { if (!c.signal.aborted) setNone('Couldn’t look that up right now.') }), 450)
    return () => { clearTimeout(t); c.abort() }
  }, [text])   // eslint-disable-line react-hooks/exhaustive-deps
  return <section className="db-group call-you" data-testid="call-birth">
    <p className="call-say small">When you were born</p>
    <div className="call-born"><DateField className="rail-emo-input" value={birth?.date || ''} placeholder="Birthday" aria-label="Birthday" data-testid="birth-date" onChange={d => keep({ date: d ? past(d) : '' })} />
      <TimeField className="rail-emo-input" value={birth?.time || ''} placeholder="Time" aria-label="Time of birth" data-testid="birth-time" onChange={t => keep({ time: t || '' })} /></div>
    <input className="rail-emo-input" value={text} maxLength={60} placeholder="City" aria-label="City of birth" data-testid="birth-place" autoComplete="off" onChange={e => { setText(e.target.value); if (birth?.place) keep({ place: null }) }} />
    {found.length > 0 && <div className="call-found">{found.map(p => <button key={`${p.lat},${p.lng}`} type="button" onClick={() => { keep({ place: p }); setText(p.name); setFound([]) }}>{p.name}</button>)}</div>}
    {none && <p className="db-hint">{none}</p>}
  </section>
}

export default function CallYou({ you, onYou }) {
  const [nick, setNick] = useState(you?.nick || ''), [own, setOwn] = useState(SETS.some(s => s[0] === you?.pronouns) ? '' : you?.pronouns || '')
  if (!you) return null
  const keep = (patch) => onYou({ ...you, nick, ...patch })
  return <div className="db-settings" data-testid="call-you">
    <div className="page-title">Your name</div>
    <section className="db-group call-you">
      <p className="call-say" data-testid="call-say">{called('Good morning', nick)}</p>
      <input className="rail-emo-input" value={nick} maxLength={24} placeholder="Nickname" aria-label="Nickname" data-testid="call-nick" autoComplete="off" onChange={e => { setNick(e.target.value); onYou({ ...you, nick: e.target.value }) }} />
      <div className="call-set" role="group" aria-label="Pronouns">{SETS.map(([id]) => <button key={id} type="button" aria-pressed={you.pronouns === id} data-testid={`call-${id.split('/')[0]}`} onClick={() => { setOwn(''); keep({ pronouns: you.pronouns === id ? '' : id }) }}>{id}</button>)}
        <input className="rail-emo-input" value={own} maxLength={30} placeholder="Or type yours" aria-label="Pronouns, typed" data-testid="call-own" autoCapitalize="off" autoComplete="off" onChange={e => { setOwn(e.target.value); keep({ pronouns: e.target.value }) }} /></div>
      <p className="db-hint">Sent with what you ask the Assistant.</p>
    </section>
    <Birth birth={you.birth} onBirth={(birth) => keep({ birth })} />
  </div>
}
