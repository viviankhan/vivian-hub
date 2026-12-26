// Settings → More → Your name: what Bloom calls you, and your pronouns.
import { useState } from 'react'
import { SETS, called } from '../lib/callYou.js'
import '../styles/daybreak.css'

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
  </div>
}
