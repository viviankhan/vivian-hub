// src/components/DayLayers.jsx
// ─────────────────────────────────────────────────────────────
// The layers of the day, drawn down the right side of the timeline, and the
// slim bar on the right edge of the screen that switches them on and off.
//
//   ‹            the handle: slides the bar out, and away again
//   ▦  📍  ☁  ♪   apps · places · songs
//
// The tab is its own space: open, it is a frosted column down the right of the
// day, and each layer you switch on gets a lane INSIDE it, lined up with the
// time of day through the same map the left rail uses, so you can read across
// from a task to what was going on. Closed, nothing is drawn on the day. A mark is its icon
// with a trail in its colour running for as long as it lasted: an app's badge
// and how long it was open, a pin and how long you stayed, a note and the
// stretch of songs. Behind the lanes, with no lane or button of their own, are the
// night you slept, as a starry sky, and your moods, as a wash of colour: its
// colour the feelings you tagged, its lightness healthy ↔ sick, and it swells
// with your energy. To log or read a mood or a symptom, use the line down the
// left of the day (DayRail.jsx), and only that.
//
// Nothing shows until you ask for it; what you switch on is remembered.
// ─────────────────────────────────────────────────────────────
import SheetHead from './SheetHead.jsx'
import { useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import { coverFailed } from '../lib/coverLookup.js'
import AppIcon, { useAppIcons } from './AppIcon.jsx'
import { LAYERS, appMarks, songMarks, placeMarks, moodStops, ribbonPieces, moodRuns, meltRun, swellPath, sleepSpans, laneLayout, coverColor, songTimeline, appBreakdown, clearStretches, fadeMask, MELT } from '../lib/dayLanes.js'
import { themeShade } from '../lib/usage.js'
import { skyFor, skyWords, skyNote } from '../lib/nightSky.js'
import { dayPath } from '../lib/dayPath.js'
import { getSavedPlaces } from '../lib/places.js'
import { spotName } from '../lib/placeNames.js'
import { kindOfStop } from '../lib/placeLog.js'
import { tripMode, modeMeta } from '../lib/ride.js'
import { feelFor } from '../lib/songFeel.js'
import { Cover, FeelSheet, feelLine, useSongCovers, useSongPrefs } from './NowPlaying.jsx'
import { Icon } from './IconPicker.jsx'
import NightSky from './NightSky.jsx'
import { useWeather } from '../lib/weatherStore.js'
import { cloudOver } from '../lib/weather.js'
import SpotMap, { SPOT_MAP_H } from './SpotMap.jsx'

// A lane mark is a Bloom icon ("glyph:walk") or a short text mark like ♪.
const glyphOf = g => typeof g === 'string' && g.startsWith('glyph:') ? <Icon value={g} size={15} style={{ display: 'inline-block' }} /> : g

const KEY = 'bloom_day_layers'
const EVT = 'bloom-day-layers'
function read() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && typeof v === 'object') return { open: !!v.open, on: { ...(v.on || {}) } } } catch {}
  return { open: false, on: {} }
}
export function useDayLayers() {
  const [state, setState] = useState(read)
  useEffect(() => { const f = () => setState(read()); window.addEventListener(EVT, f); return () => window.removeEventListener(EVT, f) }, [])
  const save = (next) => { try { localStorage.setItem(KEY, JSON.stringify(next)) } catch {} setState(next); try { window.dispatchEvent(new Event(EVT)) } catch {} }
  return {
    open: state.open, on: state.on,
    setOpen: (open) => save({ ...state, open }),
    toggle: (id) => save({ ...state, on: { ...state.on, [id]: !state.on[id] } }),
  }
}

const ICON = {
  apps: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" /></>,
  places: <><path d="M12 21s-6.5-5.6-6.5-10.4a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.3" /></>,
  songs: <><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>,
}

// The bar on the right edge of the screen.
export function LayerBar({ layers, edge = 0 }) {
  const { open, on, setOpen, toggle } = layers
  return (
    <div className={`layer-bar ${open ? 'open' : ''}`} data-testid="layer-bar" style={{ right: edge }}>
      <button type="button" className="layer-handle" data-testid="layer-handle" aria-expanded={open}
        aria-label={open ? 'Hide the layers bar' : 'Show the layers bar'} onClick={() => setOpen(!open)}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ transform: open ? 'rotate(180deg)' : 'none' }}><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      {open && (
        <div className="layer-btns" role="group" aria-label="Layers on the timeline">
          {LAYERS.map(l => (
            <button key={l.id} type="button" className={`layer-btn ${on[l.id] ? 'on' : ''}`} data-testid={`layer-${l.id}`}
              aria-pressed={!!on[l.id]} aria-label={l.label} title={l.label} onClick={() => toggle(l.id)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{ICON[l.id]}</svg>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// The colour each album cover trails, read off the picture itself and
// remembered on this device. Until (or unless) the pixels can be read, the
// album gets a steady colour of its own from its address.
const COVER_KEY = 'bloom_cover_colors'
const coverCache = (() => { try { return JSON.parse(localStorage.getItem(COVER_KEY) || '{}') || {} } catch { return {} } })()
const coverTried = new Set()
function useCoverColors(urls) {
  const [, bump] = useState(0)
  useEffect(() => {
    for (const url of urls) {
      if (!url || coverCache[url] || coverTried.has(url)) continue
      coverTried.add(url)
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.referrerPolicy = 'no-referrer'
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = 12; c.height = 12
          const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 12, 12)
          coverCache[url] = coverColor(g.getImageData(0, 0, 12, 12).data)
          try { const keys = Object.keys(coverCache); if (keys.length > 400) for (const k of keys.slice(0, 100)) delete coverCache[k]; localStorage.setItem(COVER_KEY, JSON.stringify(coverCache)) } catch {}
          bump(v => v + 1)
        } catch {}
      }
      img.src = url
    }
  }, [urls.join('|')])   // eslint-disable-line react-hooks/exhaustive-deps
  return (url) => coverCache[url] || themeShade(url)   // a shade of the theme's, until the cover's is known
}

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const span = (m) => (m.e - m.s > 90000 ? `${clock(m.s)} – ${clock(m.e)}` : clock(m.s))


// The stretch of listening you tapped, opened up: each song with its cover,
// when it played and for how long; repeats folded into one row. Tap a song to
// give it stars and say how it felt (NowPlaying.jsx FeelSheet); what you saved
// shows under it.
function SongSheet({ mark, feels = [], onRate = null, onClose }) {
  const prefs = useSongPrefs()
  const rows = songTimeline(mark.plays)
  const coverOf = useSongCovers(rows.flatMap(r => r.songs))
  const [rating, setRating] = useState(null)   // the play being rated
  const total = Math.max(1, Math.round((mark.e - mark.s) / 60000))
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`)
  // One song in a row, as something to tap when rating is possible.
  // times: how often it played in a row (its own row), or null (a line in a loop).
  const Song = ({ song, at, times = null }) => {
    const play = { ...song, cover: coverOf(song), at }
    const felt = feelLine(feelFor(feels, play), prefs?.choices)
    const words = times == null
      ? <span>{song.track} · {song.artist}</span>
      : <><b>{song.track}{times > 1 ? ` ×${times}` : ''}</b><span>{song.artist}</span></>
    if (!onRate) return words
    return (
      <button type="button" className="song-rate" data-testid="song-rate" onClick={() => setRating(play)} aria-label={`Rate ${song.track} by ${song.artist}`}>
        {words}
        <span className={`song-felt ${felt ? '' : 'none'}`}>{felt || 'Tap to rate'}</span>
      </button>
    )
  }
  return (
    <div className="mind-scrim" onClick={onClose} data-testid="song-sheet">
      <div className="mind-sheet song-sheet" role="dialog" aria-label="What you listened to" onClick={(e) => e.stopPropagation()}>
        <SheetHead title="What you listened to" onClose={onClose} />
        <div className="mind-sub">{clock(mark.s)} – {clock(mark.e)} · {dur(total)} · {mark.plays.length} song{mark.plays.length === 1 ? '' : 's'}</div>
        <ol className="song-rows">
          {rows.map((r, i) => (
            <li key={i} className="song-row" data-testid="song-line">
              <span className="song-time">{clock(r.s)}</span>
              <span className="song-covers">{r.songs.slice(0, 3).map((sg, k) => <Cover key={k} song={sg} size={r.songs.length > 1 ? 30 : 40} />)}</span>
              <span className="song-what">
                {r.kind === 'loop'
                  ? <><b>{r.songs.length} songs on repeat ×{r.times}</b>{r.songs.map((sg, k) => <Song key={k} song={sg} at={r.s} />)}</>
                  : <Song song={r.songs[0]} at={r.s} times={r.times} />}
              </span>
              <span className="song-dur">{dur(r.mins)}</span>
            </li>
          ))}
        </ol>
      </div>
      {rating && <FeelSheet play={rating} feel={feelFor(feels, rating)} onSave={(a) => onRate(rating, a)} onClose={() => setRating(null)} />}
    </div>
  )
}

// A stretch on the phone, opened up: which apps and for how long. The
// order they came in is folded under them.
function AppSheet({ mark, onClose }) {
  const [order, setOrder] = useState(false)
  const b = appBreakdown(mark.uses)
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`)
  return (
    <div className="mind-scrim" onClick={onClose} data-testid="app-sheet">
      <div className="mind-sheet song-sheet" role="dialog" aria-label="On your phone" onClick={(e) => e.stopPropagation()}>
        <SheetHead title="On your phone" onClose={onClose} />
        <div className="mind-sub">{clock(mark.s)} – {clock(mark.e)} · about {dur(b.totalMins)} in {b.apps.length} app{b.apps.length === 1 ? '' : 's'}</div>
        <ol className="song-rows">
          {b.apps.map((a, i) => (
            <li key={'a' + i} className="song-row app-row" data-testid="app-line">
              <AppIcon name={a.app} size={30} pick />
              <span className="song-what"><b>{a.app}</b><span>opened {a.opens} time{a.opens === 1 ? '' : 's'}</span></span>
              <span className="song-dur">{dur(a.mins)}</span>
            </li>
          ))}
          {b.rows.length > b.apps.length && <li><button type="button" className="app-sep" data-testid="app-order-show" aria-expanded={order} onClick={() => setOrder(v => !v)}>In order<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: order ? 'rotate(180deg)' : 'none' }}><path d="M5 9l7 7 7-7" /></svg></button></li>}
          {order && b.rows.map((r, i) => (
            <li key={'r' + i} className="song-row" data-testid="app-order">
              <span className="song-time">{clock(r.s)}</span>
              <AppIcon name={r.app} size={30} />
              <span className="song-what"><b>{r.app}</b></span>
              <span className="song-dur">{dur(r.mins)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

// One lane of marks: an icon, and its trail for as long as it lasted.
function Lane({ id, marks, frac, right, onOpen, openAt = null }) {
  // The cover heard most, else the first song's own.
  const lead = (m) => m.plays && { ...m.plays[0], cover: m.cover }
  const coverOf = useSongCovers(marks.map(lead).filter(Boolean)), iconOf = useAppIcons(marks.map(m => m.app))
  marks = marks.map(m => (m.plays ? { ...m, cover: coverOf(lead(m)) } : m))
  const colorOf = useCoverColors(marks.map(m => m.cover).filter(Boolean))
  return (
    <div className="layer-lane" data-testid={`lane-${id}`} style={{ right }}>
      {marks.map((m, i) => {
        const a = frac(m.s), b = frac(m.e)
        return (
          <button key={i} type="button" className={`layer-mark ${m.travel ? 'travel' : ''} ${m.cover ? 'cover' : ''} ${openAt === m.s ? 'showing' : ''}`} aria-label={`${m.label}, ${span(m)}`}
            style={{ top: `${a * 100}%`, height: `max(22px, ${(b - a) * 100}%)`, right: (m.col || 0) * 12, '--c': m.cover ? colorOf(m.cover) : m.color }}
            onClick={(e) => { e.stopPropagation(); onOpen(m, e) }}>
            <span className="layer-trail" />
            {m.cover
              ? <span className="layer-icon cover">{glyphOf(m.glyph)}<img src={m.cover} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = 'none'; coverFailed(m.cover) }} /></span>
              : <span className="layer-icon">{glyphOf(m.glyph)}{iconOf(m.app) && <img className="app-art" src={iconOf(m.app)} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = 'none' }} />}</span>}
            {m.badge && <span className="layer-badge">{m.badge}</span>}
          </button>
        )
      })}
    </div>
  )
}

// Where you were that night, as near as is known: it decides whether an eclipse
// could be seen, and how many meteors. Your last stop before then, or a saved place.
function whereAt(stops, ms) {
  const known = (stops || []).filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng) && s.start <= ms && ms - s.start < 7 * 86400000)
  return known.sort((a, b) => b.start - a.start)[0] || getSavedPlaces().find(p => Number.isFinite(p.lat) && Number.isFinite(p.lng)) || null
}

// frac(ms) → 0..1 down the rail (DayRail's railFrac). width: the timeline's px width.
export function LayerLanes({ layers, frac, width, dayStartMs, nowMs, isToday, sessions = [], plays = [], stops = [], checkins = [], feels = [], onRate = null }) {
  const { fc } = useWeather()
  const [tip, setTip] = useState(null)
  const [songSheet, setSongSheet] = useState(null)   // the listening stretch opened as a popup
  const [appSheet, setAppSheet] = useState(null)     // a stretch on the phone opened as a popup
  const [spot, setSpot] = useState(null)             // the place whose map is open: { mark, top }
  const root = useRef(null), [high, setHigh] = useState(0)   // how tall the day is, in pixels
  useLayoutEffect(() => { setHigh(root.current?.clientHeight || 0) })
  const closeSpot = useCallback(() => setSpot(null), [])
  // Beside your finger, not at the top of the line: a stay can be longer than
  // the screen. Kept clear of the header and the bar at the bottom.
  const besideTap = (e, tall) => {
    const y = e.clientY || e.currentTarget.getBoundingClientRect().top   // a keyboard has no finger
    return Math.max(120, Math.min(y - tall / 2, window.innerHeight - 110 - tall)) - root.current.getBoundingClientRect().top
  }
  const openSpot = (mark, e) => setSpot(spot?.mark.s === mark.s ? null : { mark, top: besideTap(e, SPOT_MAP_H) })
  const on = layers.on
  const from = dayStartMs, to = dayStartMs + 86400000
  const until = isToday ? Math.min(nowMs, to) : to
  const apps = useMemo(() => (on.apps ? appMarks(sessions, { from, to }) : []), [on.apps, sessions, from])   // eslint-disable-line react-hooks/exhaustive-deps
  const songs = useMemo(() => (on.songs ? songMarks(plays, { from, to }, high ? (t) => frac(t) * high : null) : []), [on.songs, plays, from, high, frac])   // eslint-disable-line react-hooks/exhaustive-deps
  const places = useMemo(() => (on.places
    ? placeMarks(dayPath(stops, { from, to: until, now: nowMs, nameOf: spotName, kindOf: kindOfStop, modeOf: tripMode, modeLabel: (m) => modeMeta(m).label }))
    : []), [on.places, stops, from, until])   // eslint-disable-line react-hooks/exhaustive-deps
  const sleeps = useMemo(() => (layers.open ? sleepSpans(sessions, { from, to }).map(z => ({ ...z, sky: { ...skyFor(z.fullS, z.fullE, whereAt(stops, (z.fullS + z.fullE) / 2)), cloud: cloudOver(fc, z.fullS, z.fullE) } })) : []), [layers.open, sessions, stops, fc, from])   // eslint-disable-line react-hooks/exhaustive-deps
  const moods = useMemo(() => (layers.open ? moodRuns(ribbonPieces(moodStops(checkins, { from, to }), sleeps, until)) : []), [layers.open, checkins, sleeps, from, until])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!tip) return; const t = setTimeout(() => setTip(null), tip.note ? 10000 : 5000); return () => clearTimeout(t) }, [tip])
  const active = LAYERS.filter(l => on[l.id])
  // The lanes live in the side tab: closed, there is nothing on the day.
  if (!layers.open || !width) return null
  // Lanes stack inward from the right, clear of the tick circles; a layer
  // with nothing in it takes no room.
  // A layer with nothing recorded draws nothing; one quiet line says so.
  const has = { apps: apps.length, places: places.length, songs: songs.length }
  const bare = active.filter(l => !has[l.id]).map(l => l.label.toLowerCase())
  const empty = () => null
  const shown = active.filter(l => has[l.id])
  // The buttons take the panel's right-hand strip (BTN_STRIP wide); the lanes
  // start clear of it, so a button never sits on top of a mark.
  // It is wider than their box, and than ⋯ and + below it, so there is a clear
  // gap, bigger than the ones between the lines, before the first line.
  const BTN_STRIP = 78
  const { laneW, panelW } = laneLayout(shown.length, BTN_STRIP)
  // Where the past has nothing in it, the panel fades away and the day shows
  // (and can be tapped) through it. Asleep counts as something; what's still to
  // come stays as it was.
  const px = (t) => frac(t) * high
  // The sidebar starts where the day does. Above that are Look back, the
  // calendars and Bloom's line, and it must never show behind those.
  const dayTop = px(from), down = (t) => px(t) - dayTop, tall = high - dayTop
  const nowY = nowMs <= from ? 0 : nowMs >= to ? tall : down(nowMs)
  // All of the time asleep is night. It comes in before you fell asleep and goes
  // out after you woke, as far as there's room, never inside the sleep itself.
  const nightOf = (z) => {
    const top = px(z.s), end = Math.max(px(z.e), top + 26)
    const before = z.fullS < from ? 0 : Math.max(0, Math.min(48, top - dayTop)), after = z.fullE > to ? 0 : Math.max(0, Math.min(64, high - end))
    return { top: top - before, high: end - top + before + after, before, after }
  }
  const clear = clearStretches([
    ...shown.flatMap(l => ({ apps, places, songs })[l.id]).map(m => [down(m.s), Math.max(down(m.e), down(m.s) + 24)]),
    ...sleeps.map((z) => { const n = nightOf(z); return [n.top - dayTop, n.top - dayTop + n.high] }),
    ...moods.map(run => [down(run[0].at) - MELT / 2, down(run[run.length - 1].at) + MELT / 2]),
  ], nowY, tall)
  const mask = clear.length ? fadeMask(clear) : null
  const rightOf = (id) => BTN_STRIP + shown.findIndex(l => l.id === id) * laneW
  return (
    <div className="rail-layers" ref={root} data-testid="rail-layers" style={{ width }}>
      {/* The tab's own space: a frosted column down the right of the day. The
          lanes sit in it, lined up with the tasks beside it, not on them. */}
      <div className="layer-panel" data-testid="layer-panel" data-clear={clear.length || undefined}
        style={{ top: dayTop, width: panelW, ...(mask && { pointerEvents: 'none', WebkitMaskImage: mask, maskImage: mask }) }}>
        {/* Only the part you can see takes taps. */}
        {mask && [...clear, null].map((c, i) => {
          const y0 = i ? clear[i - 1].y1 - clear[i - 1].fadeOut / 2 : 0
          return <div key={i} className="layer-solid" style={{ top: y0, ...(c ? { height: Math.max(0, c.y0 + c.fadeIn / 2 - y0) } : { bottom: 0 }) }} />
        })}
      </div>
      {/* Your moods, behind everything: a faint wash the full width, and the
          swell over it. Only to look at. */}
      {moods.length > 0 && (
        <svg className="layer-moods" data-testid="layer-moods" aria-hidden="true" viewBox={`0 0 100 ${high || 1}`} preserveAspectRatio="none" style={{ width: panelW, clipPath: `inset(${dayTop}px 0 0 0 round 18px 0 0 0)` }}>
          {high > 0 && moods.map((run, i) => {
            const pts = meltRun(run.map(p => ({ ...p, y: px(p.at) }))), y0 = pts[0].y, y1 = pts[pts.length - 1].y
            const id = `mood-wash-${i}`
            return (
              <g key={i} fill={`url(#${id})`}>
                <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y0} y2={y1}>
                  {pts.map((p, k) => <stop key={k} offset={(p.y - y0) / (y1 - y0)} stopColor={p.color} stopOpacity={Math.round(p.a * 1000) / 1000} />)}
                </linearGradient>
                <rect x="0" width="100" y={y0} height={y1 - y0} opacity=".3" />
                <path d={swellPath(pts)} opacity=".7" />
              </g>
            )
          })}
        </svg>
      )}
      {/* Asleep: the night sky behind the lanes, from when the phone went down
          to when it was picked up, coming in and going out softly on either side. The moon and any meteors are that
          night's own. Tap it for the times and what was up there. */}
      {sleeps.map((z, i) => {
        const n = nightOf(z), mins = Math.round((z.fullE - z.fullS) / 60000)
        return (
          <button key={'z' + i} type="button" className="layer-night" data-testid="layer-night" aria-label={`Asleep, ${clock(z.fullS)} – ${clock(z.fullE)}`}
            style={{ top: n.top, height: n.high, width: panelW, borderRadius: n.top - dayTop < 18 ? '18px 0 0 0' : 0, '--in': `${n.before}px`, '--out': `${n.after}px` }}
            onClick={(e) => { e.stopPropagation(); setTip({ top: besideTap(e, skyNote(z.sky) ? 110 : 60), right: panelW + 6, text: [`Asleep ${clock(z.fullS)} – ${clock(z.fullE)} · ${Math.floor(mins / 60)}h ${mins % 60}m`, ...skyWords(z.sky, clock)].join('\n'), note: skyNote(z.sky) }) }}>
            <NightSky sky={z.sky} />
          </button>
        )
      })}
      {on.apps && (apps.length ? <Lane id="apps" marks={apps} frac={frac} right={rightOf('apps')} onOpen={setAppSheet} /> : empty('apps'))}
      {on.places && (places.length ? <Lane id="places" marks={places} frac={frac} right={rightOf('places')} onOpen={openSpot} openAt={spot?.mark.s} /> : empty('places'))}
      {on.songs && (songs.length ? <Lane id="songs" marks={songs} frac={frac} right={rightOf('songs')} onOpen={setSongSheet} /> : empty('songs'))}
      {bare.length > 0 && <span className="layer-none" data-testid="layer-none" style={{ top: `${frac(isToday ? nowMs : from + 12 * 3600000) * 100}%`, right: panelW + 6 }}>nothing recorded for {bare.join(', ')}</span>}
      {/* Over the whole app, not inside the lane's own layer. */}
      {appSheet && createPortal(<AppSheet mark={appSheet} onClose={() => setAppSheet(null)} />, document.body)}
      {songSheet && createPortal(<SongSheet mark={songSheet} feels={feels} onRate={onRate} onClose={() => setSongSheet(null)} />, document.body)}
      {spot && on.places && (() => {
        const m = spot.mark, right = rightOf('places') + 32, mins = Math.max(1, Math.round((m.e - m.s) / 60000))
        return <SpotMap key={m.s} mark={m} top={spot.top} right={right} width={Math.min(240, width - right)} onClose={closeSpot}
          when={`${clock(m.s)} – ${m.ongoing ? 'now' : clock(m.e)} · ${mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h ${mins % 60}m`}`} />
      })()}
      {tip && <button type="button" className="layer-tip" style={{ top: tip.top, right: tip.right, maxWidth: Math.min(230, width - tip.right) }} onClick={() => setTip(null)}>{tip.text}{tip.note && <small>{tip.note}</small>}</button>}
    </div>
  )
}
