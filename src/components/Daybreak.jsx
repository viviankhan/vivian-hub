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
import { useSwipeClose } from '../lib/swipeClose.js'
import { Scene } from './InsightPictures.jsx'
import { Moon } from './NightSky.jsx'
import LiveSky from './LiveSky.jsx'
import Campfire from './Campfire.jsx'
import CampLife from './CampLife.jsx'
import { campNow } from '../lib/camp.js'
import { audio } from '../lib/sounds.js'
import { crackleOn, playCrackle, setCrackleOn } from '../lib/crackle.js'
import { groundNow } from '../lib/ground.js'
import { Garment, Outfit } from './Clothes.jsx'
import { AddClothes, PieceEditor, useCloset } from './Wardrobe.jsx'
import { mineOf, pieceOf, piecesOf } from '../lib/wardrobe.js'
import DayCoin, { askTilt, needsTiltPermission } from './DayCoin.jsx'
import { Icon } from './IconPicker.jsx'
import { startFirstUp, useFirstUp } from '../lib/firstUp.js'
import { skyHeight, skyLook } from '../lib/skyLook.js'
import { shownIconFor } from '../lib/glyphs.jsx'
import { nextQuote, daySignals } from '../lib/blobSays.js'
import { goodnightCoin, shortcutLink, shortcutRunLink } from '../lib/goodnight.js'
import { skyFor, skyNow, skyWords } from '../lib/nightSky.js'
import { CREDIT, PIECES, clock, dayHours, dayWeather, dayWords, degrees, nowWeather, wearLine, whatToWear } from '../lib/weather.js'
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
  const screen = useRef(null), sheet = useRef(null), [at, setAt] = useState(pages[0].id), [was, setWas] = useState(null), touch = useRef(null)
  const i = Math.max(0, pages.findIndex(p => p.id === at)), page = pages[i], dots = pages.filter(p => !p.late)
  const to = (n) => { const p = pages[n]; if (!p || p.id === page.id) return; setWas(page.id); setAt(p.id) }
  const next = () => { page.next?.onClick?.(); if (!page.late) to(i + 1) }, back = () => { if (i > 0 && !page.late) to(i - 1) }
  const go = useRef({}); go.current = { next, back, on: () => to(i + 1), can: !page.next?.onClick && i < pages.length - 1 }
  useSheet(sheet, onClose, at)
  useSwipeClose(screen, { onClose, easy: true })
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
  return <div ref={screen} className="db-screen" data-testid={screenTestId}>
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

// The temperature, the clothes laid out, and one line. A tap says more: the
// day in words, and what each piece is. What you picked last night comes first.
function WearPage({ wx, date, now, prefs, outfits, ahead = false, plain = false, first = '', onSpot }) {
  const [more, setMore] = useState(false), { wardrobe } = useCloset()
  const day = useMemo(() => dayWeather(wx.fc, ...dayHours(date, now)), [wx.fc, date, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!day) return <><NoWeather state={wx.state} onSpot={onSpot} />{first && <p className="db-line" data-testid="tomorrow-first">{first}</p>}</>
  const cur = ahead ? null : nowWeather(wx.fc, now), mine = outfits?.[date], picked = hasOutfit(mine)
  const suits = whatToWear(day, { lean: prefs.lean, f: prefs.f, never: neverPicked(outfits, wardrobe) }).map(p => p.id)
  const kinds = picked ? piecesOf(mine.items, wardrobe).map(p => p.kind) : [], own = (k) => mineOf(k, wardrobe, outfits)
  // Yours, then only what the weather asks for that you'd carry or put on over it.
  const ids = picked ? [...mine.items, ...suits.filter(id => !kinds.includes(id) && ['boots', 'rainboots', 'umbrella', 'hat', 'gloves', 'scarf', 'sunglasses', 'sunscreen'].includes(id)).map(own)] : suits.map(own), names = piecesOf(ids, wardrobe).map(p => p.name)
  const line = picked && mine.note ? mine.note : `${wearLine(day, { lean: prefs.lean, ahead: ahead && !plain })}.`
  return <div className="wx" data-testid="wx" data-picked={picked ? '1' : undefined}>
    <strong className="wx-temp" data-testid="wx-temp">{degrees(cur ? cur.temp : day.hi, prefs.f)}</strong>
    <button type="button" className="wx-art" data-testid="wx-art" aria-expanded={more} aria-label={`What to wear: ${names.join(', ')}. More about the weather`} onClick={() => setMore(!more)}>
      <Outfit ids={ids} wardrobe={wardrobe} />
      {more && <span className="wx-more" data-testid="wx-more">{dayWords(day, { f: prefs.f, now: cur ? now : 0 }).map(w => <b key={w}>{w}</b>)}<i>{names.join(' · ')}</i></span>}
    </button>
    <p className="db-line" data-testid="wx-line">{line}</p>
    {first && <p className="db-small" data-testid="tomorrow-first">{first}</p>}
    <Credit />
  </div>
}

// ── The day as a path ─────────────────────────────────────────
// A bead for each thing, spaced by when it is. Tap one to read it.
function DayPath({ beads, said }) {
  const [at, setAt] = useState(() => beads.find(b => b.big)?.id ?? beads[0]?.id), on = beads.find(b => b.id === at) || beads[0]
  if (!on) return <p className="db-line" data-testid="ahead">Nothing planned.</p>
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

export function MorningSheet({ date, now, parts, ahead, beads, signals, sleep, prefs, nick, outfits, badges, onSpot, onDone, onClose, onEdit }) {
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
    has('weather') && { id: 'weather', node: <WearPage wx={wx} date={date} now={now} prefs={prefs} outfits={outfits} onSpot={onSpot} /> },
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
export function WeatherSheet({ date, today, now, prefs, outfits, onSpot, onClose }) {
  const wx = useWeather(), outside = useSky(wx, now), cur = date === today ? nowWeather(wx.fc, now) : null, day = dayWeather(wx.fc, ...dayHours(date, now)), look = lookOf(outside, cur || day)
  return <Flow label={() => 'Weather'} testId="weather-sheet" closeLabel="Close weather" onClose={onClose} cls={() => (look.ink === 'light' ? 'dark' : '')}
    pages={[{ id: 'weather', late: true, next: { label: 'Done', testId: 'weather-done', onClick: onClose }, node: <WearPage wx={wx} date={date} now={now} prefs={prefs} outfits={outfits} ahead={date !== today} plain={date !== today} onSpot={onSpot} /> }]}
    sky={() => <Outside outside={outside} look={look} />} />
}

// ── The day, in the pictures Insights uses ────────────────────
function DayPictures({ items }) {
  const box = useRef(null), [w, setW] = useState(0)
  useLayoutEffect(() => { const see = () => setW(Math.round(box.current?.clientWidth || 0)); see(); const o = new ResizeObserver(see); o.observe(box.current); return () => o.disconnect() }, [])
  if (!items.length) return <span ref={box} hidden />
  const h = items.length > 8 ? 430 : items.length > 4 ? 380 : items.length > 1 ? 290 : 190
  return <div ref={box} className="living gn-pics" data-testid="goodnight-pictures" data-count={items.length} role="img" aria-label={`Today: ${items.map(x => (x.sub ? `${x.label} ${x.sub}` : x.label)).join(', ')}`} style={{ minHeight: h }}>
    {w > 0 && <Scene items={items} w={w} h={h} most={210} animate />}
  </div>
}

// ── What to wear tomorrow ─────────────────────────────────────
// Tap pictures, take a photo of what's laid out, or say it in words. Saved as you
// go, and there in the morning. Your own clothes come first, then stand-ins.
export function OutfitPart({ date, day, prefs, outfits, onOutfit }) {
  const { wardrobe, onPieces } = useCloset(), mine = outfits?.[date] || { items: [], note: '' }, [all, setAll] = useState(false), [note, setNote] = useState(mine.note), [fresh, setFresh] = useState([]), [edit, setEdit] = useState(null)
  const suits = whatToWear(day, { lean: prefs.lean, f: prefs.f, never: neverPicked(outfits, wardrobe) }).map(s => s.id), like = lastLike(outfits, day, date)
  const save = (patch) => onOutfit(date, { items: mine.items, note: note.trim(), ...patch, shown: suits, ...(day ? { lo: day.feelsLo, hi: day.feelsHi } : {}) })
  const flip = (id) => save({ items: mine.items.includes(id) ? mine.items.filter(x => x !== id) : [...mine.items, id] })
  const own = Object.keys(wardrobe).sort((a, b) => wardrobe[b].at - wardrobe[a].at), has = (k) => own.some(id => wardrobe[id].kind === k)
  const uniq = (l) => [...new Set(l)].filter(id => pieceOf(id, wardrobe)), start = uniq([...fresh, ...suits.flatMap(k => (has(k) ? own.filter(id => wardrobe[id].kind === k) : [k])), ...mine.items])
  const every = uniq([...start, ...own, ...Object.keys(PIECES)]), ids = all || !start.length ? every : start
  return <div data-testid="outfit">
    {mine.items.length > 0 ? <div className="outfit-on"><Outfit ids={mine.items} wardrobe={wardrobe} /></div>
      : like && !hasOutfit(mine) && <button type="button" className="outfit-like" data-testid="outfit-like" onClick={() => { setNote(like.note); save({ items: like.items, note: like.note }) }}>
        <b>Like {new Date(like.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</b><Outfit ids={like.items} wardrobe={wardrobe} />{like.note && <span>{like.note}</span>}</button>}
    <div className="wx-pieces" role="group" aria-label="What to wear tomorrow">
      {onPieces && <AddClothes onFound={(wear, isNew) => { setFresh(isNew); save({ items: [...new Set([...mine.items, ...wear])] }) }} />}
      {ids.map(id => { const p = pieceOf(id, wardrobe)
        return <span key={id} className="wd-slot"><button type="button" data-id={id} aria-label={p.name} aria-pressed={mine.items.includes(id)} onClick={() => flip(id)}><Garment id={p.kind} piece={p.color ? p : null} size={78} /></button>
          {fresh.includes(id) && <button type="button" className="wd-pen" aria-label={`Change ${p.name}`} data-testid="wd-pen" onClick={() => setEdit(id)}><Icon value="glyph:pencil" size={15} color="currentColor" /></button>}</span> })}
    </div>
    {!all && start.length > 0 && <button type="button" className="mind-link" data-testid="outfit-more" onClick={() => setAll(true)}>More</button>}
    <input className="rail-emo-input outfit-note" value={note} maxLength={140} data-testid="outfit-note" aria-label="Outfit, in words" placeholder="Or type it" onChange={e => setNote(e.target.value)} onBlur={() => { if (note.trim() !== mine.note) save({}) }} />
    {edit && wardrobe[edit] && <PieceEditor key={edit} id={edit} piece={wardrobe[edit]} onClose={() => setEdit(null)} />}
  </div>
}

// ── Goodnight (lib/goodnight.js) ──────────────────────────────
export function GoodnightSheet({ recap, saved, parts, pictures = [], next = null, shortcut = '', alarm = null, prefs, nick, outfits, onOutfit, onSpot, onGoodnight, onPick, onSkip, onDone, onClose, onEdit }) {
  const wx = useWeather(), has = (id) => parts.includes(id), now = Date.now(), outside = useSky(wx, now), { out, sky } = outside
  // A coin already saved keeps its symbol, and its finished-day look as a
  // memento; "Everything you planned is done" is only said while it is true
  // now (lib/goodnight.js goodnightCoin).
  const [badge, setBadge] = useState(() => goodnightCoin(saved, recap).badge)
  // A new quote each time the sheet opens, fitted to the day (lib/blobSays.js).
  const [quote] = useState(() => (has('quote') && recap.signals ? nextQuote(daySignals({ ...recap.signals, hour: new Date().getHours() })) : null))
  const [picking, setPicking] = useState(false)
  const [tilt, setTilt] = useState(() => (needsTiltPermission() ? 'ask' : 'none'))
  const pick = (c) => { const n = { ...badge, ...c }; setBadge(n); onPick(n) }
  // Done goes on to sleep mode and, when a Shortcut is named in settings, opens it.
  // An alarm Shortcut comes first: it is handed the wake time ('7:30 AM') and
  // sets the iPhone alarm (it can end by running the sleep Shortcut too).
  const done = () => {
    onDone()
    const link = alarm ? shortcutRunLink(alarm.name, alarm.label) : shortcut ? shortcutLink(shortcut) : ''
    if (link) { try { window.location.href = link } catch {} }
  }
  const day = next ? dayWeather(wx.fc, ...dayHours(next.date, now)) : null, sees = has('sunset')
  const cur = nowWeather(wx.fc, now), after = (id) => id === 'night' || id === 'coin', look = (id) => lookOf(outside, id === 'tomorrow' ? day || cur : cur), light = sees && look('night').ink === 'dark', shows = (id) => sees || id === 'tomorrow'
  // Only a sky with something rare in it says so.
  const rare = outside.moon != null && (sky.eclipse || sky.supermoon || sky.bluemoon || sky.meteors) ? skyWords(sky, clock).at(-1) : ''
  const word = <Big text="Sleep tight" nick={nick} outside={sees ? outside : {}} testId="goodnight-word">{sees && rare && <p data-testid="goodnight-over">{rare}</p>}</Big>
  const alone = sees && has('coin') && !still()      // "Sleep tight" has the sky to itself, then fades to the coin
  const shut = { label: 'Done', testId: 'goodnight-close', onClick: done, data: { 'data-shortcut': (alarm ? alarm.name : shortcut) || undefined, 'data-alarm': alarm ? alarm.label : undefined } }
  const coin = has('coin') && <>
    <div className="gn-coin" data-testid="goodnight-coin"><DayCoin key={tilt} glyph={badge.glyph} metal={badge.metal} stuff={badge.stuff} date={recap.date} full={badge.full === true} size={132} live /></div>
    {goodnightCoin(saved, recap).saysDone && <p className="gn-full" data-testid="goodnight-full">Everything you planned is done.</p>}
    <p className="vh" data-testid="goodnight-saved">Saved to your calendar.</p>
    {picking && <div className="gn-picks" role="group" aria-label="Symbol">
      {recap.choices.map(c => (
        <button key={c.glyph} type="button" className={`gn-pick ${c.glyph === badge.glyph ? 'on' : ''}`} aria-pressed={c.glyph === badge.glyph} onClick={() => pick(c)}>
          <Icon value={c.glyph} size={22} /><span>{c.why}</span>
        </button>
      ))}
    </div>}
    <div className="gn-tools">
      {!picking && <button type="button" className="fl-round" aria-label="Change symbol" data-testid="goodnight-change" onClick={() => setPicking(true)}><Icon value="glyph:sparkle" size={20} /></button>}
      {tilt === 'ask' && <button type="button" className="fl-round wide" data-testid="goodnight-tilt" onClick={async () => setTilt((await askTilt()) ? 'on' : 'no')}>Tilt</button>}
    </div>
  </>
  const says = has('quote') && (recap.lift ? <p className="gn-lift" data-testid="goodnight-lift">{recap.lift}</p> : quote && <Quote quote={quote} testId="goodnight-quote" />)
  const pages = [
    has('day') && { id: 'day', node: <>
      <DayPictures items={pictures} />
      {recap.lines.length > 0 && <ul className="vh" data-testid="goodnight-lines">{recap.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      <p className="db-line">{pictures.length || recap.lines.length ? weekday(recap.date) : 'Nothing logged today.'}</p>
    </> },
    next && has('tomorrow') && { id: 'tomorrow', node: <WearPage wx={wx} date={next.date} now={now} prefs={prefs} outfits={outfits} ahead first={next.first ? next.first.text.replace(' is first, at ', ', ').replace(/\.$/, '') : ''} onSpot={onSpot} /> },
    next && has('outfit') && { id: 'outfit', node: <OutfitPart date={next.date} day={day} prefs={prefs} outfits={outfits} onOutfit={onOutfit} /> },
    says && { id: 'quote', node: says },
  ].filter(Boolean)
  if (!pages.length) pages.push({ id: 'day', node: null })
  const end = pages.at(-1)
  pages[0].left = <button type="button" className="mind-link" data-testid="goodnight-skip" onClick={onSkip}>Not tonight</button>
  end.next = { label: 'Goodnight', testId: 'goodnight-go', onClick: () => onGoodnight(has('coin') ? badge : null) }
  if (alone || !has('coin')) pages.push({ id: 'night', late: true, auto: alone ? 5600 : 0, next: shut, node: word })
  if (has('coin')) pages.push({ id: 'coin', late: true, next: shut, node: <>{!alone && word}{coin}</> })
  return <Flow label={(id) => (after(id) ? 'Goodnight' : 'Your day')} testId="goodnight" screenTestId="goodnight-scrim" pages={pages} onClose={onClose} onEdit={onEdit}
    cls={(id) => `gn-sheet ${after(id) ? 'late' : ''} ${(shows(id) ? look(id).ink === 'light' : after(id)) || id === 'coin' ? 'dark' : ''}`}
    sky={(id) => <>
      {shows(id) && <Outside outside={outside} look={look(id)} clear={id === 'night'} />}
      <i className="fl-dark" style={{ opacity: (id === 'coin' && light) || (after(id) && !sees) ? 1 : 0 }} />
    </>} />
}

// ── Sleep mode (lib/goodnight.js asleepNow) ───────────────────
// After "Sleep tight": the sky as it really is over a campfire, with what grows
// there this season and the weather on it, and nothing else, until you wake.
// The way out shows for a few seconds, goes, and comes back with a tap. The
// picture dims once it's gone, so it isn't bright in a dark room.
// Around the fire is the day it was (CampLife.jsx): its clothes, medal and moods.
// `ask`: opened before the waking time, it asks "Good morning?". Yes starts the morning, No, or a tap anywhere
// else, leaves you by the fire. The other buttons wait until it's answered.
export function SleepMode({ ask = false, onYes, onNo, leaving = false, now, date, since, outfit, wardrobe, badges, checkins, onWake }) {
  const box = useRef(null), wx = useWeather(), outside = useSky(wx, now), weather = nowWeather(wx.fc, now), look = lookOf(outside, weather)
  const camp = campNow({ now, lat: wx.spot?.lat, weather, ground: groundNow(wx.fc, now, wx.spot?.lat), phase: outside.out.phase })
  const real = useRealSky({ box, now, spot: wx.spot, lit: outside.sky.lit }), moonY = real?.map?.moon ? real.map.moon[1] / real.h : 0
  const [stir, setStir] = useState(1), wake = () => setStir(n => Math.abs(n) + 1)
  useSheet(box, onWake, 'sleep')
  // The fire's sound, off until you turn it on. Rain keeps it low, like the fire.
  // Opened again in the night, a phone lets no sound out before the first tap.
  const [heard, setHeard] = useState(crackleOn), sound = useRef(null), low = useRef(1); low.current = camp.fire
  useEffect(() => {
    if (!heard) return
    const go = () => { if (!sound.current) sound.current = playCrackle(low.current) }, el = box.current
    if (navigator.userActivation?.hasBeenActive ?? true) go()
    // Tapped, or back from another app: a sound the phone had paused goes on.
    const again = () => { if (document.visibilityState === 'visible') { go(); audio() } }
    el.addEventListener('click', again); document.addEventListener('visibilitychange', again)
    return () => { el.removeEventListener('click', again); document.removeEventListener('visibilitychange', again); sound.current?.stop(); sound.current = null }
  }, [heard])
  useEffect(() => { sound.current?.level(camp.fire) }, [camp.fire])
  useEffect(() => { if (stir < 0) return; const t = setTimeout(() => setStir(-stir), 6000); return () => clearTimeout(t) }, [stir])
  return <div ref={box} className={`db-screen slp${stir > 0 ? ' up' : ''}${leaving ? ' bye' : ''}`} role="dialog" aria-modal="true" aria-label="Sleep mode" data-testid="sleep-mode" onClick={() => { wake(); if (ask) onNo() }} onKeyDown={wake}>
    <Outside outside={outside} look={look} clear real={real} />
    <SkyLines real={outside.sun == null && real} on={stir > 0 && !ask} />
    <Campfire camp={camp} />
    <SkyLines names real={outside.sun == null && real} on={stir > 0 && !ask} />
    <CampLife camp={camp} temp={weather?.temp ?? null} date={date} outfit={outfit} wardrobe={wardrobe} badges={badges} checkins={checkins} late={now - since > 1800000} />
    <i className="slp-dim" tabIndex={-1} data-autofocus />
    <div className={`slp-ask${ask ? ' on' : ''}`} style={moonY > .19 && moonY < .46 ? { top: '7.5%' } : undefined} role="group" aria-label="Good morning?" data-testid="sleep-ask" inert={ask ? undefined : ''} onClick={e => e.stopPropagation()}>
      <p>Good morning?</p><span><button type="button" data-testid="sleep-yes" onClick={onYes}>Yes</button><button type="button" className="no" data-testid="sleep-no" onClick={onNo}>No</button></span>
    </div>
    <button type="button" className="fl-word" data-testid="sleep-wake" onClick={onWake}>Open Bloom</button>
    <button type="button" className="slp-sound" data-testid="sleep-sound" aria-label="Fire sound" aria-pressed={heard} onClick={() => { setCrackleOn(!heard); setHeard(!heard) }}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.4L12 18.5v-13L7.4 9.5Z" />{heard ? <path d="M15.4 9.2a4 4 0 0 1 0 5.6M18 6.6a7.6 7.6 0 0 1 0 10.8" /> : <path d="M16 9.8l4.4 4.4M20.4 9.8 16 14.2" />}</svg>
    </button>
  </div>
}
