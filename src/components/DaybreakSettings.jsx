// Settings → Morning & night. The one place that says what's in good
// morning and goodnight, whether each is on, and whether Bloom uses the weather.
import { PARTS, partsOf, togglePart } from '../lib/daybreak.js'
import { CREDIT } from '../lib/weather.js'
import { CREDIT as FIRE } from '../lib/crackle.js'
import '../styles/daybreak.css'

const Switch = ({ on, onChange, label, testId }) => <button type="button" className={`db-switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} data-testid={testId} onClick={() => onChange(!on)}><i /></button>

function Group({ when, title, hint, on, onOn, parts, onParts, onShow }) {
  const mine = partsOf(parts, when), have = PARTS[when].filter(p => mine.includes(p.id)), rest = PARTS[when].filter(p => !mine.includes(p.id))
  const row = (p, inIt) => <li key={p.id} data-part={p.id}><span><b>{p.name}</b><small>{p.hint}</small></span>
    <button type="button" className={inIt ? 'out' : ''} data-testid={`db-${when}-${p.id}`} aria-label={`${inIt ? 'Remove' : 'Add'} ${p.name}`} onClick={() => onParts(togglePart(parts, when, p.id, !inIt))}>{inIt ? 'Remove' : 'Add'}</button></li>
  return <section className="db-group" data-testid={`db-group-${when}`}>
    <header><span><h3>{title}</h3><small>{hint}</small></span><Switch on={on} onChange={onOn} label={title} testId={`db-on-${when}`} /></header>
    {on && <>
      <ul>{have.map(p => row(p, true))}</ul>
      {rest.length > 0 && <><h4>You can add</h4><ul>{rest.map(p => row(p, false))}</ul></>}
      <button type="button" className="mind-link" data-testid={`db-show-${when}`} onClick={onShow}>Show it now</button>
    </>}
  </section>
}
const Pick = ({ label, value, options, onChange }) => <div className="db-pick" role="group" aria-label={label}><span>{label}</span><div>{options.map(([id, name]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>)}</div></div>

export default function DaybreakSettings({ daybreak }) {
  if (!daybreak) return null
  const { rules, f, setRules, show, where } = daybreak
  return <div className="db-settings" data-testid="daybreak-settings">
    <div className="page-title">Morning & night</div>
    <Group when="morning" title="Good morning" hint="Opens the first time you open Bloom each morning. Swipe down to close it." on={rules.morning} onOn={v => setRules({ morning: v })} parts={rules.parts} onParts={parts => setRules({ parts })} onShow={() => show('morning')} />
    <Group when="night" title="Goodnight" hint="The blob on Today thinks “Zzz” near bedtime. Tap it to open. It also sends a reminder half an hour before, and tells you which app to exit." on={rules.goodnight} onOn={v => setRules({ goodnight: v })} parts={rules.parts} onParts={parts => setRules({ parts })} onShow={() => show('night')} />
    {rules.goodnight && <p className="db-fine" style={{ margin: '-4px 4px 14px' }}><a href={FIRE.url} target="_blank" rel="noreferrer">{FIRE.text}</a>. <a href="./star-map-license.txt" target="_blank" rel="noreferrer">Stars from d3-celestial, by Olaf Frohn</a></p>}
    <section className="db-group" data-testid="db-weather">
      <header><span><h3>Weather</h3><small>For the clothes, the skies, and the temperature by the date.</small></span><Switch on={rules.weather} onChange={v => setRules({ weather: v })} label="Weather" testId="db-on-weather" /></header>
      {rules.weather && <>
        <Pick label="Degrees" value={f ? 'F' : 'C'} options={[['F', '°F'], ['C', '°C']]} onChange={v => setRules({ units: v })} />
        <Pick label="I usually feel" value={rules.lean} options={[['cold', 'Cold'], ['', 'In between'], ['warm', 'Warm']]} onChange={v => setRules({ lean: v })} />
        <p className="db-fine">{where} To get a forecast, your phone sends Open-Meteo that spot, rounded to about 7 miles. It doesn’t send your name or anything you’ve logged. <a href={CREDIT.url} target="_blank" rel="noreferrer">{CREDIT.text}</a></p>
      </>}
    </section>
  </div>
}
