// Good morning and goodnight, and today's weather on its own (from the reading
// by the date). What each is made of is lib/daybreak.js PARTS, chosen in
// Settings → Morning & night (DaybreakSettings.jsx).
//
// One picture and at most one short line a page; the rest is a tap away.
// Both are pages that fade one into the next, over a sky. The sky is the real one
// for the time and place (lib/nightSky.js skyNow): the sun only when it is up, the
// moon only when it is. They mirror each other: the morning opens on the sky and
// ends on what's ahead; the night opens on the day behind you and ends on the sky.
// Neither opens by itself.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { SleepSheetClose } from './PromptCheckIn.jsx'
import { Moon } from './NightSky.jsx'
import LiveSky from './LiveSky.jsx'
import Campfire from './Campfire.jsx'
import CampLife from './CampLife.jsx'
import Water from './Water.jsx'
import Breath, { BREATH_MS } from './Breath.jsx'
import { talkNow, tapsOpen } from '../lib/bedtimeStory.js'
import { cloudSays, voiceOf } from '../lib/cloudSays.js'
import { emotionMeta, moodMeta } from '../lib/wellness.js'
import { saysWorth, stuffName, valueOf } from '../lib/coinJar.js'
import { campNow } from '../lib/camp.js'
import { audio } from '../lib/sounds.js'
import { crackleOn, playCrackle, setCrackleOn, unlock } from '../lib/crackle.js'
import { groundNow } from '../lib/ground.js'
import { Outfit } from './Clothes.jsx'
import { PieceEditor, Rack, useCloset } from './Wardrobe.jsx'
import { mineOf, piecesOf, putOn, rackOf } from '../lib/wardrobe.js'
import DayCoin, { askTilt, needsTiltPermission } from './DayCoin.jsx'
import { Icon } from './IconPicker.jsx'
import { startFirstUp, useFirstUp } from '../lib/firstUp.js'
import { skyHeight, skyLook } from '../lib/skyLook.js'
import { shownIconFor } from '../lib/glyphs.jsx'
import { nextQuote, daySignals } from '../lib/blobSays.js'
import { shortcutLink, shortcutRunLink } from '../lib/goodnight.js'
import { skyFor, skyNow, skyWords } from '../lib/nightSky.js'
import { CREDIT, clock, dayHours, dayWeather, dayWords, degrees, nowWeather, wearLine, whatToWear } from '../lib/weather.js'
import { hasOutfit, lastLike, neverPicked } from '../lib/daybreak.js'
import { getCurrentLocation } from '../lib/geofence.js'
import { SkyLines, useRealSky } from './RealSky.jsx'
import { giveSpot, useWeather } from '../lib/weatherStore.js'
import '../styles/blobs.css'
import '../styles/daybreak.css'

const weekday = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })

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
// What's outside now. The sun and moon are only there when they are up.
const useSky = (wx, now) => useMemo(() => {
  const out = skyNow(now, wx.spot), day = out.phase === 'day'
  return { out, sky: skyFor(now - 3600000, now + 3600000, wx.spot), sun: day ? skyHeight(out.sun) : null, moon: !day && out.moon > 0 ? skyHeight(out.moon) : null }
}, [wx.spot, Math.floor(now / 300000)])   // eslint-disable-line react-hooks/exhaustive-deps
const lookOf = (outside, w) => skyLook({ ...outside.out, kind: w?.kind || 'clear', heavy: w?.heavy, windy: w?.windy })
// clear: a page that is all sky. On the others the moon steps back behind the words.
// real: the sky as it really is (RealSky.jsx): then the moon is where it's up, lit from the sun's side.
function Outside({ outside, look, clear, rise, real }) {
  const id = 'm' + useId().replace(/:/g, ''), { sky } = outside, m = real && real.map
  const y = (p) => p ? 1 - p[1] / real.h : null, sun = m && m.sun ? y(m.sun) : outside.sun, moon = m ? (outside.sun == null ? y(m.moon) : null) : real === null ? null : outside.moon, x = m && moon != null ? m.moon[0] / real.w : .5
  const right = (sky.angle < 180) !== sky.south, lean = m ? (sky.lit > .97 ? m.north : m.lit - (right ? 0 : 180)) : null
  return <>
    <LiveSky look={look} sun={sun} moon={moon} rise={rise ? skyLook({ phase: 'night' }) : null} moonX={x} real={real === false ? undefined : real} />
    {moon != null && <div className={`sk-moon${clear ? '' : ' back'}${look.cover > .6 ? ' veiled' : ''}`} style={{ top: `${(1 - moon) * 100}%`, left: `${x * 100}%` }}><Moon id={id} sky={sky} lean={lean} /></div>}
  </>
}

const Chevron = ({ back }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={back ? 'M14.5 5.5L8 12l6.5 6.5' : 'M9.5 5.5L16 12l-6.5 6.5'} /></svg>

// Pages that fade one into the next. Next, a swipe left, or the arrow keys go on;
// Back or a swipe right goes back. A swipe down closes it, like the ×. A page with `auto` goes on by itself, unless
// motion is reduced. A `late` page can't be gone back from and has no dot.
//   pages: [{ id, node, auto, late, tap, next: { label, testId, onClick }, left }]
function Flow({ label, testId, screenTestId, closeLabel, pages, sky, cls = () => '', onClose, onEdit }) {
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
  const n = page.next || { testId: 'flow-next' }
  return <div className="db-screen" data-testid={screenTestId}>
    {sky?.(page.id)}
    <div ref={sheet} className={`db ${cls(page.id)}`} role="dialog" aria-modal="true" aria-label={label(page.id)} data-testid={testId} data-page={page.id}
      onTouchStart={e => { touch.current = e.touches.length === 1 && !e.target.closest('input') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null }} onTouchEnd={lift}>
      <SleepSheetClose onClose={onClose} label={closeLabel} />
      {onEdit && !page.late && <button type="button" className="fl-edit" data-testid={`${testId}-edit`} aria-label="Change what’s here" onClick={onEdit}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 8h8M18 8h2M4 16h2M12 16h8" /><circle cx="15" cy="8" r="2.6" /><circle cx="9" cy="16" r="2.6" /></svg></button>}
      <div className="fl-stage">
        {pages.filter(p => p.id === page.id || p.id === was).map(p => { const on = p.id === page.id
          return <div key={p.id} className={`fl-page ${on ? 'in' : 'out'}`} data-step={p.id} aria-hidden={on ? undefined : true} inert={on ? undefined : ''} onClick={on && p.tap && go.current.can ? (e) => { if (!e.target.closest('button, a, input')) next() } : undefined}><div className="fl-in">{p.node}</div></div> })}
      </div>
      <div className="fl-bar">
        <span className="fl-side">{page.left || (i > 0 && !page.late && <button type="button" className="fl-round" data-testid="flow-back" aria-label="Back" onClick={back}><Chevron back /></button>)}</span>
        {!page.late && dots.length > 1 && <span className="fl-dots" role="img" aria-label={`Page ${i + 1} of ${dots.length}`}>{dots.map(p => <i key={p.id} className={p.id === page.id ? 'on' : ''} />)}</span>}
        <button type="button" className={n.label ? 'fl-word' : 'fl-round'} aria-label={n.label ? undefined : 'Next'} data-autofocus data-testid={n.testId} {...n.data} onClick={next}>{n.label || <Chevron />}</button>
      </div>
    </div>
  </div>
}

export const Quote = ({ quote, testId }) => quote && <figure className="gn-quote" data-testid={testId}><blockquote>“{quote.text}”</blockquote><figcaption>{quote.who}</figcaption></figure>
// The morning's quote stays the same if you open it again that day.
function morningQuote(date, signals) {
  try { const was = JSON.parse(localStorage.getItem('bloom_morning_quote') || 'null'); if (was?.date === date && was.quote?.text) return was.quote } catch {}
  const quote = nextQuote(signals)
  try { localStorage.setItem('bloom_morning_quote', JSON.stringify({ date, quote })) } catch {}
  return quote
}

const Credit = () => <a className="wx-credit" href={CREDIT.url} target="_blank" rel="noreferrer" aria-label={CREDIT.text}>Open-Meteo.com</a>

// No forecast yet, and why. The one thing that can be done about it is a button.
function NoWeather({ state, onSpot }) {
  const [said, setSaid] = useState('')
  const give = async () => { setSaid('One moment…'); try { giveSpot(await getCurrentLocation({ enableHighAccuracy: false })); setSaid(''); onSpot?.() } catch { setSaid('Location is off for Bloom in your phone’s settings.') } }
  return <div className="wx-none" data-testid="wx-none">
    {state === 'nowhere' ? <button type="button" className="fl-word" data-testid="wx-here" onClick={give}>Weather for where I am</button> : <p>{state === 'failed' ? 'No forecast right now.' : 'One moment…'}</p>}
    {said && <p>{said}</p>}
  </div>
}

// The temperature, the clothes laid out, and one line. Vivian (2026-12-27): "I should be
// able to click on the clothes to pick what I want to wear if I want instead of a whole
// screen dedicated to that". So a tap on a piece opens its category right under it, and
// left alone it's what suits the day. The temperature says more about the weather.
// Saved as you go, for the day it's about, and there in the morning.
const ADDS = ['boots', 'rainboots', 'umbrella', 'hat', 'gloves', 'scarf', 'sunglasses', 'sunscreen']
function WearPage({ wx, date, now, prefs, outfits, ahead = false, plain = false, first = '', onSpot, onOutfit }) {
  const [more, setMore] = useState(false), { wardrobe } = useCloset(), [rack, setRack] = useState(null), [fresh, setFresh] = useState([]), [edit, setEdit] = useState(null), [typed, setTyped] = useState(null), art = useRef(null)
  const day = useMemo(() => dayWeather(wx.fc, ...dayHours(date, now)), [wx.fc, date, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  const cur = ahead ? null : nowWeather(wx.fc, now), mine = outfits?.[date], picked = hasOutfit(mine) || !!mine?.whole
  const suits = whatToWear(day, { lean: prefs.lean, f: prefs.f, never: neverPicked(outfits, wardrobe) }).map(p => p.id)
  const kinds = picked ? piecesOf(mine.items, wardrobe).map(p => p.kind) : [], own = (k) => mineOf(k, wardrobe, outfits)
  // Yours, then only what the weather asks for that you'd carry or put on over it. Once
  // you've changed what's shown here, only what the weather asks for since then is added.
  const ids = picked ? [...mine.items, ...suits.filter(id => !kinds.includes(id) && ADDS.includes(id) && !(mine.whole && mine.shown?.includes(id))).map(own)] : suits.map(own), pieces = piecesOf(ids, wardrobe), names = pieces.map(p => p.name)
  const line = picked && mine.note ? mine.note : day ? `${wearLine(day, { lean: prefs.lean, ahead: ahead && !plain })}.` : '', like = !picked && rack != null ? lastLike(outfits, day, date) : null, bare = !pieces.length
  const save = (patch) => onOutfit(date, { items: ids, note: mine?.note || '', ...patch, whole: true, shown: suits, ...(day ? { lo: day.feelsLo, hi: day.feelsHi } : {}) })
  const open = (p) => { setMore(false); setRack(r => (r === rackOf(p.kind) ? null : rackOf(p.kind))); art.current?.closest('.fl-page')?.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }) }
  return <div className={`wx${rack != null ? ' picking' : ''}`} data-testid="wx" data-picked={picked ? '1' : undefined}>
    {day ? <button type="button" className="wx-temp" data-testid="wx-temp" aria-expanded={more} aria-label={`${degrees(cur ? cur.temp : day.hi, prefs.f)}. More about the weather`} onClick={() => setMore(!more)}>{degrees(cur ? cur.temp : day.hi, prefs.f)}</button> : <NoWeather state={wx.state} onSpot={onSpot} />}
    <div className="wx-art" data-testid="wx-art" ref={art}>
      {!bare ? <Outfit ids={ids} wardrobe={wardrobe} label={`What to wear: ${names.join(', ')}`} onPick={onOutfit ? open : null} />
        : rack == null && onOutfit && <button type="button" className="mind-link" data-testid="wx-pick" onClick={() => setRack('tops')}>Pick clothes</button>}
      {more && day && <button type="button" className="wx-more" data-testid="wx-more" onClick={() => setMore(false)}>{dayWords(day, { f: prefs.f, now: cur ? now : 0 }).map(w => <b key={w}>{w}</b>)}<i>{names.join(' · ')}</i></button>}
    </div>
    {rack != null ? <div className="wx-rack" data-testid="outfit">
      <Rack rack={rack} onRack={r => setRack(r || null)} picked={ids} suits={suits} outfits={outfits} pens={[...fresh, ...ids]} onPen={setEdit} onTap={id => save({ items: putOn(ids, id, wardrobe) })}
        onFound={(wear, isNew, all) => { setFresh(isNew); save({ items: wear.reduce((l, id) => (l.includes(id) ? l : putOn(l, id, all)), ids) }) }} />
      {like && <button type="button" className="mind-link" data-testid="outfit-like" onClick={() => save({ items: like.items, note: like.note })}>Same as {new Date(like.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</button>}
      <input className="rail-emo-input outfit-note" value={typed ?? mine?.note ?? ''} maxLength={140} data-testid="outfit-note" aria-label="Outfit, in words" placeholder="Or type it" onChange={e => setTyped(e.target.value)} onBlur={() => { if (typed != null && typed.trim() !== (mine?.note || '')) save({ note: typed.trim() }); setTyped(null) }} />
      <button type="button" className="rail-log" data-testid="outfit-save" onClick={() => { save({ note: (typed ?? mine?.note ?? '').trim() }); setTyped(null); setRack(null); setMore(true) }}>Save</button>
      {edit && wardrobe[edit] && <PieceEditor key={edit} id={edit} piece={wardrobe[edit]} onClose={() => setEdit(null)} />}
    </div> : <>
      {line && <p className="db-line" data-testid="wx-line">{line}</p>}
      {first && <p className={day ? 'db-small' : 'db-line'} data-testid="tomorrow-first">{first}</p>}
      {day && <Credit />}
    </>}
  </div>
}

// ── The day as a path ─────────────────────────────────────────
// A bead for each thing, spaced by when it is. Tap one to read it.
function DayPath({ beads, said, none = 'Nothing planned.' }) {
  const [at, setAt] = useState(() => beads.find(b => b.big)?.id ?? beads[0]?.id), on = beads.find(b => b.id === at) || beads[0]
  if (!on) return <p className="db-line" data-testid="ahead">{none}</p>
  const n = beads.length, t0 = beads[0].at, span = Math.max(1, beads[n - 1].at - t0), GAP = n > 1 ? Math.min(.17, .9 / (n - 1)) : 0
  const xs = beads.map(b => (n === 1 ? .5 : (b.at - t0) / span))
  for (let i = 1; i < n; i++) xs[i] = Math.max(xs[i], xs[i - 1] + GAP)
  for (let i = n - 1, cap = Math.max(1, 0); i >= 0; i--) { xs[i] = Math.min(xs[i], cap); cap = xs[i] - GAP }
  const pt = (x) => [7 + x * 86, 78 - Math.sin(Math.PI * (.08 + x * .84)) * 66]
  return <div data-testid="ahead" aria-label={said} role="group">
    <div className="path">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={`M${Array.from({ length: 41 }, (_, i) => pt(-.06 + i / 40 * 1.12).map(v => v.toFixed(2)).join(' ')).join('L')}`} /></svg>
      {beads.map((b, i) => { const [x, y] = pt(xs[i]); return <button key={b.id} type="button" className={`bead${b.big ? ' big' : ''}`} aria-pressed={b.id === on.id} aria-label={b.text} style={{ left: `${x}%`, top: `${y}%`, '--n': i }} onClick={() => setAt(b.id)}><Icon value={b.icon || shownIconFor(b.title, null, null) || 'glyph:star'} size={b.big ? 28 : 22} /></button> })}
    </div>
    <p className="db-line" data-testid="ahead-line" key={on.id}>{on.text.replace(/ ([AP]M)$/, '\u00a0$1')}</p>
  </div>
}

// ── Good morning ──────────────────────────────────────────────
// Words sit where the sun or moon isn't.
const Big = ({ text, nick, outside, testId, high = .5, children }) => <div className={`db-hello${Math.max(outside.sun ?? 0, outside.moon ?? 0) > high ? ' lower' : ''}`}><h1 data-testid={testId}>{text}{nick && <>,<br />{nick}</>}</h1>{children}</div>
// The clearing where the campfire was, in the morning: burnt down to ashes, the clouds
// gone with yesterday, the board of medals, and today's clothes if they were picked.
// The sun is where it really is, and before it's up the sky is brightest where it will be.
function MorningCamp({ outside, look, wx, now, date, on, clear, rise, weather, outfit, badges }) {
  const box = useRef(null), { wardrobe } = useCloset(), real = useRealSky({ box, now, spot: wx.spot, lit: outside.sky.lit, dawn: true }), up = real?.map?.sunUp
  const camp = campNow({ now, lat: wx.spot?.lat, weather, ground: groundNow(wx.fc, now, wx.spot?.lat), phase: outside.out.phase, out: true })
  const lit = look.sunOn || up == null || up < -12 ? look : { ...look, sunOn: (look.cover > .5 ? .3 : .85) * Math.min(1, (up + 12) / 11) }
  return <div ref={box} className={`am-camp${on ? '' : ' off'}`} data-testid="morning-camp" data-sun={up == null ? '' : Math.round(up)}>
    <Outside outside={outside} look={lit} clear={clear} rise={rise} real={real} />
    <div className="am-land" inert=""><Campfire camp={camp} /><CampLife camp={camp} date={date} outfit={outfit} wardrobe={wardrobe} badges={badges} checkins={[]} /></div>
  </div>
}

const FirstUp = ({ first, outside }) => <div className={`db-first${Math.max(outside.sun ?? 0, outside.moon ?? 0) > .5 ? ' lower' : ''}`} data-testid="morning-first">
  <span style={first.color ? { '--c': first.color } : undefined}>{first.icon && <Icon value={first.icon} size={40} color="currentColor" />}</span>
  <h1>{first.title}</h1><p className="db-line">Start now?</p>
</div>

export function MorningSheet({ date, now, parts, ahead, beads, signals, sleep, prefs, nick, outfits, badges, onOutfit, onSpot, onDone, onClose, onEdit }) {
  const wx = useWeather(), has = (id) => parts.includes(id), outside = useSky(wx, now), sees = has('sunrise')
  const [quote] = useState(() => (has('quote') ? morningQuote(date, daySignals({ ...signals, hour: 8 })) : null))
  const cur = nowWeather(wx.fc, now), day = dayWeather(wx.fc, ...dayHours(date, now)), look = (id) => lookOf(outside, id === 'weather' ? day || cur : cur)
  const shows = (id) => sees || id === 'weather'
  // The day's first task, last: "Start now?" and then Focus. It stays put once it's been seen.
  const up = useFirstUp(), kept = useRef(null); if (up) kept.current = up
  const first = kept.current
  const pages = [
    { id: 'hello', auto: sees ? 6200 : 2600, tap: true, node: <Big text="Good morning" nick={nick} outside={sees ? outside : {}} high={.66} /> },
    has('quote') && { id: 'quote', tap: true, node: <Quote quote={quote} testId="morning-quote" /> },
    has('weather') && { id: 'weather', node: <WearPage wx={wx} date={date} now={now} prefs={prefs} outfits={outfits} onOutfit={onOutfit} onSpot={onSpot} /> },
    has('ahead') && { id: 'ahead', node: <DayPath beads={beads} said={ahead.map(x => x.text).join(' ')} /> },
    has('sleep') && { id: 'sleep', node: <p className="db-line" data-testid="morning-sleep">{sleep || 'No sleep times for last night.'}</p> },
    first && { id: 'first', node: <FirstUp first={first} outside={sees ? outside : {}} /> },
  ].filter(Boolean)
  const end = pages.at(-1)
  end.next = { label: 'Start', testId: 'morning-done', onClick: () => { onDone(); if (first) startFirstUp(first.key) } }; end.auto = 0
  return <Flow label={() => 'Good morning'} testId="morning" screenTestId="morning-scrim" closeLabel="Close good morning" pages={pages} onClose={onClose} onEdit={onEdit}
    cls={(id) => `${shows(id) && look(id).ink === 'light' ? 'dark' : ''}${sees ? ' camped' : ''}`}
    sky={(id) => (sees ? <MorningCamp outside={outside} look={look(id)} wx={wx} now={now} date={date} weather={cur} outfit={outfits?.[date]} badges={badges} on={id === 'hello' || id === 'quote'} clear={id === 'hello'} rise={outside.out.phase !== 'night'} /> : shows(id) && <Outside outside={outside} look={look(id)} />)} />
}

// ── A day's weather, on its own ───────────────────────────────
export function WeatherSheet({ date, today, now, prefs, outfits, onOutfit, onSpot, onClose }) {
  const wx = useWeather(), outside = useSky(wx, now), cur = date === today ? nowWeather(wx.fc, now) : null, day = dayWeather(wx.fc, ...dayHours(date, now)), look = lookOf(outside, cur || day)
  return <Flow label={() => 'Weather'} testId="weather-sheet" closeLabel="Close weather" onClose={onClose} cls={() => (look.ink === 'light' ? 'dark' : '')}
    pages={[{ id: 'weather', late: true, next: { label: 'Done', testId: 'weather-done', onClick: onClose }, node: <WearPage wx={wx} date={date} now={now} prefs={prefs} outfits={outfits} onOutfit={onOutfit} ahead={date !== today} plain={date !== today} onSpot={onSpot} /> }]}
    sky={() => <Outside outside={outside} look={look} />} />
}

// ── Goodnight (lib/goodnight.js) ──────────────────────────────
// Vivian (2026-12-27): the last button "should say, campfire with an arrow. Then, when you get there, it shows
// you your medal, recaps your day, and says goodnight". So the pages are only what's ahead, and how the day
// went is at the fire, behind a tap on the medal (CampLife.jsx).
// Then (2026-12-28): it "didn't brief me on what was happening tomorrow". So tomorrow is briefed the way the
// morning briefs today: the clothes, then the same path of beads (DayPath, from lib/daybreak.js aheadFor).
//   next: { date, first, beads, ahead } for tomorrow
export function GoodnightSheet({ recap, parts, next = null, prefs, outfits, onOutfit, onSpot, onFire, onSkip, onClose, onEdit }) {
  const wx = useWeather(), has = (id) => parts.includes(id), now = Date.now(), outside = useSky(wx, now)
  // A new quote each time the sheet opens, fitted to the day (lib/blobSays.js).
  const [quote] = useState(() => (has('quote') && recap.signals ? nextQuote(daySignals({ ...recap.signals, hour: new Date().getHours() })) : null))
  const day = next ? dayWeather(wx.fc, ...dayHours(next.date, now)) : null, sees = has('sunset')
  const cur = nowWeather(wx.fc, now), look = (id) => lookOf(outside, id === 'tomorrow' ? day || cur : cur), shows = (id) => sees || id === 'tomorrow'
  const says = has('quote') && (recap.lift ? <p className="gn-lift" data-testid="goodnight-lift">{recap.lift}</p> : quote && <Quote quote={quote} testId="goodnight-quote" />)
  const path = next && has('ahead') ? { id: 'ahead', node: <DayPath beads={next.beads || []} said={(next.ahead || []).map(x => x.text).join(' ') || 'Nothing planned tomorrow.'} none="Nothing planned tomorrow." /> } : null
  const pages = [
    next && has('tomorrow') && { id: 'tomorrow', node: <WearPage wx={wx} date={next.date} now={now} prefs={prefs} outfits={outfits} ahead onOutfit={onOutfit} first={!path && next.first ? next.first.text.replace(' is first, at ', ', ').replace(/\.$/, '') : ''} onSpot={onSpot} /> },
    path,
    says && { id: 'quote', node: says },
  ].filter(Boolean)
  if (!pages.length) pages.push({ id: 'quote', node: null })
  pages[0].left = <button type="button" className="mind-link" data-testid="goodnight-skip" onClick={onSkip}>Not tonight</button>
  pages.at(-1).next = { label: <>Campfire <Chevron /></>, testId: 'goodnight-go', onClick: onFire }
  return <Flow label={() => 'Goodnight'} testId="goodnight" screenTestId="goodnight-scrim" pages={pages} onClose={onClose} onEdit={onEdit}
    cls={(id) => `gn-sheet ${shows(id) && look(id).ink === 'light' ? 'dark' : ''}`}
    sky={(id) => shows(id) && <Outside outside={outside} look={look(id)} />} />
}

// ── The day's end, at the fire ────────────────────────────────
// Your medal, held up, then it goes to its stick; and "Sleep tight". It goes on by
// itself, and a tap goes on sooner. A tap on the medal changes its symbol, and holds
// it there until you've picked. The day itself isn't read out: Vivian (2026-12-28),
// of its lines here, "Lame"; it's a tap on the medal by the fire (CampLife.jsx).
//   told: { date, badge, choices, medal, shortcut, alarm }
function Closing({ told, nick, rare, onStep, onPick, onEnd }) {
  const steps = useMemo(() => [told.medal && 'medal', 'night'].filter(Boolean), [told]), [i, setI] = useState(0), step = steps[i]
  const [picking, setPicking] = useState(false), [tilt, setTilt] = useState(() => (needsTiltPermission() ? 'ask' : 'none')), coin = useRef(null), [to, setTo] = useState(null), badge = told.badge
  const link = told.alarm ? shortcutRunLink(told.alarm.name, told.alarm.label) : told.shortcut ? shortcutLink(told.shortcut) : ''
  const on = () => {
    // To the stick beside the fire, wherever that is on this screen.
    if (step === 'medal') { const a = coin.current?.getBoundingClientRect(), b = document.querySelector('.slp [data-testid="camp-medal"] .coin')?.getBoundingClientRect(); setTo(a && b ? { x: b.x + b.width / 2 - a.x - a.width / 2, y: b.y + b.height / 2 - a.y - a.height / 2, s: b.width / a.width } : { x: 0, y: 0, s: .6 }) }
    if (i < steps.length - 1) setI(i + 1); else if (!link) onEnd()
  }
  const go = useRef(null); go.current = on
  useLayoutEffect(() => { onStep(step) }, [step])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (picking || (step === 'night' && link)) return; const t = setTimeout(() => go.current(), step === 'medal' ? 6500 : 7000); return () => clearTimeout(t) }, [step, picking])   // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="cz" data-testid="goodnight-close-scene" data-step={step} onClick={e => { e.stopPropagation(); if (picking) setPicking(false); else on() }}>
    {told.medal && (step === 'medal' || to) && <div className={`cz-medal${step === 'medal' ? '' : ' off'}`} data-testid="goodnight-coin" inert={step === 'medal' ? undefined : ''}>
      <button ref={coin} type="button" aria-label="Your medal for today. Change its symbol" data-testid="goodnight-change" style={to ? { transform: `translate(${to.x}px, ${to.y}px) scale(${to.s})` } : undefined} onClick={e => { e.stopPropagation(); setPicking(!picking) }}><DayCoin key={tilt} glyph={badge.glyph} metal={badge.metal} stuff={badge.stuff} date={told.date} full={badge.full === true} size={148} live /></button>
      {!picking && valueOf(badge.stuff) > 0 && <p className="cz-worth" data-testid="medal-worth">{stuffName(badge.stuff)}<b>{saysWorth(valueOf(badge.stuff))}</b></p>}
      {picking && <div className="cz-picks" role="group" aria-label="Symbol" onClick={e => e.stopPropagation()}>
        {told.choices.map(c => <button key={c.glyph} type="button" aria-label={c.why} aria-pressed={c.glyph === badge.glyph} onClick={() => { onPick(c); setPicking(false) }}><Icon value={c.glyph} size={28} color="currentColor" /></button>)}
        {tilt === 'ask' && <button type="button" className="fl-word" data-testid="goodnight-tilt" onClick={async () => setTilt((await askTilt()) ? 'on' : 'no')}>Tilt</button>}
      </div>}
    </div>}
    {step === 'night' && <div className="cz-night"><h1 data-testid="goodnight-word">Sleep tight{nick && <>,<br />{nick}</>}</h1>{rare && <p data-testid="goodnight-over">{rare}</p>}
      {link && <button type="button" className="fl-word" data-testid="goodnight-close" data-shortcut={(told.alarm ? told.alarm.name : told.shortcut) || undefined} data-alarm={told.alarm ? told.alarm.label : undefined} onClick={e => { e.stopPropagation(); onEnd(); try { window.location.href = link } catch {} }}>Done</button>}</div>}
  </div>
}

// ── Sleep mode (lib/goodnight.js asleepNow) ───────────────────
// After "Sleep tight": the sky as it really is over a campfire, with what grows
// there this season and the weather on it, and nothing else, until you wake.
// The way out shows for a few seconds, goes, and comes back with a tap. The
// picture dims once it's gone, so it isn't bright in a dark room.
// Around the fire is the day it was (CampLife.jsx): its clothes, medal and moods.
// `ask`: opened before the waking time, it asks "Good morning?". Yes starts the morning, No, or a tap anywhere
// else, leaves you by the fire. The other buttons wait until it's answered.
// Tapped, things there answer (CampTouch.jsx): a cloud says what was going on when it was logged, and again for
// the time before that; the moon says its phase, the medal its worth and the day; the puddle has the coming day's horoscope.
// That's while the clouds tell their story, the first five minutes. After, a touch brings up only Open Bloom and the sound.
// `synopsis`: the day's lines (lib/goodnight.js dayRecap), shown by a tap on the medal hanging by the fire.
export function SleepMode({ was, birth, onBirthday, told = null, nick, onPick, onTold, ask = false, onYes, onNo, leaving = false, now, date, since, outfit, wardrobe, badges, checkins, synopsis = null, onWake }) {
  const box = useRef(null), wx = useWeather(), outside = useSky(wx, now), weather = nowWeather(wx.fc, now), look = lookOf(outside, weather)
  // The clouds' bedtime story is the timer: while it's told, things can be tapped (lib/bedtimeStory.js).
  const [tale, setTale] = useState(() => ({ open: tapsOpen(since, Date.now()), talk: null }))
  useEffect(() => {
    let t = 0
    const tick = () => { const at = Date.now(), open = tapsOpen(since, at), talk = talkNow(date, since, at); setTale(w => (w.open === open && w.talk?.n === talk?.n ? w : { open, talk })); if (!open) clearInterval(t) }
    t = setInterval(tick, 1000); tick(); return () => clearInterval(t)
  }, [since, date])
  const camp = campNow({ now, lat: wx.spot?.lat, weather, ground: groundNow(wx.fc, now, wx.spot?.lat), phase: outside.out.phase })
  const real = useRealSky({ box, now, spot: wx.spot, lit: outside.sky.lit }), moonY = real?.map?.moon ? real.map.moon[1] / real.h : 0
  const [step, setStep] = useState(null), { out, sky } = outside, rare = told && out.moon != null && (sky.eclipse || sky.supermoon || sky.bluemoon || sky.meteors) ? skyWords(sky, clock).at(-1) : ''
  const [stir, setStir] = useState(1), wake = () => setStir(n => Math.abs(n) + 1)
  useSheet(box, onWake, 'sleep')
  const [says, setSays] = useState(null), [pool, setPool] = useState(false), [reading, setReading] = useState(false), calm = !ask && !told && !leaving, free = calm && tale.open, nth = useRef({})
  const say = (s) => { wake(); setSays({ ...s, key: Date.now() }) }
  useEffect(() => { if (!says) return; const t = setTimeout(() => setSays(null), BREATH_MS); return () => clearTimeout(t) }, [says])
  const spotOf = (sel) => { const a = box.current?.querySelector(sel)?.getBoundingClientRect(), b = box.current?.getBoundingClientRect(); return a && b ? [a.left + a.width / 2 - b.left, a.top + a.height * .4 - b.top] : [195, 500] }
  const onPet = (p) => { const all = cloudSays(p, { checkins, date, ...was?.(date) }); if (!all.length) return; const i = says?.pet === p.id ? ((nth.current[p.id] || 0) + 1) % all.length : 0; nth.current[p.id] = i; say({ ...all[i], from: spotOf(`[data-testid="camp-pet"][data-id="${p.id}"]`), pet: p.id, voice: voiceOf(p), color: (p.kind === 'mood' ? moodMeta(p.v) : emotionMeta(p.id))?.color }) }
  const onMoon = async () => { const m = (await import('../lib/astro.js')).moonFacts(now); say({ big: m.name, small: `${m.lit}% lit${m.next ? `. ${m.next.name} ${new Date(m.next.ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}` : ''}`, voice: 'moon', color: '#fff3cf', from: real.map.moon }) }
  // The fire's sound, off until you turn it on. Rain keeps it low, like the fire.
  // Opened again in the night, a phone lets no sound out before the first tap.
  const [heard, setHeard] = useState(crackleOn), sound = useRef(null), low = useRef(1); low.current = camp.fire
  useEffect(() => {
    if (!heard) return
    const go = () => { if (!sound.current) sound.current = playCrackle(low.current) }, el = box.current
    if (navigator.userActivation?.hasBeenActive ?? true) go()
    // Tapped, or back from another app: a sound the phone had paused goes on. The tap is where
    // a phone lets sound start, and where the ring/silent switch is got round (lib/crackle.js unlock).
    const again = () => { if (document.visibilityState === 'visible') { if (navigator.userActivation?.isActive ?? true) unlock(); go(); audio() } }
    el.addEventListener('click', again); document.addEventListener('visibilitychange', again)
    return () => { el.removeEventListener('click', again); document.removeEventListener('visibilitychange', again); sound.current?.stop(); sound.current = null }
  }, [heard])
  useEffect(() => { sound.current?.level(camp.fire) }, [camp.fire])
  useEffect(() => { if (stir < 0 || told) return; const t = setTimeout(() => setStir(-stir), 6000); return () => clearTimeout(t) }, [stir, !!told])
  return <div ref={box} className={`db-screen slp${stir > 0 ? ' up' : ''}${told ? ` told at-${step || 'medal'}` : ''}${leaving ? ' bye' : ''}${pool ? ' pooled' : ''}`} role="dialog" aria-modal="true" aria-label="Sleep mode" data-testid="sleep-mode" onClick={() => { wake(); setSays(null); if (ask) onNo() }} onKeyDown={wake}>
    <div className="slp-scene">
    <Outside outside={outside} look={look} clear real={real} />
    <SkyLines real={outside.sun == null && real} on={stir > 0 && free && !says && !pool && !reading} />
    <Campfire camp={camp} />
    <SkyLines names real={outside.sun == null && real} on={stir > 0 && free && !says && !pool && !reading} />
    {free && real?.map?.moon && outside.sun == null && <button type="button" className="slp-moon" data-testid="camp-moon" aria-label="The moon tonight" style={{ left: real.map.moon[0], top: real.map.moon[1] }} onClick={e => { e.stopPropagation(); onMoon() }} />}
    <CampLife camp={camp} temp={weather?.temp ?? null} date={date} outfit={outfit} wardrobe={wardrobe} badges={badges} checkins={checkins} since={since} talk={calm && !pool ? tale.talk : null} over={!tale.open} onPet={free ? onPet : undefined} onPool={free ? () => { wake(); setSays(null); setPool(true) } : undefined} synopsis={told ? null : synopsis} hush={!!says || pool} onSyn={on => { setReading(on); if (on) { setSays(null); wake() } }} />
    {pool && calm && <Water real={outside.sun == null && real} look={look} date={date} birth={birth} onBirthday={onBirthday} onClose={() => setPool(false)} />}
    </div>
    <i className="slp-dim" tabIndex={-1} data-autofocus />
    {says && calm && !pool && <Breath key={says.key} says={says} from={says.from} top={(moonY > .1 && moonY < .34 ? moonY + .09 : .17) * (real?.h || 800)} />}
    {told && <Closing told={told} nick={nick} rare={rare} onStep={setStep} onPick={onPick} onEnd={onTold} />}
    <div className={`slp-ask${ask ? ' on' : ''}`} style={moonY > .19 && moonY < .46 ? { top: '7.5%' } : undefined} role="group" aria-label="Good morning?" data-testid="sleep-ask" inert={ask ? undefined : ''} onClick={e => e.stopPropagation()}>
      <p>Good morning?</p><span><button type="button" data-testid="sleep-yes" onClick={onYes}>Yes</button><button type="button" className="no" data-testid="sleep-no" onClick={onNo}>No</button></span>
    </div>
    <button type="button" className="fl-word" data-testid="sleep-wake" onClick={onWake}><span>Open Bloom</span></button>
    <button type="button" className="slp-sound" data-testid="sleep-sound" aria-label="Fire sound" aria-pressed={heard} onClick={() => { if (!heard) unlock(); setCrackleOn(!heard); setHeard(!heard) }}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.4L12 18.5v-13L7.4 9.5Z" />{heard ? <path d="M15.4 9.2a4 4 0 0 1 0 5.6M18 6.6a7.6 7.6 0 0 1 0 10.8" /> : <path d="M16 9.8l4.4 4.4M20.4 9.8 16 14.2" />}</svg>
    </button>
  </div>
}
