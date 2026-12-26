// src/components/DayLayers.jsx
// ─────────────────────────────────────────────────────────────
// The layers of the day, drawn down the right side of the timeline, and the
// slim bar on the right edge of the screen that switches them on and off.
//
//   ‹            the handle: slides the bar out, and away again
//   ▦  📍  ☁  ♪   apps · places · mood and body · songs
//
// The tab is its own space: open, it is a frosted column down the right of the
// day, and each layer you switch on gets a lane INSIDE it, lined up with the
// time of day through the same map the left rail uses, so you can read across
// from a task to what was going on. Closed, nothing is drawn on the day. A mark is its icon
// with a trail in its colour running for as long as it lasted: an app's badge
// and how long it was open, a pin and how long you stayed, a note and the
// stretch of songs. Mood is a ribbon: its colour the feelings you tagged, its
// lightness healthy ↔ sick, its width your energy, sliding from one check-in
// to the next; conditions (a headache, cramps) run beside it.
//
// Nothing shows until you ask for it; what you switch on is remembered.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { findCover, knownCover, COVER_FOUND_EVENT } from '../lib/coverLookup.js'
import { LAYERS, appMarks, songMarks, placeMarks, moodStops, sleepSpans, ribbonPieces, coverColor, coverFallbackColor, songTimeline, appBreakdown } from '../lib/dayLanes.js'
import { dayPath } from '../lib/dayPath.js'
import { spotName } from '../lib/placeNames.js'
import { kindOfStop } from '../lib/placeLog.js'
import { tripMode, modeMeta } from '../lib/ride.js'
import { feelFor } from '../lib/songFeel.js'
import { FeelSheet, feelLine, useOwnArt, useSongPrefs } from './NowPlaying.jsx'
import { InlineIcon, Icon } from './IconPicker.jsx'

// A lane mark is a Bloom icon ("glyph:walk") or a short text mark like ♪.
const glyphOf = g => typeof g === 'string' && g.startsWith('glyph:') ? <Icon value={g} size={13} style={{ display: 'inline-block' }} /> : g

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
  mood: <path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 9.6 4.5 4.5 0 0 0 7 18.5z" />,
  songs: <><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>,
}

// The sidebar is painted behind the day, so a task row's blank space lies over
// its buttons and marks. What you see is what you tap: anything drawn in front
// (a circle, a button, a card, a pill) keeps its tap, and blank space hands the
// tap to the sidebar button or mark showing through it.
const SIDEBAR = '.layer-btn, .layer-handle, .layer-mark, .layer-ribbon, .layer-sleep'
const seen = (color) => { const m = /rgba?\(([^)]+)\)/.exec(color); const p = m ? m[1].split(',') : []; return p.length === 3 || +p[3] > 0.3 }
const drawnAt = (el, x, y) => {
  const s = getComputedStyle(el)
  if (s.position === 'fixed' || s.backgroundImage !== 'none' || seen(s.backgroundColor)) return true
  if (parseFloat(s.borderTopWidth) > 0 && seen(s.borderTopColor)) return true
  if (el.matches('svg, svg *, img, canvas, input, textarea, select')) return true
  // A small button is all button; a wide one (a task's name) is only its words.
  if (el.matches('button, a, [role="button"]') && el.getBoundingClientRect().width <= 60) return true
  for (const n of el.childNodes) {
    if (n.nodeType !== 3 || !n.data.trim()) continue
    const r = document.createRange(); r.selectNodeContents(n)
    if ([...r.getClientRects()].some(b => x >= b.left - 3 && x <= b.right + 3 && y >= b.top - 3 && y <= b.bottom + 3)) return true
  }
  return false
}
function useTapThrough() {
  useEffect(() => {
    const onClick = (e) => {
      if (!e.isTrusted || !e.detail || !e.target?.closest?.('.today-root')) return
      const stack = document.elementsFromPoint(e.clientX, e.clientY)
      const at = stack.findIndex(el => el.closest(SIDEBAR))
      if (at <= 0 || stack.slice(0, at).some(el => drawnAt(el, e.clientX, e.clientY))) return
      e.stopPropagation(); e.preventDefault()
      stack[at].closest(SIDEBAR).click()
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
}

// The bar on the right edge of the screen.
export function LayerBar({ layers, edge = 0 }) {
  const { open, on, setOpen, toggle } = layers
  useTapThrough()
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
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{ICON[l.id]}</svg>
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
  return (url) => coverCache[url] || coverFallbackColor(url)
}

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const span = (m) => (m.e - m.s > 90000 ? `${clock(m.s)} – ${clock(m.e)}` : clock(m.s))

// One lane of marks: an icon, and its trail for as long as it lasted.
// A song's cover: the one it came with, else one found online (looked up once
// and remembered; see lib/coverLookup.js). Re-renders when one is found.
function useSongCovers(songs) {
  const [, bump] = useState(0)
  useEffect(() => { const h = () => bump(v => v + 1); window.addEventListener(COVER_FOUND_EVENT, h); return () => window.removeEventListener(COVER_FOUND_EVENT, h) }, [])
  useEffect(() => { for (const sg of songs.slice(0, 40)) if (sg && !sg.cover && sg.track && knownCover(sg) === undefined) findCover(sg) }, [songs.map(sg => `${sg?.artist}|${sg?.track}`).join('~')])   // eslint-disable-line react-hooks/exhaustive-deps
  return (sg) => (sg && (sg.cover || knownCover(sg))) || null
}

// The stretch of listening you tapped, opened up: each song with its cover,
// when it played and for how long; repeats folded into one row. Tap a song to
// give it stars and say how it felt (NowPlaying.jsx FeelSheet); what you saved
// shows under it.
// A cover in the listening sheet: your own picture for the song if you set
// one, else the song's own cover.
function SheetCover({ song, size = 40, coverOf }) {
  const url = useOwnArt(song) || coverOf(song)
  return <span className="song-cover" style={{ width: size, height: size }}>♪{url && <img key={url} src={url} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = 'none' }} />}</span>
}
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
        <div className="mind-ask">What you listened to</div>
        <div className="mind-sub">{clock(mark.s)} – {clock(mark.e)} · {dur(total)} · {mark.plays.length} song{mark.plays.length === 1 ? '' : 's'}</div>
        <ol className="song-rows">
          {rows.map((r, i) => (
            <li key={i} className="song-row" data-testid="song-line">
              <span className="song-time">{clock(r.s)}</span>
              <span className="song-covers">{r.songs.slice(0, 3).map((sg, k) => <SheetCover key={k} song={sg} size={r.songs.length > 1 ? 30 : 40} coverOf={coverOf} />)}</span>
              <span className="song-what">
                {r.kind === 'loop'
                  ? <><b>{r.songs.length} songs on repeat ×{r.times}</b>{r.songs.map((sg, k) => <Song key={k} song={sg} at={r.s} />)}</>
                  : <Song song={r.songs[0]} at={r.s} times={r.times} />}
              </span>
              <span className="song-dur">{dur(r.mins)}</span>
            </li>
          ))}
        </ol>
        <div className="mind-links"><button type="button" className="rail-log" onClick={onClose}>Close</button></div>
      </div>
      {rating && <FeelSheet play={rating} feel={feelFor(feels, rating)} onSave={(a) => onRate(rating, a)} onClose={() => setRating(null)} />}
    </div>
  )
}

// A stretch on the phone, opened up: which apps and for how long, then the
// order they came in.
function AppSheet({ mark, onClose }) {
  const b = appBreakdown(mark.uses)
  const dur = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`)
  const Badge = ({ a }) => <span className="app-badge" style={{ background: a.color }}>{a.glyph}</span>
  return (
    <div className="mind-scrim" onClick={onClose} data-testid="app-sheet">
      <div className="mind-sheet song-sheet" role="dialog" aria-label="On your phone" onClick={(e) => e.stopPropagation()}>
        <div className="mind-ask">On your phone</div>
        <div className="mind-sub">{clock(mark.s)} – {clock(mark.e)} · about {dur(b.totalMins)} in {b.apps.length} app{b.apps.length === 1 ? '' : 's'}</div>
        <ol className="song-rows">
          {b.apps.map((a, i) => (
            <li key={'a' + i} className="song-row app-row" data-testid="app-line">
              <Badge a={a} />
              <span className="song-what"><b>{a.app}</b><span>opened {a.opens} time{a.opens === 1 ? '' : 's'}</span></span>
              <span className="song-dur">{dur(a.mins)}</span>
            </li>
          ))}
          {b.rows.length > 1 && <li className="app-sep">In order</li>}
          {b.rows.length > 1 && b.rows.map((r, i) => (
            <li key={'r' + i} className="song-row" data-testid="app-order">
              <span className="song-time">{clock(r.s)}</span>
              <Badge a={r} />
              <span className="song-what"><b>{r.app}</b></span>
              <span className="song-dur">{dur(r.mins)}</span>
            </li>
          ))}
        </ol>
        <div className="mind-links"><button type="button" className="rail-log" onClick={onClose}>Close</button></div>
      </div>
    </div>
  )
}

function Lane({ id, marks, frac, right, onTip, onOpen = null }) {
  const lead = (m) => (m.plays && !m.cover ? m.plays[0] : null)
  const found = useSongCovers(marks.map(lead).filter(Boolean))
  marks = marks.map(m => (lead(m) && found(lead(m)) ? { ...m, cover: found(lead(m)) } : m))
  const colorOf = useCoverColors(marks.map(m => m.cover).filter(Boolean))
  return (
    <div className="layer-lane" data-testid={`lane-${id}`} style={{ right }}>
      {marks.map((m, i) => {
        const a = frac(m.s), b = frac(m.e)
        return (
          <button key={i} type="button" className={`layer-mark ${m.travel ? 'travel' : ''} ${m.cover ? 'cover' : ''}`} aria-label={`${m.label}, ${span(m)}`}
            style={{ top: `${a * 100}%`, height: `max(18px, ${(b - a) * 100}%)`, right: (m.col || 0) * 12, '--c': m.cover ? colorOf(m.cover) : m.color }}
            onClick={(e) => { e.stopPropagation(); if (onOpen && (m.plays || m.uses)) { onOpen(m); return } onTip({ top: a, right: right + (m.col || 0) * 12 + 30, text: m.lines ? [span(m), ...m.lines].join('\n') : `${m.label} · ${span(m)}` }) }}>
            <span className="layer-trail" />
            {m.cover
              ? <span className="layer-icon cover">{glyphOf(m.glyph)}<img src={m.cover} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = 'none' }} /></span>
              : <span className="layer-icon">{glyphOf(m.glyph)}</span>}
            {m.badge && <span className="layer-badge">{m.badge}</span>}
          </button>
        )
      })}
    </div>
  )
}

// frac(ms) → 0..1 down the rail (DayRail's railFrac). width: the timeline's px width.
export function LayerLanes({ layers, frac, width, dayStartMs, nowMs, isToday, sessions = [], plays = [], stops = [], checkins = [], episodes = [], fxIcon = null, feels = [], onRate = null }) {
  const [tip, setTip] = useState(null)
  const [songSheet, setSongSheet] = useState(null)   // the listening stretch opened as a popup
  const [appSheet, setAppSheet] = useState(null)     // a stretch on the phone opened as a popup
  const on = layers.on
  const from = dayStartMs, to = dayStartMs + 86400000
  const until = isToday ? Math.min(nowMs, to) : to
  const apps = useMemo(() => (on.apps ? appMarks(sessions, { from, to }) : []), [on.apps, sessions, from])   // eslint-disable-line react-hooks/exhaustive-deps
  const songs = useMemo(() => (on.songs ? songMarks(plays, { from, to }) : []), [on.songs, plays, from])   // eslint-disable-line react-hooks/exhaustive-deps
  const places = useMemo(() => (on.places
    ? placeMarks(dayPath(stops, { from, to: until, now: nowMs, nameOf: spotName, kindOf: kindOfStop, modeOf: tripMode, modeLabel: (m) => modeMeta(m).label }))
    : []), [on.places, stops, from, until])   // eslint-disable-line react-hooks/exhaustive-deps
  const moods = useMemo(() => (on.mood ? moodStops(checkins, { from, to }) : []), [on.mood, checkins, from])   // eslint-disable-line react-hooks/exhaustive-deps
  const sleeps = useMemo(() => (on.mood ? sleepSpans(sessions, { from, to }) : []), [on.mood, sessions, from])   // eslint-disable-line react-hooks/exhaustive-deps
  const pieces = useMemo(() => ribbonPieces(moods, sleeps, until), [moods, sleeps, until])
  useEffect(() => { if (!tip) return; const t = setTimeout(() => setTip(null), 5000); return () => clearTimeout(t) }, [tip])
  const active = LAYERS.filter(l => on[l.id])
  // The lanes live in the side tab: closed, there is nothing on the day.
  if (!layers.open || !width) return null
  // Lanes stack inward from the right, clear of the tick circles; a layer
  // with nothing in it takes no room.
  // A layer with nothing recorded draws nothing; one quiet line says so.
  const has = { apps: apps.length, places: places.length, songs: songs.length, mood: moods.length + episodes.length + sleeps.length }
  const bare = active.filter(l => !has[l.id]).map(l => l.label.toLowerCase())
  const empty = () => null
  const shown = active.filter(l => has[l.id])
  // The buttons take the panel's right-hand strip (BTN_STRIP wide); the lanes
  // start clear of it, so a button never sits on top of a mark.
  const BTN_STRIP = 62
  const rightOf = (id) => BTN_STRIP + shown.findIndex(l => l.id === id) * 34
  const panelW = BTN_STRIP + shown.length * 34 + (shown.length ? 6 : 0)
  return (
    <div className="rail-layers" data-testid="rail-layers" style={{ width }}>
      {/* The tab's own space: a frosted column down the right of the day. The
          lanes sit in it, lined up with the tasks beside it, not on them. */}
      <div className="layer-panel" data-testid="layer-panel" style={{ width: panelW }} />
      {on.apps && (apps.length ? <Lane id="apps" marks={apps} frac={frac} right={rightOf('apps')} onTip={setTip} onOpen={setAppSheet} /> : empty('apps'))}
      {on.places && (places.length ? <Lane id="places" marks={places} frac={frac} right={rightOf('places')} onTip={setTip} /> : empty('places'))}
      {on.songs && (songs.length ? <Lane id="songs" marks={songs} frac={frac} right={rightOf('songs')} onTip={setTip} onOpen={setSongSheet} /> : empty('songs'))}
      {on.mood && (moods.length || episodes.length || sleeps.length ? (
        <div className="layer-lane" data-testid="lane-mood" style={{ right: rightOf('mood') }}>
          {/* The ribbon: from each check-in to the next, colour sliding and width easing. */}
          {/* Asleep: no mood here, only the night itself, from when the phone
              went down to when it was picked up. */}
          {sleeps.map((z, i) => {
            const a = frac(z.s), b = frac(z.e)
            const mins = Math.round((z.fullE - z.fullS) / 60000)
            return (
              <button key={'z' + i} type="button" className="layer-sleep" data-testid="layer-sleep" aria-label="Asleep"
                style={{ top: `${a * 100}%`, height: `max(26px, ${(b - a) * 100}%)` }}
                onClick={(e) => { e.stopPropagation(); setTip({ top: a, right: rightOf('mood') + 30, text: `Asleep ${clock(z.fullS)} – ${clock(z.fullE)} · ${Math.floor(mins / 60)}h ${mins % 60}m` }) }}>
                <span className="layer-sleep-moon"><InlineIcon id="moon" size={13} /></span>
                <span className="layer-sleep-z">z<i>z</i><b>z</b></span>
              </button>
            )
          })}
          {pieces.map((m, i) => {
            const a = frac(m.s), b = frac(m.e)
            return (
              <button key={'r' + i} type="button" className="layer-ribbon" aria-label={`Check-in at ${clock(m.s)}`}
                style={{ top: `${a * 100}%`, height: `max(10px, ${(b - a) * 100}%)`,
                  background: `linear-gradient(${m.from}, ${m.to || 'transparent'})`,
                  clipPath: `polygon(${10 - m.w0 / 2}px 0, ${10 + m.w0 / 2}px 0, ${10 + m.w1 / 2}px 100%, ${10 - m.w1 / 2}px 100%)` }}
                onClick={(e) => { e.stopPropagation(); setTip({ top: a, right: rightOf('mood') + 30, text: `Mood ${Number(m.checkin.moodFine ?? m.checkin.mood).toFixed(1)}${m.checkin.health != null ? ` · health ${Number(m.checkin.health).toFixed(1)}` : ''} · ${clock(m.s)}` }) }} />
            )
          })}
          {episodes.map((e, i) => {
            const s = Math.max(Date.parse(e.start), from), en = e.end ? Math.min(Date.parse(e.end), to) : until
            const a = frac(s), b = frac(Math.max(en, s))
            return (
              <button key={'e' + i} type="button" className="layer-mark" aria-label={e.fx.name}
                style={{ top: `${a * 100}%`, height: `max(18px, ${(b - a) * 100}%)`, right: 22 + (i % 2) * 12, '--c': e.fx.color }}
                onClick={(ev) => { ev.stopPropagation(); setTip({ top: a, right: rightOf('mood') + 48, text: `${e.fx.name} · ${clock(s)}${e.end ? ' – ' + clock(en) : ' – now'}` }) }}>
                <span className="layer-trail" />
                <span className="layer-icon">{fxIcon ? fxIcon(e.fx) : '•'}</span>
              </button>
            )
          })}
        </div>
      ) : empty('mood'))}
      {bare.length > 0 && <span className="layer-none" data-testid="layer-none" style={{ top: `${frac(isToday ? nowMs : from + 12 * 3600000) * 100}%`, right: panelW + 6 }}>nothing recorded for {bare.join(', ')}</span>}
      {/* Over the whole app, not inside the lane's own layer. */}
      {appSheet && createPortal(<AppSheet mark={appSheet} onClose={() => setAppSheet(null)} />, document.body)}
      {songSheet && createPortal(<SongSheet mark={songSheet} feels={feels} onRate={onRate} onClose={() => setSongSheet(null)} />, document.body)}
      {tip && <button type="button" className="layer-tip" style={{ top: `${tip.top * 100}%`, right: tip.right }} onClick={() => setTip(null)}>{tip.text}</button>}
    </div>
  )
}
