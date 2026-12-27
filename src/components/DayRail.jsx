// src/components/DayRail.jsx
// ─────────────────────────────────────────────────────────────
// The unintrusive wellness rail down the left of the Today tab. A luminescent
// "mind" blob rides the left edge at the current time and drifts down as the day
// goes on. Tapping it dims the rest of the screen (a film tinted to your accent)
// and brings out at most three round buttons: mood, one that opens into food and a photo of anything, and the campfire at night.
// The blob says nothing of its own there. Mood opens one sheet for how you are:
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
// Another time. Feelings rarely get written down while they're happening, so the
// rail lets you place them after the fact:
//   • Hold beside the timeline, at the time it happened, and the same sheet
//     opens set to that time. Drag while holding to cover a stretch. It works
//     the same on a past day.
//   • A past day has the same blob, at the top of its timeline. What you log
//     from it goes on that day, and the sheet says the day and the time.
//   • Tapping any marker opens its detail card, which reads back the span it
//     covers and lets you correct either end of it.
//
// A few days without a check-in (lib/absence.js) is one quiet line on Today with
// Bloom's other questions (Today.jsx). Tapping it
// opens the sheet for that stretch: one mood, written across every day it
// covered, and any condition you had as the one long span it was.
// ─────────────────────────────────────────────────────────────
import SheetHead from './SheetHead.jsx'
import { energyToSave } from '../lib/energy.js'
import { applyDetails, draftFrom } from '../lib/quickLog.js'
import { useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { foodGlyph, Glyph, iconColorOn } from '../lib/glyphs.jsx'
import { cloudFill, GuideBlob, MoodCloud } from '../lib/critters.jsx'
import DateField from './DateField.jsx'
import ColorPickRow from './ColorPickRow.jsx'
import { EffectIcon, Icon, InlineIcon } from './IconPicker.jsx'
import ConditionBubbles, { FolderArt } from './ConditionBubbles.jsx'
import { Pic } from './InsightPictures.jsx'
import { fillFolder, foldersOf, loggedDays, nameFor, putIn, renameFolder, suggestFor, topOf } from '../lib/fxFolders.js'
import IconSearchSheet from './IconSearchSheet.jsx'
import { PhotoPicker, PhotoStrip } from './PhotoAttach.jsx'
import TimeField from './TimeField.jsx'
import { snapMins } from '../lib/holdDrag.js'
import { fmt12, minsToHHMM } from '../lib/importedTasks.js'
import { PhotoFace } from './PhotoFace.jsx'
import { photoIcon } from '../lib/photoFace.js'
import { savePhotos, deletePhoto, photoIds } from '../lib/photos.js'
import {
  absenceLength, whenPhrase, buildCatchUp, makeStretch, streakPhrase,
  activityIntervals, activityByDay,
} from '../lib/absence.js'
import { getVisits } from '../lib/presence.js'
import StretchCalendar from './StretchCalendar.jsx'
import useVisibleViewport from './useVisibleViewport.js'
import { MoodGradient, HealthSlider, EnergySlider, cloudOf, cloudSize } from './MoodPick.jsx'
import { LayerBar, LayerLanes, useDayLayers } from './DayLayers.jsx'
import {
  checkInRecords, dayKey, keyToDate, MOODS, emotionsForMood, moodMeta, selectableEmotions, makeEmotion, emotionMeta, EMOTION_PALETTE, checkinsForDay,
  DEFAULT_EFFECTS, makeEffect, EFFECT_COLORS, isActive, activeEpisode, startEpisode, endEpisode, setEpisodeNote,
  setEpisodePhotos, patchEpisode, patchCheckin, addEpisode, setEpisodeIntensity,
  atTimeOn, timeOf, spanOk, spanMinutes,
  INTENSITY_MAX, intensityColor, conditionIntensityColor, conditionIntensityLabel, isGoodState, strengthLabel, strengthColor,
  episodeMinutes, fmtDuration, applyCheckIn, awardPetals,
  cloudScale,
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

// The press or tap that opened or closed a sheet can be followed by one more
// click; it mustn't land on whatever is under the finger by then.
const swallowClick = (ms = 350) => {
  const eat = (e) => { e.preventDefault(); e.stopPropagation() }
  window.addEventListener('click', eat, true)
  setTimeout(() => window.removeEventListener('click', eat, true), ms)
}

// What Undo says once a stretch has been written down.
function loggedLine({ names, dayCount, released }) {
  const what = streakPhrase(names, dayCount)
  return `Written down${what ? `: ${what}` : dayCount > 1 ? ` across ${dayCount} days` : ''}.${released > 0 ? ` ${released} thing${released > 1 ? 's' : ''} let go of.` : ''}`
}

export default function DayRail({
  checkins = [], persistCheckins, effects, persistEffects,
  episodes = [], persistEpisodes, game, persistGame,
  emotionPrefs, persistEmotionPrefs,
  rules, absence = null, onResolveAbsence,
  openCatchUp = 0,  // goes up when the line about time since a check-in is tapped (Today.jsx)
  countWaiting, onReleaseDays,
  dateKey = dayKey(), isToday = true,
  media = null,
  gapMoment = null,
  pushUndo = null, asOneUndo = (run) => run(),
  momentLogged = null,   // (was, next) says what was just saved, with Undo (App.jsx)
  onEditMoment = null,   // ({ checkinId }) opens the full form on a mood already saved
  campfire = null,  // { visit } at night, to sit by the fire; null by day (components/Mind.jsx)
  nameAsk = null,   // { start } until the blob has asked what to call you (components/Mind.jsx)
  medAsk = null,   // { due, sheet(close) }: `due` while a dose hasn't been answered (MedCare.jsx MedDue). It comes before anything else.
  blobAsk = null,   // a question it has for you, or null (FollowUp.jsx, MissWhy.jsx)
  bedtime = null,   // { due, start } while tonight's goodnight is waiting to be started (components/Mind.jsx)
  foods = null, onOpenMeal = null, // the food log, and (id) opens one meal from it
  onLogFood = null, // (day) opens Log food, set to that day when it isn't today
  pics = [], onOpenPic = null, // what you wore and other photos, at their time: [{ id, at, pic, icon, say }] (PhotoLog.jsx)
  onPhoto = null,   // (day) picks photos and works out what they are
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
  const nowFrac = fracInDay(nowMs, dayStartMs)
  const blobRef = useRef(null)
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
  const measureRef = useRef(null), dotAt = useRef(null)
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
      dotAt.current = nodAt ? nodAt.frac : null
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
    measureRef.current = measure
    // Drawn before the screen is, so the blob is never seen away from the dot.
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => flushSync(measure)) : null
    const host = railRef.current?.parentElement
    if (ro && host) ro.observe(host)
    window.addEventListener('resize', measure)
    // The nodule hops between tasks as time passes / items complete without the
    // container resizing, so poll gently as a backstop.
    const t = setInterval(measure, 2000)
    return () => { ro && ro.disconnect(); window.removeEventListener('resize', measure); clearInterval(t) }
  }, [isToday, nowMs, dayStartMs, checkins, episodes])
  // When the day is drawn again (tasks moved, something checked off) and the now
  // dot has shifted, measure at once instead of at the next two-second look.
  useLayoutEffect(() => {
    const rail = railRef.current, nod = isToday && document.querySelector('[data-now-nodule]')
    if (!rail || !nod || !measureRef.current) return
    const rr = rail.getBoundingClientRect(), nr = nod.getBoundingClientRect()
    if (!rr.height || !nr.height) return
    const frac = (nr.top + nr.height / 2 - rr.top) / rr.height
    if (dotAt.current == null || Math.abs(frac - dotAt.current) * rr.height > 0.5) measureRef.current()
  })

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
  // Tapping that line opens its sheet, once per tap.
  const catchUpSeen = useRef(openCatchUp)
  useEffect(() => {
    if (openCatchUp === catchUpSeen.current) return
    catchUpSeen.current = openCatchUp
    if (absence) { setMenu(false); setMoodDetail(null); setSheet('catchup') }
  }, [openCatchUp, absence])
  const closeAll = () => { setMenu(false); setSheet(null); setMoodDetail(null); setPreset(null) }
  // The buttons come out around the blob, wherever on the screen it is.
  const openMenu = () => {
    const r = blobRef.current?.getBoundingClientRect()
    if (r) setAnchor({ left: r.left + r.width / 2, top: r.top + r.height / 2 })
    setMenu(true)
  }
  // On a past day there is no "now" to log against. The sheet opens set to
  // that day, at the time it is now by the clock, and says so in its title.
  const openMood = () => {
    if (!isToday) setPreset({ start: nowHHMM(), end: '' })
    setSheet('mood')
  }
  // Escape closes the buttons or the mood sheet, unless it is for a field in it.
  useEffect(() => {
    if (!menu && sheet !== 'mood') return
    const key = (e) => { if (e.key === 'Escape' && !e.target.closest?.('input, textarea')) { e.preventDefault(); closeAll(); blobRef.current?.focus() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [menu, sheet])

  const todayMoments = useMemo(() => checkinsForDay(checkins, today), [checkins, today])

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
      // What you ate, at the time you had it.
      ...Object.values(foods || {}).filter(f => f.eatenAt >= dayStartMs && f.eatenAt < dayEndMs).map(f => ({ type: 'food', key: f.id, frac: fracInDay(f.eatenAt, dayStartMs), data: f })),
      ...pics.filter(p => p.at >= dayStartMs && p.at < dayEndMs).map(p => ({ type: 'pic', key: p.id, frac: fracInDay(p.at, dayStartMs), data: p })),
    ].sort((a, b) => a.frac - b.frac)
    let cluster = -1, prev = -Infinity
    return list.map(m => {
      if (m.frac - prev < 0.035) cluster += 1; else cluster = 0
      prev = m.frac
      return { ...m, cluster }
    })
  }, [todayMoments, todayEpisodes, foods, pics, dayStartMs, dayEndMs])

  // Everything the blob is currently holding — moods and status icons alike —
  // so each gets its own angle on the crown.
  const markerAt = (m) => m.type === 'food' ? m.data.eatenAt : m.type === 'pic' ? m.data.at : (m.type === 'fx' && m.data.carried ? dayStartMs : Date.parse(m.type === 'mood' ? m.data.ts : m.data.start))
  const heldMarks = markers.filter(m => heldAloft(markerAt(m))).map(m => m.key)

  // ── Actions ──────────────────────────────────────────────
  // `times` is { start, end } in "HH:MM" on the viewed day, and only arrives
  // from a sheet that was opened for a time. With no start, a moment lands at
  // this instant. An end turns the moment into a span.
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
    const next = [...(checkins || []), entry]
    persistCheckins(next)
    // A day you're filling in after the fact shouldn't rewrite the streak —
    // backdating still earns a few petals for the tending, but only a check-in
    // made on the actual current day counts as today's check-in.
    let nextGame = null
    if (persistGame && game) {
      if (today !== dayKey()) nextGame = awardPetals(game, 3)
      else if (todayMoments.length === 0) nextGame = applyCheckIn(game, { key: today, hasReflection: entry.note.length > 0 }).game
      else if (todayMoments.length < 5) nextGame = awardPetals(game, 3)
      if (nextGame) persistGame(nextGame)
    }
    return { checkins: next, game: nextGame }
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
  // Fill in the days since your last check-in.
  //
  // A mood becomes a check-in per calendar day the absence touched, each
  // covering only that day's own hours, so every chart and insight counts it as
  // if it had been logged at the time. Each condition is written across the days
  // you said it was there, its consecutive days joined into whole spans.
  // One Undo takes all of it back, and puts back what those days let go of.
  const logCatchUp = ({ stretch, mood, moodFine, note, conditions, release }) => asOneUndo(() => {
    const was = { checkins, episodes, game }
    const built = buildCatchUp(stretch, { mood, note, conditions })
    const newCheckins = built.checkins.map(c => (moodFine != null && moodFine !== mood ? { ...c, moodFine } : c))
    if (newCheckins.length) persistCheckins([...(checkins || []), ...newCheckins])
    if (built.episodes.length) {
      let next = episodes || []
      for (const ep of built.episodes) {
        next = addEpisode(next, ep.effectId, { start: ep.start, end: ep.end, note: ep.note, intensity: ep.intensity })
      }
      persistEpisodes(next)
    }
    // It never touches the check-in streak, which only a check-in made on its
    // own day earns.
    const wrote = newCheckins.length || built.episodes.length
    if (persistGame && game && wrote) persistGame(awardPetals(game, 8))
    const reopen = absence ? onResolveAbsence?.(absence.id) : null
    const keys = stretch.days.map(d => d.key)
    pushUndo?.(loggedLine({
      names: (conditions || []).map(c => byId.get(c.effectId)?.name).filter(Boolean),
      dayCount: new Set(newCheckins.map(c => c.date)).size || stretch.days.length,
      released: release ? (countWaiting?.(keys) || 0) : 0,
    }), () => {
      if (newCheckins.length) persistCheckins(was.checkins)
      if (built.episodes.length) persistEpisodes(was.episodes)
      if (persistGame && was.game && wrote) persistGame(was.game)
      reopen?.()
    }, { sentence: true })
    // And, if you asked, the days let go of what they were still holding.
    if (release) onReleaseDays?.(keys)
    setSheet(null); setMenu(false)
  })
  // "Not this time." The absence is marked answered so it is never raised
  // again — a question re-asked every morning is one you stop reading.
  const dismissAbsence = () => { onResolveAbsence?.(absence?.id); setSheet(null); setMenu(false) }

  // One condition put on `list`, which comes back with it.
  const withStatus = (list, { effectId, note, photos, intensity }, times) => {
    const ids = savePhotos(photos)
    if (times && (times.start || times.end)) {
      // A span you're placing yourself: recorded whole, so a condition that ran
      // from 2 to 5 last Tuesday is one closed episode rather than a toggle you
      // have to remember to flip off.
      return addEpisode(list, effectId, {
        start: times.start ? atTimeOn(today, times.start) : new Date().toISOString(),
        end: times.end ? atTimeOn(today, times.end) : null,
        note: (note || '').trim(), photos: ids, intensity,
      })
    }
    let next = startEpisode(list, effectId)
    if (note && note.trim()) next = setEpisodeNote(next, effectId, note.trim())
    if (ids.length) next = setEpisodePhotos(next, effectId, ids)
    if (intensity) next = setEpisodeIntensity(next, effectId, intensity)
    return next
  }
  // The sheet logs a mood and any number of conditions, at the same time.
  const logMoment = ({ mood, conditions = [], times }) => {
    const next = {}
    if (conditions.length) {
      next.episodes = conditions.reduce((list, c) => withStatus(list, c, times), episodes)
      persistEpisodes(next.episodes)
    }
    if (mood) Object.assign(next, logMood(mood.mood, mood.emotions, mood.note, mood.photos, times, mood.fine, mood.health, mood.energy))
    setSheet(null); setMenu(false); setPreset(null)
    momentLogged?.({ checkins, episodes, game }, next)
  }
  // Take the written note back off something already logged. The entry itself
  // stays — only the words go, the same way a photo can be pulled off one.
  // Rewrite the note on a mood already logged.
  const saveMoodNote = (checkinId, note) => {
    persistCheckins(patchCheckin(checkins, checkinId, { note }))
    setMoodDetail(d => (d && d.id === checkinId ? { ...d, note } : d))
  }
  const deleteMoodNote = (checkinId) => {
    persistCheckins(patchCheckin(checkins, checkinId, { note: '' }))
    setMoodDetail(d => (d && d.id === checkinId ? { ...d, note: '' } : d))
  }
  const deleteFxNote = (epId) => {
    persistEpisodes(patchEpisode(episodes, epId, { note: '' }))
    setMoodDetail(d => (d && d.epId === epId ? { ...d, note: '' } : d))
  }
  // Rewrite the note on a condition already logged (an empty one clears it).
  const saveFxNote = (epId, note) => {
    persistEpisodes(patchEpisode(episodes, epId, { note }))
    setMoodDetail(d => (d && d.epId === epId ? { ...d, note } : d))
  }
  // Re-rate a span after the fact — a migraine you called a 4 that turned into
  // an 8 is exactly the kind of thing worth correcting before an appointment.
  const saveFxIntensity = (epId, n) => {
    rateStatus(epId, n)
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
  const rateStatus = (epId, n) => persistEpisodes(patchEpisode(episodes, epId, { intensity: n }))
  const endStatus = (effectId) => {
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
    const made = makeEffect(draft); persistEffects?.([...base, made])
    return made.id
  }
  // "Delete" a condition = hide it from the palette, keeping its definition so
  // any episode already recorded against it still resolves on the rail.
  const deleteEffect = (id) => {
    const base = (effects && effects.length) ? effects : DEFAULT_EFFECTS
    persistEffects?.(base.map(f => f.id === id ? { ...f, hidden: true } : f))
  }

  // Time to sleep: the blob thinks "Zzz" until the thought is tapped.
  const [meds, setMeds] = useState(false)   // its sheet is open. It stays while its last answer finishes.
  const medsRef = useRef(null), medKeys = useAboveKeyboard(medsRef)
  useEffect(() => { if (meds) medsRef.current?.focus({ preventScroll: true }) }, [meds])   // eslint-disable-line react-hooks/exhaustive-deps
  const wantsMeds = isToday && !!medAsk?.due && !meds && !menu && !sheet && !moodDetail
  const wantsName = isToday && !wantsMeds && !meds && !!nameAsk && !bedtime?.due && !menu && !sheet && !moodDetail
  // A question: a thought first, and its sheet when that's tapped, the same one as for logging a mood. One you have open stays.
  const [heard, setHeard] = useState(null)
  const wantsAsk = isToday && !!blobAsk && !heard && !wantsMeds && !meds && !wantsName && !bedtime?.due && !menu && !sheet && !moodDetail
  useEffect(() => { if (wantsAsk) blobAsk.onSeen?.() }, [wantsAsk, blobAsk?.key])   // eslint-disable-line react-hooks/exhaustive-deps
  const hush = () => setHeard(null), said = blobAsk?.key === heard?.key ? blobAsk : heard
  // It's a mood about that thing, and that thing's own note.
  const logAsked = ({ mood: m, conditions = [] }) => {
    const { note, ...bare } = m || {}, mood = m && (said.keepNote ? m : bare), saved = said.onSave({ text: String(note || '').trim(), mood: m?.mood })
    const next = checkInRecords({ mood, conditions, checkins, episodes, game, savePhotos, aboutAt: said.at, via: 'event', about: said.title, eventKey: said.key })
    if (next.checkins) persistCheckins?.(next.checkins); if (next.episodes) persistEpisodes?.(next.episodes); if (next.game) persistGame?.(next.game)
    hush(); momentLogged?.({ checkins, episodes, game }, next, () => saved.then(undo => undo?.()))
  }
  const bang = isToday && !wantsMeds && !meds && !!bedtime?.due && !menu && !sheet && !moodDetail

  return (
    <>
      <div className="day-rail" ref={railRef}>
      {/* Blank wellness time has a dashed line. Recorded stretches
          paint over it and let taps through; markers keep their own. */}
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
        // Only a picture: a tap on it goes through to the line, which opens
        // the mood and body sheet at that time. Its marker opens the condition.
        return (
          <div key={'t' + e.id} className={`rail-trail ${e.carried ? 'carried' : ''}`} aria-hidden="true"
            style={{ top: `${top * 100}%`, height: `${h * 100}%`, background: `linear-gradient(${e.fx.color}, color-mix(in srgb, ${e.fx.color} 55%, transparent))` }} />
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
        sessions={media?.sessions || []} plays={media?.plays || []} stops={media?.stops || []} checkins={todayMoments}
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
        if (m.type === 'food') {
          const f = m.data, say = `${f.food} · ${clockTime(f.eatenAt)}`
          const drawn = <Icon value={f.icon || foodGlyph(f.food)} size={19} color="currentColor" />
          return (
            <button key={m.key} type="button" className={`rail-mark rail-food ${held ? 'held' : ''}`} data-testid="rail-food" style={held ? heldStyle : restStyle}
              title={say} aria-label={say} onClick={() => onOpenMeal?.(f.id)}>
              {f.face && !f.icon ? <PhotoFace value={photoIcon(f.face)} size={34} fallback={drawn} /> : drawn}
            </button>
          )
        }
        if (m.type === 'pic') {
          const p = m.data, drawn = <Icon value={p.icon} size={19} color="currentColor" />
          return (
            <button key={m.key} type="button" className={`rail-mark rail-food ${held ? 'held' : ''}`} data-testid="rail-pic" style={held ? heldStyle : restStyle}
              title={p.say} aria-label={p.say} onClick={() => onOpenPic?.(p)}>
              {p.pic ? <PhotoFace value={photoIcon(p.pic)} size={34} fallback={drawn} /> : drawn}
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

      {/* The blob. Today it centres on the timeline's live "now" nodule when
          one is on screen, else on the fractional day scale. On a past day it
          stays where the little clock used to be, at the top of the line. */}
      <div className={`rail-blob ${bang ? 'asking' : ''} ${isToday ? '' : 'past'}`} style={isToday ? { top: `${blobFrac * 100}%`, transform: 'translateY(-50%)' } : { left: 44, top: 22, transform: 'translate(-50%, -50%)' }}>
        <button ref={blobRef} className="rail-blob-btn" onClick={() => (menu ? closeAll() : openMenu())}
          aria-expanded={menu} aria-label={isToday ? 'Log something' : `Log something for ${dayLabel(dateKey)}`}>
          <GuideBlob size={54} tint="#8FB0D8" speaking={menu} />
        </button>
      </div>
      {/* What it's thinking, apart from the blob so it's in front of everything, what the blob is holding too. */}
      {isToday && <div className="rail-think" style={{ top: `${blobFrac * 100}%` }}>
        {wantsMeds && (
          <button type="button" className="rail-bang" data-testid="rail-meds" aria-label="Bloom is asking about your meds." onClick={() => setMeds(true)}><span className="rail-zzz" aria-hidden="true">?</span></button>
        )}
        {wantsName && (
          <button type="button" className="rail-bang" data-testid="rail-name" aria-label="Bloom wants to know what to call you." onClick={() => nameAsk.start()}><span className="rail-zzz" aria-hidden="true">Your name?</span></button>
        )}
        {wantsAsk && (
          <button type="button" className="rail-bang" data-testid="rail-ask" aria-label={blobAsk.say} onClick={() => (blobAsk.open ? blobAsk.open() : blobAsk.checkinId && onEditMoment ? onEditMoment({ checkinId: blobAsk.checkinId, title: blobAsk.say, sub: blobAsk.sub, pics: blobAsk.photos, onSaved: blobAsk.onDone }) : setHeard(blobAsk))}><span className="rail-zzz" aria-hidden="true">{blobAsk.think}</span></button>
        )}
        {bang && (
          <button type="button" className="rail-bang" data-testid="rail-bang" aria-label="Bloom wants to go to sleep. Start goodnight." onClick={() => bedtime.start()}><span className="rail-zzz" aria-hidden="true">Z<small>z</small><small>z</small></span></button>
        )}
      </div>}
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

      {meds && <div className="rail-overlay" data-testid="meds-ask"><div className="rail-film" onClick={() => setMeds(false)} />
        <div className="rail-sheet" role="dialog" aria-label="Your meds" style={medKeys} ref={medsRef} tabIndex={-1}>
          <button type="button" className="rail-sheet-close meds-close" aria-label="Close" onClick={() => setMeds(false)}>×</button>
          {medAsk?.sheet(() => setMeds(false))}</div></div>}

      {heard && <div className="rail-overlay" data-testid="blob-ask"><div className="rail-film" data-testid="ask-film" onClick={hush} />
        {heard.clouds
          ? <MomentSheet key={heard.key} title={heard.say} sub={heard.sub} pics={heard.photos} onClose={() => { said.onClose(); hush() }} onLog={logAsked} moodOnly={!heard.full} retrospective={!!heard.full} begin={heard.begin} timed={false} isToday saveLabel="Save"
              emotions={emotionOptions} onAddEmotion={addEmotion} onDeleteEmotion={deleteEmotion} effects={effectList} episodes={episodes} byId={byId} onEndEffect={endStatus} onRateEffect={rateStatus} />
          : <WordsSheet key={heard.key} ask={heard} onClose={() => { said.onClose(); hush() }} onSave={(v) => { said.onSave(v); hush() }} />}</div>}

      {/* One fixed overlay holds the accent film AND everything that must sit on
          top of it — so stacking never depends on the rail's ancestor context. */}
      {(menu || sheet || moodDetail) && (
        <div className="rail-overlay">
          <div className="rail-film" onClick={closeAll} />
          {menu && !sheet && !moodDetail && anchor && (
            <BlobMenu anchor={anchor} items={[
              { id: 'mood', cloud: todayMoments.length ? todayMoments[todayMoments.length - 1].mood : 4, testId: 'log-mood', label: 'Log mood and health', onClick: openMood },
              // Food and photos share one bubble, which opens into the two. A photo can be of anything: Bloom works out what it is.
              { id: 'add', label: 'Food or a photo', testId: 'log-add', two: [
                onLogFood && { id: 'food', icon: 'utensils', testId: 'log-food', label: 'Log food', onClick: () => { closeAll(); onLogFood(isToday ? undefined : dateKey) } },
                onPhoto && { id: 'photo', icon: 'camera', testId: 'log-photo', label: 'Add photos of what you’re wearing, food or anything else', onClick: () => { closeAll(); onPhoto(isToday ? undefined : dateKey) } },
              ].filter(Boolean) },
              // By the fire, only at night. By day it's gone, and nothing says where it went.
              isToday && campfire && { id: 'fire', icon: 'flame', testId: 'rail-fire', label: 'Sit by the campfire', onClick: () => { closeAll(); campfire.visit() } },
            ].filter(Boolean)} />
          )}
          {sheet === 'mood' && <MomentSheet key={preset ? preset.start + '/' + preset.end + '/' + !!preset.fromGap : 'manual'} onClose={closeAll} onLog={logMoment}
            timed={!!preset} isToday={isToday} dayName={dayLabel(dateKey)}
            initialStart={preset?.start} initialEnd={preset?.end} fromGap={!!preset?.fromGap}
            emotions={emotionOptions} onAddEmotion={addEmotion} onDeleteEmotion={deleteEmotion}
            effects={effectList} episodes={episodes} byId={byId}
            onEndEffect={(id) => endStatus(id)} onRateEffect={rateStatus} onAddEffect={addEffect} onDeleteEffect={deleteEffect}
            onEditEffects={persistEffects && (change => persistEffects(change(effects?.length ? effects : DEFAULT_EFFECTS)))} />}
          {sheet === 'catchup' && absence && (
            <CatchUpSheet gap={absence} rule={rules} effects={effectList}
              onLog={logCatchUp} onSkip={dismissAbsence} onCreateEffect={createEffect}
              countWaiting={countWaiting} activity={activityIntervals({ visits: getVisits(), checkins })} />
          )}
          {moodDetail && <DetailPopover item={moodDetail} dateKey={dateKey} isToday={isToday} onClose={closeAll}
            onSaveTimes={(startIso, endIso) => (moodDetail.isFx ? saveFxTimes(moodDetail.epId, startIso, endIso) : saveMoodTimes(moodDetail.id, startIso, endIso))}
            onEndNow={moodDetail.isFx && !moodDetail.end && isToday ? () => { endStatus(moodDetail.effectId); closeAll() } : null}
            onDeleteNote={() => (moodDetail.isFx ? deleteFxNote(moodDetail.epId) : deleteMoodNote(moodDetail.id))}
            onSaveNote={(text) => (moodDetail.isFx ? saveFxNote(moodDetail.epId, text) : saveMoodNote(moodDetail.id, text))}
            onDetails={!moodDetail.isFx && onEditMoment ? () => { const id = moodDetail.id; closeAll(); onEditMoment({ checkinId: id }) } : null}
            onSaveIntensity={(n) => saveFxIntensity(moodDetail.epId, n)}
            onRemovePhoto={(pid) => (moodDetail.isFx ? removeFxPhoto(moodDetail.epId, pid) : removeMoodPhoto(moodDetail.id, pid))} />}
        </div>
      )}
    </>
  )
}

// ── The blob's buttons ──────────────────────────────────────────
// Never more than three (Vivian, 2026-12-27: "I only like max three bubbles off
// the blob"), close around its right side so they stay off the day itself. Near
// the top or the foot of the screen they turn away from the edge. Going to sleep
// isn't one of them: that is only ever the "Zzz" thought.
// Mood is Vivian's cloud, wearing the last mood logged that day, with no word.
// A bubble with `two` wears both their icons, and tapped, they come out of it.
const BUB = 54, CLOUD_BUB = 58, OFF = 64
function BlobMenu({ anchor, items: all }) {
  const first = useRef(null), firstOff = useRef(null), [open, setOpen] = useState(false)
  useEffect(() => { first.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => { if (open) firstOff.current?.focus({ preventScroll: true }) }, [open])
  const items = all.flatMap(it => (it.two && it.two.length < 2 ? it.two : [it]))
  const foot = window.innerHeight - anchor.top < 96, head = anchor.top < 100, three = items.length > 2
  // Where the first one goes, how far to the next, and how far from the blob. A
  // quarter turn, by an edge, holds three only a little further out.
  const [from, step, r] = foot || head ? [foot ? -90 : 0, three ? 45 : 60, three ? 78 : 64] : three ? [-80, 62, 64] : [-48, 58, 64]
  const bubble = (it, x, y, delay, ref, more = {}) => {
    const size = it.cloud ? CLOUD_BUB : BUB
    return (
      <button key={it.id} type="button" ref={ref} className={`rail-bub ${it.cloud ? 'rail-bub-cloud' : ''} ${it.two ? 'rail-bub-two' : ''}`} data-testid={it.testId} aria-label={it.label} onClick={it.onClick}
        style={{ left: Math.round(x - size / 2), top: Math.round(y - size / 2), animationDelay: `${delay}s` }} {...more}>
        {it.cloud ? <MoodCloud v={it.cloud} size={40} /> : it.two ? it.two.map(t => <InlineIcon key={t.id} id={t.icon} size={19} />) : <><InlineIcon id={it.icon} size={22} /><span>{it.id}</span></>}
      </button>
    )
  }
  return (
    <div className="rail-anchor" role="group" aria-label="Log" style={{ left: anchor.left, top: anchor.top }}>
      <div className="rail-anchor-blob" aria-hidden="true"><GuideBlob size={54} tint="#8FB0D8" speaking /></div>
      {items.flatMap((it, i) => {
        const deg = from + step * i, at = (d, far) => [Math.cos(d * Math.PI / 180) * far, Math.sin(d * Math.PI / 180) * far], [x, y] = at(deg, r)
        const ref = i ? undefined : first
        if (!it.two) return [bubble(it, x, y, i * .04, ref)]
        return [bubble(it, x, y, i * .04, ref, { 'aria-expanded': open, onClick: () => setOpen(o => !o) }),
          ...(open ? it.two.map((t, n) => { const [dx, dy] = at(deg + (n ? 32 : -32), OFF); return bubble(t, x + dx, y + dy, n * .04, n ? undefined : firstOff) }) : [])]
      })}
    </div>
  )
}

// ── When-row — "when did this happen?" ──────────────────────────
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
// One slider, with 5 in the middle. For something bad it runs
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
        <span aria-hidden="true">barely there</span><span aria-hidden="true">{good ? 'pretty good' : 'pretty bad'}</span><span aria-hidden="true">{good ? 'best it gets' : 'worst it gets'}</span>
      </div>
    </div>
  )
}

// The same slider, headed by the condition's own name, so it reads right whatever it's called.
function ConditionScale({ fx, value, onChange }) {
  return <IntensityScale value={value} onChange={onChange} good={isGoodState(fx)} label={fx?.name || ''} />
}

// Whether a condition is a good thing to have. Bloom goes by its name until you say.
export function GoodOrBad({ draft, onChange, look = 'rail-fx-seg' }) {
  const good = isGoodState(draft)
  return (
    <div className={look} data-testid="fx-good-seg">
      {[[false, 'Negative'], [true, 'Positive']].map(([g, word]) => (
        <button type="button" key={word} className={`${look}-btn ${good === g ? 'on' : ''}`} aria-pressed={good === g} onClick={() => onChange({ ...draft, good: g })}>{word}</button>
      ))}
    </div>
  )
}

// A condition that's going on now. Tapping it opens its slider, and what you
// slide to is saved on it as it is. Only its ✕ ends it.
export function RunningCondition({ fx, ep, open, onOpen, onRate, onEnd }) {
  const ref = useRef(null)
  useEffect(() => { if (open) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [open])
  return (
    <div className="rail-running" ref={ref} data-testid={`fx-running-${fx.id}`} onClick={e => e.stopPropagation()}>
      <div className="rail-active-chip" style={{ background: fx.color, color: iconColorOn(fx.color) }}>
        <button type="button" className="rail-active-open" aria-expanded={open} onClick={() => onOpen(open ? null : fx.id)}>
          <EffectIcon icon={fx.icon} size={14} /> {fx.name} · {fmtDuration(episodeMinutes(ep))}
        </button>
        <button type="button" className="rail-x" aria-label={`End ${fx.name}`} onClick={() => { if (open) onOpen(null); onEnd(fx.id) }}>✕ end</button>
      </div>
      {open && <ConditionScale fx={fx} value={ep.intensity || null} onChange={n => onRate(ep.id, n)} />}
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
// and what's going on in your body or mind, as many as there are (ConditionPart).
// Any one is enough; what you pick is logged together, at the same time.
// Tapping only picks; the log button saves. A caller with its own save button
// gives no `onLog`.
// `inSheet` is for when another sheet holds it (the body check in Mind.jsx):
// it then has no frame or title of its own, and the outer sheet gives those.
const emptyMoment = { mood: null, fine: null, health: null, energy: null, emotions: [], note: '', photos: [], conditions: [] }

// The tile round a cloud, in the cloud's colour, growing and shrinking with it.
const cloudTile = (size, color, energy = null) => {
  const px = Math.round(size * (energy == null ? 1 : cloudScale(energy)))
  return { '--fx': color, flexGrow: px, minHeight: px + 20 }
}

export function momentValues(draft = emptyMoment) {
  const { mood, fine, health, energy, emotions, note, photos, conditions } = { ...emptyMoment, ...draft }
  return { mood: mood == null ? null : { mood, fine, health, energy, emotions, note, photos }, conditions }
}

// While the keyboard is up, a sheet sits just above it, with what you're typing
// in on the screen.
function useAboveKeyboard(ref) {
  const seen = useVisibleViewport()
  const hidden = seen ? Math.round(window.innerHeight - seen.top - seen.height) : 0
  const up = hidden > 80
  useEffect(() => { if (up && ref.current?.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest' }) }, [up, hidden, ref])
  return up ? { bottom: hidden + 8, maxHeight: `calc(${Math.round(seen.height) - 40}px - env(safe-area-inset-top))` } : undefined
}

// The same sheet for a question that's answered in words.
// The frame of the blob's sheet, over the theme's film: the question, its ×, and whatever answers it.
export function AskFrame({ title, sub, testId, onClose, onNo = onClose, children }) {
  const ref = useRef(null), aboveKeys = useAboveKeyboard(ref)
  useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [])
  const esc = useRef(null); esc.current = onClose
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape' && esc.current) { e.preventDefault(); esc.current() } }
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key)
  }, [])
  return (
    <div className="rail-overlay"><div className="rail-film" data-testid="ask-film" onClick={onClose} />
      <div className="rail-sheet" ref={ref} style={aboveKeys} role="dialog" aria-modal="true" aria-label={title} data-testid={testId} tabIndex={-1}>
        <SheetHead title={title} onClose={onNo} testId="moment-close" />
        {sub && <div className="mind-sub">{sub}</div>}
        {children}
      </div>
    </div>
  )
}

function WordsSheet({ ask, onSave, onClose }) {
  const ref = useRef(null), aboveKeys = useAboveKeyboard(ref)
  const [text, setText] = useState(''), [found, setFound] = useState('')
  useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [])
  return (
    <div className="rail-sheet" ref={ref} style={aboveKeys} role="dialog" aria-label={ask.say} tabIndex={-1}>
      <div className="rail-sheet-head"><div className="rail-sheet-title">{ask.say}</div>
        <button type="button" className="rail-sheet-close" aria-label="Close" data-testid="moment-close" onClick={onClose}>×</button></div>
      {ask.photos?.length > 0 && <PhotoStrip ids={ask.photos} className={ask.photos.length > 1 ? 'ask-pics' : 'ask-pics one'} />}
      {ask.sub && <div className="mind-sub">{ask.sub}</div>}
      {ask.score ? <input className="rail-note" data-testid="ask-text" aria-label={ask.say} value={text} onChange={e => setText(e.target.value)} />
        : <textarea className="rail-note" data-testid="ask-text" aria-label={ask.say} rows={3} value={text} onChange={e => setText(e.target.value)} />}
      {ask.score && text.trim() && <label className="mind-sub ask-found">When did you find out? If you know.<DateField className="rail-note" value={found} onChange={setFound} aria-label="When you found out" /></label>}
      {text.trim() && <div className="rail-save"><button type="button" className="rail-log" data-testid="ask-save" onClick={() => onSave({ text: text.trim(), found })}>Save</button></div>}
    </div>
  )
}

export function MomentSheet({ onLog, timed, isToday, dayName, emotions: options = [], onAddEmotion, onDeleteEmotion,
  effects = [], episodes = [], byId, onEndEffect, onRateEffect, onAddEffect, onDeleteEffect, onEditEffects, inSheet = false,
  initialStart = '', initialEnd = '', draft: controlledDraft, onDraftChange, retrospective = false, fromGap = false, moodOnly = false, onClose, saveLabel = '', title: asked = '', sub = '', pics = [], begin = null }) {
  const sheetRef = useRef(null)
  const aboveKeys = useAboveKeyboard(sheetRef)
  useEffect(() => { if (!inSheet) sheetRef.current?.focus({ preventScroll: true }) }, [inSheet])
  const [start, setStart] = useState(() => initialStart || nowHHMM())
  const [end, setEnd] = useState(initialEnd || '')
  const [localDraft, setLocalDraft] = useState(() => ({ ...emptyMoment, ...begin }))
  const [noting, setNoting] = useState(!!controlledDraft?.note || fromGap)
  const values = controlledDraft ?? localDraft
  const change = (patch) => (onDraftChange ?? setLocalDraft)(prev => ({ ...prev, ...patch }))
  const { mood, fine, health, energy, emotions, note, photos, conditions } = { ...emptyMoment, ...values }
  const picked = conditions.length, things = picked + (mood != null ? 1 : 0)
  const clash = !retrospective && !end && conditions.some(c => isActive(episodes, c.effectId))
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

  const title = asked || (initialStart
    ? `How were you ${isToday ? '' : `${onDay(dayName)} `}${end && hhmmMins(end) > hhmmMins(start) ? `from ${fmt12(start)} to ${fmt12(end)}` : `at ${fmt12(start)}`}?`
    : isToday ? 'How are you, right now?' : `How were you ${onDay(dayName)}?`)
  const frame = { ref: sheetRef, className: `rail-sheet${inSheet ? ' in-sheet' : ''}`, ...(inSheet ? {} : { role: 'dialog', 'aria-label': title, tabIndex: -1, style: aboveKeys }) }

  const head = !inSheet && (
    <div className="rail-sheet-head">
      <div className="rail-sheet-title">{title}</div>
      {onClose && <button type="button" className="rail-sheet-close" aria-label="Close" data-testid="moment-close" onClick={onClose}>×</button>}
    </div>
  )

  return (
    <div {...frame} onClick={(e) => { setArmed(null); e.stopPropagation() }}>
      {head}
      {pics.length > 0 && <PhotoStrip ids={pics} className={pics.length > 1 ? 'ask-pics' : 'ask-pics one'} />}
      {sub && <div className="mind-sub">{sub}</div>}
      <div className="rail-moods">
        {MOODS.map(m => (
          <button key={m.v} className={`rail-moodpick ${mood === m.v ? 'on' : ''}`} style={cloudTile(cloudSize(46, m.v, fine), cloudFill(m.v, mood === m.v ? { health, emotions } : {}), mood === m.v ? energy : null)} onClick={() => { change({ mood: m.v, fine: m.v }) }}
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
                        style={{ '--fx': e.color }} aria-pressed={emotions.includes(e.id)}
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
                <textarea className="rail-note" autoFocus={!fromGap && !(asked && controlledDraft)} placeholder={fromGap ? "What were you doing? (optional)" : "What's behind this feeling? (only if you want to)"} value={note} onChange={e => change({ note: e.target.value })} rows={2} />
                <PhotoPicker photos={photos} onChange={photos => change({ photos })} label="Add a photo" />
              </>}
        </>
      )}
      {!moodOnly && <ConditionPart effects={effects} episodes={episodes} byId={byId} timed={timed} isToday={isToday} retrospective={retrospective}
        conditions={conditions} setConditions={conditions => change({ conditions })} clash={clash} ended={!!end}
        onEnd={onEndEffect} onRate={onRateEffect} onAddEffect={onAddEffect} onDeleteEffect={onDeleteEffect} onEditEffects={onEditEffects} onClose={inSheet ? null : onClose} />}
      {onLog && things > 0 && (
        <>
          {timed && (
            <WhenRow start={start} end={end} onStart={setStart} onEnd={setEnd}
              isToday={isToday} dayName={dayName} endPlaceholder={picked ? 'still going' : 'no end'}
              openEndHint={picked > 1
                ? `No end time: ${mood != null ? 'the feeling is logged as a single moment, and ' : ''}the conditions keep running until you end them.`
                : picked
                ? (mood != null ? 'No end time: the feeling is logged as a single moment, and the condition keeps running until you end it.' : 'No end time — this keeps running until you end it.')
                : 'No end time — this gets logged as a single moment.'} />
          )}
          <div className="rail-save">
            <button className="rail-log" data-testid="rail-log" disabled={!whenOk(timed, start, end) || clash}
              onClick={() => onLog({
                ...momentValues(values),
                times: timed ? { start, end } : null,
              })}>
              {saveLabel || (things > 2 ? `Log all ${things}` : things > 1 ? 'Log both'
                : picked ? (timed && end ? 'Log this time frame' : 'Start tracking this')
                : (timed && end ? 'Log this stretch' : 'Log this moment'))}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ── Details for something already saved ─────────────────────────
// The full form, opened on the entry already made. Saving changes that entry;
// it never makes a second one. `onSave` gets the changed lists (App.jsx).
export function MomentDetails({ checkinId, checkins = [], episodes = [], onSave, onClose, ...props }) {
  const c = checkins.find(x => x.id === checkinId)
  const [draft, setDraft] = useState(() => draftFrom(c))
  const start = c?.ts || '', end = c?.endTs || ''
  const date = c?.date || (start ? dayKey(new Date(start)) : '')
  const byId = useMemo(() => new Map((props.effects || []).map(f => [f.id, f])), [props.effects])
  useEffect(() => {
    const key = (ev) => { if (ev.key === 'Escape' && !ev.target.closest?.('input, textarea')) { ev.preventDefault(); onClose() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  if (!c) return null
  // Clock times on one day can't say an end that fell on another; that is fixed
  // from the mark on the timeline, and here it stays as it is.
  const oneDay = dayKey(new Date(start)) === date && (!end || dayKey(new Date(end)) === date)
  return (
    <div className="rail-overlay" data-testid="details-sheet">
      <div className="rail-film" onClick={onClose} />
      <MomentSheet {...props} onClose={onClose} byId={byId} episodes={episodes} timed={oneDay} isToday={date === dayKey()} dayName={dayLabel(date)}
        initialStart={timeOf(start)} initialEnd={end ? timeOf(end) : ''} draft={draft} onDraftChange={setDraft} saveLabel="Save details"
        onLog={({ mood, conditions, times }) => onSave(applyDetails({ checkins, episodes, checkinId, mood, conditions, times, date, savePhotos }))} />
    </div>
  )
}

// ── Catch-up sheet — a stretch of days, written down ────────────
// Deliberately the shortest sheet in the app: someone surfacing from a
// depressive or manic streak is not in the mood for a form.
//
// So it asks one thing: what were you carrying? Conditions are chips you tap —
// including ones you name here, on the spot, because nobody's list has your
// words in it until you put them there. Each one you pick keeps the whole
// stretch by default and shows the days it covers, so narrowing "manic
// Saturday and Sunday, low Monday" is two taps rather than two time pickers.
// Mood is one optional row underneath, and so is the only question worth asking
// in hindsight: looking back, what set it off?
//
// It opens from the line about time away, knowing the span it found. It offers,
// never assumes, to let go of what those days were still holding.
function CatchUpSheet({ gap, rule, effects, onLog, onSkip, onCreateEffect, countWaiting, activity = [] }) {
  // When you were around, for the calendar. The span it found is exact, so it
  // is kept unless you choose to change it.
  const byDay = useMemo(() => activityByDay(activity), [activity])
  const sheetRef = useRef(null)
  const aboveKeys = useAboveKeyboard(sheetRef)
  const [custom, setCustom] = useState(null)
  const [adjusting, setAdjusting] = useState(false)
  const stretch = useMemo(() => (custom ? makeStretch(custom.startMs, custom.endMs, rule) : gap), [gap, rule, custom])
  const endIsNow = Date.now() - stretch.endMs < 90000
  const days = stretch.days || []
  const multiDay = days.length > 1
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
    <div className="rail-sheet" ref={sheetRef} style={aboveKeys} onClick={e => e.stopPropagation()}>
      <div className="rail-sheet-title">How have you been?</div>

      {/* The span, said plainly and up front — this writes into the past, so it
          never does so without showing exactly which hours it means. */}
      <div className="rail-gap">
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{whenPhrase(stretch.startMs)} → {endIsNow ? 'now' : whenPhrase(stretch.endMs)}</b>
          <span>{!custom ? absenceLength(stretch, rule) : fmtDuration(stretch.awayMins)}{multiDay ? ` · ${days.length} days` : ''}</span>
        </div>
        <button type="button" className="rail-gap-adjust" data-testid="stretch-adjust"
          onClick={() => { if (!custom) setCustom({ startMs: stretch.startMs, endMs: stretch.endMs }); setAdjusting(a => !a) }}>
          {adjusting ? 'Done' : 'Change'}
        </button>
      </div>
      {adjusting && (
        <StretchCalendar value={{ startMs: stretch.startMs, endMs: stretch.endMs }} byDay={byDay}
          suggestion={{ startMs: gap.startMs, endMs: gap.endMs }}
          nowMs={Date.now()}
          onChange={setCustom} />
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
          <input className="rail-emo-input" autoFocus value={draft} maxLength={60} placeholder="manic, depressed, numb…"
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
          <button key={m.v} className={`rail-moodpick ${mood === m.v ? 'on' : ''}`} style={cloudTile(cloudSize(38, m.v, fine, 8), cloudFill(m.v))}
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
        Not this time — don’t ask about these days again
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
// Pick as many conditions as you have, and rate or say something about each;
// or end one that is running. The sheet around it (MomentSheet) holds the state, the "when" row
// and the one log button, so a feeling and a condition go down together.
function ConditionPart({ effects, episodes, byId, timed, isToday, retrospective, conditions, setConditions, clash, ended, onEnd, onRate, onAddEffect, onDeleteEffect, onEditEffects, onClose }) {
  const isPicked = id => conditions.some(c => c.effectId === id)
  const letGo = id => setConditions(conditions.filter(c => c.effectId !== id))
  const toggle = id => (isPicked(id) ? letGo(id) : setConditions([...conditions, { effectId: id, intensity: null, note: '', photos: [] }]))
  const patch = (id, own) => setConditions(conditions.map(c => (c.effectId === id ? { ...c, ...own } : c)))
  const active = effects.filter(f => isActive(episodes, f.id))
  const [rating, setRating] = useState(null)   // the running condition whose slider is open
  const options = effects.filter(f => !f.hidden)   // deleted conditions drop out of the picker

  // Bubbles, as on Insights, and folders of them (lib/fxFolders.js). Hold one to
  // move it: they wiggle with a ✕ each, and one dropped on another makes a folder,
  // open, with its name there to change. Edit list starts the wiggle too.
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(null)       // the folder you're in
  const [gather, setGather] = useState(null)   // choosing what goes in one: { name, ids, fresh }
  const [title, setTitle] = useState(null)     // its name while you change it
  const partRef = useRef(null)
  const [draft, setDraft] = useState(null)   // { name, kind, color, icon } while adding a condition, or { makes: 'folder', name }
  const [pickIcon, setPickIcon] = useState(false)   // icon-search sheet open
  const days = useMemo(() => loggedDays(effects, episodes, dayKey()), [effects, episodes])
  const inside = options.filter(f => f.folder === open), names = foldersOf(options)
  // The last one left it: back to all of them.
  useEffect(() => { if (open && !inside.length && !gather) setOpen(null) }, [open, inside.length, gather])
  const fits = useMemo(() => { const ids = draft?.makes ? suggestFor(draft.name, options) : []; return options.filter(f => ids.includes(f.id)) }, [draft?.makes, draft?.name, effects])   // eslint-disable-line react-hooks/exhaustive-deps
  const openAdd = () => setDraft({ name: '', kind: 'physical', color: (open && topOf(inside, days)?.color) || EFFECT_COLORS[3], icon: 'sparkle', ...(open ? { folder: open } : {}) })
  // Made while choosing what goes in a folder, it's ticked for that folder and you're back there.
  const commitAdd = () => {
    if (!draft?.name.trim()) return
    const { folder, ...bare } = draft, id = onAddEffect?.(gather ? bare : draft)
    if (gather && id) setGather(g => ({ ...g, ids: [...g.ids, id] }))
    setDraft(null)
  }
  const startFolder = () => {
    const name = draft.name.trim(); if (!name) return
    const had = names.find(n => n.toLowerCase() === name.toLowerCase())
    setGather({ name: had || name, ids: had ? options.filter(f => f.folder === had).map(f => f.id) : suggestFor(name, options), fresh: !had })
    setDraft(null)
  }
  const saveGather = () => { onEditEffects(list => fillFolder(list, gather.name, gather.ids)); setOpen(gather.ids.length ? gather.name : null); setGather(null) }
  const saveTitle = () => {
    const to = (title || '').trim(); setTitle(null)
    if (!to || to === open) return
    onEditEffects(list => renameFolder(list, open, to)); setOpen(names.find(n => n !== open && n.toLowerCase() === to.toLowerCase()) || to)
  }
  const back = () => { if (draft) setDraft(null); else if (gather) setGather(null); else if (open) { if (title != null) saveTitle(); setOpen(null) } else setEditing(false) }
  const drop = (id, onto) => {
    if (open) onEditEffects(list => putIn(list, [id], null))
    else if (onto?.folder) onEditEffects(list => putIn(list, [id], onto.folder))
    else if (onto) { const name = nameFor([onto.fx, options.find(f => f.id === id)], names); onEditEffects(list => putIn(list, [onto.id, id], name)); setOpen(name) }
  }
  // Tapping outside the open blob goes back one step, on the sheet or on the page behind it. With none open, it ends the wiggle.
  const deep = !pickIcon && !!(open || gather || editing), choosing = !!(gather || draft), backRef = useRef(back); backRef.current = back
  useEffect(() => {
    if (!deep) return
    const tap = (e) => {
      const t = e.target, part = partRef.current, sheet = part?.closest('.rail-sheet')
      if (!sheet || !(t instanceof Element) || !t.isConnected) return
      if (!sheet.contains(t)) { if (!t.closest('.rail-film')) return }
      else if (choosing || t.closest('button, input, textarea, label, .rail-running, [data-stay]') || !(part.contains(t) || t === sheet)) return
      else if (t.closest('.fx-shape') && t.tagName !== 'svg') return
      e.stopPropagation(); e.preventDefault(); backRef.current()
    }
    document.addEventListener('click', tap, true)
    return () => document.removeEventListener('click', tap, true)
  }, [deep, choosing])
  // One that's running opens its own slider, above. With an end time set, it's
  // a different, finished stretch of it, so it's picked.
  const stateOf = (f) => {
    const on = isActive(episodes, f.id), running = on && isToday && !retrospective && !ended && !isPicked(f.id)
    return { on, running, picked: isPicked(f.id), lock: on && !timed && !retrospective && !running }
  }
  const tapOne = (f) => {
    if (gather) setGather(g => ({ ...g, ids: g.ids.includes(f.id) ? g.ids.filter(x => x !== f.id) : [...g.ids, f.id] }))
    else if (stateOf(f).running) setRating(f.id)
    else toggle(f.id)
  }

  return (
    <div className="rail-fx-part" role="group" aria-label="Conditions" data-testid="fx-part" ref={partRef}>
      {!draft && isToday && active.length > 0 && (
        <div className="rail-active">
          {active.map(f => <RunningCondition key={f.id} fx={f} ep={activeEpisode(episodes, f.id)} open={rating === f.id} onOpen={setRating} onRate={onRate} onEnd={onEnd} />)}
        </div>
      )}
      {!draft && (open || gather) && (
        <div className="fx-top" data-stay>
          <button type="button" className="fx-back" aria-label="Back" data-testid="fx-back" onClick={back}>‹</button>
          {editing && open && !gather
            ? <input className="rail-emo-input" aria-label="Folder name" maxLength={24} value={title ?? open} onChange={e => setTitle(e.target.value)} onBlur={() => title != null && saveTitle()} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
            : <b>{gather ? `What goes in ${gather.name}?` : open}</b>}
        </div>
      )}
      {!draft && <ConditionBubbles key={gather ? 'gather' : open ? 'in' : 'all'} list={gather || !open ? options : inside} days={days} within={gather ? null : open} flat={!!gather}
        editing={editing && !gather} stateOf={gather ? f => ({ picked: gather.ids.includes(f.id) }) : stateOf}
        onTap={tapOne} onFolder={setOpen} onDrop={onEditEffects && drop} onHold={() => { if (!gather) setEditing(true) }}
        onDelete={id => { onDeleteEffect?.(id); letGo(id) }} onUngroup={onEditEffects && (name => onEditEffects(list => renameFolder(list, name, null)))}
        noAdd={editing && !gather} onAdd={open && !gather && onEditEffects ? () => setGather({ name: open, ids: inside.map(f => f.id) }) : openAdd}
        addLabel={gather ? 'Add a new condition' : open ? `Add to ${open}` : 'Add a condition or a folder'} />}
      {gather && !draft && <button type="button" className="rail-log" data-testid="fx-gather" disabled={gather.fresh && !gather.ids.length} onClick={saveGather}>Done</button>}
      {!gather && !draft && (editing
        ? <>
            <div className="rail-gap-ask soft" data-stay>{open ? 'Move one off the bubble to take it out.' : 'Move one onto another to make a folder. ✕ on a folder lets out what’s in it.'} ✕ on a condition removes it. What you already logged with it stays.</div>
            <button type="button" className="rail-log" data-testid="fx-edit" onClick={() => setEditing(false)}>Done</button>
          </>
        : options.length > 0 && <button type="button" className="rail-addnote" data-testid="fx-edit" onClick={() => setEditing(true)}>Edit list</button>)}

      {/* Naming a new one has the sheet to itself, so all of it fits above the keyboard:
          the bubble as it will look, its name, and Save. ‹ goes back to the rest. */}
      {draft && (
        <div className="fx-new" data-stay data-testid="fx-new">
          <div className="rail-sheet-head">
            <button type="button" className="fx-back" aria-label="Back" onClick={() => setDraft(null)}>‹</button>
            <div className="rail-sheet-title">{draft.makes ? 'New folder' : 'New condition'}</div>
            {onClose ? <button type="button" className="rail-sheet-close" aria-label="Close" onClick={onClose}>×</button> : <span className="fx-back" />}
          </div>
          {!open && !gather && onEditEffects && (
            <div className="rail-fx-seg">
              {[[undefined, 'Condition'], ['folder', 'Folder']].map(([k, word]) => <button key={word} type="button" className={`rail-fx-seg-btn ${draft.makes === k ? 'on' : ''}`} aria-pressed={draft.makes === k} onClick={() => setDraft({ ...draft, makes: k })}>{word}</button>)}
            </div>
          )}
          {draft.makes
            ? <div className="fx-new-pic"><FolderArt it={{ s: 90, folder: '', list: fits }} /></div>
            : <button type="button" className="fx-new-pic" aria-label="Choose an icon" data-testid="fx-new-icon" onClick={() => setPickIcon(true)}>
                <Pic it={{ kind: 'symptom', icon: draft.icon, color: draft.color }} size={100} /><span className="fx-new-pen"><Icon value="glyph:pencil" size={14} /></span>
              </button>}
          <input key={draft.makes || 'one'} className="rail-emo-input" autoFocus value={draft.name} maxLength={draft.makes ? 24 : 60} autoComplete="off"
            placeholder={draft.makes ? 'name the folder…' : 'name a condition…'} aria-label={draft.makes ? 'Folder name' : 'Condition name'} data-testid={draft.makes ? 'fx-folder-name' : 'fx-new-name'}
            onChange={ev => setDraft({ ...draft, name: ev.target.value })} onKeyDown={ev => { if (ev.key === 'Enter') (draft.makes ? startFolder : commitAdd)(); if (ev.key === 'Escape') { ev.stopPropagation(); setDraft(null) } }} />
          {!draft.makes && <>
            <ColorPickRow colors={EFFECT_COLORS} value={draft.color} onChange={(c) => setDraft({ ...draft, color: c })} />
            <div className="fx-new-kinds">
              <GoodOrBad draft={draft} onChange={setDraft} />
              <div className="rail-fx-seg">
                {['physical', 'mental'].map(k => (
                  <button key={k} type="button" className={`rail-fx-seg-btn ${draft.kind === k ? 'on' : ''}`} aria-pressed={draft.kind === k} onClick={() => setDraft({ ...draft, kind: k })}>{k === 'physical' ? 'Physical' : 'Mental'}</button>
                ))}
              </div>
            </div>
          </>}
          <button type="button" className="rail-log" data-testid="fx-new-save" disabled={!draft.name.trim()} onClick={draft.makes ? startFolder : commitAdd}>{draft.makes ? 'Next' : 'Save'}</button>
        </div>
      )}
      {pickIcon && draft && (
        <IconSearchSheet icon={draft.icon} tint={draft.color}
          onPick={(v) => setDraft(d => ({ ...d, icon: v }))} onClose={() => setPickIcon(false)} />
      )}

      {!draft && conditions.map(c => {
        const f = byId.get(c.effectId), name = (f?.name || '').toLowerCase()
        return (
          <div key={c.effectId} data-stay data-testid={`fx-own-${c.effectId}`}>
            <ConditionScale fx={f} value={c.intensity} onChange={intensity => patch(c.effectId, { intensity })} />
            <textarea className="rail-note" aria-label={`About ${name}`} placeholder={`Anything about it? As much or as little as you like`} value={c.note} onChange={e => patch(c.effectId, { note: e.target.value })} rows={2} />
            <PhotoPicker photos={c.photos} onChange={photos => patch(c.effectId, { photos })} label="Add a photo" />
            {clash && isActive(episodes, c.effectId) && <div className="rail-when-warn">{f?.name} is already running. Give this stretch an end time, or end the running one first.</div>}
          </div>
        )
      })}
    </div>
  )
}

// ── Detail popover — tap a marker to read it back, and fix its clock ──
// Every marker on the rail — a mood cloud or a condition — opens this. It reads
// back what was logged and, crucially, the span it covers: when it started and
// when it lifted. Either end can be corrected here, which is the only way to
// repair a moment logged at the wrong time (or to close a condition you forgot
// to end days ago).
function DetailPopover({ item, dateKey, isToday, onClose, onRemovePhoto, onSaveTimes, onEndNow, onDeleteNote, onSaveNote, onSaveIntensity, onDetails = null }) {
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

  // The note: write one, change it, or take it off. The same for a feeling and a condition.
  const noteBlock = noteDraft != null
    ? (
      <div className="rail-note-block" data-testid="note-editor">
        <textarea className="rail-note" autoFocus rows={3} value={noteDraft} onChange={e => setNoteDraft(e.target.value)}
          placeholder="Anything about it? As much or as little as you like" />
        <button type="button" className="rail-log" data-testid="note-save" onClick={() => { onSaveNote?.(noteDraft.trim()); setNoteDraft(null) }}>Save</button>
      </div>
    )
    : item.note
    ? (
      <div className="rail-note-block">
        <p className="rail-detail-note">{item.note}</p>
        <div className="mind-links">
          <button type="button" className="mind-link" data-testid="note-edit" onClick={() => { setArmed(false); setNoteDraft(item.note) }}>Edit</button>
          <button type="button" className={`mind-link ${armed ? 'armed' : ''}`}
            onClick={() => { if (armed) { onDeleteNote?.(); setArmed(false) } else setArmed(true) }}
            onBlur={() => setArmed(false)}>
            {armed ? 'Tap again to delete' : 'Delete'}
          </button>
        </div>
      </div>
    )
    : (
      <div className="rail-note-block">
        <div className="mind-links"><button type="button" className="mind-link" data-testid="note-edit" onClick={() => setNoteDraft('')}>Add a note</button></div>
      </div>
    )

  const times = (
    <div className="rail-span">
      {!editing ? (
        <button className="rail-span-read" onClick={openEdit} title="Edit the start and end time">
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
          <button type="button" className="rail-log" disabled={!ok} onClick={save}>Save</button>
        </div>
      )}
    </div>
  )

  // One card for both. A condition's second line is how strong it was, and a
  // feeling's is which kind; only a condition still going has an end to give it.
  const v = item.intensity || 0
  const emos = isFx ? [] : (item.emotions || []).map(id => emotionMeta(id)).filter(Boolean)
  const tint = isFx ? item.fx.color : cloudFill(item.mood, item)
  return (
    <div className="rail-detail" style={{ '--fx': tint }} onClick={(e) => e.stopPropagation()}>
      <div className="rail-detail-head">
        {isFx
          ? <span className="rail-detail-ico" style={{ background: tint, color: iconColorOn(tint) }}><EffectIcon icon={item.fx.icon} size={20} /></span>
          : <span className="rail-detail-ico cloud"><MoodCloud v={item.mood} size={32} emotions={item.emotions} health={item.health ?? null} energy={item.energy ?? null} /></span>}
        <b>{isFx ? item.fx.name : moodMeta(item.mood).label}</b>
        <button type="button" className="rail-sheet-close" aria-label="Close" onClick={onClose}>×</button>
      </div>
      {times}
      {isFx
        ? (rating
          ? (
            <div className="rail-span-edit-box rail-int-read">
              <IntensityScale value={v || null} onChange={(n) => onSaveIntensity?.(n)} label="How strong was it?" good={isGoodState(item.fx)} />
              <button type="button" className="rail-log" onClick={() => setRating(false)}>Done</button>
            </div>
          )
          : (
            <button className="rail-span-read rail-int-read" onClick={() => setRating(true)}
              title="Rate how strong this was">
              <span className="rail-int-pip" style={{ background: v ? conditionIntensityColor(v, item.fx) : intensityColor(0) }} />
              <span>{v ? `Intensity ${v}/${INTENSITY_MAX} · ${conditionIntensityLabel(v, item.fx)}` : 'Not rated'}</span>
              <span className="rail-span-edit">{v ? 'Edit' : 'Rate'}</span>
            </button>
          ))
        : (emos.length > 0 || onDetails) && (
          <button className="rail-span-read rail-int-read" data-testid="mood-details" disabled={!onDetails} onClick={() => onDetails?.()} title="Change the mood and feelings">
            <span>{emos.length ? emos.map(e => e.name).join(' · ') : 'Feelings'}</span>
            {onDetails && <span className="rail-span-edit">{emos.length ? 'Edit' : 'Add'}</span>}
          </button>
        )}
      {noteBlock}
      <PhotoStrip ids={pics} onRemove={onRemovePhoto} className="rail-detail-photos" />
      {onEndNow && <button className="rail-endnow" onClick={onEndNow}>End this now</button>}
    </div>
  )
}
