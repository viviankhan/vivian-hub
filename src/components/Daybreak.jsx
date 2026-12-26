// Good morning and goodnight, and today's weather on its own (from the reading
// by the date). What each is made of is lib/daybreak.js PARTS, chosen in
// Settings → More → Morning & night (DaybreakSettings.jsx).
//
// Both are pages that fade one into the next, over a sky. The sky is the real one
// for the time and place (lib/nightSky.js skyNow): the sun only when it is up, the
// moon only when it is. They mirror each other: the morning opens on the sky and
// ends on what's ahead; the night opens on the day behind you and ends on the sky.
// Neither opens by itself.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SleepSheetClose } from './PromptCheckIn.jsx'
import { Scene } from './InsightPictures.jsx'
import NightSky from './NightSky.jsx'
import DayCoin, { askTilt, needsTiltPermission } from './DayCoin.jsx'
import { Icon } from './IconPicker.jsx'
import { Piece, WeatherPic } from './WeatherPics.jsx'
import { shownIconFor } from '../lib/glyphs.jsx'
import { nextQuote, daySignals } from '../lib/blobSays.js'
import { goodnightCoin, shortcutLink, shortcutRunLink } from '../lib/goodnight.js'
import { skyFor, skyNow, skyWords } from '../lib/nightSky.js'
import { CREDIT, PIECES, clock, dayHours, dayWeather, cloudOver, dayWords, degrees, nowWeather, whatToWear } from '../lib/weather.js'
import { hasOutfit, lastLike, neverPicked } from '../lib/daybreak.js'
import { getCurrentLocation } from '../lib/geofence.js'
import { giveSpot, useWeather } from '../lib/weatherStore.js'
import '../styles/blobs.css'
import '../styles/daybreak.css'

const longDay = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

// Focus stays inside, Escape closes, and focus goes back where it was.
export function useSheet(ref, onClose, screen) {
  const leave = useRef(onClose); leave.current = onClose
  useEffect(() => { const was = document.activeElement; return () => { try { was?.focus?.({ preventScroll: true }) } catch {} } }, [])
  useEffect(() => { ref.current?.querySelector('[data-autofocus]')?.focus({ preventScroll: true }) }, [screen])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); leave.current(); return }
      if (e.key !== 'Tab' || !ref.current) return
      const stops = [...ref.current.querySelectorAll('button, [href], input, textarea, [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled)
      if (!stops.length) return
      const first = stops[0], last = stops[stops.length - 1], at = document.activeElement
      if (!ref.current.contains(at)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && at === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
}

const still = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const WET = { snow: 'snow', rain: 'rain', ice: 'rain', storm: 'rain' }

// The weather, moving: on the opening of the morning and on the weather pages.
function Weather({ kind }) {
  const falls = WET[kind], n = kind === 'partly' ? 2 : kind === 'clear' ? 0 : 4
  return <div className="sk-wx" data-testid="sky-weather" data-weather={kind}>
    {n > 0 && <svg className="hz-clouds" viewBox="0 0 400 160" preserveAspectRatio="xMidYMin slice"><g>
      {[[40, 34, 1.1, .8], [238, 20, 1.35, .7], [150, 66, .9, .6], [330, 74, 1, .7]].slice(0, n).map(([x, y, k, o]) => <path key={x} opacity={o} transform={`translate(${x} ${y}) scale(${k})`} d="M-34 12Q-46 12 -46 2Q-46 -8 -34 -9Q-28 -24 -12 -22Q0 -34 14 -22Q32 -22 34 -8Q46 -6 46 3Q46 12 34 12Z" />)}
    </g></svg>}
    {kind === 'clear' && <i className="sk-rays" />}
    {falls && <span className={`hz-fall ${falls}`}>{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `-${(i * .61) % 9}s`, animationDuration: `${falls === 'snow' ? 9 + (i % 5) : 1.9 + (i % 4) * .25}s` }} />)}</span>}
  </div>
}

// Down the screen, in %: a low moon is under the words, over the hills; a high one is above them.
const moonTop = (up) => Math.round(up < 25 ? 66 - Math.max(0, up) / 25 * 20 : 16 - Math.min(35, up - 25) / 35 * 8)

// The sky outside right now. rise: it comes up from the night as it opens.
// veil: how much paper is over it, for reading on.
function Sky({ out, sky, rise = false, veil = 0, kind, weather, moonIn = false }) {
  const { phase, sun } = out, grey = kind && !['clear', 'partly'].includes(kind)
  return <div className={`sk ${phase}${rise ? ' rise' : ''}${grey ? ' grey' : ''}`} data-testid="sky" data-phase={phase} data-moon={phase !== 'day' && sky.moonUp ? '1' : ''} aria-hidden="true">
    {phase !== 'day' && <div className={`sk-stars${moonIn ? ' in' : ''}`} style={{ '--moon': `${moonTop(out.moon)}%` }}><NightSky sky={sky} zoom={Math.max(1, window.innerWidth / 338)} /></div>}
    {phase !== 'night' && <i className="sk-dawn" style={{ '--o': phase === 'day' ? 1 : Math.max(.12, 1 + sun / 12) }} />}
    {phase === 'day' && <><i className="sk-day" /><i className="sk-sun" data-testid="sky-sun" style={{ bottom: `calc(${Math.round(17 + Math.min(50, Math.max(0, sun)) / 50 * 28)}% - 40px)` }} /></>}
    <svg className="hz-hills" viewBox="0 0 400 90" preserveAspectRatio="none"><path className="far" d="M0 46Q70 12 150 38T300 30T400 40V90H0Z" /><path className="near" d="M0 68Q90 40 190 62T400 56V90H0Z" /></svg>
    <i className="sk-veil" style={{ opacity: veil }} />
    {weather && <Weather key={weather} kind={weather} />}
  </div>
}
const useSky = (wx, now) => useMemo(() => {
  const out = skyNow(now, wx.spot), cloud = cloudOver(wx.fc, now - 3600000, now + 3600000)
  return { out, sky: { ...skyFor(now - 3600000, now + 3600000, wx.spot), cloud, moonUp: out.moon > 0 } }
}, [wx.fc, wx.spot, Math.floor(now / 300000)])   // eslint-disable-line react-hooks/exhaustive-deps

// Pages that fade one into the next. Next, a swipe left, or the arrow keys go on;
// Back or a swipe right goes back. A page with `auto` goes on by itself, unless
// motion is reduced. A `late` page can't be gone back from and has no dot.
//   pages: [{ id, node, auto, late, tap, next: { label, testId, onClick }, left }]
function Flow({ label, testId, screenTestId, closeLabel, pages, sky, cls = () => '', onClose }) {
  const sheet = useRef(null), [at, setAt] = useState(pages[0].id), [was, setWas] = useState(null), touch = useRef(null)
  const i = Math.max(0, pages.findIndex(p => p.id === at)), page = pages[i], dots = pages.filter(p => !p.late)
  const to = (n) => { const p = pages[n]; if (!p || p.id === page.id) return; setWas(page.id); setAt(p.id) }
  const next = () => { page.next?.onClick?.(); if (!page.late) to(i + 1) }, back = () => { if (i > 0 && !page.late) to(i - 1) }
  const go = useRef({}); go.current = { next, back, on: () => to(i + 1), can: !page.next?.onClick && i < pages.length - 1 }
  useSheet(sheet, onClose, at)
  useEffect(() => { if (!was) return; const t = setTimeout(() => setWas(null), 800); return () => clearTimeout(t) }, [was, at])
  useEffect(() => { if (!page.auto || still()) return; const t = setTimeout(() => go.current.on(), page.auto); return () => clearTimeout(t) }, [at])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e) => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; if (e.key === 'ArrowRight' && go.current.can) go.current.next(); if (e.key === 'ArrowLeft') go.current.back() }
    document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey)
  }, [])
  const lift = (e) => {
    const s = touch.current, p = e.changedTouches[0]; touch.current = null
    if (!s || !p) return
    const dx = p.clientX - s.x, dy = p.clientY - s.y
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (dx < 0 && go.current.can) next(); else if (dx > 0) back()
  }
  const n = page.next || { label: 'Next', testId: 'flow-next' }
  return <div className="db-screen" data-testid={screenTestId}>
    {sky?.(page.id)}
    <div ref={sheet} className={`db ${cls(page.id)}`} role="dialog" aria-modal="true" aria-label={label(page.id)} data-testid={testId} data-page={page.id}
      onTouchStart={e => { touch.current = e.touches.length === 1 && !e.target.closest('input') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null }} onTouchEnd={lift}>
      <SleepSheetClose onClose={onClose} label={closeLabel} />
      <div className="fl-stage">
        {pages.filter(p => p.id === page.id || p.id === was).map(p => { const on = p.id === page.id
          return <div key={p.id} className={`fl-page ${on ? 'in' : 'out'}`} data-step={p.id} aria-hidden={on ? undefined : true} inert={on ? undefined : ''} onClick={on && p.tap && go.current.can ? (e) => { if (!e.target.closest('button, a, input')) next() } : undefined}><div className="fl-in">{p.node}</div></div> })}
      </div>
      <div className="fl-bar">
        <span className="fl-side">{page.left || (i > 0 && !page.late && <button type="button" className="mind-link" data-testid="flow-back" onClick={back}>Back</button>)}</span>
        {!page.late && dots.length > 1 && <span className="fl-dots" role="img" aria-label={`Page ${i + 1} of ${dots.length}`}>{dots.map(p => <i key={p.id} className={p.id === page.id ? 'on' : ''} />)}</span>}
        <button type="button" className="rail-log fl-next" data-autofocus data-testid={n.testId} {...n.data} onClick={next}>{n.label}</button>
      </div>
    </div>
  </div>
}

export const Quote = ({ quote, testId }) => quote && <figure className="gn-quote" data-testid={testId}><blockquote>“{quote.text}”</blockquote><figcaption>{quote.who}, {quote.where}</figcaption></figure>
// The morning's quote stays the same if you open it again that day.
function morningQuote(date, signals) {
  try { const was = JSON.parse(localStorage.getItem('bloom_morning_quote') || 'null'); if (was?.date === date && was.quote?.text) return was.quote } catch {}
  const quote = nextQuote(signals)
  try { localStorage.setItem('bloom_morning_quote', JSON.stringify({ date, quote })) } catch {}
  return quote
}

const Credit = () => <a className="wx-credit" href={CREDIT.url} target="_blank" rel="noreferrer">{CREDIT.text}</a>
const Pieces = ({ list, testId }) => list.length > 0 && <ul className="wx-pieces" data-testid={testId}>{list.map(p => <li key={p.id} data-id={p.id}><Piece id={p.id} size={62} /><b>{p.name}</b>{p.why && <span>{p.why}</span>}</li>)}</ul>

// No forecast yet, and why. The one thing that can be done about it is a button.
function NoWeather({ state, onSpot }) {
  const [said, setSaid] = useState('')
  const give = async () => { setSaid('Finding where you are…'); try { giveSpot(await getCurrentLocation({ enableHighAccuracy: false })); setSaid(''); onSpot?.() } catch { setSaid('Your phone didn’t give a location. You can allow it for Bloom in the phone’s settings.') } }
  return <div className="wx-none" data-testid="wx-none">
    <p>{state === 'nowhere' ? 'Bloom doesn’t know where to look up the weather.' : state === 'failed' ? 'The forecast didn’t load. Bloom tries again every few minutes.' : 'Getting the forecast…'}</p>
    {state === 'nowhere' && <button type="button" className="rail-log" data-testid="wx-here" onClick={give}>Use where I am now</button>}
    {said && <p>{said}</p>}
  </div>
}

function WeatherHead({ wx, date, day, now, f, title }) {
  const cur = now ? nowWeather(wx.fc, now) : null, words = dayWords(day, { f, now })
  return <div className="wx-head">
    <WeatherPic kind={cur?.kind || day.kind} day={cur ? cur.day : true} size={58} />
    <div><strong data-testid="wx-temp">{cur ? degrees(cur.temp, f) : (degrees(day.lo, f) === degrees(day.hi, f) ? degrees(day.hi, f) : `${degrees(day.lo, f)} to ${degrees(day.hi, f)}`)}</strong><span data-testid="wx-words">{(title ? [title, ...words] : words).map((w, i, l) => <span key={w}><i>{w}{i < l.length - 1 ? ' ·' : ''}</i> </span>)}</span></div>
  </div>
}

// Today's weather with what to wear: what you picked last night if you did,
// then anything the weather asks for that isn't in it.
export function WeatherPart({ wx, date, now, prefs, outfits, onSpot }) {
  const day = useMemo(() => dayWeather(wx.fc, ...dayHours(date, now)), [wx.fc, date, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!day) return <NoWeather state={wx.state} onSpot={onSpot} />
  const suits = whatToWear(day, { lean: prefs.lean, f: prefs.f, never: neverPicked(outfits) }), mine = outfits?.[date], picked = hasOutfit(mine)
  const rest = picked ? suits.filter(p => !mine.items.includes(p.id) && !['tee', 'longsleeve', 'sweater', 'shorts'].includes(p.id)) : suits
  return <div className="wx" data-testid="wx">
    <WeatherHead wx={wx} date={date} day={day} now={now} f={prefs.f} />
    {picked && <><h3>You picked</h3>{mine.note && <p className="wx-note" data-testid="wx-picked-note">{mine.note}</p>}<Pieces testId="wx-picked" list={mine.items.filter(id => PIECES[id]).map(id => ({ id, name: PIECES[id] }))} /></>}
    {rest.length > 0 && <><h3>{picked ? 'Also for this weather' : 'What suits it'}</h3><Pieces testId="wx-wear" list={rest} /></>}
    <Credit />
  </div>
}

const KIND_ICON = { run: 'glyph:clock', free: 'glyph:leaf', last: 'glyph:check' }
export function AheadPart({ list }) {
  if (!list.length) return <p className="db-quiet" data-testid="ahead">Nothing with a time is left today.</p>
  return <ol className="ahead" data-testid="ahead">{list.map(x => <li key={x.kind + x.at} data-kind={x.kind}>
    <span className="ahead-pic">{x.kind === 'wet' ? <WeatherPic kind={/snow/i.test(x.text) ? 'snow' : 'rain'} size={24} /> : <Icon value={x.icon || (x.title && shownIconFor(x.title, null, null)) || KIND_ICON[x.kind] || 'glyph:star'} size={20} />}</span>
    <span>{x.text}</span></li>)}</ol>
}

const Part = ({ id, title, children }) => <section className="db-part" data-part={id}>{title && <h2>{title}</h2>}{children}</section>

// ── Good morning ──────────────────────────────────────────────
export function MorningSheet({ date, now, parts, ahead, signals, sleep, prefs, outfits, onSpot, onDone, onClose, onEdit }) {
  const wx = useWeather(), has = (id) => parts.includes(id), { out, sky } = useSky(wx, now)
  const [quote] = useState(() => (has('quote') ? morningQuote(date, daySignals({ ...signals, hour: 8 })) : null))
  const cur = nowWeather(wx.fc, now), day = dayWeather(wx.fc, ...dayHours(date, now)), sun = wx.fc?.sun[date], sees = has('sunrise')
  const pages = [
    { id: 'hello', auto: sees ? 5600 : 2600, tap: true, node: <div className="db-hello"><h1>Good morning</h1><p>{longDay(date)}{sees && sun ? ` · Sunrise ${clock(sun.rise)}` : ''}</p></div> },
    has('quote') && { id: 'quote', tap: true, node: <Part id="quote"><Quote quote={quote} testId="morning-quote" /></Part> },
    has('weather') && { id: 'weather', node: <Part id="weather" title="Weather"><WeatherPart wx={wx} date={date} now={now} prefs={prefs} outfits={outfits} onSpot={onSpot} /></Part> },
    has('ahead') && { id: 'ahead', node: <Part id="ahead" title="What’s ahead"><AheadPart list={ahead} /></Part> },
    has('sleep') && { id: 'sleep', node: <Part id="sleep" title="Last night"><p className="db-quiet" data-testid="morning-sleep">{sleep || 'No sleep times recorded for last night.'}</p></Part> },
  ].filter(Boolean)
  const end = pages.at(-1)
  end.next = { label: 'Start the day', testId: 'morning-done', onClick: onDone }; end.auto = 0
  end.node = <>{end.node}<button type="button" className="mind-link db-edit" data-testid="morning-edit" onClick={onEdit}>Change what’s here</button></>
  return <Flow label={() => 'Good morning'} testId="morning" screenTestId="morning-scrim" closeLabel="Close good morning" pages={pages} onClose={onClose}
    cls={(id) => (id === 'hello' && sees && out.phase !== 'day' ? 'dark' : '')}
    sky={(id) => (sees || id === 'weather') && <Sky out={out} sky={sky} rise={sees} kind={cur?.kind} veil={id === 'hello' ? 0 : .97} moonIn weather={id === 'hello' ? cur?.kind !== 'clear' && cur?.kind : id === 'weather' && has('weather') ? (day?.wet[0]?.kind || cur?.kind) : null} />} />
}

// ── Today's weather, on its own ───────────────────────────────
export function WeatherSheet({ date, today, now, prefs, outfits, onSpot, onClose }) {
  const sheet = useRef(null), wx = useWeather()
  useSheet(sheet, onClose)
  const later = date === today && new Date(now).getHours() >= 17 ? new Date(now + 86400000) : null
  const key = later && `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}`, next = key && dayWeather(wx.fc, ...dayHours(key, now))
  return <div className="mind-scrim" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div ref={sheet} className="mind-sheet" role="dialog" aria-modal="true" aria-label="Weather" data-testid="weather-sheet">
      <SleepSheetClose onClose={onClose} label="Close weather" />
      <div className="mind-kicker">{longDay(date)}</div>
      <WeatherPart wx={wx} date={date} now={date === today ? now : 0} prefs={prefs} outfits={outfits} onSpot={onSpot} />
      {next && <WeatherHead wx={wx} date={key} day={next} f={prefs.f} title="Tomorrow" />}
    </div>
  </div>
}

// ── The day, in the pictures Insights uses ────────────────────
function DayPictures({ items }) {
  const box = useRef(null), [w, setW] = useState(0)
  useLayoutEffect(() => { const see = () => setW(Math.round(box.current?.clientWidth || 0)); see(); const o = new ResizeObserver(see); o.observe(box.current); return () => o.disconnect() }, [])
  if (!items.length) return <span ref={box} hidden />
  const h = items.length > 8 ? 330 : items.length > 4 ? 280 : items.length > 1 ? 210 : 150
  return <div ref={box} className="living gn-pics" data-testid="goodnight-pictures" data-count={items.length} role="img" aria-label={`Today: ${items.map(x => (x.sub ? `${x.label} ${x.sub}` : x.label)).join(', ')}`} style={{ minHeight: h }}>
    {w > 0 && <Scene items={items} w={w} h={h} most={150} animate />}
  </div>
}

// ── What to wear tomorrow ─────────────────────────────────────
// Tap pictures, or say it in words. Saved as you go, and there in the morning.
export function OutfitPart({ date, day, prefs, outfits, onOutfit }) {
  const mine = outfits?.[date] || { items: [], note: '' }, [all, setAll] = useState(false), [note, setNote] = useState(mine.note)
  const suits = whatToWear(day, { lean: prefs.lean, f: prefs.f, never: neverPicked(outfits) }), like = lastLike(outfits, day, date)
  const save = (patch) => onOutfit(date, { items: mine.items, note: note.trim(), ...patch, shown: suits.map(s => s.id), ...(day ? { lo: day.feelsLo, hi: day.feelsHi } : {}) })
  const flip = (id) => save({ items: mine.items.includes(id) ? mine.items.filter(x => x !== id) : [...mine.items, id] })
  const order = [...suits.map(s => s.id), ...mine.items.filter(id => !suits.some(s => s.id === id)), ...Object.keys(PIECES).filter(id => !suits.some(s => s.id === id) && !mine.items.includes(id))]
  const first = suits.length + mine.items.filter(id => !suits.some(s => s.id === id)).length
  const ids = all || !first ? order : order.slice(0, first)
  return <div data-testid="outfit">
    {like && !hasOutfit(mine) && <button type="button" className="outfit-like" data-testid="outfit-like" onClick={() => { setNote(like.note); save({ items: like.items, note: like.note }) }}>
      <b>Same as {new Date(like.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</b><span>{like.note || like.items.map(id => PIECES[id]).filter(Boolean).join(', ')}. The forecast was about the same.</span></button>}
    <div className="wx-pieces" role="group" aria-label="What to wear tomorrow">{ids.map(id => <button key={id} type="button" data-id={id} aria-pressed={mine.items.includes(id)} onClick={() => flip(id)}><Piece id={id} size={56} /><b>{PIECES[id]}</b></button>)}</div>
    {!all && first > 0 && <button type="button" className="mind-link" data-testid="outfit-more" onClick={() => setAll(true)}>More clothes</button>}
    <input className="rail-emo-input outfit-note" value={note} maxLength={140} data-testid="outfit-note" aria-label="Outfit, in words" placeholder="Or in words: green sweater, black jeans" onChange={e => setNote(e.target.value)} onBlur={() => { if (note.trim() !== mine.note) save({}) }} />
  </div>
}

// ── Goodnight (lib/goodnight.js) ──────────────────────────────
export function GoodnightSheet({ recap, saved, parts, pictures = [], next = null, shortcut = '', alarm = null, prefs, outfits, onOutfit, onSpot, onGoodnight, onPick, onSkip, onClose, onEdit }) {
  const wx = useWeather(), has = (id) => parts.includes(id), now = Date.now(), { out, sky } = useSky(wx, now)
  // A coin already saved keeps its symbol, and its finished-day look as a
  // memento; "Everything you planned is done" is only said while it is true
  // now (lib/goodnight.js goodnightCoin).
  const [badge, setBadge] = useState(() => goodnightCoin(saved, recap).badge)
  // A new quote each time the sheet opens, fitted to the day (lib/blobSays.js).
  const [quote] = useState(() => (has('quote') && recap.signals ? nextQuote(daySignals({ ...recap.signals, hour: new Date().getHours() })) : null))
  const [picking, setPicking] = useState(false)
  const [tilt, setTilt] = useState(() => (needsTiltPermission() ? 'ask' : 'none'))
  const pick = (c) => { const n = { ...c, metal: badge.metal, full: badge.full }; setBadge(n); onPick(n) }
  // Done closes the sheet and, when a Shortcut is named in settings, opens it.
  // An alarm Shortcut comes first: it is handed the wake time ('7:30 AM') and
  // sets the iPhone alarm (it can end by running the sleep Shortcut too).
  const done = () => {
    onClose()
    const link = alarm ? shortcutRunLink(alarm.name, alarm.label) : shortcut ? shortcutLink(shortcut) : ''
    if (link) { try { window.location.href = link } catch {} }
  }
  const day = next ? dayWeather(wx.fc, ...dayHours(next.date, now)) : null, sees = has('sunset'), light = sees && out.phase === 'day'
  const word = <div className="gn-word" data-testid="goodnight-word">Sleep tight</div>, sun = wx.fc?.sun[recap.date]
  const over = light ? (sun && sun.set > now ? `Sunset ${clock(sun.set)}` : '') : sky.moonUp ? skyWords(sky, clock)[0] : ''
  const alone = sees && has('coin') && !still()      // "Sleep tight" has the sky to itself, then fades to the coin
  const shut = { label: 'Done', testId: 'goodnight-close', onClick: done, data: { 'data-shortcut': (alarm ? alarm.name : shortcut) || undefined, 'data-alarm': alarm ? alarm.label : undefined } }
  const coin = has('coin') && <>
    <div className="gn-coin" data-testid="goodnight-coin"><DayCoin key={tilt} glyph={badge.glyph} metal={badge.metal} date={recap.date} full={badge.full === true} size={132} live /></div>
    {goodnightCoin(saved, recap).saysDone && <p className="gn-full" data-testid="goodnight-full">Everything you planned is done.</p>}
    <p className="gn-why" data-testid="goodnight-saved">Saved to your calendar.</p>
    {picking && <div className="gn-picks" role="group" aria-label="Symbol">
      {recap.choices.map(c => (
        <button key={c.glyph} type="button" className={`gn-pick ${c.glyph === badge.glyph ? 'on' : ''}`} aria-pressed={c.glyph === badge.glyph} onClick={() => pick(c)}>
          <Icon value={c.glyph} size={22} /><span>{c.why}</span>
        </button>
      ))}
    </div>}
    <div className="mind-links">
      {!picking && <button type="button" className="mind-link" data-testid="goodnight-change" onClick={() => setPicking(true)}>Change symbol</button>}
      {tilt === 'ask' && <button type="button" className="mind-link" data-testid="goodnight-tilt" onClick={async () => setTilt((await askTilt()) ? 'on' : 'no')}>Enable tilt</button>}
    </div>
  </>
  const says = has('quote') && (recap.lift ? <p className="gn-lift" data-testid="goodnight-lift">{recap.lift}</p> : quote && <Quote quote={quote} testId="goodnight-quote" />)
  const pages = [
    has('day') && { id: 'day', node: <Part id="day" title="Your day">
      <DayPictures items={pictures} />
      {recap.lines.length > 0 && <ul className="mind-list" data-testid="goodnight-lines">{recap.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      {!pictures.length && !recap.lines.length && <p className="db-quiet">Nothing was logged today.</p>}
    </Part> },
    next && has('tomorrow') && { id: 'tomorrow', node: <Part id="tomorrow" title="Tomorrow">
      {day ? <><WeatherHead wx={wx} date={next.date} day={day} f={prefs.f} /><Credit /></> : wx.state !== 'off' && <NoWeather state={wx.state} onSpot={onSpot} />}
      <p className="db-quiet" data-testid="tomorrow-first">{next.first?.text || 'Nothing with a time is planned yet.'}</p>
    </Part> },
    next && has('outfit') && { id: 'outfit', node: <Part id="outfit" title="What to wear tomorrow"><OutfitPart date={next.date} day={day} prefs={prefs} outfits={outfits} onOutfit={onOutfit} /></Part> },
    says && { id: 'quote', node: <Part id="quote">{says}</Part> },
  ].filter(Boolean)
  if (!pages.length) pages.push({ id: 'day', node: null })
  const end = pages.at(-1)
  pages[0].node = <><div className="mind-kicker">{longDay(recap.date)}</div>{pages[0].node}</>
  pages[0].left = <button type="button" className="mind-link" data-testid="goodnight-skip" onClick={onSkip}>Not tonight</button>
  end.next = { label: 'Goodnight', testId: 'goodnight-go', onClick: () => onGoodnight(has('coin') ? badge : null) }
  end.node = <>{end.node}<button type="button" className="mind-link db-edit" data-testid="goodnight-edit" onClick={onEdit}>Change what’s here</button></>
  if (alone || !has('coin')) pages.push({ id: 'night', late: true, auto: alone ? 5200 : 0, next: shut, node: <>{word}{sees && over && <p className="gn-over" data-testid="goodnight-over">{over}</p>}</> })
  if (has('coin')) pages.push({ id: 'coin', late: true, next: shut, node: <>{!alone && word}{coin}</> })
  const after = (id) => id === 'night' || id === 'coin'
  return <Flow label={(id) => (after(id) ? 'Goodnight' : 'Your day')} testId="goodnight" screenTestId="goodnight-scrim" pages={pages} onClose={onClose}
    cls={(id) => `gn-sheet ${after(id) && !(id === 'night' && light) ? 'night' : ''}`}
    sky={(id) => <>
      {sees && <Sky out={out} sky={sky} kind={nowWeather(wx.fc, now)?.kind} veil={after(id) ? 0 : .97} moonIn={after(id)} weather={id === 'tomorrow' ? day?.kind : null} />}
      {!sees && id === 'tomorrow' && day && <Weather kind={day.kind} />}
      <i className="fl-dark" style={{ opacity: id === 'coin' ? (sees && !light ? .55 : 1) : id === 'night' && !sees ? 1 : 0 }} />
    </>} />
}
