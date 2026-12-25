// src/components/DayRail.jsx
// ─────────────────────────────────────────────────────────────
// The unintrusive wellness rail down the left of the Today tab. A luminescent
// "mind" blob rides the left edge at the current time and drifts down as the day
// goes on. Tapping it dims the rest of the screen (a film tinted to your accent)
// and fans bubbles out to its right. The cloud opens one sheet for how you are:
// a mood moment (with an optional note about *why*) and a physical/mental
// condition (with an optional description), either or both, logged together.
// Both can carry photos — they are
// stored a row apiece and referenced by id, so the trackers' own synced blobs
// stay small no matter how many pictures you attach (see lib/photos.js).
//
// Everything you log lands on the rail at the time you logged it: mood clouds
// float beside their moment; status effects drop an icon whose colour trails
// downward to show how long it has lasted, running to the blob (and vanishing
// behind it) while still active. Tapping a trail ends that effect (asking, the
// first time). Markers that crowd the same time shrink and fan diagonally.
//
// Time travel. Feelings rarely get written down while they're happening, so the
// rail lets you place them after the fact:
//   • A past day has no blob (there is no "now" on it) — instead a small clock
//     winding backwards hovers at the top of the timeline and asks whether you
//     want to record something for that day. It opens the same two bubbles.
//   • Holding today's blob down toggles *timed mode*, and the blob wears the
//     answer: a ring of clock ticks gathers around its amorphous edge, turning
//     slowly backwards. Off, everything lands at this instant, exactly as it
//     always has. On, both sheets grow a "when" row so a moment can be given a
//     time, and a feeling or a condition a whole time frame. The choice is
//     remembered between visits.
//   • Tapping any marker opens its detail card, which reads back the span it
//     covers and lets you correct either end of it.
//
// And the blob notices when you *stop* coming. A mood tracker only ever hears
// from the days you were well enough to open it, which is precisely backwards:
// the stretches worth recording are the ones you disappear into. So when you
// come back after being away longer than your rule allows (see lib/absence.js —
// measured in waking hours, so a night's sleep is never mistaken for absence),
// the blob says so and offers to fill that stretch in: one mood, written across
// every day it covered, and any condition you were carrying recorded as the one
// long span it really was. Declining files the question away for good rather
// than asking again tomorrow — the rewind clock is still there if you change
// your mind.
// ─────────────────────────────────────────────────────────────
import { energyToSave } from '../lib/energy.js'
import { dayFacts, nextQuote, daySignals } from '../lib/blobSays.js'
import { useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react'
import { Glyph, iconColorOn } from '../lib/glyphs.jsx'
import { GuideBlob, MoodCloud } from '../lib/critters.jsx'
import ColorPickRow from './ColorPickRow.jsx'
import { EffectIcon, InlineIcon } from './IconPicker.jsx'
import IconSearchSheet from './IconSearchSheet.jsx'
import { PhotoPicker, PhotoStrip } from './PhotoAttach.jsx'
import TimeField from './TimeField.jsx'
import { snapMins } from '../lib/holdDrag.js'
import { fmt12, minsToHHMM } from '../lib/importedTasks.js'
import { savePhotos, deletePhoto, photoIds } from '../lib/photos.js'
import {
  DEFAULT_ABSENCE_RULE, absenceLength, whenPhrase, buildCatchUp,
  makeStretch, daysAgoStart, STRETCH_CHOICES, streakPhrase,
  activityIntervals, activityByDay, suggestStretch,
} from '../lib/absence.js'
import { getVisits } from '../lib/presence.js'
import StretchCalendar from './StretchCalendar.jsx'
import { MoodGradient, HealthSlider, EnergySlider, cloudOf, cloudSize } from './MoodPick.jsx'
import { LayerBar, LayerLanes, useDayLayers } from './DayLayers.jsx'
import {
  dayKey, keyToDate, MOODS, emotionsForMood, moodMeta, selectableEmotions, makeEmotion, emotionMeta, EMOTION_PALETTE, checkinsForDay,
  DEFAULT_EFFECTS, POSITIVE_EFFECTS, makeEffect, EFFECT_COLORS, isActive, activeEpisode, startEpisode, endEpisode, setEpisodeNote,
  setEpisodePhotos, patchEpisode, patchCheckin, addEpisode, setEpisodeIntensity,
  atTimeOn, timeOf, spanOk, spanMinutes,
  INTENSITY_MAX, intensityLabel, intensityColor, conditionIntensityColor, conditionIntensityLabel, isGoodState, strengthLabel, strengthColor,
  episodeMinutes, fmtDuration, applyCheckIn, awardPetals,
} from '../lib/wellness.js'

// The waking-day window the rail spans, in hours. 6am → midnight.
const DAY_START = 6, DAY_END = 24
const clockTime = (ts) => { try { return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) } catch { return '' } }
// Fraction (0..1) of a timestamp within the visible window of a *given* day.
// Measured from that day's local midnight, so a marker or episode that belongs
// to a past day — or an open episode still running past the window — clamps to
// the day's edges instead of mis-reading its clock time onto the wrong day.
const fracInDay = (ms, dayStartMs) => {
  const h = (ms - dayStartMs) / 3600000
  return Math.max(0, Math.min(1, (h - DAY_START) / (DAY_END - DAY_START)))
}

// Timed mode is a preference, not a per-day choice: flip the blob's clock on and
// every sheet keeps offering times until you flip it back.
const TIMED_KEY = 'bloom_rail_timed'
const readTimed = () => { try { return localStorage.getItem(TIMED_KEY) === '1' } catch { return false } }
const writeTimed = (on) => { try { localStorage.setItem(TIMED_KEY, on ? '1' : '0') } catch {} }

// "yesterday" reads wrong after "on", so the phrase and the bare name are two
// different things: dayLabel gives the name, onDay the phrase you can drop into
// a sentence ("on Friday", but plain "yesterday").
const onDay = (name) => (name === 'yesterday' ? name : `on ${name}`)
// A day key moved along by `n` days. Local-midnight anchored, so it steps over
// a DST boundary without landing on the wrong date.
const shiftKey = (key, n) => { const d = keyToDate(key); d.setDate(d.getDate() + n); return dayKey(d) }
// "Friday" / "Sep 3" — how a past day names itself in the clock's invitation.
// It also names days ahead of today, because a span that crossed midnight can
// carry an end that lands on one.
function dayLabel(key) {
  const d = keyToDate(key)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const diff = Math.round((today - d) / 86400000)
  if (diff === 0) return 'today'
  if (diff === 1) return 'yesterday'
  if (diff === -1) return 'tomorrow'
  if (diff > 1 && diff < 7) return d.toLocaleDateString('en-US', { weekday: 'long' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
// A moment's clock time — with the day named whenever it falls outside the day
// being looked at. A condition that started last night and is still going has
// to read "yesterday 7:58 PM" on today's rail; bare "7:58 PM" would claim it
// began this morning.
function stampOn(iso, dayStartMs) {
  const ms = typeof iso === 'number' ? iso : Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  if (ms >= dayStartMs && ms < dayStartMs + 86400000) return clockTime(ms)
  return `${dayLabel(dayKey(new Date(ms)))} ${clockTime(ms)}`
}

// A clock whose hands sweep *backwards* — the rail's little time machine. It
// marks a day that has already happened and, tapped, opens the same two bubbles
// the blob does.
function RewindClock({ size = 34 }) {
  return (
    <svg className="rail-clockface" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <circle cx="20" cy="20" r="17" fill="#fff" stroke="currentColor" strokeWidth="2" opacity="0.95" />
      {[0, 90, 180, 270].map(a => (
        <line key={a} x1="20" y1="6.5" x2="20" y2="9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
          opacity="0.5" transform={`rotate(${a} 20 20)`} />
      ))}
      <g className="rail-hand rail-hand-h"><line x1="20" y1="20" x2="20" y2="12.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></g>
      <g className="rail-hand rail-hand-m"><line x1="20" y1="20" x2="20" y2="9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></g>
      <circle cx="20" cy="20" r="1.9" fill="currentColor" />
    </svg>
  )
}


// What the blob says once a stretch has been written down: what it was, how
// long it ran, what was swept off those days, and then nothing more to do.
function loggedLine({ names, dayCount, released }) {
  const what = streakPhrase(names, dayCount)
  const over = dayCount > 1 ? ` across ${dayCount} days` : ''
  const head = what ? `Written down: ${what}.` : `Written down${over}.`
  const swept = released > 0
    ? ` ${released} thing${released > 1 ? 's' : ''} let go of, too.`
    : ''
  return `${head}${swept} Those days are logged — today can start from here.`
}

export default function DayRail({
  checkins = [], persistCheckins, effects, persistEffects,
  episodes = [], persistEpisodes, game, persistGame,
  emotionPrefs, persistEmotionPrefs,
  rules, absence = null, onResolveAbsence,
  openCatchUp = 0,  // goes up when "Fill it in" is tapped on Today's line
  countWaiting, onReleaseDays,
  dateKey = dayKey(), isToday = true,
  media = null,
  facts = null,     // today's timeline as the blob tells it: { done, open, current, next } (lib/blobSays.js)
  gapMoment = null,
  bedtime = null,   // { due, start } while tonight's goodnight is waiting to be started (components/Mind.jsx)
  onLogFood = null, // opens the camera for a meal; has to run inside the tap itself
}) {
  // The day this rail represents. Today is interactive (the blob logs new
  // moments); a past day is a read-only record of what was tracked then.
  const today = dateKey
  const dayStartMs = useMemo(() => { const d = keyToDate(dateKey); d.setHours(0, 0, 0, 0); return d.getTime() }, [dateKey])
  const effectList = (effects && effects.length) ? effects : DEFAULT_EFFECTS
  const byId = useMemo(() => new Map(effectList.map(f => [f.id, f])), [effectList])
  const [nowMs, setNowMs] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNowMs(Date.now()), 30000); return () => clearInterval(t) }, [])

  const [menu, setMenu] = useState(false)          // radial open
  const [sheet, setSheet] = useState(null)         // 'mood' (mood, body and mind) | 'catchup' | null
  const [moodDetail, setMoodDetail] = useState(null)   // a tapped cloud
  const [openTip, setOpenTip] = useState(null)         // a tapped "opened at" tick
  const [mediaTip, setMediaTip] = useState(null)       // a tapped app bar or song dot on the media lane
  // Timed mode: the sheets offer a time (and an end time) instead of stamping
  // "now". It is a remembered preference on today, and simply how a past day
  // works — there is no "now" back there to log against.
  const [timedPref, setTimedPref] = useState(readTimed)
  const timed = isToday ? timedPref : true
  // The mode is switched by *holding* the blob, not by another bubble crowding
  // its crown. A held press flips it, says so briefly, and is swallowed by the
  // click that follows so the menu doesn't also open.
  const [flash, setFlash] = useState(null)
  const blobHold = useRef(null)
  const heldFired = useRef(false)
  const toggleTimed = () => {
    const next = !timedPref
    writeTimed(next)
    setTimedPref(next)
    setFlash(next
      ? 'Timed mode — what you log can carry its own start and end.'
      : 'Back to the present — everything lands at this moment.')
    try { navigator.vibrate && navigator.vibrate(12) } catch {}
  }
  const startHoldBlob = () => {
    heldFired.current = false
    clearTimeout(blobHold.current)
    blobHold.current = setTimeout(() => { heldFired.current = true; toggleTimed() }, 450)
  }
  const endHoldBlob = () => clearTimeout(blobHold.current)
  const blobClick = () => {
    if (heldFired.current) { heldFired.current = false; return }   // the press was a hold
    if (menu) closeAll(); else openMenu()
  }
  useEffect(() => {
    if (!flash) return
    // Long enough to actually be read: a mode switch is a glance, but "those
    // days are logged" is the one line the whole catch-up was for.
    const t = setTimeout(() => setFlash(null), Math.min(9000, 2800 + flash.length * 45))
    return () => clearTimeout(t)
  }, [flash])
  useEffect(() => () => clearTimeout(blobHold.current), [])
  // The clock's invitation introduces itself when a past day opens, then gets
  // out of the timeline's way. Hovering or focusing the clock brings it back.
  const [asking, setAsking] = useState(false)
  useEffect(() => { setAsking(!isToday) }, [isToday, dateKey])
  useEffect(() => {
    if (!asking) return
    const t = setTimeout(() => setAsking(false), 6000)
    return () => clearTimeout(t)
  }, [asking])
  const nowFrac = fracInDay(nowMs, dayStartMs)
  const blobRef = useRef(null)
  const clockRef = useRef(null)
  const railRef = useRef(null)
  const [anchor, setAnchor] = useState(null)       // blob centre in viewport px
  // The timeline lays tasks out proportionally (per-task minimums, blocks and
  // capped gaps), so a plain 6am→midnight scale drifts from where a moment
  // actually sits on screen. Read the timeline's own geometry — each task pill
  // carries its start/end minute, plus the live "now" nodule — and build one
  // time→fraction map of the rail. Every rail element (moods, trails, the blob)
  // is placed through it, so they stay locked to the timeline, not the clock.
  const [timeMap, setTimeMap] = useState([])
  const [nodFrac, setNodFrac] = useState(null)   // the now dot's height on the rail, when it is drawn
  // Rail height in px, so the blob's body size can be expressed as a fraction.
  const [railH, setRailH] = useState(0)
  const [hostW, setHostW] = useState(0)   // the timeline's width, for the layers on its right
  const [hostEdge, setHostEdge] = useState(0)   // gap between the timeline's right edge and the screen's
  const dayLayers = useDayLayers()
  useEffect(() => {
    const measure = () => {
      const rail = railRef.current
      if (!rail) return
      const rr = rail.getBoundingClientRect()
      if (!rr.height) return
      const at = (px) => (px - rr.top) / rr.height
      const anchors = []
      // Tasks, and every piece of a block: an open stretch of one, and the
      // single row a collapsed block folds into. Without the collapsed row the
      // block's hours had nothing to hold on to, so the blob and every mark
      // inside them slid off to wherever the next task happened to be.
      document.querySelectorAll('[data-task-span], [data-time-span]').forEach(pl => {
        const sm = Number(pl.dataset.smin), em = Number(pl.dataset.emin)
        const b = pl.getBoundingClientRect()
        if (Number.isFinite(sm) && pl.dataset.smin !== '') anchors.push({ min: sm, frac: at(b.top) })
        if (Number.isFinite(em) && pl.dataset.emin !== '') anchors.push({ min: em, frac: at(b.bottom) })
      })
      // The now dot is where now is. Anything that disagrees with it (a task
      // that started before now but is drawn below the dot, or one still to
      // come drawn above it, like a block that ran on or a done item left in
      // place) is dropped, so it can't drag the blob off the dot. Keeping
      // those and evening them out is what slid the blob away every day.
      const nod = isToday ? document.querySelector('[data-now-nodule]') : null
      let nodAt = null
      if (nod) {
        const nr = nod.getBoundingClientRect()
        if (nr.height) {
          nodAt = { min: (nowMs - dayStartMs) / 60000, frac: at(nr.top + nr.height / 2) }
          for (let i = anchors.length - 1; i >= 0; i--) {
            const a = anchors[i]
            if ((a.min < nodAt.min && a.frac > nodAt.frac) || (a.min > nodAt.min && a.frac < nodAt.frac)) anchors.splice(i, 1)
          }
          anchors.push(nodAt)
        }
      }
      setNodFrac(nodAt ? Math.max(0, Math.min(1, nodAt.frac)) : null)
      // Pin the rail's ends to the waking-day window so moments outside the
      // scheduled range still land sensibly. It starts where the timeline does:
      // above that are Look back and Bloom's line, which nothing here may cover.
      const topEl = document.querySelector('[data-timeline-top]')
      const first = topEl ? Math.min(at(topEl.getBoundingClientRect().top + BLOB_R + 4), ...anchors.map(a => a.frac)) : 0
      anchors.push({ min: DAY_START * 60, frac: Math.max(0, first) }, { min: DAY_END * 60, frac: 1 })
      anchors.sort((a, b) => a.min - b.min)
      // Keep it monotonic: two tasks can share a start time (or a short task can
      // be drawn below a longer one that ends later), which would otherwise make
      // the map run backwards.
      let prev = -Infinity
      const clean = []
      for (const a of anchors) {
        if (clean.length && a.min === clean[clean.length - 1].min) continue
        const f = Math.max(prev, Math.max(0, Math.min(1, a.frac)))
        clean.push({ min: a.min, frac: f }); prev = f
      }
      setRailH(rr.height)
      setHostW(rail.parentElement ? rail.parentElement.clientWidth : 0)
      setHostEdge(rail.parentElement ? Math.max(0, Math.round(document.documentElement.clientWidth - rail.parentElement.getBoundingClientRect().right)) : 0)
      setTimeMap(clean)
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    const host = railRef.current?.parentElement
    if (ro && host) ro.observe(host)
    window.addEventListener('resize', measure)
    // The nodule hops between tasks as time passes / items complete without the
    // container resizing, so poll gently as a backstop.
    const t = setInterval(measure, 2000)
    return () => { ro && ro.disconnect(); window.removeEventListener('resize', measure); clearInterval(t) }
  }, [isToday, nowMs, dayStartMs, checkins, episodes])

  // Interpolate a minute-of-day onto the rail through the measured map; null
  // until it is ready, so callers fall back to the fractional day scale.
  const fracForMin = (min) => {
    const a = timeMap
    if (a.length < 2) return null
    if (min <= a[0].min) return a[0].frac
    if (min >= a[a.length - 1].min) return a[a.length - 1].frac
    for (let i = 1; i < a.length; i++) {
      if (min <= a[i].min) {
        const p = a[i - 1], q = a[i], span = (q.min - p.min) || 1
        return p.frac + ((min - p.min) / span) * (q.frac - p.frac)
      }
    }
    return a[a.length - 1].frac
  }
  // A timestamp → rail fraction, mapped through the timeline where possible.
  const railFrac = (ms) => {
    const f = fracForMin((ms - dayStartMs) / 60000)
    return f != null ? f : fracInDay(ms, dayStartMs)
  }
  // Where the blob sits: "now" through the same map, so it centres on the
  // timeline's nodule and every trail runs true to it.
  // With the now dot drawn, the blob sits on it, full stop.
  const blobFrac = (() => {
    if (isToday && nodFrac != null) return nodFrac
    const f = fracForMin((nowMs - dayStartMs) / 60000); return f != null ? f : nowFrac
  })()

  // ── Tap or hold the line at a past time ───────────────────────────────
  // Press and hold beside the timeline (the time column and the line itself,
  // not a task's pill, which has its own hold to move it) and the same mood
  // and body sheet opens, already set to the time you held. Keep holding and
  // drag up or down to cover a stretch instead of one moment. On today only
  // the past counts: there is nothing to log about an hour that hasn't come.
  const [lineHold, setLineHold] = useState(null)   // { y, min, y2, min2 } in viewport px while held
  const [preset, setPreset] = useState(null)       // { start, end } handed to the sheet a hold opened
  // The timeline's explicit gap action opens the same manual logger, with
  // the elapsed start/end and no invented mood or activity.
  useEffect(() => {
    if (!gapMoment || gapMoment.dateKey !== dateKey) return
    setMenu(false); setMoodDetail(null)
    setPreset({ start: gapMoment.start, end: gapMoment.end, fromGap: true })
    setSheet('mood')
  }, [gapMoment]) // a new tap, not a change of the viewed day, opens it

  const live = useRef({})
  live.current = { nowMs, dayStartMs, isToday, timeMap, busy: !!(menu || sheet || moodDetail) }
  useEffect(() => {
    const host = railRef.current?.parentElement
    if (!host) return
    const ZONE = 104      // px from the timeline's left edge: the time column and the line
    const SLOP = 10       // px a finger can drift before the hold, and still be holding
    const HOLD_MS = 450
    let st = null
    const root = document.documentElement
    // Invert the same measured map that positions wellness markers, even
    // after scrolling or on an empty timeline.
    const anchorsNow = () => {
      const rr = railRef.current?.getBoundingClientRect()
      if (!rr || !rr.height) return []
      const map = live.current.timeMap
      return (map.length >= 2 ? map : [
        { min: DAY_START * 60, frac: 0 }, { min: DAY_END * 60, frac: 1 }
      ]).map(a => ({ y: rr.height * a.frac, min: a.min }))
    }
    const nowMin = () => { const L = live.current; return L.isToday ? (Date.now() - L.dayStartMs) / 60000 : 24 * 60 }
    const rawAt = (anchors, clientY) => {
      const rr = railRef.current?.getBoundingClientRect()
      if (!rr || !anchors.length) return null
      const y = clientY - rr.top
      if (y < anchors[0].y) return anchors[0].min
      // Several times can share an exact height (e.g. 6am and the first
      // task's 8am start). Use the LAST one before the next visible span:
      // skipping it would incorrectly stretch 6am across that first task.
      for (let i = 1; i < anchors.length; i++) {
        const p = anchors[i - 1], q = anchors[i]
        if (y < q.y && q.y > p.y)
          return p.min + (q.min - p.min) * (y - p.y) / (q.y - p.y)
      }
      return anchors.at(-1).min
    }
    const minAt = (clientY, exact = false) => {
      const m = rawAt(st?.anchors || [], clientY)
      if (m == null) return null
      const bounded = Math.max(0, Math.min(1439, Math.floor(nowMin()), m))
      return exact ? Math.min(Math.floor(nowMin()), Math.round(bounded)) : Math.min(Math.floor(nowMin()), snapMins(bounded))
    }
    const clear = () => {
      if (st) clearTimeout(st.timer)
      st = null
      root.classList.remove('line-holding')
      setLineHold(null)
    }
    // The press that opened the sheet ends in a click; it mustn't land on
    // whatever sits under the finger.
    const swallowClick = () => {
      const eat = (e) => { e.preventDefault(); e.stopPropagation() }
      window.addEventListener('click', eat, true)
      setTimeout(() => window.removeEventListener('click', eat, true), 350)
    }
    const down = (e) => {
      if (e.button != null && e.button !== 0) return
      if (live.current.busy) return
      const hr = host.getBoundingClientRect()
      const x = e.clientX - hr.left
      if (x < 0 || x > ZONE) return
      const t = e.target
      if (t && t.closest && t.closest('button, a, input, textarea, select, label, [role="button"], [data-task-span], .rail-sheet, .rail-blob')) return
      const rr = railRef.current?.getBoundingClientRect()
      if (!rr || e.clientY < rr.top + (live.current.timeMap[0]?.frac || 0) * rr.height || e.clientY > rr.bottom) return
      // Only the line (not the surrounding empty gutter) accepts a quick tap.
      const tap = !!t?.closest?.('.rail-record-line') || (Math.abs(x - 78) <= 8 && !t?.closest?.('[data-time-span]'))
      clear()
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false, anchors: anchorsNow(), tap }
      root.classList.add('line-holding')
      st.timer = setTimeout(() => {
        if (!st) return
        st.anchors = anchorsNow()
        const raw = rawAt(st.anchors, st.y)
        // On today, a press below "now" is in the future: let it go.
        if (raw == null || raw > nowMin() + 2) { clear(); return }
        st.active = true
        try { host.setPointerCapture(st.id) } catch {}
        try { navigator.vibrate && navigator.vibrate(12) } catch {}
        const m = minAt(st.y)
        setLineHold({ y: st.y, min: m, y2: st.y, min2: m })
      }, HOLD_MS)
    }
    const move = (e) => {
      if (!st || e.pointerId !== st.id) return
      if (!st.active) {
        if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > SLOP) clear()   // a scroll, not a hold
        return
      }
      e.preventDefault()
      const m2 = minAt(e.clientY)
      setLineHold(h => h ? { ...h, y2: e.clientY, min2: m2 } : h)
    }
    const up = (e) => {
      if (!st || e.pointerId !== st.id) return
      if (!st.active) {
        const raw = rawAt(st.anchors, st.y)
        const m = st.tap && raw != null && raw <= nowMin() ? minAt(st.y, true) : null
        clear()
        if (m == null) return
        swallowClick()
        setMenu(false); setMoodDetail(null)
        setPreset({ start: minsToHHMM(m), end: '' })
        setSheet('mood')
        return
      }
      const a = minAt(st.y), b = minAt(e.clientY)
      clear()
      if (a == null) return
      const lo = Math.min(a, b ?? a), hi = Math.max(a, b ?? a)
      swallowClick()
      setMenu(false); setMoodDetail(null)
      setPreset({ start: minsToHHMM(lo), end: hi - lo >= 5 ? minsToHHMM(hi) : '' })
      setSheet('mood')
    }
    const cancel = (e) => { if (st && (!e || e.pointerId === st.id)) clear() }
    // Once the hold counts, the page stays still under the finger.
    const touchMove = (e) => { if (st && st.active) e.preventDefault() }
    // A long press would otherwise select text or bring up the browser's menu.
    const noMenu = (e) => { if (st) e.preventDefault() }
    host.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    host.addEventListener('touchmove', touchMove, { passive: false })
    host.addEventListener('contextmenu', noMenu)
    document.addEventListener('selectstart', noMenu)
    return () => {
      clear()
      host.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      host.removeEventListener('touchmove', touchMove)
      host.removeEventListener('contextmenu', noMenu)
      document.removeEventListener('selectstart', noMenu)
    }
  }, [])

  // A moment logged "now" lands exactly where the blob is, so it would sit
  // buried under its body. Instead those clouds hover just above the blob —
  // fanned radially around its crown — and only settle onto the rail once the
  // blob has drifted past the time they were logged at, i.e. once its whole
  // body clears that point.
  const BLOB_R = 30                       // half the blob's 54px body, plus a hair
  const heldAloft = (ms) => isToday && railH > 0 && (blobFrac - BLOB_R / railH) <= railFrac(ms)
  // The emotions offered in the picker (built-ins + custom, minus hidden). The
  // module registry is kept in sync by App on load and on every save, so this
  // recomputes whenever the prefs blob changes.
  const emotionOptions = useMemo(() => selectableEmotions(), [emotionPrefs])
  const closeAll = () => { setMenu(false); setSheet(null); setMoodDetail(null); setPreset(null) }
  // The menu fans out of whatever opened it — the blob today, the rewind clock
  // on a past day — so the bubbles always appear to come out of that thing.
  // A new quote every time the menu opens, fitted to what the day holds (lib/blobSays.js).
  const [quote, setQuote] = useState(null)
  const openMenu = () => {
    if (isToday) {
      const low = effectList.some(f => !f.good && isActive(episodes, f.id)) || (lastMoodToday != null && lastMoodToday <= 2)
      setQuote(nextQuote(daySignals({ ...(facts || {}), low })))
    }
    const r = (isToday ? blobRef : clockRef).current?.getBoundingClientRect()
    if (r) setAnchor({ left: r.left + r.width / 2, top: r.top + r.height / 2 })
    setMenu(true)
  }

  const todayMoments = useMemo(() => checkinsForDay(checkins, today), [checkins, today])
  const lastMood = todayMoments.length ? todayMoments[todayMoments.length - 1].mood : 4
  const lastMoodToday = todayMoments.length ? todayMoments[todayMoments.length - 1].mood : null

  // The viewed day's status episodes (any span that touches it), resolved with
  // their effect. An open episode is capped at "now" today, or at the day's end
  // on a past day — so a past day keeps the trails exactly as they were tracked.
  const dayEndMs = dayStartMs + 86400000
  const openCap = isToday ? nowMs : dayEndMs
  // Any span that touches this day, including one that began earlier and was
  // never ended: a condition doesn't stop at midnight, so swollen joints you
  // were still carrying last night are still with you this morning, and the
  // rail has to say so. What such a span must not do is pretend it began here —
  // that was the old misreading, its marker clamped to the top of the rail
  // still wearing yesterday's clock time. So anything carried in is flagged,
  // drawn from the day's own start, and reads back with its real start day
  // named.
  const todayEpisodes = useMemo(() => {
    return (episodes || []).filter(e => {
      const s = Date.parse(e.start)
      const en = e.end ? Date.parse(e.end) : openCap
      return s < dayEndMs && en >= dayStartMs
    }).map(e => ({ ...e, fx: byId.get(e.effectId), carried: Date.parse(e.start) < dayStartMs })).filter(e => e.fx)
  }, [episodes, byId, openCap, dayStartMs, dayEndMs])

  // Markers that share a moment fan out diagonally and shrink so a cloud + an
  // effect at the same time read as one slot.
  const markers = useMemo(() => {
    const list = [
      ...todayMoments.map(c => ({ type: 'mood', key: c.id, frac: fracInDay(Date.parse(c.ts), dayStartMs), data: c })),
      // A carried-in span has no start on this day's clock, so it clusters at
      // the day's own beginning rather than wherever yesterday's time lands.
      ...todayEpisodes.map(e => ({ type: 'fx', key: e.id, frac: fracInDay(e.carried ? dayStartMs : Date.parse(e.start), dayStartMs), data: e })),
    ].sort((a, b) => a.frac - b.frac)
    let cluster = -1, prev = -Infinity
    return list.map(m => {
      if (m.frac - prev < 0.035) cluster += 1; else cluster = 0
      prev = m.frac
      return { ...m, cluster }
    })
  }, [todayMoments, todayEpisodes, dayStartMs])

  // Everything the blob is currently holding — moods and status icons alike —
  // so each gets its own angle on the crown.
  const markerAt = (m) => (m.type === 'fx' && m.data.carried ? dayStartMs : Date.parse(m.type === 'mood' ? m.data.ts : m.data.start))
  const heldMarks = markers.filter(m => heldAloft(markerAt(m))).map(m => m.key)

  // ── Actions ──────────────────────────────────────────────
  // `times` is { start, end } in "HH:MM" on the viewed day, and only arrives
  // from a sheet in timed mode. With no start, a moment lands at this instant —
  // the original behaviour, untouched. An end turns the moment into a span.
  const logMood = (mood, emotions, note, photos, times, moodFine, health, energy = null) => {
    const startIso = times?.start ? atTimeOn(today, times.start) : new Date().toISOString()
    const endIso = times?.end ? atTimeOn(today, times.end) : null
    // The images go to their own rows and only their ids ride along on the
    // check-in — savePhotos hands the ids back straight away and uploads in the
    // background, so the sheet closes without waiting on the network.
    const entry = {
      id: 'ci-' + Date.now().toString(36), date: today, mood, ...(moodFine != null && moodFine !== mood ? { moodFine } : {}), ...(health != null ? { health } : {}), ...energyToSave(energy),
      emotions: emotions || [], note: (note || '').trim(), photos: savePhotos(photos),
      ts: startIso, ...(endIso ? { endTs: endIso } : {}),
    }
    persistCheckins([...(checkins || []), entry])
    // A day you're filling in after the fact shouldn't rewrite the streak —
    // backdating still earns a few petals for the tending, but only a check-in
    // made on the actual current day counts as today's check-in.
    if (persistGame && game) {
      if (today !== dayKey()) persistGame(awardPetals(game, 3))
      else if (todayMoments.length === 0) persistGame(applyCheckIn(game, { key: today, hasReflection: entry.note.length > 0 }).game)
      else if (todayMoments.length < 5) persistGame(awardPetals(game, 3))
    }
    setSheet(null); setMenu(false); setPreset(null)
  }
  // Mint a condition from the catch-up sheet and hand it straight back, so a
  // word you had to invent for what you were carrying is usable in the same
  // breath you named it.
  const createEffect = (name) => {
    const base = (effects && effects.length) ? effects : DEFAULT_EFFECTS
    const fx = makeEffect({
      name, kind: 'mental',
      color: EFFECT_COLORS[base.length % EFFECT_COLORS.length],
      icon: 'sparkle',
    })
    persistEffects?.([...base, fx])
    return fx
  }
  // Fill in a stretch you were away for. The blob asked; this is the answer.
  //
  // A mood becomes a check-in per calendar day the absence touched, each
  // covering only that day's own hours — so it lands on the rail as a trail
  // across the days it really spanned, and every chart, streak and insight
  // counts it exactly as if it had been logged at the time. Each condition is
  // written across the days you said it was there, its consecutive days joined
  // into whole spans: what you lived through, not a row of daily fragments.
  const logCatchUp = ({ stretch, mood, moodFine, note, conditions, release }) => {
    const span = stretch || absence
    if (!span) return
    const built = buildCatchUp(span, { mood, note, conditions })
    if (built.checkins.length) persistCheckins([...(checkins || []), ...built.checkins.map(c => (moodFine != null && moodFine !== mood ? { ...c, moodFine } : c))])
    if (built.episodes.length) {
      let next = episodes || []
      for (const ep of built.episodes) {
        next = addEpisode(next, ep.effectId, { start: ep.start, end: ep.end, note: ep.note, intensity: ep.intensity })
      }
      persistEpisodes(next)
    }
    // Writing down a hard stretch is tending, and is paid as such — but it
    // never touches the check-in streak, which only a check-in made on its own
    // day earns.
    if (persistGame && game && (built.checkins.length || built.episodes.length)) {
      persistGame(awardPetals(game, 8))
    }
    // And, if you asked, the days let go of what they were still holding.
    const released = release ? (onReleaseDays?.(span.days.map(d => d.key)) || 0) : 0
    // Say what was written, in the blob's own voice. The point of the whole
    // feature is the feeling that those days are down — so it is said out loud
    // once, and then the day is yours again.
    setFlash(loggedLine({
      names: (conditions || []).map(c => byId.get(c.effectId)?.name).filter(Boolean),
      dayCount: new Set(built.checkins.map(c => c.date)).size || span.days.length,
      released,
    }))
    if (absence && (span === absence || span.fromAbsence === absence.id)) onResolveAbsence?.(absence.id)
    setSheet(null); setMenu(false)
  }
  // "Not this time." The absence is marked answered so it is never raised
  // again — a question re-asked every morning is one you stop reading.
  const dismissAbsence = () => { onResolveAbsence?.(absence?.id); setSheet(null); setMenu(false) }

  const addStatus = (effectId, note, photos, times, intensity) => {
    const ids = savePhotos(photos)
    if (times && (times.start || times.end)) {
      // A span you're placing yourself: recorded whole, so a condition that ran
      // from 2 to 5 last Tuesday is one closed episode rather than a toggle you
      // have to remember to flip off.
      persistEpisodes(addEpisode(episodes, effectId, {
        start: times.start ? atTimeOn(today, times.start) : new Date().toISOString(),
        end: times.end ? atTimeOn(today, times.end) : null,
        note: (note || '').trim(), photos: ids, intensity,
      }))
      setSheet(null); setMenu(false); setPreset(null)
      return
    }
    let next = startEpisode(episodes, effectId)
    if (note && note.trim()) next = setEpisodeNote(next, effectId, note.trim())
    if (ids.length) next = setEpisodePhotos(next, effectId, ids)
    if (intensity) next = setEpisodeIntensity(next, effectId, intensity)
    persistEpisodes(next)
    setSheet(null); setMenu(false)
  }
  // The cloud's sheet logs a mood, a condition, or both, at the same time.
  const logMoment = ({ mood, condition, times }) => {
    if (condition) addStatus(condition.effectId, condition.note, condition.photos, times, condition.intensity)
    if (mood) logMood(mood.mood, mood.emotions, mood.note, mood.photos, times, mood.fine, mood.health, mood.energy)
  }
  // Take the written note back off something already logged. The entry itself
  // stays — only the words go, the same way a photo can be pulled off one.
  const deleteMoodNote = (checkinId) => {
    persistCheckins(patchCheckin(checkins, checkinId, { note: '' }))
    setMoodDetail(d => (d && d.id === checkinId ? { ...d, note: '' } : d))
  }
  const deleteFxNote = (epId) => {
    persistEpisodes(patchEpisode(episodes, epId, { note: '' }))
    setMoodDetail(d => (d && d.epId === epId ? { ...d, note: '' } : d))
  }
  // Rewrite the note on something already logged (an empty one clears it).
  const saveMoodNote = (checkinId, note) => {
    persistCheckins(patchCheckin(checkins, checkinId, { note }))
    setMoodDetail(d => (d && d.id === checkinId ? { ...d, note } : d))
  }
  const saveFxNote = (epId, note) => {
    persistEpisodes(patchEpisode(episodes, epId, { note }))
    setMoodDetail(d => (d && d.epId === epId ? { ...d, note } : d))
  }
  // Re-rate a span after the fact — a migraine you called a 4 that turned into
  // an 8 is exactly the kind of thing worth correcting before an appointment.
  const saveFxIntensity = (epId, n) => {
    persistEpisodes(patchEpisode(episodes, epId, { intensity: n }))
    setMoodDetail(d => (d && d.epId === epId ? { ...d, intensity: n } : d))
  }
  // Correct either end of something already on the rail, from its detail card.
  // Both stamps arrive as ISO (or null for "still going") and are written
  // straight onto the check-in or the episode.
  const saveMoodTimes = (checkinId, startIso, endIso) => {
    persistCheckins(patchCheckin(checkins, checkinId, { ts: startIso, endTs: endIso || null }))
    setMoodDetail(d => (d && d.id === checkinId ? { ...d, ts: startIso, endTs: endIso || null } : d))
  }
  const saveFxTimes = (epId, startIso, endIso) => {
    persistEpisodes(patchEpisode(episodes, epId, { start: startIso, end: endIso || null }))
    setMoodDetail(d => (d && d.epId === epId ? { ...d, ts: startIso, end: endIso || null } : d))
  }
  // Take a photo back off something already logged: the id comes off the entry
  // and its row is cleared. Nothing else in either blob is touched.
  const removeMoodPhoto = (checkinId, photoId) => {
    const c = (checkins || []).find(x => x.id === checkinId)
    if (!c) return
    persistCheckins(patchCheckin(checkins, checkinId, { photos: photoIds(c).filter(p => p !== photoId) }))
    deletePhoto(photoId)
    setMoodDetail(d => (d && d.id === checkinId ? { ...d, photos: photoIds(d).filter(p => p !== photoId) } : d))
  }
  const removeFxPhoto = (epId, photoId) => {
    const ep = (episodes || []).find(x => x.id === epId)
    if (!ep) return
    persistEpisodes(patchEpisode(episodes, epId, { photos: photoIds(ep).filter(p => p !== photoId) }))
    deletePhoto(photoId)
    setMoodDetail(d => (d && d.epId === epId ? { ...d, photos: photoIds(d).filter(p => p !== photoId) } : d))
  }
  const endStatus = (effectId, ask = true) => {
    if (ask) {
      let confirmed = false
      try { confirmed = localStorage.getItem('bloom_fx_end_confirmed') === '1' } catch {}
      if (!confirmed) {
        const fx = byId.get(effectId)
        if (!window.confirm(`End “${fx ? fx.name : 'this status'}”? It stops recording from now.`)) return
        try { localStorage.setItem('bloom_fx_end_confirmed', '1') } catch {}
      }
    }
    persistEpisodes(endEpisode(episodes, effectId))
  }

  // Add a user-defined emotion to the palette (available to tag going forward),
  // with an optional chosen colour for its cloud lining.
  const addEmotion = (name, color) => {
    const nm = (name || '').trim()
    if (!nm) return
    const prefs = emotionPrefs || { custom: [], hidden: [] }
    // Reuse an existing option if the name already exists (case-insensitive).
    if (emotionOptions.some(e => e.name.toLowerCase() === nm.toLowerCase())) return
    const next = { custom: [...(prefs.custom || []), makeEmotion(nm, color)], hidden: prefs.hidden || [] }
    persistEmotionPrefs?.(next)
  }
  // "Delete" an emotion = hide it from the picker. Its metadata is kept so any
  // cloud already tagged with it still renders its lining and reads back by name.
  const deleteEmotion = (id) => {
    const prefs = emotionPrefs || { custom: [], hidden: [] }
    const next = { custom: prefs.custom || [], hidden: [...new Set([...(prefs.hidden || []), id])] }
    persistEmotionPrefs?.(next)
  }

  // Add a custom status condition (physical/mental) to the palette.
  const addEffect = (draft) => {
    if (!draft || !(draft.name || '').trim()) return
    const base = (effects && effects.length) ? effects : DEFAULT_EFFECTS
    persistEffects?.([...base, makeEffect(draft)])
  }
  // "Delete" a condition = hide it from the palette, keeping its definition so
  // any episode already recorded against it still resolves on the rail.
  const deleteEffect = (id) => {
    const base = (effects && effects.length) ? effects : DEFAULT_EFFECTS
    persistEffects?.(base.map(f => f.id === id ? { ...f, hidden: true } : f))
  }

  const activeEffects = effectList.filter(f => isActive(episodes, f.id))
    .map(f => ({ id: f.id, name: f.name, good: POSITIVE_EFFECTS.has(f.id) }))

  // Coming back after a while away is asked about on Today's one line
  // (lib/oneLine.js); "Fill it in" there opens the catch-up sheet here.
  const caughtUp = useRef(openCatchUp)
  useEffect(() => {
    if (openCatchUp === caughtUp.current) return
    caughtUp.current = openCatchUp
    setMenu(false); setSheet('catchup')
  }, [openCatchUp])
  // Time to sleep: the blob thinks "Zzz" until the thought is tapped.
  const bang = isToday && !!bedtime?.due && !menu && !sheet && !moodDetail

  return (
    <>
      <div className="day-rail" ref={railRef}>
      {/* Blank wellness time has a dashed line. Existing recorded spans and
          markers paint over it, keeping their end/detail actions. */}
      <div className="rail-record-line" data-testid="rail-record-line" aria-hidden="true"
        style={{ top: `${(timeMap[0]?.frac || 0) * 100}%` }} />
      {/* Status-effect trails (behind everything; run down to the blob). */}
      {todayEpisodes.map(e => {
        // Placed through the timeline map, so a running trail's foot meets the
        // blob exactly instead of drifting off on the clock scale. A span that
        // reaches past either edge of this day is cut at the edge — it enters
        // at the top and leaves at the bottom, rather than folding back on
        // itself once its stamps fall off this day's scale.
        const top = railFrac(Math.max(Date.parse(e.start), dayStartMs))
        const bottom = e.end ? railFrac(Math.min(Date.parse(e.end), dayEndMs)) : (isToday ? blobFrac : 1)
        const h = Math.max(0, bottom - top)
        const endable = isToday && !e.end
        const when = `${e.carried ? 'since ' : ''}${stampOn(e.start, dayStartMs)}`
        return (
          <button key={'t' + e.id} className={`rail-trail ${e.carried ? 'carried' : ''}`}
            title={`${e.fx.name} · ${when}${e.note ? ' · ' + e.note : ''}${endable ? ' · tap to end' : ''}`}
            onClick={() => endable ? endStatus(e.effectId) : null}
            style={{ top: `${top * 100}%`, height: `${h * 100}%`, background: `linear-gradient(${e.fx.color}, color-mix(in srgb, ${e.fx.color} 55%, transparent))`, cursor: endable ? 'pointer' : 'default' }} />
        )
      })}

      {/* A feeling given an end time covers a stretch of the day too — drawn as
          a slimmer trail in its mood's pigment, tucked behind the condition
          trails so the two never fight for the same pixels. */}
      {todayMoments.filter(c => c.endTs).map(c => {
        const top = railFrac(Date.parse(c.ts))
        const bottom = railFrac(Date.parse(c.endTs))
        const h = Math.max(0, bottom - top)
        const col = moodMeta(c.mood).color
        return (
          <div key={'mt' + c.id} className="rail-trail rail-mood-trail" aria-hidden="true"
            title={`${moodMeta(c.mood).label} · ${clockTime(c.ts)} – ${clockTime(c.endTs)}`}
            style={{ top: `${top * 100}%`, height: `${h * 100}%`, background: `linear-gradient(${col}, color-mix(in srgb, ${col} 45%, transparent))` }} />
        )
      })}

      {/* When you opened Bloom — filled in passively from the presence
          heartbeat (one visit per stretch you were here, joined across devices).
          A small tick and its time on the rail's edge, under everything else;
          a label that would collide with the one above is left off. */}
      {(() => {
        let lastPx = -Infinity
        return getVisits()
          .filter(([a]) => a >= dayStartMs && a < dayEndMs)
          .map(([a, b]) => {
            const frac = railFrac(a)
            const px = frac * (railH || 600)
            const showLabel = px - lastPx >= 16
            if (showLabel) lastPx = px
            const mins = Math.max(1, Math.round((b - a) / 60000))
            const tip = `Opened Bloom at ${clockTime(a)} · here ${mins < 60 ? mins + ' min' : Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm'}`
            return (
              <button key={'open' + a} className="rail-open" style={{ top: `${frac * 100}%` }}
                title={tip} aria-label={tip} data-testid="rail-open"
                onClick={(e) => { e.stopPropagation(); setOpenTip(openTip === a ? null : a) }}>
                <span className="rail-open-tick" />
                {showLabel && <span className="rail-open-time">{clockTime(a).replace(/\s?([AP])M$/, (m, x) => x.toLowerCase())}</span>}
                {openTip === a && <span className="rail-open-tip" role="status">{tip}</span>}
              </button>
            )
          })
      })()}

      {/* The layers you have switched on, down the right of the timeline
          (components/DayLayers.jsx), and the bar that switches them. */}
      <LayerLanes layers={dayLayers} frac={railFrac} width={hostW} dayStartMs={dayStartMs} nowMs={nowMs} isToday={isToday}
        sessions={media?.sessions || []} plays={media?.plays || []} stops={media?.stops || []}
        checkins={todayMoments} episodes={todayEpisodes}
        fxIcon={(fx) => <EffectIcon icon={fx.icon} size={11} />}
        feels={media?.feels || []} onRate={media?.onRate || null} />
      <LayerBar layers={dayLayers} edge={hostEdge} />

      {/* Markers — mood clouds + status icons, fanned when they crowd. */}
      {markers.map(m => {
        const dx = m.cluster * 13, scale = m.cluster ? 0.72 : 1
        // Position through the timeline map (clustering only needs to know
        // which marks share a moment, so it stays on the clock scale).
        const top = railFrac(markerAt(m))
        // Fan whatever the blob is holding over its crown: a lone marker sits
        // straight up and each extra one steps out to alternating sides, so
        // they stay gathered on top instead of sliding down the flanks. The
        // step tightens once there are enough to reach the flanks anyway.
        const hi = heldMarks.indexOf(m.key)
        const held = hi >= 0
        const n = heldMarks.length
        const step = n > 1 ? Math.min(40, 150 / (n - 1)) : 0
        const ang = -90 + (hi - (n - 1) / 2) * step
        const heldStyle = { top: `${blobFrac * 100}%`, '--held-a': `${Math.round(ang)}deg`, animationDelay: `${(hi * -0.6).toFixed(2)}s` }
        // A carried-in condition hangs just under the start of the day rather
        // than straddling it — it was already here when the day opened, so it
        // shouldn't look like a moment logged at the stroke of the top.
        const carried = m.type === 'fx' && m.data.carried
        const restStyle = { top: `${top * 100}%`, transform: `translate(${dx}px,${carried ? '0' : '-50%'}) scale(${scale})` }
        if (m.type === 'mood') {
          const c = m.data
          return (
            <button key={m.key} className={`rail-mark rail-mood ${held ? 'held' : ''}`}
              style={held ? heldStyle : restStyle}
              title={`${moodMeta(c.mood).label} · ${clockTime(c.ts)}${c.endTs ? ' – ' + clockTime(c.endTs) : ''}`} onClick={() => setMoodDetail(c)}>
              <MoodCloud v={c.mood} size={30} emotions={c.emotions} health={c.health ?? null} energy={c.energy ?? null} />
              {photoIds(c).length > 0 && <span className="rail-mark-pic"><Glyph id="camera" size={8} color="#fff" /></span>}
            </button>
          )
        }
        const e = m.data
        return (
          <button key={m.key} className={`rail-mark rail-fx ${e.end ? '' : 'live'} ${e.carried ? 'carried' : ''} ${held ? 'held' : ''}`}
            style={{ ...(held ? heldStyle : restStyle), background: e.fx.color, color: iconColorOn(e.fx.color) }}
            title={`${e.fx.name}${e.intensity ? ` · ${e.intensity}/${INTENSITY_MAX} ${conditionIntensityLabel(e.intensity, e.fx).toLowerCase()}` : ''}${e.note ? ' · ' + e.note : ''} · ${e.carried ? 'since ' : ''}${stampOn(e.start, dayStartMs)}${e.end ? ' – ' + stampOn(e.end, dayStartMs) : ' · still going'}`}
            onClick={() => setMoodDetail({ fx: e.fx, note: e.note, ts: e.start, end: e.end, intensity: e.intensity ?? null, effectId: e.effectId, epId: e.id, photos: photoIds(e), isFx: true })}>
            <EffectIcon icon={e.fx.icon} size={15} />
            {e.intensity > 0 && <span className="rail-mark-int" style={{ background: conditionIntensityColor(e.intensity, e.fx) }}>{e.intensity}</span>}
            {photoIds(e).length > 0 && <span className="rail-mark-pic"><Glyph id="camera" size={8} color="#fff" /></span>}
          </button>
        )
      })}

      {/* The mind blob — only on today. It centres on the timeline's live "now"
          nodule when one is on screen, else on the fractional day scale. */}
      {isToday && (
        <div className={`rail-blob ${bang ? 'asking' : ''}`} style={{ top: `${blobFrac * 100}%`, transform: 'translateY(-50%)' }}>
          <button ref={blobRef} className="rail-blob-btn" onClick={blobClick}
            onPointerDown={startHoldBlob} onPointerUp={endHoldBlob} onPointerLeave={endHoldBlob} onPointerCancel={endHoldBlob}
            onContextMenu={e => e.preventDefault()}
            aria-pressed={timed}
            aria-label={`Wellness — ${timed ? 'timed mode on' : 'logging in the present'}. Hold to switch.`}>
            <GuideBlob size={54} tint="#8FB0D8" speaking={menu} timed={timed} />
          </button>
          {flash && <span className={`rail-blob-flash ${blobFrac > 0.5 ? 'up' : ''}`}>{flash}</span>}
          {bang && !flash && (
            <button type="button" className="rail-bang" data-testid="rail-bang" aria-label="Bloom wants to go to sleep. Start goodnight." onClick={() => bedtime.start()}><span className="rail-zzz" aria-hidden="true">Z<small>z</small><small>z</small></span></button>
          )}
        </div>
      )}

      {/* A past day has no "now" for the blob to ride, so it gets a little clock
          winding backwards at the top of the timeline instead — the way back in
          to a day you didn't get round to writing down. */}
      {!isToday && (
        <div className="rail-rewind">
          <button ref={clockRef} className={`rail-clock ${menu ? 'on' : ''}`} onClick={() => (menu ? closeAll() : openMenu())}
            onMouseEnter={() => setAsking(true)} onFocus={() => setAsking(true)}
            aria-label={`Log a feeling or condition for ${dayLabel(dateKey)}`}>
            <RewindClock size={34} />
          </button>
          {asking && !menu && <span className="rail-clock-ask">Log a feeling or condition for {dayLabel(dateKey)}?</span>}
        </div>
      )}
      </div>

      {lineHold && (() => {
        // What the held press will log: one time, or the stretch dragged out.
        const hl = railRef.current?.parentElement?.getBoundingClientRect().left || 0
        const a = lineHold.min, b = lineHold.min2 ?? a
        const lo = Math.min(a, b), hi = Math.max(a, b)
        const span = hi - lo >= 5
        const top = Math.min(lineHold.y, lineHold.y2), bot = Math.max(lineHold.y, lineHold.y2)
        return (
          <>
            <div className="line-hold-span" aria-hidden="true" style={{ left: hl + 72, top: top - 4, height: Math.max(8, bot - top + 8) }} />
            <div className="line-hold-pill" data-testid="line-hold-pill" role="status" style={{ left: hl + 96, top: Math.max(8, lineHold.y2 - 46) }}>
              {span ? `${fmt12(minsToHHMM(lo))} – ${fmt12(minsToHHMM(hi))}` : fmt12(minsToHHMM(lo))}
            </div>
          </>
        )
      })()}

      {/* One fixed overlay holds the accent film AND everything that must sit on
          top of it — so stacking never depends on the rail's ancestor context. */}
      {(menu || sheet || moodDetail) && (
        <div className="rail-overlay">
          <div className="rail-film" onClick={closeAll} />
          {menu && !sheet && !moodDetail && anchor && (
            <div className={`rail-anchor ${isToday ? '' : 'past'}`} style={{ left: anchor.left, top: anchor.top }}>
              <div className="rail-anchor-blob">
                {isToday ? <GuideBlob size={54} tint="#8FB0D8" speaking timed={timed} /> : <span className="rail-clock lg on"><RewindClock size={38} /></span>}
              </div>
              <button className="rail-bub rail-bub-cloud" onClick={() => setSheet('mood')} aria-label="Log how you feel, in mood, body or mind">
                <MoodCloud v={lastMood} size={40} />
              </button>
              {/* A stretch of days, logged on purpose — the same sheet the blob
                  opens when it notices you were gone, for every streak it
                  didn't catch. */}
              <button className="rail-bub rail-bub-streak" onClick={() => setSheet('catchup')} aria-label="Log a streak of days">
                <RewindClock size={26} />
                <span className="rail-bub-tag">streak</span>
              </button>
              {/* Go to sleep now, without waiting for the blob to think of it. */}
              {isToday && bedtime && (
                <button className="rail-bub rail-bub-zzz" data-testid="rail-sleep-now" onClick={() => { closeAll(); bedtime.start() }} aria-label="Go to sleep now. Start goodnight.">
                  <span className="rail-zzz-mark" aria-hidden="true">Z<small>z</small><small>z</small></span>
                  <span className="rail-bub-tag">sleep</span>
                </button>
              )}
              {/* A meal. Hangs under the blob, or over it when the blob is near the foot of the screen. */}
              {onLogFood && (
                <button className={`rail-bub rail-bub-food ${anchor.top > window.innerHeight - 130 ? 'up' : ''}`} data-testid="log-food" onClick={() => { closeAll(); onLogFood() }} aria-label="Log food">
                  <InlineIcon id="utensils" size={24} />
                  <span className="rail-bub-tag">food</span>
                </button>
              )}
              <SayBox anchor={anchor}>
                {isToday
                  ? (timed
                      ? 'I’m wearing my clock — you can say when a feeling started and when it lifted. Hold me to come back to the present.'
                      : <>
                          {dayFacts({ ...(facts || {}), effects: activeEffects.map(e => e.name) }).map((l, i) => <span key={i} className="rail-say-fact" data-testid="rail-fact">{l}</span>)}
                          {quote && <span className="rail-say-quote" data-testid="rail-quote">“{quote.text}”<span className="rail-say-who">{quote.who}, {quote.where}</span></span>}
                        </>)
                  : `Looking back at ${dayLabel(dateKey)}. Anything you log here can carry the time it actually happened.`}
                {/* The hold is the only way to the mode, so it has to be said
                    somewhere. Only while it's off — once the blob is wearing its
                    clock, the line above already explains the way back. */}
                {isToday && !timed && <span className="rail-say-hint">Hold me to log with times.</span>}
              </SayBox>
            </div>
          )}
          {sheet === 'mood' && <MomentSheet key={preset ? preset.start + '/' + preset.end + '/' + !!preset.fromGap : 'manual'} onClose={closeAll} onLog={logMoment}
            timed={preset ? true : timed} isToday={isToday} dayName={dayLabel(dateKey)}
            initialStart={preset?.start} initialEnd={preset?.end} fromGap={!!preset?.fromGap}
            emotions={emotionOptions} onAddEmotion={addEmotion} onDeleteEmotion={deleteEmotion}
            effects={effectList} episodes={episodes} byId={byId}
            onEndEffect={(id) => endStatus(id, false)} onAddEffect={addEffect} onDeleteEffect={deleteEffect} />}
          {sheet === 'catchup' && (
            <CatchUpSheet gap={absence} rule={rules} effects={effectList}
              onLog={logCatchUp} onSkip={absence ? dismissAbsence : closeAll} onCreateEffect={createEffect}
              countWaiting={countWaiting} activity={activityIntervals({ visits: getVisits(), checkins })} />
          )}
          {moodDetail && <DetailPopover item={moodDetail} dateKey={dateKey} isToday={isToday} onClose={closeAll}
            onSaveTimes={(startIso, endIso) => (moodDetail.isFx ? saveFxTimes(moodDetail.epId, startIso, endIso) : saveMoodTimes(moodDetail.id, startIso, endIso))}
            onEndNow={moodDetail.isFx && !moodDetail.end && isToday ? () => { endStatus(moodDetail.effectId, false); closeAll() } : null}
            onDeleteNote={() => (moodDetail.isFx ? deleteFxNote(moodDetail.epId) : deleteMoodNote(moodDetail.id))}
            onSaveNote={(text) => (moodDetail.isFx ? saveFxNote(moodDetail.epId, text) : saveMoodNote(moodDetail.id, text))}
            onSaveIntensity={(n) => saveFxIntensity(moodDetail.epId, n)}
            onRemovePhoto={(pid) => (moodDetail.isFx ? removeFxPhoto(moodDetail.epId, pid) : removeMoodPhoto(moodDetail.id, pid))} />}
        </div>
      )}
    </>
  )
}

// ── What the blob says, beside its bubbles ──────────────────────
// Always whole on screen and never over a bubble: beside them when there is
// room, slid up or down to fit; on a narrow phone, under them, or over them
// when the blob is low. If it still can't fit, the quote stays out.
const SAY_EDGE = 12
function SayBox({ anchor, children }) {
  const box = useRef(null)
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current
      if (!el) return
      const foot = window.innerHeight - SAY_EDGE - (parseFloat(getComputedStyle(el).scrollMarginBottom) || 0)
      const room = window.innerWidth - SAY_EDGE - (anchor.left + 146)
      const beside = room >= 170
      const width = beside ? Math.min(210, room) : Math.min(300, window.innerWidth - SAY_EDGE * 2)
      el.classList.remove('short')
      el.classList.toggle('apart', !beside)
      el.style.width = `${width}px`
      // The bubbles reach 92px over the blob and 94px under it; when the blob
      // is low, food moves from under it to over it (110px, .rail-bub-food.up).
      const low = anchor.top > window.innerHeight - 130
      const under = anchor.top + 104, over = anchor.top - (low ? 120 : 102)
      const space = beside ? foot - SAY_EDGE : Math.max(low ? 0 : foot - under, over - SAY_EDGE)
      if (el.offsetHeight > space) el.classList.add('short')
      const h = el.offsetHeight
      const top = beside ? Math.max(SAY_EDGE, Math.min(anchor.top - 30, foot - h))
        : !low && (under + h <= foot || foot - under > over - SAY_EDGE) ? under : over - h
      el.style.left = `${(beside ? anchor.left + 146 : SAY_EDGE) - anchor.left}px`
      el.style.top = `${top - anchor.top}px`
      el.style.setProperty('--say-tip', `${Math.max(12, Math.min(h - 24, anchor.top - top))}px`)
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  })
  return <div className="rail-say" ref={box}>{children}</div>
}

// ── When-row — timed mode's "when did this happen?" controls ────
// Shared by both sheets. A start time, and an end you opt into: with no end an
// entry is a single moment (or, for a condition, one that's still running);
// with one it becomes a span the rail draws as a trail. Both fields speak the
// viewed day's clock, so a time typed here lands on the day you're looking at.
const nowHHMM = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(Math.floor(d.getMinutes() / 5) * 5).padStart(2, '0')}`
}
const hhmmMins = (t) => { const [h, m] = String(t || '').split(':').map(Number); return (h || 0) * 60 + (m || 0) }

// ── Strength — how much of a condition there is, 1–10 ──────────
// One slider, with 5 as an ordinary amount of it. For something bad it runs
// from barely there to the worst it gets; for something good (you say which
// when you make the condition) from barely there to the best it gets, in
// green. All the way left clears it: a rating is always optional.
function IntensityScale({ value, onChange, label = 'How strong is it?', good = false }) {
  const v = value || 0
  return (
    <div className="rail-scale" onClick={e => e.stopPropagation()}>
      <div className="rail-scale-head">
        <span>{label}</span>
        {v > 0
          ? <b style={{ color: strengthColor(v, good) }} data-testid="intensity-read">{v}/{INTENSITY_MAX} · {strengthLabel(v, good)}</b>
          : <span className="rail-scale-skip">optional</span>}
      </div>
      <div className={`mood-grad slide three ${v ? '' : 'unset'}`}>
        <i style={{ background: `linear-gradient(90deg, ${[1, 4, 7, 10].map(n => strengthColor(n, good)).join(', ')})` }} aria-hidden="true" />
        <input type="range" className="mood-slide" min="0" max={INTENSITY_MAX} step="1" value={v} data-testid="intensity-slider"
          aria-label={label} aria-valuetext={v ? `${v} out of ${INTENSITY_MAX}, ${strengthLabel(v, good)}` : 'Not set'}
          onChange={e => { const n = Number(e.target.value); onChange(n > 0 ? n : null) }} />
        <span aria-hidden="true">barely there</span><span aria-hidden="true">5 · average</span><span aria-hidden="true">{good ? 'best it gets' : 'worst it gets'}</span>
      </div>
    </div>
  )
}

function WhenRow({ start, end, onStart, onEnd, isToday, dayName, openEndHint, endPlaceholder = 'no end' }) {
  const [spanning, setSpanning] = useState(!!end)
  const bad = !!(start && end && hhmmMins(end) <= hhmmMins(start))
  const mins = start && end && !bad ? hhmmMins(end) - hhmmMins(start) : null
  const dropEnd = () => { setSpanning(false); onEnd('') }
  return (
    <div className="rail-when" onClick={e => e.stopPropagation()}>
      <div className="rail-when-head">
        <RewindClock size={17} />
        <span>{isToday ? 'When did this happen?' : `When ${onDay(dayName)}?`}</span>
        {mins != null && <b className="rail-when-dur">{fmtDuration(mins)}</b>}
      </div>
      <div className="rail-when-row">
        {/* Not a <label>: TimeField is a composite — a text input, a wheel
            picker that pops out below it, and buttons of its own. Wrapping it
            in a label makes the browser forward every click inside it to the
            input and focus it, which closed the wheel on mousedown before a
            row could ever be picked. The caption is a plain span, and the
            field carries its own aria-label instead. */}
        <div className="rail-when-field">
          <span>Started</span>
          <TimeField value={start} onChange={onStart} style={railTimeStyle} aria-label="Started" />
        </div>
        {spanning ? (
          <div className="rail-when-field">
            <span>Ended <button type="button" className="rail-when-clear" onClick={dropEnd}>clear</button></span>
            <TimeField value={end} onChange={onEnd} style={railTimeStyle} placeholder={endPlaceholder} aria-label="Ended" />
          </div>
        ) : (
          <button type="button" className="rail-when-add" onClick={() => setSpanning(true)}>＋ add an end time</button>
        )}
      </div>
      {bad
        ? <div className="rail-when-warn">The end needs to come after the start.</div>
        : (spanning ? null : <div className="rail-when-hint">{openEndHint}</div>)}
    </div>
  )
}
const railTimeStyle = { border: '1.5px solid var(--border)', borderRadius: 11, padding: '8px 10px', fontSize: 13, fontFamily: 'inherit', background: '#fff', color: 'var(--text)', boxSizing: 'border-box' }
// Both sheets refuse to log a span that runs backwards.
const whenOk = (timed, start, end) => !timed || !end || hhmmMins(end) > hhmmMins(start)

// ── The cloud's sheet — how you are, in one place ───────────────
// A mood (with how healthy and how energetic, the kind of feeling, and why)
// and a condition in your body or mind (ConditionPart). Either one is enough;
// pick both and they are logged together, at the same time.
// `inSheet` is for when another sheet holds it (the body check in Mind.jsx):
// it then has no frame or title of its own, and the outer sheet gives those.
const emptyMoment = { mood: null, fine: null, health: null, energy: null, emotions: [], note: '', photos: [], pick: null, intensity: null, fxNote: '', fxPhotos: [] }

export function momentValues(draft = emptyMoment) {
  const { mood, fine, health, energy, emotions, note, photos, pick, intensity, fxNote, fxPhotos } = { ...emptyMoment, ...draft }
  return {
    mood: mood == null ? null : { mood, fine, health, energy, emotions, note, photos },
    condition: pick ? { effectId: pick, intensity, note: fxNote, photos: fxPhotos } : null,
  }
}

export function MomentSheet({ onLog, timed, isToday, dayName, emotions: options = [], onAddEmotion, onDeleteEmotion,
  effects = [], episodes = [], byId, onEndEffect, onAddEffect, onDeleteEffect, inSheet = false,
  initialStart = '', initialEnd = '', draft: controlledDraft, onDraftChange, retrospective = false, fromGap = false, moodOnly = false }) {
  const [start, setStart] = useState(() => initialStart || nowHHMM())
  const [end, setEnd] = useState(initialEnd || '')
  const [localDraft, setLocalDraft] = useState(emptyMoment)
  const [noting, setNoting] = useState(!!controlledDraft?.note || fromGap)
  const values = controlledDraft ?? localDraft
  const change = (patch) => (onDraftChange ?? setLocalDraft)(prev => ({ ...prev, ...patch }))
  const { mood, fine, health, energy, emotions, note, photos, pick, intensity, fxNote, fxPhotos } = { ...emptyMoment, ...values }
  const clash = !retrospective && !!pick && !end && isActive(episodes, pick)
  const toggleEmo = (id) => change({ emotions: emotions.includes(id) ? emotions.filter(x => x !== id) : (emotions.length < 4 ? [...emotions, id] : emotions) })

  // Long-press arms an emotion chip for deletion (shows a faint ✕); the "＋"
  // chip reveals a small inline input for adding a unique emotion.
  const [armed, setArmed] = useState(null)   // emotion id showing its delete ✕
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftColor, setDraftColor] = useState(EMOTION_PALETTE[0])
  const holdRef = useRef(null)
  const longFired = useRef(false)
  const startHold = (id) => {
    longFired.current = false
    clearTimeout(holdRef.current)
    holdRef.current = setTimeout(() => { longFired.current = true; setArmed(null); setEditingEmos(true) }, 450)
  }
  const endHold = () => clearTimeout(holdRef.current)
  // Hold a feeling and the whole set wiggles with a ✕ each, until Done.
  const [editingEmos, setEditingEmos] = useState(false)
  const chipClick = (id) => {
    if (longFired.current) { longFired.current = false; return }  // the press was a long-press
    if (editingEmos) return
    if (armed) { setArmed(null); return }                        // a tap elsewhere disarms
    toggleEmo(id)
  }
  const openAdd = () => { setArmed(null); setDraftColor(EMOTION_PALETTE[Math.floor(Math.random() * EMOTION_PALETTE.length)]); setAdding(true) }
  const commitAdd = () => {
    const nm = draft.trim()
    if (nm) onAddEmotion?.(nm, draftColor)
    setDraft(''); setAdding(false)
  }

  return (
    <div className={`rail-sheet${inSheet ? ' in-sheet' : ''}`} onClick={(e) => { setArmed(null); e.stopPropagation() }}>
      {!inSheet && <div className="rail-sheet-title">{initialStart
        ? (end && hhmmMins(end) > hhmmMins(start) ? `How were you from ${fmt12(start)} to ${fmt12(end)}?` : `How were you at ${fmt12(start)}?`)
        : isToday ? 'How are you, right now?' : `How were you ${onDay(dayName)}?`}</div>}
      <div className="rail-moods">
        {MOODS.map(m => (
          <button key={m.v} className={`rail-moodpick ${mood === m.v ? 'on' : ''}`} onClick={() => { change({ mood: m.v, fine: m.v }) }}
            aria-label={m.label} aria-pressed={mood === m.v} data-testid={`mood-${m.v}`}>
            <MoodCloud v={m.v} size={cloudSize(46, m.v, fine)} animate={mood === m.v} health={mood === m.v ? health : null} energy={mood === m.v ? energy : null} emotions={mood === m.v ? emotions : []} />
          </button>
        ))}
      </div>
      <MoodGradient value={fine} onChange={(f) => { change({ mood: cloudOf(f), fine: f }) }} />
      {mood != null && (
        <>
          <HealthSlider value={health} onChange={health => change({ health })} />
          <EnergySlider value={energy} onChange={energy => change({ energy })} />
          {/* Picking a cloud opens every feeling at once — they are what say
              which kind of low or high this is — with the ones that fit the
              cloud first. The why is one more tap, and never required. */}
          <div className="rail-emos-ask">What kind? <span>optional · up to 4</span></div>
                <div className={`rail-emos ${editingEmos ? 'editing' : ''}`} data-testid="sub-moods" onClick={e => e.stopPropagation()}>
                  {emotionsForMood(options, mood).map(e => (
                    <span key={e.id} className="rail-emo-wrap">
                      <button
                        className={`rail-emo ${emotions.includes(e.id) ? 'on' : ''} ${armed === e.id ? 'armed' : ''}`}
                        style={emotions.includes(e.id) ? { borderColor: e.color, background: `color-mix(in srgb, ${e.color} 16%, #fff)` } : undefined}
                        onClick={() => chipClick(e.id)}
                        onPointerDown={() => startHold(e.id)}
                        onPointerUp={endHold} onPointerLeave={endHold}
                        onContextMenu={ev => ev.preventDefault()}>
                        <span className="rail-emo-dot" style={{ background: e.color }} />{e.name}
                      </button>
                      {(armed === e.id || editingEmos) && (
                        <button className="rail-emo-del" title="Remove this emotion" aria-label={`Remove ${e.name}`} data-testid="emo-del"
                          onClick={ev => { ev.stopPropagation(); onDeleteEmotion?.(e.id); setArmed(null); if (emotions.includes(e.id)) toggleEmo(e.id) }}>✕</button>
                      )}
                    </span>
                  ))}
                  {!adding && !editingEmos && <button className="rail-emo-add" title="Add a unique emotion" onClick={openAdd}>＋</button>}
                </div>
                {editingEmos && (
                  <button type="button" className="rail-log" data-testid="emo-done" style={{ marginTop: 10 }}
                    onClick={(ev) => { ev.stopPropagation(); setEditingEmos(false) }}>Done</button>
                )}
                {adding && (
                  <div className="rail-emo-adder" onClick={e => e.stopPropagation()}>
                    <div className="rail-emo-adder-row">
                      <span className="rail-emo-dot lg" style={{ background: draftColor }} />
                      <input className="rail-emo-input" autoFocus value={draft} maxLength={24}
                        placeholder="name a feeling…" onChange={ev => setDraft(ev.target.value)}
                        onKeyDown={ev => { if (ev.key === 'Enter') commitAdd(); if (ev.key === 'Escape') { setDraft(''); setAdding(false) } }} />
                      <button className="rail-emo-ok" disabled={!draft.trim()} onClick={commitAdd}>Add</button>
                    </div>
                    <ColorPickRow colors={EMOTION_PALETTE} value={draftColor} onChange={setDraftColor} />
                  </div>
                )}
          {!noting
            ? <button className="rail-addnote" data-testid="mood-why" onClick={() => setNoting(true)}>＋ Why? (optional)</button>
            : <>
                <textarea className="rail-note" autoFocus={!fromGap} placeholder={fromGap ? "What were you doing? (optional)" : "What's behind this feeling? (only if you want to)"} value={note} onChange={e => change({ note: e.target.value })} rows={2} />
                <PhotoPicker photos={photos} onChange={photos => change({ photos })} label="Add a photo" />
              </>}
        </>
      )}
      {!moodOnly && <ConditionPart effects={effects} episodes={episodes} byId={byId} timed={timed} isToday={isToday} retrospective={retrospective}
        pick={pick} setPick={pick => change({ pick })} intensity={intensity} setIntensity={intensity => change({ intensity })}
        note={fxNote} setNote={fxNote => change({ fxNote })} photos={fxPhotos} setPhotos={fxPhotos => change({ fxPhotos })} clash={clash}
        onEnd={onEndEffect} onAddEffect={onAddEffect} onDeleteEffect={onDeleteEffect} />}
      {onLog && (mood != null || pick) && (
        <>
          {timed && (
            <WhenRow start={start} end={end} onStart={setStart} onEnd={setEnd}
              isToday={isToday} dayName={dayName} endPlaceholder={pick ? 'still going' : 'no end'}
              openEndHint={pick
                ? (mood != null ? 'No end time: the feeling is logged as a single moment, and the condition keeps running until you end it.' : 'No end time — this keeps running until you end it.')
                : 'No end time — this gets logged as a single moment.'} />
          )}
          <button className="rail-log" data-testid="rail-log" disabled={!whenOk(timed, start, end) || clash}
            onClick={() => onLog({
              ...momentValues(values),
              times: timed ? { start, end } : null,
            })}>
            {mood != null && pick ? 'Log both'
              : pick ? (timed && end ? 'Log this time frame' : 'Start tracking this')
              : (timed && end ? 'Log this stretch' : 'Log this moment')}
          </button>
        </>
      )}
    </div>
  )
}

// ── Catch-up sheet — a stretch of days, written down ────────────
// The blob's question, opened out — and deliberately the shortest sheet in the
// app. Someone surfacing from a depressive or manic streak is not in the mood
// for a form; what they need is the feeling that those days are *down*, and a
// short path back into today.
//
// So it asks one thing: what were you carrying? Conditions are chips you tap —
// including ones you name here, on the spot, because nobody's list has your
// words in it until you put them there. Each one you pick keeps the whole
// stretch by default and shows the days it covers, so narrowing "manic
// Saturday and Sunday, low Monday" is two taps rather than two time pickers.
// Mood is one optional row underneath, and so is the only question worth asking
// in hindsight: looking back, what set it off?
//
// The same sheet serves both ways in: opened by the blob it arrives knowing the
// span it found, and opened by hand it asks how far back the streak goes. And
// because coming back to a column of OVERDUE is the opposite of a way back in,
// it offers — never assumes — to let go of what those days were still holding.
function CatchUpSheet({ gap, rule, effects, onLog, onSkip, onCreateEffect, countWaiting, activity = [] }) {
  const found = !!gap
  // When you were last around, for the calendar — and the stretch it suggests:
  // the newest quiet gap long enough to count under your rule.
  const nowRef = useRef(Date.now())
  const byDay = useMemo(() => activityByDay(activity), [activity])
  const suggestion = useMemo(() => suggestStretch(activity, { nowMs: nowRef.current, rule }), [activity, rule])
  // Hand-logged: it opens on the suggestion (or the last three days when there
  // is none), on a calendar where both ends can be moved. The blob's own
  // answer is exact, so it is kept — unless you choose to adjust it.
  const [back, setBack] = useState(suggestion ? null : 2)
  const [custom, setCustom] = useState(() => (found ? null : (suggestion || { startMs: daysAgoStart(2), endMs: nowRef.current })))
  const [adjusting, setAdjusting] = useState(!found)
  const stretch = useMemo(() => {
    if (custom) return { ...makeStretch(custom.startMs, custom.endMs, rule), fromAbsence: found ? gap.id : null }
    return found ? gap : makeStretch(daysAgoStart(back ?? 2), Date.now(), rule)
  }, [found, gap, back, rule, custom])
  const endIsNow = Date.now() - stretch.endMs < 90000
  const days = stretch.days || []
  const multiDay = days.length > 1
  const r = { ...DEFAULT_ABSENCE_RULE, ...(rule || {}) }
  // effectId → the day keys it covered. Everything starts as the whole stretch.
  const [picked, setPicked] = useState({})
  const [mood, setMood] = useState(null)
  const [fine, setFine] = useState(null)   // where the slider sits, 1–5
  const [health, setHealth] = useState(null)   // how healthy it feels, 1–5 (unset until touched)
  const [note, setNote] = useState('')
  const [noting, setNoting] = useState(false)
  const [naming, setNaming] = useState(false)
  const [draft, setDraft] = useState('')
  const [release, setRelease] = useState(false)
  const options = (effects || []).filter(f => !f.hidden)
  const order = Object.keys(picked)

  const allDays = () => days.map(d => d.key)
  // Reaching further back changes which days there are to speak for, so every
  // condition re-takes the whole (new) stretch rather than keeping a selection
  // that referred to days no longer on the sheet.
  useEffect(() => {
    setPicked(p => (Object.keys(p).length ? Object.fromEntries(Object.keys(p).map(id => [id, days.map(d => d.key)])) : p))
  }, [stretch.startMs, stretch.endMs])

  const toggle = (id) => setPicked(p => {
    if (p[id]) { const { [id]: _drop, ...rest } = p; return rest }
    return { ...p, [id]: allDays() }
  })
  // Narrowing a condition to the days it was actually there. Taking its last
  // day away is how you take the condition back off — no separate undo.
  const toggleDay = (id, key) => setPicked(p => {
    const cur = p[id] || []
    const next = cur.includes(key) ? cur.filter(k => k !== key) : allDays().filter(k => cur.includes(k) || k === key)
    if (!next.length) { const { [id]: _drop, ...rest } = p; return rest }
    return { ...p, [id]: next }
  })
  // A condition named here and then used immediately — the palette catches up
  // with your words instead of the other way round.
  const commitName = () => {
    const name = draft.trim()
    setDraft(''); setNaming(false)
    if (!name) return
    const existing = options.find(f => f.name.toLowerCase() === name.toLowerCase())
    const fx = existing || onCreateEffect?.(name)
    if (fx) setPicked(p => (p[fx.id] ? p : { ...p, [fx.id]: allDays() }))
  }

  // What those days are still holding, if anything. Counted when the span moves
  // — a longer streak has a bigger pile behind it — and not on every keystroke
  // in the note below, since counting walks every recurring task's calendar.
  const countRef = useRef(countWaiting)
  countRef.current = countWaiting
  const [waiting, setWaiting] = useState(0)
  useEffect(() => {
    let n = 0
    try { n = countRef.current ? countRef.current(days.map(d => d.key)) : 0 } catch { n = 0 }
    setWaiting(n)
    if (!n) setRelease(false)
  }, [stretch.startMs, stretch.endMs])

  const conditions = order.map(id => ({ effectId: id, days: picked[id] }))
  const ready = order.length > 0 || mood != null

  return (
    <div className="rail-sheet" onClick={e => e.stopPropagation()}>
      <div className="rail-sheet-title">{found ? 'Where were you?' : 'Log a streak'}</div>

      {/* How far back it goes. The blob's own answer is a statement; a
          hand-logged one is a question, asked in days rather than clock time. */}
      {!found && (
        <div className="rail-backs">
          {STRETCH_CHOICES.map(c => (
            <button key={c.days} className={`rail-back ${back === c.days ? 'on' : ''}`}
              onClick={() => { setBack(c.days); setCustom({ startMs: daysAgoStart(c.days), endMs: Date.now() }) }}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      {/* The span, said plainly and up front — this writes into the past, so it
          never does so without showing exactly which hours it means. */}
      <div className="rail-gap">
        <RewindClock size={18} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{whenPhrase(stretch.startMs)} → {endIsNow ? 'now' : whenPhrase(stretch.endMs)}</b>
          <span>{(found && !custom) ? absenceLength(stretch, r) : fmtDuration(stretch.awayMins)}{multiDay ? ` · ${days.length} days` : ''}</span>
        </div>
        <button type="button" className="rail-gap-adjust" data-testid="stretch-adjust"
          onClick={() => { if (!custom) setCustom({ startMs: stretch.startMs, endMs: stretch.endMs }); setAdjusting(a => !a) }}>
          {adjusting ? 'Done' : 'Change'}
        </button>
      </div>
      {adjusting && (
        <StretchCalendar value={{ startMs: stretch.startMs, endMs: stretch.endMs }} byDay={byDay}
          suggestion={found ? { startMs: gap.startMs, endMs: gap.endMs } : suggestion}
          nowMs={Date.now()}
          onChange={(v) => { setBack(null); setCustom(v) }} />
      )}

      <div className="rail-gap-ask">What were you carrying?</div>
      <div className="rail-conds">
        {options.map(f => (
          <button key={f.id} className={`rail-cond ${picked[f.id] ? 'on' : ''}`} onClick={() => toggle(f.id)}
            style={picked[f.id] ? { borderColor: f.color, background: `color-mix(in srgb, ${f.color} 16%, #fff)` } : undefined}>
            <span className="rail-cond-dot" style={{ background: f.color }} />{f.name}
          </button>
        ))}
        {!naming && (
          <button className="rail-cond rail-cond-new" onClick={() => setNaming(true)}>＋ name one</button>
        )}
      </div>
      {naming && (
        <div className="rail-cond-adder">
          <input className="rail-emo-input" autoFocus value={draft} maxLength={24} placeholder="manic, depressed, numb…"
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') commitName(); if (e.key === 'Escape') { setDraft(''); setNaming(false) } }} />
          <button className="rail-emo-ok" disabled={!draft.trim()} onClick={commitName}>Add</button>
        </div>
      )}

      {/* One line per condition you picked: which days it was there for. On a
          stretch inside a single day there is nothing to narrow, so it says so
          and stays out of the way. */}
      {order.length > 0 && (
        <div className="rail-when-days">
          {order.map(id => {
            const fx = options.find(f => f.id === id) || { name: 'Condition', color: '#89B0AE' }
            const mine = picked[id]
            return (
              <div key={id} className="rail-whenday">
                <span className="rail-whenday-name"><span className="rail-cond-dot" style={{ background: fx.color }} />{fx.name}</span>
                {multiDay ? (
                  <span className="rail-whenday-days">
                    {days.map(d => (
                      <button key={d.key} className={`rail-day ${mine.includes(d.key) ? 'on' : ''}`}
                        onClick={() => toggleDay(id, d.key)}
                        style={mine.includes(d.key) ? { borderColor: fx.color, background: `color-mix(in srgb, ${fx.color} 20%, #fff)` } : undefined}
                        title={`${fx.name} on ${shortDay(d.key)}`}>
                        {shortDay(d.key)}
                      </button>
                    ))}
                  </span>
                ) : <span className="rail-whenday-all">the whole stretch</span>}
              </div>
            )
          })}
        </div>
      )}

      <div className="rail-gap-ask soft">And how did it feel, overall? <span>optional</span></div>
      <div className="rail-moods sm">
        {MOODS.map(m => (
          <button key={m.v} className={`rail-moodpick ${mood === m.v ? 'on' : ''}`}
            onClick={() => { const off = mood === m.v && fine === m.v; setMood(off ? null : m.v); setFine(off ? null : m.v) }}
            aria-label={m.label} aria-pressed={mood === m.v}>
            <MoodCloud v={m.v} size={cloudSize(38, m.v, fine, 8)} animate={mood === m.v} />
          </button>
        ))}
      </div>
      <MoodGradient value={fine} onChange={(f) => { setFine(f); setMood(cloudOf(f)) }} />

      {/* The one question only hindsight can answer. Asked gently, and never
          required — sometimes a streak has no reason, and being asked to supply
          one is its own small cruelty. */}
      {!noting
        ? <button className="rail-addnote" onClick={() => setNoting(true)}>＋ What set it off? (optional)</button>
        : <>
            <div className="rail-gap-ask soft">Looking back, what do you think set it off?</div>
            <textarea className="rail-note" rows={2} value={note} onChange={e => setNote(e.target.value)} autoFocus
              placeholder="A bad night, a change of routine, nothing at all…" />
          </>}

      {/* Those days are still holding everything you didn't do. Offered, never
          assumed — and it says plainly that nothing is being marked done. */}
      {waiting > 0 && (
        <button className={`rail-letgo ${release ? 'on' : ''}`} onClick={() => setRelease(v => !v)}
          role="switch" aria-checked={release}>
          <span className="rail-letgo-box">{release ? '✓' : ''}</span>
          <span>
            Let go of the {waiting} thing{waiting > 1 ? 's' : ''} still waiting on those days
            <i>They come off those days — not marked done, just no longer owed.</i>
          </span>
        </button>
      )}

      <button className="rail-log" disabled={!ready} onClick={() => onLog({ stretch, mood, moodFine: fine, note, conditions, release })}>
        {ready ? 'That’s logged — take me back' : 'Pick anything above'}
      </button>
      <div className="rail-gap-hint">
        Everything lands on the days you picked, at the hours they happened — not on today.
        You can fix any of it later by tapping it on the rail.
      </div>
      <button className="rail-gap-skip" onClick={onSkip}>
        {found ? 'Not this time — don’t ask about these days again' : 'Never mind'}
      </button>
    </div>
  )
}

// "Sat" / "today" — a day named as briefly as a chip allows.
function shortDay(key) {
  const d = keyToDate(key)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const diff = Math.round((today - d) / 86400000)
  if (diff === 0) return 'today'
  if (diff === 1) return 'yest.'
  return d.toLocaleDateString('en-US', { weekday: 'short' })
}

// ── Body and mind — the condition half of the cloud's sheet ─────
// Pick a condition, rate it, say something about it; or end one that is
// running. The sheet around it (MomentSheet) holds the state, the "when" row
// and the one log button, so a feeling and a condition go down together.
function ConditionPart({ effects, episodes, byId, timed, isToday, retrospective, pick, setPick, intensity, setIntensity, note, setNote, photos, setPhotos, clash, onEnd, onAddEffect, onDeleteEffect }) {
  const active = effects.filter(f => isActive(episodes, f.id))
  const options = effects.filter(f => !f.hidden)   // deleted conditions drop out of the picker

  // Long-press a condition tile to arm its delete ✕; the "＋" tile opens a
  // compact new-condition form (name · kind · colour · icon).
  const [armed, setArmed] = useState(null)
  const [editing, setEditing] = useState(false)   // "Edit list": every tile shows its ✕
  const holdRef = useRef(null)
  const longFired = useRef(false)
  const startHold = (id) => { longFired.current = false; clearTimeout(holdRef.current); holdRef.current = setTimeout(() => { longFired.current = true; setArmed(null); setPick(null); setEditing(true) }, 450) }
  const endHold = () => clearTimeout(holdRef.current)

  const [draft, setDraft] = useState(null)   // { name, kind, color, icon } while adding
  const [pickIcon, setPickIcon] = useState(false)   // icon-search sheet open
  const openAdd = () => { setArmed(null); setPick(null); setDraft({ name: '', kind: 'physical', good: false, color: EFFECT_COLORS[3], icon: 'sparkle' }) }
  const commitAdd = () => { if (draft && draft.name.trim()) onAddEffect?.(draft); setDraft(null) }

  return (
    <div className="rail-fx-part" data-testid="fx-part" onClick={() => setArmed(null)}>
      <div className="rail-emos-ask">In your body or mind? <span>optional</span></div>
      {isToday && active.length > 0 && (
        <div className="rail-active">
          {active.map(f => {
            const ep = activeEpisode(episodes, f.id)
            return (
              <button key={f.id} className="rail-active-chip" style={{ background: f.color, color: iconColorOn(f.color) }} onClick={() => onEnd(f.id)}>
                <EffectIcon icon={f.icon} size={14} /> {f.name} · {fmtDuration(episodeMinutes(ep))} <span className="rail-x">✕ end</span>
              </button>
            )
          })}
        </div>
      )}
      <div className={`rail-fxgrid ${editing ? 'editing' : ''}`}>
        {options.map(f => {
          const on = isActive(episodes, f.id)
          // Untimed, picking a running condition is meaningless — it's already
          // on. Timed, you may well be recording a *different*, finished stretch
          // of it, so the tile stays live and the log button does the checking.
          const lock = on && !timed && !retrospective
          return (
            <span key={f.id} className="rail-fxpick-wrap">
              <button className={`rail-fxpick ${pick === f.id ? 'sel' : ''} ${on ? 'on' : ''} ${armed === f.id ? 'armed' : ''}`} disabled={lock}
                onClick={() => { if (longFired.current) { longFired.current = false; return } if (editing) return; if (armed) { setArmed(null); return } setPick(pick === f.id ? null : f.id) }}
                onPointerDown={() => !lock && startHold(f.id)} onPointerUp={endHold} onPointerLeave={endHold}
                onContextMenu={ev => ev.preventDefault()}
                style={pick === f.id ? { borderColor: f.color, background: `color-mix(in srgb, ${f.color} 16%, #fff)` } : undefined}>
                <span className="rail-fxpick-ico" style={{ background: f.color, color: iconColorOn(f.color) }}><EffectIcon icon={f.icon} size={15} /></span>
                <span>{f.name}</span>
              </button>
              {(armed === f.id || (editing && !on)) && (
                <button className="rail-emo-del" title="Remove this condition" aria-label={`Remove ${f.name}`} data-testid="fx-del"
                  onClick={ev => { ev.stopPropagation(); onDeleteEffect?.(f.id); setArmed(null); if (pick === f.id) setPick(null) }}>✕</button>
              )}
            </span>
          )
        })}
        {!draft && !editing && (
          <button className="rail-fxpick rail-fxpick-add" onClick={openAdd} title="Add a condition">
            <span className="rail-fxpick-plus">＋</span>
          </button>
        )}
      </div>
      {/* Hold any tile (or tap Edit list): they all wiggle with a ✕ each, so
          several can go in one pass. Done ends it. */}
      {editing
        ? <>
            <div className="rail-gap-ask soft">Tap ✕ on each one to remove. What you already logged with it stays.</div>
            <button type="button" className="rail-log" data-testid="fx-edit" onClick={(e) => { e.stopPropagation(); setEditing(false) }}>Done</button>
          </>
        : options.length > 0 && !draft && (
          <button type="button" className="rail-addnote" data-testid="fx-edit" style={{ alignSelf: 'flex-end' }}
            onClick={(e) => { e.stopPropagation(); setArmed(null); setPick(null); setEditing(true) }}>Edit list</button>
        )}

      {draft && (
        <div className="rail-fx-adder" onClick={e => e.stopPropagation()}>
          <div className="rail-emo-adder-row">
            <button className="rail-fxpick-ico sm" title="Choose an icon" onClick={() => setPickIcon(true)}
              style={{ background: draft.color, color: iconColorOn(draft.color), border: 'none', cursor: 'pointer', flexShrink: 0 }}>
              <EffectIcon icon={draft.icon} size={15} />
            </button>
            <input className="rail-emo-input" autoFocus value={draft.name} maxLength={24}
              placeholder="name a condition…" onChange={ev => setDraft({ ...draft, name: ev.target.value })}
              onKeyDown={ev => { if (ev.key === 'Enter') commitAdd(); if (ev.key === 'Escape') setDraft(null) }} />
            <button className="rail-emo-ok" disabled={!draft.name.trim()} onClick={commitAdd}>Add</button>
          </div>
          <div className="rail-fx-seg" data-testid="fx-good-seg">
            {[[false, 'Negative'], [true, 'Positive']].map(([g, word]) => (
              <button key={word} className={`rail-fx-seg-btn ${!!draft.good === g ? 'on' : ''}`} aria-pressed={!!draft.good === g} onClick={() => setDraft({ ...draft, good: g })}>{word}</button>
            ))}
          </div>
          <div className="rail-fx-seg">
            {['physical', 'mental'].map(k => (
              <button key={k} className={`rail-fx-seg-btn ${draft.kind === k ? 'on' : ''}`} onClick={() => setDraft({ ...draft, kind: k })}>{k === 'physical' ? 'Physical' : 'Mental'}</button>
            ))}
          </div>
          <ColorPickRow colors={EFFECT_COLORS} value={draft.color} onChange={(c) => setDraft({ ...draft, color: c })} />
          <button className="rail-fx-iconbtn" onClick={() => setPickIcon(true)}>
            <span className="rail-fxpick-ico sm" style={{ background: draft.color, color: iconColorOn(draft.color) }}><EffectIcon icon={draft.icon} size={15} /></span>
            Choose an icon…
          </button>
        </div>
      )}
      {pickIcon && draft && (
        <IconSearchSheet icon={draft.icon} tint={draft.color}
          onPick={(v) => setDraft(d => ({ ...d, icon: v }))} onClose={() => setPickIcon(false)} />
      )}

      {pick && (
        <>
          <IntensityScale value={intensity} onChange={setIntensity} good={isGoodState(byId.get(pick))}
            label={isGoodState(byId.get(pick)) ? `How ${(byId.get(pick)?.name || '').toLowerCase()}?` : `How strong is the ${(byId.get(pick)?.name || '').toLowerCase()}?`} />
          <textarea className="rail-note" placeholder={`Anything about it? As much or as little as you like`} value={note} onChange={e => setNote(e.target.value)} rows={2} />
          <PhotoPicker photos={photos} onChange={setPhotos} label="Add a photo" />
          {clash && <div className="rail-when-warn">{byId.get(pick)?.name} is already running. Give this stretch an end time, or end the running one first.</div>}
        </>
      )}
    </div>
  )
}

// ── Detail popover — tap a marker to read it back, and fix its clock ──
// Every marker on the rail — a mood cloud or a condition — opens this. It reads
// back what was logged and, crucially, the span it covers: when it started and
// when it lifted. Either end can be corrected here, which is the only way to
// repair a moment logged at the wrong time (or to close a condition you forgot
// to end days ago).
function DetailPopover({ item, dateKey, isToday, onClose, onRemovePhoto, onSaveTimes, onEndNow, onDeleteNote, onSaveNote, onSaveIntensity }) {
  const pics = photoIds(item)
  const isFx = !!item.isFx
  const startIso = item.ts
  const endIso = isFx ? item.end : item.endTs
  const [editing, setEditing] = useState(false)
  const [sVal, setSVal] = useState('')
  const [eVal, setEVal] = useState('')
  // Deleting the note takes two taps — the words are often the hardest part of
  // a check-in to write, so they never go on a single mis-tap.
  const [armed, setArmed] = useState(false)
  // The note can be rewritten or added after the fact: what you only found the
  // words for later (null while not editing).
  const [noteDraft, setNoteDraft] = useState(null)
  // A rating shows as one line and opens into the full scale — the card stays a
  // card, but a span can still be re-rated before an appointment.
  const [rating, setRating] = useState(false)
  // The day the end sits on, when the user has named it by hand. Null means it
  // follows the time typed, by the rule below.
  const [eDay, setEDay] = useState(null)

  // Each end is edited on the day it actually sits on. A condition that began
  // last night and is still running opens from today's rail, and re-typing its
  // start must correct last night's time — not haul the whole span forward
  // into today.
  const dayStartMs = keyToDate(dateKey).getTime()
  const startDay = startIso ? dayKey(new Date(startIso)) : dateKey
  const nextStart = sVal ? atTimeOn(startDay, sVal) : startIso
  // Which day a bare clock time means as an end: the first time that reading
  // comes round at or after the start. "It stopped at 11:40 PM", on something
  // that began at 10:59 last night, means last night — not tonight, which
  // hasn't happened yet. The end used to be pinned to the day on screen, so
  // there was no way to say a condition ended before midnight: whatever you
  // typed was read as today, and an end in yesterday's evening couldn't be
  // written down at all.
  const dayOfEnd = (from, hhmm) =>
    Date.parse(atTimeOn(startDay, hhmm)) >= Date.parse(from) ? startDay : shiftKey(startDay, 1)
  const endDay = eDay || (eVal ? dayOfEnd(nextStart, eVal) : dateKey)
  const nextEnd = eVal ? atTimeOn(endDay, eVal) : null
  const ok = !!sVal && spanOk(nextStart, nextEnd)
  const save = () => { if (ok) { onSaveTimes?.(nextStart, nextEnd); setEditing(false) } }

  const openEdit = () => {
    const e = timeOf(endIso)
    setSVal(timeOf(startIso)); setEVal(e)
    // A stored end keeps the day it is already on. The rule above reproduces
    // that day for any ordinary span, so only an unusual one — something
    // carried for more than a day — has to pin it, and even then the chip
    // says which day it is and can move it.
    const stored = endIso ? dayKey(new Date(endIso)) : null
    setEDay(stored && stored !== dayOfEnd(startIso, e) ? stored : null)
    setEditing(true)
  }

  // The days this end could sit on: where the typed time first falls after the
  // start, the morning after, the day whose rail this is, and today — the
  // answers a person actually means by "when did it stop" — plus wherever it
  // already sits, so re-opening an old end never quietly drops its day. Never
  // before the start, and never on a day that hasn't happened.
  const storedEndDay = endIso ? dayKey(new Date(endIso)) : null
  const nowDay = dayKey()
  const endDayChoices = [...new Set([startDay, shiftKey(startDay, 1), dateKey, nowDay, storedEndDay, endDay].filter(Boolean))]
    .filter(k => k >= startDay && (k <= nowDay || k === storedEndDay || k === endDay))
    .sort()
  const stepEndDay = () => setEDay(endDayChoices[(endDayChoices.indexOf(endDay) + 1) % endDayChoices.length])
  const clearEnd = () => { setEVal(''); setEDay(null) }

  // The span as prose: a closed one carries its length, an open one says so.
  // Either end names its day when it isn't the day on screen.
  const at = (iso) => stampOn(iso, dayStartMs)
  const spanText = endIso
    ? `${at(startIso)} – ${at(endIso)} · ${fmtDuration(spanMinutes(startIso, endIso))}`
    : (isFx ? `${at(startIso)} – still going · ${fmtDuration(spanMinutes(startIso, null))}` : at(startIso))
  // Which day a field writes to, said out loud whenever it isn't this one.
  const fieldDay = (key) => (key === dateKey ? null : <em className="rail-when-day">{dayLabel(key)}</em>)

  // A written note, with the option to take it back off. Nothing is offered when
  // there was never a note to begin with.
  const noteBlock = (emptyText) => (noteDraft != null
    ? (
      <div className="rail-note-block" data-testid="note-editor">
        <textarea className="rail-note" autoFocus rows={3} value={noteDraft} onChange={e => setNoteDraft(e.target.value)}
          placeholder="Anything about it? As much or as little as you like" />
        <div className="rail-note-btns">
          <button className="rail-note-del" data-testid="note-save" onClick={() => { onSaveNote?.(noteDraft.trim()); setNoteDraft(null) }}>Save</button>
          <button className="rail-note-del" onClick={() => setNoteDraft(null)}>Cancel</button>
        </div>
      </div>
    )
    : item.note
    ? (
      <div className="rail-note-block">
        <p className="rail-detail-note">{item.note}</p>
        <div className="rail-note-btns">
          <button className="rail-note-del" data-testid="note-edit" onClick={() => { setArmed(false); setNoteDraft(item.note) }}>Edit note</button>
          <button className={`rail-note-del ${armed ? 'armed' : ''}`}
            onClick={() => { if (armed) { onDeleteNote?.(); setArmed(false) } else setArmed(true) }}
            onBlur={() => setArmed(false)}>
            {armed ? 'Tap again to delete' : 'Delete note'}
          </button>
        </div>
      </div>
    )
    : (
      <div className="rail-note-block">
        <p className="rail-detail-note muted">{emptyText}</p>
        <button className="rail-note-del" data-testid="note-edit" onClick={() => setNoteDraft('')}>＋ Add a note</button>
      </div>
    ))

  const times = (
    <div className="rail-span">
      {!editing ? (
        <button className="rail-span-read" onClick={openEdit} title="Edit the start and end time">
          <RewindClock size={15} />
          <span>{spanText}</span>
          <span className="rail-span-edit">Edit</span>
        </button>
      ) : (
        <div className="rail-span-edit-box" onClick={e => e.stopPropagation()}>
          <div className="rail-when-field">
            <span>Started {fieldDay(startDay)}</span>
            <TimeField value={sVal} onChange={setSVal} style={railTimeStyle} aria-label="Started" />
          </div>
          <div className="rail-when-field">
            {/* The end always names its day, and says it out loud as something
                you can change: a span that crossed midnight ended on one of
                two days, and only the person who lived it knows which. */}
            <span>Ended {eVal && (endDayChoices.length > 1
              ? <button type="button" className="rail-when-day rail-when-daypick" onClick={stepEndDay}
                  title="Which day it ended on — tap to change">{dayLabel(endDay)}</button>
              : <em className="rail-when-day">{dayLabel(endDay)}</em>)}
              {eVal && <button type="button" className="rail-when-clear" onClick={clearEnd}>clear</button>}</span>
            <TimeField value={eVal} onChange={setEVal} style={railTimeStyle} aria-label="Ended"
              placeholder={isFx ? 'still going' : 'no end'} />
          </div>
          {!ok && <div className="rail-when-warn">{sVal ? 'The end needs to come after the start.' : 'A start time is needed.'}</div>}
          <div className="rail-span-btns">
            <button className="rail-span-cancel" onClick={() => setEditing(false)}>Cancel</button>
            <button className="rail-span-save" disabled={!ok} onClick={save}>Save times</button>
          </div>
        </div>
      )}
    </div>
  )

  if (isFx) {
    const v = item.intensity || 0
    return (
      <div className="rail-detail" onClick={(e) => e.stopPropagation()}>
        <div className="rail-detail-head"><span className="rail-detail-ico" style={{ background: item.fx.color, color: iconColorOn(item.fx.color) }}><EffectIcon icon={item.fx.icon} size={16} /></span><b>{item.fx.name}</b></div>
        {times}
        {rating
          ? (
            <div className="rail-span-edit-box">
              <IntensityScale value={v || null} onChange={(n) => onSaveIntensity?.(n)} label="How strong was it?" good={isGoodState(item.fx)} />
              <button className="rail-span-cancel" onClick={() => setRating(false)}>Done</button>
            </div>
          )
          : (
            <button className="rail-span-read rail-int-read" onClick={() => setRating(true)}
              title="Rate how strong this was">
              <span className="rail-int-pip" style={{ background: v ? conditionIntensityColor(v, item.fx) : intensityColor(0) }} />
              <span>{v ? `Intensity ${v}/${INTENSITY_MAX} · ${conditionIntensityLabel(v, item.fx)}` : 'Not rated'}</span>
              <span className="rail-span-edit">{v ? 'Edit' : 'Rate'}</span>
            </button>
          )}
        {noteBlock('No description.')}
        <PhotoStrip ids={pics} onRemove={onRemovePhoto} className="rail-detail-photos" />
        {onEndNow && <button className="rail-endnow" onClick={onEndNow}>End this now</button>}
        <button className="rail-log" onClick={onClose}>Close</button>
      </div>
    )
  }
  const c = item
  const emos = (c.emotions || []).map(id => emotionMeta(id)?.name).filter(Boolean)
  return (
    <div className="rail-detail" onClick={(e) => e.stopPropagation()}>
      <div className="rail-detail-head"><MoodCloud v={c.mood} size={40} emotions={c.emotions} health={c.health ?? null} energy={c.energy ?? null} /><b>{moodMeta(c.mood).label}</b></div>
      {times}
      {emos.length > 0 && <div className="rail-detail-emos">{emos.join(' · ')}</div>}
      {noteBlock('No note — just the feeling.')}
      <PhotoStrip ids={pics} onRemove={onRemovePhoto} className="rail-detail-photos" />
      <button className="rail-log" onClick={onClose}>Close</button>
    </div>
  )
}
