import SheetHead from './SheetHead.jsx'
import { useBehindJar } from './Ground.jsx'
import RoutineComponents from './RoutineComponents.jsx'
import { shineOnce } from '../lib/bloom.js'
import { spentMinutes } from '../lib/clockSpan.js'
import { ownTime, partLen, packRunning, slideLayout, movedLayout, startPart, recordedPart, placedPartClock, partSourceClock, containerPartKey, partRevision } from '../lib/containerParts.js'
import { recipeFromLayout, sameRecipe } from '../lib/containerRecipes.js'
import ShiftChooser from './ShiftChooser.jsx'
import { occurrenceOnlyMovedTime } from '../lib/occurrenceEdit.js'
import { sleepSpans } from '../lib/dayLanes.js'
import { sleepBandRecord, sleepBandWindow } from '../lib/sleep.js'
import { currentOpenTimer, finishOpenTimer, openTimerMs } from '../lib/openEndedTask.js'
import { Fragment, useState, useEffect, useRef, useMemo, useLayoutEffect } from 'react'
import { usePagePlace } from './PagePlace.jsx'
import ScrollJump from './ScrollJump.jsx'
import { createPortal } from 'react-dom'
import { recurringOccurrencesForDate, recurringActiveOn, taskSegments, occKey, splitTimePrefix } from '../lib/occurrences.js'
import { seriesTasksForAssistant, seriesActionEffect, parseOccTaskId } from '../lib/assistantSeries.js'
import { Icon, InlineIcon } from './IconPicker.jsx'
import SavedTasks from './SavedTasks.jsx'
import { publishInsightExclusions } from '../lib/insightSchedule.js'
import { useInboxTasks, inboxActions, publishTakenOff } from '../lib/inboxTasks.js'
import { iconColorOn, shownIconFor } from '../lib/glyphs.jsx'
import { isPhotoIcon, photoOfDay } from '../lib/photoFace.js'
import TaskCheck, { StepBox, tapBox } from './TaskCheck.jsx'
import AddItemModal from './AddItemModal.jsx'
import PlacesDay from './PlacesDay.jsx'
import { elsewhereDuring } from '../lib/placeLog.js'
import { guessFixed, isFixed, fixedFor, arrivalShifts, wakeShifts, saneMoves, stepAround } from '../lib/fixed.js'
import { slidePlan, followersOf, closeGapTargets, pullUpTargets, catchUpDelta, isSleepItem, manualScheduleShift, sleepEndAt, runsIntoTargets } from '../lib/slideDay.js'
import { WorkOffNote, WorkOffAsk, saysWorkOff } from './WorkOff.jsx'
import { afterWorkWindow, refillPlan } from '../lib/afterWork.js'
import { findClashes, planClashFix, clashesForTime, keepKey } from '../lib/clashes.js'
import { firstUpFrom, publishFirstUp } from '../lib/firstUp.js'
import { isWakeUp, movedForSleep, morningOpenShifts, morningRunIn, morningKeepKey, holdsItsTime } from '../lib/morningFit.js'
import { placeOf, presence, isTimerStep, findPlaceClashes, canShareTime } from '../lib/placeClash.js'
import { fitDay, noteFit, fitted, fitTouched, seenFit, undoFit, FIT, inTheWay, sortUndo, noteSplit, splitParts, splitTouched, seenSplit, undoSplit, refitSplits } from '../lib/fitDay.js'
import FitNote, { MoveHistory } from './FitNote.jsx'
import QuietOffers, { FoldLine } from './QuietOffers.jsx'
import { rankLines } from '../lib/oneLine.js'
import { absenceLine } from '../lib/absence.js'
import { ShorterNote, EarlierNote } from './MomentNote.jsx'
import { shorterFirst, earlierTry, sameName, slotFree, slotTaken } from '../lib/moments.js'
import { taskOutcome } from '../lib/taskOutcomes.js'
import { energyOf } from '../lib/energy.js'
import { useHoldDrag, minsAtY, snapMins } from '../lib/holdDrag.js'
import { firstUseOn } from '../lib/usage.js'
import { pushDayMoves, dayMovesPulled, DAY_MOVES_EVENT } from '../lib/dayMoves.js'
import { nightMins, NIGHT_FROM, NIGHT_UNTIL } from '../lib/dayMovesPure.js'
import { doseTakenMins } from '../lib/doseTime.js'
import { taskLook, layersFor, pillPath, bandClip, veilCss } from '../lib/dayLayers.js'
import { isVideoApp } from '../lib/usage.js'
import { foodOnTasks } from '../lib/meals.js'
import { isPut, lineMins, putOn, spotOf } from '../lib/putOn.js'
import OnTask, { foodItem } from './OnTask.jsx'
import { findSameEvent, findReplaced, sameOutings } from '../lib/sameEvent.js'
import { atPlace } from '../lib/locationCheck.js'
import { homeSpot, isHomeStop } from '../lib/homeSpot.js'
import AiAssistant, { useAssistantQueue, runQueued, decoratePlan } from './AiAssistant.jsx'
import { startQueue, unseenCount, workingCount, readyCount, itemLabel } from '../lib/assistantQueue.js'
import DayRail from './DayRail.jsx'
import { aiScheduleAvailable, recurringFromTask } from '../lib/parseEvent.js'
import FocusMode from './FocusMode.jsx'
import StepMinutes from './StepMinutes.jsx'
import { NestedStepEntry, NestedStepMenu, StepNameBox, SplitOffer } from './NestedStepControls.jsx'
import { sameName as sameStep } from '../lib/fromLast.js'
import { putStep, takeStep, dropStep, undropStep, restoreStep, nameStep, orderSteps, orderBack, guestId, isGuest, guestSpots, placeGuest } from '../lib/stepList.js'
import { nestedStepOn, nestedFor, nestedWithLast, addFromEditor, orderNested, orderNestedBack, alikeSteps, removeNested, restoreNested, hideNestedOn, showNestedOn, listedSteps, splitNested, unsplitNested, splitUntouched, keepWhole, renameNested } from '../lib/nestedSteps.js'
import { whatNow, stepPlanMins } from '../lib/doNow.js'
import { saveFocusRun, useFocusRuns } from '../lib/focusRuns.js'
import { breakMins, workedMins } from '../lib/focusBreaks.js'
import { focusSession, putFocusSession } from './FocusSteps.jsx'
import { deepForWhite } from '../lib/focusColor.js'
import { dbGet, dbSet, getStepTimes, setStepTimes, getStudyTimes, setStudyTimes, STEP_TIMES_EVENT, currentStorageUser } from '../lib/storage.js'
import { seriesOf, addRun, putStudyTime, usualTotalMins, timeLeft, stepTime, fmtLeft, subKey, recordedChecklistMs, stepPlans, liveLengthMins, notStarted, startOn } from '../lib/stepTimer.js'
import TimeField from './TimeField.jsx'
import { setItemReminders, setExtraReminders, setUnderWay, notifyAssistantReady } from '../lib/notifications.js'
import { driftReminders, driftWords, notYet, lateNow, laterReminder, LATER_MINS } from '../lib/drift.js'
import { PromptSheet } from './PromptCheckIn.jsx'
import { savedYou } from '../lib/callYou.js'
import CalendarLegend from './CalendarLegend.jsx'
import ImportedCalendarCard from './ImportedCalendarCard.jsx'
import { importedOn, buildImportedRows, importedKey } from '../lib/importedTasks.js'
import { autoBlockIds, hasOwnSteps } from '../lib/autoBlocks.js'
import { moodOkay } from '../lib/heyBloom.js'
import { duringPairs, cleanDuring, matchesDuring, DURING_REACH } from '../lib/during.js'
import { lineUpFrom } from '../lib/offWork.js'
import { learnedSleep, loadLink, doneByDay, planEvening } from '../lib/eveningPlan.js'
import { TRIP_FRESH_MS } from '../lib/placeStamps.js'
import ColorSwatchRow from './ColorSwatchRow.jsx'
import { useMedNotes } from './MedCare.jsx'
import Journal from './Journal.jsx'
import { useLifelogVersion } from './DayNote.jsx'
import { moveDose, plannedMins as doseAsked } from '../lib/medCheck.js'
import { isMedSync, setDayNote, snapshot as lifelogSnapshot } from '../lib/lifelog.js'
import { stepMarks } from '../lib/stepMarks.js'
import { stepTicks, stepsWait, stillOn } from '../lib/stepList.js'
import { noteKey } from '../lib/lifelogPure.js'
import { doseAnswer } from '../lib/doseRecords.js'
import { notDoneState, notDoneLabel, saidNotDone, missedBelow, blockSays, NOT_DONE_LABEL } from '../lib/notDone.js'
import { saveTaskToSaved, savedTaskLook } from '../lib/savedTasks.js'
import { fillsPastGap } from '../lib/alreadyOver.js'
import { visibleBlockParts, BLOCK_PARTS_UI_ENABLED, partOccId, parsePartOccId, layoutParts, partFromTask, editBlockParts, addPartTo, movePartIn, setPartMins, loadBlockParts, blockPartsSnapshot, BLOCK_PARTS_EVENT } from '../lib/blockParts.js'
import BlockPartsSheet from './BlockPartsSheet.jsx'
import NowPlaying, { Cover } from './NowPlaying.jsx'
import AppIcon from './AppIcon.jsx'
import { shiftKey } from '../lib/timeframe.js'

// Concentric-circle "focus" target, for the Focus Now button.
function TargetIcon({ size = 13 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

const TAG_COLORS = {
  health:'#E07B2E', class:'#7C3AED', lab:'#059669', career:'#D97706',
  fitness:'#3B82F6', personal:'#A855F7', sleep:'#52B788', urgent:'#EF4444',
  carried:'#F59E0B', polish:'#EC4899', meeting:'#3B82F6', deadline:'#EF4444',
}
const TAGS = ['class','lab','career','health','fitness','personal','urgent','sleep','polish']
// What keeps its time when the day is shifted: lib/fixed.js (the task's own
// "Fixed time" switch; class / meeting / deadline / urgent where it's untouched).
// Evening plans that never wait for you to get off work: work itself, plans
// with friends, and sleep (see "Your evening waits" in Today).
const EVENING_STAYS_TAGS = new Set(['career','social','sleep'])
// Repeating evening tasks that stay put while Work runs over: they set bedtime.
const REPEAT_STAYS = /\b(meds?|medications?|pills?|vitamins?|wind\s*down|bed\s*time|go to bed|sleep|after\s*work)\b/i
// The longest a located block (Work) keeps running past its planned end while
// no check-in says you've left.
const STAY_LATE_CAP_MINS = 4 * 60
// The way home: a bus, a drive, a ride, or a walk to somewhere. "Walk
// Prince" is not a commute (it was kept on the day as one on Dec 10).
const COMMUTE_WORDS = /^\s*(bus|drive|ride|bike|train|car ride)\b|^\s*walk\s+(to|back|home)\b/i
// A ride your phone logged from your check-ins (lib/placeKinds.js), not one you planned.
const LOGGED_RIDE = /^\s*(car|bus) ride\s*$/i
// A logged ride this long after Work began means you'd left (not a trip at lunch).
const LEFT_BY_RIDE_AFTER = 6 * 60
const END_OF_DAY_MINS = 22*60+30 // 10:30 PM
// A shifted task only leaves the day when it would start at midnight or later.
// (It used to leave at 10:30 PM, so nudging a morning routine by a few minutes
// threw the late-evening tasks that were ticked along with it onto tomorrow.)
const DAY_MINS = 24*60
// Breathing room left on each side of a task created by filling a free-time gap
// — a cushion to transition out of the previous thing and into the next.
const TRANSITION_MIN = 15

function todayKey() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
// The written-out name of a day, for the log ("Thursday, September 10"). Takes
// the day it is labelling rather than reading the clock: a log entry written
// about another day — a task cleared off yesterday, a routine ended on a day
// you scrolled back to — has to carry that day's name, not this one's.
// (Noon anchor so the key parses the same either side of a DST change.)
function dayLabel(key) {
  return new Date(key + 'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})
}
function nowMins() { const d=new Date(); return d.getHours()*60+d.getMinutes() }
function parseTimeMins(label) {
  const m = label.match(/~?(\d{1,2}):(\d{2})\s*(AM|PM)/i)
  if (!m) return null
  let h=parseInt(m[1]); const min=parseInt(m[2]); const ap=m[3].toUpperCase()
  if (ap==='PM'&&h!==12) h+=12; if (ap==='AM'&&h===12) h=0
  return h*60+min
}
function fmt12(t) {
  if (!t) return ''; const [h,m]=t.split(':').map(Number)
  return `${h%12||12}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`
}
function fmtMins(m) {
  if (m<60) return `${m}m`
  return `${Math.floor(m/60)}h ${m%60>0?m%60+'m':''}`
}
// "a" vs "an" for a spoken duration — the leading number decides it (8, 11 and
// 18 start with a vowel sound: "an 8m break", "an 18m break"). Durations here
// top out well under 80, so those three cases cover it.
function artForMins(m) {
  const lead = m >= 60 ? Math.floor(m/60) : m
  return (lead === 8 || lead === 11 || lead === 18) ? 'an' : 'a'
}
function fmtTimeLabel(mins) {
  const h=Math.floor(mins/60)%24, m=mins%60   // past midnight (24:23) is 12:23 AM
  return `${h%12||12}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`
}
// Structured-style range: drop the meridiem on the start when it matches the end
// ("7:50 – 8:11 AM"), keep both when they differ ("11:50 AM – 12:10 PM").
function clockNoMer(mins) { const h=Math.floor(mins/60)%24, m=mins%60; return `${h%12||12}:${String(m).padStart(2,'0')}` }
function merOf(mins) { return (Math.floor(mins/60)%24) >= 12 ? 'PM' : 'AM' }
function rangeLabel(s, e) {
  return merOf(s) === merOf(e)
    ? `${clockNoMer(s)} – ${clockNoMer(e)} ${merOf(e)}`
    : `${clockNoMer(s)} ${merOf(s)} – ${clockNoMer(e)} ${merOf(e)}`
}
function durParen(mins) {
  if (mins < 60) return `(${mins} min)`
  const h=Math.floor(mins/60), m=mins%60
  return m === 0 ? `(${h} hr)` : `(${h}h ${m}m)`
}
function extractLocation(label, note='') {
  const combined=`${label} ${note}`
  const m=combined.match(/(Youngchild\s*\d*|Steitz\s*\d*|Briggs\s*\d*|Commons|B3\s*\w*)/i)
  return m?m[0].trim():null
}
// Replace time portion in a label string with new formatted time
function minsToHHMM(m) {
  const mm = Math.max(0, Math.min(23*60+59, Math.round(m)))
  return `${String(Math.floor(mm/60)).padStart(2,'0')}:${String(mm%60).padStart(2,'0')}`
}
// A row's start as kept on the row: past midnight runs on (24:23), so it sorts after the evening.
const rowClock = (m) => `${String(Math.floor(m/60)).padStart(2,'0')}:${String(Math.round(m)%60).padStart(2,'0')}`
const wallClock = (t) => { const m = hhmmToMins(t); return m >= 1440 ? rowClock(m % 1440) : t }
function shiftLabelTime(label, newMins) {
  const newTime = fmtTimeLabel(newMins)
  // Replace the leading time — "9:50 AM — ", "~9:50 AM — ", or a 24-hour
  // "09:50 — " (how many stored templates are written). Missing the 24-hour
  // form meant a day-moved repeating task opened its editor at the series'
  // time instead of the time the timeline was showing.
  return label.replace(/^~?\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*(?:[—–-]\s*)?/i, newTime + ' — ')
}
// Start minutes from a label's leading time, in either 12- or 24-hour form.
function labelStartMins(label) {
  const t = splitTimePrefix(label || '').time
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

// ── Shift result toast ─────────────────────────────────────────
function ShiftToast({ result, onClose }) {
  useEffect(()=>{ const t=setTimeout(onClose,6000); return ()=>clearTimeout(t) },[])
  const stack = typeof document === 'undefined' ? null : document.getElementById('bloom-shift-feedback')
  if (!stack) return null
  return createPortal(
    <div className="bloom-shift-toast" data-testid="shift-toast">
      <div style={{fontWeight:700,marginBottom:4}}><InlineIcon id="timer" /> Schedule shifted</div>
      {result.shifted>0&&<div>✓ {result.shifted} task{result.shifted>1?'s':''} moved</div>}
      {result.committed>0&&<div><InlineIcon id="clipboard" /> {result.committed} task{result.committed>1?'s':''} moved to tomorrow (ran past midnight)</div>}
      {result.dropped>0&&<div>↷ {result.dropped} repeating task{result.dropped>1?'s':''} taken off today. {result.dropped>1?'They are':'It is'} on tomorrow already.</div>}
      {result.fixed>0&&<div><InlineIcon id="pushpin" /> {result.fixed} fixed task{result.fixed>1?'s':''} (class/meeting) left in place</div>}
      {result.wake&&<div data-testid="toast-wake"><InlineIcon id="alarm" /> {result.wake.title || 'Your wake-up'} now starts at {fmtTimeLabel(result.wake.to)}, so the morning ends before {result.wake.event || 'the next event'} at {fmtTimeLabel(result.wake.at)}.</div>}
      <button onClick={onClose} style={{marginTop:8,fontSize:11,padding:'3px 10px',borderRadius:6,border:'1px solid rgba(255,255,255,.2)',background:'transparent',color:'var(--green-light)',cursor:'pointer',fontFamily:'DM Sans,sans-serif'}}>Dismiss</button>
    </div>, stack
  )
}

// ── "Start now" push chooser ───────────────────────────────────
// Lets you pick which later tasks get pushed down to make room. Tasks are
// grouped by their routine, so you can shift just "the rest of this routine"
// with one tap, or reach across the day and pick specific ones.
// ── Timeline task block ────────────────────────────────────────
// Strip a leading "9:30 AM — " time prefix so the title reads cleanly (the
// time is shown separately on a timeline).
function stripTimePrefix(label) {
  return (label || '').replace(/^~?\d{1,2}:\d{2}\s*(AM|PM)?\s*[—–-]\s*/i, '')
}
// Did editing this one occurrence change nothing but its start time? If so we can
// move just this day WITHOUT detaching it from its series (which would turn it
// into a one-off and lose its choice of deleting this day, the later ones or all). Any real content
// change — title, notes, duration, labels, color/icon, subtasks, block,
// location, or a per-day custom reminder — still needs a detached copy, so this
// stays conservative: it only returns true when every content field matches the
// template, and treats an auto-suggested icon (derived from the title) as "no
// change" so an icon-less routine step isn't detached for no reason.
function hhmmToMins(t) {
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

// Vertical pixels per minute — shared by task blocks, gaps and time-block
// bands so the whole day reads at one consistent scale (a 2-hour task is
// twice a 1-hour task). Steep enough that a 30-min task is visibly shorter
// than a 1-hour one.
const PX_PER_MIN = 2.4

// Height in px for a span of `mins`, on one shared scale so tasks, gaps and
// block bands are all proportional to real clock time. Fully proportional for
// the first two hours; beyond that a long empty stretch keeps growing but at a
// gentler rate, so a 9-hour evening of free time still reads as "a lot" without
// pushing everything else off the screen. Used everywhere a duration becomes a
// height, so the day reads at relative scale.
const FULL_SCALE_MIN = 120
function spanHeight(mins) {
  const m = Math.max(0, mins || 0)
  if (m <= FULL_SCALE_MIN) return m * PX_PER_MIN
  return FULL_SCALE_MIN * PX_PER_MIN + (m - FULL_SCALE_MIN) * 0.55
}

// Time-block films cover large stretches of the day, so they sit much fainter
// than a routine's small film — a soft tint you can read tasks over, not a
// saturated slab. (Routine films stay at 0.5.)
const BLOCK_FILM_OPACITY = 0.26

// A time block can sit inside another (lunch inside a study block, a meeting
// inside Work). The outer block's film keeps running full-bleed behind every
// row of the inner one, and the inner block's own film steps in by NEST_INSET
// per level — so the nesting reads as a folder inside a folder.
const NEST_INSET = 8
function OuterFilms({ tints }) {
  if (!tints || !tints.length) return null
  return tints.map((c, i) => (
    <div key={i} style={{ position:'absolute', top:0, bottom:0, left:44 + i*NEST_INSET, right:i*NEST_INSET, background:c, opacity:BLOCK_FILM_OPACITY, zIndex:-1 }} />
  ))
}
const nestLeft  = (outer) => 44 + (outer?.length || 0) * NEST_INSET
const nestRight = (outer) => (outer?.length || 0) * NEST_INSET

// At an overlap the earlier task uses its usual pill dimensions. Only its
// layout slot gets shorter, so the normal pill can paint behind the next row.
// No second lane, continuation segment, label, or schedule edit.
// The pill is always drawn in the task's full colour. A ticked task is faded
// by its whole row, overlapping or not, so ticked tasks all look
// alike and two that overlap mix their colours where they cross.
// A task that holds others is drawn as a block, never as a block and a pill.
const DONE_OPACITY = .5
const durationPillHeight = mins => Math.max(52, Math.round(spanHeight(mins)))
// Rows have a minimum height, so a short pill can end before the next row
// starts even though its time runs into it. Then it reaches just into the next
// row (`overlapMins` of it, 18 to 40px) so the layering still shows.
function LayeredPill({ mins, color, solidPx = 0, overlapMins = 0 }) {
  let full = durationPillHeight(mins)
  const own = Math.max(0, Math.round(solidPx))
  if (own > 0 && overlapMins > 0 && full < own + 18) full = own + Math.round(Math.max(18, Math.min(40, spanHeight(overlapMins))))
  const solid = Math.min(full, own)
  return <>
    <div aria-hidden="true" data-testid="layered-task-pill" style={{
      position:'absolute', left:0, top:0, width:52, height:full,
      borderRadius:26, background:color, pointerEvents:'none', zIndex:-2,
    }} />
    {solid > 0 && <div aria-hidden="true" data-testid="layered-task-pill-own" style={{
      position:'absolute', left:0, top:0, width:52, height:solid,
      borderRadius: solid >= full ? 26 : '26px 26px 0 0', background:color, pointerEvents:'none', zIndex:0,
    }} />}
  </>
}
// A task that starts before the one above it ends (lib/clashes.js). It says so,
// and one tap moves it to when that one ends; what it then runs into moves
// along after it. A repeating task asks first whether to move it just today
// or on every day it repeats. "Keep both" is for two things that really do
// happen at once; they are then drawn side by side.
// clash: { withTitle, until, moves:[{ id, to, name, along, task }], onFix, onKeep }
// The morning that runs into an event (lib/morningFit.js) uses the same box
// with its own words: heading, line, fixLabel, keepLabel and note. Its moves
// are for that day only, so it never asks "just today or every day".
function ClashFlag({ clash }) {
  const [asking, setAsking] = useState(false)
  const moves = clash.moves || []
  const main = moves[0] || null
  const rest = moves.slice(1)
  const repeating = clash.todayOnly ? [] : moves.filter(m => m.task?.isRecurring)
  const names = (list) => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : (list[0] || '')
  const restLine = clash.line !== undefined ? clash.line : rest.length === 1
    ? `${rest[0].name} moves to ${fmtTimeLabel(rest[0].to)} too.`
    : rest.length > 1 ? `${names(rest.map(m => m.name))} move along too.` : null
  const fix = () => { if (repeating.length) setAsking(true); else clash.onFix(moves, 'today') }
  const btn = (primary) => ({ minHeight:34, padding:'6px 12px', borderRadius:10, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:12, fontWeight:700,
    border: primary ? 'none' : '1px solid #D9B26A', background: primary ? '#9A6214' : 'transparent', color: primary ? 'white' : '#7A4E0E' })
  return (
    <div data-testid={clash.testid || 'clash'} role="group" aria-label={clash.label || 'Time overlap'} onClick={e => e.stopPropagation()}
      style={{ marginTop:9, padding:'10px 12px', borderRadius:12, background:'rgba(255,246,228,.94)', border:'1px solid #E2B45A', cursor:'default' }}>
      <div style={{ fontSize:13, fontWeight:700, color:'#6E450C', lineHeight:1.35 }}>
        {clash.heading || `Starts before ${clash.withTitle} ends at ${fmtTimeLabel(clash.until)}`}
      </div>
      {!asking && restLine && <div data-testid="clash-rest" style={{ fontSize:12, color:'#7A5A2A', marginTop:3, lineHeight:1.4 }}>{restLine}</div>}
      {!asking && !main && <div style={{ fontSize:12, color:'#7A5A2A', marginTop:3, lineHeight:1.4 }}>{clash.note || 'Both have fixed times.'}</div>}
      {asking ? (
        <>
          <div data-testid="clash-scope" style={{ fontSize:12.5, color:'#6E450C', marginTop:6, lineHeight:1.4 }}>
            {names(repeating.map(m => m.name))} {repeating.length > 1 ? 'repeat' : 'repeats'}.
          </div>
          <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginTop:8 }}>
            <button type="button" data-testid="clash-today" onClick={() => { setAsking(false); clash.onFix(moves, 'today') }} style={btn(true)}>Just today</button>
            <button type="button" data-testid="clash-every" onClick={() => { setAsking(false); clash.onFix(moves, 'every') }} style={btn(false)}>Every day it repeats</button>
            <button type="button" onClick={() => setAsking(false)} style={{ ...btn(false), border:'none' }}>Cancel</button>
          </div>
        </>
      ) : (
        <div style={{ display:'flex', flexWrap:'wrap', gap:8, marginTop:8 }}>
          {main && (
            <button type="button" data-testid="clash-fix" onClick={fix} style={btn(true)}>
              {clash.fixLabel || (main.id === clash.selfId ? `Move to ${fmtTimeLabel(main.to)}` : `Move ${main.name} to ${fmtTimeLabel(main.to)}`)}
            </button>
          )}
          <button type="button" data-testid="clash-keep" onClick={clash.onKeep} style={btn(false)}>{clash.keepLabel || 'Keep both'}</button>
        </div>
      )}
    </div>
  )
}

// A "free time" gap between two timed tasks, with a quick Add Task. Its height
// grows with the length of the gap, so the day reads at relative scale.

// A band's buttons are small circles, but each one takes a tap anywhere in a
// 44px square around it (the size a finger needs). The extra is a transparent
// margin that does not push anything else along.
const HIT = 44
const hitBox = (size) => ({ width:HIT, height:HIT, margin:-(HIT - size) / 2, flexShrink:0, border:'none', background:'none', padding:0, display:'flex', alignItems:'center', justifyContent:'center' })
const dot = (size, extra = {}) => ({ width:size, height:size, borderRadius:'50%', background:'rgba(255,255,255,.72)', display:'flex', alignItems:'center', justifyContent:'center', boxSizing:'border-box', ...extra })

// The little round icon that marks a band — a time block or a routine. Tapping
// it opens that container for editing. Other actions use the adjacent menu.
function BandIcon({ icon, color, onEdit, title = 'Edit time block', menu = null, name = '' }) {
  return (
    <button type="button" data-testid="band-icon" onClick={e=>{ e.stopPropagation(); if (onEdit) onEdit(); else bandTap(menu, name, null) }} title={title}
      aria-label={name ? `Edit ${name}` : title}
      style={{ ...hitBox(32), cursor:(onEdit || (menu && menu.length))?'pointer':'default' }}>
      <span style={dot(32)}><Icon value={icon || 'glyph:clock'} size={isPhotoIcon(icon) ? 28 : 17} color={color} /></span>
    </button>
  )
}
// A band's name. Tapping it opens the normal task editor.
function BandName({ name, menu = [], onEdit = null, done = false, size = 10, testId }) {
  const label = (name || 'Block').toUpperCase()
  const can = !!(menu.length || onEdit)
  return (
    <button type="button" data-testid={testId} title={name} onClick={can ? (e => { e.stopPropagation(); onEdit ? onEdit() : bandTap(menu, name, null) }) : undefined}
      onContextMenu={menu.length ? e => { e.preventDefault(); e.stopPropagation(); bandTap(menu, name, null) } : undefined}
      aria-label={!onEdit && menu.length ? `${name} — more actions` : name} aria-haspopup={!onEdit && menu.length ? 'menu' : undefined}
      style={{ fontSize:size, fontWeight:800, letterSpacing:size > 10 ? .7 : .9, textTransform:'uppercase', color:'#39434F', background:'none', border:'none', fontFamily:'DM Sans,sans-serif',
        padding:'12px 0', margin:'-12px 0', cursor:can?'pointer':'default', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', flex:'0 1 auto', minWidth:0, textAlign:'left',
        textDecoration:done?'line-through':'none' }}>{label}</button>
  )
}
function BandMore({ name, menu }) {
  return menu?.length > 0 ? <button type="button" aria-label={`${name} — more actions`} aria-haspopup="menu" className="band-action-dot"
    onClick={e => { e.stopPropagation(); bandTap(menu, name, null) }}>⋯</button> : null
}
// The collapse/expand chevron on the right edge of a block.
function BandChevron({ collapsed, onClick }) {
  const title = collapsed ? 'Expand time block' : 'Collapse time block'
  return (
    <button type="button" data-unfold={collapsed ? '' : undefined} onClick={e=>{ e.stopPropagation(); onClick && onClick() }} title={title} aria-label={title}
      style={{ ...hitBox(34), cursor:'pointer' }}>
      <span style={dot(34)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#39434F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: collapsed?'none':'rotate(180deg)' }}><path d="M6 9l6 6 6-6"/></svg>
      </span>
    </button>
  )
}
// A band's own actions (edit, clear from today, delete…) — a time block's or a
// routine's. Tapping the band's icon or name opens them as a sheet from the
// bottom, in Bloom's own look (no ⋯ dropdown). "Edit" comes first, so editing
// is still one tap away. Items marked `confirm` ask a second time before they
// fire, since what they remove (a whole series, a routine group) can't be
// taken back.
let openBandActions = null
function bandTap(menu, name, onEdit) {
  if (menu && menu.length && openBandActions) openBandActions(name, menu)
  else if (onEdit) onEdit()
}
function BandActionsHost() {
  const [sheet, setSheet] = useState(null)   // { name, items }
  const [armed, setArmed] = useState(null)   // index awaiting its confirm tap
  useEffect(() => {
    openBandActions = (name, items) => { setArmed(null); setSheet({ name, items }) }
    const key = (e) => { if (e.key === 'Escape') { setSheet(null); setArmed(null) } }
    document.addEventListener('keydown', key)
    return () => { openBandActions = null; document.removeEventListener('keydown', key) }
  }, [])
  if (!sheet) return null
  const close = () => { setSheet(null); setArmed(null) }
  return createPortal(
    <div className="mind-scrim" onClick={close} style={{ zIndex:650 }}>
      <div role="menu" data-testid="band-actions" onClick={e=>e.stopPropagation()} className="mind-sheet">
        <SheetHead title={sheet.name} onClose={close} />
        <div className="sheet-picks list">
          {sheet.items.map((it, i) => {
            const isArmed = armed === i
            return (
              <button key={it.label} role="menuitem" type="button"
                onClick={()=>{
                  if (it.confirm && !isArmed) { setArmed(i); return }
                  close(); it.onClick()
                }} className={isArmed ? 'sure' : undefined} data-danger={it.danger ? '' : undefined}>
                {/* Armed, the row says what it is about to do — the point of the
                    second tap is reading the consequence before committing. */}
                {isArmed ? `${it.confirm} — tap again` : it.label}
              </button>
            )
          })}
        </div>
      </div>
    </div>, document.body)
}

// A time block reads as a light "folder" for a slice of the day. Tapping the
// body opens the add sheet (a task scheduled inside the block); the icon edits
// the block; the ⋯ edits or deletes the block itself; the chevron on the right
// collapses/expands it. No checkbox — the tasks inside auto-complete on their
// own — EXCEPT for an event that only became a block because something is
// scheduled inside it: that's still an event you do, so it keeps its own
// checkbox (`onToggle` / `checked`).
function BandCheck({ checked, missed = false, color, onToggle, onMissed = null }) {
  return <TaskCheck testId="band-check" done={checked} missed={missed} color={color} size={28} onDone={onToggle} onMissed={onMissed} />
}
// A block is a big area with words on it: its mood tint is gentler than a pill's.
const BAND_VEIL = 0.5
function BlockBand({ seg, onEdit, onAdd, onCollapse, onToggle = null, checked = false, missed = false, onMissed = null, menu = [], look = null, layers = null, nowAt = null, sleepRecord = null, sleepPlanned = true }) {
  // A block is often drawn in several pieces (one per task inside it). Drips
  // hang only off its real bottom edge, never off each piece.
  const bandShape = look?.shape === 'drippy' ? (seg.roundBottom ? 'drippy' : null) : (look?.shape || null)
  const label = (seg.label || 'Block').toUpperCase()
  const sleepNote = sleepRecord && <div data-testid="sleep-band-record" style={{ margin:'0 12px 6px 100px', color:'var(--muted)', fontSize:11 }}>{sleepRecord}</div>
  const planned = sleepRecord && sleepPlanned ? 'Plan · ' : ''
  // Collapsed: one compact row standing in for the whole block + its tasks.
  if (seg.collapsed) {
    const done = onToggle ? checked : !!seg.done
    const notDone = onToggle ? missed : !!seg.missed
    return (
      <div data-folds={seg.bid} data-tint={seg.color} data-time-span="1" data-smin={seg.start} data-emin={seg.end} style={{ position:'relative', zIndex:0, minHeight:54, margin: seg.outer?.length ? 0 : '4px 0', padding: seg.outer?.length ? '4px 0' : 0, opacity: done?.7:1 }}>
        <OuterFilms tints={seg.outer} />
        <div style={{ position:'absolute', top: seg.outer?.length ? 4 : 0, bottom: seg.outer?.length ? 4 : 0, left:nestLeft(seg.outer), right:nestRight(seg.outer), background:seg.color, opacity: (seg.opacity ?? BLOCK_FILM_OPACITY) * (done ? 0.6 : 1), zIndex:-1, borderRadius:16 }} />
        <div style={{ position:'absolute', top:0, bottom:0, left:76.5, width:3, borderRadius:3, background:seg.color, opacity:.5, zIndex:-1 }} />
        {/* "Now" is somewhere in this folded block: the dot rides its row, as
            far down it as the block is through, so the time line (and the blob
            that follows it) stays here and doesn't drop to whatever comes next. */}
        {nowAt != null && seg.end > seg.start && (
          <div data-now-nodule="1" data-testid="now-in-collapsed" title="Now"
            style={{ position:'absolute', left:71.5, top:`calc(${Math.max(0, Math.min(1, (nowAt - seg.start) / (seg.end - seg.start))) * 100}% - 6.5px)`, width:13, height:13, boxSizing:'border-box', borderRadius:'50%', background:'white', border:'3px solid var(--teal)', boxShadow:'0 0 0 3px rgba(74,158,181,.16)', zIndex:1 }} />
        )}
        <div style={{ position:'relative', display:'flex', alignItems:'center', minHeight:54 }}>
          {/* Spine spacer — the block's start time isn't repeated here; its full
              window already reads inline on the band. */}
          <div style={{ width:52, flexShrink:0 }} />
          <div onClick={onCollapse} title="Expand time block"
            style={{ flex:1, minWidth:0, paddingLeft:11, paddingRight:8, display:'flex', alignItems:'center', gap:9, cursor:'pointer', minHeight:54 }}>
            <BandIcon icon={seg.icon} color={seg.color} onEdit={onEdit} menu={menu} name={seg.label} />
            <span style={{ maxWidth:'40%', minWidth:0, flexShrink:0, display:'flex' }}><BandName name={seg.label} menu={menu} onEdit={onEdit} done={done} size={12} /></span>
            {done && <span style={{ flexShrink:0, display:'inline-flex', color:'#5C8A5C' }}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>}
            {/* With a circle of its own, the dash is in the circle. */}
            {notDone && !onToggle && <span data-testid="band-missed" aria-hidden="true" style={{ flexShrink:0, width:11, height:3, borderRadius:2, background:'var(--muted)' }} />}
            <span style={{ fontSize:11, color:'var(--muted)', flexShrink:1, minWidth:0, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{done?'done · ':notDone?`${NOT_DONE_LABEL.toLowerCase()} · `:''}{planned}{rangeLabel(seg.start, seg.end)}{seg.count>0?` · ${seg.count} inside`:''}</span>
            <span style={{ marginLeft:'auto', flexShrink:0, display:'flex', alignItems:'center', gap:14 }}>
              {seg.label && <BandMore name={seg.label} menu={menu} />}
              {onToggle && <BandCheck checked={checked} missed={missed} color={seg.color} onToggle={onToggle} onMissed={onMissed} />}
              <BandChevron collapsed onClick={onCollapse} />
            </span>
          </div>
        </div>
        {sleepNote}
      </div>
    )
  }
  const dur = Math.max(0, seg.end - seg.start)
  const h = Math.max(30, Math.round(spanHeight(dur)))
  const tall = h >= 96
  return (
    <div onClick={onAdd} title="Add a task in this block" data-time-span="1" data-smin={seg.start} data-emin={seg.end}
      style={{ position:'relative', zIndex:0, minHeight:h, cursor:'pointer' }}>
      <OuterFilms tints={seg.outer} />
      <div data-band-shape={bandShape || ''} style={{ position:'absolute', top: seg.roundTop?6:0, bottom: seg.roundBottom?6:0, left:nestLeft(seg.outer), right:nestRight(seg.outer), background:seg.color, opacity:seg.opacity ?? BLOCK_FILM_OPACITY, zIndex:-1,
        borderTopLeftRadius:seg.roundTop?16:0, borderTopRightRadius:seg.roundTop?16:0, borderBottomLeftRadius:seg.roundBottom?16:0, borderBottomRightRadius:seg.roundBottom?16:0,
        ...(bandShape ? { clipPath: bandClip(bandShape), WebkitClipPath: bandClip(bandShape) } : {}) }} />
      {/* A container is a task too: it carries the mood it sat in the same way
          a pill does. Light where you were high, dark where you were low, and
          the same spiky or drippy outline when it felt unwell. */}
      {/* The timeline spine continues straight through the block as one solid
          line (the icon sits on it like a node), so the day reads unbroken —
          solid, not dashed, because a block is a real container, not empty gap. */}
      <div style={{ position:'absolute', top:0, bottom:0, left:76.5, width:3, borderRadius:3, background:seg.color, opacity:.5, zIndex:-1 }} />
      <div style={{ position:'relative', display:'flex' }}>
        {/* Spine spacer — the block's window already reads inline on the band
            (its range beside the label), so a gutter time here would be redundant. */}
        <div style={{ width:52, flexShrink:0 }} />
        {seg.label && (
          <div style={{ paddingTop:9, paddingLeft:11, paddingRight:8, flex:1, minWidth:0 }}>
          {/* One line: icon, name, window, controls. A long name is cut short
              with "…" rather than pushing the window and the controls onto
              lines of their own over the block. */}
          <div data-testid="band-head" style={{ display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
            {seg.label && <BandIcon icon={seg.icon} color={seg.color} onEdit={onEdit} menu={menu} name={seg.label} />}
            {seg.label && <BandName name={seg.label} menu={menu} onEdit={onEdit} done={!!(onToggle && checked)} />}
            {/* The block's full window, so you can read its end time without
                collapsing it. */}
            {seg.label && seg.blockStart!=null && seg.blockEnd!=null && (
              <span style={{ fontSize:11, color:'var(--muted)', whiteSpace:'nowrap', flexShrink:0 }}>{planned}{rangeLabel(seg.blockStart, seg.blockEnd)}</span>
            )}
            <span style={{ marginLeft:'auto', marginRight:nestRight(seg.outer), flexShrink:0, display:'flex', alignItems:'center', gap:14 }}>
              {seg.label && <BandMore name={seg.label} menu={menu} />}
              {onToggle && seg.label && <BandCheck checked={checked} missed={missed} color={seg.color} onToggle={onToggle} onMissed={onMissed} />}
              {onCollapse && <BandChevron collapsed={false} onClick={onCollapse} />}
            </span>
          </div>
            {sleepNote && <div style={{ marginLeft:-63 }}>{sleepNote}</div>}
            {/* What was on the phone during this block, on a line of its own. */}
            {seg.label && layers && (layers.apps.length > 0 || layers.songs > 0) && (
              <span data-testid="band-layers" style={{ paddingLeft:38, marginTop:4, display:'flex', flexWrap:'wrap', gap:5 }}>
                {layers.apps.slice(0, 3).map(a => (
                  <span key={a.app} style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:10.5, fontWeight:600, color:'#5B6670', padding:'2px 7px', borderRadius:999, background:'rgba(255,255,255,.55)' }}>
                    <AppIcon name={a.app} size={14} />{isVideoApp(a.app) ? <><InlineIcon id="play" /> </> : ''}{a.app} {a.mins >= 60 ? `${Math.floor(a.mins / 60)}h${a.mins % 60 ? ' ' + (a.mins % 60) + 'm' : ''}` : `${a.mins}m`}
                  </span>
                ))}
                {layers.songs > 0 && <span style={{ fontSize:10.5, fontWeight:600, color:'#5B6670', padding:'2px 7px', borderRadius:999, background:'rgba(255,255,255,.55)', maxWidth:'100%', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}><Cover song={layers.song} size={14} /> {layers.song?.track}{layers.songs > 1 ? ` +${layers.songs - 1}` : ''}</span>}
              </span>
            )}
          </div>
        )}
      </div>
      {/* An "add" hint so a big empty stretch of a block invites tapping to
          fill it. Short (the block's name is already in its header), and only
          where there is room for it clear of that header: in the middle of a
          stretch with no header, at the foot of a tall one that has one. */}
      {(seg.label ? h >= 140 : tall) && (
        <div data-testid="band-add-hint" style={seg.label
          ? { position:'absolute', left:52, right:12, bottom:12, textAlign:'center', pointerEvents:'none' }
          : { position:'absolute', left:52, right:12, top:'50%', transform:'translateY(-50%)', textAlign:'center', pointerEvents:'none' }}>
          <span style={{ fontSize:11, color:'#7A8794', fontWeight:600, background:'rgba(255,255,255,.5)', padding:'3px 10px', borderRadius:12 }}>+ Add a task</span>
        </div>
      )}
    </div>
  )
}

// A break between two tasks, aware of where "now" sits in it:
//  • future — hasn't started: offers the full break ("Take a X break" / "Do
//    something during this X break?").
//  • active — now is inside it: the time counts down to what's LEFT.
//  • past   — now is beyond it (or a past day): it becomes "Took a/an X break",
//    muted, no Add Task (the moment has gone by with nothing scheduled).
function GapRow({ quiet = false, mins, phase = 'future', remaining = mins, spanMins = mins, prevColor, nextColor, routineTint, routineOpacity = 0.5, outerTints = null, veilBg = null, onAdd, onLogGap = null, onStartNow = null, startLabel = '', offers = [], onOffer = null }) {
  // Proportional to real clock time, on the same scale as tasks and bands.
  // `spanMins` is the part of the break this row stands for: a running break
  // is drawn as two rows — the stretch already gone above "now", the time
  // left below it — so the now-line sits where the clock actually is.
  const h = Math.max(phase === 'elapsed' ? 6 : 18, Math.round(spanHeight(spanMins)))
  const top = prevColor || '#C9C9D3'
  const bot = nextColor || top
  // The connector reads as a bridge between the two tasks: its dashes blend
  // from the finished task's color at the top into the upcoming task's color
  // at the bottom. A vertical color gradient paints the ink; a repeating mask
  // cuts it into dashes (‑webkit‑ prefix for iOS Safari / the PWA).
  const dashMask = 'repeating-linear-gradient(black 0 5px, transparent 5px 11px)'
  const isPast   = phase === 'past'
  const isActive = phase === 'active'
  const isElapsed = phase === 'elapsed'   // the gone-by top of a running break: just the line
  // While the break is running, the shown length is the time still LEFT (so it
  // ticks down); otherwise it's the whole break.
  const shownMins = isActive ? Math.max(1, remaining) : mins
  const durLabel = fmtMins(shownMins).trim()
  // A short gap (≤ 10 min) reads as a rest — "take a X min break", minimal, no
  // pressure to fill it. Anything longer offers to put the time to use with a
  // "do something during this X break?" prompt + Add Task. A past break shows
  // as a single quiet line regardless of length.
  const isBreak = mins <= 10
  const compact = isPast || isBreak
  // While a break is actually running, offer to pull the upcoming task forward
  // and start it now instead of waiting out the rest of the gap.
  const showStart = isActive && !!onStartNow
  const logButton = onLogGap && (
    <button type="button" data-testid="gap-log" onClick={onLogGap}
      style={{ fontSize:12, padding:'7px 12px', borderRadius:18, border:'1px solid var(--border)', background:'var(--surface, white)', color:'var(--teal)', fontWeight:700, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
      {isPast ? 'Log what happened' : 'Log time so far'}
    </button>
  )
  const loggableDuration = onLogGap
    ? <button type="button" onClick={onLogGap} aria-label={isActive ? `${durLabel} left. Log time so far` : `${durLabel} break. Log time so far`}
        style={{ border:'none', background:'none', padding:'6px 2px', margin:'-6px -2px', font:'inherit', fontWeight:700, color:'var(--teal)', textDecoration:'underline', cursor:'pointer' }}>{durLabel}</button>
    : <b style={{ color:'var(--teal)' }}>{durLabel}</b>
  const startBtn = (label) => (
    <button onClick={onStartNow}
      title={startLabel ? `Start “${startLabel}” now` : 'Start the next task now'}
      style={{ display:'inline-flex', alignItems:'center', gap:5, minWidth:0, maxWidth:'100%', fontSize:12, padding:'6px 14px', borderRadius:18, border:'none', background:'var(--teal)', color:'var(--on-accent, #fff)', fontWeight:700, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
      <span style={{ display:'flex', flexShrink:0 }}><Icon value="glyph:play" size={12} color="var(--on-accent, #fff)" /></span>
      <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{label}</span>
    </button>
  )
  return (
    <div className="today-gap" style={{ position:'relative', zIndex:0, display:'flex', gap:0, alignItems: compact?'center':'flex-start', opacity: (isPast || isElapsed)?0.6:1 }}>
      {/* Continue a routine's film through the gap between two same-routine
          tasks, square-edged so it butts flush against the pills above/below. */}
      <OuterFilms tints={outerTints} />
      {routineTint && (
        <div style={{ position:'absolute', top:0, bottom:0, left:nestLeft(outerTints), right:nestRight(outerTints), background:routineTint, opacity:routineOpacity, zIndex:-1 }} />
      )}
      {routineTint && veilBg && (
        <div aria-hidden="true" style={{ position:'absolute', top:0, bottom:0, left:nestLeft(outerTints), right:nestRight(outerTints), background:veilBg, pointerEvents:'none', zIndex:-1 }} />
      )}
      <div style={{ width:52, flexShrink:0 }} />
      <div style={{ width:52, flexShrink:0, display:'flex', justifyContent:'center' }}>
        <div style={{ width:3, minHeight:h, borderRadius:3, background:`linear-gradient(to bottom, ${top}, ${bot})`, WebkitMask:dashMask, mask:dashMask }} />
      </div>
      {isElapsed ? null : isPast ? (
        <div style={{ flex:1, minWidth:0, display:'flex', flexWrap:'wrap', gap:4, alignItems:'center' }}>
        {/* A gone-by break can be claimed after the fact: tap its length and
           say what that time actually was (a bus ride, a call). It opens the
           add sheet on that stretch, with your premade tasks, and saves it as
           done. Logging a feeling stays a separate action. */}
        <div data-testid="past-gap" style={{ minWidth:0, paddingLeft:10, display:'flex', alignItems:'center', gap:7 }}>
          <span style={{ display:'flex', flexShrink:0 }}><Icon value="glyph:clock" size={15} color="#9AA6B2" /></span>
          <span style={{ fontSize:12.5, color:'var(--muted)', whiteSpace:'nowrap' }}>Took {artForMins(mins)} {onLogGap
            ? <button type="button" data-testid="past-gap-fill" onClick={onLogGap} aria-label={`Say what this ${durLabel} was`}
                style={{ border:'none', background:'none', padding:'6px 2px', margin:'-6px -2px', font:'inherit', fontWeight:700, color:'inherit', cursor:'pointer' }}>{durLabel}</button>
            : <b>{durLabel}</b>} break</span>
        </div>
        {logButton}
        </div>
      ) : compact ? (
        <div style={{ flex:1, minWidth:0, paddingLeft:10, display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
          <span style={{ display:'flex', alignItems:'center', gap:7 }}>
            <span style={{ display:'flex', flexShrink:0 }}><Icon value="glyph:clock" size={15} color="#9AA6B2" /></span>
            <span style={{ fontSize:12.5, color:'var(--muted)', whiteSpace:'nowrap' }}>
              {isActive
                ? <>{loggableDuration} left in your break</>
                : <>Take {artForMins(mins)} {loggableDuration} break</>}
            </span>
          </span>
          {showStart && startBtn('Start now')}
          {logButton}
        </div>
      ) : (
        <div style={{ flex:1, minWidth:0, paddingLeft:8, paddingTop:4 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:9 }}>
            <span style={{ display:'flex', flexShrink:0 }}><Icon value="glyph:clock" size={16} color="#9AA6B2" /></span>
            <span style={{ fontSize:13, color:'var(--muted)' }}>
              {isActive
                ? (quiet ? <>{loggableDuration} until the next task</> : <>{loggableDuration} left — start early or fill it?</>)
                : <>Do something during this {loggableDuration} break?</>}
            </span>
          </div>
          <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
            {logButton}
            {showStart && startBtn(startLabel ? `Start “${startLabel}” now` : 'Start now')}
            <button onClick={onAdd}
              style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:12, padding:'6px 14px', borderRadius:18, border:'none', background:'#E7F3F6', color:'var(--teal)', fontWeight:600, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
              <span style={{ fontSize:14, lineHeight:1 }}>＋</span> Add Task
            </button>
            {/* To-dos waiting on this day with no time (said to "Hey Bloom",
                or added without one): tap to do it in this free stretch. */}
            {onOffer && offers.map(t => (
              <button key={t.id} data-testid="gap-offer" onClick={() => onOffer(t)}
                style={{ display:'inline-flex', alignItems:'center', gap:5, maxWidth:'100%', fontSize:12, padding:'6px 14px', borderRadius:18, border:'1px dashed var(--teal)', background:'transparent', color:'var(--teal)', fontWeight:600, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{t.title || t.text}{isActive ? ' now?' : ' here?'}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// A summary row that stands in for a routine's finished tasks — the morning
// ones collapse into "First thing in the morning", the evening ones into "Last
// of the evening". Tap to expand the individual done tasks (to uncheck one).
function collapseLabelFor(routine) {
  const n = (routine?.name || '').toLowerCase()
  if (n.includes('morning')) return 'First thing in the morning'
  if (n.includes('night') || n.includes('evening')) return 'Last of the evening'
  return `${routine?.name || 'Routine'} — done`
}
// A routine's stand-in glyph — the sun for a morning one, the moon for a night
// one. Shared by the band header and the done-routine summary row so a routine
// looks the same wherever it shows up.
function routineGlyph(routine) {
  const n = (routine?.name || '').toLowerCase()
  return (n.includes('night') || n.includes('evening')) ? 'glyph:moon' : 'glyph:sun'
}
function RoutineCollapseRow({ onEdit, routine, count, expanded, onToggle, menu = [] }) {
  const tint = routine?.tint || '#EDE7F0'
  return (
    <div data-folds={routine?.id} data-tint={tint} style={{ position:'relative', zIndex:0, display:'flex', gap:0, minHeight:52, opacity:.85 }}>
      <div style={{ position:'absolute', top:6, bottom:6, left:44, right:0, background:tint, opacity:.4, borderRadius:16, zIndex:-1 }} />
      <div style={{ width:52, flexShrink:0 }} />
      <div style={{ width:52, flexShrink:0, display:'flex', justifyContent:'center', alignItems:'center' }}>
        {/* The routine's icon opens its actions (the same sheet a band's icon
            opens); the row beside it expands and collapses. */}
        <button type="button" onClick={e=>{ e.stopPropagation(); bandTap(menu, routine?.name, null) }}
          aria-label={menu.length ? `${routine?.name || 'Routine'} — more actions` : undefined} aria-haspopup={menu.length ? 'menu' : undefined}
          disabled={!menu.length}
          style={{ width:34, height:34, borderRadius:'50%', background:tint, display:'flex', alignItems:'center', justifyContent:'center', border:'none', padding:0, cursor: menu.length ? 'pointer' : 'default' }}>
          <Icon value={routineGlyph(routine)} size={17} color="#5A5560" />
        </button>
      </div>
      <div style={{ flex:1, minWidth:0, display:'flex', alignItems:'center', gap:8, padding:'10px 10px' }}>
        <button data-unfold={!onEdit && !expanded ? '' : undefined} onClick={onEdit || onToggle}
          style={{ flex:1, minWidth:0, textAlign:'left', border:'none', background:'transparent', cursor:'pointer', padding:0, display:'flex', alignItems:'center', gap:8, fontFamily:'DM Sans,sans-serif' }}>
          <span style={{ fontSize:14.5, fontWeight:700, color:'var(--text)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{collapseLabelFor(routine)}</span>
          <span style={{ fontSize:12, color:'var(--muted)', flexShrink:0 }}>{count} done</span>
          {!onEdit && <span style={{ marginLeft:'auto', fontSize:11, color:'var(--muted)', transform:expanded?'rotate(180deg)':'none', transition:'transform .2s', flexShrink:0 }}>▾</span>}
        </button>
        {onEdit && <BandChevron collapsed={!expanded} onClick={onToggle} />}
      </div>
    </div>
  )
}

// The header a routine's band wears on the timeline: its glyph, its name, and
// the ⋯ that edits or deletes the routine itself. It sits directly above the
// routine's first task and carries the same film, so the two read as one band —
// the routine's answer to a time block's head segment. Without it a routine was
// only ever a nameless wash of color you couldn't act on from the day view.
function RoutineBandHead({ routine, onEdit, menu = [], film = true }) {
  const tint = routine?.tint || '#EDE7F0'
  return (
    <div style={{ position:'relative', minHeight:34 }}>
      {/* No film of its own when the routine sits inside a time block — that
          block's wash is already behind this row, and a second one would read
          as a different container. */}
      {film && <div style={{ position:'absolute', top:6, bottom:0, left:44, right:0, background:tint, opacity:.5, zIndex:-1, borderTopLeftRadius:16, borderTopRightRadius:16 }} />}
      <div style={{ position:'relative', display:'flex' }}>
        <div style={{ width:52, flexShrink:0 }} />
        <div style={{ paddingTop:9, paddingBottom:2, paddingLeft:11, paddingRight:8, flex:1, minWidth:0, display:'flex', alignItems:'center', gap:8 }}>
          <BandIcon icon={routineGlyph(routine)} color="#5A5560" onEdit={onEdit} title="Edit routine" menu={menu} name={routine?.name} />
          <BandName name={routine?.name} menu={menu} onEdit={onEdit} />
          <BandMore name={routine?.name} menu={menu} />
        </div>
      </div>
    </div>
  )
}

// Rename a routine, change the film color it washes behind its tasks, or delete
// the group — right from Today, without a trip to the Recurring tab. Deleting
// only removes the grouping; the tasks filed under it stay where they are.
// When it's on the day being viewed, its start time is here too: change it and
// everything in the routine that day (and its block) moves along, keeping the
// spacing between them.
function RoutineEditor({ routine, taskCount = 0, startMins = null, onMoveStart = null, onSave, onDelete, onClose }) {
  const [name, setName] = useState(routine?.name || '')
  const [tint, setTint] = useState(routine?.tint || '#D9C7EE')
  const [confirm, setConfirm] = useState(false)
  const startHHMM = startMins != null ? minsToHHMM(startMins) : ''
  const [start, setStart] = useState(startHHMM)
  const save = () => {
    onSave({ name: name.trim() || routine?.name || 'Routine', tint })
    if (onMoveStart && start && start !== startHHMM) onMoveStart(hhmmToMins(start))
    onClose()
  }
  return (
    <div className="mind-scrim" onClick={onClose} style={{zIndex:610}}>
      <div className="mind-sheet" role="dialog" aria-label="Edit routine" onClick={e=>e.stopPropagation()}>
        <SheetHead title="Edit routine" onClose={onClose} />
        <div className="mind-sub" style={{marginBottom:12}}>Its name, and the film it washes behind its tasks — everywhere this routine appears.</div>
        <input value={name} onChange={e=>setName(e.target.value)} placeholder="Routine name" aria-label="Routine name"
          style={{width:'100%',fontSize:14,padding:'10px 12px',borderRadius:10,border:'1px solid var(--border)',fontFamily:'DM Sans,sans-serif',outline:'none',boxSizing:'border-box',marginBottom:8}} />
        <ColorSwatchRow value={tint} onChange={setTint} size={26} />
        {onMoveStart && startMins != null && (
          <div style={{marginTop:12}} data-testid="routine-start">
            <div style={{fontSize:12,fontWeight:600,color:'var(--text)',marginBottom:5}}>Starts today at</div>
            <TimeField value={start} onChange={setStart}
              style={{width:'100%',fontSize:14,padding:'10px 12px',borderRadius:10,border:'1px solid var(--border)',fontFamily:'DM Sans,sans-serif',outline:'none',boxSizing:'border-box'}} />
            <div style={{fontSize:11.5,color:'var(--muted)',marginTop:5}}>Everything in it today moves along, keeping its spacing. Sleep keeps its own time.</div>
          </div>
        )}
        <button type="button" className="rail-log" onClick={save}>Save</button>
        {onDelete && (
          <div>
            {confirm ? (
              <>
                <div className="mind-sub" style={{marginTop:14}}>Delete “{routine?.name}”? Its {taskCount} task{taskCount===1?'':'s'} stay — they just lose this routine.</div>
                <div className="sheet-picks">
                  <button type="button" className="yes" onClick={()=>{ onDelete(); onClose() }}>Delete routine</button>
                  <button type="button" onClick={()=>setConfirm(false)}>Keep it</button>
                </div>
              </>
            ) : (
              <div className="mind-links"><button type="button" className="mind-link" onClick={()=>setConfirm(true)}>Delete routine</button></div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// A task's name on its row. It is a button so the task can be opened from the
// keyboard; the tap itself is handled by the row around it.
function TaskName({ style, children }) {
  return <button type="button" style={{ flex:1, minWidth:0, padding:0, border:'none', background:'none', font:'inherit', textAlign:'left', cursor:'inherit', ...style }}>{children}</button>
}

// Unscheduled ("anytime") tasks — a day but no set time. Rendered as a compact
// standalone list rather than on the timeline spine, since they have no place
// on the clock. Sits at the top of the day on mobile and beside it on desktop.
// `behind`: the finished ones, just the rows, behind the coin jar at the bottom.
function AnytimeCard({ dateKey, componentTargets = null, chooseComponent = null, tasks, categories, isDoneOf, isMissed = null, onMissed = null, onToggle, onOpen, onTomorrow = null, spotlight = null, behind = false, onTaskRow = null }) {
  if (!tasks.length) return null
  return (
    <div data-testid={behind ? 'anytime-behind' : 'anytime-card'} style={behind ? undefined : { background:'linear-gradient(180deg, rgba(255,255,255,.9), rgba(255,255,255,.72))', border:'1px solid var(--border)', borderRadius:14, padding:'12px 14px', marginBottom:16 }}>
      {!behind && <div style={{ display:'flex', alignItems:'center', gap:7, marginBottom:11 }}>
        <Icon value="glyph:list" size={15} color="#9AA6B2" />
        <span style={{ fontSize:10, fontWeight:800, letterSpacing:1.2, textTransform:'uppercase', color:'var(--muted)' }}>Anytime</span>
        <span style={{ fontSize:11, color:'var(--muted)', marginLeft:'auto', fontWeight:600 }}>{tasks.length}</span>
      </div>}
      <div style={{ display:'flex', flexDirection:'column' }}>
        {tasks.map(task => {
          const catFound = (categories || []).find(x => x.id === task.tag)
          const color    = task.color || catFound?.color || TAG_COLORS[task.tag] || '#9CA3AF'
          const catIcon  = catFound?.icon || ''
          const title    = task.title || stripTimePrefix(task.label)
          const shownIcon = shownIconFor(title, task.icon, catIcon, photoOfDay(task, dateKey, lifelogSnapshot().dayNotes))
          const isDone   = isDoneOf(task)
          const choose = componentTargets?.has(task.id)
          return (
            <div key={task.id} onClick={()=>onOpen&&onOpen(task)}
              data-task-row={task.id} data-name={title} className={choose ? 'component-target' : spotlight===task.id ? 'task-spotlight' : undefined}
              style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:10, minHeight:44, cursor:onOpen?'pointer':'default', opacity:isDone?.5:1, transition:'opacity .3s' }}>
              <div className={choose ? 'pick-ico' : undefined} style={{ '--ico':color, width:34, height:34, borderRadius:'50%', flexShrink:0, background:color, display:'flex', alignItems:'center', justifyContent:'center' }}>
                {shownIcon
                  ? <Icon value={shownIcon} size={isPhotoIcon(shownIcon) ? 30 : 17} color={iconColorOn(color)} />
                  : <span style={{ color:iconColorOn(color), fontWeight:700, fontSize:15 }}>{(title || '?').charAt(0).toUpperCase()}</span>}
              </div>
              <TaskName style={{ fontSize:14, fontWeight:600, color:isDone?'var(--muted)':'var(--text)', textDecoration:isDone?'line-through':'none', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{title}</TaskName>
              {isMissed?.(task) && <span data-testid="not-done-chip" className="not-done-chip" style={{ flexShrink:0 }}>{NOT_DONE_LABEL}</span>}
              {choose && <button type="button" className="component-pulse component-hit" aria-label={`Add ${title}`} onClick={e=>{ e.stopPropagation(); chooseComponent(task.id) }} />}
              {!isDone && !isMissed?.(task) && onTomorrow && task.isCommitment && (
                <button type="button" data-testid="anytime-tomorrow" aria-label={`Move ${title} to tomorrow`} onClick={e=>{ e.stopPropagation(); onTomorrow(task) }}
                  style={{ fontSize:11, fontWeight:700, padding:'5px 9px', minHeight:28, borderRadius:999, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', flexShrink:0 }}>Tomorrow</button>
              )}
              <TaskCheck testId="anytime-check" name={title} done={isDone} missed={isMissed?.(task)} color={color} size={22}
                onDone={next=>onToggle(task, next)} onMissed={onMissed ? on=>onMissed(task, on) : null} />
              {onTaskRow?.(task)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Time on a running timer: "31:05", or "1:23:02" past an hour.
const fmtRun = ms => {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`
}
// Count in the task's own timeline row, without re-rendering the rest of the day.
function OpenEndedTimerLine({ task, breaks = null, onEnd, busy }) {
  const start = task.openEndedTimer.startAt
  const [clock, setClock] = useState(Date.now)
  useEffect(() => {
    let next
    const tick = () => {
      const now = Date.now()
      setClock(now)
      next = setTimeout(tick, start > now ? Math.min(start - now, 3600000) : 1000)
    }
    const awaken = () => { clearTimeout(next); tick() }
    tick()
    document.addEventListener('visibilitychange', awaken)
    return () => { clearTimeout(next); document.removeEventListener('visibilitychange', awaken) }
  }, [start])
  if (clock < start) return null
  return (
    <section data-testid="open-ended-timer" aria-label={`Running timer: ${task.text}`}
      style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:7, margin:'5px 0 1px' }}>
      <span style={{ color:'var(--teal)', fontSize:12, fontWeight:700, fontVariantNumeric:'tabular-nums' }}>{breaks?.pausedAt ? 'Paused' : 'Running'} · {fmtRun(openTimerMs(start, breaks || {}, clock))}</span>
      <button type="button" disabled={busy} onClick={event=>{ event.stopPropagation(); onEnd() }}
        style={{ minHeight:44, flexShrink:0, padding:'0 12px', border:0, borderRadius:9, color:'white', background:'var(--teal)', fontWeight:700 }}>
        {busy ? 'Saving…' : 'End now'}
      </button>
    </section>
  )
}

function TimelineBlock({ focusRun = null, underLayer = false, stepMins = null, plannedMins = {}, onPlanMinutes = null, doneStepMs = {}, focusChecklist = [], nowStep = null, subStepsMap = {}, onSubStep = null, asksDays = false, splitOffer = null, onSplit = null, onKeepTogether = null, onAddNested = null, onRemoveNested = null, onRemoveStep = null, onOwnStep = null, onRenameStep = null, onRenameNested = null, onDragTo = null, shownMins = null, sameTimeAs = null, clash = null, look = null, layers = null, companions = [], onCompanion = null, onOpenCompanion = null, onToggleCompanion = null, companionMissed = null, companionHeld = null, onMissedCompanion = null, onMissed = null, marks = null, companionDone = null, task, categories, status, now, held = false, prevColor, nextColor, routineTint, tintOpacity = 0.5, outerTints = null, filmTop = true, filmBottom = true, bandLabel = null, bandWindow = null, onBandLabel = null, onBandCollapse = null, bandMenu = [], isDone, elapsed, dateKey, pauseData = null, offerStartNow = false, showNow = false, usualMins = null, onUseDuration = null, onToggle, onShiftToNow, onOpen, onFocus, onToggleSub, onEndOpenTimer, openTimerBusy, notDone = null, on = null }) {
  // A checklist is open until its task is done, then folds up. The 2/2 opens it again.
  const [subOpen, setSubOpen] = useState(!isDone)
  // A step being renamed from its ⋯ (NestedStepControls.jsx): its id, or 'step/inside'.
  const [naming, setNaming] = useState(null)
  useEffect(() => { setSubOpen(!isDone) }, [isDone])
  const catFound = (categories || []).find(x => x.id === task.tag)
  const catColor = catFound?.color || TAG_COLORS[task.tag] || '#9CA3AF'
  const color    = task.color || catColor
  const catLabel = catFound?.label || (task.tag || '')
  const catIcon  = catFound?.icon || ''
  const timeMins = task._mins ?? parseTimeMins(task.label)
  const title    = task.title || stripTimePrefix(task.label)
  // The task's own icon wins, then its category's, then one auto-suggested from
  // the title, then (last resort) a letter — so a pill is almost never a bare
  // letter the way Structured always shows a glyph.
  // A photo it has for the day comes before one Bloom suggested.
  const shownIcon = shownIconFor(title, task.icon, catIcon, photoOfDay(task, dateKey, lifelogSnapshot().dayNotes))

  // A step's box (lib/stepMarks.js).
  const stepTaps = (step, path, up) => ({ done: !!step.done, name: step.text, ...marks?.of(path, !!step.done, up), onMissed: marks ? on => marks.set(path, step.text, on) : null })
  const openTimerPending = !!task.openEndedTimer && task.openEndedTimer.endAt == null
  const isCurrent = status==='current' && !isDone
  const isOverdue = status==='overdue' && !isDone

  // Time range + duration (Structured-style: "7:50 – 8:11 AM (21 min)").
  let timeLine = ''
  if (task.openEndedTimer?.endAt != null) {
    const { startAt, endAt } = task.openEndedTimer
    const label = stamp => new Date(stamp).toLocaleTimeString([], { hour:'numeric', minute:'2-digit' })
    const nextDay = new Date(startAt).toDateString() !== new Date(endAt).toDateString()
    timeLine = `${label(startAt)} – ${label(endAt)}${nextDay ? ' (next day)' : ''} · ${fmtRun(endAt - startAt)} elapsed`
  } else if (task._time && task._dur) {
    const s = hhmmToMins(task._time)
    timeLine = `${rangeLabel(s, s + task._dur)} ${durParen(task._dur)}`
  } else if (timeMins !== null) {
    timeLine = fmtTimeLabel(timeMins)
  }
  // Finished with pauses in it (Focus): how much of that was work.
  if (isDone && focusRun && task._time && timeLine) {
    const t = task.openEndedTimer, s = t?.endAt != null ? t.startAt : new Date(`${dateKey}T00:00:00`).getTime() + hhmmToMins(task._time) * 60000, e = t?.endAt ?? s + (task._dur || 0) * 60000
    if (breakMins(focusRun, s, e) >= 1) timeLine += ` · ${durParen(workedMins(focusRun, s, e)).slice(1, -1)} worked`
  }

  // Block + pill height scale with the task's duration, so longer tasks visibly
  // take more of the day. The colored shape is a stadium: a circle for short
  // tasks (clamped to a legible minimum), a tall pill for long ones
  // (Structured-style). The icon sits centered. Tasks with no duration render
  // as the minimum circle.
  // Same proportional scale as gaps and time-block bands. A legible minimum
  // (52px) keeps a very short task's icon + title readable; above that the pill
  // grows with real duration so an hour visibly outweighs ten minutes.
  // Keep the occupied layout slot and the shape separate. The latter keeps
  // the full original duration, while the icon stays clear of the next icon.
  const cut = shownMins != null && task._dur > shownMins
  const spanDur = cut ? shownMins : task._dur
  const durH = spanDur && !sameTimeAs ? spanHeight(spanDur) : 0
  const pillH = durationPillHeight(spanDur)
  const pillIconColor = openTimerPending ? color : iconColorOn(color)
  const blockMinH = cut || spanDur ? Math.max(84, Math.round(durH + 28)) : undefined

  // How far "now" sits into this task's pill (0–1), for the current task's
  // now-line + time label. Null unless this task is the one in progress.
  // (`isCurrent` is only ever true on the day being viewed as today, so no
  // separate isToday check is needed here — and it isn't in scope.)
  // Only one task carries it (`showNow`): two tasks that overlap are both
  // in progress, and each drawing its own "now" put the time in two places.
  const nowFrac = (showNow && isCurrent && spanDur && timeMins !== null)
    ? Math.max(0, Math.min(1, (now - timeMins) / spanDur)) : null

  // Tap the pill to open the task; press and hold it, then drag, to give it a
  // new time (lib/holdDrag.js). While dragging, the row follows the finger and
  // says the time it will land on.
  const rowRef = useRef(null), pillRef = useRef(null)
  // A pill that runs on behind the next row keeps its full color down to where
  // that row starts: this row's height.
  const [rowH, setRowH] = useState(null)
  useLayoutEffect(() => {
    if (!cut) return
    const el = rowRef.current
    if (!el) return
    const measure = () => setRowH(el.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [cut])
  const dragFrom = useRef(null)   // { top, anchors } measured when the hold counts
  const [drag, setDrag] = useState(null)   // { dy, mins }
  const landAt = (dy) => {
    const f = dragFrom.current
    const m = f ? minsAtY(f.anchors, f.top + dy, PX_PER_MIN) : null
    return m == null ? null : snapMins(m)
  }
  useHoldDrag(pillRef, {
    enabled: !!(onOpen || (onDragTo && timeMins != null)),
    onTap: () => onOpen && onOpen(),
    onMove: ({ dy }) => {
      if (!onDragTo || timeMins == null) return
      if (!dragFrom.current) {
        // Where the other pills and blocks start and end, on the page, read
        // once: they don't move while this one is being dragged.
        const row = rowRef.current, sy = window.scrollY
        const anchors = []
        document.querySelectorAll('[data-task-span], [data-time-span]').forEach(el => {
          if (row && row.contains(el)) return
          const r = el.getBoundingClientRect(), sm = el.dataset.smin, em = el.dataset.emin
          if (sm !== '' && sm != null) anchors.push({ y: r.top + sy, min: Number(sm) })
          if (em !== '' && em != null) anchors.push({ y: r.bottom + sy, min: Number(em) })
        })
        const top = pillRef.current.getBoundingClientRect().top + sy
        anchors.push({ y: top, min: timeMins })
        dragFrom.current = { top, anchors }
      }
      setDrag({ dy, mins: landAt(dy) })
    },
    onDrop: (end) => {
      const mins = end ? landAt(end.dy) : null
      dragFrom.current = null
      setDrag(null)
      if (mins != null && mins !== timeMins && onDragTo) onDragTo(mins)
    },
  })

  return (
    <div ref={rowRef} data-task-body="1" data-tint={color} data-dragging={drag ? '1' : undefined} style={{ position:'relative', zIndex:drag ? 30 : 0, display:'flex', gap:0, minHeight:blockMinH, opacity:isDone ? DONE_OPACITY : 1, transition:drag ? 'none' : 'opacity .3s',
      ...(drag ? { transform:`translateY(${drag.dy}px)`, filter:'drop-shadow(0 8px 18px rgba(20,40,60,.22))' } : {}) }}>
      {drag && drag.mins != null && (
        <span data-testid="drag-time" style={{ position:'absolute', top:-14, left:52, zIndex:2, fontSize:12, fontWeight:700, color:'white', background:'var(--forest, #2F4A3A)', padding:'3px 9px', borderRadius:10, whiteSpace:'nowrap', pointerEvents:'none' }}>
          {fmtTimeLabel(drag.mins)}{task._dur ? ` – ${fmtTimeLabel((drag.mins + task._dur) % 1440)}` : ''}
        </span>
      )}
      {/* Routine film — a soft wash of the routine's color behind the whole row
          (pink morning / blue night by default). zIndex:-1 keeps it under the
          pill + text; the block's zIndex:0 pins it to this row. When the
          neighbour shares the routine, the film runs to that edge (no inset +
          square corner) so consecutive tasks read as one continuous band. */}
      <OuterFilms tints={outerTints} />
      {routineTint && (
        <div style={{ position:'absolute', top:filmTop?6:0, bottom:filmBottom?6:0, left:nestLeft(outerTints), right:nestRight(outerTints), background:routineTint, opacity:tintOpacity,
          borderTopLeftRadius:filmTop?16:0, borderTopRightRadius:filmTop?16:0, borderBottomLeftRadius:filmBottom?16:0, borderBottomRightRadius:filmBottom?16:0, zIndex:-1 }} />
      )}
      {/* Time-block (container) label, shown once at the top of its band: the
          block's name (tap for its actions) and a collapse chevron. No round
          icon here: this label shares the row with the task's own pill, and the
          icon landed on top of it as a blank white disc. The label starts past
          the pill, in line with the task's text. No checkbox — the tasks inside
          auto-complete on their own. */}
      {routineTint && bandLabel && (
        <div style={{ position:'absolute', top:9, left:114, right:8, zIndex:1, minHeight:30, display:'flex', alignItems:'center', gap:7 }}>
          <BandName testId="band-label" name={bandLabel} menu={bandMenu} onEdit={onBandLabel} />
          <BandMore name={bandLabel} menu={bandMenu} />
          {/* The block's window, as the band shows it when it has room of its
              own; a block filled with its parts shows it here. */}
          {bandWindow && <span data-testid="band-window" style={{ fontSize:11, color:'var(--muted)', whiteSpace:'nowrap', flexShrink:0 }}>{bandWindow}</span>}
          <span style={{ marginLeft:'auto', flexShrink:0, display:'flex', alignItems:'center', gap:6 }}>
            {onBandCollapse && <BandChevron collapsed={false} onClick={onBandCollapse} />}
          </span>
        </div>
      )}
      {/* Spacer keeping the spine aligned with gaps + the now-marker. The task's
          time isn't repeated here — the card already shows the full range, so a
          gutter label would just be redundant. */}
      <div style={{ width:52, flexShrink:0 }} />
      {/* Colored duration pill + progress spine. The spine reads as a progress
          bar: segments you've worked through are solid in the task's color,
          upcoming segments stay light gray. */}
      <div style={{ width:52, flexShrink:0, display:'flex', flexDirection:'column', alignItems:'center' }}>
        {/* The lines between pills are left out where an earlier pill is
            layered behind, so nothing is drawn on top of it. */}
        <div style={{ width:3, height:14, borderRadius:3, background: underLayer ? 'transparent' : prevColor ? `linear-gradient(to bottom, ${prevColor}, ${color})` : color }} />
        <div data-task-span="1" className="task-ico" ref={pillRef} data-testid={openTimerPending ? 'open-timer-marker' : 'task-pill'}
          title={onDragTo ? 'Tap to open · hold and drag to move' : undefined}
          data-smin={timeMins != null ? timeMins : ''}
          data-emin={(timeMins != null && spanDur) ? timeMins + spanDur : ''}
          data-shape={look?.shape || ''}
          style={{ '--ico':color, position:'relative', overflow:cut ? 'visible' : 'hidden', width:openTimerPending ? 36 : 52, height:openTimerPending ? 36 : pillH, borderRadius:26, flexShrink:0, background:openTimerPending || cut ? 'transparent' : color, border:openTimerPending ? `2px solid ${color}` : 'none', display:'flex', alignItems:'center', justifyContent:'center',
          cursor: onDragTo ? (drag ? 'grabbing' : 'grab') : (onOpen ? 'pointer' : 'default'), userSelect:'none', WebkitUserSelect:'none', WebkitTouchCallout:'none',
          boxShadow:isCurrent && !look?.shape ?`0 0 0 4px ${color}33`:'none',
          // The mood it sat in decides its outline: a high that felt unwell is
          // spiky, a low that felt unwell drips (lib/dayLayers.js).
          ...(!openTimerPending && !cut && look?.shape ? { clipPath: `path('${pillPath(look.shape, 52, pillH)}')`, WebkitClipPath: `path('${pillPath(look.shape, 52, pillH)}')`, borderRadius: look.shape === 'spiky' ? 0 : 26 } : {}) }}>
          {cut && <LayeredPill mins={task._dur} color={color} solidPx={rowH ?? pillH} overlapMins={task._dur - shownMins} />}
          {/* …and its light: pale where you were high, dark where you were
              low, sliding from one to the other down the task. */}
          {/* Progress shade — lighter fill(s) marking how far along the task is:
              elapsed time while it's happening (and/or the share of subtasks
              checked off). When the task has been paused in Focus mode, the time
              it was paused stays UNSHADED, so the pill ends up as bands of
              worked time separated by gaps for each break. */}
          {(() => {
            const seg = isDone || cut ? null : taskSegments({ date: dateKey, time: task._time, durationMins: task._dur, subDone: task.subDone, subCount: task.subCount, startedAt: task.startedAt, pauses: pauseData?.pauses, pausedAt: pauseData?.pausedAt })
            const shade = iconColorOn(color) === '#FFFFFF' ? 'rgba(255,255,255,.34)' : 'rgba(0,0,0,.16)'
            // Fill from the top so the elapsed portion (and its lower edge)
            // tracks downward as the day advances — matching the now-line.
            return seg && seg.show ? seg.segments.map((s, i) => (
              <div key={i} style={{ position:'absolute', left:0, right:0, top:`${s.top * 100}%`, height:`${s.height * 100}%`, background:shade, transition:'top .5s ease, height .5s ease' }} />
            )) : null
          })()}
          <span style={{ position:'relative', display:'flex', alignSelf:cut ? 'flex-start' : undefined, marginTop:cut ? 10 : undefined, visibility:cut && shownMins === 0 ? 'hidden' : undefined }}>
            {shownIcon
              ? <Icon value={shownIcon} size={isPhotoIcon(shownIcon) ? (openTimerPending ? 30 : 44) : openTimerPending ? 17 : 24} color={pillIconColor} />
              : <span style={{ color:pillIconColor, fontWeight:700, fontSize:20 }}>{(title || '?').charAt(0).toUpperCase()}</span>}
          </span>
        </div>
        <div style={{ width:3, flex:1, minHeight:14, borderRadius:3, background: cut ? 'transparent' : nextColor ? `linear-gradient(to bottom, ${color}, ${nextColor})` : color }} />
      </div>
      {/* Card. When this row is also carrying its band's header (the block's
          name + its ⋯, laid over the top of the row), the card starts below it
          instead of underneath it. */}
      <div style={{ flex:1, minWidth:0, paddingTop:(routineTint && bandLabel) ? 36 : 8, paddingBottom:12, paddingLeft:10 }}>
        <div onClick={()=>onOpen&&onOpen()} style={{ cursor:onOpen?'pointer':'default', minHeight:44 }}>
          {timeLine && (
            <div style={{ fontSize:12, color:isCurrent?'var(--teal)':'var(--muted)', fontWeight:600, marginBottom:2, display:'flex', alignItems:'center', gap:6 }}>
              {timeLine}
              {nowFrac !== null && <span data-testid="now-in-task" style={{ fontWeight:800, whiteSpace:'nowrap' }}>· now {fmtTimeLabel(now)}</span>}
              {task.isRecurring && <Icon value="glyph:repeat" size={12} color={isCurrent?'var(--teal)':'#9AA6B2'} />}
              {isOverdue && !notDone && <span style={{ fontSize:10, color:'#EF4444', fontWeight:700 }}>OVERDUE</span>}
              {notDone && <span data-testid="not-done-chip" data-kind={notDone} className="not-done-chip">{notDoneLabel(notDone)}</span>}
              {isFixed(task) && <span data-testid="fixed-chip" title="Fixed time: stays put when you shift your day" style={{ fontSize:10, color:'#7A6A8E', fontWeight:700, letterSpacing:.3, textTransform:'uppercase', whiteSpace:'nowrap' }}><InlineIcon id="pushpin" /> fixed</span>}
              {clash && clash.kept && (
                <button type="button" data-testid="clash-kept" title="Show the overlap again"
                  onClick={e => { e.stopPropagation(); clash.onUnkeep() }}
                  style={{ fontSize:10, color:'#7A6A8E', fontWeight:700, letterSpacing:.3, textTransform:'uppercase', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', minWidth:0, border:'none', background:'none', padding:0, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                  {clash.keptLabel || `alongside ${clash.withTitle}`}
                </button>
              )}
              {sameTimeAs && (
                <span data-testid="same-time" style={{ fontSize:10, color:'#7A6A8E', fontWeight:700, letterSpacing:.3, textTransform:'uppercase', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', minWidth:0 }}>
                  same time as {sameTimeAs}
                </span>
              )}
              {status==='waiting' && !isDone && (
                <span data-testid="waiting-for-place" style={{ fontSize:10, color:'#8A6A3A', fontWeight:700, letterSpacing:.3, textTransform:'uppercase', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
                  When you’re at {String(task.location?.name || 'its place').split(',')[0]}
                </span>
              )}
            </div>
          )}
          {layers && (layers.apps.length > 0 || layers.songs > 0) && (
            <div data-testid="task-layers" style={{ display:'flex', flexWrap:'wrap', gap:5, marginBottom:4 }}>
              {layers.apps.slice(0, 2).map(a => (
                <span key={a.app} style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:10.5, fontWeight:600, color:'var(--muted)', padding:'2px 7px', borderRadius:999, background:'rgba(255,255,255,.55)' }}>
                  <AppIcon name={a.app} size={14} />{isVideoApp(a.app) ? <><InlineIcon id="play" /> </> : ''}{a.app} {a.mins >= 60 ? `${Math.floor(a.mins / 60)}h${a.mins % 60 ? ' ' + (a.mins % 60) + 'm' : ''}` : `${a.mins}m`}
                </span>
              ))}
              {layers.songs > 0 && (
                <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:10.5, fontWeight:600, color:'var(--muted)', padding:'2px 7px', borderRadius:999, background:'rgba(255,255,255,.55)', maxWidth:'100%', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                  <Cover song={layers.song} size={14} /> {layers.song?.track}{layers.songs > 1 ? ` +${layers.songs - 1}` : ''}
                </span>
              )}
            </div>
          )}
          <div style={{ display:'flex', alignItems:'flex-start', gap:10 }}>
            <TaskName style={{ fontSize:16, fontWeight:700, color:isDone?'var(--muted)':'var(--text)', textDecoration:isDone?'line-through':'none', lineHeight:1.25 }}>{title}</TaskName>
            {!(task.openEndedTimer && task.openEndedTimer.endAt == null) && <TaskCheck name={title} done={isDone} missed={notDone === 'marked'} held={held} color={color} onDone={onToggle} onMissed={onMissed} style={{ marginTop:1 }} />}
          </div>
          {task.openEndedTimer && task.openEndedTimer.endAt == null && onEndOpenTimer &&
            <OpenEndedTimerLine task={{ ...task, text:title }} breaks={pauseData} onEnd={onEndOpenTimer} busy={openTimerBusy} />}
          {task.note && <div style={{ fontSize:12, color:'var(--muted)', marginTop:3, lineHeight:1.4 }}>{task.note}</div>}
          {clash && !clash.kept && <ClashFlag clash={clash} />}
          {(catLabel || task.subCount>0) && <div style={{ display:'flex', gap:6, marginTop:7, flexWrap:'wrap', alignItems:'center' }}>
            {catLabel && <span style={{ display:'inline-flex', alignItems:'center', gap:3, fontSize:9, padding:'2px 7px', borderRadius:6, background:`${color}1c`, color, fontWeight:700, letterSpacing:.6, textTransform:'uppercase' }}>{catIcon && <Icon value={catIcon} size={11} />}{catLabel}</span>}
            {task.subCount>0 && (
              <button data-unfold={onToggleSub && !subOpen ? '' : undefined} onClick={e=>{ e.stopPropagation(); onToggleSub ? setSubOpen(o=>!o) : null }}
                style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:10, fontWeight:700, padding:'2px 8px', borderRadius:12, border:'none', background:'#EEECF0', color:'var(--muted)', cursor:onToggleSub?'pointer':'default', fontFamily:'DM Sans,sans-serif' }}>
                <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M8.4 12.3l2.4 2.4 4.6-5"/></svg>
                {task.subDone}/{task.subCount}
                {onToggleSub && <span style={{ fontSize:9, transform:subOpen?'rotate(180deg)':'none', transition:'transform .2s' }}>▾</span>}
              </button>
            )}
          </div>}
          {/* What you had, from the food log (foodOnTasks in lib/meals.js), and what you put on it (lib/putOn.js). */}
          {on?.()}
          {/* Above the steps, so a long checklist never pushes them down. */}
          <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
            {(isCurrent || (!openTimerPending && (isOverdue || (offerStartNow && task.subCount>0 && !isDone)))) && timeMins!==null && onFocus && (
              <button type="button" onClick={e=>{ e.stopPropagation(); onFocus() }}
                style={{ marginTop:9, padding:'7px 14px', borderRadius:9, border:'none', background:color, color:iconColorOn(color), cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:11, fontWeight:700, display:'inline-flex', alignItems:'center', gap:5 }}>
                <TargetIcon /> Focus Now
              </button>
            )}
            {!(task.openEndedTimer && task.openEndedTimer.endAt == null) && (isCurrent||isOverdue||offerStartNow) && !isFixed(task) && timeMins!==null && (
              <button onClick={e=>{ e.stopPropagation(); onShiftToNow() }}
                style={{ marginTop:9, padding:'7px 12px', borderRadius:9, border:`1px solid ${color}`, background:`${color}12`, color, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:11, fontWeight:600 }}>
                <InlineIcon id="timer" /> Start now
              </button>
            )}
          </div>
          {/* What else is going on through this one: tasks at the same time,
              nested here instead of stacked underneath as if they came after. */}
          {companions.length > 0 && (
            <div data-testid="companions" onClick={e => e.stopPropagation()} style={{ marginTop:10, display:'grid', gap:6 }}>
              {companions.map(c => {
                const done = companionDone ? companionDone(c) : false
                const cTitle = c.title || stripTimePrefix(c.label || '')
                const who = c.person || (/^([A-Z][a-z]+):/.exec(cTitle) || [])[1] || ''
                const nestedId = 'in:' + (c._key || c.id)
                const nested = (subStepsMap[nestedId] || []).filter(x => !x.own)
                return (
                  <Fragment key={c._key || c.id}>
                  <div data-task-row={c.id} data-name={cTitle} data-testid="companion" data-during={c._during ? 'filled' : undefined} onClick={() => onOpenCompanion && onOpenCompanion(c)}
                    style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:9, padding:'8px 10px', borderRadius:14, cursor:'pointer',
                      background:'rgba(255,255,255,.62)', border:`1px solid ${c.color || color}55`, opacity: done ? .55 : 1 }}>
                    <span style={{ width:8, height:8, borderRadius:'50%', background:c.color || color, flexShrink:0 }} />
                    <span style={{ flex:1, minWidth:0 }}>
                      <span style={{ display:'block', fontSize:13.5, fontWeight:650, color:'var(--text)', lineHeight:1.3, textDecoration: done ? 'line-through' : 'none' }}>{cTitle}</span>
                      <span style={{ display:'block', fontSize:10.5, color:'var(--muted)', marginTop:1 }}>
                        {c._during
                          ? <>during this</>
                          : <>meanwhile{who ? <> · <b style={{ fontWeight:700, color:'var(--text)' }}>{who}</b></> : ''}{c._dur && c._dur !== task._dur ? ` · ${c._dur} min` : ''}</>}
                      </span>
                    </span>
                    {onOpenCompanion && <button type="button" data-testid="companion-edit-time" aria-label={`Edit time for ${cTitle}`} onClick={e=>{e.stopPropagation();onOpenCompanion(c,true)}} style={{ border:0, borderRadius:12, padding:'0 9px', minHeight:44, color:'var(--text)', background:'var(--card, #fff)', fontSize:12, fontWeight:700 }}>{c._dur > 0 ? `${c._dur} min` : 'Time'}</button>}
                    {onToggleCompanion && <TaskCheck testId="companion-check" name={cTitle} done={done} missed={companionMissed?.(c)} held={companionHeld?.(c)} color={c.color || color} size={20}
                      onDone={next => onToggleCompanion(c, next)} onMissed={onMissedCompanion ? on => onMissedCompanion(c, on) : null} />}
                    {onAddNested && !task.subCount && <NestedStepEntry label={cTitle} ask={asksDays} onAdd={(text, scope)=>onAddNested(nestedId, text, scope)} />}
                    {onCompanion?.(c)}
                  </div>
                  {nested.map(x => <div key={x.id} data-step={subKey(nestedId, x.id)} data-name={x.text} className="step-tap"
                    data-testid="checklist-substep" onClick={tapBox}
                    style={{ cursor:'pointer', display:'flex', flexWrap:'wrap', alignItems:'center', gap:8, textAlign:'left', minHeight:44, padding:'6px 10px', marginLeft:26, borderRadius:12,
                      border:`1px solid ${color}40`, background:'rgba(255,255,255,.62)', color:'var(--text)', fontSize:12.5, opacity:x.done ? .55 : 1 }}>
                    <StepBox {...stepTaps(x, subKey(nestedId, x.id), { above: !done && !!companionMissed?.(c) })} color={c.color || color} size={16} radius={5} mark={9} onDone={next=>onSubStep && onSubStep(nestedId, x.id, next)} /> <span style={{ flex:1, textDecoration:x.done?'line-through':'none' }}>{x.text}</span>
                    {x.done && doneStepMs[subKey(nestedId, x.id)] > 0 && <span data-testid="checklist-elapsed" title="Time recorded in Focus">{fmtLeft(doneStepMs[subKey(nestedId, x.id)])}</span>}
                    {on?.(subKey(nestedId, x.id))}
                  </div>)}
                  </Fragment>
                )
              })}
            </div>
          )}
          {/* The checklist, ticked right here. Each open step is a white row
              with its minutes, when it has any (lib/doNow.js stepPlanMins).
              The one step you are on is marked: a step inside another is done
              on its own, so the one around it isn't marked too. */}
          {subOpen && onToggleSub && task.subCount>0 && (
            <div data-testid="checklist" onClick={e=>e.stopPropagation()} style={{ marginTop:8, display:'grid', gridTemplateColumns:'minmax(0,1fr)', gap:6 }}>
              {(task.subtasks||[]).map(s => {
                const here = !s.done && nowStep && nowStep.id === s.id, isNow = here && !nowStep.subId
                const mins = stepMins ? stepMins[s.id] : null
                return (
                  <Fragment key={s.id}>
                  <div data-testid="checklist-step" data-step={s.id} data-name={s.text} className="step-tap" data-now={isNow ? '1' : undefined} onClick={tapBox}
                    style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:9, padding:'8px 10px', borderRadius:14, cursor:'pointer',
                      background:'rgba(255,255,255,.62)', border:`${isNow ? 2 : 1}px solid ${isNow ? color : color + '55'}`, opacity: s.done ? .55 : 1 }}>
                    <StepBox {...stepTaps(s, s.id)} color={color} onDone={()=>onToggleSub(s.id)} />
                    {naming === s.id ? <StepNameBox className="step-name-box" value={s.text} onSave={text=>onRenameStep(s.id, text)} onClose={()=>setNaming(null)} onClick={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()} />
                      : <span style={{ flex:'1 1 72px', minWidth:'min-content', fontSize:13.5, fontWeight: isNow ? 750 : 600, color:'var(--text)', lineHeight:1.3, textDecoration:s.done?'line-through':'none' }}>{s.text}</span>}
                    {s.done && doneStepMs[s.id] > 0 && <span data-testid="checklist-elapsed" title="Time recorded in Focus" style={{ fontSize:11.5, fontWeight:700, color:'var(--muted)', fontVariantNumeric:'tabular-nums' }}>{fmtLeft(doneStepMs[s.id])}</span>}
                    {!s.done && onPlanMinutes && <StepMinutes label={s.text} minutes={plannedMins[s.id] ?? mins} explicit={plannedMins[s.id]} active={isNow} narrow onSave={v=>onPlanMinutes(s.id,v)} />}
                    {onAddNested && (onRemoveStep
                      ? <NestedStepMenu own label={s.text} items={subStepsMap[s.id] || []} ask={asksDays} askRemove={asksDays} onRename={onRenameStep ? ()=>setNaming(s.id) : null} onAdd={(text, scope)=>onAddNested(s.id, text, scope)} onRemove={scope=>onRemoveStep(s.id, scope)} />
                      : <NestedStepEntry label={s.text} ask={asksDays} onAdd={(text, scope)=>onAddNested(s.id, text, scope)} />)}
                    {on?.(s.id)}
                  </div>
                  {(subStepsMap[s.id] || []).map(c => {
                    const subNow = here && nowStep.subId === c.id
                    return (
                      <Fragment key={c.id}>
                      <div data-testid="checklist-substep" data-step={subKey(s.id, c.id)} data-name={c.text} className="step-tap" data-now={subNow ? '1' : undefined} onClick={tapBox}
                        style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:8, marginLeft:26, padding:'6px 10px', borderRadius:12, cursor:'pointer',
                          background:'rgba(255,255,255,.62)', border:`${subNow ? 2 : 1}px solid ${subNow ? color : color + '40'}`, opacity: c.done ? .55 : 1 }}>
                        <StepBox {...stepTaps(c, subKey(s.id, c.id), { stepDone: !!s.done })} color={color} size={16} radius={5} mark={9} onDone={next=>onSubStep && onSubStep(s.id, c.id, next)} />
                        {naming === subKey(s.id, c.id) ? <StepNameBox className="step-name-box" value={c.text} onSave={text=>onRenameNested(s.id, c.id, text)} onClose={()=>setNaming(null)} onClick={e=>e.stopPropagation()} onPointerDown={e=>e.stopPropagation()} />
                          : <span style={{ flex:'1 1 72px', minWidth:'min-content', fontSize:12.5, fontWeight: subNow ? 750 : 600, color:'var(--text)', lineHeight:1.3, textDecoration:c.done?'line-through':'none' }}>{c.text}</span>}
                        {c.done && doneStepMs[subKey(s.id, c.id)] > 0 && <span data-testid="checklist-elapsed" title="Time recorded in Focus" style={{ fontSize:11, fontWeight:700, color:'var(--muted)', fontVariantNumeric:'tabular-nums' }}>{fmtLeft(doneStepMs[subKey(s.id, c.id)])}</span>}
                        {!c.done && onPlanMinutes && (c.own || !onRemoveNested || plannedMins[subKey(s.id,c.id)] > 0) && <StepMinutes label={c.text} minutes={plannedMins[subKey(s.id,c.id)]} explicit={plannedMins[subKey(s.id,c.id)]} active={subNow} onSave={v=>onPlanMinutes(subKey(s.id,c.id),v)} />}
                        {onRemoveNested && !c.own && <NestedStepMenu label={c.text} parent={s.text} ask={c.ask} onRename={onRenameNested ? ()=>setNaming(subKey(s.id, c.id)) : null} onRemove={()=>onRemoveNested(s.id, c.id)} onOwnStep={onOwnStep ? scope=>onOwnStep(s.id, c.id, scope) : null}
                          time={!c.done && onPlanMinutes ? { minutes: plannedMins[subKey(s.id,c.id)], onSave: v=>onPlanMinutes(subKey(s.id,c.id),v) } : null} />}
                        {on?.(subKey(s.id, c.id))}
                      </div>
                      {splitOffer && splitOffer.sid === s.id && splitOffer.c.id === c.id && <SplitOffer words={listedSteps(c.text)} onSplit={onSplit} onKeep={onKeepTogether} />}
                      </Fragment>
                    )
                  })}
                  </Fragment>
                )
              })}
            </div>
          )}
        </div>
        {(() => {
          const recorded = recordedChecklistMs(focusChecklist, subStepsMap, doneStepMs)
          return recorded > 0 && (subOpen || !task.subCount) ? <div data-testid="pill-recorded-focus" title="Only time recorded for completed steps. The pill still shows the planned span."
            style={{ fontSize:11.5, color:'var(--muted)', fontWeight:700, marginTop:5, fontVariantNumeric:'tabular-nums' }}>Timed steps: {fmtLeft(recorded)}</div> : null
        })()}
        {/* What Focus Now has timed for this task's steps, against how long
            the task is scheduled for. Changes nothing unless tapped. */}
        {usualMins != null && (task._setDur ?? task._dur) && Math.abs(usualMins - (task._setDur ?? task._dur)) >= 3 && !isDone && onUseDuration && (
          <div data-testid="usual-steps" onClick={e=>e.stopPropagation()} style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', marginTop:8, fontSize:11.5, color:'var(--muted)' }}>
            <span>Your steps usually take {usualMins} min</span>
            <button type="button" onClick={()=>onUseDuration(usualMins)}
              style={{ padding:'3px 10px', borderRadius:9, border:`1px solid ${color}`, background:'transparent', color, fontSize:11, fontWeight:700, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
              Use {usualMins} min
            </button>
          </div>
        )}
      </div>
      {/* NOW — a ringed dot on the spine at the elapsed point of the current
          task. The time itself is in the task's time line: laid next to the
          dot it sat on top of the task's title. */}
      {nowFrac !== null && (
        <div style={{ position:'absolute', top:`${14 + nowFrac * pillH}px`, left:0, transform:'translateY(-50%)', display:'flex', alignItems:'center', zIndex:4, pointerEvents:'none' }}>
          <div style={{ width:52, flexShrink:0 }} />
          <div style={{ width:52, flexShrink:0, display:'flex', justifyContent:'center' }}>
            <div data-now-nodule="1" style={{ width:13, height:13, borderRadius:'50%', background:'white', border:'3px solid var(--teal)', boxShadow:'0 0 0 3px rgba(74,158,181,.16)' }} />
          </div>
        </div>
      )}
    </div>
  )
}

// ── NOW marker ─────────────────────────────────────────────────
// Shown only when nothing is in progress (now falls in a gap). A ringed dot
// sits on the spine with the time to its right — no full-width line — matching
// the in-task now-line. Uses the SAME column widths as TimelineBlock and GapRow
// (52 gutter + 52 spine) so the dot lands exactly on the spine.
function NowMarker({ now, bandTint = null, bandOpacity = 0.5, outerTints = null }) {
  // Inside a time block the marker must not break the band: it drops its
  // vertical margin and carries the block's film full-bleed behind it, so the
  // blue reads as one continuous wash with just a thin "now" line over it.
  return (
    <div data-testid="now-marker" style={{ position:'relative', zIndex:0, display:'flex', gap:0, alignItems:'center', margin: bandTint?0:'4px 0' }}>
      {bandTint && <OuterFilms tints={outerTints} />}
      {bandTint && (
        <div style={{ position:'absolute', top:0, bottom:0, left:nestLeft(outerTints), right:nestRight(outerTints), background:bandTint, opacity:bandOpacity, zIndex:-1 }} />
      )}
      <div style={{ width:52, flexShrink:0 }} />
      <div style={{ width:52, flexShrink:0, display:'flex', justifyContent:'center' }}>
        <div data-now-nodule="1" style={{ width:13, height:13, borderRadius:'50%', background:'white', border:'3px solid var(--teal)', boxShadow:'0 0 0 3px rgba(74,158,181,.16)' }} />
      </div>
      <div style={{ marginLeft:6, fontSize:11, fontWeight:800, color:'var(--teal)', background:'var(--cream)', padding:'1px 7px', borderRadius:8, boxShadow:'0 1px 3px rgba(0,0,0,.14)', whiteSpace:'nowrap' }}>{fmtTimeLabel(now)}</div>
    </div>
  )
}

// ── Structured-style week strip header ─────────────────────────
// Big date up top, then a Sun–Sat row of the current week. The selected day is
// a filled teal circle, today gets a soft ring, and small colored dots under
// each day preview that day's scheduled items. Tapping a day navigates to it.
function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
// Shift a YYYY-MM-DD key by `delta` days (noon anchor dodges DST edges).
function addDays(key, delta) {
  const d = new Date(key + 'T12:00:00')
  d.setDate(d.getDate() + delta)
  return ymd(d)
}
// How many days the scroll wheel reaches on either side of today. Wide enough
// to feel endless while you flick, bounded so the strip stays light.
const WHEEL_BACK = 120
const WHEEL_FWD  = 120
function WeekStrip({ viewDate, setViewDate, today, commitments, categories, doneCount, total, dayProgress, isToday, centerNonce = 0, weather = null }) {
  const base = new Date(viewDate + 'T12:00:00')
  const wheelRef = useRef(null)
  const colorFor = (c) => c.color || (categories || []).find(x => x.id === c.cat)?.color || TAG_COLORS[c.cat] || '#9CA3AF'
  const monthDay = base.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
  const year = base.getFullYear()

  // The wheel's day keys — a stable window around today (recomputed only when
  // the calendar day rolls over), so flicking through it never re-lays-out.
  const days = useMemo(() => {
    const arr = []
    for (let i = -WHEEL_BACK; i <= WHEEL_FWD; i++) arr.push(addDays(today, i))
    return arr
  }, [today])
  // Each day's dots, memoized so a 30s "now" re-render of the parent doesn't
  // work them out again for every day.
  const dayMeta = useMemo(() => {
    const m = {}
    for (const key of days) {
      m[key] = { dots: (commitments || []).filter(c => c.date === key && !c.block).slice(0, 5).map(colorFor) }
    }
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, commitments, categories])

  // Center a given day in the wheel by setting scrollLeft directly — no page
  // scroll side effects, unlike scrollIntoView. Selection is never touched here;
  // scrolling only moves the viewport, tapping is what selects.
  const centerOn = (key, smooth) => {
    const cont = wheelRef.current
    if (!cont) return
    const el = cont.querySelector(`[data-daykey="${key}"]`)
    if (!el) return
    const target = el.offsetLeft - (cont.clientWidth - el.clientWidth) / 2
    cont.scrollTo({ left: Math.max(0, target), behavior: smooth ? 'smooth' : 'auto' })
  }
  // Start the wheel centered on today (once, on mount, before paint so the far
  // end never flashes) — not on every re-render, so a flick that scrolls away
  // is never yanked back.
  useLayoutEffect(() => { centerOn(today, false) }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  // Midnight passed with the app open: every cell in the wheel has just shifted
  // along by one, so slide the day being shown back into the middle instead of
  // leaving it sitting one place off where the user left it.
  const rolledFrom = useRef(today)
  useEffect(() => {
    if (rolledFrom.current === today) return
    rolledFrom.current = today
    centerOn(viewDate, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today])
  // A jump from another view (holding a task on the Calendar) can land on a day
  // well outside the wheel's current window, leaving the selected day scrolled
  // out of sight — slide it back into the middle.
  useEffect(() => {
    if (centerNonce) centerOn(viewDate, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerNonce])
  const goToday = () => { setViewDate(today); centerOn(today, true) }

  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display:'flex', alignItems:'baseline', gap:9, marginBottom:12 }}>
        <span className="serif" style={{ fontSize:29, fontWeight:700, color:'var(--text)', lineHeight:1 }}>{monthDay},</span>
        <span className="serif" style={{ fontSize:29, fontWeight:700, color:'var(--teal)', lineHeight:1 }}>{year}</span>
        {weather}
        {!isToday && (
          <button onClick={goToday}
            style={{ marginLeft:'auto', alignSelf:'center', fontSize:11.5, fontWeight:700, color:'var(--teal)', background:'rgba(14,158,142,.12)',
              border:'none', borderRadius:14, padding:'5px 12px', cursor:'pointer', fontFamily:'DM Sans,sans-serif', whiteSpace:'nowrap' }}>
            Today
          </button>
        )}
      </div>
      <div ref={wheelRef} className="day-wheel">
        {days.map(key => {
          const d = new Date(key + 'T12:00:00')
          const sel = key === viewDate
          const isTod = key === today
          const meta = dayMeta[key] || {}
          // The 1st of a month labels itself with the month, so scrolling far
          // stays oriented without a separate month header.
          const topLabel = d.getDate() === 1
            ? d.toLocaleDateString('en-US', { month:'short' })
            : d.toLocaleDateString('en-US', { weekday:'short' })
          return (
            <button key={key} data-daykey={key} onClick={() => setViewDate(key)} className="day-cell"
              style={{ border:'none', background:'none', cursor:'pointer', padding:'2px 0', display:'flex', flexDirection:'column', alignItems:'center', gap:5 }}>
              <span style={{ fontSize:11, color: d.getDate()===1 ? 'var(--teal)' : 'var(--muted)', fontWeight: d.getDate()===1 ? 700 : 500 }}>{topLabel}</span>
              <span style={{ width:34, height:34, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', fontSize:15,
                fontWeight: sel ? 700 : 600,
                background: sel ? 'var(--teal)' : (isTod ? 'rgba(14,158,142,.14)' : 'transparent'),
                color: sel ? 'white' : (isTod ? 'var(--teal)' : 'var(--text)') }}>{d.getDate()}</span>
              <span style={{ display:'flex', gap:2, height:15, alignItems:'center', justifyContent:'center' }}>
                {(meta.dots || []).map((c, i) => <span key={i} style={{ width:5, height:5, borderRadius:'50%', background:c }} />)}
              </span>
            </button>
          )
        })}
      </div>
      {/* Progress bar — how far through the day we are, and how much is done. */}
      <div style={{ marginTop:16 }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:7 }}>
          <span style={{ fontSize:12.5, color:'var(--text)', fontWeight:600 }}>{doneCount} of {total} done</span>
          {isToday && total>0 && (
            <span style={{ fontSize:11, color:'var(--muted)', fontWeight:500 }}>{Math.round(dayProgress*100)}% through today</span>
          )}
        </div>
        <div style={{ position:'relative', height:10 }}>
          {/* Track — a pale wash of the active theme accent. */}
          <div style={{ position:'absolute', inset:0, borderRadius:999, background:'var(--green-light)', overflow:'hidden' }}>
            {/* Completed-share fill — the theme accent's shimmer, so it follows
                whatever theme color is set. */}
            <div style={{ height:'100%', width:`${total>0?(doneCount/total)*100:0}%`, borderRadius:999,
              background:'var(--glimmer, var(--teal))', boxShadow:'0 1px 5px rgba(0,0,0,.18)', transition:'width .5s ease' }} />
          </div>
          {/* "You are here" handle — a ringed dot riding along the day. */}
          {isToday && total>0 && (
            <div style={{ position:'absolute', top:'50%', left:`${Math.max(3, Math.min(97, dayProgress*100))}%`, transform:'translate(-50%,-50%)',
              width:15, height:15, borderRadius:'50%', background:'white', border:'3px solid var(--teal)', boxShadow:'0 1px 5px rgba(0,0,0,.22)' }} />
          )}
        </div>
      </div>
    </div>
  )
}

// ── Main ───────────────────────────────────────────────────────
export default function Today({ jarDate = null, putOnTask = null, changeFx = null, rateFx = null, endFx = null, campfire = null, nameAsk = null, blobAsk = null, medAsk = null, weatherChip = null, foods = null, onOpenMeal = null, editSteps = null, editInventory = null, moveStepTick = () => {}, offers = [], arrangedAt = () => 0, workDaysOff = {}, workOffAsk = null, putWorkBack, workUnsure = () => {}, addVacation = null, deleteVacation = null, containerRecipes = null, saveContainerRecipe = null, containerDayFor = () => ({where:{}, hosts:{}, savedHosts:{}, hostStarts:{}, inactive:{} }), containerPartRows, saveContainerParts, events = [], onLogFood = null, onPhoto = null, pics = [], onOpenPic = null, placesExtras = null, appUse = [], plays = [], nowSong = null, songFeels = [], rateSong = null, bedtime = null, sleepPlan = null, nights = [], sleepBadges = {}, sleepNeedHours = 8, todos, weekState, syncToggle, markNotDone: saveNotDone = () => {}, isNotDone = null, clearCompletion, pushUndo, asOneUndo = run => run(), commitments, addCommitment, updateCommitment, deleteCommitment, moveCommitmentToThoughts, addEvent, appendLog, scheduled, scheduledOn, categories, recurringTasks, recurringExceptions, occStarted = {}, occEnded = {}, placesReady = true, occExact = {}, placeStops = [], usualLeaveMins = null, skipRecurringOccurrence, unskipRecurringOccurrence, deleteRecurringTask, addRecurringTask, updateRecurringTask, routines = [], updateRoutine, deleteRoutine, taskTemplates = [], addTaskTemplate = null, updateTaskTemplate = null, deleteTaskTemplate = null, labelModel = null, externalEvents = [], externalCalendars = [], toggleCalendar, importedAdoptions = {}, adoptImportedEvent, markImportedAdopted,
  wlCheckins = [], persistWlCheckins, wlEffects, persistWlEffects, wlEpisodes = [], persistWlEpisodes, wlGame, persistWlGame, wlEmotions, persistWlEmotions, onOpenWellness,
  wlRules, wlAbsence = null, onResolveAbsence, onLaterAbsence, momentLogged = null, onEditMoment = null,
  jumpTo = null, onJumpConsumed, openSaved = null, onSavedOpened }) {
  const [now,         setNow]         = useState(nowMins())
  // Which day IS today. Held in state and re-read as the clock moves, never
  // frozen at mount: an installed app is rarely relaunched, so it routinely
  // sits open (or asleep in the background) across midnight.
  const [today,       setToday]       = useState(todayKey)
  // The day the timeline is showing. Defaults to today; the week strip up top
  // navigates to any day. "Now" logic (the progress marker, current/overdue,
  // start-now) only applies when we're actually looking at today.
  const [viewDate,    setViewDate]    = useState(today)
  const [componentPreset, setComponentPreset] = useState(null)
  const [componentResult, setComponentResult] = useState(null)
  const [componentSaving, setComponentSaving] = useState(false)
  const componentPending = useRef(false)
  const timelineRoot = useRef(null)
  const [nowJump, setNowJump] = useState(0)
  const pendingNowJump = useRef(false)
  const scrollBehavior = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  useEffect(() => {
    if (!pendingNowJump.current || viewDate !== today) return
    const frame = requestAnimationFrame(() => {
      pendingNowJump.current = false
      const root = timelineRoot.current
      const marker = root?.querySelector('[data-now-nodule]')
      if (marker) marker.scrollIntoView({ block:'center', inline:'nearest', behavior:scrollBehavior() })
      // An empty day can have no rendered spine.
      else window.scrollTo({ top:0, behavior:scrollBehavior() })
    })
    return () => cancelAnimationFrame(frame)
  }, [nowJump, viewDate, today])
  const jumpToNow = () => {
    pendingNowJump.current = true
    setViewDate(today)
    setNowJump(n => n + 1)
  }
  // Where the page is when now is in the middle of the screen.
  const nowSpot = () => {
    const at = timelineRoot.current?.querySelector('[data-now-nodule]')?.getBoundingClientRect()
    return at ? window.scrollY + at.top + at.height / 2 - window.innerHeight / 2 : null
  }
  // Opening Bloom starts at now, in the middle of the screen (PagePlace.jsx). A
  // day with nothing on it has no now to go to, so it stays at the top.
  usePagePlace({ view: viewDate, home: {
    go: () => setViewDate(todayKey()),
    spot: nowSpot,
  } })
  // Set when we arrive here from another view (holding a task on the Calendar):
  // the id of the task to reveal on the timeline, plus a nonce so landing on the
  // same task twice re-runs the reveal.
  const [spotlight,   setSpotlight]   = useState(null)
  const [spotNonce,   setSpotNonce]   = useState(0)
  const [editing,     setEditing]     = useState(null)  // full commitment being edited
  const [editingRec,  setEditingRec]  = useState(null)  // recurring template being edited
  const [editTimeOpen, setEditTimeOpen] = useState(false)
  const [editingRecDate, setEditingRecDate] = useState(null)  // which occurrence's date (for single-event edits)
  const [editingRoutine, setEditingRoutine] = useState(null)  // routine group being renamed/recolored
  const [shiftPlan,   setShiftPlan]   = useState(null)  // {pivot, rest, selected} — "start now" push chooser
  const [focusTask,   setFocusTask]   = useState(null)  // task shown in full-screen Focus mode
  const [focusNext,   setFocusNext]   = useState(null)  // id of a task whose editor asked for Focus mode
  const medNotes = useMedNotes()
  const [catchUp, setCatchUp] = useState(0)   // tapped "Log it": the rail opens its sheet
  // Opening Bloom with ?now=1 (a Shortcut or a home-screen link) opens Focus
  // Now on the task Do this now points to.
  const [doNowOpen,   setDoNowOpen]   = useState(() => { try { return new URLSearchParams(window.location.search).get('now') === '1' } catch { return false } })
  // Focus Now step times and sub-steps (lib/stepTimer.js), synced.
  const [stepTimes, setStepTimesState] = useState({ runs: [], subs: {}, manualChecks: {} })
  useEffect(() => { let live = true; getStepTimes().then(v => { if (live) setStepTimesState(v) }).catch(() => {}); return () => { live = false } }, [])
  // A sub-step the to-do catcher moved out (lib/useTodoCatcher.js), or put back.
  useEffect(() => {
    const on = (e) => { if (e?.detail?.from === 'catcher' && e.detail.value) setStepTimesState(e.detail.value) }
    window.addEventListener(STEP_TIMES_EVENT, on)
    return () => window.removeEventListener(STEP_TIMES_EVENT, on)
  }, [])
  // For reading: with when each that counts from its last time was last done.
  const datedSubs = useMemo(() => nestedWithLast(stepTimes.subs, todos), [stepTimes.subs, todos])
  const saveStepTimes = (fn) => setStepTimesState(prev => { const next = fn(prev); setStepTimes(next, null, prev).catch(() => {}); return next })
  // Focus pauses — the wall-clock spans a task was paused in Focus mode, keyed
  // by "<date>:<taskId>". They drive the unshaded gaps in the pill (a task's
  // pill shades the time worked and leaves gaps where it was paused, instead of
  // the old behaviour of splitting the remainder off as a rescheduled task).
  // `startedAt` is when you tapped Start now (which piece, for a task done in
  // pieces, in `slot`). It is kept apart from the planned time.
  // What's going on now is device-local. The pauses themselves are synced (lib/focusRuns.js).
  const [focusPauses, setFocusPauses] = useState(() => {
    try {
      const all = JSON.parse(localStorage.getItem('bloom_focus_pauses') || '{}')
      // Drop entries from earlier days so the store can't grow without bound.
      const kept = {}
      for (const [k, v] of Object.entries(all)) { if (k.slice(0, 10) === today) kept[k] = v }
      return kept
    } catch { return {} }
  })
  const focusPausesNow = useRef(focusPauses)
  const persistFocusPauses = (next) => {
    focusPausesNow.current = next
    setFocusPauses(next)
    try { localStorage.setItem('bloom_focus_pauses', JSON.stringify(next)) } catch {}
    try { window.dispatchEvent(new Event('bloom-day-edits')) } catch {}
  }
  const pauseKeyFor = (task) => `${dateKey}:${task.id}`
  const focusRuns = useFocusRuns(), sentRuns = useRef({})
  const keepRuns = (all) => {
    for (const [k, r] of Object.entries(all || {})) {
      if (!r?.pauses?.length) continue
      const is = JSON.stringify([r.startedAt, r.pauses])
      if (sentRuns.current[k] === is) continue
      sentRuns.current[k] = is
      saveFocusRun(k, r).catch(() => { delete sentRuns.current[k] })
    }
  }
  // Once with whatever this device still has from before, an earlier day included.
  useEffect(() => { try { keepRuns(JSON.parse(localStorage.getItem('bloom_focus_pauses') || '{}')) } catch {} }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { keepRuns(focusPauses) }, [focusPauses])   // eslint-disable-line react-hooks/exhaustive-deps
  // It's over: its pauses are kept, and it stops being under way here. Gives back how to undo that.
  const endRun = (key, mins = null) => {
    const rec = focusPausesNow.current[key]
    if (!rec) return null
    saveFocusRun(key, { ...rec, endedAt: rec.pausedAt ?? Date.now(), ...(mins ? { mins } : {}) }).catch(() => {})
    const n = { ...focusPausesNow.current }; delete n[key]; persistFocusPauses(n)
    return () => persistFocusPauses({ ...focusPausesNow.current, [key]: rec })
  }
  // "Not yet" was tapped; and "10 more minutes", kept so a reload doesn't lose it.
  const [notNow, setNotNow] = useState(false)
  const [askLater, setAskLater] = useState(() => { try { const x = JSON.parse(localStorage.getItem('bloom_doing_later')); return x?.at > Date.now() ? x : null } catch { return null } })
  // What a tapped "Are you showering right now?" is about (lib/drift.js).
  const [doing, setDoing] = useState(() => { try { return new URLSearchParams(window.location.search).get('doing') } catch { return null } })
  useEffect(() => {
    try { const u = new URL(window.location.href); if (u.searchParams.has('doing')) { u.searchParams.delete('doing'); window.history.replaceState(null, '', u.pathname + u.search + u.hash) } } catch {}
    const onMsg = (e) => { if (e.data?.type === 'notification-click') { const at = new URL(String(e.data.url || ''), window.location.href).searchParams.get('doing'); if (at) setDoing(at) } }
    navigator.serviceWorker?.addEventListener?.('message', onMsg)
    return () => navigator.serviceWorker?.removeEventListener?.('message', onMsg)
  }, [])
  const [addingTask,  setAddingTask]  = useState(false)
  const [addPreset,   setAddPreset]   = useState(null)  // {time, cat} when adding inside a block
  const [importRow,   setImportRow]   = useState(null)  // imported event being edited into the schedule
  const [journalOpen, setJournalOpen] = useState(false)
  const [savedOpen, setSavedOpen] = useState(false)   // the saved tasks, to pick a component from
  const inboxTasks = useInboxTasks()                  // no day yet: the sheet's Inbox folder
  const [fabOpen, setFabOpen] = useState(false)       // the corner's "more" menu // 💭 thought journal sheet
  const [pasterOpen,  setPasterOpen]  = useState(false) // AI assistant sheet: false | 'new' | 'queue'
  const [aiToast,     setAiToast]     = useState(null)  // { label, count } when queued suggestions land
  const [expandedRoutines, setExpandedRoutines] = useState({})  // routineId → show its done tasks individually
  // Explicit collapse overrides for time blocks (keyed by block id). A stored
  // true/false is the user's choice; NO entry means "auto" — a block folds up on
  // its own once its window has passed (see isBlockCollapsed). Toggling always
  // writes an explicit value so the manual choice sticks.
  const [collapsedBlocks, setCollapsedBlocks] = useState(()=>{
    try { return JSON.parse(localStorage.getItem('vivian_collapsed_blocks')||'{}') } catch { return {} }
  })
  const toggleBlockCollapsed = (id, effectiveCollapsed) => setCollapsedBlocks(prev => {
    const next = { ...prev, [id]: !effectiveCollapsed }
    try { localStorage.setItem('vivian_collapsed_blocks', JSON.stringify(next)) } catch {}
    return next
  })
  const [shiftResult, setShiftResult] = useState(null)
  const [customTasks, setCustomTasks] = useState(()=>{
    try { return JSON.parse(localStorage.getItem('vivian_custom_'+todayKey())||'[]') } catch { return [] }
  })
  const [deleted, setDeleted] = useState(()=>{
    try { return JSON.parse(localStorage.getItem('vivian_deleted_'+todayKey())||'[]') } catch { return [] }
  })
  // time overrides: { taskId: newMins } — applied when user shifts a task
  const [timeOverrides, setTimeOverrides] = useState(()=>{
    try { return JSON.parse(localStorage.getItem('vivian_timeshift_'+todayKey())||'{}') } catch { return {} }
  })

  // Parts inside blocks (lib/blockParts.js), synced. Re-read when another
  // device may have changed them (coming back to the app).
  const [, setPartsVer] = useState(0)
  useEffect(() => {
    const bump = () => setPartsVer(v => v + 1)
    const back = () => { if (BLOCK_PARTS_UI_ENABLED && document.visibilityState === 'visible') loadBlockParts({ fresh: true }) }
    window.addEventListener(BLOCK_PARTS_EVENT, bump)
    document.addEventListener('visibilitychange', back)
    if (BLOCK_PARTS_UI_ENABLED) loadBlockParts()
    return () => { window.removeEventListener(BLOCK_PARTS_EVENT, bump); document.removeEventListener('visibilitychange', back) }
  }, [])
  const partsState = blockPartsSnapshot()
  const [partsFor_, setPartsSheet] = useState(null)   // id of the block whose parts are open
  // Tell the reminders when this day's shifted times or removed tasks change,
  // so a task pulled to 9:01 isn't still announced at its usual 9:35.
  useEffect(() => { try { window.dispatchEvent(new Event('bloom-day-edits')) } catch {} }, [timeOverrides, deleted])

  // The clock. `now` moves the progress marker and re-derives current/overdue;
  // the DAY has to move with it. Left open overnight the timeline used to still
  // be showing yesterday in the morning — and worse than looking wrong, every
  // action taken on it (ticking something off, shifting the day, deleting a
  // task) was writing to yesterday's date.
  //
  // Also ticks whenever the app comes back to the foreground: a backgrounded
  // tab has its timers throttled to a crawl or stopped outright, so waking up
  // to the new day must not wait on an interval that hasn't run since 11pm.
  const todayRef = useRef(today)
  useEffect(() => {
    const tick = () => {
      setNow(nowMins())
      const key = todayKey()
      if (key === todayRef.current) return
      const ended = todayRef.current
      todayRef.current = key
      setToday(key)
      // Carry the view over to the new day only if it was showing the day that
      // just ended. A day the user deliberately navigated to stays where it is.
      setViewDate(v => (v === ended ? key : v))
    }
    const t = setInterval(tick, 30000)
    const onWake = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', onWake)
    }
  }, [])

  // Arriving from another view (holding a task on the Calendar): show that
  // task's day and remember which task to reveal. The jump is consumed right
  // away so coming back to Today later doesn't replay it.
  useEffect(() => {
    if (!jumpTo || !jumpTo.date) return
    setViewDate(jumpTo.date)
    setSpotlight(jumpTo.taskId || null)
    setSpotNonce(n => n + 1)
    if (jumpTo.components) setComponentAsk({ ...jumpTo.components, till: Date.now() + 8000 })
    onJumpConsumed && onJumpConsumed()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo?.nonce])

  // Every link to Saved tasks from outside Today opens the + sheet on its list.
  // A saved task tapped there starts a new task for today, whatever day shows.
  useEffect(() => {
    if (!openSaved) return
    if (!addingTask) { setAddPreset({ saved: true }); setAddingTask(true) }
    onSavedOpened && onSavedOpened()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSaved])

  // Global day-start shift modal
  const [shiftDayOpen, setShiftDayOpen] = useState(false)
  const [shiftDayTime, setShiftDayTime] = useState('')

  const dateKey = viewDate
  // Focus Now saves where it is (the step being timed) on every change; this
  // redraws the day so the checklist and the Do this now card follow it.
  const [, setFocusVer] = useState(0)
  useEffect(() => {
    const on = () => setFocusVer(v => v + 1)
    window.addEventListener('bloom-focus-steps', on)
    return () => window.removeEventListener('bloom-focus-steps', on)
  }, [])
  const isToday = viewDate === today
  // Past midnight and still up: last night's page is still the day you're in, until its
  // goodnight is said or you wake (the coin jar's own rule, jarDay in lib/goodnight.js).
  const stillNight = !isToday && viewDate === jarDate && viewDate === addDays(today, -1) && now < NIGHT_UNTIL
  const nowHere = isToday ? now : stillNight ? now + 1440 : null   // now, in this page's minutes
  useLifelogVersion()   // re-read once the medication list loads or changes

  // Per-day local collections (custom tasks, deletions, time overrides) are
  // keyed by date in localStorage — reload them whenever the viewed day
  // changes so navigating the week strip shows the right day's state.
  useEffect(() => {
    const ra = k => { try { return JSON.parse(localStorage.getItem(k) || '[]') } catch { return [] } }
    const ro = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') } catch { return {} } }
    setCustomTasks(ra('vivian_custom_' + viewDate))
    setDeleted(ra('vivian_deleted_' + viewDate))
    setTimeOverrides(ro('vivian_timeshift_' + viewDate))
  }, [viewDate])
  // Moved times, and tasks taken off the day, are carried between your devices
  // (lib/dayMoves.js): send this day's when they change here, and re-read them
  // when another device's arrive.
  const [movesVer, setMovesVer] = useState(0)
  useEffect(() => {
    const h = () => {
      setMovesVer(v => v + 1)
      try { const next = JSON.parse(localStorage.getItem('vivian_timeshift_' + viewDate) || '{}'); setTimeOverrides(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next)) } catch {}
      try { const next = JSON.parse(localStorage.getItem('vivian_deleted_' + viewDate) || '[]'); setDeleted(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next)) } catch {}
    }
    window.addEventListener(DAY_MOVES_EVENT, h)
    return () => window.removeEventListener(DAY_MOVES_EVENT, h)
  }, [viewDate])
  useEffect(() => {
    if (!dayMovesPulled()) return        // never upload before seeing what is already there
    const t = setTimeout(() => pushDayMoves(viewDate, timeOverrides, deleted), 700)
    return () => clearTimeout(t)
  }, [timeOverrides, deleted, viewDate, movesVer])

  // Recurring instances for this day come from the SAME shared computation the
  // Week and Calendar use, so all three agree. Legacy per-date localStorage
  // deletions (`deleted`) are still honored alongside the new synced skips.
  // Repeating tasks taken off this day only (skipped, or sent on by a shift):
  // listed under the place line so one can be put back.
  const deferredIds = new Set((commitments || []).map(c => c.id).filter(id => typeof id === 'string' && id.startsWith('deferred:' + dateKey + ':')))
  const inboxCopyId = id => 'deferred:' + dateKey + ':' + id
  const hiddenHere = recurringOccurrencesForDate(recurringTasks, dateKey, recurringExceptions).filter(t => deleted.includes(t.id) && !deferredIds.has(inboxCopyId(t.id)))
  const putBack = (id) => setDeleted(prev => { const next = prev.filter(x => x !== id); try { localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(next)) } catch {} return next })
  const recurringToday = recurringOccurrencesForDate(recurringTasks, dateKey, recurringExceptions)
    .filter(t=>!deleted.includes(t.id) && !deferredIds.has(inboxCopyId(t.id)))
  // Parts inside a block (lib/blockParts.js): each part is its own item on the
  // day, back to back from the block's start, and the block is as long as its
  // parts. A part made from a task on the day stands in for that task.
  const dayCommitments0 = (commitments||[]).filter(c=>c.date===dateKey)
  const partsOfDay = []
  const partHides = new Set()
  const partLens = {}
  // A part made from a fixed task, or from one already ticked, leaves that task
  // where it is: a fixed time isn't the block's to move, and a ticked task keeps
  // the time it was done. The block closes up around the rest.
  const partSource = (id) => dayCommitments0.find(c => c.id === id) || recurringToday.find(o => o.id === id) || null
  const partAnchored = (p) => {
    const src = p?.from ? partSource(p.from) : null
    if (!src) return false
    const ticked = dayCommitments0.includes(src) ? !!(src.done || (todos || {})[src.id]) : !!(todos || {})[dateKey + '_' + src.id]
    return isFixed(src) || ticked
  }
  for (const b of [...recurringToday.filter(o => o.block && o._time), ...dayCommitments0.filter(c => c.block && c.time)]) {
    const parts = visibleBlockParts(partsState, b.id)
    if (!parts.length) continue
    const base = hhmmToMins(b._time || b.time)
    const skipped = (p) => partAnchored(p) || !!(recurringExceptions || {})[occKey(partOccId(b.id, p.id), dateKey)] || deleted.includes(partOccId(b.id, p.id))
    const laid = layoutParts(parts, base, skipped)
    for (const p of parts) if (p.from && !partAnchored(p)) partHides.add(p.from)
    if (!laid.length) continue
    partLens[b.id] = laid.reduce((s, x) => s + x.dur, 0)
    for (const { part, start, dur } of laid) {
      const id = partOccId(b.id, part.id), cat = part.cat || b.cat || b.tag || 'personal'
      partsOfDay.push({ id, recurringId: id, date: dateKey, isRecurring: true, isCommitment: false, isPart: true, partOf: b.id, partOffset: start - base, partBase: base,
        cat, tag: cat, text: part.text, title: part.text, label: `${fmtTimeLabel(start)} — ${part.text}`, note: '', carry: false, routine: null, autoComplete: false,
        fixed: false, during: [], icon: part.icon || null, color: part.color || null, block: false, location: null,
        subtasks: (part.subtasks || []).map(s => ({ id: s.id, text: s.text || '' })), _time: minsToHHMM(start), _dur: dur })
    }
  }
  const templateTodosAll = [...recurringToday, ...partsOfDay]
    .filter(t => !partHides.has(t.id))
    .map(t => (partLens[t.id] ? { ...t, _dur: partLens[t.id] } : t))
    // Merge in an arrival-started timestamp (set when you reach the task's
    // location), so a located recurring task shows live progress like a one-off.
    .map(t => { const s = occStarted[occKey(t.id, dateKey)], e = occEnded[occKey(t.id, dateKey)]; return s ? { ...t, startedAt: s, startExact: !!occExact[occKey(t.id, dateKey)], ...(e ? { endedAt: e } : {}) } : t })
    // A repeating task's checklist, ticked per day ('date_id~sub' completions).
    .map(t => {
      if (!t.subtasks?.length) return t
      const subtasks = t.subtasks.map(s => ({ ...s, done: !!(todos || {})[`${dateKey}_${t.id}~${s.id}`] }))
      return { ...t, subtasks, subCount: subtasks.length, subDone: subtasks.filter(s => s.done).length }
    })
  // Keep done ones too — a finished task stays on the timeline, crossed off,
  // rather than vanishing.
  const [componentMode, setComponentMode] = useState(null) // day | saved | create
  const pickingParts = componentMode === 'day'
  // A task to open here and pick components for, once it's on the day (lib/openComponents.js).
  const [componentAsk, setComponentAsk] = useState(null)
  const { where: partPositions, hosts: partHosts, savedHosts, hostStarts, inactive: inactiveParts, partMoves = {} } = containerDayFor(dateKey)
  const reservedPartIds = new Set(Object.values(savedHosts).flatMap(host => host.parts.map(p => p.id)))
  const todayCommitmentsAll = (commitments||[]).filter(c=>c.date===dateKey).map(c => {
    const time = placedPartClock(c, partPositions[c.id])
    return time ? { ...c, time } : c
  })
  // A repeating task on this day, in the shape the block's layout reads.
  const repeatRow = id => { const o = recurringToday.find(x => x.id === id); return o ? { ...o, time: ownTime(id, o._time, timeOverrides), durationMins: o._dur } : null }
  const partSpan = (id, base) => {
    const host = partHosts[id]
    if (!host) return base
    // Around every component it holds that day, as resolveContainerDay reads them.
    return Math.max(1, Math.max(host.until ?? 0, host.end) - host.start)
  }
  // Taken off the day while Work ran over (After work, below): they wait in
  // Saved tasks until you're home, not on the timeline.
  const parkedToday = todayCommitmentsAll.filter(c => c.parked && !c.time)
  const todayCommitments = parkedToday.length ? todayCommitmentsAll.filter(c => !(c.parked && !c.time)) : todayCommitmentsAll

  // Time blocks (containers) — labeled windows that draw a soft film behind the
  // day. They aren't tasks; tasks whose start time lands inside one get its
  // film + label (see bandOf). Excluded from the task list below. Come from both
  // one-off commitments and repeating time blocks (e.g. Work every weekday).
  // A block with no explicit color inherits its category's color (the "From
  // label" choice in the editor), falling back to a neutral slate only when it
  // has no category at all — so it renders as the color shown while editing it,
  // not a fixed grey.
  const catColorOf = (catId) => (categories || []).find(x => x.id === catId)?.color || TAG_COLORS[catId] || null
  // A block can be nudged for just this day by the same day-local time override
  // the shift chooser writes for tasks — so a block (e.g. "Work") can ride along
  // when you push the rest of the day's events later. A commitment block that
  // moved for real (its own time changed) carries no override and reads its new
  // time; a recurring block moves via the override, since its template time is
  // shared across every day.
  // Filled in just below: where arriving late at a place moved what was planned
  // inside that block (see arrivalShift).
  // The day's moved times, minus the ones that can't be true any more (pinned
  // before you woke, or before you got to work): lib/fixed.js saneMoves.
  const dayStart0 = new Date(dateKey + 'T00:00:00').getTime()
  const woke0 = firstUseOn(appUse, dayStart0)
  const wokeMin0 = woke0 == null ? null : Math.round((woke0 - dayStart0) / 60000)
  const arrivedMins = (x) => { if (!x.startExact || !x.startedAt) return null; const d = new Date(x.startedAt); return d.getTime() >= dayStart0 && d.getTime() < dayStart0 + 86400000 ? d.getHours() * 60 + d.getMinutes() : null }
  const usualStart = (id) => { const o = templateTodosAll.find(x => x.id === id); return o?._time ? hhmmToMins(o._time) : null }
  const nightly = { ...timeOverrides }
  for (const o of templateTodosAll) if (nightly[o.id] != null && !o.block) nightly[o.id] = nightMins(nightly[o.id], usualStart(o.id))
  const moved = saneMoves(nightly, templateTodosAll.map(o => ({ id: o.id, base: o._time ? hhmmToMins(o._time) : null, dur: o._dur || 0, isBlock: !!o.block, arrived: o.block ? arrivedMins(o) : null })), wokeMin0)
  // A part inside a block has no time of its own: it always sits where the
  // block's order puts it (below). A time saved for one by an older shift is
  // left out, so it can't pin the part after the block or the order changes.
  for (const o of templateTodosAll) if (o.isPart) delete moved[o.id]
  // A repeating task that is a component is where its block puts it.
  Object.assign(moved, partMoves)
  // A dose you gave a time for is where you took it, not where it was planned.
  const tookAt = {}
  for (const x of [...templateTodosAll, ...todayCommitments]) {
    if (!isMedSync(x.id)) continue
    const key = x._time !== undefined ? `${dateKey}_${x.id}` : x.id
    const at = doseTakenMins({ done: (todos || {})[key] === true || (weekState || {})[key] === true || x.done === true, note: lifelogSnapshot().dayNotes?.[noteKey(dateKey, x.id)], date: dateKey })
    if (at != null) tookAt[x.id] = moved[x.id] = at
  }
  let arrivalShift = {}
  const blockStart = (id, baseMins) => partHosts[id]?.start ?? (moved[id] != null ? moved[id] : arrivalShift[id] != null ? arrivalShift[id] : baseMins)
  // A located block (Work at the office) runs on where you are, not the clock:
  // it starts when you arrived and ends when you left. Until you leave it keeps
  // its planned length from arrival. Only stamps from this same day count.
  const stampMins = (ts) => {
    if (!ts) return null
    const d = new Date(ts)
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
    return key === dateKey ? d.getHours() * 60 + d.getMinutes() : null
  }
  // Slept in: the whole movable day slides down to when the phone was first
  // picked up (lib/fixed.js wakeShifts). Worked out, never saved, so the
  // computer and the phone agree without either having to "apply" it.
  {
    const woke = firstUseOn(appUse, new Date(dateKey + 'T00:00:00').getTime())
    // A morning Bloom made later for sleep still follows you when you're up later than that.
    const forSleep = new Set(templateTodosAll.filter(o => moved[o.id] != null && movedForSleep(timeOverrides, o.id)).map(o => o.id))
    if (woke != null) {
      arrivalShift = wakeShifts(templateTodosAll.map(o => ({ id: o.id, base: forSleep.has(o.id) ? moved[o.id] : o._time ? hhmmToMins(o._time) : null, dur: o._dur || 0, moved: moved[o.id] != null && !forSleep.has(o.id), fixed: o.fixed, tag: o.tag, isBlock: !!o.block })),
        Math.round((woke - new Date(dateKey + 'T00:00:00').getTime()) / 60000))
    }
    // …and the morning itself starts when Bloom is opened (lib/morningFit.js).
    // (A block Bloom refilled this morning wasn't moved by you, so it still follows.)
    const refilled = new Set(Object.entries(partHosts).filter(([, h]) => h.auto).flatMap(([id, h]) => [id, ...h.parts.map(p => p.id)]))
    const spot = (o, base) => ({ id: o.id, title: o.title || o.text, base, at: (forSleep.has(o.id) ? arrivalShift[o.id] : null) ?? moved[o.id] ?? arrivalShift[o.id] ?? base, dur: o._dur || o.durationMins || 0, moved: moved[o.id] != null && !refilled.has(o.id) && !forSleep.has(o.id), isBlock: !!o.block })
    // Where your phone was at that minute: away from a thing's place, or not known.
    const awayFrom = (loc) => (m) => { const at = dayStart0 + m * 60000, s = (placeStops || []).filter(x => x && !x.trip && x.start <= at && (x.end ?? Infinity) >= at).at(-1); return !!s && !atPlace(s, loc) }
    const opens = appUse.filter(x => x.app === 'Bloom' && x.s >= dayStart0 && x.s < dayStart0 + 86400000).map(x => Math.floor((x.s - dayStart0) / 60000))
    arrivalShift = { ...arrivalShift, ...morningOpenShifts([
      ...templateTodosAll.filter(o => o._time && !o.isPart).map(o => ({ ...spot(o, hhmmToMins(o._time)), fixed: isFixed(o), begun: stampMins(o.startedAt),
        ...(Number.isFinite(o.location?.lat) ? { away: awayFrom(o.location) } : {}) })),
      ...todayCommitments.filter(c => c.time).map(c => ({ ...spot(c, hhmmToMins(c.time)), fixed: true, done: !!c.done })),
    ], opens) }
    for (const id of forSleep) if (arrivalShift[id] != null) delete moved[id]
  }
  // You got to Work at 9:44, not 8:30: what was planned inside Work for the
  // day (Clock In, the thaw, checking email) starts from when you got there,
  // each one later by the same amount. Only a real arrival (startExact) later
  // than planned does this; fixed things (a class) stay, and so does anything
  // you have already moved yourself today. It is worked out, not saved, so it
  // undoes itself if the arrival is corrected.
  {
    const late = [...templateTodosAll, ...todayCommitments].filter(x => x.block && x.startExact).map(x => {
      const base = x._time != null ? hhmmToMins(x._time) : x.time ? hhmmToMins(x.time) : null
      const dur = x._dur || x.durationMins || 0
      const arrived = stampMins(x.startedAt)
      if (base == null || !dur || arrived == null) return null
      const planned = moved[x.id] != null ? moved[x.id] : base
      return arrived - planned >= 10 ? { id: x.id, planned, end: planned + dur, delta: arrived - planned } : null
    }).filter(Boolean)
    if (late.length) {
      // Arriving is a harder fact than waking: inside that block it wins.
      arrivalShift = { ...arrivalShift, ...arrivalShifts(late, templateTodosAll.map(o => ({ id: o.id, base: o._time ? hhmmToMins(o._time) : null, moved: moved[o.id] != null, fixed: o.fixed, tag: o.tag }))) }
    }
  }
  // Running behind with something fixed ahead: what was slid and now lands on
  // a fixed thing goes to just after it (lib/fixed.js stepAround). Worked out,
  // never saved.
  // Something already ticked happened where it was: it is never stepped aside.
  // A block's parts ride with the block: wherever it starts today (moved by
  // you, slid by a late morning, or started when you got there), they start
  // from there, in their order. Where the block starts is read the way its
  // band is drawn (blockWindow below).
  {
    const hosts = new Map([...templateTodosAll, ...todayCommitments].filter(x => x.block).map(x => [x.id, x]))
    for (const o of templateTodosAll) {
      if (!o.isPart) continue
      const host = hosts.get(o.partOf)
      const planned = blockStart(o.partOf, o.partBase)
      const arrived = host ? stampMins(host.startedAt) : null
      const bs = arrived == null ? planned : (host.startExact || arrived < planned) ? arrived : planned
      if (bs !== o.partBase) arrivalShift = { ...arrivalShift, [o.id]: bs + o.partOffset }
      else if (arrivalShift[o.id] != null) { const { [o.id]: _, ...rest } = arrivalShift; arrivalShift = rest }
    }
  }
  if (Object.keys(arrivalShift).length) {
    const fixedToday = [
      ...templateTodosAll.filter(o => o._time && isFixed(o)).map(o => { const st = moved[o.id] != null ? moved[o.id] : hhmmToMins(o._time); return { start: st, end: st + (o._dur || 30) } }),
      ...todayCommitments.filter(c => c.time && !c.block && isFixed({ fixed: c.fixed, tag: c.cat })).map(c => ({ start: hhmmToMins(c.time), end: hhmmToMins(c.time) + (c.durationMins || 30) })),
    ]
    // The wake-up itself is never put after something: it's how the day starts.
    arrivalShift = stepAround(arrivalShift, templateTodosAll.filter(o => !(todos || {})[dateKey + '_' + o.id] && !(!o.block && isWakeUp(o.title || o.text))).map(o => ({ id: o.id, dur: o._dur || 0, isBlock: !!o.block })), fixedToday)
  }
  // The walk happened when the session it carries happened. "Walk Prince"
  // carries the MCAT walk; once that session is on the day as finished (the
  // tutor logged it at 6:44), the walk IS at 6:44, whatever time it was
  // planned for or slid to. That real time beats every other: the plan, a
  // slide, a leftover move.
  for (const o of templateTodosAll) {
    const names = cleanDuring(o.during)
    if (!names.length || !o._time || o.block) continue
    const at = moved[o.id] != null ? moved[o.id] : arrivalShift[o.id] != null ? arrivalShift[o.id] : hhmmToMins(o._time)
    const session = todayCommitments
      .filter(c => c.done && c.time && !c.block && names.some(n => matchesDuring(c.text, n)))
      .map(c => ({ c, mins: hhmmToMins(c.time) }))
      .filter(x => Math.abs(x.mins - at) <= DURING_REACH + 240)
      .sort((x, y) => Math.abs(x.mins - at) - Math.abs(y.mins - at))[0]
    if (!session) continue
    // Already overlapping where it is planned: nothing to move, and moving it
    // by a few minutes would only push it into whatever comes next.
    if (session.mins >= at && session.mins < at + (o._dur || o.durationMins || 30)) continue
    delete moved[o.id]
    arrivalShift = { ...arrivalShift, [o.id]: session.mins }
  }
  const templateTodos = templateTodosAll
  // Nothing is taken off today to catch up any more, so nothing waits in Inbox tasks for it.
  useEffect(() => { publishTakenOff([]) }, [])
  // The open app's first sighting isn't an arrival: opening Bloom at 2pm after
  // a morning at work only says you were there by then. So a sighting moves
  // the block earlier (you got in early) but never later; a Shortcut's
  // arrival (startExact) is the real time and is used as is.
  const isAfterWorkName = (x) => /^after work$/i.test(String(x || '').replace(/^~?\d{1,2}:\d{2}\s*(?:AM|PM)?\s*[—–-]\s*/i, '').trim())
  const isWorkName = (name) => /^\s*work\b/i.test(String(name || ''))
  const blockWindow = (x, id, baseMins, dur) => {
    const arrived = stampMins(x.startedAt)
    const planned = blockStart(id, baseMins)
    const s = arrived == null ? planned : (x.startExact || arrived < planned) ? arrived : planned
    const left = arrived != null || isWorkName(x.title || x.text || x.label) ? stampMins(x.endedAt) : null
    // Still there after it was due to end (today, no departure yet): it runs
    // on until now, so it doesn't read as done while you're still at work and
    // work that runs late (staining) sits inside it. Capped, in case the
    // check-in for leaving never comes.
    const stillThere = isToday && arrived != null && left == null && !x.endedAt
    // Getting in late doesn't push the end of the day out: Work planned for
    // 8:30–5:40 and reached at 9:44 still ends at 5:40, not 6:54 on top of the
    // evening. (Getting in early still ends a planned length after you arrived.)
    const due = s > planned ? Math.max(planned + dur, s + 30) : s + dur
    const end = left != null && left > s ? left
      : stillThere ? Math.min(Math.max(due, now), due + STAY_LATE_CAP_MINS)
      : due
    return { start: s, end, plannedEnd: due, located: arrived != null, stillThere, leftAt: left != null && left > s ? left : null }
  }
  // The length you made it for today only (components/MomentNote.jsx), wherever
  // the day is worked out, so a shortened task isn't its old length again as
  // soon as something lands in the time that came free.
  const lenToday = (id, dur) => (Number.isFinite(timeOverrides['len:' + id]) ? timeOverrides['len:' + id] : dur)
  // One that ran over (finishStarted): what comes after was planned to follow it,
  // so the extra minutes don't make it a block around them.
  const plannedLen = (id, dur) => Math.min(lenToday(id, dur), timeOverrides['ran:' + id] ?? Infinity)
  // An event with something scheduled inside it becomes a block for the day,
  // so what's inside nests in it (see lib/autoBlocks.js). Read off the day as
  // it stands — including any times moved for just today.
  const inRoutine = (x) => !!x.routine && (routines || []).some(r => r.id === x.routine)
  // Something riding inside another task (lib/during.js) is not an event of
  // its own here: it neither becomes a container nor turns its host into one.
  const riding = duringPairs([
    ...todayCommitments.filter(c => c.time && !c.block && !(currentOpenTimer(c) && c.openEndedTimer.endAt == null)).map(c => ({ id:c.id, title:c.text, mins:blockStart(c.id, hhmmToMins(c.time)), dur:lenToday(c.id, c.durationMins || 0), during:c.during })),
    ...templateTodos.filter(o => o._time && !o.block).map(o => ({ id:o.id, title:o.title || o.text, mins:blockStart(o.id, hhmmToMins(o._time)), dur:lenToday(o.id, o._dur || 0), during:o.during })),
  ])
  // A session logged as finished logs the walk it rode in: the host counts as
  // done once anything riding in it is, unless you unticked it yourself.
  const hostLogged = new Set([...riding].filter(([g]) => {
    const c = todayCommitments.find(x => x.id === g)
    return c ? !!((todos || {})[c.id] || (weekState || {})[c.id] || c.done) : !!((todos || {})[`${dateKey}_${g}`] || (weekState || {})[`${dateKey}_${g}`])
  }).map(([, h]) => h))
  // Where each thing happens, when its name or note says (lib/placeClash.js):
  // the lab, Bravo, out for coffee. Two things in different places never nest.
  const placeKeyOf = (x) => { if (x.block) return null; const p = placeOf(x); return p ? p.key : null }
  // While you're picking a component every task is drawn as itself, so it can be
  // tapped, and one that is a component stays a task.
  // One split around an appointment (`part:`) isn't around it any more.
  const isCut = (id) => timeOverrides['part:' + id] > 0
  const autoBlocks = pickingParts ? new Set() : autoBlockIds([
    ...todayCommitments.filter(c => c.time && !currentOpenTimer(c) && !riding.has(c.id)).map(c => ({ id:c.id, start:blockStart(c.id, hhmmToMins(c.time)), dur:plannedLen(c.id, c.durationMins || 0), block:!!c.block, inRoutine:inRoutine(c), ownSteps:isCut(c.id) || reservedPartIds.has(c.id) || hasOwnSteps(c.id, c.subtasks), place:placeKeyOf(c) })),
    ...templateTodos.filter(o => o._time && !riding.has(o.id)).map(o => ({ id:o.id, start:blockStart(o.id, hhmmToMins(o._time)), dur:plannedLen(o.id, o._dur || 0), block:!!o.block, inRoutine:inRoutine(o), ownSteps:isCut(o.id) || reservedPartIds.has(o.id) || hasOwnSteps(o.id, o.subtasks, true), place:placeKeyOf(o) })),
  ])
  // One you gave components holds them, like a time block, on the days it has them.
  if (!pickingParts) for (const id of Object.keys(partHosts)) autoBlocks.add(id)
  const isBlockLike = (x) => !!x.block || autoBlocks.has(x.id)
  const blocks = [
    ...todayCommitments.filter(c => isBlockLike(c) && c.time && (c.durationMins || partHosts[c.id]))
      .map(c => { const w = blockWindow(c, c.id, hhmmToMins(c.time), partSpan(c.id, lenToday(c.id, c.durationMins))); return { id:c.id, label:(c.text||'').trim(), color: c.color || catColorOf(c.cat) || '#8AA0B8', icon: c.icon || (partHosts[c.id] ? shownIconFor(c.text || '', null, (categories || []).find(x => x.id === (c.cat))?.icon) : null), cat: c.cat || null, isCommitment:true, auto: autoBlocks.has(c.id), autoComplete: !!c.autoComplete, fixed: c.fixed, routine: c.routine || null,
        ...w } }),
    ...templateTodos.filter(o => isBlockLike(o) && o._time && (o._dur || partHosts[o.id]))
      .map(o => { const w = blockWindow(o, o.id, hhmmToMins(o._time), partSpan(o.id, lenToday(o.id, o._dur))); return { id:o.id, label:(o.title||o.text||'').trim(), color: o.color || catColorOf(o.cat || o.tag) || '#8AA0B8', icon: o.icon || (partHosts[o.id] ? shownIconFor(o.title || o.text || '', null, (categories || []).find(x => x.id === (o.cat || o.tag))?.icon) : null), cat: o.cat || o.tag || null, isCommitment:false, auto: autoBlocks.has(o.id), autoComplete: !!o.autoComplete, fixed: o.fixed, routine: o.routine || null,
        ...w } }),
  ]
  // Two blocks with the same name whose times overlap are one block seen
  // twice (After Work as a repeating block and a copy made for today): show
  // one, from the earlier start to the later end, not two fighting bands. The
  // one kept is the one that starts first; the other is only hidden here.
  for (let i = 0; i < blocks.length; i++) {
    for (let j = blocks.length - 1; j > i; j--) {
      const a = blocks[i], b = blocks[j]
      const name = a.label.toLowerCase()
      if (!name || name !== b.label.toLowerCase() || !(a.start < b.end && b.start < a.end)) continue
      const keep = a.start <= b.start ? a : b, drop = keep === a ? b : a
      keep.start = Math.min(a.start, b.start); keep.end = Math.max(a.end, b.end)
      keep.dupes = [...(keep.dupes || []), drop.id, ...(drop.dupes || [])]
      blocks[i] = keep; blocks.splice(j, 1)
    }
  }
  // The Sleep band follows what you recorded for that night (lib/sleep.js):
  // the bedtime you logged or when you saved Goodnight, and the wake-up you
  // logged. With nothing recorded it stays where it was planned.
  const night0 = new Date(dateKey + 'T00:00:00').getTime(), slept = sleepSpans(appUse, { from: night0, to: night0 + 86400000 }, nights)
  const sleptFor = (b) => slept.find(z => z.night === (b.start < 720 ? night0 : night0 + 86400000)) || null
  for (const b of blocks) {
    if (!isSleepItem(b)) continue
    const eve = b.start < 720 ? addDays(dateKey, -1) : dateKey
    b.sleepSaid = sleepBandRecord(eve, nights, sleepBadges, sleptFor(b))
    const w = sleepBandWindow(b, eve, nights, sleepBadges, night0, sleptFor(b))
    // Only a wake-up you logged outranks the next task; one seen on the phone doesn't.
    if (w) { b.wakeRecorded = w.end !== b.end && nights.find(n => n.date === eve)?.wakeSrc === 'you'; b.start = w.start; b.end = w.end; b.plannedEnd = w.end; b.sleepRecorded = true }
  }
  // Sleep ends at your next task (Dec 17: the morning routine was moved to
  // 5:30 and Sleep still ran to 7:00 over it). A wake-up you recorded still
  // wins. Worked out, not saved.
  for (const b of blocks) {
    if (!isSleepItem(b) || b.wakeRecorded || b.start >= 720 || b.end > 1440) continue
    const next = sleepEndAt(b, [
      ...blocks.filter(x => x !== b && !isSleepItem(x)).map(x => x.start),
      // Times your phone logged (a ride, an app) aren't plans, so they don't end it.
      ...todayCommitments.filter(c => c.time && !c.block && !isSleepItem(c) && !/^c-(app|pl)-/.test(String(c.id))).map(c => blockStart(c.id, hhmmToMins(c.time))),
      ...templateTodos.filter(o => o._time && !o.block && !isSleepItem(o)).map(o => blockStart(o.id, hhmmToMins(o._time))),
    ])
    if (next != null) { b.end = next; b.plannedEnd = next; b.endsAtNext = true }
  }
  // You left work, by what your phone logged: a car or bus ride from your
  // check-ins, well into the workday, with no tap to leave. Work ends when
  // the way home you planned began (the 6:15 bus that led to the 6:36 drive),
  // or when the ride began if none was planned. Without this, Work ran on all
  // evening with no one there: the bus home was redrawn after "now", and
  // walking Prince counted as still being at work, so the evening was taken
  // off the day again. Worked out, not saved.
  if (isToday) for (const b of blocks) {
    if (b.leftAt != null || !/^\s*work\b/i.test(b.label || '')) continue
    const due = b.plannedEnd ?? b.end
    const from = Math.min(due - 60, b.start + LEFT_BY_RIDE_AFTER)
    const rides = todayCommitments.filter(c => c.done && c.time && !c.block && LOGGED_RIDE.test(String(c.text || '')))
      .map(c => hhmmToMins(c.time)).filter(m => m >= from && m > b.start && m <= now)
    if (!rides.length) continue
    const ride = Math.min(...rides)
    const way = todayCommitments.filter(c => c.time && !c.block && COMMUTE_WORDS.test(String(c.text || '')) && !LOGGED_RIDE.test(String(c.text || '')))
      .map(c => hhmmToMins(c.time)).filter(m => m >= from && m > b.start && m <= ride && m >= ride - 90)
    b.leftAt = way.length ? Math.min(...way) : Math.floor(ride)
    b.end = b.leftAt
    b.stillThere = false
    b.leftByRide = true
  }
  // What comes after a place starts when you leave it. "After Work" is planned
  // for 5:45, but if you walked out at 4:39 your evening began at 4:39: the
  // bus home is part of it, not a gap before it. So a block you made that is
  // planned to follow a block you were at (within an hour before its planned
  // end, two hours after) begins the moment you left. Its end stays where it
  // was. Fixed blocks, and ones that only became blocks by holding something,
  // are left alone. Worked out, not saved.
  for (const w of blocks) {
    if (!w.located || w.leftAt == null) continue
    for (const b of blocks) {
      // A manual same-day move wins over an inferred departure time.
      if (b === w || isAfterWorkName(b.label) || b.located || b.auto || moved[b.id] != null || isFixed({ fixed: b.fixed, tag: b.cat })) continue
      if (b.start < w.plannedEnd - 60 || b.start > w.plannedEnd + 120) continue
      if (w.leftAt >= b.end - 15 || Math.abs(w.leftAt - b.start) < 5) continue
      b.plannedStart = b.start; b.start = w.leftAt
    }
  }
  // Work past its planned end today and not marked done: you're still there,
  // so Work runs on to the next five-minute mark (the now line sits inside
  // it) and everything after it waits behind it (see the catch-up below).
  // Capped like a stay-late, in case you never mark it done. Worked out, not
  // saved; plannedEnd keeps when it was meant to end.
  const liveWorkEnd = (Math.floor(now / 5) + 1) * 5
  for (const b of blocks) {
    if (!isToday || !/^\s*work\b/i.test(b.label || '')) continue
    const planned = b.plannedEnd ?? b.end
    if (planned == null || now < planned) continue
    // Your phone says you left: Work ended then, whatever was planned in it.
    if (b.leftAt != null) continue
    const key = b.isCommitment ? b.id : dateKey + '_' + b.id
    const source = b.isCommitment ? todayCommitments.find(c => c.id === b.id) : null
    if (source?.done || (todos || {})[key] || (weekState || {})[key]) continue
    // Something you planned inside Work that runs past its end (the stain you
    // put in at 4:15 for two hours) keeps you there until it ends, unless you
    // ticked it off.
    let until = liveWorkEnd
    for (const c of todayCommitments) {
      if (c.id === b.id || c.block || !c.time || !(c.durationMins > 0)) continue
      const cs = hhmmToMins(c.time), ce = cs + c.durationMins
      if (cs < b.start || cs >= planned || ce <= planned) continue
      if ((todos || {})[c.id] || (weekState || {})[c.id] || c.done) continue
      until = Math.max(until, ce)
    }
    for (const o of templateTodos) {
      if (o.id === b.id || o.block || !o._time || !(o._dur > 0)) continue
      const os = hhmmToMins(o._time), oe = os + o._dur
      if (os < b.start || os >= planned || oe <= planned) continue
      if ((todos || {})[dateKey + '_' + o.id] || (weekState || {})[dateKey + '_' + o.id]) continue
      until = Math.max(until, oe)
    }
    b.plannedEnd = planned
    b.overrun = true
    b.end = Math.max(b.end, Math.min(until, planned + STAY_LATE_CAP_MINS))
  }
  // An automatic, unstarted evening must not appear to begin while Work
  // is still open, even with no commute and no other tasks to park. Only
  // change the display; the original remains available to "Yes, I've left".
  const hiddenAfterWork = []
  if (isToday) {
    const work = blocks.filter(b => isWorkName(b.label)).map(b => {
      const source = b.isCommitment ? todayCommitments.find(c => c.id === b.id) : null
      const key = b.isCommitment ? b.id : dateKey + '_' + b.id
      return { ...b, done: !!(source?.done || (todos || {})[key] || (weekState || {})[key]) }
    })
    const sourceFor = (b) => (b.isCommitment ? todayCommitments : templateTodos).find(c => c.id === b.id)
    const alreadyStarted = (() => {
      try { return localStorage.getItem('bloom_afterwork_started_' + dateKey) === '1' } catch { return false }
    })()
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i]
      if (!isAfterWorkName(b.label)) continue
      const source = sourceFor(b)
      const key = b.isCommitment ? b.id : dateKey + '_' + b.id
      // A checked or actually observed occurrence, any explicit start, the
      // evening's manual start, and fixed commitments all beat inference.
      const protectedStart = alreadyStarted || /^c-afterwork-/.test(String(b.id))
        || Number.isFinite(timeOverrides[b.id]) || moved[b.id] != null
        || b.located || b.leftAt != null || source?.startExact || source?.startedAt || source?.endedAt
        || currentOpenTimer(source) || source?.done || (todos || {})[key] || (weekState || {})[key]
        || !!source?.person || isFixed({ fixed: b.fixed, tag: b.cat })
      if (protectedStart) continue
      const display = afterWorkWindow(b, { work, now, parked: parkedToday.length > 0 })
      if (display.wait) {
        hiddenAfterWork.push(...blocks.splice(i, 1))
      } else if (display.start !== b.start) {
        b.plannedStart = b.start
        b.start = display.start
        b.end = display.end
      }
    }
  }
  // A block always surrounds its parts (Vivian, Dec 17): if a part was stepped
  // past something fixed, or the block's start or end was read from where you
  // were, the band stretches to hold them all.
  for (const b of blocks) {
    const ids = new Set([b.id, ...(b.dupes || [])])
    const mine = templateTodos.filter(o => o.isPart && ids.has(o.partOf))
    if (!mine.length) continue
    const at = (o) => arrivalShift[o.id] != null ? arrivalShift[o.id] : hhmmToMins(o._time)
    const lo = Math.min(...mine.map(at)), hi = Math.max(...mine.map(o => at(o) + (o._dur || 0)))
    if (lo < b.start && !(isAfterWorkName(b.label) && Number.isFinite(b.plannedStart))) b.start = lo
    if (hi > b.end) { b.end = hi; if (b.plannedEnd != null && b.plannedEnd < hi) b.plannedEnd = hi }
  }
  // Nesting: a block that sits wholly inside another's window (lunch inside a
  // study block) is filed under it, the way a task in its window is. Its parent
  // is the tightest block around it; two blocks with the exact same window nest
  // in the order they're listed, so it never loops.
  const blockRank = (b) => [b.end - b.start, -blocks.indexOf(b)]
  const encloses = (p, b) => {
    if (p === b || p.start > b.start || b.end > p.end) return false
    const [ps, pi] = blockRank(p), [bs, bi] = blockRank(b)
    return ps > bs || (ps === bs && pi > bi)
  }
  // An event that's still going when the next block starts swallows it:
  // staining 4:40–8:25 holds After Work from 5:45, and stretches to cover it,
  // so the evening reads as nested in the run-over rather than beside it.
  // (Not a located block — Work's end is when you actually left.)
  // Two of the same name (Work and a stale copy of Work) are a duplicate, not
  // a run-over — those stay side by side, flagged as overlapping.
  // …but only a real run-over: most of the later block has to fall inside it.
  // A 50-minute morning routine brushing the start of a three-hour thaw, or a
  // thaw that began a few minutes before Work did, is two things overlapping,
  // not one holding the other. Without this the stretch below chained (morning
  // → thaw → work → evening) and a morning block ended up "overlapping" the
  // night. And a block you were at (Work) is never swallowed: it is the frame.
  // And only a block you made is swallowed: two events that became blocks by
  // holding something (a reception 11–3, a lab run 12–5) overlap side by side.
  // Work that is only running over (you're still there) doesn't swallow the
  // evening: that stretched it to 10 PM and dragged the bus with it.
  const swallows = (p, b) => p !== b && !p.located && !b.located && !b.auto && !p.overrun && p.start < b.start && b.start < p.end && b.end > p.end
    && (b.end - p.end) < (p.end - p.start)
    && p.label.toLowerCase() !== b.label.toLowerCase()
  for (const b of blocks) {
    const around = blocks.filter(p => encloses(p, b) || swallows(p, b))
    // The closest one: started most recently, then the tightest.
    around.sort((x, y) => y.start - x.start || (x.end - x.start) - (y.end - y.start) || blocks.indexOf(y) - blocks.indexOf(x))
    b.parentId = around[0]?.id ?? null
  }
  // Stretch each swallowing event over what it swallowed, innermost first.
  for (const b of [...blocks].sort((x, y) => y.start - x.start)) {
    const p = blocks.find(q => q.id === b.parentId)
    if (p && b.end > p.end) { p.ownEnd ??= p.end; p.end = b.end }
  }
  const blockById = (id) => blocks.find(b => b.id === id) || null
  // The block's ancestors, outermost first.
  const ancestorsOf = (b) => {
    const out = []
    for (let p = blockById(b?.parentId); p && out.length < blocks.length; p = blockById(p.parentId)) out.unshift(p)
    return out
  }
  const depthOf = (b) => ancestorsOf(b).length
  // Of two blocks that both hold a moment, which one it belongs in: the more
  // deeply nested; then a block you made (After Work) over a long task that
  // only became a block because something fell inside it (staining that ran
  // into the evening); then the one that started most recently.
  const betterHolder = (b, best) => {
    if (!best) return true
    const d = depthOf(b) - depthOf(best)
    if (d) return d > 0
    if (!!b.auto !== !!best.auto) return !b.auto
    return b.start > best.start
  }
  // The innermost block whose window holds a moment — what a task starting then
  // is filed under.
  const blockAt = (mins) => {
    if (mins == null) return null
    let best = null
    for (const b of blocks) if (mins >= b.start && mins < b.end && betterHolder(b, best)) best = b
    return best
  }
  // The innermost block wholly holding a stretch of time (for tinting a gap).
  const blockAround = (start, end) => {
    let best = null
    for (const b of blocks) if (start >= b.start && end <= b.end && betterHolder(b, best)) best = b
    return best
  }
  // A block and everything it's nested in — whether `ancestorId` is `b` or holds it.
  const withinBlock = (b, ancestorId) => !!b && (b.id === ancestorId || ancestorsOf(b).some(a => a.id === ancestorId))
  const outerTintsOf = (b) => b ? ancestorsOf(b).map(a => a.color) : null
  // Blocks that overlap without one holding the other (Work 8:30–5 and Work
  // 9:10–5:40) would otherwise hide each other: only one film is drawn per
  // row. So a stretch covered by more than one block draws its film darker,
  // one step per extra block, and each band says what it overlaps. (Nested
  // blocks already stack their films, so they don't count twice.)
  const relatedBlocks = (a, b) => a === b || withinBlock(a, b.id) || withinBlock(b, a.id)
  const overlapsWith = (b) => blocks.filter(o => !relatedBlocks(o, b) && o.start < b.end && o.end > b.start)
  const filmOpacity = (start, end, holder) => {
    const e = end != null && end > start ? end : start + 1
    const others = blocks.filter(o => o.start < e && o.end > start && !(holder ? relatedBlocks(o, holder) : false)).length
    const extra = holder ? others : Math.max(0, others - 1)
    return BLOCK_FILM_OPACITY + 0.2 * extra
  }
  // Blocks recast as shiftable candidates, shaped like timeline tasks so the
  // shift chooser can list them and applyTimeShift can move them alongside tasks.
  const blockShiftItems = () => blocks.map(b => ({
    id: b.id, _mins: b.start, _dur: b.end - b.start, _time: minsToHHMM(b.start),
    title: b.label, label: b.label, tag: b.cat, isCommitment: b.isCommitment, fixed: b.fixed,
    isBlock: true, routine: null, auto: !!b.auto, located: !!b.located,
  }))
  // The block a part sits in, as the shift tools see it (null if it isn't drawn).
  const blockRowOf = (id) => blockShiftItems().find(b => b.id === id) || null
  // A block whose window has fully passed today reads as "done" — and folds up
  // on its own (like a finished routine) unless the user has explicitly set it
  // open/closed. An explicit toggle (in collapsedBlocks) always wins.
  // Work itself (a block or task named Work), as opposed to tasks done at work.
  const isWorkItem = (t) => /^\s*work\b/i.test(String((t && (t.title || t.label || t.text)) || '').replace(/^\s*\d{1,2}:\d{2}\s*(AM|PM)?\s*[—-]\s*/i, ''))
  // Past its end today. Work isn't: it stays open until you mark it done (see
  // workRunsOver below).
  const blockPastWindow = (b) => isToday && b.end != null && now >= b.end && !workRunsOver(b)
  const isBlockCollapsed = (b) => pickingParts ? false : (b.id in collapsedBlocks) ? !!collapsedBlocks[b.id] : blockPastWindow(b)
  // Add a task inside a block — a "folder" for a slice of the day. Opens the add
  // sheet pre-scheduled at the tapped time (kept inside the block's window) and
  // pre-labeled with the block's own category, so events land in the window;
  // one dragged outside is just an ordinary task with that label.
  const addInBlock = (b, atMins) => {
    const t = Math.max(b.start, Math.min(b.end - 1, atMins ?? b.start))
    setAddPreset({ time: minsToHHMM(t), cat: b.cat || '' })
    setAddingTask(true)
  }
  // Tapping a free-time gap's "Add Task" fills that break with a new task —
  // pre-scheduled to occupy the window minus a TRANSITION_MIN cushion before it
  // (after the previous task ends) and after it (before the next task starts),
  // so the day always leaves breathing room to move between things. The Add
  // sheet opens pre-timed and pre-sized; you just name it. When the gap is too
  // short for two full cushions, they shrink evenly rather than overrun.
  // Time that has already gone by (a whole break, or the part of one so far): the
  // add sheet opens on exactly that stretch, and what you save is marked done.
  const fillGap = (gapStart, gapEnd) => {
    setAddPreset({ time: minsToHHMM(gapStart), dur: Math.max(1, Math.floor(gapEnd - gapStart)), done: true })
    setAddingTask(true)
  }
  const addInGap = (gapStart, gapEnd) => {
    const gap = gapEnd - gapStart
    const MIN_TASK = 10
    let buffer = TRANSITION_MIN
    if (gap - 2 * buffer < MIN_TASK) buffer = Math.max(0, Math.floor((gap - MIN_TASK) / 2))
    const start = gapStart + buffer
    const dur = Math.max(MIN_TASK, gap - 2 * buffer)
    setAddPreset({ time: minsToHHMM(start), dur })
    setAddingTask(true)
  }
  // The "band" behind a task row: a containing time block wins, else its routine
  // group. Returns { id, tint, label } or null.
  const bandOf = (t) => {
    if (t && t._mins != null) {
      const host = partPositions[t.id]?.host
      const b = (host && blocks.find(x => x.id === host)) || blockAt(t._mins)
      if (b) return { id:'blk-'+b.id, tint:b.color, label:b.label, block:b }
    }
    if (t && t.routine) { const r = (routines||[]).find(x=>x.id===t.routine); if (r) return { id:'rt-'+r.id, tint:r.tint, label:null } }
    return null
  }

  const isDoneCheck = (id, isCommitment) => isCommitment
    ? !!(todos[id]||weekState[id])
    : !!(todos[dateKey+'_'+id]||weekState[dateKey+'_'+id])

  // ── The pile waiting after a stretch away ────────────────────
  // Coming back from a depressive or manic streak, the days you were gone are
  // still holding everything you didn't do, and the first thing the app shows
  // you is a column of OVERDUE. That is the opposite of a way back in. So the
  // catch-up sheet can offer to let those days go — and these two are what it
  // offers from: what is actually still sitting there, and the clearing of it.
  //
  // Today is deliberately excluded. Today is the day you're getting back into;
  // its tasks are yours to do, not something to sweep up.
  const dayDeletions = (key) => { try { return JSON.parse(localStorage.getItem('vivian_deleted_' + key) || '[]') } catch { return [] } }
  const unfinishedOn = (keys) => {
    const out = []
    for (const key of keys || []) {
      if (!key || key >= today) continue
      const gone = dayDeletions(key)
      const dayOccs = recurringOccurrencesForDate(recurringTasks, key, recurringExceptions)
      const autoOn = autoBlockIds([
        ...(commitments || []).filter(c => c.date === key && c.time).map(c => ({ id:c.id, start:hhmmToMins(c.time), dur:c.durationMins || 0, block:!!c.block, ownSteps:hasOwnSteps(c.id, c.subtasks) })),
        ...dayOccs.filter(o => o._time).map(o => ({ id:o.id, start:hhmmToMins(o._time), dur:o._dur || 0, block:!!o.block, ownSteps:hasOwnSteps(o.id, o.subtasks, true) })),
      ])
      for (const c of commitments || []) {
        if (c.date !== key || c.block || autoOn.has(c.id) || gone.includes(c.id)) continue
        if (currentOpenTimer(c) && c.openEndedTimer.endAt == null) continue
        if (todos[c.id] || weekState[c.id] || c.done) continue
        out.push({ key, id: c.id, isCommitment: true, text: c.text || 'task' })
      }
      for (const o of dayOccs) {
        if (o.block || autoOn.has(o.id) || gone.includes(o.id)) continue
        if (todos[key + '_' + o.id] || weekState[key + '_' + o.id]) continue
        out.push({ key, id: o.recurringId || o.id, localId: o.id, isRecurring: true, text: o.title || o.text || 'task' })
      }
    }
    return out
  }
  // Let them go. A one-off is deleted (each registers its own undo, exactly as
  // clearing a block's tasks does), a repeating one is skipped for that date
  // only — its template and every other day are untouched — and a legacy local
  // one joins that day's deleted list. Nothing is marked "done": these were not
  // done, and saying so would be a lie told to make a number look better.
  const releaseDays = (keys) => {
    const items = unfinishedOn(keys)
    if (!items.length) return 0
    const localByDay = {}
    for (const t of items) {
      if (t.isCommitment) deleteCommitment && deleteCommitment(t.id)
      else if (t.isRecurring && skipRecurringOccurrence) skipRecurringOccurrence(t.id, t.key)
      else (localByDay[t.key] = localByDay[t.key] || []).push(t.localId || t.id)
    }
    for (const [key, ids] of Object.entries(localByDay)) {
      const next = [...dayDeletions(key), ...ids]
      try { localStorage.setItem('vivian_deleted_' + key, JSON.stringify(next)) } catch {}
      if (key === viewDate) setDeleted(next)
      pushUndo?.('let go of a task', () => {
        const back = dayDeletions(key).filter(id => !ids.includes(id))
        try { localStorage.setItem('vivian_deleted_' + key, JSON.stringify(back)) } catch {}
        if (key === viewDate) setDeleted(back)
      })
    }
    if (appendLog) appendLog({
      date: today, dateLabel: dayLabel(today),
      label: `Let go of ${items.length} thing${items.length > 1 ? 's' : ''} from the days away`,
      tag: 'deleted', ts: new Date().toISOString(),
    })
    return items.length
  }

  // Whether a stored check/uncheck record exists (vs. no record at all). A
  // routine task with no record auto-completes once its time has passed; an
  // explicit tap (check or uncheck) always wins over that default.
  const routineIds = new Set((routines||[]).map(r=>r.id))
  const hasCompletionRecord = (task) => task.isCommitment ? (task.id in (todos||{})) : ((dateKey+'_'+task.id) in (todos||{}))
  const inAnyBlock = (task) => task._mins != null && (!!partPositions[task.id] ||
    blocks.some(b => !partHosts[b.id] && b.id !== task.id && task._mins >= b.start && task._mins < b.end))
  const isPastDay = viewDate < today
  const dayStartMs = new Date(dateKey + 'T00:00:00').getTime()
  const wokeMs = firstUseOn(appUse, dayStartMs)
  const bandVeil = (a, b, base) => { const lk = taskLook({ startMs: dayStartMs + a * 60000, endMs: dayStartMs + b * 60000 }, wlCheckins); return lk ? veilCss(lk, BAND_VEIL, base) : null }
  // Ticked by you (or by something you answered), as opposed to ticked by the
  // clock because its time went by. Only the first stays put when the day shifts.
  const tickedByHand = (task) => hasCompletionRecord(task) && isDoneCheck(task.id, task.isCommitment)
  const notDoneNote = (task) => (task && (lifelogSnapshot().dayNotes || {})[noteKey(dateKey, task.id)]) || null
  const saidIt = (task) => saidNotDone(notDoneNote(task))
  // Said of the task, or of the block it is in when nothing was said of the
  // task itself (lib/notDone.js missedBelow).
  const inMissedBlock = (task) => !!task && task._mins != null && !task.isBlockBand && !task.isBlock && blocks.some(b => b.id !== task.id && saidIt(b)
    && (partPositions[task.id] ? partPositions[task.id].host === b.id : task._mins >= b.start && task._mins < b.end))
  const markedNotDone = (task) => saidIt(task) || (inMissedBlock(task)
    && missedBelow(true, { done: hasCompletionRecord(task) && isDoneCheck(task.id, task.isCommitment), dose: isMedSync(task.id) }))
  const behindJar = useBehindJar()
  const waitsOnSteps = (task) => stepsWait(task.subtasks, undefined, { autoComplete: task.autoComplete === true })
  // A block you gave components isn't over while one of them waits for you: a
  // task with a step open, or a dose with no answer.
  const partsWait = (id) => tasksWithStatus.some(t => !t._slot && partPositions[t.id]?.host === id && !settled(t) && (waitsOnSteps(t) || isMedSync(t.id)))
    || blocks.some(b => b.id !== id && partPositions[b.id]?.host === id && !saidIt(b) && !hasCompletionRecord(blockAsTask(b)) && partsWait(b.id))
  const effectiveDone = (task) => {
    if (task.openEndedTimer && task.openEndedTimer.endAt == null) return false
    if (hasCompletionRecord(task)) return isDoneCheck(task.id, task.isCommitment)
    if (hostLogged.has(task.id)) return true
    if (markedNotDone(task)) return false
    // A medication is never assumed taken: it's ticked when you tick it, or
    // when you answer "yes" / "taking it now" to Bloom's "Did you take it?"
    // (lib/medCheck.js). Until then it stays open.
    if (isMedSync(task.id)) return false
    // A step still open, or a block with something in it still open: the clock
    // never ticks it, on any day (lib/stepList.js stepsWait). It waits for your
    // tap: one for done, two for "Didn't get to it".
    if (waitsOnSteps(task) || (task.isBlockBand && partsWait(task.id))) return false
    // No record: a task auto-completes once its window has passed when it opts
    // in explicitly (task.autoComplete), belongs to a routine, or lives inside
    // a time block. The explicit flag lets tasks outside any routine do this too.
    // Work is never ticked by the clock: you are still there until you say
    // you've left (Vivian, 2026-12-10, still at work at 5:30).
    if (isWorkItem(task) && !isPastDay) return false
    // Planned after Work, and Work is still going: it can't have happened
    // yet, whatever the clock says (Drive home ticked itself at 5:35).
    { const workEnd = openWorkEnd(); if (workEnd != null && task._mins != null && task._mins >= workEnd && !isFixed(task)) return false }
    const autoRoutine = task.routine && routineIds.has(task.routine)
    if ((task.autoComplete === true || autoRoutine || inAnyBlock(task)) && task._mins!==null) {
      // Today: done once the task's own window has passed. A past day is wholly
      // over, so every such task auto-completes (matching how it looked at the
      // end of that day). A future day: nothing has happened yet.
      // …unless the check-ins have you somewhere else doing something else
      // for the whole of it (at the climbing gym through "Walk Prince"): then
      // the clock doesn't get to tick it. Tap it if it did happen.
      const end = task._lastEnd ?? (task._mins + (task._dur || 0))
      if ((nowHere != null ? nowHere >= end : isPastDay) && !task.isBlockBand
        && elsewhereDuring(placeStops, dayStartMs + task._mins * 60000, dayStartMs + end * 60000, { ownPlace: task.location })) return false
      // …and not when the phone says you were still asleep: it was first
      // picked up after this had already ended.
      if (wokeMs != null && dayStartMs + end * 60000 <= wokeMs) return false
      if (nowHere != null) return nowHere >= end
      return isPastDay
    }
    return false
  }

  // An event that became a block keeps its checkbox, read exactly as it would
  // be as a task: an explicit tick wins; otherwise only its own auto-complete,
  // its routine, or a block it sits inside ticks it by the clock.
  const blockAsTask = (b) => ({ isBlockBand:true, id:b.id, title:b.label, isCommitment:b.isCommitment, _mins:b.start, _dur:b.end - b.start, autoComplete:b.autoComplete, routine:b.routine })
  // Work running past its planned end: today, past the end, and not marked
  // done. Until you mark it done (or tap Start now on what comes next), the
  // evening after it waits instead of going overdue one item at a time.
  const workRunsOver = (b) => !!b && isToday && isWorkItem({ title: b.label }) && (b.plannedEnd ?? b.end) != null && now >= (b.plannedEnd ?? b.end)
    && !saidIt(b) && !(hasCompletionRecord(blockAsTask(b)) && isDoneCheck(b.id, b.isCommitment))
  const openWorkEnd = () => {
    const over = blocks.filter(workRunsOver)
    return over.length ? Math.min(...over.map(b => b.plannedEnd ?? b.end)) : null
  }
  // Work ends now, with how to undo that.
  const endWorkNow = (b) => {
    if (!b.isCommitment || !updateCommitment) return
    const was = (commitments || []).find(c => c.id === b.id)?.durationMins ?? null
    updateCommitment(b.id, { durationMins: Math.max(1, Math.round(now - b.start)) })
    pushUndo?.(`ended “${b.label}”`, () => { updateCommitment(b.id, { durationMins: was }) })
  }
  // You marked Work done after its end: it ends now. What comes after it has
  // already been moving along behind it (the catch-up below); anything still
  // planned before now moves to now.
  // One Undo for all of it: the tick, the length, and what moved.
  const finishWork = (b) => asOneUndo(() => {
    const markDone = !(hasCompletionRecord(blockAsTask(b)) && isDoneCheck(b.id, b.isCommitment))
    syncToggle(b.id, b.label, b.cat, b.isCommitment ? null : dateKey, markDone)
    if (markDone && workRunsOver(b)) {
      const from = (b.plannedEnd ?? b.end) - 0.5
      const delta = catchUpDelta(slideItems(b.id), { from, pivotId: b.id, to: Math.ceil(now) })
      if (delta > 0) slideRestLater({ id: b.id, title: b.label, label: b.label, _mins: b.start, routine: null }, from, delta)
      endWorkNow(b)
    }
  })
  // Starting something planned after Work while Work runs over means you've
  // left: Work ends now and is marked done, without moving anything (the
  // start itself moves what it needs to).
  const leaveWorkFor = (task) => {
    if (!task || task._mins == null || isWorkItem(task)) return false
    let left = false
    for (const b of blocks) {
      if (!b.overrun || !workRunsOver(b) || task._mins < (b.plannedEnd ?? b.end)) continue
      asOneUndo(() => {
        syncToggle(b.id, b.label, b.cat, b.isCommitment ? null : dateKey, true)
        endWorkNow(b)
      })
      left = true
    }
    return left
  }
  const autoBlockDone = (b) => effectiveDone(blockAsTask(b))
  const toggleAutoBlock = (b) => syncToggle(b.id, b.label, b.cat, b.isCommitment ? null : dateKey, !autoBlockDone(b))

  // Apply time overrides to task labels. Commitments carry their real start
  // time (_time) and are updated directly, so overrides only apply to the
  // local template/custom todos that have no stored time — otherwise a stale
  // override would fight the real time and scramble the ordering.
  const applyOverrides = (tasks) => tasks.map(t=>{
    const ov = t.isCommitment ? (t._slot ? undefined : tookAt[t.id]) : (moved[t.id] !== undefined ? moved[t.id] : arrivalShift[t.id])
    if (ov !== undefined) {
      // Move both the shown label and the authoritative start time, so a
      // rescheduled recurring/local task actually re-sorts on the timeline
      // (taskMins prefers _time when present).
      return { ...t, label: shiftLabelTime(t.label, ov), _time: rowClock(ov) }
    }
    return t
  })
  // A task's authoritative start minutes: commitments from their stored time
  // (so gutter, order, and "now" always match the shown range); todos from the
  // time in their label.
  const taskMins = (t) => (t._time != null ? hhmmToMins(t._time) : parseTimeMins(t.label))

  // A task done in pieces (9–10 and 11–1) carries its later pieces as
  // `extraSlots`. Each piece is drawn as its own row on the timeline, but they
  // are all the SAME task: same id, so one checkbox, one set of subtasks and one
  // editor. `_slot` (1, 2, …) marks a later piece and `_key` keeps React's rows
  // apart; moving a later piece moves just that piece (see setTaskStart).
  const withExtraSlots = (c, row) => {
    const slots = (c.time && Array.isArray(c.extraSlots)) ? c.extraSlots.filter(x => x && x.time) : []
    if (!slots.length) return [row]
    const total = (c.durationMins || 0) + slots.reduce((n, x) => n + (x.durationMins || 0), 0)
    const all = [{ time:c.time, durationMins:c.durationMins || null }, ...slots]
      .sort((a, b) => a.time.localeCompare(b.time))
    const partNote = (i) => `Part ${i + 1} of ${all.length}${total ? ` · ${durLabel(total)} total` : ''}`
    const idxOf = (t) => all.findIndex(x => x.time === t)
    const _lastEnd = Math.max(...all.map(x => hhmmToMins(x.time) + (x.durationMins || 0)))
    return [
      { ...row, _totalDur: total, _lastEnd, note: [row.note, partNote(idxOf(c.time))].filter(Boolean).join(' · ') },
      ...slots.map((x, i) => ({
        ...row,
        _key: `${c.id}@${i + 1}`, _slot: i + 1,
        label: `${fmt12(x.time)} — ${c.text}`,
        _time: x.time, _dur: x.durationMins || null, _totalDur: total, _lastEnd,
        // A later piece hasn't "started" because the first one did.
        startedAt: null,
        note: [row.note, partNote(idxOf(x.time))].filter(Boolean).join(' · '),
      })),
    ]
  }
  const durLabel = (m) => m < 60 ? `${m}m` : (m % 60 ? `${Math.floor(m/60)}h ${m%60}m` : `${m/60}h`)

  const rawTasks = [
    ...todayCommitments.filter(c=>!isBlockLike(c)).flatMap(c=>withExtraSlots(c, {
      id:c.id, label:c.time?`${fmt12(c.time)} — ${c.text}`:c.text,
      title:c.text,
      note:[c.person&&`With: ${c.person}`,c.prepMin&&`Leave ${c.prepMin} min early`].filter(Boolean).join(' · '),
      tag:c.cat||null, isCommitment:true,
      color:c.color||null, icon:c.icon||null, thoughtPhotoIds:c.thoughtPhotoIds, _time:c.time||null, _dur:c.durationMins||null,
      // A one-off commitment can now belong to a routine (film + grouping) and
      // opt into auto-complete, just like a recurring task.
      routine:c.routine||null, autoComplete:!!c.autoComplete,
      fixed:currentOpenTimer(c) && c.openEndedTimer.endAt == null && c.openEndedTimer.startAt <= Date.now() ? true : c.fixed,
      during:Array.isArray(c.during)?c.during:[],
      startedAt:c.startedAt||null, createdAt:c.createdAt,
      openEndedTimer:currentOpenTimer(c),
      subtasks:Array.isArray(c.subtasks)?c.subtasks:[],
      subCount:Array.isArray(c.subtasks)?c.subtasks.length:0,
      subDone:Array.isArray(c.subtasks)?c.subtasks.filter(s=>s.done).length:0,
    })),
    ...templateTodos.filter(t=>!isBlockLike(t)),
    ...customTasks,
  ]
  const lastStop = (() => {
    let best = null
    for (const x of placeStops || []) if (x && !x.trip && Number.isFinite(x.start) && (!best || x.start > best.start)) best = x
    return best
  })()
  // Home is a saved place called Home, or else where you sleep (lib/homeSpot.js),
  // so getting in is noticed without a named place.
  const sleepSpot = useMemo(() => homeSpot(placeStops, { dayStartMs }), [placeStops, dayStartMs])
  const homeStop = (x) => isHomeStop(x, sleepSpot)
  const workBlocks = blocks.filter(b => isWorkItem({ title: b.label }))
  // Home today, after Work began: the minute you got in.
  const homeSince = (() => {
    if (!isToday || !homeStop(lastStop) || lastStop.end != null) return null
    const w = workBlocks[0]
    const since = (lastStop.start - dayStartMs) / 60000
    return w && since > w.start ? Math.floor(since) : null
  })()
  // While Work runs over and you haven't ticked it, the way home is shown
  // starting when Work now ends (after the stain, or the next five minutes),
  // one trip after the other. Only shown: the saved times are never changed
  // by this, so nothing can creep on a reload or a second device, and it
  // stops the moment you tick Work or leave. (Writing it to the database is
  // what pushed the bus to 9:35 PM on Dec 10.)
  const tripFollow = (() => {
    const out = {}
    // A fresh Home check-in wins over a still-unticked Work block.
    if (!isToday || homeSince != null) return out
    for (const b of blocks) {
      if (!b.overrun || !workRunsOver(b) || b.plannedEnd == null || b.leftAt != null) continue
      const trips = todayCommitments
        .filter(c => c.time && !c.block && COMMUTE_WORDS.test(String(c.text || '')) && !c.done && !c.fixed
          && !(c.person && String(c.person).trim()) && !(todos || {})[c.id] && !(weekState || {})[c.id])
        .map(c => ({ id: c.id, mins: hhmmToMins(c.time), dur: c.durationMins || 0 }))
        .filter(t => t.mins >= b.plannedEnd - 0.5 && t.mins < b.plannedEnd + 120)
        .sort((x, y) => x.mins - y.mins)
      let at = Math.ceil(b.ownEnd ?? b.end)
      for (const t of trips) {
        if (t.mins >= at) break
        out[t.id] = at
        at += t.dur
      }
    }
    return out
  })()
  // A task with steps is as long as its steps take (lib/stepTimer.js): each
  // step at what it usually takes, from the times kept in Focus Now (Dec 17:
  // Rise and Shine was set to 30 min while its timed steps came to about 12).
  // While you're doing it, it ends when the steps still open would be done,
  // so a step done early brings the end in and one that runs over pushes it
  // out; paused or left, it is what the steps took plus what is left of them
  // (lib/stepTimer.js liveLengthMins). Until more than half its steps have
  // been timed, the task keeps the length it was given: one made mostly
  // of guesses isn't shown as if it were known.
  // Only an unsettled plan on Today follows learned step lengths. Completed,
  // observed and historical rows keep their original display and timing input.
  // Fixed things, blocks, parts, split tasks and their own timers stay put too.
  // `_setDur` keeps the length that was set, for "Use N min".
  const recordedCommitments = new Set(todayCommitments.filter(c => c.done || c.startedAt || c.endedAt || c.startExact).map(c => c.id))
  // Begun today: Start now was tapped, or Focus has timed any of it.
  const begunToday = (t) => {
    const key = pauseKeyFor(t)
    if (focusPauses[key]?.startedAt != null) return true
    const sess = focusSession(key)
    return !!sess && (sess.since != null || Object.values(sess.acc || {}).some(ms => ms > 0))
  }
  const followSteps = (t) => {
    if (!isToday || tickedByHand(t) || markedNotDone(t) || hostLogged.has(t.id) || t.startedAt || t.endedAt || t.startExact ||
      (t.isCommitment && recordedCommitments.has(t.id))) return t
    if ((t.isCommitment && reservedPartIds.has(t.id)) || partHosts[t.id] || t.isBlock || t.block || t.isPart || t._slot || t._totalDur != null || t.openEndedTimer || isFixed(t)) return t
    // No end time, and begun today (Start now, or timed in Focus): it runs until
    // you tick it, as a one-off with no end does (lib/openEndedTask.js), not a
    // point on the day. A repeating task can't carry that timer itself (Vivian,
    // 2026-12-27: she took the end off "so it would persist until it was done",
    // and "it shortened it to only a circle").
    if (!(t._dur > 0)) {
      const start = taskMins(t)
      if (start == null || t.isCommitment || isMedSync(t.id) || !begunToday(t)) return t
      return { ...t, _dur: Math.max(1, Math.ceil((Date.now() - dayStartMs) / 60000 - start) + 1), _open: true }
    }
    const steps = (t.subtasks || []).filter(s => (s.text || '').trim())
    if (!steps.length) return t
    const { plan, known, total } = stepPlans(stepTimes.runs, t.id, steps, { setMins: t._dur, plannedMins: stepTimes.plans?.[dateKey]?.[t.id] || {} })
    if (known * 2 <= steps.length) return t
    const start = taskMins(t)
    const at = Date.now()
    const live = start == null ? null : liveLengthMins({
      startMins: start, nowMins: (at - dayStartMs) / 60000, steps, plan, sess: focusSession(pauseKeyFor(t)), at,
      running: true, setMins: t._dur,
    })
    const len = live ?? Math.max(1, Math.round(total / 60000))
    return len === t._dur ? t : { ...t, _dur: len, _setDur: t._dur }
  }
  // The saved task behind a row. Up here because withDayParts needs it while the rows are made.
  const sourceOf = (t) => (t.isCommitment ? (commitments || []).find(c => c.id === t.id)
    : (recurringTasks || []).find(r => r.id === (t.recurringId || t.id))) || null
  // Split around something fixed, for today only (lib/fixed.js splitAround, kept as
  // the day's `part:` moves): two rows of the one task, the way a task done in
  // pieces is drawn (withExtraSlots), so one checkbox, one sheet, one Focus.
  const withDayParts = (t) => {
    const before = timeOverrides['part:' + t.id], at = timeOverrides['partat:' + t.id], rest = timeOverrides['partdur:' + t.id]
    if (t._slot || t.isBlock || !(before > 0) || !Number.isFinite(at) || !(rest > 0) || taskMins(t) == null) return [t]
    const total = before + rest, name = t.title || stripTimePrefix(t.label || ''), part = (i) => `Part ${i} of 2 · ${durLabel(total)} total`
    const slots = (sourceOf(t)?.extraSlots || []).filter(x => x && x.time).length
    return [
      { ...t, _dur: before, _totalDur: total, _lastEnd: at + rest, note: [t.note, part(1)].filter(Boolean).join(' · ') },
      { ...t, _key: `${t.id}@p`, _slot: slots + 1, label: `${fmt12(minsToHHMM(at))} — ${name}`, _time: minsToHHMM(at), _dur: rest, _totalDur: total, _lastEnd: at + rest, startedAt: null, note: [t.note, part(2)].filter(Boolean).join(' · ') },
    ]
  }
  const allTasks = applyOverrides(rawTasks).map(t => (t.isCommitment && !t._slot && !partPositions[t.id] && tripFollow[t.id] != null)
    ? { ...t, _time: minsToHHMM(tripFollow[t.id]), followsWork: true } : t).map(followSteps)
    // Made shorter for today only (components/MomentNote.jsx).
    .map(t => (Number.isFinite(timeOverrides['len:' + t.id]) && !t._slot ? { ...t, _dur: timeOverrides['len:' + t.id] } : t))
    .flatMap(withDayParts)

  const timedSorted = allTasks
    .map(t=>({...t,_mins:taskMins(t)}))
    .filter(t=>t._mins!==null)
    .sort((a,b)=>a._mins-b._mins)
  const isPutFood = f => isPut(f.on, allTasks)
  const ateOn = foodOnTasks(timedSorted.map(t => ({ id: t.id, title: t.title || stripTimePrefix(t.label), start: t._mins, end: t._mins + (t._dur || 0) })), Object.fromEntries(Object.entries(foods || {}).filter(([, f]) => f && !isPutFood(f))), dayStartMs, new Date(addDays(dateKey, 1) + 'T00:00:00').getTime())

  // "I didn't get to it" (lib/notDone.js). The mark lives in the day's note
  // for the task; it temporarily suppresses clock-based completion.
  // Ticked, or marked as not happening: either way the day's plan is settled
  // for it, so nothing slides it or offers to start it.
  const doseOf = (task) => (task && isMedSync(task.id) ? { answer: doseAnswer({ done: effectiveDone(task), note: notDoneNote(task) }) } : null)
  const doseClosed = (task) => ['skipped', 'unavailable'].includes(doseOf(task)?.answer)
  const settled = (task) => effectiveDone(task) || markedNotDone(task) || doseClosed(task)
  const notDoneOf = (task) => notDoneState({
    marked: markedNotDone(task), done: effectiveDone(task), block: !!(task.isBlock || task.isBlockBand),
    openTimer: !!task.openEndedTimer && task.openEndedTimer.endAt == null,
    pastDay: isPastDay, dose: doseOf(task),
  })
  const canMarkNotDone = (task) => !!task
    && !(task.isBlock || task.isBlockBand)
    && !(task.openEndedTimer && task.openEndedTimer.endAt == null)
  // The timeline row behind a task sheet, when the sheet is for this day's
  // copy of it and it has a time: that is what the sheet's menu marks.
  // The row on this day that an open task sheet is for (none for a time block,
  // or a task waiting without a day).
  const sheetRow = (id, date) => date === dateKey ? tasksWithStatus.find(x => x.id === id && !x._slot) || null : null
  const notDoneRowFor = (id, date) => (date && date !== dateKey) ? null
    : (tasksWithStatus.find(x => x.id === id && canMarkNotDone(x) && !(x.isCommitment && x.done) && !(tickedByHand(x) && !markedNotDone(x))) || null)
  // Saved in one place for the whole app (App.jsx markNotDone).
  const markNotDone = (task, on = true) => {
    if (!canMarkNotDone(task)) return
    saveNotDone({ id: task.id, once: !!task.isCommitment, date: dateKey, title: task.title || stripTimePrefix(task.label || task.text || '') || 'Task', cat: task.tag, time: task._time ? wallClock(task._time) : '',
      mins: task._dur || task.durationMins || null, ticked: hostLogged.has(task.id) || tickedByHand(task) }, on)
  }

  // The same for the steps of a task here (lib/stepMarks.js).
  const marksOf = (task) => canMarkNotDone(task) ? stepMarks(task, dateKey, { above: !effectiveDone(task) && markedNotDone(task), save: saveNotDone }) : null
  // …and of an open task sheet, whichever day it is for.
  const sheetTicks = (task, date) => {
    const row = sheetRow(task.id, date), t = stepTicks(task, date, { todos, syncToggle, row, taskDone: row ? effectiveDone(row) : (todos || {})[`${date}_${task.id}`] === true })
    return t && { ...t, set: (s, next) => { if (row) markManualCheck(row, s.id); t.set(s, next) } }
  }
  const sheetMarks = (task, date) => marksOf(sheetRow(task.id, date)) || stepMarks(task, date, { above: !!isNotDone?.(task.id, date), save: saveNotDone })

  function getStatus(task) {
    if (effectiveDone(task)) return 'past'
    if (markedNotDone(task) || doseClosed(task)) return 'missed'   // answered: not overdue, not next
    // On any day other than today there's no "now" — nothing is current/overdue.
    // Still that night: what's left of the evening can be current, or late, and started.
    if (stillNight && task._mins >= NIGHT_FROM && !task.openEndedTimer) return task._mins > nowHere ? 'upcoming' : nowHere < task._mins + (task._dur || 30) ? 'current' : 'overdue'
    if (!isToday) return task._mins===null ? 'anytime' : 'upcoming'
    if (task._mins===null) return 'anytime'
    if (task.openEndedTimer && task.openEndedTimer.endAt == null) return Date.now() >= task.openEndedTimer.startAt ? 'current' : 'upcoming'
    if (task._mins>now) return 'upcoming'
    // Work is running over: what was planned after it waits for you to leave.
    const workEnd = openWorkEnd()
    // Never overdue then; but the bus that Bloom started at Work's live end is
    // running now when the clock is inside it, so the now line sits in it.
    if (workEnd != null && task._mins >= workEnd && !isFixed(task) && !isWorkItem(task)) {
      const d = task._dur ?? task.durationMins ?? 0
      return (d && now < task._mins + d) ? 'current' : 'upcoming'
    }
    // "When I get home, or at 8 if I'm already home": past its time while
    // you're somewhere else, it's waiting for you to get there — not overdue.
    const here = placesExtras?.now
    if (task.location?.remindOnArrival && here && Number.isFinite(here.lat) && !atPlace(here, task.location)) return 'waiting'
    // It's started and isn't done. "Current" means now is genuinely inside its
    // window — for a timed task that's [start, start+duration]; a task with no
    // duration only counts as current for a short grace period after its start.
    // Anything older than that is overdue, so the now-indicator never sticks to
    // a task that ended hours ago (e.g. a 7 AM task still showing "now" at 8 PM).
    const dur = task._dur ?? task.durationMins ?? 0
    // One piece of a task done in pieces: once this piece is over but a later
    // one is still ahead, the task is simply waiting for its next piece.
    if (task._lastEnd != null && now < task._lastEnd && now >= task._mins + dur) return 'upcoming'
    if (dur) return (now < task._mins + dur) ? 'current' : 'overdue'
    return (now - task._mins <= 30) ? 'current' : 'overdue'
  }

  // Pure chronological order — a completed task keeps its place on the
  // timeline (crossed off) instead of being shuffled to the bottom. Untimed
  // ("anytime") tasks sink to the end.
  // ── Your evening waits while you're still at work ────────────
  // Once you're past the time work should be over (Work's planned end, or the
  // time you usually leave, from your check-ins) and your check-ins still have
  // you at work, the evening's flexible tasks come off the timeline and wait in
  // the Off work card. When you're done, "I'm off work" lets you pick which of
  // them you still want and lines those up from that moment in an After Work
  // block. What never waits: work itself (career), class, meetings,
  // deadlines, urgent, social plans, anything with a person on it, sleep, and
  // what's already done.
  const workBlock = blocks.filter(b => b.located).sort((a, b) => b.plannedEnd - a.plannedEnd)[0] || null
  const eveningFrom = Math.min(workBlock ? workBlock.plannedEnd : Infinity, usualLeaveMins ?? Infinity)
  // Your After Work block (a repeating block like Work, or one made for the
  // day). "I'm off work" moves it to start then; until it's been started the
  // card stays available.
  const afterWorkBlock = blocks.find(b => isAfterWorkName(b.label)) || hiddenAfterWork.find(b => isAfterWorkName(b.label)) || null
  const AW_STARTED = 'bloom_afterwork_started_' + dateKey
  const [awStarted, setAwStarted] = useState(() => { try { return localStorage.getItem(AW_STARTED) === '1' } catch { return false } })
  const markAwStarted = (on) => { setAwStarted(on); try { if (on) localStorage.setItem(AW_STARTED, '1'); else localStorage.removeItem(AW_STARTED) } catch {} }
  // Started on another device counts too: that device's moves arrive with the
  // day (lib/dayMoves.js), so a moved After Work block, or the one the card
  // made for the day, says the evening has begun.
  const afterWorkToday = awStarted
    || (!!afterWorkBlock && !afterWorkBlock.isCommitment && Number.isFinite(timeOverrides[afterWorkBlock.id]))
    || (commitments || []).some(c => c.date === dateKey && /^c-afterwork-/.test(String(c.id)))
  const OFF_WORK_HIDE = 'bloom_offwork_hidden_' + dateKey
  // "Not yet" is asked again only when something new says so: your phone saw you
  // leave. With no check-in at work to go by, it comes back once, half an hour
  // on. '1' ("Not now", or a second "Not yet") holds for the whole day.
  const [offWorkHiddenAt, setOffWorkHiddenAt] = useState(() => { try { return localStorage.getItem(OFF_WORK_HIDE) } catch { return null } })
  const offWorkHidden = offWorkHiddenAt === '1' || (Number.isFinite(Number(offWorkHiddenAt)) && offWorkHiddenAt != null && (workBlock ? !!workBlock.stillThere : now < Number(offWorkHiddenAt) + 30))
  const eveningTasks = (isToday && Number.isFinite(eveningFrom) && !afterWorkToday)
    ? allTasks.map(t => ({ ...t, _mins: taskMins(t) }))
        .filter(t => t._mins != null && t._mins >= eveningFrom && !t._slot && !deleted.includes(t.id)
          // Only what you actually ticked counts as done here — the walk you
          // never got to because you were still at work isn't "over" just
          // because its planned time went by.
          && !isFixed(t) && !EVENING_STAYS_TAGS.has(t.tag) && !t.person && !(hasCompletionRecord(t) && isDoneCheck(t.id, t.isCommitment)))
        .sort((a, b) => a._mins - b._mins)
    : []
  // The Left work? card also lists what was taken off the day into Saved tasks
  // while Work ran over, so "Yes, I've left" brings all of the evening back.
  const parkedEvening = (isToday && !afterWorkToday) ? parkedToday.filter(c => c.parked && c.parked.date === dateKey && c.parked.time)
    .map(c => ({ id: c.id, title: c.text, label: c.text, isCommitment: true, durationMins: c.durationMins || 0, _dur: c.durationMins || 0, _mins: hhmmToMins(c.parked.time), _parked: c.parked })) : []
  // Repeating tasks taken off the day while Work ran late wait under aw:<id>
  // in the day's moves; the Left work? card lists them too, at their planned time.
  const waitingRepeats = (isToday && !afterWorkToday) ? Object.entries(timeOverrides || {})
    .filter(([k, v]) => k.startsWith('aw:') && Number.isFinite(v))
    .map(([k, v]) => { const t = allTasks.find(x => x.id === k.slice(3)) || hiddenHere.find(x => x.id === k.slice(3)); return t && !(hasCompletionRecord(t) && isDoneCheck(t.id, t.isCommitment)) ? { ...t, _mins: v, _awWaiting: true } : null })
    .filter(Boolean) : []
  const offWorkItems = [...eveningTasks.filter(t => !waitingRepeats.some(w => w.id === t.id)), ...parkedEvening, ...waitingRepeats].sort((a, b) => a._mins - b._mins)
  // When you left work today (the check-in as you walked out), if you have:
  // the evening starts then — the bus first — not when you got round to tapping.
  const leftWorkMins = isToday && workBlock?.located && !workBlock.stillThere && workBlock.end > workBlock.start ? (workBlock.leftAt ?? workBlock.ownEnd ?? workBlock.end) : null
  const leftLate = leftWorkMins != null && Number.isFinite(eveningFrom) && leftWorkMins > eveningFrom
  // Still at work, or left late and haven't started the evening yet: it waits
  // in the Off work card rather than sitting on the timeline as if it happened.
  const holdingEvening = (!!workBlock?.stillThere || leftLate) && now >= eveningFrom && !offWorkHidden && eveningTasks.length > 0
  const heldIds = new Set(holdingEvening ? eveningTasks.filter(t => (timeOverrides || {})['awkeep:' + t.id] == null).map(t => t.id) : [])
  const insightExclusions = JSON.stringify([...heldIds].sort())
  const insightStepEnds = JSON.stringify(timedSorted
    .filter(t => Number.isFinite(t._setDur) && Number.isFinite(t._dur) && !t._slot)
    .map(t => [t.id, dayStartMs + t._mins * 60000, t._setDur, dayStartMs + (t._mins + t._dur) * 60000]))
  useEffect(() => {
    if (isToday) publishInsightExclusions(dateKey, JSON.parse(insightExclusions), JSON.parse(insightStepEnds))
  }, [isToday, dateKey, insightExclusions, insightStepEnds])

  const tasksWithStatus = allTasks
    .filter(t=>!deleted.includes(t.id) && !heldIds.has(t.id))
    .map(t=>({...t,_mins:taskMins(t),_status:getStatus({...t,_mins:taskMins(t)})}))
    .sort((a,b)=>(a._mins??99999)-(b._mins??99999))

  // ── The morning and what keeps its time (lib/morningFit.js) ──
  // Something put on this one day (coffee with Ann at 9) keeps its time like
  // a class does: sliding the day along doesn't drag it, and the morning has
  // to fit before it. An event that only became a block because something
  // landed inside it counts the same way.
  const keepsTime = (t) => !!t && (isFixed(t) || ((!t.isBlock || t.auto) && holdsItsTime({
    title: t.title || stripTimePrefix(t.label || ''), dur: t._dur || 0, oneOff: !!t.isCommitment, inRoutine: inRoutine(t),
  })))
  // In a manual shift, Fixed time is authoritative. The automatic
  // morning-recovery heuristic cannot treat every long one-off as pinned.
  const keepsManualTime = (t) => !!partPositions[t?.id] || !!partHosts[t?.id] || isFixed(t) || (t?.fixed !== false && !!t?.person)
  // The day as morningRunIn reads it. `pos` gives times about to change
  // ({ id: minutes }), so a shift can be checked before it is saved.
  const morningItems = (pos = {}) => {
    const out = [], seen = new Set()
    for (const t of tasksWithStatus) {
      if (t._mins == null || t._slot) continue
      seen.add(t.id)
      out.push({ id: t.id, mins: pos[t.id] ?? t._mins, dur: t._dur || 0, title: t.title || stripTimePrefix(t.label || ''),
        fixed: isFixed(t), oneOff: !!t.isCommitment, inRoutine: inRoutine(t), done: settled(t) })
    }
    for (const b of blocks) {
      if (seen.has(b.id) || b.start == null || b.end == null) continue
      out.push({ id: b.id, mins: pos[b.id] ?? b.start, dur: b.end - b.start, title: b.label, isBlock: true, auto: !!b.auto,
        fixed: isFixed({ fixed: b.fixed, tag: b.cat }), oneOff: !!b.isCommitment, inRoutine: inRoutine(b) })
    }
    return out
  }
  // A morning that would run into something that keeps its time, worked out
  // for a day that isn't over and a wake-up that hasn't come yet.
  const morningCheck = (pos = {}) => {
    if (isPastDay) return null
    const r = morningRunIn(morningItems(pos))
    if (!r || (isToday && now >= r.wake.mins)) return null
    return r
  }

  // A time block reads as one continuous film across its whole window. Tasks
  // inside it carry the film (see bandOf); these are the EMPTY stretches — the
  // head before its first task, the tail after its last — rendered as band
  // segments so the container spans e.g. 8:30–5 even with only one task in it.
  // `blockHeadIds` / `blockTailIds` let the adjacent task drop its rounded edge
  // so the segment and the task film join seamlessly.
  const blockSegments = []
  const blockHeadIds = new Set()
  const blockTailIds = new Set()
  const collapsedBlockIds = new Set()   // blocks shown as one compact row
  // A block folded up inside a collapsed parent isn't drawn at all — the
  // parent's summary row stands in for it.
  const hiddenByCollapse = (b) => ancestorsOf(b).some(a => isBlockCollapsed(a))
  for (const b of blocks) {
    if (hiddenByCollapse(b)) continue
    const outer = outerTintsOf(b)
    const depth = outer.length
    const overlaps = overlapsWith(b).map(o => `${o.label || 'block'} ${rangeLabel(o.start, o.ownEnd ?? o.end)}`)
    const segFilm = (a, z) => filmOpacity(a, z, b)
    const inside = tasksWithStatus
      .filter(t => t._mins != null && t._mins >= b.start && t._mins < b.end)
      .sort((x,y) => x._mins - y._mins)
    // Blocks nested directly in this one count as its contents too, so its
    // film runs around them rather than stopping where they start.
    const kids = blocks.filter(k => k.parentId === b.id)
    // Collapsed → one compact summary row in place of the whole band + its
    // inner tasks (which get filtered out of the render list below).
    if (isBlockCollapsed(b)) {
      collapsedBlockIds.add(b.id)
      const says = blockSays({ said: saidIt(b), over: blockPastWindow(b), inside: [
        ...inside.filter(t => !t._slot).map(t => ({ done: t._status === 'past', missed: t._status === 'missed' })),
        ...kids.filter(saidIt).map(() => ({ missed: true })),
      ] })
      blockSegments.push({ id:b.id+':collapsed', bid:b.id, depth, outer, overlaps, opacity:segFilm(b.start, b.end), collapsed:true, start:b.start, end:b.end, color:b.color, label:b.label, icon:b.icon, count:inside.length + kids.length, done:says === 'done', missed:says === 'missed', roundTop:true, roundBottom:true })
      continue
    }
    if (!inside.length && !kids.length) {
      blockSegments.push({ id:b.id+':full', bid:b.id, depth, outer, overlaps, opacity:segFilm(b.start, b.end), start:b.start, end:b.end, color:b.color, label:b.label, icon:b.icon, blockStart:b.start, blockEnd:b.ownEnd ?? b.end, roundTop:true, roundBottom:true })
      blockHeadIds.add(b.id)
      continue
    }
    const firstMins = Math.min(...inside.map(t => t._mins), ...kids.map(k => k.start))
    const lastEnd = Math.max(...inside.map(t => t._mins + (t._dur || 0)), ...kids.map(k => k.end))
    // When a nested block opens (or closes) this one, the outer block still
    // gets a slim head (or tail) of its own — otherwise its name and ⋯ would be
    // swallowed by the inner block's band.
    const kidFirst = kids.some(k => k.start === firstMins)
    const kidLast  = kids.some(k => k.end === lastEnd)
    if (b.start < firstMins || kidFirst || b.auto) {
      blockSegments.push({ id:b.id+':head', bid:b.id, depth, outer, overlaps, opacity:segFilm(b.start, Math.max(b.start, firstMins)), lead: b.start >= firstMins, start:b.start, end:Math.max(b.start, firstMins), color:b.color, label:b.label, icon:b.icon, blockStart:b.start, blockEnd:b.ownEnd ?? b.end, roundTop:true, roundBottom:false })
      blockHeadIds.add(b.id)
    }
    if (lastEnd < b.end || kidLast) {
      blockSegments.push({ id:b.id+':tail', bid:b.id, depth, outer, opacity:segFilm(Math.min(lastEnd, b.end), b.end), start:Math.min(lastEnd, b.end), end:b.end, color:b.color, label:null, roundTop:false, roundBottom:true })
      blockTailIds.add(b.id)
    }
  }
  // By start; a zero-length head opens before the block nested at its start,
  // and a nested block's closing tail before its parent's.
  blockSegments.sort((a,b) => a.start - b.start || a.end - b.end || a.depth - b.depth)

  // The tasks actually rendered on the timeline — everything except those tucked
  // inside a collapsed block (they're represented by the block's summary row).
  // A task is tucked away when its block, or any block that one sits in, is collapsed.
  const hasOpenTimer = t => !!t?.openEndedTimer && t.openEndedTimer.endAt == null
  const inCollapsedBlock = (t) => {
    const b = t && blockAt(t._mins)
    return !!b && [b, ...ancestorsOf(b)].some(x => collapsedBlockIds.has(x.id))
  }
  // A fixed event still to come (coffee with Ann, a class) keeps its own row
  // even inside a folded-up block or beside a longer task, so it can't be
  // missed. Vivian, Dec 11: an event "should stay visible even when overlapped".
  const fixedAhead = (t) => !t.isBlock && isFixed(t) && t._status !== 'done' && !(isToday && t._mins != null && t._mins + (t._dur || 0) <= now)
  const renderTasks = collapsedBlockIds.size
    ? tasksWithStatus.filter(t => hasOpenTimer(t) || fixedAhead(t) || !inCollapsedBlock(t))
    : tasksWithStatus
  // Unscheduled ("anytime") tasks — those with a day but no set time — are
  // lifted out of the inline timeline into their own list: the top of the day
  // on mobile, a sidebar beside it on desktop (see .today-split in index.css).
  // The timeline itself renders only the timed tasks. Timed tasks always sort
  // ahead of untimed ones, so a timed task's index is the same in either list.
  const anytimeTasks = renderTasks.filter(t => t._mins === null)
  const renderTimedAll = renderTasks.filter(t => t._mins !== null)
  // Something that runs at the same time as the task before it, and no longer
  // than it, is not a second row under it: it sits INSIDE that task, in the
  // space beside its pill (Felix continuing the stain while you're in class).
  // Only between plain tasks in the same band; a container block keeps its own
  // nesting.
  const ownStepsOf = (t) => hasOwnSteps(t.id, t.subtasks, !t.isCommitment)
  const companionsOf = new Map()
  const companionIds = new Set()
  // The same outing logged twice (the MCAT night walk and "Walk Prince") is one
  // thing: the shorter entry sits inside the longer one, wherever it was
  // scheduled. See sameOutings in lib/sameEvent.js.
  // What you said happens during a task (lib/during.js) comes first: the task
  // you named it on hosts, whichever is longer, and the one inside takes its
  // length. A name nothing on the day has filled shows nothing: Vivian
  // (2026-12-28), of "MCAT morning walk · shows here once it is logged" drawn
  // under her walk, "there's no way for me to make those first 2 tasks in the app".
  const tuckedRiders = new Map()   // rider id → the hidden task it rides in
  const pairable = renderTimedAll.filter(t => !hasOpenTimer(t)).map(t => ({ id: t.id, title: t.title || stripTimePrefix(t.label || ''), mins: t._mins, dur: t._dur, isBlock: t.isBlock, during: t.during }))
  const duringHost = duringPairs(pairable)
  const duringHostIds = new Set(pairable.filter(t => !t.isBlock && cleanDuring(t.during).length).map(t => t.id))
  for (const [guestId, hostId] of duringHost) {
    const guest = renderTimedAll.find(t => t.id === guestId)
    if (!guest) continue
    if (!companionsOf.has(hostId)) companionsOf.set(hostId, [])
    companionsOf.get(hostId).push({ ...guest, _during: true }); companionIds.add(guestId)
  }
  const outingHost = new Map([...sameOutings(pairable)].filter(([g, h]) => !duringHost.has(g) && !duringHost.has(h) && !duringHostIds.has(g)))
  // The walk it rode in may be folded away inside a collapsed block (the MCAT
  // walk inside "Fanfic and MCAT"). Then the rider is folded away with it: it
  // does not sit on the day as a separate, overdue-looking row.
  {
    const shown = new Set(renderTimedAll.map(t => t.id))
    const everyTimed = tasksWithStatus.filter(t => t._mins !== null && !hasOpenTimer(t)).map(t => ({ id: t.id, title: t.title || stripTimePrefix(t.label || ''), mins: t._mins, dur: t._dur, isBlock: t.isBlock }))
    for (const [guestId, hostId] of sameOutings(everyTimed)) if (shown.has(guestId) && !shown.has(hostId)) { companionIds.add(guestId); tuckedRiders.set(guestId, hostId) }
  }
  for (const [guestId, hostId] of outingHost) {
    const guest = renderTimedAll.find(t => t.id === guestId)
    if (!guest) continue
    if (!companionsOf.has(hostId)) companionsOf.set(hostId, [])
    companionsOf.get(hostId).push(guest); companionIds.add(guestId)
  }
  {
    let lead = null
    for (const t of renderTimedAll) {
      if (t.openEndedTimer) { lead = null; continue }
      if (outingHost.has(t.id) || duringHost.has(t.id)) continue
      // Something that carries others (the walk carrying its session) keeps a row of its own.
      const carries = (companionsOf.get(t.id) || []).length > 0
      // …and over by the time it is. Breakfast at 8:35 to 8:50 is not
      // "meanwhile" a walk that ends at 8:45: it starts near the end and runs
      // on after, so it keeps its own row (the full pill remains layered in the same lane).
      const fits = lead && !carries && !t.isBlock && !fixedAhead(t) && t._mins >= lead._mins && t._mins < lead._mins + plannedLen(lead.id, lead._dur)
        && t._mins + (t._dur || 0) <= lead._mins + lead._dur
        && (t._dur || 0) <= lead._dur && (bandOf(t)?.id || null) === (bandOf(lead)?.id || null)
      if (fits) { companionsOf.get(lead.id).push(t); companionIds.add(t.id); continue }
      // Two things starting at the same minute where the second is the
      // longer one: it hosts, and the first sits inside it.
      if (lead && !t.isBlock && !ownStepsOf(t) && !fixedAhead(lead) && t._mins === lead._mins && (t._dur || 0) > (lead._dur || 0)
          && !companionsOf.get(lead.id).length && !companionsOf.has(t.id) && (bandOf(t)?.id || null) === (bandOf(lead)?.id || null)) {
        companionsOf.delete(lead.id); companionsOf.set(t.id, [lead]); companionIds.add(lead.id); lead = t
        continue
      }
      // A routine with steps of its own holds only what you put in it: a shower
      // at 8:10 isn't part of Rise and Shine because the times touch.
      lead = (t._dur >= 10 && !t.isBlock && !ownStepsOf(t)) ? t : null
      if (lead && !companionsOf.has(lead.id)) companionsOf.set(lead.id, [])
    }
  }
  // Something that itself sits inside another task has no row of its own to
  // hold things in: what rides in it goes up to the task that holds it. (Walk
  // Prince rides in the MCAT walk, which sits inside "Fanfic and MCAT": all
  // three show together, not the walk lost off screen.)
  const riderHost = new Map()
  for (let pass = 0; pass < 3; pass++) {
    for (const [hostId, list] of [...companionsOf]) {
      if (!companionIds.has(hostId) || !list.length) continue
      const parent = [...companionsOf].find(([pid, l]) => pid !== hostId && l.some(x => x.id === hostId))
      if (!parent) continue
      for (const x of list) { if (!parent[1].some(y => y.id === x.id)) parent[1].push(x); riderHost.set(x.id, hostId) }
      companionsOf.set(hostId, [])
    }
  }
  // While you're picking, one that sits inside another gets a row to tap too.
  if (pickingParts) { companionIds.clear(); companionsOf.clear() }
  const renderTimed  = renderTimedAll.filter(t => !companionIds.has(t.id))
  // Vivian (2026-12-27): "Those completed anytime tasks should go behind the jar at the
  // bottom". Another day than the jar's (today's, or last night's until goodnight) keeps them in its list.
  const anytimeDone  = viewDate === jarDate && behindJar ? anytimeTasks.filter(t => effectiveDone(t)) : []
  const anytimeOpen  = anytimeDone.length ? anytimeTasks.filter(t => !anytimeDone.includes(t)) : anytimeTasks
  const hasAnytime   = anytimeOpen.length > 0

  // ── Tasks that run into each other (lib/clashes.js) ──────────
  // Rise and Shine until 7:30 and Walk Prince from 7:15 can't both happen. The
  // later one says so, with a tap that moves it to when the earlier one ends.
  // Time blocks hold other things and are left out; so is anything already
  // shown happening inside another task ("meanwhile", "during this").
  // Keyed by the row (a task done in pieces has a row for each piece).
  const rowKey = (t) => t._key || t.id
  const clashItems = renderTimed.filter(t => !t.isBlock && t._dur > 0)
    .map(t => ({ id: rowKey(t), taskId: t.id, mins: t._mins, dur: t._dur, fixed: isFixed(t), title: t.title || stripTimePrefix(t.label || '') }))
  // ── Things in different places (lib/placeClash.js) ─────────
  // Coffee with Ann at 9 and Thaw at the lab at 9:50 can't both happen, and
  // Stain until 8:55 then coffee at 9:00 leaves no time to get there. These
  // count events that hold others too (coffee holding breakfast), which plain
  // clashes leave out. A lab step you start and leave running (Thaw) only needs
  // you at its start and end, so an outing in between is fine when there's
  // time to get there and back.
  const placeOfRow = (t) => {
    const src = sourceOf(t) || {}
    return placeOf({ title: t.title || stripTimePrefix(t.label || ''), cat: t.tag || t.cat || src.cat, note: src.note || t.note, location: t.location || src.location })
  }
  const placeItems = [
    ...renderTimed.filter(t => !t.isBlock && t._dur > 0 && !effectiveDone(t)).map(t => {
      const title = t.title || stripTimePrefix(t.label || ''), place = placeOfRow(t)
      return { id: rowKey(t), taskId: t.id, mins: t._mins, dur: t._dur, title, place, row: true,
        timer: !!place && place.kind === 'lab' && isTimerStep({ title, timer: t.timer }),
        // Lab steps are yours to move; an outing with someone else keeps its time.
        fixed: isFixed(t) || (keepsTime(t) && !(place && place.kind === 'lab')) }
    }),
    ...blockShiftItems().filter(b => b.auto && b._dur > 0).map(b => {
      const place = placeOfRow(b)
      return { id: b.id, taskId: b.id, mins: b._mins, dur: b._dur, title: b.title, place, row: false, timer: false,
        fixed: isFixed(b) || (keepsTime(b) && !(place && place.kind === 'lab')) }
    }),
  ]
  const placeItem = (id) => placeItems.find(x => x.id === id) || null
  // Each clash shows on the later one's row, or on the other's when the later
  // one is an event drawn as a block.
  const placeFlags = new Map()
  for (const [laterId, c] of findPlaceClashes(placeItems)) {
    const b = placeItem(laterId), a = placeItem(c.withId)
    if (!a || !b) continue
    const self = b.row ? b : a.row ? a : null
    if (self && !placeFlags.has(self.id)) placeFlags.set(self.id, { ...c, a, b, self, other: self === b ? a : b })
  }
  const timeOverlaps = findClashes(clashItems)
  // Finished timeline rows still need to show simultaneous time. The warning
  // and move actions are for upcoming/current conflicts, not for history.
  const rowIsHistorical = t => effectiveDone(t) || isPastDay || (isToday && t._mins + (t._dur || 0) <= now)
  const clashes = new Map([...timeOverlaps].filter(([laterId, c]) => {
    if (placeFlags.has(laterId)) return false
    // It's over and ran past its end: nothing left to move apart.
    if (renderTimed.some(t => rowKey(t) === c.withId && timeOverrides['ran:' + t.id] != null && effectiveDone(t))) return false
    const a = placeItem(c.withId), b = placeItem(laterId)
    return !(a && b && canShareTime(a, b))
  }))
  // "Keep both": the pair really does happen at once (Felix runs the flow while
  // you're at the reception). Then it is drawn side by side, as before.
  const [clashKept, setClashKept] = useState(() => { try { return JSON.parse(localStorage.getItem('vivian_clash_kept') || '[]') } catch { return [] } })
  const saveClashKept = (next) => { setClashKept(next); try { localStorage.setItem('vivian_clash_kept', JSON.stringify(next.slice(-200))) } catch {} }
  const clashKeyOf = (laterId) => {
    const c = clashes.get(laterId)
    if (!c) return null
    const a = clashItems.find(x => x.id === c.withId), b = clashItems.find(x => x.id === laterId)
    return a && b ? keepKey(a, b) : null
  }
  const isClashKept = (laterId) => { const k = clashKeyOf(laterId); return !!k && clashKept.includes(k) }

  // ── Subscribed ("imported") calendar events for this day ──────
  // The events a subscribed calendar dropped on this day, surfaced as
  // unscheduled tasks with a recommended time. A timed event keeps its own
  // time; an all-day / untimed one is recommended into the first open gap,
  // clear of everything already on the timeline (and of earlier recommendations).
  const importedSpansForDay = importedOn(externalEvents, dateKey)
  const dayOccupied = [
    ...tasksWithStatus.filter(t => t._mins != null).map(t => ({ start: t._mins, end: t._mins + (t._dur || t.durationMins || 0) })),
    ...importedSpansForDay.filter(s => !s.allDay && s.startTime).map(s => {
      const st = hhmmToMins(s.startTime); const et = s.endTime ? hhmmToMins(s.endTime) : st + 30
      return { start: st, end: Math.max(et, st + 15) }
    }),
  ]
  // Once an event has been added to the schedule, the row up here and the task
  // down on the timeline are the same thing — so the row stops living its own
  // life and follows that task: its real time instead of a suggested slot, and
  // (below) its checked state, in both directions. Until then the row keeps its
  // own record under the imported key.
  const adoptedTaskFor = (row) => {
    const cid = importedAdoptions[row.key]
    return cid ? (commitments || []).find(x => x.id === cid) || null : null
  }
  const importedRows = buildImportedRows(importedSpansForDay, dateKey, dayOccupied, isToday ? now : null)
    .map(row => {
      const c = adoptedTaskFor(row)
      if (!c || !c.time) return row
      return { ...row, startMins: hhmmToMins(c.time), timeHHMM: c.time, dur: c.durationMins || row.dur, recommended: false }
    })
  const isImportedDone = (row) => {
    const c = adoptedTaskFor(row)
    if (c) {
      // Read it exactly as the timeline does, so the two can never disagree —
      // including a task that ticks itself off by the clock.
      const t = tasksWithStatus.find(x => x.id === c.id)
      return t ? effectiveDone(t) : !!(todos[c.id] || weekState[c.id] || c.done)
    }
    return !!(todos[row.key] || weekState[row.key])
  }
  const onToggleImported = (row, next) => {
    const c = adoptedTaskFor(row)
    if (c) { syncToggle(c.id, c.text, c.cat, null, next); return }
    syncToggle(row.key, row.span.label || 'Busy', null, null, next, { day: dateKey })
  }
  const missImported = (row, on) => saveNotDone({ id: row.key, once: true, date: dateKey, title: row.span.label || 'Busy', cat: '', time: row.timeHHMM || '', mins: row.dur || null, ticked: isImportedDone(row) }, on)
  const onAdoptImported  = (row) => {
    if (!adoptImportedEvent) return
    adoptImportedEvent(row.span, dateKey, row.timeHHMM, row.dur)
    // The row's own tick record means nothing once it stands for a real task —
    // drop it rather than leave a stale one behind it.
    if (todos[row.key] || weekState[row.key]) clearCompletion && clearCompletion(row.key)
  }
  // Tapping an imported row opens its details, so an event from a subscribed
  // calendar can be read and changed like anything else on the day. Once it has
  // been adopted it IS one of your commitments — open that editor. Before then
  // the add sheet opens pre-filled from the event: saving adopts it with your
  // edits, where "+ Schedule" copies it across verbatim.
  const openImported = (row) => {
    setEditTimeOpen(false)
    const cid = importedAdoptions[row.key]
    const c = cid ? (commitments || []).find(x => x.id === cid) : null
    if (c) { setEditing(c); return }
    setImportRow(row)
  }
  // Save an edited imported event as a commitment of your own, keeping the
  // calendar's color/icon/location for anything the sheet didn't set, and
  // recording the adoption so the row reads as "Added" rather than offering
  // to schedule it a second time.
  const handleAdoptEdited = (commitment, reminderMins) => {
    const row = importRow
    setImportRow(null)
    if (!row || !addCommitment) return
    const span = row.span || {}
    addCommitment({
      ...commitment,
      color: commitment.color || span.color || null,
      icon: commitment.icon || span.icon || null,
      location: commitment.location || span.location || '',
    })
    setItemReminders(commitment.id, reminderMins)
    markImportedAdopted && markImportedAdopted(row.key, commitment.id)
    if (todos[row.key] || weekState[row.key]) clearCompletion && clearCompletion(row.key)
  }

  // Reveal a spotlighted task: unfold whatever it's tucked inside (a finished
  // routine's summary row, a collapsed time block), scroll it into view and let
  // its ring pulse. The row can take a beat to mount after the day changes, so
  // this retries briefly before giving up.
  useEffect(() => {
    if (!spotlight) return
    const t = tasksWithStatus.find(x => x.id === spotlight)
    if (t) {
      if (t.routine && routineIds.has(t.routine) && !expandedRoutines[t.routine]) {
        setExpandedRoutines(p => ({ ...p, [t.routine]: true }))
      }
      const b = blockAt(t._mins)
      if (b) for (const x of [...ancestorsOf(b), b]) if (isBlockCollapsed(x)) toggleBlockCollapsed(x.id, true)
    }
    let timer = null
    let tries = 0
    const reveal = () => {
      const el = Array.from(document.querySelectorAll('[data-task-row]')).find(n => n.dataset.taskRow === spotlight)
      if (el) { el.scrollIntoView({ behavior:'smooth', block:'center' }); return }
      if (++tries < 12) timer = setTimeout(reveal, 80)
    }
    timer = setTimeout(reveal, 60)
    const fade = setTimeout(() => setSpotlight(null), 3400)
    return () => { clearTimeout(timer); clearTimeout(fade) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotNonce])

  // Events that became blocks still count toward the day's tally.
  const autoBlockList = blocks.filter(b => b.auto)
  // A task done in pieces is still one task — count only its first row.
  const countedTasks = tasksWithStatus.filter(t => !t._slot)
  const doneCount = countedTasks.filter(t=>t._status==='past').length + autoBlockList.filter(autoBlockDone).length
  // When a task is in progress, the "now" indicator is drawn inside that task's
  // pill (see TimelineBlock), so we don't also drop a separate marker in the gap
  // after it. Only when nothing is current does the between-tasks marker show,
  // just before the first task that hasn't started yet.
  const hasCurrent = isToday && renderTasks.some(t=>t._status==='current')
  // The one task that draws "now" when several overlap: the first one down
  // the timeline that is in progress and has a length to place it in.
  // The task in Focus as it is now (its steps tick while the screen is open).
  const focusLive = focusTask ? (renderTasks.find(t => (t._key||t.id) === (focusTask._key||focusTask.id)) || focusTask) : null
  // Back from Focus with the task finished there: it shines once, or the folded
  // block or routine it is in does. One that was already done doesn't.
  const focusWas = useRef(null), openedDone = useRef(false)
  useEffect(() => {
    const was = focusWas.current
    focusWas.current = focusTask
    if (!was || focusTask || openedDone.current) return
    const t = tasksWithStatus.find(x => (x._key||x.id) === (was._key||was.id)) || tasksWithStatus.find(x => x.id === was.id)
    if (!t || !effectiveDone(t)) return
    const b = blockAt(t._mins)
    return shineOnce(t.id, [t.routine, ...(b ? [b, ...ancestorsOf(b).reverse()].map(x => x.id) : [])])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTask])
  const nowTaskKey = (() => { const t = nowHere != null ? renderTimed.find(x => x._status==='current' && x._dur && x._mins!=null && !effectiveDone(x)) : null; return t ? (t._key||t.id) : null })()
  // What sits inside a task (the MCAT session during the walk, a task drawn
  // inside it) taken as its steps, for a task with no checklist of its own.
  //   insideSteps: one step each, its own checklist as sub-steps (Focus Now)
  // Step ids: 'in:<key>' for the thing itself, 'in:<key>:<subId>' for one of its boxes.
  const insideOf = (host) => (companionsOf.get(host.id) || []).map(c => ({
    c, key: c._key || c.id, title: c.title || stripTimePrefix(c.label || ''),
    done: effectiveDone(c),
    subs: (c.subtasks || []).filter(x => (x.text || '').trim()),
  }))
  const insideSteps = (host) => insideOf(host).map(x => ({ id: 'in:' + x.key, text: x.title, done: x.done }))
  const insideSubs = (host) => Object.fromEntries(insideOf(host).filter(x => x.subs.length).map(x => ['in:' + x.key, x.subs.map(s => ({ id: s.id, text: s.text, done: !!s.done, own: true }))]))
  // Sub-steps you added inside a step (in Focus Now), ticked for the day in the
  // same record as the checklist: key <date>_<task>~<step>/<sub-step>.
  const subTickId = (task, stepId, subId) => `${task.id}~${stepId}/${subId}`
  // A repeating task, or a one-day copy of one: a change to it can be for one
  // day or for every later one too.
  const repeats = (task) => !!task && !!(recurringTasks || []).find(x => x.id === seriesOf(task.recurringId || task.id))
  // A one-day copy of a repeating task shares them with its series and the
  // series' other copies (lib/nestedSteps.js nestedFor), so Floss under Brush
  // teeth shows on every Rise and Shine, moved or not.
  const addedSubs = (task) => Object.fromEntries(Object.entries(nestedFor(datedSubs, task.id, dateKey)).map(([sid, list]) => [sid,
    list.map(c => ({ id: c.id, text: c.text, ask: repeats(task) && c.reuse !== 'once', done: !!(todos || {})[`${dateKey}_${subTickId(task, sid, c.id)}`] }))]))
  const editorNested = (task, day, all = false) => Object.fromEntries(Object.entries(nestedFor(datedSubs, task.id, day, { all }))
    .map(([sid, list]) => [sid, list.map(c => ({
      ...c, done: !!(todos || {})[`${day}_${subTickId(task,sid,c.id)}`],
    }))]))
  // Tick or untick a nested step from the task's editor, for the day it shows.
  const toggleEditorNested = (task, day, stepId, subId, next) => {
    const c = (nestedFor(datedSubs, task.id, day, { all:true })[stepId] || []).find(x => x.id === subId)
    if (!c) return
    syncToggle(subTickId(task, stepId, subId), c.text, task.tag || task.cat || null, day, !!next, { quiet: true })
  }
  const saveEditorNested = (source, originalDay, { id, day, scope, parents, draft, rules = {}, order = {}, texts = {} }) => {
    if (!parents.some(sid => (draft[sid] || []).length) && !Object.keys(rules).length && !Object.keys(order).length && !Object.keys(texts).length && source.id === id) return
    saveStepTimes(p => ({ ...p, subs: addFromEditor(p.subs, source.id, originalDay, { id, day, scope, parents, draft, rules, order, texts }, nestedWithLast(p.subs, todos)) }))
  }
  // The record as it is now, for an Undo tapped later.
  const stepTimesNow = useRef(stepTimes)
  stepTimesNow.current = stepTimes
  const STEP_CHANGED = 'changed'
  const DAYS = { today: ' Just today.', later: ' Today and later days.' }
  // `scope` on a repeating task: 'today' or 'later', as you picked.
  const addNestedStep = (task, stepId, text, scope = null) => {
    const clean = text.trim()
    if (!clean) return null
    const id = 'ss-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
    const entry = { id, text: clean, day: dateKey, reuse: !repeats(task) ? 'task' : scope === 'later' ? 'future' : 'once' }
    saveStepTimes(p => {
      const steps = p.subs[task.id] || {}
      return { ...p, subs: { ...p.subs, [task.id]: { ...steps, [stepId]: [...(steps[stepId] || []), entry] } } }
    })
    if (pushUndo) pushUndo(`Added ${clean}.`, () => {
      const now = (stepTimesNow.current.subs?.[task.id]?.[stepId] || []).find(c => c.id === id)
      if (!now || now.gone || now.off || now.text !== clean) return STEP_CHANGED
      saveStepTimes(p => ({ ...p, subs: { ...p.subs, [task.id]: { ...p.subs[task.id], [stepId]: (p.subs[task.id]?.[stepId] || []).filter(c => c.id !== id) } } }))
    }, { sentence: true })
    return id
  }
  // Take a nested step off from this day on. Earlier days keep it.
  const removeNestedStep = (task, stepId, subId, day = dateKey) => {
    const c = (nestedFor(datedSubs, task.id, day, { all:true })[stepId] || []).find(x => x.id === subId)
    if (!c) return
    saveStepTimes(p => ({ ...p, subs: removeNested(p.subs, task.id, stepId, c, day) }))
    if (pushUndo) pushUndo(`Removed ${c.text}.${!repeats(task) ? '' : c.reuse === 'once' ? DAYS.today : DAYS.later}`, () => {
      const still = Object.values(stepTimesNow.current.subs || {}).some(steps => (steps?.[stepId] || []).some(x => x?.id === subId && x.gone === day && x.text === c.text))
      if (!still) return STEP_CHANGED
      saveStepTimes(p => ({ ...p, subs: restoreNested(p.subs, task.id, stepId, c, day) }))
    }, { sentence: true })
  }
  // Take off one of the task's own steps: just this day, or from it on. A repeating task keeps it in its
  // list with the day it was taken off, so earlier days still show it and its
  // ticks, and nothing else in the routine moves. A task for one day just loses it.
  // Medicines are changed in the task itself.
  const canRemoveStep = (task) => !!editSteps && !isMedSync(seriesOf(task.id)) && (!!task.isCommitment || repeats(task))
  const removeStep = (task, stepId, scope = null) => {
    const step = (task.subtasks || []).find(x => x.id === stepId)
    if (!step) return
    const fam = seriesOf(task.recurringId || task.id), today = scope === 'today', backs = []
    const listOf = (x) => Array.isArray(x?.subtasks) ? x.subtasks : []
    const one = task.isCommitment ? (commitments || []).find(x => x.id === task.id) : null
    const later = scope === 'later' ? (commitments || []).filter(c => c.id !== task.id && c.date > dateKey && seriesOf(c.id) === fam) : []
    for (const x of [one, ...later]) {
      const i = listOf(x).findIndex(s => s.id === stepId)
      if (i < 0) continue
      const was = x.subtasks[i], before = x.subtasks[i - 1]?.id
      if (editSteps(x.id, false, l => l.filter(s => s.id !== stepId))) backs.push(() => editSteps(x.id, false, l => restoreStep(l, was, before)))
    }
    const tmpl = (recurringTasks || []).find(x => x.id === fam), was = listOf(tmpl).find(s => s.id === stepId)
    if (was && (!one || scope === 'later') && editSteps(fam, true, l => dropStep(l, stepId, dateKey, today))) backs.push(() => editSteps(fam, true, l => undropStep(l, was, dateKey, today)))
    if (backs.length && pushUndo) pushUndo(`Removed ${step.text}.${repeats(task) ? DAYS[scope] || '' : ''}`, () => backs.map(back => back()).every(Boolean) ? undefined : STEP_CHANGED, { sentence: true })
  }
  // Steps dragged into another order in Focus: the task's own (`inside` null) or
  // the ones inside a step. Saved where every screen reads them, so the list on
  // Today and the task sheet follow. `scope` for a repeating task: 'today', or
  // 'later' for this day and on. save() returns how to put them back, or null.
  const orderOf = (task) => {
    if (!task || !editSteps) return null
    const fam = seriesOf(task.recurringId || task.id), again = repeats(task)
    const one = task.isCommitment ? (commitments || []).find(x => x.id === task.id) : null
    const save = (inside, ids, scope) => {
      const day = again && scope !== 'later' ? dateKey : null
      if (inside) {
        const list = nestedFor(datedSubs, task.id, dateKey)[inside] || [], was = stepTimesNow.current.subs
        const put = ids.map(id => list.find(c => c.id === id)).filter(Boolean)
        saveStepTimes(p => ({ ...p, subs: orderNested(p.subs, task.id, inside, put, day) }))
        const back = () => { saveStepTimes(p => ({ ...p, subs: orderNestedBack(p.subs, was, task.id, inside) })); return true }
        // Kept for good, the same things in another task's step (Dental hygiene
        // in Wind down too) took the order as well: named, so it's seen.
        back.also = day ? [] : alsoNames(alikeSteps(was, task.id, inside, put.map(c => c.text)))
        return back
      }
      const to = [...(one ? [[one.id, false, one.subtasks]] : []),
        ...(again && (!one || scope === 'later') ? [[fam, true, (recurringTasks || []).find(x => x.id === fam)?.subtasks]] : []),
        ...(again && scope === 'later' ? (commitments || []).filter(c => c.id !== task.id && c.date > dateKey && seriesOf(c.id) === fam).map(c => [c.id, false, c.subtasks]) : [])]
      const done = to.filter(([id, repeating]) => editSteps(id, repeating, l => orderSteps(l, ids, repeating ? day : null)))
      if (!done.length) return null
      // Where something from the inventory was put is where it goes next time.
      const had = (recurringTasks || []).find(x => x.id === fam)?.inventory || []
      if (editInventory && had.length) editInventory(fam, l => guestSpots(l, ids, dateKey))
      return () => {
        if (editInventory && had.length) editInventory(fam, l => l.map(x => { const old = had.find(y => y.id === x.id); if (!old || old.after === x.after) return x; const { after, ...rest } = x; return old.after == null ? rest : { ...rest, after: old.after } }))
        return done.map(([id, repeating, was]) => editSteps(id, repeating, l => orderBack(l, was || []))).every(Boolean)
      }
    }
    return { save, say: (text, scope, back, also = []) => pushUndo?.(`Moved ${text}.${scope ? DAYS[scope] : ''}${also.length ? ` In ${new Intl.ListFormat('en').format(also)} too.` : ''}`, () => back() ? undefined : STEP_CHANGED, { sentence: true }) }
  }
  // The tasks those steps belong to, by name, each once.
  const alsoNames = (pairs) => [...new Set(pairs.map(({ key }) => {
    const id = seriesOf(key), r = (recurringTasks || []).find(x => x.id === id)
    return r ? stripTimePrefix(r.label || '') : ((commitments || []).find(c => c.id === id)?.text || '')
  }).filter(Boolean))]
  // Put a step right after another one. `scope` for a repeating task: 'today'
  // (this day only) or 'later' (from this day on, and in the later days that
  // were edited on their own). Days before this one never change. Returns how
  // to undo it, or null if nothing has the step it goes after.
  const putStepAfter = (task, stepId, step, scope, extra = {}) => {
    const fam = seriesOf(task.recurringId || task.id)
    const has = (x) => Array.isArray(x?.subtasks) && x.subtasks.some(s => s.id === stepId)
    const tmpl = (recurringTasks || []).find(x => x.id === fam)
    const one = task.isCommitment ? (commitments || []).find(x => x.id === task.id) : null
    const to = []
    if (has(one)) to.push([one.id, false, { ...step, ...extra }])
    if (has(tmpl) && (scope === 'later' || !one)) to.push([tmpl.id, true, { ...step, ...(scope === 'later' ? { from: dateKey } : { only: dateKey }) }])
    if (tmpl && scope === 'later') for (const c of commitments || []) {
      if (c.id !== task.id && c.date > dateKey && seriesOf(c.id) === fam && has(c)) to.push([c.id, false, { ...step, done: false }])
    }
    if (!to.length || !editSteps) return null
    // Only what this added is taken back: one that was already there is not.
    const added = to.filter(([id, repeating, x]) => editSteps(id, repeating, list => putStep(list, stepId, x)))
    return () => added.map(([id, repeating, x]) => editSteps(id, repeating, list => takeStep(list, x))).every(Boolean)
  }
  // Take a nested step out of the step it sits in and put it right after it, as
  // a step of its own with the same id, so its times and tick stay its own.
  const makeOwnStep = (task, stepId, subId, chosen = null) => {
    const c = (nestedFor(datedSubs, task.id, dateKey)[stepId] || []).find(x => x.id === subId)
    if (!c) return
    const scope = chosen || (c.reuse === 'once' ? 'today' : 'later')
    // Just today: tomorrow it is inside again, where it was.
    const [hide, show] = scope === 'today' ? [hideNestedOn, showNestedOn] : [removeNested, restoreNested]
    const nestedId = subTickId(task, stepId, subId), ownId = `${task.id}~${c.id}`
    const done = !!(todos || {})[`${dateKey}_${nestedId}`]
    const back = putStepAfter(task, stepId, { id: c.id, text: c.text }, scope, { done })
    if (!back) return
    // A one-day copy keeps ticks with its steps; the nested one's stays put.
    if (done && !task.isCommitment) moveStepTick(dateKey, nestedId, ownId)
    saveStepTimes(p => ({ ...p, subs: hide(p.subs, task.id, stepId, c, dateKey) }))
    const after = (task.subtasks || []).find(x => x.id === stepId)?.text || ''
    if (pushUndo) pushUndo(`Moved ${c.text} after ${after}.${chosen || !repeats(task) ? '' : DAYS[scope]}`, () => {
      // Renamed or taken out since: it stays as it is now, not in both places.
      if (!back()) return STEP_CHANGED
      if (!task.isCommitment) moveStepTick(dateKey, ownId, nestedId)
      saveStepTimes(p => ({ ...p, subs: show(p.subs, task.id, stepId, c, dateKey) }))
    }, { sentence: true })
  }
  // New words for one of the task's own steps, from Focus or the ⋯ on Today. A
  // name is the step's, not a day's, so it changes on the task, its series and
  // its later copies, and nothing is asked (the task sheet's Save still has
  // "this one only"). The step keeps its id, so its ticks and times stay its own.
  // Undo puts the old words back where it still says the new ones.
  const renameStep = (task, stepId, text) => {
    const step = (task.subtasks || []).find(x => x.id === stepId), words = String(text || '').trim()
    if (!step || !words || words === step.text || !editSteps) return
    const fam = seriesOf(task.recurringId || task.id)
    const one = task.isCommitment ? (commitments || []).find(x => x.id === task.id) : null
    const to = [...(one ? [[one.id, false]] : []),
      ...(repeats(task) ? [[fam, true], ...(commitments || []).filter(c => c.id !== task.id && c.date > dateKey && seriesOf(c.id) === fam).map(c => [c.id, false])] : [])]
    const done = to.filter(([id, repeating]) => editSteps(id, repeating, l => nameStep(l, stepId, words)))
    // One added for the day from the inventory (FocusShelf.jsx) keeps its new name there too.
    const guest = isGuest(stepId) && editInventory ? ((recurringTasks || []).find(x => x.id === fam)?.inventory || []).find(x => guestId(x.id, dateKey) === stepId) : null
    if (guest) editInventory(fam, l => l.map(x => x.id === guest.id ? { ...x, text: words } : x))
    if (!done.length && !guest) return
    if (pushUndo) pushUndo(`Renamed ${step.text} to ${words}.`, () => {
      if (guest) editInventory(fam, l => l.map(x => x.id === guest.id && x.text === words ? { ...x, text: step.text } : x))
      return done.map(([id, repeating]) => editSteps(id, repeating, l => l.some(x => x.id === stepId && x.text === words) ? nameStep(l, stepId, step.text) : l)).every(Boolean) ? undefined : STEP_CHANGED
    }, { sentence: true })
  }
  // The same for a step inside a step (lib/nestedSteps.js renameNested): the
  // same words under the same step change on the task's series and its copies too.
  const renameNestedStep = (task, stepId, subId, text) => {
    const c = (nestedFor(datedSubs, task.id, dateKey, { all:true })[stepId] || []).find(x => x.id === subId), words = String(text || '').trim()
    if (!c || !words || words === c.text) return
    saveStepTimes(p => ({ ...p, subs: renameNested(p.subs, task.id, stepId, c, words) }))
    if (pushUndo) pushUndo(`Renamed ${c.text} to ${words}.`, () => {
      const now = (nestedFor(stepTimesNow.current.subs, task.id, dateKey, { all:true })[stepId] || []).find(x => x.id === subId)
      if (!now || now.text !== words) return STEP_CHANGED
      saveStepTimes(p => ({ ...p, subs: renameNested(p.subs, task.id, stepId, { ...c, text: words }, c.text) }))
    }, { sentence: true })
  }
  // A new step after this one, from Focus Now.
  const addNextStep = (task, stepId, text, scope) => {
    const clean = text.trim()
    if (!clean) return
    const back = putStepAfter(task, stepId, { id: 'st-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), text: clean }, scope, { done: false })
    if (back && pushUndo) pushUndo(`Added ${clean}.`, () => back() ? undefined : STEP_CHANGED, { sentence: true })
  }
  // The routine's inventory (FocusShelf): what isn't on this day, and isn't in
  // the steps already, as itself or as a step of the same name. One that is a repeating task of its own (`of`) shows only
  // on days that task isn't on. Not for medications: a dose is never added.
  const shelfFor = (task) => {
    const fam = seriesOf(task.recurringId || task.id), tmpl = (recurringTasks || []).find(x => x.id === fam)
    const last = (task.subtasks || []).at(-1)
    if (!editInventory || !tmpl || !last || isMedSync(fam)) return null
    const mine = (x) => guestId(x.id, dateKey)
    const onToday = (id) => { const t = (recurringTasks || []).find(x => x.id === id); return !!t && recurringActiveOn(t, dateKey) && !(recurringExceptions || {})[occKey(id, dateKey)] }
    return {
      items: (tmpl.inventory || []).filter(x => !(task.subtasks || []).some(s => s.id === mine(x) || sameStep(s.text, x.text)) && !(x.of && onToday(x.of))),
      onAdd: (x) => {
        const back = putStepAfter(task, last.id, { id: mine(x), text: x.text, ...(x.of ? { of: x.of } : {}) }, 'today', { done: false })
        // Where you last put it, if you have; otherwise at the end.
        const unplace = back && x.after != null ? orderOf(task)?.save(null, placeGuest(task.subtasks.map(s => s.id), mine(x), x.after, tmpl.subtasks), 'today') : null
        if (back && pushUndo) pushUndo(`Added ${x.text}.`, () => { unplace?.(); return back() ? undefined : STEP_CHANGED }, { sentence: true })
      },
      onSave: (text) => { const x = { id: Date.now().toString(36), text }; editInventory(fam, l => l.some(y => y.text.toLowerCase() === text.toLowerCase()) ? l : [...l, x]) },
      onRemove: (x) => {
        editInventory(fam, l => l.filter(y => y.id !== x.id))
        if (pushUndo) pushUndo(`Removed ${x.text}.`, () => { editInventory(fam, l => l.some(y => y.id === x.id) ? l : [...l, x]) }, { sentence: true })
      },
    }
  }
  // One step that lists several: Today offers to split it, and never does it by
  // itself. Not while Focus is open, nor on a day it has been ticked or timed.
  const toSplit = (() => {
    if (!isToday || focusTask) return null
    for (const t of renderTasks) {
      if (!(t.subtasks || []).length) continue
      for (const [sid, list] of Object.entries(nestedFor(datedSubs, t.id, dateKey))) for (const c of list) {
        if (c.whole || !listedSteps(c.text) || !t.subtasks.some(x => x.id === sid)) continue
        const key = subKey(sid, c.id), sess = focusSession(pauseKeyFor(t))
        if ((todos || {})[`${dateKey}_${subTickId(t, sid, c.id)}`] || sess?.cur === key || sess?.acc?.[key] > 0 || sess?.done?.[key] != null) continue
        return { task: t, sid, c }
      }
    }
    return null
  })()
  const splitStep = () => {
    if (!toSplit) return
    const { task, sid, c } = toSplit
    saveStepTimes(p => ({ ...p, subs: splitNested(p.subs, task.id, sid, c, dateKey) }))
    if (pushUndo) pushUndo(`Split into ${listedSteps(c.text).length} steps.${!repeats(task) ? '' : c.reuse === 'once' ? DAYS.today : DAYS.later}`, () => {
      if (!splitUntouched(stepTimesNow.current.subs, task.id, sid, c, dateKey)) return STEP_CHANGED
      saveStepTimes(p => ({ ...p, subs: unsplitNested(p.subs, task.id, sid, c, dateKey) }))
    }, { sentence: true })
  }
  const keepStepWhole = () => {
    if (!toSplit) return
    const { task, sid, c } = toSplit
    saveStepTimes(p => ({ ...p, subs: keepWhole(p.subs, task.id, sid, c) }))
  }
  const closeFocus = (task, { ended = false } = {}) => {
    if (!ended && task) {
      const key = pauseKeyFor(task)
      const cur = focusPauses[key]
      if (cur?.pausedAt && cur.closedAt == null) {
        persistFocusPauses({ ...focusPauses, [key]:{ ...cur, closedAt:Date.now() } })
      }
    }
    setFocusTask(null)
  }
  // Every step's sub-steps for a task: the boxes of a task drawn inside it,
  // then the ones you added.
  const subStepsOf = (task) => {
    const out = (task.subtasks || []).length ? {} : insideSubs(task)
    for (const [sid, list] of Object.entries(addedSubs(task))) out[sid] = [...(out[sid] || []), ...list]
    return out
  }
  // What you put on each task and step of this day (lib/putOn.js), then a meal's own food, as rows under it.
  const stepNames = (task) => Object.fromEntries([...(task.subtasks || []).map(s => [s.id, s.text]), ...Object.entries(subStepsOf(task)).flatMap(([sid, list]) => list.map(c => [subKey(sid, c.id), c.text]))])
  const inDay = at => at >= dayStartMs && at < new Date(addDays(dateKey, 1) + 'T00:00:00').getTime()
  const putHere = putOn([...Object.values(foods || {}).filter(f => f?.on && inDay(f.eatenAt)).map(foodItem), ...pics.filter(p => p.on && inDay(p.at))], allTasks, t => Object.keys(stepNames(t)))
  // One dragged onto a task shows on the line where that task is.
  const shownAt = (on) => { const m = lineMins(on, timedSorted.filter(t => !deleted.includes(t.id))); return m == null ? null : new Date(dayStartMs).setHours(0, m, 0, 0) }
  const spotName = (at) => { const [id, step] = String(at || '').split('~'), t = id && allTasks.find(x => spotOf(x.id) === id); return t ? (step && stepNames(t)[step]) || t.title || stripTimePrefix(t.label) : '' }
  const onPut = putOnTask ? (item, to, name) => putOnTask(item, to, name)
    .then(() => pushUndo?.(to ? `Put on ${name}` : `Taken off ${spotName(item.on) || 'the task'}`, () => putOnTask(item, item.on, spotName(item.on)).catch(() => {}))).catch(() => {}) : null
  const onSpot = (id, step = '') => {
    const items = [...(step ? [] : (ateOn.get(id) || []).map(foodItem)), ...(putHere.get(spotOf(id, step)) || [])]
    return items.length ? <OnTask items={items} onPut={onPut} onOpen={x => (x.kind === 'food' ? onOpenMeal?.(x.id) : onOpenPic?.(x))} /> : null
  }
  // Is this really inside the task (not just going on at the same time)?
  const heldIn = (task, c) => !!c._during || [outingHost, duringHost, riderHost].some(m => m.get(c.id) === task.id)
  const heldMissed = (task, c) => heldIn(task, c) && missedBelow(markedNotDone(task), { done: effectiveDone(c), dose: isMedSync(c.id) })
  // Any step Focus or Do this now shows, where its answer is kept: a step of
  // the task, or a task held inside it (and that one's own steps).
  const markAt = (task, path, done, stepDone = false) => {
    const [sid, cid] = String(path).split('/')
    const x = sid.startsWith('in:') ? insideOf(task).find(y => 'in:' + y.key === sid) : null
    const own = marksOf(task)
    if (!x) return own && { ...own.of(path, done, { stepDone }), set: (text, on) => own.set(path, text, on) }
    const missed = !x.done && (markedNotDone(x.c) || heldMissed(task, x.c))
    if (!cid) return { missed, held: !saidIt(x.c), set: (text, on) => markNotDone(x.c, on) }
    const list = x.subs.some(c => c.id === cid) ? marksOf(x.c) : own, at = list === own ? path : cid
    return list && { ...list.of(at, done, { above: missed }), set: (text, on) => list.set(at, text, on) }
  }
  // Ticked, or said you didn't get to it: not the one to do next.
  const answered = (task, path, x, stepDone) => !!x.done || !!markAt(task, path, false, stepDone)?.missed
  // Tick or untick one sub-step, in the record its box lives in. Never ticks
  // the step it sits in.
  const setSubStep = (task, stepId, subId, next) => {
    const sub = (subStepsOf(task)[stepId] || []).find(c => c.id === subId)
    if (!sub || !!sub.done === !!next) return
    if (sub.own) {
      const [, key] = String(stepId).split(':')
      const x = insideOf(task).find(y => y.key === key)
      if (x) toggleSubtask(x.c, subId)
      return
    }
    syncToggle(subTickId(task, stepId, subId), sub.text, task.tag, dateKey, !!next, { quiet: true })
  }
  // The steps Focus Now and Do this now go through for a task.
  const stepsOf = (task) => (task.subtasks || []).length ? task.subtasks : insideSteps(task)
  // Where Focus Now is on a task (the step and sub-step being timed), if it
  // has been opened today and that step is still open.
  const focusAt = (task) => {
    const sess = focusSession(pauseKeyFor(task))
    if (!sess || !sess.cur) return null
    const [sid, cid] = String(sess.cur).split('/')
    const st = stepsOf(task).find(x => x.id === sid)
    if (!st || answered(task, sid, st)) return null
    const sub = cid ? (subStepsOf(task)[sid] || []).find(c => c.id === cid && !answered(task, subKey(sid, cid), c)) : null
    return { id: sid, subId: sub ? cid : null, text: sub ? sub.text : st.text, stepText: st.text }
  }
  // Tick one of those steps: the box in that task's checklist, or the task itself.
  const tickInside = (host, sid) => {
    const [, key, subId] = String(sid).split(':')
    const x = insideOf(host).find(y => y.key === key)
    if (!x) return
    if (subId) { const sub = x.subs.find(s => s.id === subId); if (sub && !sub.done) toggleSubtask(x.c, subId); return }
    if (!x.done) syncToggle(x.c.id, x.c.label, x.c.tag, x.c.isCommitment ? null : dateKey, true)
  }
  // Open one of those steps again: untick the task it stands for.
  const untickInside = (host, sid) => {
    const [, key, subId] = String(sid).split(':')
    const x = insideOf(host).find(y => y.key === key)
    if (!x) return
    if (subId) { const sub = x.subs.find(s => s.id === subId); if (sub && sub.done) toggleSubtask(x.c, subId); return }
    if (x.done) syncToggle(x.c.id, x.c.label, x.c.tag, x.c.isCommitment ? null : dateKey, false)
  }
  // Keep the time you actually did a step that is a session in its own right
  // (the MCAT walk), from when you started it to when you ticked it.
  const keepStudyTime = (host, run) => {
    if (!run || !String(run.step || '').startsWith('in:') || !(run.ms >= 60000)) return
    const [, key] = String(run.step).split(':')
    const x = insideOf(host).find(y => y.key === key)
    if (!x || !x.c._during) return
    const hm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
    const at = run.at || Date.now()
    const startAt = Number.isFinite(run.observedStartAt) ? run.observedStartAt : null
    const entry = { id: JSON.stringify([host.id, run.step]), name: x.title, start: startAt == null ? '' : hm(startAt), end: hm(at), mins: Math.round(run.ms / 60000), activeMs: run.ms, startAt, host: host.title || stripTimePrefix(host.label || ''), at }
    getStudyTimes().then(all => setStudyTimes({ ...all, [dateKey]: putStudyTime(all[dateKey], entry) })).catch(() => {})
  }
  // Today as one line for Do this now: the timed tasks (not the blocks that
  // hold them, not the ones drawn inside another task), each with its
  // checklist. Two that overlap are done one after the other.
  const doNowTasks = new Map()
  // A task with no end time that has started: it runs until you end it.
  const runningOpen = (t) => isToday && !!t?.openEndedTimer && t.openEndedTimer.endAt == null && Date.now() >= t.openEndedTimer.startAt
  const doNowItems = !isToday ? [] : tasksWithStatus
    .filter(t => t._mins != null && !t.isBlock && !t.isBlockBand && !companionIds.has(t.id))
    .map(t => {
      const key = t._key || t.id
      doNowTasks.set(key, t)
      return {
        key, id: t.id, title: t.title || stripTimePrefix(t.label || ''),
        start: t._mins, dur: runningOpen(t) ? Math.max(1, now - t._mins + 1) : (t._dur || 0), done: settled(t), fixed: isFixed(t),
        color: t.color || (categories || []).find(x => x.id === t.tag)?.color || TAG_COLORS[t.tag] || null,
        steps: stepsOf(t).map(x => ({ id: x.id, text: x.text, done: answered(t, x.id, x) })),
        along: [],
      }
    })
  const doNow = isToday ? whatNow(doNowItems, now) : null
  // The step that is now, for a task: where Focus Now is on it; otherwise,
  // for the task Do this now points to, its first open step and that step's
  // first open sub-step. The checklist on the day and the Do this now card
  // both read this, and all of it comes from the day's ticks.
  const nowStepFor = (task) => {
    if (!isToday) return null
    const f = focusAt(task)
    if (f) return f
    if (!doNow || doNow.mode !== 'do' || !doNow.step || doNow.item.key !== (task._key || task.id)) return null
    const sub = (subStepsOf(task)[doNow.step.id] || []).find(c => !answered(task, subKey(doNow.step.id, c.id), c))
    return { id: doNow.step.id, subId: sub ? sub.id : null, text: sub ? sub.text : doNow.step.text, stepText: doNow.step.text }
  }
  // The task Do this now points to (the one being done, else the next one).
  const doNowTask = doNow && (doNow.item || doNow.upcoming) ? doNowTasks.get((doNow.item || doNow.upcoming).key) || null : null
  // On your phone when it's time for a shower: one gentle question, sent by the
  // cloud only if you really are (lib/drift.js). Tapping it asks here (doingSheet).
  const lastTick = (() => {
    const ticks = Object.values(stepTimes.manualChecks?.[dateKey] || {}).flatMap(x => Object.values(x || {}))
    const ran = (stepTimes.runs || []).filter(r => r.day === dateKey).map(r => r.at || 0)
    return Math.max(0, ...ticks, ...ran)
  })()
  const driftList = !isToday ? null : (() => {
    const open = doNowItems.filter(it => !it.done && (it === doNow?.item || it.start > now))
    return driftReminders({ now: Date.now(), nick: savedYou()?.nick || '', url: import.meta.env.BASE_URL || '/',
      items: open.map(it => {
        const t = doNowTasks.get(it.key), at = it === doNow?.item ? nowStepFor(t) : null, first = it.steps.find(x => !x.done)
        return { key: `${dateKey}/${it.key}`, title: it.title, step: at?.text || first?.text || '', stepKey: `${dateKey}/${it.key}/${at ? [at.id, at.subId].filter(Boolean).join('/') : first?.id || ''}`,
          startMs: dayStartMs + it.start * 60000, endMs: dayStartMs + (it.start + it.dur) * 60000,
          since: it === doNow?.item ? Math.max(lastTick, Date.parse(t?.startedAt) || 0) : 0, dose: isMedSync(it.id), paused: !!focusPauses[pauseKeyFor(t)]?.pausedAt }
      }) })
  })()
  const driftSig = driftList && JSON.stringify(driftList)
  useEffect(() => { if (driftList) setExtraReminders('drift', driftList) }, [driftSig])   // eslint-disable-line react-hooks/exhaustive-deps
  // "Are you showering right now?", from the notification, in the blob's sheet.
  // Yes leaves you to it. Already did ticks it. Not yet gets a reminder of what
  // she wanted (notYet), with Focus, ten more minutes, or "Didn't get to it".
  const askedAbout = (at) => {
    const task = isToday && at && [...doNowTasks].find(([k]) => at === `${dateKey}/${k}` || at.startsWith(`${dateKey}/${k}/`))
    if (!task) return null
    const [key, t] = task, [sid, cid] = at.slice(`${dateKey}/${key}/`.length).split('/')
    const step = sid && stepsOf(t).find(x => x.id === sid), sub = cid && (subStepsOf(t)[sid] || []).find(c => c.id === cid)
    if (settled(t) || (sid && (!step || answered(t, sid, step))) || (cid && (!sub || answered(t, subKey(sid, cid), sub, step.done)))) return null
    return { t, sid, cid, text: sub?.text || step?.text || t.title || stripTimePrefix(t.label || '') }
  }
  // The step's clock in Focus, from the answer (lib/stepTimer.js): "Not yet"
  // forgets what it ran and waits at 0:00; "Yes" or Start runs it from now.
  // Not while the task is on a break: Resume there starts it.
  const stepClock = (t, sid, cid, answer) => {
    if (!sid) return
    const k = pauseKeyFor(t), sess = focusSession(k), key = cid ? subKey(sid, cid) : sid
    if (!sess) return
    const next = answer === 'notYet' ? notStarted(sess, key) : focusPauses[k]?.pausedAt ? sess : startOn(sess, key, Date.now())
    if (next !== sess) putFocusSession(k, next)
  }
  const doingSheet = (() => {
    const x = askedAbout(doing)
    if (!x) return null
    const { t, sid, cid, text } = x
    const close = () => { setDoing(null); setNotNow(false) }
    if (notNow) {
      const start = t._mins == null ? 0 : dayStartMs + t._mins * 60000
      const r = notYet({ text, nick: savedYou()?.nick || '', sessions: appUse, since: Math.min(Date.now(), Math.max(start, lastTick, Date.parse(t.startedAt) || 0) || Date.now()), now: Date.now(),
        late: lateNow({ now: Date.now(), bedAt: sleepPlan?.bedAt, firstStart: sleepPlan?.firstStart, night: !!campfire }) })
      const later = () => { const at = { key: doing, at: Date.now() + LATER_MINS * 60000 }; close(); setAskLater(at); try { localStorage.setItem('bloom_doing_later', JSON.stringify(at)) } catch {} }
      const missed = () => { close(); if (sid) markAt(t, cid ? subKey(sid, cid) : sid, false)?.set(text, true); else markNotDone(t, true) }
      const begin = () => { close(); stepClock(t, sid, cid, 'yes'); openFocus(t) }, bed = r.bed && bedtime?.start
      return <PromptSheet key="not-yet" title={r.say} sub={r.seen} testId="doing-next" onClose={close}>
        {bed ? <button type="button" className="rail-log" data-testid="next-bed" onClick={() => { close(); bedtime.start({ ask: false }) }}>Goodnight</button>
          : <button type="button" className="rail-log" data-testid="next-start" onClick={begin}>Start {text}</button>}
        <div className="mind-links">
          {bed && <button type="button" className="mind-link" data-testid="next-start" onClick={begin}>Start {text}</button>}
          {!r.bed && <button type="button" className="mind-link" data-testid="next-later" onClick={later}>{LATER_MINS} more minutes</button>}
          <button type="button" className="mind-link" data-testid="next-missed" onClick={missed}>{NOT_DONE_LABEL}</button>
        </div>
      </PromptSheet>
    }
    const did = () => {
      close()
      if (cid) { markManualCheck(t, subKey(sid, cid)); setSubStep(t, sid, cid, true) }
      else if (sid?.startsWith('in:')) tickInside(t, sid)
      else if (sid) { markManualCheck(t, sid); toggleSubtask(t, sid) }
      else syncToggle(t.id, t.title || t.label, t.tag, t.isCommitment ? null : dateKey, true)
    }
    return <PromptSheet key="doing" title={driftWords(text)} testId="doing-sheet" onClose={close}>
      <button type="button" className="rail-log" data-testid="doing-yes" onClick={() => { stepClock(t, sid, cid, 'yes'); close() }}>Yes</button>
      <div className="mind-links">
        <button type="button" className="mind-link" data-testid="doing-did" onClick={did}>Already did</button>
        <button type="button" className="mind-link" data-testid="doing-not" onClick={() => { stepClock(t, sid, cid, 'notYet'); setNotNow(true) }}>Not yet</button>
      </div>
    </PromptSheet>
  })()
  // Asked again after the ten minutes, unless it's answered by then.
  const laterAbout = askLater && askLater.at > Date.now() ? askedAbout(askLater.key) : null
  const laterList = laterAbout ? [laterReminder(askLater, { nick: savedYou()?.nick || '', text: laterAbout.text, url: import.meta.env.BASE_URL || '/' })] : []
  const laterSig = JSON.stringify(laterList)
  useEffect(() => { if (isToday) setExtraReminders('driftLater', laterList) }, [laterSig, isToday])   // eslint-disable-line react-hooks/exhaustive-deps
  // ?now=1: open Focus Now on that task once the day is worked out.
  useEffect(() => {
    if (!doNowOpen || !doNow) return
    if (doNowTask) openFocus(doNowTask)
    setDoNowOpen(false)
    try { const u = new URL(window.location.href); if (u.searchParams.has('now')) { u.searchParams.delete('now'); window.history.replaceState(null, '', u.pathname + u.search + u.hash) } } catch {}
  })
  // Each open checklist step's minutes, for the ones that have any: set by you,
  // or what it usually takes (lib/doNow.js stepPlanMins), as in Focus Now.
  const plannedMinutesFor = task => stepTimes.plans?.[dateKey]?.[task.id] || {}
  const setPlannedMinutes = (task, step, minutes) => {
    const key = task.id
    saveStepTimes(prev => {
      const byTask = prev.plans?.[dateKey] || {}
      const plan = { ...(byTask[key] || {}) }
      if (minutes == null) delete plan[step]
      else plan[step] = minutes
      return { ...prev, plans: { ...prev.plans, [dateKey]: { ...byTask, [key]:plan } } }
    })
  }
  const stepMinsFor = (task) => {
    if (!(task.subCount > 0)) return null
    return stepPlanMins({ steps: task.subtasks.filter(x => !x.done), runs: stepTimes.runs, task: task.id, plannedMins: plannedMinutesFor(task) })
  }
  // Compare timings only from this task's occurrence, not another day or
  // an estimate. Prefer the local session (which includes very short runs).
  const recordedStepMs = useMemo(() => {
    const byTask = Object.create(null)
    for (const run of stepTimes.runs || []) {
      if (run.day !== dateKey || !run.task || !run.step || !(run.ms > 0)) continue
      const steps = (byTask[run.task] ||= Object.create(null))
      const key = run.parent ? subKey(run.parent, run.step) : run.step
      if (!steps[key] || (run.at ?? 0) >= (steps[key].at ?? 0)) steps[key] = run
      // Also under its own id, for one that was made its own step after.
      if (run.parent && !steps[run.step]) steps[run.step] = run
    }
    return byTask
  }, [stepTimes.runs, dateKey])
  const doneStepMsFor = (task) => {
    const synced = recordedStepMs[task.id] || {}
    const local = focusSession(pauseKeyFor(task))
    const manual = stepTimes.manualChecks?.[dateKey]?.[task.id] || {}
    const out = Object.fromEntries([...new Set([...Object.keys(synced), ...Object.keys(local?.done || {})])].map(key => {
      const run = synced[key]
      const localAt = local?.doneAt?.[key] || 0
      const fromLocal = local?.done?.[key] > 0 && (!run || localAt > (run.at || 0))
      const at = fromLocal ? localAt : run?.at || 0
      return [key, manual[key] != null && manual[key] >= at ? 0 : fromLocal ? local.done[key] : run?.ms]
    }))
    // Timed as a step of its own, then put back inside one: still its time.
    for (const [sid, list] of Object.entries(nestedFor(datedSubs, task.id, dateKey))) {
      for (const c of list) if (out[subKey(sid, c.id)] == null && out[c.id] != null) out[subKey(sid, c.id)] = out[c.id]
    }
    return out
  }
  // A timeline checkbox isn't a timing measurement. Keep old runs as history,
  // but stop attributing their duration to this manually changed checkmark.
  const markManualCheck = (task, key) => {
    const at = Date.now()
    saveStepTimes(prev => {
      const day = prev.manualChecks?.[dateKey] || {}
      return { ...prev, manualChecks: { ...prev.manualChecks, [dateKey]: { ...day, [task.id]: { ...day[task.id], [key]: at } } } }
    })
  }
  const nowInsertIdx = (isToday && !hasCurrent) ? renderTimed.findIndex(t=>t._mins!==null&&t._mins>now) : -1
  // When nothing is in progress, you're on a break — so the very next task that
  // hasn't started yet gets a "Start now" button, letting you pull it forward
  // however small the gap before it is (a rendered break card only appears for
  // 5-min-plus gaps, so short lulls would otherwise have no way to start early).
  const nextUpcomingRow = (isToday && !hasCurrent)
    ? (renderTasks.find(t => t._mins!==null && (t._mins>now || (openWorkEnd()!=null && t._mins>=openWorkEnd())) && t._status==='upcoming' && !isFixed(t) && !isWorkItem(t) && !settled(t)) ?? null)
    : null
  // How far through today's schedule we are (0–1), for the header progress bar:
  // elapsed span from the first task's start to the last task's end.
  const dayStart = tasksWithStatus.find(t=>t._mins!==null)?._mins ?? null
  const lastTimed = [...tasksWithStatus].reverse().find(t=>t._mins!==null)
  const dayEnd = lastTimed ? ((lastTimed._time && lastTimed._dur) ? hhmmToMins(lastTimed._time)+lastTimed._dur : lastTimed._mins) : null
  const dayProgress = (isToday && dayStart!==null && dayEnd!==null && dayEnd>dayStart)
    ? Math.max(0, Math.min(1, (now - dayStart) / (dayEnd - dayStart))) : (isToday ? 0 : 0)

  function minsUntilNext(i) {
    const cur=tasksWithStatus[i]
    if (cur._mins===null) return null
    for (let j=i+1;j<tasksWithStatus.length;j++) {
      if (tasksWithStatus[j]._mins!==null) return tasksWithStatus[j]._mins-cur._mins
    }
    return null
  }

  // Move one later piece of a task done in pieces (its `_slot`) without
  // touching the task's first time or its other pieces. Several pieces of the
  // same task can move in one shift, so the edits pile up per task before each
  // write. The prior pieces go onto `reverts` so Undo puts them back.
  const slotMover = (reverts) => {
    const pending = {}
    return (t, mins) => {
      const c = (commitments || []).find(x => x.id === t.id)
      if (!c) return
      const orig = (Array.isArray(c.extraSlots) ? c.extraSlots : []).filter(x => x && x.time)
      if (!pending[t.id]) { pending[t.id] = orig.map(x => ({ ...x })); reverts.push({ id: t.id, changes: { extraSlots: orig } }) }
      const i = t._slot - 1
      if (!pending[t.id][i]) return
      pending[t.id][i] = { ...pending[t.id][i], time: minsToHHMM(mins) }
      updateCommitment(t.id, { extraSlots: [...pending[t.id]] })
    }
  }

  // A drag moves only the edited task before offering to shift others.
  // A repeating task moves for this day only. Undo puts it back.
  const dragMoveTo = (t, mins) => {
    if (!t || t._mins == null || mins == null || mins === t._mins || partPositions[t.id] || partHosts[t.id]) return
    // Dragging a part moves its whole block by the same amount.
    if (t.isPart) { const b = blockRowOf(t.partOf); if (b) dragMoveTo(b, b._mins + (mins - t._mins)); return }
    const commitReverts = []
    const prevOverrides = timeOverrides
    if (t._slot && updateCommitment) slotMover(commitReverts)(t, mins)
    else if (t.isCommitment && updateCommitment) { commitReverts.push({ id: t.id, time: savedTime(t) }); updateCommitment(t.id, { time: minsToHHMM(mins) }) }
    else {
      const overrides = { ...timeOverrides, [t.id]: mins }
      setTimeOverrides(overrides)
      localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(overrides))
    }
    const name = (t.title || stripTimePrefix(t.label || '')).trim()
    if (pushUndo) pushUndo(`moved ${name || 'a task'} to ${fmtTimeLabel(mins)}`, () => {
      setTimeOverrides(prevOverrides)
      localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(prevOverrides))
      commitReverts.forEach(r => updateCommitment && updateCommitment(r.id, r.changes || { time: r.time }))
    })
    if (!t._slot) maybePromptShift(t.id, mins)
  }

  // ── Fix a clash (the button on a flagged task) ───────────────
  // What a tap would move, from lib/clashes.js: the later task to when the
  // earlier one ends, and whatever it then runs into after it. Something
  // already ticked off stays where it is, and so does an event that keeps
  // its time (coffee at 9): rather than push something onto it, the fix moves
  // the earlier task earlier. What sits inside a moved task ("meanwhile")
  // moves with it by the same amount.
  const clashPlanFor = (laterId) => {
    const c = clashes.get(laterId)
    if (!c) return null
    const items = clashItems.map(x => {
      const t = renderTimed.find(r => rowKey(r) === x.id)
      return { ...x, fixed: x.fixed || (!!t && keepsTime(t)) || (x.id !== laterId && !!t && settled(t)) }
    })
    const walls = morningItems().filter(x => x.isBlock ? (x.fixed || (x.auto && holdsItsTime({ ...x, isBlock: false }))) : holdsItsTime(x))
      .map(x => ({ id: x.id, mins: x.mins, dur: x.dur }))
    const plan = planClashFix(items, laterId, c.withId, { walls })
    if (!plan) return null
    return movesWithCompanions(plan.moves)
  }
  // A one-off with a day but no time that won't happen today goes to
  // tomorrow as it is: same length, notes and steps, still without a time.
  // Vivian, Dec 11: items like these "should be pushed to the next day".
  const moveToTomorrow = (t) => {
    const from = t.date || dateKey
    updateCommitment(t.id, { date: shiftKey(from, 1) })
    if (pushUndo) pushUndo(`moved ${t.title || stripTimePrefix(t.label || '') || 'a task'} to tomorrow`, () => updateCommitment(t.id, { date: from }))
  }
  // Why a flagged task has no move to offer. "Both have fixed times" only when
  // they both do; otherwise moving it would run into something that keeps its
  // time, or past midnight.
  const noMoveNote = (laterId, withId) => {
    const holds = (id) => {
      const x = clashItems.find(y => y.id === id), t = renderTimed.find(r => rowKey(r) === id)
      return !!x && (x.fixed || (!!t && keepsTime(t)))
    }
    return holds(laterId) && holds(withId) ? 'Both have fixed times.' : 'Moving it would run into something that keeps its time.'
  }
  // Each move as the timeline knows it, with what rides inside the task.
  const movesWithCompanions = (list) => {
    const moves = []
    for (const m of list) {
      const t = renderTimed.find(r => rowKey(r) === m.id)
      if (!t) return null
      moves.push({ ...m, task: t, name: t.title || stripTimePrefix(t.label || '') })
      for (const x of companionsOf.get(t.id) || []) {
        if (x._during || x._mins == null || outingHost.has(x.id) || effectiveDone(x)) continue
        if (moves.some(y => y.id === x.id) || list.some(y => y.id === x.id)) continue
        moves.push({ id: x.id, from: x._mins, to: x._mins + (m.to - m.from), task: x, name: x.title || stripTimePrefix(x.label || ''), along: true })
      }
    }
    return moves
  }
  // The morning's fix: every task in the run, and the block it sits in, moved
  // earlier by the same amount, for this day only.
  const morningMovesFor = (r) => {
    if (!r || !r.canFit) return []
    const out = []
    const add = (m) => { if (!out.some(y => y.id === m.id)) out.push(m) }
    for (const m of r.moves) {
      const b = blockShiftItems().find(x => x.id === m.id)
      if (b) { add({ ...m, task: b, name: b.title }); continue }
      const t = renderTimed.find(x => rowKey(x) === m.id) || tasksWithStatus.find(x => x.id === m.id && !x._slot)
      if (!t) continue
      add({ ...m, task: t, name: t.title || stripTimePrefix(t.label || '') })
      for (const x of companionsOf.get(t.id) || []) {
        if (x._during || x._mins == null || outingHost.has(x.id) || effectiveDone(x) || r.moves.some(y => y.id === x.id)) continue
        add({ id: x.id, from: x._mins, to: x._mins - r.delta, task: x, name: x.title || stripTimePrefix(x.label || ''), along: true })
      }
    }
    return out
  }
  // Make the moves. scope 'today' moves a repeating task for this day only (the
  // day's own time, like a drag); 'every' changes its series time, and drops
  // any one-day move it had from today on. Undo puts all of it back.
  const applyClashFix = (moves0, scope = 'today') => {
    // A part moves by moving its block (once, however many of its parts move).
    const moves = []
    for (const m of moves0 || []) {
      if (!m?.task?.isPart) { moves.push(m); continue }
      const b = blockRowOf(m.task.partOf)
      if (!b || moves.some(x => x.task?.id === b.id)) continue
      moves.push({ ...m, id: b.id, task: b, from: b._mins, to: b._mins + (m.to - m.task._mins), name: b.title })
    }
    if (!moves.length) return
    const prevOverrides = timeOverrides
    const overrides = { ...timeOverrides }
    const commitReverts = [], seriesReverts = [], seriesSaves = []
    const moveSlot = slotMover(commitReverts)
    for (const m of moves) {
      const t = m.task
      if (t._slot && updateCommitment) moveSlot(t, m.to)
      else if (t.isCommitment && updateCommitment) { commitReverts.push({ id: t.id, time: savedTime(t) }); updateCommitment(t.id, { time: minsToHHMM(m.to) }) }
      else if (t.isRecurring && scope === 'every' && updateRecurringTask && (recurringTasks || []).some(x => x.id === (t.recurringId || t.id))) {
        const tmpl = (recurringTasks || []).find(x => x.id === (t.recurringId || t.id))
        seriesReverts.push(tmpl)
        seriesSaves.push({ ...tmpl, label: shiftLabelTime(tmpl.label, m.to) })
        clearOverrideFrom(tmpl.id, dateKey)
        delete overrides[t.id]
      } else overrides[t.id] = m.to
    }
    setTimeOverrides(overrides)
    localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(overrides))
    // One series at a time: each save rewrites the stored list, so two at once
    // could leave only the second.
    if (seriesSaves.length) (async () => { for (const t of seriesSaves) await updateRecurringTask(t.id, t) })()
    const first = moves[0]
    const others = moves.length - 1
    if (pushUndo) pushUndo(`moved ${first.name || 'a task'} to ${fmtTimeLabel(first.to)}${others ? ` and ${others} more` : ''}`, () => {
      setTimeOverrides(prevOverrides)
      localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(prevOverrides))
      commitReverts.forEach(r => updateCommitment && updateCommitment(r.id, r.changes || { time: r.time }))
      if (seriesReverts.length && updateRecurringTask) (async () => { for (const tm of seriesReverts) await updateRecurringTask(tm.id, tm) })()
    })
  }
  // ── A morning that runs into something that keeps its time ──
  // Rise and Shine at 8:30 with the walk and breakfast after it, and coffee
  // with Ann at 9:00: the wake-up says so, and one tap moves the whole
  // morning earlier for that day so it ends at 9:00. Undo puts it back.
  const morningHit = morningCheck()
  const morningKey = morningKeepKey(morningHit)
  const morningKept = !!morningKey && clashKept.includes(morningKey)
  const morningChain = new Set(morningHit && !morningKept ? morningHit.chain : [])
  const morningFlag = morningHit ? (() => {
    const r = morningHit
    const others = r.chain.filter(id => id !== r.wake.id)
      .map(id => { const t = tasksWithStatus.find(x => x.id === id); return t ? (t.title || stripTimePrefix(t.label || '')) : null }).filter(Boolean)
    const list = others.length > 1 ? `${others.slice(0, -1).join(', ')} and ${others[others.length - 1]}` : (others[0] || '')
    const moves = r.canFit ? morningMovesFor(r) : []
    return {
      testid: 'morning-clash', label: 'Morning runs into an event', selfId: r.wake.id, todayOnly: true,
      withTitle: r.event.title, kept: morningKept, moves,
      heading: `Your morning runs into ${r.event.title || 'the next event'} at ${fmtTimeLabel(r.event.mins)}`,
      line: r.last.id === r.wake.id
        ? `${r.last.title} ends at ${fmtTimeLabel(r.last.end)}.`
        : `${r.last.title} ends at ${fmtTimeLabel(r.last.end)}. ${list} ${others.length > 1 ? 'move' : 'moves'} ${r.delta} min earlier too.`,
      note: 'There isn’t room earlier in the morning.',
      fixLabel: `Wake at ${fmtTimeLabel(r.wakeTo)}`,
      keepLabel: 'Keep as is',
      keptLabel: `runs into ${r.event.title || 'an event'}`,
      onFix: (mv) => applyClashFix(mv, 'today'),
      onKeep: () => saveClashKept([...clashKept.filter(x => x !== morningKey), morningKey]),
      onUnkeep: () => saveClashKept(clashKept.filter(x => x !== morningKey)),
    }
  })() : null
  // The fix for two things in different places: the later one moves to leave
  // time to get there, or the earlier one ends that long before; the same
  // plan as an overlap, with the trip as the gap.
  const placeMovesFor = (f) => {
    const all = [
      ...clashItems.map(x => { const p = placeItem(x.id); return { ...x, fixed: p ? p.fixed : x.fixed } }),
      ...placeItems.filter(x => !x.row),
    ]
    const walls = morningItems().filter(x => x.isBlock ? (x.fixed || (x.auto && holdsItsTime({ ...x, isBlock: false }))) : holdsItsTime(x))
      .filter(x => !all.some(y => y.id === x.id)).map(x => ({ id: x.id, mins: x.mins, dur: x.dur }))
    const plan = planClashFix(all, f.b.id, f.a.id, { walls, gap: f.travel || 0 })
    if (!plan) return []
    const out = []
    for (const m of plan.moves) {
      const blk = blockShiftItems().find(x => x.id === m.id)
      if (blk) { if (!out.some(y => y.id === m.id)) out.push({ ...m, task: blk, name: blk.title }); continue }
      const one = movesWithCompanions([m])
      if (!one) return []
      for (const y of one) if (!out.some(z => z.id === y.id)) out.push(y)
    }
    return out
  }
  const whereWords = (x) => !x.place ? 'somewhere else'
    : x.place.kind === 'lab' ? 'at the lab' : x.place.kind === 'home' ? 'at home'
    : x.place.kind === 'set' ? `at ${x.place.name}` : 'somewhere else'
  const placeKeepKey = (f) => `place:${keepKey(f.a, f.b)}`
  const placeFlagFor = (rowId) => {
    const f = placeFlags.get(rowId)
    if (!f) return null
    const key = placeKeepKey(f)
    const kept = clashKept.includes(key)
    const A = f.a.title || 'the task before it', B = f.b.title || 'the next task'
    const wa = whereWords(f.a), wb = whereWords(f.b)
    const where = (wa === 'somewhere else' && wb === 'somewhere else') || wa === wb
      ? 'They’re in different places.'
      : `${A} is ${wa}, and ${B} is ${wb}.`
    const timer = f.a.timer ? f.a : f.b.timer ? f.b : null
    const timerLine = timer ? ` You start and finish ${timer.title} at the lab.` : ''
    const trip = f.kind === 'travel'
      ? (f.a.place && f.b.place && Number.isFinite(f.a.place.lat) && Number.isFinite(f.b.place.lat)
        ? ` Getting from one to the other takes about ${f.travel} min.`
        : ` Bloom allows ${f.travel} min to get between places.`)
      : ''
    return {
      testid: 'place-clash', label: 'In different places', selfId: f.self.id,
      withTitle: f.other.title, kept, todayOnly: true,
      moves: kept ? [] : placeMovesFor(f),
      heading: f.kind === 'travel'
        ? (f.gap > 0 ? `${f.gap} min to get from ${A} to ${B}` : `No time to get from ${A} to ${B}`)
        : `${A} and ${B} overlap`,
      line: where + timerLine + trip,
      note: 'Bloom couldn’t find a time that fits both.',
      keepLabel: 'Keep as is',
      onFix: (mv) => applyClashFix(mv, 'today'),
      onKeep: () => saveClashKept([...clashKept.filter(x => x !== key), key]),
      onUnkeep: () => saveClashKept(clashKept.filter(x => x !== key)),
    }
  }
  const keepClash = (laterId, keep) => {
    const k = clashKeyOf(laterId)
    if (!k) return
    saveClashKept(keep ? [...clashKept.filter(x => x !== k), k] : clashKept.filter(x => x !== k))
  }
  // For the editor: would this time run into something on the day? Returns a
  // plain sentence, or null.
  const clashNoteFor = ({ id = null, date, time, durationMins, block }) => {
    if (block || !time || !(durationMins > 0) || date !== dateKey) return null
    const hits = clashesForTime(clashItems.filter(x => x.taskId !== id), { mins: hhmmToMins(time), dur: durationMins })
    if (!hits.length) return null
    const names = hits.slice(0, 3).map(h => `${h.title || 'a task'} (${fmtTimeLabel(h.mins)} – ${fmtTimeLabel(h.mins + h.dur)})`)
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]
    return `This overlaps ${list}.`
  }

  // ── Off work ─────────────────────────────────────────────────
  // The card shows while your evening is waiting (above), or once you're past
  // when you usually leave with evening tasks already gone by. "I'm off work"
  // lines up the ones you keep checked, back to back from now, inside a new
  // After Work block; the rest come off today (a one-off goes to Inbox tasks,
  // a repeating one is skipped for today). Undo puts all of it back.
  const viewWeekday = new Date(dateKey + 'T12:00:00').getDay()
  const showOffWork = !!addCommitment && isToday && viewWeekday >= 1 && viewWeekday <= 5 && now < END_OF_DAY_MINS
    && !afterWorkToday && !offWorkHidden && offWorkItems.length > 0
    && (holdingEvening || leftLate || parkedEvening.length > 0 || (Number.isFinite(eveningFrom) && now >= eveningFrom && eveningTasks.some(t => t._mins < now)))
  const [offWorkStartPick, setOffWorkStartPick] = useState(null)   // a time you set in the card
  const offWorkStart = offWorkStartPick ?? leftWorkMins ?? Math.ceil(now / 5) * 5
  const [offWorkSkip, setOffWorkSkip] = useState(() => new Set())   // unchecked in the card
  const toggleOffWorkPick = (id) => setOffWorkSkip(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const hideOffWork = (forToday) => { const v = forToday === true || (offWorkHiddenAt != null && !workBlock) ? '1' : String(Math.floor(now)); setOffWorkHiddenAt(v); try { localStorage.setItem(OFF_WORK_HIDE, v) } catch {} }
  // Getting home comes first: the bus (or any commute) leads the line.
  const isCommuteRow = (t) => /\b(bus|commute|drive home|train|subway|ride home)\b/i.test(String(t.title || t.label || ''))
  const offWorkLine = (keep) => lineUpFrom(offWorkStart, [...keep.filter(isCommuteRow).map(t => ({ ...t, _mins: -1 })), ...keep.filter(t => !isCommuteRow(t))])
  // Fixed things and plans with people this evening: they stay where they are.
  const eveningPinned = (isToday && Number.isFinite(eveningFrom))
    ? allTasks.map(t => ({ ...t, _mins: taskMins(t) }))
        .filter(t => t._mins != null && t._mins >= eveningFrom && !t._slot && !deleted.includes(t.id) && (isFixed(t) || !!t.person || EVENING_STAYS_TAGS.has(t.tag))
          && !(hasCompletionRecord(t) && isDoneCheck(t.id, t.isCommitment)))
        .sort((a, b) => a._mins - b._mins)
    : []
  // A one-off's own saved time, so Undo puts it back exactly where it was.
  const savedTime = (t) => ((commitments || []).find(c => c.id === t.id)?.time) ?? null
  // ── On the bus home: one ask to start the evening ─────────────────────
  // When your phone shows you moving after Work's planned end, Bloom asks
  // once to start the evening. It plans tonight's flexible items from when
  // you'll be home until you need to be asleep for tomorrow's first thing,
  // with the sleep your own records show your fine days came after
  // (lib/eveningPlan.js). Items that don't fit start unticked. Nothing moves
  // until you tap Use these times.
  const BUS_ASKED = 'bloom_bus_evening_' + dateKey
  const [busAsked, setBusAsked] = useState(() => { try { return localStorage.getItem(BUS_ASKED) === '1' } catch { return false } })
  const markBusAsked = (on) => { setBusAsked(on); try { if (on) localStorage.setItem(BUS_ASKED, '1'); else localStorage.removeItem(BUS_ASKED) } catch {} }
  const movingNow = (() => {
    const st = (placeStops || [])[(placeStops || []).length - 1]
    return !!st && !!st.trip && !st.key && st.end == null && Date.now() - (st.seenAt ?? st.start) < TRIP_FRESH_MS
  })()
  const workDueEnd = (() => {
    const ws = blocks.filter(b => isWorkItem({ title: b.label }))
    return ws.length ? Math.max(...ws.map(b => b.plannedEnd ?? b.end)) : null
  })()
  const busSleep = useMemo(() => learnedSleep({ nights, checkins: wlCheckins, fallbackHours: sleepNeedHours }), [nights, wlCheckins, sleepNeedHours])
  const busLoad = useMemo(() => loadLink({ days: doneByDay({ commitments, todos, from: addDays(dateKey, -42), to: addDays(dateKey, -1) }), checkins: wlCheckins }),
    [commitments, todos, wlCheckins, dateKey])   // eslint-disable-line react-hooks/exhaustive-deps
  const tomorrowFirst = sleepPlan && sleepPlan.date === addDays(dateKey, 1) && Number.isFinite(sleepPlan.firstStart) ? sleepPlan : null
  const busBedMins = tomorrowFirst ? Math.round((tomorrowFirst.firstStart - busSleep.mins * 60000 - dayStartMs) / 60000) : null
  const busMargin = busLoad && busLoad.lower ? 30 : 0
  const busTrips = offWorkItems.filter(t => isCommuteRow(t) || COMMUTE_WORDS.test(String(t.title || t.label || '')))
  const busItems = offWorkItems.filter(t => !busTrips.includes(t))
  const busHome = Math.ceil(Math.max(now + 10, ...busTrips.map(t => t._mins + (t._dur || 0)).filter(m => m > now)) / 5) * 5
  // What stays tonight: pinned items, and pinned stretches drawn as blocks
  // (a game night with things inside it), but not Work or After Work itself.
  const busPinned = [
    ...eveningPinned.filter(t => t._mins + (t._dur || 0) > busHome),
    ...blocks.filter(b => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > busHome && b.start >= (Number.isFinite(eveningFrom) ? eveningFrom : 0)
        && !isWorkItem({ title: b.label }) && !/after\s*work/i.test(b.label || '') && (isFixed(b) || EVENING_STAYS_TAGS.has(b.cat)))
      .map(b => ({ id: b.id, title: b.label, label: b.label, _mins: b.start, _dur: b.end - b.start })),
  ].sort((a, b) => a._mins - b._mins)
  const busPlan = planEvening({ items: busItems.map(t => ({ id: t.id, dur: t._dur || 0, mins: t._mins })), walls: busPinned.map(t => ({ mins: t._mins, dur: t._dur || 0 })),
    from: busHome, bedMins: busBedMins, margin: busMargin })
  const [busPick, setBusPick] = useState({})   // your ticks on the card: id → on
  const busOn = (id) => (id in busPick ? busPick[id] : !busPlan.cut.includes(id))
  const showBusEvening = !!updateCommitment && isToday && viewWeekday >= 1 && viewWeekday <= 5 && movingNow && !busAsked && !afterWorkToday
    && workDueEnd != null && now >= workDueEnd - 15 && busItems.length > 0
  // Times for what you keep, in order from when you're home, around what's pinned.
  const busLine = () => planEvening({ items: busItems.filter(t => busOn(t.id)).map(t => ({ id: t.id, dur: t._dur || 0, mins: t._mins })),
    walls: busPinned.map(t => ({ mins: t._mins, dur: t._dur || 0 })), from: busHome, bedMins: null })
  const startBusEvening = async () => {
    const placed = busLine().keep
    const drop = busItems.filter(t => !busOn(t.id))
    const overrides = { ...timeOverrides }
    const prevOverrides = timeOverrides, prevDeleted = deleted
    const reverts = [], hideToday = []
    for (const p of placed) {
      const t = busItems.find(x => x.id === p.id)
      if (t._parked) { reverts.push({ id: t.id, changes: { time: null, parked: t._parked } }); updateCommitment(t.id, { time: minsToHHMM(p.start), parked: null }) }
      else if (t.isCommitment) { reverts.push({ id: t.id, changes: { time: savedTime(t) } }); updateCommitment(t.id, { time: minsToHHMM(p.start) }) }
      else overrides[t.id] = p.start
    }
    const unhide = placed.map(p => busItems.find(x => x.id === p.id)).filter(t => t?._awWaiting).map(t => t.id)
    for (const t of offWorkItems) if (t._awWaiting) delete overrides['aw:' + t.id]
    for (const t of drop) {
      if (t._parked) { reverts.push({ id: t.id, changes: { date: dateKey, time: null, parked: t._parked } }); updateCommitment(t.id, { date: null, time: null, parked: null }) }
      else if (t.isCommitment) { reverts.push({ id: t.id, changes: { date: dateKey, time: savedTime(t) } }); updateCommitment(t.id, { date: null, time: null }) }
      else hideToday.push(t.id)
    }
    // Your After Work block starts when you're home, as with Start After Work.
    const total = placed.length ? Math.max(...placed.map(p => p.start + (busItems.find(x => x.id === p.id)._dur || 0))) - busHome : 0
    const blockId = afterWorkBlock ? null : 'c-afterwork-' + Date.now()
    if (afterWorkBlock) {
      if (afterWorkBlock.isCommitment) {
        const c = todayCommitments.find(x => x.id === afterWorkBlock.id)
        reverts.push({ id: afterWorkBlock.id, changes: { time: c?.time || null } })
        updateCommitment(afterWorkBlock.id, { time: minsToHHMM(busHome) })
      } else overrides[afterWorkBlock.id] = busHome
    }
    setTimeOverrides(overrides)
    localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(overrides))
    if (hideToday.length || unhide.length) setDeleted(prev => { const next = [...new Set([...prev.filter(id => !unhide.includes(id)), ...hideToday])]; localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(next)); return next })
    markBusAsked(true); markAwStarted(true); setBusPick({})
    if (blockId && placed.length && addCommitment) {
      await addCommitment({ id: blockId, text: 'After Work', date: dateKey, time: minsToHHMM(busHome), durationMins: total,
        cat: 'personal', done: false, block: true, createdAt: new Date().toISOString() })
    }
    if (pushUndo) pushUndo('started your evening', () => {
      setTimeOverrides(prevOverrides)
      localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(prevOverrides))
      setDeleted(prevDeleted); localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(prevDeleted))
      reverts.forEach(r => updateCommitment(r.id, r.changes))
      if (blockId && placed.length && deleteCommitment) deleteCommitment(blockId)
      markBusAsked(false); markAwStarted(false)
    })
  }
  const startAfterWork = async () => {
    const keep = offWorkItems.filter(t => !offWorkSkip.has(t.id))
    const drop = offWorkItems.filter(t => offWorkSkip.has(t.id))
    const start = offWorkStart
    const { placed, total } = offWorkLine(keep)
    const overrides = { ...timeOverrides }
    const prevOverrides = timeOverrides
    const prevDeleted = deleted
    const reverts = []
    for (const p of placed) {
      const t = keep.find(x => x.id === p.id)
      if (t._parked && updateCommitment) { reverts.push({ id: t.id, changes: { time: null, parked: t._parked } }); updateCommitment(t.id, { time: minsToHHMM(p.start), parked: null }) }
      else if (t.isCommitment && updateCommitment) { reverts.push({ id: t.id, changes: { time: savedTime(t) } }); updateCommitment(t.id, { time: minsToHHMM(p.start) }) }
      else overrides[t.id] = p.start
    }
    // Repeats that waited while Work ran late: placed ones come back on the
    // day, dropped ones stay off it; either way they stop waiting.
    const unhide = placed.map(p => keep.find(x => x.id === p.id)).filter(t => t?._awWaiting).map(t => t.id)
    for (const t of offWorkItems) if (t._awWaiting) delete overrides['aw:' + t.id]
    const hideToday = []
    for (const t of drop) {
      if (t._parked && updateCommitment) { reverts.push({ id: t.id, changes: { date: dateKey, time: null, parked: t._parked } }); updateCommitment(t.id, { date: null, time: null, parked: null }) }
      else if (t.isCommitment && updateCommitment) { reverts.push({ id: t.id, changes: { date: dateKey, time: savedTime(t) } }); updateCommitment(t.id, { date: null, time: null }) }
      else hideToday.push(t.id)
    }
    // Your After Work block starts now: a repeating one moves for today only;
    // with none on the day, one is made for today.
    const blockId = afterWorkBlock ? null : 'c-afterwork-' + Date.now()
    if (afterWorkBlock) {
      if (afterWorkBlock.isCommitment && updateCommitment) {
        const c = todayCommitments.find(x => x.id === afterWorkBlock.id)
        reverts.push({ id: afterWorkBlock.id, changes: { time: c?.time || null } })
        updateCommitment(afterWorkBlock.id, { time: minsToHHMM(start) })
      } else overrides[afterWorkBlock.id] = start
    }
    setTimeOverrides(overrides)
    localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(overrides))
    if (hideToday.length || unhide.length) setDeleted(prev => { const next = [...new Set([...prev.filter(id => !unhide.includes(id)), ...hideToday])]; localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(next)); return next })
    markAwStarted(true)
    if (blockId && keep.length) {
      // Awaited so this undo (which also puts the times back) is the one the
      // toast offers, not the plain "added" one the add itself registers.
      await addCommitment({ id: blockId, text: 'After Work', date: dateKey, time: minsToHHMM(start), durationMins: total,
        cat: 'personal', done: false, block: true, createdAt: new Date().toISOString() })
    }
    setOffWorkSkip(new Set()); setOffWorkStartPick(null)
    if (pushUndo) pushUndo('started After Work', () => {
      setTimeOverrides(prevOverrides)
      localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(prevOverrides))
      setDeleted(prevDeleted); localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(prevDeleted))
      reverts.forEach(r => updateCommitment && updateCommitment(r.id, r.changes))
      if (blockId && keep.length && deleteCommitment) deleteCommitment(blockId)
      markAwStarted(false)
    })
  }

  // ── Shift whole day to new start ─────────────────────────────
  // The first open task starts at the new time and everything after it that
  // isn't pinned moves by the same amount, Work and other blocks included
  // (they used to stay behind). Moving later, a task that would land on
  // something pinned steps to just after it (lib/slideDay.js).
  const handleShiftDay = (newStartTime) => {
    if (!newStartTime) return
    const [h, m] = newStartTime.split(':').map(Number)
    const newStartMins = h * 60 + m

    // Find earliest timed undone task to use as anchor
    const timedUndone = tasksWithStatus
      .filter(t => t._mins !== null && t._status !== 'past')
      .sort((a, b) => a._mins - b._mins)
    if (!timedUndone.length) return

    const earliestMins = timedUndone[0]._mins
    const offset = newStartMins - earliestMins
    setShiftDayOpen(false)
    if (!offset) return
    const items = slideItems().filter(x => x.isBlock || timedUndone.some(t => t.id === x.id))
    const ids = followersOf(items, { from: earliestMins })
    const plan = offset > 0 ? slidePlan(items, ids, offset) : null
    if (ids.length) applyTimeShift({ id: timedUndone[0].id, title: timedUndone[0].title, label: timedUndone[0].label, _mins: earliestMins }, offset, ids, plan?.targets ?? null, { splits: plan?.splits || [] })
  }

  // A task with no time of its own that a shift pushes past midnight. It comes
  // off this day (carried to your other devices with the day's moves). A
  // repeating task that happens tomorrow anyway, like a daily Take meds, is
  // only taken off: a copy on tomorrow would sit next to tomorrow's own. Any
  // other gets a one-off copy on tomorrow, as before. Returns what was done,
  // so the shift can say so and its undo can remove the copy.
  const sendOnToTomorrow = (t) => {
    const key = addDays(dateKey, 1)   // the day after the one being shifted
    setDeleted(prev => { if (prev.includes(t.id)) return prev; const next = [...prev, t.id]; try { localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(next)) } catch {} return next })
    const tomorrowHasIt = t.isRecurring && recurringOccurrencesForDate(recurringTasks, key, recurringExceptions).some(o => o.id === t.id)
    if (tomorrowHasIt || !addCommitment) return { copyId: null }
    const copyId = 'shifted-' + t.id + '-' + Date.now()
    addCommitment({ id: copyId, text: String(t.title || t.label || '').replace(/^~?\d{1,2}:\d{2}\s*(?:AM|PM)\s*(?:—\s*)?/i, '').trim(),
      date: key, cat: t.tag, note: `Shifted from ${dateKey} — ran out of day`, done: false })
    return { copyId }
  }

  // ── Shift to now ──────────────────────────────────────────────
  // Actually move things: the tapped task starts now, and the tasks the user
  // chose (selectedIds) get packed in after it. Anything not chosen stays put.
  // Commitment times update for real; local todos use the label-shift override.
  const applyShift = (pivotTask, selectedIds, { strictSelection = false } = {}) => {
    const pivotMins = pivotTask._mins ?? parseTimeMins(pivotTask.label)
    if (pivotMins===null || partPositions[pivotTask.id] || partHosts[pivotTask.id]) return
    const sel = new Set(selectedIds)
    const overrides = { ...timeOverrides }
    const prevOverrides = timeOverrides                 // for Undo
    const prevDeleted = deleted                         // tasks hidden from this day, for Undo
    const commitReverts = []                            // {id, time} for Undo
    const moveSlot = slotMover(commitReverts)
    let shifted=0, committed=0, fixed=0, dropped=0
    const copies = []                                   // tomorrow's copies, for Undo
    const pos = {}                                      // where things land, for the morning check below

    const setStart = (t, mins) => {
      if (t.isPart || partPositions[t.id] || partHosts[t.id]) return    // parts are rearranged in their block
      if (!t._slot) pos[t.id] = mins
      if (t._slot && updateCommitment) moveSlot(t, mins)
      else if (t.isCommitment && updateCommitment) { commitReverts.push({ id: t.id, time: savedTime(t) }); updateCommitment(t.id, { time: minsToHHMM(mins) }) }
      else overrides[t.id] = mins
    }
    const sendToTomorrow = (t) => {
      const key = addDays(dateKey, 1)   // the day after the one being shifted
      if (t.isCommitment && updateCommitment) { committed++; commitReverts.push({ id: t.id, changes: { date: dateKey, time: savedTime(t) } }); updateCommitment(t.id, { date: key, time: null }) }
      else { const { copyId } = sendOnToTomorrow(t); if (copyId) { copies.push(copyId); committed++ } else dropped++ }
    }

    const pivotDur = pivotTask._dur || 0
    setStart(pivotTask, now); shifted++
    let cursor = now + pivotDur

    tasksWithStatus
      .filter(t => t.id!==pivotTask.id && t._mins!==null && t._mins>=pivotMins)
      .sort((a,b)=>a._mins-b._mins)
      .forEach(t=>{
        const dur = t._dur || 0
        if (isFixed(t)) { cursor=Math.max(cursor,t._mins+dur); return }
        // Something you ticked yourself stays where it is, ticked (Dec 8).
        if (tickedByHand(t)) { cursor=Math.max(cursor,t._mins+dur); return }
        if (!sel.has(t.id) || t.isPart) { cursor=Math.max(cursor,t._mins+dur); return }   // not chosen → leave
        if (t._mins >= cursor) { cursor=t._mins+dur; return }                 // no overlap → leave in place
        if (cursor >= DAY_MINS) { if (!t._slot) sendToTomorrow(t); return }
        setStart(t, cursor); shifted++
        // A routine / block / auto-complete task's checkmark should follow its
        // NEW time, not a stale tap: drop any explicit record so it re-derives
        // from the clock — ticked once the new slot has passed, unticked until
        // then. That's the whole point when you push a routine later.
        if ((t.autoComplete || (t.routine && routineIds.has(t.routine)) || inAnyBlock(t)) && clearCompletion) {
          clearCompletion(t.id, t.isCommitment ? null : dateKey)
        }
        cursor += dur
      })

    // As in applyTimeShift below: a morning slid into something that keeps
    // its time starts earlier instead, unless the morning was what you started.
    let wake = null
    const fit = strictSelection ? null : morningCheck(pos)
    if (fit && fit.canFit && pos[fit.wake.id] != null && !fit.moves.some(m => m.id === pivotTask.id)) {
      const pool = [...tasksWithStatus, ...blockShiftItems()]
      for (const m of fit.moves) {
        const t = pool.find(x => x.id === m.id && !x._slot)
        if (t) setStart(t, m.to)
      }
      wake = { title: fit.wake.title, to: fit.wakeTo, event: fit.event.title, at: fit.event.mins }
    }
    setTimeOverrides(overrides)
    localStorage.setItem('vivian_timeshift_'+dateKey, JSON.stringify(overrides))
    setShiftResult({ shifted, committed, dropped, fixed, wake })
    // Undo restores the timeline to exactly where it was: the recurring/local
    // overrides and any commitment start times we moved. Re-timed routine steps
    // then re-derive their checkmarks from the restored times.
    if (pushUndo && (shifted || committed || dropped)) {
      pushUndo('shifted the schedule', () => {
        setTimeOverrides(prevOverrides)
        localStorage.setItem('vivian_timeshift_'+dateKey, JSON.stringify(prevOverrides))
        // Anything sent to tomorrow comes back onto this day, and its copy there goes.
        if (committed || dropped) { setDeleted(prevDeleted); localStorage.setItem('vivian_deleted_'+dateKey, JSON.stringify(prevDeleted)) }
        copies.forEach(id => deleteCommitment && deleteCommitment(id))
        commitReverts.forEach(r => updateCommitment && updateCommitment(r.id, r.changes || { time: r.time }))
      })
    }
  }

  // Has this task been started today? Yes when you tapped Start now, when a
  // check-in saw you get to its place, when its own timer is running, or when
  // Focus Now has already timed or paused it. Its planned time coming round
  // doesn't count: that is the plan, not you starting.
  const isRunning = (task) => {
    if (nowHere == null || !task) return false
    if (runningOpen(task)) return true
    const key = pauseKeyFor(task), rec = focusPauses[key]
    if (rec?.startedAt != null) return (rec.slot || 0) === (task._slot || 0)
    if (stampMins(task.startedAt) != null && !task.endedAt) return true
    if (rec?.pausedAt || rec?.pauses?.length) return true
    const sess = focusSession(key)
    return !!sess && (sess.since != null || Object.values(sess.acc).some(ms => ms > 0))
  }
  // The second half of a double tap on Start now, or on an answer to its
  // question, lands on whatever is there by then (Pause, Mark done, a choice).
  // It does nothing.
  const lastTap = useRef(null), startTap = useRef(null)
  const heldTap = () => { startTap.current = lastTap.current && { ...lastTap.current, at: Date.now() } }
  useEffect(() => {
    const on = (e) => {
      const was = startTap.current
      if (!e.detail) { lastTap.current = null; return }          // from the keyboard
      if (was && Date.now() - was.at < 600 && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 30) { e.preventDefault(); e.stopPropagation(); return }
      lastTap.current = { x: e.clientX, y: e.clientY }
    }
    window.addEventListener('click', on, true)
    return () => window.removeEventListener('click', on, true)
  }, [])
  // Start it: whatever has to move, then when it really began. If anything
  // moved, one Undo puts it all back, and the task is not started again.
  const beginTask = (task, move = null) => {
    const key = pauseKeyFor(task), at = Date.now()
    const was = focusPausesNow.current[key] || null, wasSession = focusSession(key)
    const keep = (rec) => { const next = { ...focusPausesNow.current }; if (rec) next[key] = rec; else delete next[key]; persistFocusPauses(next) }
    const undoable = () => pushUndo?.(`started “${task.title || stripTimePrefix(task.label || '') || 'task'}”`, () => { keep(was); putFocusSession(key, wasSession) })
    asOneUndo(() => {
      keep({ pauses: [...(was?.pauses || []), ...(was?.pausedAt ? [{ from: was.pausedAt, to: at }] : [])], pausedAt: null, startedAt: at, ...(task._slot ? { slot: task._slot } : {}) })
      if (move) { undoable(); move() }
      if (leaveWorkFor(task) && !move) undoable()
    })
  }
  // "Start now", on the day and in Focus Now. The task moves to now, unless it
  // has a fixed time or is already there. A medication moves like any other, and
  // so does a component of a block, in its block (startInBlock). If that runs it into something after it that can move, it
  // asks first what else should move, and nothing changes until you answer.
  // From good morning nothing is asked: what comes after just moves along with it.
  const partRowsNow = useRef(null)
  partRowsNow.current = containerPartRows
  const saveOrder = (day, host, layout) => saveContainerParts(day, host, layout, partRevision(partRowsNow.current?.[containerPartKey(day)]?.value, host))
  // The order with this one begun at `to`, or null when it isn't in one.
  const startInBlock = (row, to) => {
    const host = partHosts[row.id] ? row.id : partPositions[row.id]?.host, plan = host && partHosts[host]
    if (!plan || !saveContainerParts || isFixed(row)) return null
    const happened = new Set(plan.parts.filter(p => { const t = tasksWithStatus.find(x => x.id === p.id); return !t || tickedByHand(t) || markedNotDone(t) || t.startedAt || isFixed(t) || (p.id !== row.id && isRunning(t)) }).map(p => p.id))
    const band = blocks.find(b => b.id === host)
    const layout = host !== row.id ? startPart(plan, hostStarts[host], row.id, to, happened, band ? Math.round(band.plannedEnd ?? band.end) : null)
      : happened.size ? null : movedLayout(plan, hostStarts[host], to)
    if (!layout) return null
    const { start, parts, base, until, auto } = plan, day = dateKey
    const before = { start, parts: parts.map(({ host: _, ...p }) => p), ...(base != null ? { base } : {}), ...(until != null ? { until } : {}), ...(auto ? { auto } : {}) }
    return () => {
      // Another save may still be on its way: once more in a moment.
      const saved = saveOrder(day, host, layout).then(async status => status === 'saved' ? status : (await new Promise(r => setTimeout(r, 900)), saveOrder(day, host, layout)))
      pushUndo?.(`moved “${row.title || stripTimePrefix(row.label || '') || 'task'}” to ${fmtTimeLabel(to)}`, () => { saved.then(status => { if (status === 'saved') saveOrder(day, host, before) }) })
    }
  }
  const handleShiftToNow = (task, { ask = true } = {}) => {
    const mins = task?._mins ?? parseTimeMins(task?.label)
    if (mins == null || nowHere == null) return
    heldTap()
    // After midnight, last night's: it moves to now by itself, as nothing is planned after it.
    // A one-off, or something from before the evening, starts where it is.
    if (stillNight) {
      const can = repeats(task) && !task._slot && !task.isPart && !partHosts[task.id] && !isFixed(task) && !tickedByHand(task) && nightMins(now, usualStart(task.id)) >= 1440
      if (can && Math.abs(nowHere - mins) >= 2) beginTask(task, () => moveOccurrenceForDay(task.id, now))
      else if (!isRunning(task) || focusPauses[pauseKeyFor(task)]?.pausedAt) beginTask(task)
      return
    }
    // Starting a part now moves its whole block, so the part starts now and
    // the others keep their order around it.
    const row = task.isPart ? blockRowOf(task.partOf) : task
    const delta = now - mins
    const order = row && Math.abs(delta) >= 2 && !tickedByHand(row) ? startInBlock(row, row._mins + delta) : null
    if (order) { beginTask(task, order); return }
    if (!row || Math.abs(delta) < 2 || keepsManualTime(row) || tickedByHand(row)) {
      const rec = focusPauses[pauseKeyFor(task)]
      if (!isRunning(task) || rec?.pausedAt) beginTask(task)
      return
    }
    const to = row._mins + delta, end = to + (row._dur || 0)
    const inTheWay = (x) => x._mins < end && x._mins + Math.max(1, x._dur || 0) > to
    // A later piece of a task done in pieces: what comes after it is packed in behind it.
    if (task._slot) {
      const rest = tasksWithStatus
        .filter(t => t.id!==task.id && t._mins!==null && t._mins>=mins
          && !partPositions[t.id] && !partHosts[t.id] && !t._slot && !t.isPart && !keepsTime(t) && !tickedByHand(t))
      if (!rest.some(inTheWay)) { beginTask(task, () => applyShift(task, [], { strictSelection:true })); return }
      setShiftPlan({ pivot:task, rest, doneIds:new Set(rest.filter(t => isDoneCheck(t.id,t.isCommitment)).map(t => t.id)), startsNow:true, starts:task })
      return
    }
    const items = slideItems(row.id)
    const plan = delta > 0 ? slidePlan(items, followersOf(items, { from:row._mins - 0.5, pivotId:row.id }), delta) : { targets: {}, splits: [] }
    const targets = plan.targets
    const clash = items.some(x => targets[x.id] != null && inTheWay({ _mins:x.mins, _dur:x.dur }))
    if (clash && ask && offerShiftChoices(row, delta, targets, { pivotTo:to, starts:task })) return
    const along = clash && !ask ? targets : {}
    beginTask(task, () => applyTimeShift(row, delta, [row.id, ...Object.keys(along)], { ...along, [row.id]:to }, { strictSelection:true, note:ask, splits: clash && !ask ? plan.splits : [] }))
  }

  // Start now on the medication card starts the dose's row here as well.
  const startDose = useRef(null)
  startDose.current = (id) => { const t = tasksWithStatus.find(x => x.id === id); if (t && isToday && !effectiveDone(t)) handleShiftToNow(t) }
  useEffect(() => {
    const h = (e) => startDose.current?.(e.detail.id)
    window.addEventListener('bloom-start-dose', h)
    return () => window.removeEventListener('bloom-start-dose', h)
  }, [])

  // ── Reschedule the rest after a time edit ────────────────────
  // Slide the chosen later tasks by the SAME amount the edited task moved
  // (keeping their spacing), instead of packing them to "now" like the Start-now
  // shift. Commitment times move for real; local/recurring todos use the day's
  // override. Re-timed routine/block/auto-complete steps drop their explicit
  // check so the checkmark re-derives from the clock — ticked once the new slot
  // has passed, unticked until then.
  // splits: tasks split around something fixed by the slide (lib/slideDay.js slidePlan), kept as the day's parts
  // fits: tasks it stepped past something fixed in place, said as a fit (lib/fitDay.js noteFit)
  const applyTimeShift = (pivot, delta, selectedIds, targets = null, { quiet = false, note = true, strictSelection = false, manual = false, splits = [], fits = [] } = {}) => {
    if ((!delta && !targets) || !selectedIds.length) return
    const sel = new Set(selectedIds)
    const overrides = { ...timeOverrides }
    const prevOverrides = timeOverrides
    const prevDeleted = deleted                         // tasks hidden from this day, for Undo
    const commitReverts = []
    const moveSlot = slotMover(commitReverts)
    let shifted = 0, committed = 0, dropped = 0
    const copies = []                                   // tomorrow's copies, for Undo
    const pos = {}                                      // where things land, for the morning check below
    const setStart = (t, mins) => {
      if (t.isPart || partPositions[t.id] || partHosts[t.id]) return    // parts are rearranged in their block
      if (!t._slot) pos[t.id] = mins
      if (t._slot && updateCommitment) moveSlot(t, mins)
      else if (t.isCommitment && updateCommitment) { commitReverts.push({ id: t.id, time: savedTime(t) }); updateCommitment(t.id, { time: minsToHHMM(mins) }) }
      // A dose keeps the time it was planned for beside its new one, so it's still asked about then (lib/medCheck.js).
      else if (isMedSync(t.id)) Object.assign(overrides, moveDose(overrides, t.id, doseAsked(t.id, overrides) ?? t._mins, mins))
      else overrides[t.id] = mins
    }
    // Timeline tasks plus blocks (e.g. "Work") — a block can ride along with the
    // rest of the day when selected, moving by the same delta as everything else.
    const pool = [...tasksWithStatus, ...blockShiftItems()]
    pool
      .filter(t => sel.has(t.id) && t._mins !== null && !isFixed(t) && (t.isBlock || !tickedByHand(t)) && (!strictSelection || (!t._slot && (t.id === pivot.id || !(manual ? keepsManualTime(t) : keepsTime(t))))))
      .sort((a, b) => a._mins - b._mins)
      .forEach(t => {
        // Where lib/slideDay.js placed it (stepped past something pinned, or
        // moved up only as far as now); else by the same amount as the rest.
        const target = (!t._slot && targets && targets[t.id] != null) ? targets[t.id] : t._mins + delta
        if (target === t._mins) return
        if (target < 0) return
        if (target >= DAY_MINS) {
          // A block that ran off the end of the day just clamps at its old start
          // rather than being torn out of its series and dumped onto tomorrow.
          if (t.isBlock) return
          // Likewise a later piece of a task done in pieces stays where it was.
          if (t._slot) return
          // Ran off the end of the day → send it to tomorrow, like the other shifts.
          const key = addDays(dateKey, 1)   // the day after the one being shifted
          if (t.isCommitment && updateCommitment) { committed++; commitReverts.push({ id: t.id, changes: { date: dateKey, time: savedTime(t) } }); updateCommitment(t.id, { date: key, time: null }) }
          else { const { copyId } = sendOnToTomorrow(t); if (copyId) { copies.push(copyId); committed++ } else dropped++ }
          return
        }
        setStart(t, target)
        shifted++
        if (!t.isBlock && (t.autoComplete || (t.routine && routineIds.has(t.routine)) || inAnyBlock(t)) && clearCompletion) {
          clearCompletion(t.id, t.isCommitment ? null : dateKey)
        }
      })
    // Split around something fixed, or stepped past it in place: kept with the
    // day's moves, said in one line with Undo (components/FitNote.jsx).
    const nameOf = (x) => x?.title || stripTimePrefix(x?.label || '') || ''
    const byWall = (id, m) => { const w = pool.find(x => x.id === id && !x._slot); return { name: nameOf(m), wallId: id, wall: nameOf(w), at: w?._mins ?? null } }
    for (const sp of splits || []) {
      const t = pool.find(x => x.id === sp.id && !x._slot && sel.has(x.id))
      if (!t || isFixed(t) || tickedByHand(t) || t.isPart || partPositions[t.id] || partHosts[t.id]) continue
      Object.assign(overrides, noteSplit({}, [{ id: sp.id, before: sp.before.dur, at: sp.after.start, dur: sp.after.dur, by: byWall(sp.wallId, t) }]))
      shifted++
    }
    for (const f of fits || []) {
      const t = pool.find(x => x.id === f.id && !x._slot && sel.has(x.id))
      if (t && pos[f.id] != null && pos[f.id] !== f.from) Object.assign(overrides, noteFit({}, [{ id: f.id, from: f.from, to: pos[f.id], wallMins: f.wallMins, by: byWall(f.wallId, t) }]))
    }
    // A later night slid the wake-up along, and now the morning runs into
    // something that keeps its time (coffee at 9). The wake-up moves earlier
    // so the whole morning ends before it. Not when you moved the morning
    // yourself: then the flag on the wake-up says so and you choose.
    let wake = null
    const fit = strictSelection ? null : morningCheck(pos)
    if (fit && fit.canFit && pos[fit.wake.id] != null && !fit.moves.some(m => m.id === pivot.id)) {
      for (const m of fit.moves) {
        const t = pool.find(x => x.id === m.id && !x._slot)
        if (t) setStart(t, m.to)
      }
      wake = { title: fit.wake.title, to: fit.wakeTo, event: fit.event.title, at: fit.event.mins }
    }
    setTimeOverrides(overrides)
    localStorage.setItem('vivian_timeshift_'+dateKey, JSON.stringify(overrides))
    // A quiet shift (the evening following Work as it runs over) shows no
    // banner and leaves no Undo: it happens every few minutes on its own.
    if (!quiet && note) setShiftResult({ shifted, committed, dropped, fixed:0, wake })
    if (!quiet && pushUndo && (shifted || committed || dropped)) {
      pushUndo('moved the rest of the day', () => {
        setTimeOverrides(prevOverrides)
        localStorage.setItem('vivian_timeshift_'+dateKey, JSON.stringify(prevOverrides))
        // Anything sent to tomorrow comes back onto this day, and its copy there goes.
        if (committed || dropped) { setDeleted(prevDeleted); localStorage.setItem('vivian_deleted_'+dateKey, JSON.stringify(prevDeleted)) }
        copies.forEach(id => deleteCommitment && deleteCommitment(id))
        commitReverts.forEach(r => updateCommitment && updateCommitment(r.id, r.changes || { time: r.time }))
      })
      return true
    }
  }

  // ── The rest of the day follows (lib/slideDay.js) ───────────
  // Vivian (2026-12-10): "as tasks creep down, everything needs to match it
  // unless it's pinned". The day as slideDay reads it: every timed task and
  // every block (Work included), each marked pinned when it keeps its time (a
  // class, a meeting, coffee with Ann, the Fixed time switch) and done when
  // you ticked it yourself. `skip` leaves one out (the task being moved).
  // A row that is getting you somewhere (walk, drive, bus, ride, bike, train).
  const TRIP_WORDS = COMMUTE_WORDS
  const slideItems = (skip = null, manual = false) => {
    const out = [], seen = new Set()
    for (const t of tasksWithStatus) {
      // A block's parts move with the block, never on their own.
      if (t._mins == null || t._slot || t.isPart || t.id === skip || seen.has(t.id)) continue
      seen.add(t.id)
      const name = t.title || stripTimePrefix(t.label || ''), place = placeOfRow(t)
      // place, meal, person, med and busy: for the time to get between places, and whether it can be split around something fixed (lib/fixed.js splitAround).
      out.push({ id: t.id, mins: t._mins, dur: t._dur || 0, isBlock: false, keeps: !!partPositions[t.id] || !!partHosts[t.id] || (manual ? keepsManualTime(t) : keepsTime(t)), done: tickedByHand(t), started: !!t.startedAt && !t.endedAt, trip: TRIP_WORDS.test(name), busy: place?.kind === 'lab',
        place, meal: /\b(breakfast|brunch|lunch|dinner|snack)\b/i.test(name), person: !!(t.person && String(t.person).trim()), med: isMedSync(t.id) })
    }
    for (const b of blockShiftItems()) {
      if (b.id === skip || seen.has(b.id)) continue
      seen.add(b.id)
      out.push({ id: b.id, mins: b._mins, dur: b._dur || 0, isBlock: true, keeps: manual ? keepsManualTime(b) : keepsTime(b), done: false, started: b.located, place: placeOfRow(b) })
    }
    return out
  }
  const offerShiftChoices = (pivot, delta, targets, { pivotTo = null, manual = false, starts = null } = {}) => {
    const candidates = new Map([...tasksWithStatus, ...blockShiftItems()].filter(t => !t._slot).map(t => [t.id, t]))
    const rest = Object.keys(targets).map(id => candidates.get(id))
      .filter(t => t && t.id !== pivot.id && !(manual ? keepsManualTime(t) : keepsTime(t)) && !tickedByHand(t) && targets[t.id] !== t._mins)
      .sort((a, b) => a._mins - b._mins)
    if (!rest.length) return false
    setShiftPlan({ pivot, rest, delta, targets, pivotTo, startsNow:pivotTo != null, starts, mode:'delta', manual })
    return true
  }

  // Running late from `from` by `delta` minutes: everything after it that
  // isn't pinned or ticked moves down by the same amount, Work included, and
  // a task that would land on something pinned steps to just after it.
  const slideRestLater = (pivot, from, delta, { quiet = false } = {}) => {
    if (!(delta > 0)) return
    const items = slideItems(pivot.id)
    const ids = followersOf(items, { from, pivotId: pivot.id })
    const { targets, splits } = slidePlan(items, ids, delta)
    if (ids.length) applyTimeShift(pivot, delta, ids, targets, { quiet, splits })
  }
  // ── After work ──────────────────────────────────────────────
  // Vivian (2026-12-10): "It has my location, having not left work,
  // everything not pinned should teleport to the saved tasks as an 'after
  // work' block. To be added back depending on how late I get back home. The
  // addition depends on remaining time before I need to sleep to attend my
  // earliest pinned task the next day. If anything was a pinned task, it
  // stays."
  //  - While Work runs past its end and you're not home, each task planned
  //    after Work that isn't pinned (Fixed time, a class, someone else in it)
  //    comes off the day into Saved tasks, under After work. Its reminders go
  //    with it. The way home (bus, drive) stays, starting when Work now ends.
  //  - Once you're home (your location, or Work marked done and the drive home
  //    over), they go back in their order from now, around what's still on
  //    the day, as many as end before you need to get ready for bed (Bloom's
  //    bedtime for tomorrow's first thing, or Wind down if that's earlier).
  //    The rest stay in Saved tasks.
  // Stays put: fixed things, plans with people, and work, social or sleep items
  // (the same ones the Left work? card leaves where they are).
  const pinnedForEvening = (t) => isFixed(t) || !!(t.person && String(t.person).trim()) || EVENING_STAYS_TAGS.has(t.tag)
  const isTripRow = (t) => COMMUTE_WORDS.test(t.title || stripTimePrefix(t.label || '') || t.text || '')
  // Before Work's planned end, nothing here applies.
  const workOverNotHome = isToday && homeSince == null && workBlocks.some(b => b.overrun && workRunsOver(b))
  const afterWorkDone = useRef(new Set())
  // Where each waiting task was put back today. A later pass can run before
  // the first one's saves show on the day, so it keeps clear of these too
  // (Piano must not land on top of the reading just put back).
  const refilledAt = useRef({})
  // Repeating tasks waiting while Work runs over: { id: { mins, dur } }. Kept
  // with the day's moves under "aw:<id>" (the time each was planned for), so
  // your other devices know too; no task has that id, so nothing else reads it.
  const awRepeats = Object.fromEntries(Object.entries(timeOverrides || {})
    .filter(([k, v]) => k.startsWith('aw:') && Number.isFinite(v))
    .map(([k, v]) => { const id = k.slice(3); const t = allTasks.find(x => x.id === id) || hiddenHere.find(x => x.id === id); return [id, { mins: v, dur: t?._dur || t?.durationMins || 0 }] }))
  const saveAwRepeats = (v) => {
    const next = Object.fromEntries(Object.entries(timeOverrides || {}).filter(([k]) => !k.startsWith('aw:')))
    for (const [id, w] of Object.entries(v)) next['aw:' + id] = w.mins
    setTimeOverrides(next)
    try { localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(next)) } catch {}
    return next
  }
  useEffect(() => {
    if (!isToday || !updateCommitment) return
    const seen = afterWorkDone.current
    if (typeof window !== 'undefined' && window.__bloomTrace) console.log('[Bloom] trace', JSON.stringify({ now, homeSince, workOverNotHome, lastStop: lastStop && { kind: lastStop.kind, name: lastStop.name, start: lastStop.start, end: lastStop.end }, parked: parkedToday.map(c => c.id), work: workBlocks.map(b => ({ start: b.start, end: b.end, plannedEnd: b.plannedEnd, overrun: !!b.overrun, leftAt: b.leftAt })), tripFollow }))
    // Wait until your check-ins and the day's moves from your other devices
    // have loaded: before that Bloom can't tell you're home, or what already waits.
    if (!placesReady || !dayMovesPulled()) return
    // 1. Still at work past Work's end: take the evening off the day.
    for (const b of workBlocks) {
      if (!b.overrun || !workRunsOver(b) || homeSince != null) continue
      for (const t of tasksWithStatus) {
        if (!t.isCommitment || t._slot || t._mins == null || t._mins < b.plannedEnd) continue
        if (blocks.some(x => x.id === t.id) || pinnedForEvening(t) || isTripRow(t) || tickedByHand(t)) continue
        const k = 'park:' + dateKey + ':' + t.id
        if (seen.has(k) || (timeOverrides || {})['awkeep:' + t.id] != null) continue
        seen.add(k)
        updateCommitment(t.id, { time: null, parked: { date: dateKey, time: minsToHHMM(t._mins), at: new Date().toISOString() } })
      }
      // Repeating ones wait too, as themselves: off today only, with the time
      // they were planned for kept to bring them back. Meds, Wind down and
      // Sleep set bedtime and stay.
      // (Work you checked in to has the Left work? card, which holds them.)
      const waiting = { ...awRepeats }
      // Only once your check-ins have loaded (Work you checked in to may not
      // read as located yet), and not after the evening has started.
      for (const t of (b.located || afterWorkToday) ? [] : tasksWithStatus) {
        if (t.isCommitment || !t.isRecurring || t._slot || t._mins == null || t._mins < b.plannedEnd) continue
        if (REPEAT_STAYS.test(t.title || stripTimePrefix(t.label || '') || '')) continue
        if (blocks.some(x => x.id === t.id) || pinnedForEvening(t) || isTripRow(t) || tickedByHand(t) || waiting[t.id] != null || (timeOverrides || {})['awkeep:' + t.id] != null) continue
        waiting[t.id] = { mins: t._mins, dur: t._dur || 0 }
      }
      if (Object.keys(waiting).length !== Object.keys(awRepeats).length) {
        saveAwRepeats(waiting)
        const ids = Object.keys(waiting)
        setDeleted(prev => { const next = [...new Set([...prev, ...ids])]; try { localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(next)) } catch {} return next })
      }
    }
    // 2. Home: put back what fits before bed, with no tap: the one-offs from
    // Saved tasks and the repeating ones that waited (each moved for today
    // only). Meds, Wind down and Sleep set bedtime and stay where they are.
    // (Work you checked in to has the Left work? card for its evening.)
    const heldRepeats = Object.entries(awRepeats).map(([id, w]) => ({ id, _mins: w.mins, _dur: w.dur, waited: true }))
    if ((!parkedToday.length && !heldRepeats.length) || workOverNotHome) return
    const workDone = workBlocks.length > 0 && workBlocks.every(b => !workRunsOver(b) || b.leftByRide)
    const tripsLeft = tasksWithStatus.some(t => isTripRow(t) && t._mins != null && !tickedByHand(t) && t._mins + (t._dur || 0) > now
      && workBlocks.some(b => t._mins >= (b.plannedEnd ?? b.end) - 0.5))
    if (homeSince == null && !(workDone && !tripsLeft)) return
    // Each waiting task is placed once: a later pass (its save still on the
    // way) doesn't place it again on top of the first.
    const fresh = id => !seen.has('refilled:' + dateKey + ':' + id)
    const refillParked = parkedToday.filter(c => fresh(c.id))
    const refillRepeats = heldRepeats.filter(t => fresh(t.id))
    if (!refillParked.length && !refillRepeats.length) return
    for (const id of [...refillParked.map(c => c.id), ...refillRepeats.map(t => t.id)]) seen.add('refilled:' + dateKey + ':' + id)
    const refillIds = new Set([...refillParked.map(c => c.id), ...refillRepeats.map(t => t.id)])
    const from = Math.ceil(Math.max(now, homeSince ?? 0) / 5) * 5
    const bedStart = sleepPlan && sleepPlan.date === addDays(dateKey, 1) && Number.isFinite(sleepPlan.bedBy)
      ? Math.round((sleepPlan.bedBy - dayStartMs) / 60000) : null
    const wind = [...blocks, ...tasksWithStatus].filter(x => /wind\s*down|bedtime|go to bed|sleep/i.test(x.label || x.title || '') && (x.start ?? x._mins) != null)
      .map(x => x.start ?? x._mins).filter(m => m > from)
    const until = Math.min(...[bedStart, ...wind].filter(Number.isFinite))
    const walls = tasksWithStatus.filter(t => t._mins != null && !t._slot && !t.isBlockBand && !tickedByHand(t) && t._mins + (t._dur || 0) > from && !blocks.some(x => x.id === t.id) && !refillIds.has(t.id))
      .map(t => ({ mins: t._mins, dur: t._dur || 0 }))
    for (const [id, w] of Object.entries(refilledAt.current[dateKey] || {})) if (!refillIds.has(id) && w.mins + w.dur > from) walls.push(w)
    const { placed } = refillPlan([
      ...refillParked.map(c => ({ id: c.id, dur: c.durationMins || 0, mins: hhmmToMins(c.parked?.time || '') })),
      ...refillRepeats.map(t => ({ id: t.id, dur: t._dur || 0, mins: t._mins })),
    ], { from, until: Number.isFinite(until) ? until : null, walls })
    const repeatIds = new Set(refillRepeats.map(t => t.id))
    const durOf = Object.fromEntries([...refillParked.map(c => [c.id, c.durationMins || 0]), ...refillRepeats.map(t => [t.id, t._dur || 0])])
    const placedToday = refilledAt.current[dateKey] || (refilledAt.current[dateKey] = {})
    for (const [id, mins] of Object.entries(placed)) placedToday[id] = { mins, dur: durOf[id] || 0 }
    const moved = {}
    for (const [id, mins] of Object.entries(placed)) {
      if (repeatIds.has(id)) moved[id] = mins
      else updateCommitment(id, { time: minsToHHMM(mins), parked: null })
    }
    if (heldRepeats.length) {
      // The evening has begun: the card stops holding, and the repeating ones
      // that fit sit at their new times for today (carried to your other
      // devices with the day's moves). One that doesn't fit stays at its own time.
      const next = { ...Object.fromEntries(Object.entries(timeOverrides || {}).filter(([k]) => !k.startsWith('aw:'))), ...moved,
        ...Object.fromEntries(heldRepeats.filter(t => moved[t.id] == null).map(t => ['awleft:' + t.id, t._mins])) }
      setTimeOverrides(next)
      try { localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(next)) } catch {}
      // The ones that waited come back on the day if they fit; the rest stay off today.
      const back = new Set(Object.keys(moved))
      if (back.size) setDeleted(prev => { const n = prev.filter(id => !back.has(id)); try { localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(n)) } catch {} return n })
      markAwStarted(true)
    }
  })
  // Timed events on the calendars you subscribe to: those hours are taken.
  const importedTimes = (date) => importedOn(externalEvents, date).filter(s => !s.allDay && s.startTime).map(s => {
    const from = hhmmToMins(s.startTime), to = s.endTime ? hhmmToMins(s.endTime) : from + 30
    return { id: 'cal:' + (s.id || s.uid || `${s.label || ''}@${from}`), mins: from, dur: Math.max(15, to - from), name: s.label || '' }
  })
  // ── The day stopped fitting: flexible things make room (lib/fitDay.js) ──
  const fitPlan = (() => {
    if (!isToday || !updateCommitment || !placesReady || shiftPlan) return { moves: [], stuck: [] }
    const riding = new Set([...outingHost.keys(), ...duringHost.keys(), ...[...duringHost.values()], ...[...outingHost.values()]])
    const frames = blocks.filter(b => !b.auto && b.start != null && b.end != null)
    const nameOf = (t) => t.title || stripTimePrefix(t.label || '')
    const addedAt = (id) => Date.parse((commitments || []).find(c => c.id === id)?.createdAt) || 0
    const items = []
    for (const t of tasksWithStatus) {
      if (t._mins == null || t._slot || !(t._dur > 0) || settled(t)) continue
      const place = placeOfRow(t), began = t.startedAt && !t.endedAt ? stampMins(t.startedAt) : null
      // Late by a place check-in. When you tap Start or change a time yourself,
      // you're asked then what else should move, and your answer stands.
      const late = !!t.startExact && began != null && began - t._mins >= 5
      // Yours to change. A long one-off may be an event, so it can be made
      // shorter when you say so, but Bloom never moves it by itself.
      const yours = !isFixed(t) && !t.person && !t.isPart && !t.isBlock && !t.isBlockBand && !partPositions[t.id] && !partHosts[t.id] && !hasOpenTimer(t)
        && !t.startedAt && !t.endedAt && !t.subDone && !isMedSync(t.id) && !REPEAT_STAYS.test(nameOf(t)) && !pinnedForEvening(t) && !isTripRow(t)
        && !riding.has(t.id)
      const can = yours && !keepsTime(t) && !morningChain.has(rowKey(t)) && timeOverrides[t.id] == null && !fitTouched(timeOverrides, t.id) && !splitTouched(timeOverrides, t.id)
        && !clashKept.some(k => k.includes(`${t.id}@${t._mins}`))
      const inside = frames.filter(b => b.id !== t.id && t._mins >= b.start && t._mins < b.end).sort((a, b) => (a.end - a.start) - (b.end - b.start))[0]
      const timer = place?.kind === 'lab' && isTimerStep({ title: nameOf(t), timer: t.timer })
      const mins = began ?? t._mins
      items.push({ id: t.id, mins, dur: t._dur, can, place, wall: keepsTime(t) || late, mine: yours, trim: yours && place?.kind !== 'out', name: nameOf(t), oneOff: !!t.isCommitment, meal: /\b(breakfast|brunch|lunch|dinner|snack)\b/i.test(nameOf(t)), busy: place?.kind === 'lab',
        placedAt: t.isCommitment ? arrangedAt(t.id) : 0, newAt: late ? Date.parse(t.startedAt) : t.isCommitment ? addedAt(t.id) : 0,
        block: inside ? { id: inside.id, start: inside.start, end: inside.end } : null, spans: timer ? presence({ mins, dur: t._dur, timer: true }) : null })
    }
    for (const b of blockShiftItems()) if (b.auto && b._dur > 0 && keepsTime(b) && !items.some(x => x.id === b.id))
      items.push({ id: b.id, mins: b._mins, dur: b._dur, wall: true, name: b.title, place: placeOfRow(b), newAt: b.isCommitment ? addedAt(b.id) : 0 })
    // A meal is part of going out for it, not in its way.
    for (const x of items) if (x.can && x.meal && items.some(w => w.wall && w.place?.kind === 'out' && w.mins < x.mins + x.dur && w.mins + w.dur > x.mins)) x.can = false
    // Work set aside on a possible day off is still taken until that's settled.
    const off = workDaysOff[dateKey]
    const holds = off?.maybe && !off.putBack ? (recurringTasks || []).filter(t => off.ids.includes(t.id)).map(t => { const time = splitTimePrefix(t.label || '').time; return time ? { id: t.id, maybe: true, mins: hhmmToMins(time), dur: t.durationMins || 0, name: stripTimePrefix(t.label || '') } : null }).filter(Boolean) : []
    holds.push(...importedTimes(dateKey))
    const bed = sleepPlan && sleepPlan.date === addDays(dateKey, 1) && Number.isFinite(sleepPlan.bedBy) ? Math.round((sleepPlan.bedBy - dayStartMs) / 60000) : null
    const wind = tasksWithStatus.filter(t => /wind\s*down|bedtime|go to bed|sleep/i.test(nameOf(t)) && t._mins > now).map(t => t._mins)
    const plan = fitDay(items, { now, holds, until: Math.min(...[FIT.until, bed, ...wind].filter(Number.isFinite)) })
    return { ...plan, items, holds, frames: frames.map(b => ({ id: b.id, start: b.start, end: b.end, name: b.label || b.title || '' })) }
  })()
  useEffect(() => {
    if (!fitPlan.moves.length || !dayMovesPulled()) return
    const by = (m) => ({ name: fitName(m.id), wallId: m.wallId, wall: fitName(m.wallId), at: m.wallMins })
    const moved = fitPlan.moves.filter(m => !m.split), parts = fitPlan.moves.filter(m => m.split)
    // Split around the new thing (lib/fixed.js splitAround): kept as the day's parts, the task's own time untouched.
    const next = noteSplit(noteFit(timeOverrides, moved.map(m => ({ ...m, by: by(m) }))), parts.map(m => ({ id: m.id, ...m.split, by: by(m) })))
    for (const m of moved) {
      if (fitPlan.items.find(x => x.id === m.id)?.oneOff) updateCommitment(m.id, { time: minsToHHMM(m.to) }, { silent: true })
      else next[m.id] = m.to
    }
    setTimeOverrides(next)
    try { localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(next)) } catch {}
  })
  const saveFit = (next) => { setTimeOverrides(next); try { localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(next)) } catch {} }
  const fitName = (id) => fitPlan.items?.find(x => x.id === id)?.name || ''
  // Shown until you've seen it, or its new time has come.
  const fitMoves = isToday ? fitted(timeOverrides).filter(m => !m.seen && m.to > now && fitName(m.id)).map(m => ({ ...m, name: fitName(m.id), wall: m.by?.wall || '' })) : []
  const fitStuck = fitPlan.stuck.find(x => fitPlan.items.find(i => i.id === x.id)?.oneOff)
  // The moves on screen, and only those: ones you've said okay to stay. A task
  // started or ticked since is left alone.
  const fitItem = (id) => fitPlan.items?.find(x => x.id === id) || null
  const fitAt = (id) => {
    const t = tasksWithStatus.find(x => x.id === id)
    return !t || t.startedAt || t.endedAt || t.subDone || settled(t) ? null : t._mins
  }
  // ── You're in the middle of it: what's after it waits (lib/slideDay.js) ──
  // Vivian (2026-12-28), of "Walk Prince starting now" and then "Rise and Shine
  // finishing now" on her phone while Focus had her on Dental hygiene with four
  // steps to go: "I'm still clearly not able to do that or wanting to do that
  // yet". Bloom could see that. So a task Focus is timing (or one with no end
  // that's running) hasn't ended: it ends when its open steps would be done, or
  // now at the soonest (followSteps). What it runs into goes right after it, in
  // order, stepping past anything pinned (runsIntoTargets), quietly, in
  // five-minute steps; nothing else on the day moves, and nothing is asked. Its
  // own alerts and those of what comes after it wait until it's done
  // (lib/notifications.js setUnderWay). Once it has run twice its length (half
  // an hour over at least) Bloom stops reading it as under way: it can't tell
  // any more, and the plan speaks again.
  const underWay = (() => {
    if (!isToday) return null
    const t = tasksWithStatus.find(x => x._mins != null && !x.isBlock && !x.isBlockBand && !x._slot && !settled(x)
      && (runningOpen(x) || focusSession(pauseKeyFor(x))?.since != null))
    if (!t) return null
    const planned = t._setDur ?? (t._open ? 0 : (t._dur || 0))
    const end = Math.max(t._mins + (t._dur || 0), now + 1)
    if (end > t._mins + planned + Math.max(30, planned)) return null
    return { task: t, id: t.id, date: dateKey, start: t._mins, end }
  })()
  // Said again every few minutes while it's so, so the hold on its alerts stays fresh.
  const underWaySig = underWay ? `${underWay.id}@${underWay.date}:${underWay.start}:${Math.ceil(now / 5)}` : ''
  useEffect(() => { if (isToday) setUnderWay(underWay && { id: underWay.id, date: underWay.date, start: underWay.start }) }, [underWaySig])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setUnderWay(null), [])
  const ranInto = useRef('')
  useEffect(() => {
    if (!underWay || shiftPlan || !dayMovesPulled()) return
    const settledIds = new Set(tasksWithStatus.filter(x => settled(x)).map(x => x.id))
    const items = slideItems(underWay.id).filter(x => !settledIds.has(x.id))
    const targets = runsIntoTargets(items, { pivotId: underWay.id, start: underWay.start, end: underWay.end })
    const ids = Object.keys(targets)
    if (!ids.length) return
    // Once per outcome: a save on its way must not be asked for twice.
    const sig = `${underWaySig}|${JSON.stringify(targets)}`
    if (ranInto.current === sig) return
    ranInto.current = sig
    const delta = Math.min(...ids.map(id => targets[id] - (items.find(i => i.id === id)?.mins ?? targets[id])))
    applyTimeShift(underWay.task, delta, ids, targets, { quiet: true })
  })
  // The time by the clock right now: `now` can be a minute old when you tap.
  const minsNow = () => Math.floor((Date.now() - dayStartMs) / 60000)
  // A move can be undone while the task is still where Bloom put it, hasn't
  // begun or been pinned, and its old start is still ahead: nothing goes back
  // into time that has passed.
  const canUndo = (m) => !!m && isToday && !!fitItem(m.id)?.mine && fitAt(m.id) === m.to && m.from >= minsNow()
  const putFitsBack = (ids) => {
    const { shifts, back } = undoFit(timeOverrides, ids, fitAt)
    for (const b of back) if (fitPlan.items.find(x => x.id === b.id)?.oneOff) updateCommitment(b.id, { time: minsToHHMM(b.to) }, { silent: true })
    saveFit(shifts)
  }
  // Undo asks first when something is at the old time now. Nothing else is
  // moved to make it fit (ChatGPT, comms #58).
  const [undoAsk, setUndoAsk] = useState([])
  const undoMoves = (moves) => {
    const { clear, ask } = sortUndo(moves.filter(canUndo).map(m => ({ id: m.id, from: m.from, t: fitItem(m.id) })), fitPlan)
    if (clear.length) putFitsBack(clear)
    setUndoAsk(ask)
  }
  const undoFits = () => undoMoves(fitMoves)
  // Worked out again on every change, so the answer is about the day as it is now.
  const askBack = undoAsk.map(id => fitted(timeOverrides).find(m => m.id === id)).filter(m => m && canUndo(m)).map(m => {
    const wall = inTheWay(fitItem(m.id), m.from, fitItem(m.id).dur, fitPlan)
    return { ...m, name: fitName(m.id), wall: wall && { ...wall, at: m.at, cause: !!m.by && m.by.wallId === wall.id } }
  })[0] || null
  const dropAsk = () => setUndoAsk(a => a.filter(id => id !== askBack.id))
  // What Bloom moved today, once its own note is gone: you said okay, its new
  // time came, or the task was ticked or taken off the day.
  const fitPast = isToday ? fitted(timeOverrides).filter(m => fitPlan.items && !fitMoves.some(x => x.id === m.id)).map(m => {
    const t = tasksWithStatus.find(x => x.id === m.id)
    return { ...m, name: (t && (t.title || stripTimePrefix(t.label || ''))) || m.by?.name || '', wall: m.by?.wall || '', can: canUndo(m) }
  }).filter(m => m.name) : []
  // Tomorrow as it stands: tasks, blocks, and your subscribed calendars.
  const tomorrowKey = shiftKey(dateKey, 1)
  const tomorrowList = () => {
    const day0 = new Date(tomorrowKey + 'T00:00:00').getTime(), saved = (t) => (t.kind === 'commitment' ? (commitments || []).find(c => c.id === t.id) : (recurringTasks || []).find(r => r.id === t.id)) || {}
    const rows = (scheduledOn?.(tomorrowKey) || []).filter(t => !t.removed && !t.cut && !t.canceled && !t.deferred).map(t => {
      const src = saved(t), dur = Math.round((t.endMs - t.startMs) / 60000)
      return { id: t.id, name: t.title, mins: Math.round((t.startMs - day0) / 60000), dur, oneOff: t.kind === 'commitment', block: !!t.block,
        place: t.place ? { key: `${t.place.lat},${t.place.lng}`, lat: t.place.lat, lng: t.place.lng } : null,
        can: !t.block && !t.auto && !t.done && !isFixed({ ...src, title: t.title }) && !src.location && !src.person && !isMedSync(t.id) && !REPEAT_STAYS.test(t.title) && !COMMUTE_WORDS.test(t.title) && !(src.fixed !== false && guessFixed({ title: t.title })) }
    })
    return [...rows, ...importedTimes(tomorrowKey).map((x, i) => ({ ...x, id: 'cal-' + i, name: '', title: x.name }))]
  }
  // At the same time tomorrow when that's free, otherwise on tomorrow's list
  // with no time, and it says which.
  const fitToTomorrow = () => {
    const t = tasksWithStatus.find(x => x.id === fitStuck.id)
    if (!t) return
    const was = { date: t.date || dateKey, time: minsToHHMM(t._mins) }, name = fitName(t.id)
    const free = slotFree(tomorrowList(), { id: t.id, mins: t._mins, dur: t._dur, place: null }, t._mins)
    updateCommitment(t.id, { date: tomorrowKey, time: free ? was.time : null })
    pushUndo?.(free ? `moved ${name} to tomorrow` : `moved ${name} to tomorrow, with no time yet`, () => updateCommitment(t.id, was))
  }
  // Up to three lines, each about its own thing: an Undo that needs an answer,
  // an overlap with no room, and what was moved.
  const fitBack = askBack && <FitNote ask={askBack} onPutBack={() => { if (canUndo(askBack)) putFitsBack([askBack.id]); dropAsk() }}
    onKeep={() => { saveFit(seenFit(timeOverrides, [askBack.id])); dropAsk() }} />
  const fitAsk = fitStuck && <FitNote stuck={{ name: fitName(fitStuck.id), wall: fitName(fitStuck.wallId), at: fitStuck.wallMins, why: fitStuck.why }} onTomorrow={fitToTomorrow}
    onLeave={() => saveFit({ ...timeOverrides, ['fitno:' + fitStuck.id]: 1 })} />
  const fitNote = fitMoves.length > 0 && <FitNote moves={fitMoves.map(m => ({ ...m, can: canUndo(m) }))}
    onUndo={undoFits} onSeen={() => saveFit(seenFit(timeOverrides, fitMoves.map(m => m.id)))} />
  // From where each split task starts to where the rest of it begins.
  const fitRooms = splitParts(timeOverrides).map(p => ({ from: tasksWithStatus.find(x => x.id === p.id && !x._slot)?._mins, to: p.at })).filter(x => x.from != null)
  // Split around something fixed today (lib/fixed.js splitAround): one line, until
  // you've seen it or the rest of it has begun. Undo makes it whole again where it is.
  const fitSplits = isToday ? splitParts(timeOverrides).map(p => {
    const t = tasksWithStatus.find(x => x.id === p.id && !x._slot)
    return { ...p, name: (t && (t.title || stripTimePrefix(t.label || ''))) || p.by?.name || '', wall: p.by?.wall || '', wallAt: p.by?.at ?? null, pauseAt: t ? t._mins + p.before : null, can: p.at > now && !!t && !t.startedAt }
  }).filter(p => !p.seen && p.at > now && p.name && p.pauseAt != null) : []
  const fitSplitNote = fitSplits.length > 0 && <FitNote splits={fitSplits}
    onUndo={() => saveFit(undoSplit(timeOverrides, fitSplits.filter(p => p.can).map(p => p.id)))} onSeen={() => saveFit(seenSplit(timeOverrides, fitSplits.map(p => p.id)))} />
  // A flexible task already running into something fixed where it is (slid onto it
  // before this rule, or on another device): split in place the same way, once.
  // Vivian (2026-12-28): "A flexible task should end before a fixed one."
  const ranOnto = useRef('')
  useEffect(() => {
    if (!isToday || shiftPlan || !dayMovesPulled()) return
    // A task drawn as a block only because the appointment is wholly inside it is still a
    // task ("This task cannot coexist with a doctor appointment", Vivian, 2026-12-28).
    const items = slideItems().map(x => {
      const b = x.isBlock && !partHosts[x.id] ? blocks.find(y => y.id === x.id && y.auto) : null
      if (!b) return x
      const src = sourceOf({ id: b.id, isCommitment: b.isCommitment }) || {}
      return { ...x, isBlock: false, done: autoBlockDone(b), trip: TRIP_WORDS.test(b.label), busy: x.place?.kind === 'lab', meal: /\b(breakfast|brunch|lunch|dinner|snack)\b/i.test(b.label), person: !!String(src.person || '').trim(), med: isMedSync(b.id) }
    })
    const again = refitSplits(timeOverrides, items, now)
    if (again) { saveFit(again); return }
    const walls = items.filter(x => x.keeps && !x.isBlock && x.dur > 0 && x.mins > now)
    const fix = items.filter(x => !x.keeps && !x.done && !x.started && !x.isBlock && !splitTouched(timeOverrides, x.id) && walls.some(w => x.mins < w.mins && x.mins + x.dur > w.mins)).map(x => x.id)
    if (!fix.length) return
    const { splits } = slidePlan(items, [], 0, { fix })
    if (!splits.length) return
    const sig = `${dateKey}|${JSON.stringify(splits)}`
    if (ranOnto.current === sig) return
    ranOnto.current = sig
    applyTimeShift({ id: splits[0].id }, 0, splits.map(x => x.id), {}, { quiet: true, splits })
  })
  // ── Two offers, one at a time (lib/moments.js) ──
  const quietNow = fitMoves.length > 0 || !!askBack || !!fitStuck || !!workDaysOff[dateKey]?.maybe || !!workOffAsk
  const nextUp = isToday ? tasksWithStatus.filter(t => t._mins != null && t._mins >= now && !t._slot && !t.isBlock && !t.isBlockBand && !settled(t)).sort((a, b) => a._mins - b._mins)[0] : null
  const nextItem = nextUp && fitPlan.items?.find(x => x.id === nextUp.id)
  const busyNow = tasksWithStatus.some(t => t.startedAt && !t.endedAt && !settled(t) && !t.isBlock && !t.isBlockBand)
  const shorter = quietNow || busyNow || !nextItem || nextUp.subtasks?.length || timeOverrides['len:' + nextUp.id] != null || timeOverrides['lenno:' + nextUp.id] ? null
    : shorterFirst({ next: { id: nextUp.id, name: nextItem.name, mins: nextUp._mins, dur: nextUp._dur, can: nextItem.trim }, now, at: Date.now(), later: timeOverrides.lenlater || null,
      checkins: (wlCheckins || []).map(c => ({ at: Date.parse(c.ts || c.at || ''), energy: energyOf(c) })).filter(c => Number.isFinite(c.at)) })
  const shortId = isToday ? Object.keys(timeOverrides).filter(k => k.startsWith('len:') && !timeOverrides['lenok:' + k.slice(4)]).map(k => k.slice(4))[0] : null
  const shortMade = shortId && (tasksWithStatus.find(t => t.id === shortId) || blocks.filter(b => b.id === shortId).map(b => ({ ...blockAsTask(b), done: autoBlockDone(b) }))[0])
  const shortNoteUp = shortMade && !settled(shortMade) && !shortMade.startedAt
  // Anything in the minutes that came free: started in them, or running into them.
  const shortWall = shortNoteUp ? inTheWay(fitItem(shortId) || { id: shortId }, shortMade._mins + shortMade._dur, timeOverrides['lenwas:' + shortId] - shortMade._dur, fitPlan) : null
  const shortWho = shortWall && (shortWall.name || 'Something else')
  const shortTaken = !shortWall ? null : shortWall.why === 'travel' ? `That would leave too little time to get to ${shortWho}.`
    : shortWall.why === 'hold' ? `${shortWho} is set aside for now, but I haven’t confirmed you’re off.` : `${shortWho} is in that time now.`
  // Its own length can come back until it begins, or is pinned.
  const canLengthen = () => !!shortNoteUp && shortMade._mins >= minsNow() && (fitItem(shortId) ? fitItem(shortId).mine : !isFixed(shortMade))
  const shorterNote = <ShorterNote offer={shorter} made={shortMade && !settled(shortMade) && !shortMade.startedAt ? { taken: shortTaken, canUndo: canLengthen(), name: shortMade.title || stripTimePrefix(shortMade.label || ''), was: timeOverrides['lenwas:' + shortId] } : null}
    onShort={() => saveFit({ ...timeOverrides, ['len:' + shorter.id]: shorter.to, ['lenwas:' + shorter.id]: shorter.dur })}
    onKeep={() => saveFit({ ...timeOverrides, ['lenno:' + shorter.id]: 1 })}
    onLater={() => saveFit({ ...timeOverrides, lenlater: Date.now() })}
    onUndo={() => { if (!canLengthen()) return; const n = { ...timeOverrides, ['lenno:' + shortId]: 1 }; delete n['len:' + shortId]; delete n['lenwas:' + shortId]; saveFit(n) }}
    onSeen={() => saveFit({ ...timeOverrides, ['lenok:' + shortId]: 1 })} />
  // What you said about trying things earlier, and how it went (synced).
  const [tries, setTries] = useState(null)
  useEffect(() => { let on = true; dbGet('earlier_tries').then(v => { if (on) setTries(v && typeof v === 'object' ? v : {}) }).catch(() => {}); return () => { on = false } }, [])
  const saveTries = (next) => { setTries(next); dbSet('earlier_tries', next).catch(() => {}) }
  const evening = isToday && now >= 18 * 60 && !!scheduledOn && placesReady && !!tries
  const earlier = useMemo(() => {
    if (!evening) return null
    // Dated tasks only: they keep the time they had. A repeating one's past
    // times aren't recorded, and a tick by the clock isn't a tick.
    const past = []
    for (let i = 1; i <= 120; i++) for (const t of scheduledOn(shiftKey(dateKey, -i)) || []) {
      if (t.kind !== 'commitment' || t.block) continue
      // Added or given its time after the fact: not a plan, so not counted.
      if (arrangedAt(t.id) >= t.startMs) continue
      const how = taskOutcome(t)
      if (how === 'done' || how === 'marked') past.push({ name: t.title, date: t.date, mins: Math.round((t.startMs - new Date(t.date + 'T00:00:00').getTime()) / 60000), done: how === 'done' })
    }
    return earlierTry({ past, tomorrow: tomorrowList(), tries, today: dateKey })
  }, [evening, scheduledOn, tries, dateKey])   // eslint-disable-line react-hooks/exhaustive-deps
  // How an earlier try went, written down once its day is over: ticked, marked
  // as not done, moved again by you, or simply not known.
  useEffect(() => {
    if (!tries || !scheduledOn || !isToday) return
    const due = Object.entries(tries).filter(([, t]) => t.date && t.date < dateKey && t.to != null && !t.how)
    if (!due.length) return
    const how = (t) => {
      const x = (scheduledOn(t.date) || []).find(r => r.id === t.id), o = x && taskOutcome(x)
      if (!x || Math.round((x.startMs - new Date(t.date + 'T00:00:00').getTime()) / 60000) !== t.to) return 'changed'
      return o === 'done' ? 'done' : o === 'marked' ? 'not done' : 'unknown'
    }
    saveTries({ ...tries, ...Object.fromEntries(due.map(([k, t]) => [k, { ...t, how: how(t) }])) })
  }, [tries, dateKey, scheduledOn])   // eslint-disable-line react-hooks/exhaustive-deps
  const triedNow = isToday && tries ? Object.entries(tries).find(([, t]) => t.date === tomorrowKey && !t.seen) : null
  const tomorrowMoves = () => { try { return JSON.parse(localStorage.getItem('vivian_timeshift_' + tomorrowKey) || 'null') || {} } catch { return {} } }
  // Tomorrow's own list of moved times, kept with the rest of that day's.
  const moveTomorrow = (id, mins) => {
    const read = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb } catch { return fb } }
    const next = { ...read('vivian_timeshift_' + tomorrowKey, {}) }
    if (mins == null) delete next[id]; else next[id] = mins
    try { localStorage.setItem('vivian_timeshift_' + tomorrowKey, JSON.stringify(next)) } catch {}
    pushDayMoves(tomorrowKey, next, read('vivian_deleted_' + tomorrowKey, []))
    try { window.dispatchEvent(new Event('bloom-day-edits')) } catch {}
  }
  const earlierShown = quietNow || shorter || shortMade ? null : earlier
  const earlierName = earlierShown ? sameName(earlierShown.name) : ''
  const [slotGone, setSlotGone] = useState('')
  // Anything at its old time tomorrow now, checked the same way as a new one.
  const triedWall = (() => {
    if (!triedNow) return null
    const list = tomorrowList(), t = list.find(x => x.id === triedNow[1].id)
    if (!t || t.mins !== triedNow[1].to) return null
    const s = triedNow[1].from, x = slotTaken(list, { ...t, home: triedNow[1].home }, s)
    return x && { name: x.name || x.title || '', mins: x.mins, after: x.mins >= s, why: s < x.mins + x.dur && s + t.dur > x.mins ? 'overlap' : 'travel' }
  })()
  // Where tomorrow's try is now: moved by you since, or pinned there.
  const triedRow = triedNow && tomorrowList().find(x => x.id === triedNow[1].id)
  const earlierNote = <EarlierNote offer={earlierShown} gone={slotGone === earlierName} tried={triedRow ? triedNow[1] : null}
    onTry={() => {
      const e = earlier, list = tomorrowList(), t = list.find(x => x.id === e.id)
      // Tomorrow may have changed since this was worked out.
      if (!t || t.mins !== e.from || !t.can || !slotFree(list, t, e.to)) { setSlotGone(sameName(e.name)); return }
      // Where you had already moved it to, if you had, read before the try is
      // written: Undo goes back to that.
      const moved = e.oneOff ? null : tomorrowMoves()[e.id] ?? null
      if (e.oneOff) updateCommitment(e.id, { time: minsToHHMM(e.to) }, { silent: true }); else moveTomorrow(e.id, e.to)
      const home = list.find(x => x.block && t.mins >= x.mins && t.mins + t.dur <= x.mins + x.dur)?.id || null
      saveTries({ ...tries, [sameName(e.name)]: { id: e.id, home, moved, name: e.name, oneOff: e.oneOff, date: tomorrowKey, from: e.from, to: e.to } })
    }}
    onNo={() => saveTries({ ...tries, [sameName(earlier.name)]: { no: true, date: dateKey } })}
    wall={triedWall} moved={!!triedRow && triedRow.mins !== triedNow[1].to} canUndo={!!triedRow?.can && triedRow.mins === triedNow[1].to}
    onUndo={() => {
      const [k, t] = triedNow
      const at = Math.round(((scheduledOn(tomorrowKey) || []).find(x => x.id === t.id)?.startMs - new Date(tomorrowKey + 'T00:00:00').getTime()) / 60000)
      // Only if it's still where the try put it: a move you made since stands.
      if (at === t.to) { if (t.oneOff) updateCommitment(t.id, { time: minsToHHMM(t.from) }, { silent: true }); else moveTomorrow(t.id, t.moved === t.to ? t.from : t.moved ?? null) }   // a try kept before Dec 25 may hold its own new time
      saveTries({ ...tries, [k]: { date: dateKey, how: 'changed' } })
    }}
    onSeen={() => saveTries({ ...tries, [triedNow[0]]: { ...triedNow[1], seen: true } })} />
  // Something flexible came off the day or got shorter (you deleted Clock
  // In): what follows it moves up to close the gap, as far as the next pinned
  // thing and never to before now. `freed` is how many minutes came free,
  // ending at the task's old end.
  const closeGapAfter = (task, freed, { ask = false } = {}) => {
    if (!task || task._mins == null || !(freed > 0) || task._slot) return
    if (keepsTime(task) || tickedByHand(task) || isPastDay) return
    const at = task._mins + (task._dur || 0)
    if (isToday && at <= now) return                     // its time had already gone by
    const items = slideItems(task.id)
    const targets = closeGapTargets(items, { at, gap: freed, nowMins: isToday ? now : null, skipId: task.id })
    const ids = Object.keys(targets)
    if (!ids.length) return
    const pivot = { id: task.id, title: task.title, label: task.label, _mins: task._mins }
    if (ask) { offerShiftChoices(pivot, -freed, targets); return }
    return applyTimeShift(pivot, -freed, ids, targets)
  }
  // The day's row for a task id, as it stood before an edit or delete.
  const dayRowOf = (id) => tasksWithStatus.find(t => t.id === id && !t._slot && t._mins != null) || null
  // Taken off this day: its time comes free (see closeGapAfter).
  const closeGapFor = (id) => { const row = dayRowOf(id); if (row) closeGapAfter(row, row._dur || 0) }
  // Take a task off this day and close the gap it leaves, as one change: one
  // Undo puts back the task and everything that moved up after it.
  const removeAndClose = (id, remove) => asOneUndo(() => { remove(); closeGapFor(id) })
  // End a series the day before `date`: that day and every later one drop off,
  // past days stay in the history. (endDate is inclusive.)
  const endSeriesFrom = (id, date) => {
    // updateRecurringTask rebuilds the whole DB row from what it's given, so
    // pass the full template (not just the changed field) or the other columns
    // get wiped.
    const tmpl = (recurringTasks || []).find(t => t.id === id)
    if (!tmpl || !updateRecurringTask) return false
    updateRecurringTask(tmpl.id, { ...tmpl, endDate: addDays(date, -1) })
    pushUndo?.(`deleted “${stripTimePrefix(tmpl.label || tmpl.text || '') || 'task'}” from this day on`, () => updateRecurringTask(tmpl.id, tmpl))
    return true
  }
  // Delete a series on every day.
  const deleteSeries = (id) => {
    const tmpl = (recurringTasks || []).find(t => t.id === id)
    deleteRecurringTask(id)
    if (tmpl && addRecurringTask) pushUndo?.(`deleted “${stripTimePrefix(tmpl.label || tmpl.text || '') || 'task'}” on every day`, () => addRecurringTask(tmpl))
  }
  // Focus Now starts the task: it moves to now, what it runs into moves along,
  // and one Undo puts it all back (Vivian, 2026-12-27: "focus now is supposed to
  // shift that task to the time the focus now starts"). One already started
  // carries on, and one that's done is only looked at.
  const openFocus = (task) => {
    if (!task) return
    const key = pauseKeyFor(task)
    const cur = focusPauses[key]
    if (cur?.pausedAt && cur.closedAt != null) {
      persistFocusPauses({ ...focusPauses, [key]:{ ...cur, closedAt:null } })
    }
    openedDone.current = effectiveDone(task)
    setFocusTask(task)
    if (nowHere != null && !isRunning(task) && !effectiveDone(task)) handleShiftToNow(task, { ask:false })
  }
  // The last page of good morning (lib/firstUp.js): Start begins that task and opens Focus on it.
  const firstUp = doNow ? firstUpFrom(doNow.item || doNow.upcoming, now) : null, firstTask = firstUp && doNowTask
  const startFirst = useRef(null)
  startFirst.current = (key) => { const t = doNowTasks.get(key); if (!t) return; openFocus(t) }
  const firstSig = JSON.stringify(firstTask ? { ...firstUp, icon: firstTask.icon || (categories || []).find(x => x.id === firstTask.tag)?.icon || '' } : null)
  useEffect(() => { if (isToday) publishFirstUp(JSON.parse(firstSig), (key) => startFirst.current(key)) }, [firstSig, isToday])
  useEffect(() => () => publishFirstUp(null, null), [])
  // Focus Now in a task's editor opens this same screen. It waits for the
  // editor to close, and for an answer if saving an edited time asked about
  // the tasks after it, so it opens on the task as it is now.
  const focusableNow = (id) => {
    const t = nowHere != null ? renderTasks.find(x => x.id === id && (x._status === 'current' || (stillNight && x._status === 'overdue')) && x._mins != null) : null
    return t && !effectiveDone(t) ? t : null
  }
  useEffect(() => {
    if (!focusNext || editing || shiftPlan) return
    setFocusNext(null)
    const task = focusableNow(focusNext)
    if (task) openFocus(task)
  }, [focusNext, editing, shiftPlan])   // eslint-disable-line react-hooks/exhaustive-deps

  // After a manual window edit is saved, preview the same optional shift for
  // ordinary tasks, inside tasks, containers and recurring occurrences.
  const maybePromptShift = (id, newMins, { newId = null, newDuration } = {}) => {
    if (isPastDay) return
    const row = dayRowOf(id) || blockShiftItems().find(b=>b.id===id)
    if (!row) return
    const block = blocks.find(b=>b.id===id)
    const start = block?.plannedStart ?? row._mins
    const duration = block?.plannedEnd != null ? block.plannedEnd - start : row._dur
    const result = manualScheduleShift(slideItems(null, true), {
      pivot:{ id, mins:start, dur:duration, title:row.title, label:row.label, isBlock:!!block || !!row.isBlock, fixed:keepsManualTime(row) },
      newMins, newDuration, newId, nowMins:isToday ? now : null,
    })
    if (result) offerShiftChoices(row, result.delta, result.targets, { manual:true })
  }

  // Move a recurring occurrence's start for just THIS day via the day-local
  // override — the same mechanism the shift chooser uses — so the task keeps
  // repeating and can still be deleted for one day or for all, instead of being
  // detached into a one-off. Undoable.
  const moveOccurrenceForDay = (id, mins) => {
    const prev = timeOverrides
    const next = isMedSync(id) && stillNight ? moveDose(prev, id, doseAsked(id, prev) ?? usualStart(id), mins) : { ...prev, [id]: mins }
    setTimeOverrides(next)
    localStorage.setItem('vivian_timeshift_'+dateKey, JSON.stringify(next))
    if (pushUndo) pushUndo('moved the task', () => {
      setTimeOverrides(prev)
      localStorage.setItem('vivian_timeshift_'+dateKey, JSON.stringify(prev))
    })
  }

  // Forget a task's day-only time move on `fromDate` and every later day, so a
  // series-wide time edit isn't hidden behind an older one-day nudge. Past days
  // keep theirs — they're history.
  const clearOverrideFrom = (id, fromDate) => {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i)
        if (!k || !k.startsWith('vivian_timeshift_') || k.slice(17) < fromDate) continue
        const m = JSON.parse(localStorage.getItem(k) || '{}')
        if (m[id] === undefined) continue
        delete m[id]
        localStorage.setItem(k, JSON.stringify(m))
      }
    } catch {}
    if (timeOverrides[id] !== undefined) {
      const next = { ...timeOverrides }; delete next[id]
      setTimeOverrides(next)
    }
  }

  // ── Pause & resume (Focus mode) ──────────────────────────────
  // Pausing no longer splits the task or reschedules a remainder — the task
  // keeps its place on the timeline. We just record the wall-clock span it was
  // paused; the pill leaves that span unshaded and resumes shading when you pick
  // the task back up (see taskSegments + the pill render). Pauses are keyed by
  // the day + task id and stored device-local.
  const pauseFocus = (task) => {
    const key = pauseKeyFor(task)
    const cur = focusPauses[key] || { pauses: [], pausedAt: null }
    if (cur.pausedAt) return                       // already paused
    persistFocusPauses({ ...focusPauses, [key]: { pauses: cur.pauses || [], pausedAt: Date.now() } })
  }
  const resumeFocus = (task) => {
    const key = pauseKeyFor(task)
    const cur = focusPauses[key]
    if (!cur || !cur.pausedAt) return              // not paused
    const closed = { from: cur.pausedAt, to: Date.now() }
    persistFocusPauses({ ...focusPauses, [key]: { pauses: [...(cur.pauses || []), closed], pausedAt: null } })
  }

  // ── End now from Focus mode ──────────────────────────────────
  // Finish a task before its window is up: mark it done and, for a real
  // commitment, trim its duration to the time actually spent so the timeline
  // ends the block at "now" instead of its planned end. Any recorded pauses are
  // cleared so the finished pill isn't left with a trailing gap.
  // A row's length: the task's own duration, or — for a later piece of a task
  // done in pieces — just that piece's.
  // Gives back the save, and how to undo it (only the length goes back).
  const setRowDur = (task, mins) => {
    const c = (commitments || []).find(x => x.id === task.id)
    if (!c) return null
    if (!task._slot) {
      const was = c.durationMins ?? null
      return { saved: updateCommitment(task.id, { durationMins: mins }), back: () => { updateCommitment(task.id, { durationMins: was }) } }
    }
    const at = task._slot - 1
    const slotsOf = (x) => (Array.isArray(x?.extraSlots) ? x.extraSlots : []).filter(y => y && y.time)
    const slots = slotsOf(c), was = slots[at]?.durationMins ?? null
    if (!slots[at]) return null
    const put = (list, m) => updateCommitment(task.id, { extraSlots: list.map((x, i) => i === at ? { ...x, durationMins: m } : x) })
    return { saved: put(slots, mins), back: () => { put(slotsOf(savedNow.current.commitments.find(x => x.id === task.id)), was) } }
  }
  // Tasks as they are now, for an Undo tapped after something else changed.
  const savedNow = useRef({})
  savedNow.current = { commitments: commitments || [], recurring: recurringTasks || [], times: timeOverrides }
  // "Use N min": set the task's length to what its steps usually take. A
  // repeating task changes for the whole series. Undo puts the length back.
  const applyStepDuration = (task, mins) => {
    if (task.isPart) { const ref = parsePartOccId(task.id); if (ref) editBlockParts(task.partOf, l => setPartMins(l, ref.partId, mins)); return }
    const said = `“${task.title || stripTimePrefix(task.label || '') || 'Task'}” is ${mins} min now`
    if (task.isCommitment && updateCommitment) {
      const set = setRowDur(task, mins)
      if (set) Promise.resolve(set.saved).then(ok => { if (ok !== false) pushUndo?.(said + '.', set.back, { sentence: true }) })
      return
    }
    if (task.isRecurring && updateRecurringTask) {
      const tmpl = (recurringTasks || []).find(t => t.id === (task.recurringId || task.id))
      if (!tmpl) return
      updateRecurringTask(tmpl.id, { ...tmpl, durationMins: mins })
      pushUndo?.(said + ', every time it repeats.', () => {
        const cur = savedNow.current.recurring.find(t => t.id === tmpl.id)
        if (cur) updateRecurringTask(cur.id, { ...cur, durationMins: tmpl.durationMins ?? null })
      }, { sentence: true })
    }
  }
  // Finished with steps still open: said as it is, with how many were ticked.
  const finishedNote = (task, count) => count && count.ticked < count.total
    ? `${repeats(task) ? 'Routine' : 'Task'} finished. ${count.ticked} of ${count.total} steps ticked.` : null
  // Something you started here is done: it's ticked, and it ends when you finished
  // it, sooner or later than planned (Vivian, 2026-12-27: it "DIDNT SHOW THE
  // ACTUAL TIME"). One Undo for both. A repeating one changes for this day only.
  // A fixed time and a component of a block keep the length they have.
  const finishStarted = (task, note = null, opts = {}) => {
    const key = pauseKeyFor(task), rec = focusPausesNow.current[key]
    const mins = nowHere == null || !isRunning(task) || runningOpen(task) || isFixed(task) || task.isPart || task.isBlock || partPositions[task.id] || partHosts[task.id] ? null
      : spentMinutes(task._mins, ((rec?.pausedAt ?? Date.now()) - dayStartMs) / 60000, task._dur)
    asOneUndo(() => {
      syncToggle(task.id, task.label, task.tag, task.isCommitment ? null : dateKey, true, { ...opts, note })
      const back = endRun(key, mins)
      if (back) pushUndo?.(`finished “${task.title || stripTimePrefix(task.label || '') || 'task'}”`, back)
      if (mins == null || mins === task._dur) return
      const id = task.id, own = task.isCommitment && (task._slot || !Number.isFinite(timeOverrides['len:' + id]))
      const set = own ? setRowDur(task, mins) : null
      if (own && !set) return
      const day = { ...(own ? {} : { ['len:' + id]: mins, ['lenok:' + id]: 1 }), ...(task._dur && mins > task._dur && !task._slot ? { ['ran:' + id]: task._dur } : {}) }
      const was = timeOverrides
      if (Object.keys(day).length) saveFit({ ...was, ...day })
      pushUndo?.(`ended “${task.title || stripTimePrefix(task.label || '') || 'task'}”`, () => {
        set?.back()
        const n = { ...savedNow.current.times }
        for (const k of Object.keys(day)) { if (was[k] === undefined) delete n[k]; else n[k] = was[k] }
        if (Object.keys(day).length) saveFit(n)
      })
    })
  }
  const handleEndNow = (task, elapsedMins, count = null) => {
    if (!task.isCommitment) { if (!tickedByHand(task)) finishStarted(task, finishedNote(task, count), { keepSteps: true }); closeFocus(task, { ended:true }); return }
    // One Undo for both: the tick, and the length it was cut to.
    asOneUndo(() => {
      if (!effectiveDone(task)) syncToggle(task.id, task.label, task.tag, task.isCommitment ? null : dateKey, true, { keepSteps: true, note: finishedNote(task, count) })
      if (task.isCommitment && updateCommitment && task._dur && !partPositions[task.id]) {
        const set = setRowDur(task, Math.max(1, Math.round(elapsedMins || 0)))
        if (set) pushUndo?.(`ended “${task.title || stripTimePrefix(task.label || '') || 'task'}”`, set.back)
      }
      const back = endRun(pauseKeyFor(task))
      if (back) pushUndo?.(`ended “${task.title || stripTimePrefix(task.label || '') || 'task'}”`, back)
    })
    closeFocus(task, { ended:true })
  }

  // New items are real commitments dated today, so they show on the Calendar
  // and Week and can carry their own reminder times. (Older local-only custom
  // tasks still render from customTasks for backward compatibility.)
  const handleAdd = (commitment, reminderMins) =>
    saveNew(fillsPastGap(addPreset, commitment, dateKey) ? { ...commitment, done: true } : commitment, reminderMins)
  // A new Inbox task comes straight here: it's its own task, never what filled the gap.
  const saveNew = async (commitment, reminderMins) => {
    if (!addCommitment || (await addCommitment(commitment)) === false) return false
    setItemReminders(commitment.id, reminderMins)
    // Scheduled onto another day (the sheet's date was changed) → follow it
    // there and reveal it, so the save doesn't look like it did nothing.
    revealSavedDate(commitment.date, commitment.id)
    return true
  }
  const revealSavedDate = (date, id) => {
    if (!date || date === viewDate) return
    setViewDate(date)
    setSpotlight(id)
    setSpotNonce(n => n + 1)
  }

  // ── AI assistant ─────────────────────────────────────────────
  // Snapshot of the user's one-off tasks (commitments) sent to the assistant so
  // it can act on existing ones by id. Recurring tasks aren't editable this way,
  // so they're left out; the assistant creates a new task if it can't find a
  // match here.
  const assistantTasks = useMemo(() => (commitments || []).map(c => ({
    id: c.id,
    title: c.text || '',
    date: c.date || '',
    time: c.time || '',
    // Category, length and a bit of the note let a request about a kind of
    // work ("my experiments", "anything on the flow") find tasks whose titles
    // don't say so, and move them without guessing how long they take.
    ...(c.cat ? { categoryIds: [c.cat] } : {}),
    ...(c.durationMins ? { durationMins: c.durationMins } : {}),
    ...(c.fixed != null ? { fixed: !!c.fixed } : {}),
    // Notes on a one-off live in `description`; `note` is the older field.
    ...((c.description || c.note) ? { note: String(c.description || c.note).slice(0, 160) } : {}),
    done: !!(todos[c.id] || weekState[c.id] || c.done),
    subtasks: Array.isArray(c.subtasks) ? c.subtasks.map(s => ({ text: s.text, done: !!s.done })) : [],
  // Plus each day a repeating task lands on over the next two weeks, so "move
  // this week's experiments" can find a lab week that's set up as a series
  // (lib/assistantSeries.js). Moving one of those moves that day only.
  })).concat(seriesTasksForAssistant(recurringTasks, recurringExceptions || {}, todayKey(), {
    // A day of a series that's already ticked off goes as done, so "move the
    // rest of the week" never moves (and un-ticks) work that's finished.
    isDone: (id, date) => !!(todos[date + '_' + id] || weekState[date + '_' + id]),
  })),
  [commitments, todos, weekState, recurringTasks, recurringExceptions])

  // The assistant's queue runs here in the background: whatever you sent it
  // is read while you get on with things (or leave), and lands in the queue
  // for review. It's asked about your tasks as they are when it runs.
  const queueItems = useAssistantQueue()
  const assistantCtx = useRef({})
  assistantCtx.current = { categories, tasks: assistantTasks }
  const pasterOpenRef = useRef(pasterOpen)
  pasterOpenRef.current = pasterOpen
  useEffect(() => {
    if (!aiScheduleAvailable) return
    // Not stopped on unmount: a request sent from Today keeps being read while
    // you're on another tab (it uses the tasks as Today last saw them).
    startQueue({
      run: runQueued,
      ctx: () => assistantCtx.current,
      decorate: decoratePlan,
      onReady: (item) => {
        const count = ((item.plan && item.plan.actions) || []).length
        const visible = typeof document === 'undefined' || document.visibilityState === 'visible'
        // Away from the app → a notification; here but not looking at the
        // queue → a quiet toast; looking at it → nothing, you can see it.
        if (!visible) notifyAssistantReady({ id: item.id, label: itemLabel(item), count })
        else if (pasterOpenRef.current !== 'queue') setAiToast({ label: itemLabel(item), count })
      },
    })
  }, [])
  // Arriving from a "Suggestions ready" notification opens the queue — on a
  // fresh launch (the URL says so) or in an app that was already open (the
  // service worker says so).
  useEffect(() => {
    try {
      const u = new URL(window.location.href)
      if (u.searchParams.get('assistant') === 'queue') {
        setPasterOpen('queue')
        u.searchParams.delete('assistant')
        window.history.replaceState(null, '', u.pathname + u.search + u.hash)
      }
    } catch {}
    const onMsg = (e) => {
      const d = e && e.data
      if (d && d.type === 'notification-click' && String(d.url || '').includes('assistant=queue')) setPasterOpen('queue')
    }
    navigator.serviceWorker?.addEventListener?.('message', onMsg)
    return () => navigator.serviceWorker?.removeEventListener?.('message', onMsg)
  }, [])
  useEffect(() => { if (!aiToast) return; const t = setTimeout(() => setAiToast(null), 9000); return () => clearTimeout(t) }, [aiToast])

  // Apply a confirmed plan of assistant actions using the ordinary task ops.
  const applyAssistantActions = (actions, { loggedPast = false } = {}) => {
    // When you told the assistant about things you already did ("I worked
    // 10–9 Tuesday"), a task that's already over is logged as done, so it
    // counts toward your hours in Informatics instead of sitting overdue.
    const isOver = (a) => {
      if (!a.date) return false
      const [y, m, d] = a.date.split('-').map(Number)
      const [hh, mm] = (a.time || '23:59').split(':').map(Number)
      return new Date(y, m - 1, d, hh, mm).getTime() + (a.durationMins || 0) * 60000 <= Date.now()
    }
    (actions || []).forEach((a, idx) => {
      if (parseOccTaskId(a && a.taskId)) {
        // One day of a repeating task: move, cancel, or tick off that day only,
        // the way the edit sheet's "this occurrence" does.
        const ref = parseOccTaskId(a.taskId)
        if (a.kind === 'setDone') {
          const tmpl = (recurringTasks || []).find(t => t.id === ref.recurringId)
          if (tmpl && syncToggle) syncToggle(tmpl.id, tmpl.label, tmpl.cat || tmpl.tag, ref.date, !!a.done)
          return
        }
        const eff = seriesActionEffect(a, recurringTasks, recurringExceptions || {})
        if (!eff) return
        eff.skip.forEach(x => skipRecurringOccurrence && skipRecurringOccurrence(x.recurringId, x.date, { silent: true }))
        if (eff.add && addCommitment) addCommitment(eff.add)
        return
      }
      if (a.kind === 'create' && a.repeat && addRecurringTask) {
        // A repeating task (a birthday, "gym every Mon & Thu") becomes a real
        // recurring series — the same template the add sheet's Repeat makes.
        const id = 'r-' + (Date.now() + idx) + '-' + Math.random().toString(36).slice(2, 6)
        addRecurringTask(recurringFromTask({ ...a, fixed: fixedFor(a) }, a.repeat, { id, today: todayKey() }))
        if (Array.isArray(a.reminders) && a.reminders.length) setItemReminders(id, a.reminders)
      } else if (a.kind === 'create') {
        // Already on the day under another name (a calendar screenshot of an
        // appointment Bloom has): fill in the one that's there instead of
        // adding the same visit twice. See lib/sameEvent.js.
        // A fixed thing (a class, a meeting, an appointment) is the one true
        // copy: older tasks with the same name in its timeframe are removed and
        // this one takes their place, carrying over whether it was done.
        const fixed = fixedFor(a)
        // An Inbox task has no day, so there's nothing on a day for it to be the same as.
        const stale = fixed === true && !a.inbox && deleteCommitment ? findReplaced({ title: a.title, date: a.date, time: a.time, durationMins: a.durationMins }, commitments) : []
        const wasDone = stale.some(c => c.done)
        stale.forEach(c => deleteCommitment(c.id))
        const twin = (stale.length || a.inbox) ? null : findSameEvent({ title: a.title, date: a.date, time: a.time, durationMins: a.durationMins }, commitments)
        if (twin && updateCommitment) {
          // Same visit under another name: keep the one that is there, and
          // let it pick up the fixed tag if this one has it.
          if (fixed === true && twin.fixed === undefined) updateCommitment(twin.id, { fixed: true })
          const extra = [a.description, (a.title || '').trim() && a.title.trim() !== (twin.text || '').trim() ? `Also listed as “${a.title.trim()}”.` : '']
            .filter(Boolean).filter(t => !(twin.description || '').includes(t))
          if (extra.length) updateCommitment(twin.id, { description: [twin.description, ...extra].filter(Boolean).join('\n') })
          if (Array.isArray(a.reminders) && a.reminders.length) setItemReminders(twin.id, a.reminders)
          return
        }
        const base = Date.now() + idx
        const id = 'c-' + base + '-' + Math.random().toString(36).slice(2, 6)
        const subtasks = (a.subtasks || []).map((s, i) => ({ id: 'st-' + base + '-' + i, text: s.text, done: !!s.done }))
        const commitment = {
          id, text: a.title, date: a.inbox ? null : (a.date || null), time: a.inbox ? null : (a.time || null),
          durationMins: a.durationMins || null,
          cat: (a.categoryIds && a.categoryIds[0]) || null, cats: Array.isArray(a.categoryIds) ? a.categoryIds : [],
          description: a.description || '', subtasks, done: wasDone || (loggedPast && isOver(a)), person: null, prepMin: null,
          ...(typeof fixed === 'boolean' ? { fixed } : {}),
          icon: a.icon || null, color: a.color || null,
          createdAt: new Date().toISOString(),
        }
        if (addCommitment) addCommitment(commitment)
        if (Array.isArray(a.reminders) && a.reminders.length) setItemReminders(id, a.reminders)
      } else if (a.kind === 'event') {
        if (!addEvent || !a.startDate) return
        const allDay = a.allDay !== false
        addEvent({
          id: 'ev-' + (Date.now() + idx) + '-' + Math.random().toString(36).slice(2, 6),
          label: a.title,
          startDate: a.startDate,
          endDate: a.endDate || a.startDate,
          allDay,
          startTime: allDay ? null : (a.startTime || null),
          endTime: allDay ? null : (a.endTime || null),
        })
      } else if (a.kind === 'repeat') {
        // Turn an existing one-off into a series, replacing the original — the
        // same conversion the task editor's Repeat row does.
        const c = (commitments || []).find(x => x.id === a.taskId)
        if (!c || !addRecurringTask) return
        const id = 'r-' + (Date.now() + idx) + '-' + Math.random().toString(36).slice(2, 6)
        addRecurringTask(recurringFromTask({ ...c, title: c.text, categoryIds: c.cats && c.cats.length ? c.cats : (c.cat ? [c.cat] : []) }, a.repeat, { id, today: todayKey() }))
        if (deleteCommitment) deleteCommitment(c.id)
      } else if (a.kind === 'addSubtasks') {
        const c = (commitments || []).find(x => x.id === a.taskId)
        if (!c || !updateCommitment) return
        const existing = Array.isArray(c.subtasks) ? c.subtasks : []
        const base = Date.now() + idx
        const added = (a.subtasks || []).map((s, i) => ({ id: 'st-' + base + '-' + i + '-' + Math.random().toString(36).slice(2, 5), text: s.text, done: !!s.done }))
        updateCommitment(a.taskId, { subtasks: [...existing, ...added] })
      } else if (a.kind === 'addDetails') {
        // Where, how to join, who's speaking: appended to the task's notes.
        const c = (commitments || []).find(x => x.id === a.taskId)
        if (!c || !updateCommitment) return
        const add = (a.details || []).map(x => String(x).trim()).filter(x => x && !(c.description || '').includes(x))
        if (add.length) updateCommitment(a.taskId, { description: [c.description, ...add].filter(Boolean).join('\n') })
      } else if (a.kind === 'setDone') {
        const c = (commitments || []).find(x => x.id === a.taskId)
        if (c && syncToggle) syncToggle(a.taskId, c.text, c.cat, null, !!a.done)
      } else if (a.kind === 'skip') {
        // Cancelling a one-off task.
        if (deleteCommitment && (commitments || []).some(c => c.id === a.taskId)) deleteCommitment(a.taskId)
      } else if (a.kind === 'reschedule') {
        if (!updateCommitment) return
        const changes = {}
        if (a.date) changes.date = a.date
        if (a.time) changes.time = a.time
        if (a.durationMins) changes.durationMins = a.durationMins
        if (Object.keys(changes).length) updateCommitment(a.taskId, changes)
      }
    })
  }
  // Check a subtask off right on the timeline (commitments only). Writes back
  // the whole subtasks array; App auto-completes the parent when all are done.
  const toggleSubtask = (task, subId) => {
    // A repeating task's checklist item is ticked for this day only; ticking
    // the last one ticks the task (unticking one leaves the task as it is).
    if (!task.isCommitment && syncToggle) {
      const sub = (task.subtasks || []).find(s => s.id === subId)
      if (!sub) return
      const next = !sub.done
      syncToggle(`${task.id}~${subId}`, sub.text, task.tag, dateKey, next, { quiet: true })
      if (next && task.subtasks.every(s => s.id === subId || s.done) && !effectiveDone(task) && !stillOn(task, dateKey, task.subtasks)) {
        // Every step is ticked by now, so what's left open inside one was opened on purpose.
        syncToggle(task.id, task.title || task.label, task.tag, dateKey, true, { keepSteps: true })
      }
      return
    }
    if (!task.isCommitment || !updateCommitment) return
    const subs = (Array.isArray(task.subtasks) ? task.subtasks : []).map(s => s.id === subId ? { ...s, done: !s.done } : s)
    updateCommitment(task.id, { subtasks: subs })
  }
  // Tapping a task opens its full detail sheet (subtasks, color, alerts).
  // Everything that can be done to a task is in that sheet or its ⋯ menu.
  const openTask = (task, openTime = false) => {
    // A part opens its block's list of parts, where it can be moved or changed.
    if (task.isPart) { setPartsSheet(task.partOf); return }
    setEditTimeOpen(openTime)
    if (task.isCommitment) {
      const c = (commitments || []).find(x => x.id === task.id)
      if (c) { setEditing(c); return }
    }
    // Tapping a recurring occurrence opens the full editor pre-filled from its
    // template. The editor offers "just this event" vs "whole series" (the date
    // tells it which occurrence).
    if (task.isRecurring && updateRecurringTask) {
      const tmpl = (recurringTasks || []).find(t => t.id === (task.recurringId || task.id))
      if (tmpl) {
        // If this day carries a local time move (from a one-day nudge or a
        // routine shift), open the editor showing THAT moved time — not the
        // series' original — so re-saving doesn't quietly revert today's move.
        // `moved` is what the timeline draws, so the two always say the same time.
        const ov = moved[tmpl.id]
        const forEdit = ov !== undefined ? { ...tmpl, label: shiftLabelTime(tmpl.label, ov) } : tmpl
        setEditingRecDate(dateKey); setEditingRec(forEdit); return
      }
    }
    // A task kept only on this device, from before tasks were synced, opens in
    // the same sheet. Saving it makes it a normal task (saveLocalTask).
    const start = task._mins ?? taskMins(task)
    setEditing({ id: task.id, text: task.title || stripTimePrefix(task.label || task.text || ''), date: dateKey, time: start == null ? null : minsToHHMM(start),
      durationMins: task._dur || task.durationMins || null, cat: task.tag || task.cat || null, color: task.color || null, icon: task.icon || null,
      description: task.note || '', subtasks: task.subtasks || [], location: task.location || null, routine: task.routine || null, fixed: task.fixed ?? null,
      done: effectiveDone(task) })
  }
  // Open a time block (container) for editing/deleting from its band label —
  // a one-off commitment block, or a repeating block's template. A repeating
  // block nudged for just this day opens showing THAT moved time (like a task
  // does), so re-saving never quietly reverts today's move.
  const openContainer = (id) => {
    if (componentPending.current) return
    setComponentMode(null); setComponentPreset(null); setComponentResult(null)
    setEditTimeOpen(false)
    const shown = blocks.find(b=>b.id===id)
    // Any block keeps the color and icon it shows when you edit it (Vivian,
    // Dec 14: the Sleep block changed color, and "it's not just sleep"). A
    // block you made stays a block even when its new time holds no task.
    const preserveSleepBand = item => shown
      ? { ...item, block: item.block || !shown.auto || isSleepItem(shown), color:item.color || shown.color, icon:item.icon || shown.icon }
      : item
    const c = (commitments || []).find(x => x.id === id)
    if (c) { setEditing(preserveSleepBand(c)); return }
    const tmpl = (recurringTasks || []).find(t => t.id === id)
    if (tmpl && updateRecurringTask) {
      const ov = timeOverrides[tmpl.id]
      setEditingRecDate(dateKey)
      setEditingRec(preserveSleepBand(ov !== undefined ? { ...tmpl, label: shiftLabelTime(tmpl.label, ov) } : tmpl))
    }
  }
  // Delete a time block (container) itself, from any band it draws. A one-off
  // block just goes; a repeating one can go for this day only, from this day
  // onward (its series ends the day before), or entirely.
  const deleteContainer = (id, scope = 'all') => {
    const c = (commitments || []).find(x => x.id === id)
    const tmpl = c ? null : (recurringTasks || []).find(t => t.id === id)
    const name = c ? (c.text || 'block') : (tmpl ? stripTimePrefix(tmpl.label || tmpl.text || '') || 'block' : 'block')
    let what = null
    if (c && deleteCommitment) { deleteCommitment(id); what = 'Deleted block' }
    else if (tmpl) {
      if (scope === 'day' && skipRecurringOccurrence) {
        skipRecurringOccurrence(id, dateKey); what = 'Removed block for the day'
      } else if (scope === 'future' && updateRecurringTask) {
        // updateRecurringTask rebuilds the whole row, so pass the full template
        // plus the new end date or the other columns get wiped. (endDate is
        // inclusive, so cap it at the day BEFORE this one.)
        const x = new Date(dateKey + 'T12:00:00'); x.setDate(x.getDate() - 1)
        const endDate = `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`
        updateRecurringTask(tmpl.id, { ...tmpl, endDate }); what = 'Ended block — this day onward'
      } else if (deleteRecurringTask) {
        deleteRecurringTask(id); what = 'Deleted repeating block'
      }
    }
    if (what && appendLog) appendLog({ date:dateKey, dateLabel:dayLabel(dateKey), label:`${what}: ${name}`, tag:'deleted', ts:new Date().toISOString() })
  }
  // Take a set of THIS day's tasks off the day without touching what they are
  // on any other day: a repeating one is skipped for this date (a synced
  // exception, so Week and Calendar agree), a one-off is deleted (undoable),
  // a legacy local one joins this day's deleted list. Written as one batch so a
  // loop can't fight the same piece of state several times over.
  const clearTasksFromToday = (tasks) => {
    const localIds = []
    for (const t of tasks || []) {
      if (t.isCommitment) deleteCommitment && deleteCommitment(t.id)
      else if (t.isRecurring) skipRecurringOccurrence && skipRecurringOccurrence(t.recurringId || t.id, dateKey)
      else localIds.push(t.id)
    }
    if (localIds.length) {
      const next = [...deleted, ...localIds]
      setDeleted(next)
      try { localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(next)) } catch {}
    }
    return (tasks || []).length
  }
  // Everything this routine actually puts on the day being viewed…
  const routineTasksToday = (rid) => tasksWithStatus.filter(t => t.routine === rid)
  // …and everything sitting inside this block's window.
  const blockTasksToday = (bid) => {
    const b = blocks.find(x => x.id === bid)
    if (!b) return []
    return tasksWithStatus.filter(t => t._mins != null && t._mins >= b.start && t._mins < b.end)
  }
  // Clear a block off ONE day, with what's inside it — the holiday case. The
  // block's definition and every other day are untouched.
  const clearBlockFromToday = (id) => {
    const inside = blockTasksToday(id)
    clearTasksFromToday(inside)
    deleteContainer(id, 'day')
    if (appendLog && inside.length) appendLog({ date:dateKey, dateLabel:dayLabel(dateKey),
      label:`Cleared from today: ${inside.length} task${inside.length>1?'s':''} inside the block`, tag:'deleted', ts:new Date().toISOString() })
  }
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
  // What a time block's ⋯ offers. Day-scoped actions come FIRST and read as
  // "today": clearing one day is the common ask (a holiday, a day off), and it
  // must never sit next to something that changes the block for every day
  // without saying so.
  // The components Bloom put back this morning start when the morning did.
  const slideOf = !isToday || !saveContainerParts ? null : Object.entries(partHosts).map(([id, plan]) => {
    if (plan.parts.some(p => { const t = tasksWithStatus.find(x => x.id === p.id); return !t || tickedByHand(t) || markedNotDone(t) || t.startedAt })) return null
    // The wake-up in it begins when Bloom was opened, so the block does too.
    const wake = plan.parts.find(p => arrivalShift[p.id] != null && isWakeUp(tasksWithStatus.find(x => x.id === p.id)?.title))
    const layout = slideLayout(plan, hostStarts[id], wake ? arrivalShift[wake.id] : arrivalShift[id])
    return layout && { id, layout }
  }).find(Boolean) || null
  const [slideTry, setSlideTry] = useState(0)
  const slideKey = slideOf ? dateKey + ':' + slideOf.id + ':' + slideOf.layout.start : ''
  useEffect(() => {
    if (!slideOf) return
    let timer = null, gone = false
    // The refill itself may still be saving: try again in a moment, a few times.
    saveContainerParts(dateKey, slideOf.id, slideOf.layout, partRevision(containerPartRows?.[containerPartKey(dateKey)]?.value, slideOf.id))
      .then(status => { if (status !== 'saved' && !gone && slideTry < 5) timer = setTimeout(() => setSlideTry(n => n + 1), 700) })
    return () => { gone = true; clearTimeout(timer) }
  }, [slideKey, slideTry])   // eslint-disable-line react-hooks/exhaustive-deps
  const explicitHost = (id) => {
    const block = blocks.find(x => x.id === id)
    const saved = (commitments || []).find(c => c.id === id) || templateTodosAll.find(t => t.id === id)
    return saved?.block && block ? block : null
  }
  // Any task with a time can hold components, not only a time block (Vivian,
  // 2026-12-27: "not every task or even a new task has that").
  const anyHost = (id) => {
    const block = blocks.find(x => x.id === id)
    if (block) return block
    const t = tasksWithStatus.find(x => x.id === id && !x._slot && (x.isCommitment || x.isRecurring))
    if (t?._mins == null) return null
    const start = partHosts[id]?.start ?? t._mins, end = partHosts[id]?.until ?? start + (t._dur || 0)
    return { id, start, end, plannedEnd:end }
  }
  const componentHostId = editing?.id ?? (editingRecDate === dateKey ? editingRec?.id : null)
  const composeHost = saveContainerParts && componentHostId ? anyHost(componentHostId) : null
  // Everything on the day that could be a component: its one-off tasks, and the
  // ones that repeat.
  const rawPartRows = new Map([
    ...templateTodosAll.filter(o => !o.isPart && !o.block && recurringToday.some(x => x.id === o.id)).map(o => { const r = repeatRow(o.id)
      return { ...r, text:o.title || o.text, cat:o.cat || o.tag || null, startedAt:o.startedAt || null, endedAt:o.endedAt || null, recurring:true } }),
    ...(commitments || []).filter(c => c.date === dateKey),
  ].map(c => [c.id, c]))
  const componentRow = (c) => {
    const t = tasksWithStatus.find(x => x.id === c.id && !x._slot)
    const time = t?._mins ?? (c.time ? hhmmToMins(c.time) : null)
    // Done, started or answered: it keeps its place when the rest are arranged.
    // It happened: it stays at its real time when the rest are arranged.
    const happened = !t || !!c.done || recordedPart(c) || !!t.startedAt || !!t.endedAt || tickedByHand(t)
    // One in this block you said you didn't get to keeps its place too.
    const settled = happened || (partPositions[c.id]?.host === composeHost?.id && markedNotDone(t))
    return { id:c.id, title:c.text || 'Task', dur:partLen(c), time, baseTime:partSourceClock(c), look:{ color:savedTaskLook(c, categories).color, icon:shownIconFor(c.text || '', c.icon, (categories || []).find(x => x.id === c.cat)?.icon) }, happened, settled, fixed:isFixed(c) }
  }
  const partRows = composeHost ? [...rawPartRows.values()].map(componentRow) : []
  const originalParts = !composeHost ? [] : savedHosts[composeHost.id]
    ? savedHosts[composeHost.id].parts.map(p => partRows.find(c => c.id === p.id)).filter(Boolean)
    : []
  const componentBusy = composeHost && isPastDay
  // Under way: its start has passed, or one of its components has. It can still
  // be arranged; what already happened stays where it is (packRunning).
  const hostRunning = !!composeHost && !isPastDay && ((isToday && composeHost.start <= now) || originalParts.some(p => p.settled))
  const hostEnd = composeHost ? Math.max(composeHost.start + 1, Math.round(composeHost.plannedEnd ?? composeHost.end)) : 0
  const inHost = p => p.time != null && p.time >= composeHost.start && p.time < Math.max(hostEnd, composeHost.end)
  // What this one is already inside can't also go inside it.
  const holdsHost = new Set()
  for (let up = composeHost && partPositions[composeHost.id]?.host; up && !holdsHost.has(up); up = partPositions[up]?.host) holdsHost.add(up)
  // Any task on the day can go in: there is no list of exceptions (Vivian,
  // 2026-12-26). One that already happened can only be in the block it happened in.
  const canCompose = p => p.id !== composeHost.id && !holdsHost.has(p.id) && (!p.happened || inHost(p))
  const chooseDayParts = partRows.filter(p => !rawPartRows.get(p.id).block && canCompose(p) && !originalParts.some(x => x.id === p.id))
  const savedPartId = templateId => 'cp:' + (currentStorageUser() || 'local') + ':' + dateKey + ':' + encodeURIComponent(templateId)
  const componentHas = id => originalParts.some(p => p.id === id)
  const chooseSavedParts = (taskTemplates || []).filter(t => composeHost && !t.block && !componentHas(savedPartId(t.id)))
    .map(t => ({ id:savedPartId(t.id), dur:t.durationMins, title:t.text || 'Task', baseTime:null, template:t }))
  const hostRepeats = !!composeHost && (recurringTasks || []).some(t => t.id === composeHost.id)
  const saveComponents = async (ids, extra) => {
    if (!composeHost || componentBusy || !saveContainerParts) return 'This is no longer available to rearrange.'
    if (hostStarts[composeHost.id] == null) return 'This is no longer available to rearrange.'
    const expected = partRevision(containerPartRows?.[containerPartKey(dateKey)]?.value, composeHost.id)
    const allowed = new Set([...originalParts, ...chooseDayParts].map(p => p.id))
    if (new Set(ids).size !== ids.length || (extra && ids.includes(extra.id)) || ids.some(id => !allowed.has(id))) return 'That task is no longer available. No existing schedule was changed.'
    const rows = [...ids.map(id => partRows.find(c => c.id === id)), ...(extra ? [rawPartRows.has(extra.id) ? partRows.find(p=>p.id === extra.id && canCompose(p)) : extra] : [])]
    if (rows.some(r => !r)) return 'That task is no longer available. No existing schedule was changed.'
    // What else is on. `hard`: can't be moved out of the way or overlapped.
    const others = [
      ...tasksWithStatus.filter(t => t.id !== composeHost.id && t._mins != null)
        .map(t => ({ id:t.id, title:t.title, start:t._mins, end:t._mins + Math.max(1, t._dur || 30),
          hard:isFixed(t) || !!t.startedAt || tickedByHand(t) || (!!partPositions[t.id] && partPositions[t.id].host !== composeHost.id) })),
      ...blocks.filter(b => b.id !== composeHost.id && !(b.start <= composeHost.start && b.end >= composeHost.end) && (isFixed(b) || b.located)).map(b => ({ id:b.id, title:b.label, start:b.start, end:b.end, hard:true })),
      ...importedOn(events, dateKey).filter(e => !e.allDay && e.startTime).map(e => {
        const start = hhmmToMins(e.startTime)
        return { title:e.label || e.title || e.text, start, end:Math.max(start + 1, e.endTime ? hhmmToMins(e.endTime) : start + 30), hard:true }
      }),
    ].filter(x => !originalParts.some(p => p.id === x.id))
    // Adding or removing leaves the others where they are, and one that was
    // already inside the block keeps its time. Changing the order arranges the
    // ones still to do.
    const shuffled = !extra && ids.length === originalParts.length && ids.some((id, i) => id !== originalParts[i].id)
    const free = r => !originalParts.some(p => p.id !== r.id && p.time < r.time + r.dur && r.time < p.time + p.dur)
    // One with a fixed time goes in at that time.
    const placed = r => r.time != null && r.time >= composeHost.start && (r.settled || r.fixed || (!shuffled && (originalParts.includes(r) || (inHost(r) && free(r)))))
    const over = isToday && composeHost.end <= now
    const { error, layout: packed } = packRunning(composeHost.start, rows.filter(r => !r.settled || placed(r)).map(r => ({ id:r.id, dur:r.dur, baseTime:r.baseTime, fixed:r.fixed, at:placed(r) ? r.time : null })),
      others, { min:isToday && hostRunning && !over ? now + 1 : 0, base:hostStarts[composeHost.id] ?? composeHost.start, until:hostEnd })
    if (error) return error
    const layout = packed
    if (extra && !rawPartRows.has(extra.id)) {
      const t = extra.template
      if (!addCommitment || !await addCommitment({ id:extra.id, text:extra.title, date:dateKey, time:null,
        durationMins:extra.dur, cat:t.cat ?? t.cats?.[0] ?? null, cats:t.cats, color:t.color, icon:t.icon, description:t.description,
        subtasks:(t.subtasks || []).map((s, i) => ({ id:'cp-step-' + i, text:s.text, done:false })), done:false,
        ...(t.fixed != null ? { fixed:t.fixed } : {}), ...(t.person ? { person:t.person } : {}), ...(t.location ? { location:t.location } : {}),
      }, { quietError:true })) return 'The task could not be created. Nothing was rearranged.'
    }
    const status = await saveContainerParts(dateKey, composeHost.id, layout, expected)
    if (status === 'saved') {
      // A repeating block keeps what you picked for the days after, right now
      // (Vivian, 2026-12-28: "I JUST ADDED the MEDS COMPONENT YESTERDAY").
      // Days already arranged keep what they have. Nothing is asked.
      if (hostRepeats && saveContainerRecipe) {
        const fresh = extra && !rawPartRows.has(extra.id) ? { ...extra.template, text: extra.title, durationMins: extra.dur } : null
        const next = recipeFromLayout(dateKey, layout, { isRepeat: id => !!rawPartRows.get(id)?.recurring,
          rowOf: id => rawPartRows.get(id) || (fresh && extra.id === id ? fresh : null) })
        if (!sameRecipe(next, containerRecipes?.[composeHost.id]) && !await saveContainerRecipe(composeHost.id, next)) {
          return 'Saved for today. Bloom couldn\u2019t keep it for the days after yet; it will when you next open Bloom.'
        }
      }
      return ''
    }
    if (status === 'unconfirmed') return {
      showDay: !!extra, draft: rows.map(r => r.title),
      message: 'Bloom could not confirm whether the order saved. Reopen this block when connected before retrying.',
    }
    if (status === 'reserved') return {
      showDay: !!extra, draft: rows.map(r => r.title),
      message: 'Another block already uses one of these tasks or times. Bloom kept both saved schedules; choose different tasks or times.',
    }
    if (status === 'conflict' || status === 'conflict-unread') return {
      showDay: !!extra,
      draft: rows.map(r => r.title),
      message: status === 'conflict'
        ? 'This block changed on another screen. Bloom loaded the saved order without overwriting it. Review your unsaved order, then make your changes again.'
        : 'This block changed on another screen, but Bloom could not load it yet. Reopen it before retrying.',
    }
    if (extra) return { showDay:true, message:'The task was copied here without a time, but the layout was not saved. Tap Add next to it to retry.' }
    return status === 'offline' ? 'Connect to save this layout. The saved order was not changed.' : 'The layout could not be saved. Nothing was rearranged.'
  }
  const componentIds = originalParts.map(p => p.id)
  const componentTargets = componentMode === 'day' && !componentSaving && !componentBusy && composeHost
    ? new Set(chooseDayParts.map(p => p.id)) : null
  const changeComponents = async (next, extra = null) => {
    if (componentPending.current) return 'Bloom is still saving the last change.'
    componentPending.current = true
    setComponentSaving(true); setComponentResult(null)
    try {
      const result = await saveComponents(next, extra)
      setComponentResult(result || null)
      // Something was added: the block opens, so it's seen going in, not folded out of sight.
      if (!result && (extra || next.length > componentIds.length) && collapsedBlocks[composeHost.id]) toggleBlockCollapsed(composeHost.id, true)
      return result
    } catch {
      const message = 'The layout could not be confirmed. Reopen the block to check what saved.'
      setComponentResult(message)
      return message
    } finally { componentPending.current = false; setComponentSaving(false) }
  }
  const endComponentPick = () => {
    if (!componentPending.current) { setComponentMode(null); setComponentPreset(null); setFabOpen(false) }
  }
  const chooseComponent = async id => {
    if (!componentTargets?.has(id)) return
    await changeComponents([...componentIds, id])
    endComponentPick()
  }
  const selectSavedComponent = async item => {
    if (componentPending.current || componentBusy) return
    const extra = chooseSavedParts.find(p => p.template.id === item.id)
    if (!extra) return
    setSavedOpen(false)
    // Its copy for today is there already: that one goes in.
    if (rawPartRows.has(extra.id)) { await changeComponents([...componentIds, extra.id]); endComponentPick(); return }
    if (!Number.isInteger(extra.dur) || extra.dur <= 0) {
      setComponentPreset(extra); setComponentMode('create'); return
    }
    await changeComponents(componentIds, extra)
    endComponentPick()
  }
  const openNextComponentOccurrence = () => {
    if (!composeHost || !hostRepeats) return
    let key = dateKey < today ? today : addDays(dateKey, 1)
    const start = composeHost.start
    for (let i = 0; i < 370; i++, key = addDays(key, 1)) {
      if (key === today && start <= now) continue
      if (!recurringOccurrencesForDate(recurringTasks, key, recurringExceptions).some(t => t.id === composeHost.id)) continue
      setViewDate(key); setEditingRecDate(key); setComponentResult(null); return
    }
  }
  const routineComponents = composeHost && <RoutineComponents parts={originalParts} result={componentResult}
    notice={inactiveParts[composeHost.id]} readOnly={componentBusy} saving={componentSaving}
    onNext={hostRepeats && isPastDay ? openNextComponentOccurrence : null}
    onChange={changeComponents} onCreate={() => { setComponentPreset({ id:'c-' + (crypto.randomUUID?.() || Date.now()), template:{} }); setComponentMode('create') }}
    onChoose={() => { setFabOpen(false); setComponentMode('day') }} />
  useEffect(() => {
    if (!componentAsk) return
    if (Date.now() > componentAsk.till) { setComponentAsk(null); return }
    const { id, date, kind } = componentAsk
    if (!saveContainerParts) return
    const tmpl = (recurringTasks || []).find(t => t.id === id)
    if (tmpl) {
      // A repeating one opens on the next day it's on.
      let day = date
      for (let i = 0; i < 370 && !recurringOccurrencesForDate(recurringTasks, day, recurringExceptions).some(t => t.id === id); i++) day = addDays(day, 1)
      if (day !== dateKey) { setComponentAsk({ ...componentAsk, date:day }); setViewDate(day); return }
    } else if (date !== dateKey) return
    if (!anyHost(id)) return
    setAddingTask(false); setAddPreset(null)
    openContainer(id)
    if (kind === 'create') setComponentPreset({ id:'c-' + (crypto.randomUUID?.() || Date.now()), template:{} })
    setComponentMode(kind)
    setComponentAsk(null)
  })
  const openRoutineTask = (rid) => {
    const own = blocks.filter(b => b.routine === rid && ((commitments || []).some(c => c.id === b.id) || (recurringTasks || []).some(t => t.id === b.id)))
    if (own.length === 1) { openContainer(own[0].id); return }
    const members = routineTasksToday(rid).filter(t => t.isCommitment || t.isRecurring)
    if (members.length === 1) { openTask(members[0]); return }
    const routine = (routines || []).find(x => x.id === rid)
    if (routine && updateRoutine) setEditingRoutine(routine)
  }
  const containerMenu = (id) => {
    const c = (commitments || []).find(x => x.id === id)
    const tmpl = c ? null : (recurringTasks || []).find(t => t.id === id)
    if (!c && !tmpl) return []
    const n = blockTasksToday(id).length
    const items = [{ label: autoBlocks.has(id) ? 'Edit event' : 'Edit block', onClick:()=>openContainer(id) }]
    // The normal series/time editor has a different scope. Don't let it
    // accidentally detach a live container while it still owns day parts.
    if (partHosts[id]) return items.slice(0, 1)
    items.push({
      label: n ? `Clear from today — block + ${plural(n, 'task')}` : 'Remove from today',
      danger: true,
      confirm: n ? `Take the block and ${plural(n, 'task')} off today? Every other day keeps them.` : null,
      onClick: ()=>clearBlockFromToday(id),
    })
    if (n) items.push({ label:`Remove the block only, keep its ${plural(n, 'task')}`, onClick:()=>deleteContainer(id, 'day') })
    if (tmpl) {
      if (updateRecurringTask) items.push({ label:'Delete this & all future…', danger:true,
        confirm:'End this block from today onward? Past days keep it.', onClick:()=>deleteContainer(id, 'future') })
      if (deleteRecurringTask) items.push({ label:'Delete every day…', danger:true,
        confirm:'Delete this block on every day, past and future? This cannot be undone.', onClick:()=>deleteContainer(id, 'all') })
    }
    return items
  }
  // …and what a routine's ⋯ offers. Same shape: clear it off this one day first,
  // and only then the group-wide delete — which is spelled out, because deleting
  // the GROUP is not what "I didn't do my routine today" means.
  const routineMenu = (rid) => {
    const r = (routines || []).find(x => x.id === rid)
    if (!r) return []
    const onDay = routineTasksToday(rid)
    const items = []
    const ownedBlocks = blocks.filter(b => b.routine === rid && explicitHost(b.id))
    const host = ownedBlocks.length === 1 ? ownedBlocks[0] : null
    if (host && partHosts[host.id]) return [{ label:'Edit block', onClick:()=>openContainer(host.id) }]
    if (onDay.length) items.push({
      label: `Clear from today — ${plural(onDay.length, 'task')}`,
      danger: true,
      confirm: `Take ${r.name}'s ${plural(onDay.length, 'task')} off today? Every other day keeps them.`,
      onClick: ()=>{
        clearTasksFromToday(onDay)
        if (appendLog) appendLog({ date:dateKey, dateLabel:dayLabel(dateKey),
          label:`Cleared from today: ${r.name} — ${plural(onDay.length, 'task')}`, tag:'deleted', ts:new Date().toISOString() })
      },
    })
    if (updateRoutine) items.push({ label:'Edit routine', onClick:()=>setEditingRoutine(r) })
    if (deleteRoutine) items.push({
      label:'Delete the routine group…', danger:true,
      confirm:`Delete “${r.name}” from every day? Its tasks stay — they just stop being grouped.`,
      onClick:()=>{
        deleteRoutine(rid)
        if (appendLog) appendLog({ date:dateKey, dateLabel:dayLabel(dateKey), label:`Deleted routine group: ${r.name}`, tag:'deleted', ts:new Date().toISOString() })
      },
    })
    return items
  }
  const routineById = (rid) => (routines || []).find(x => x.id === rid) || null
  // A routine's start on the day being viewed: its earliest timed task, or its
  // block (After Work). Sleep keeps its own time, so it's left out.
  const routineMoves = (rid) => ({
    tasks: tasksWithStatus.filter(t => t.routine === rid && t._mins != null && t.tag !== 'sleep' && !isFixed(t)),
    blocks: blocks.filter(b => b.routine === rid),
  })
  const routineStartOnDay = (rid) => {
    const { tasks, blocks: bs } = routineMoves(rid)
    const starts = [...tasks.map(t => t._mins), ...bs.map(b => b.start)]
    return starts.length ? Math.min(...starts) : null
  }
  const moveRoutineStart = (rid, newMins) => {
    const from = routineStartOnDay(rid)
    if (from == null || newMins == null || newMins === from) return
    const { tasks, blocks: bs } = routineMoves(rid)
    applyTimeShift({ id: rid }, newMins - from, [...tasks.map(t => t.id), ...bs.map(b => b.id)])
  }
  // Take a task off the day without deleting it: with no day or time it waits
  // in Inbox tasks, and keeps everything else. What follows moves up into its
  // time, and one Undo puts all of it back.
  const moveToInboxTasks = async (task) => {
    const c = (commitments || []).find(x => x.id === task.id)
    if (!c || !updateCommitment || await updateCommitment(c.id, { date: null, time: null }) === false) return
    removeAndClose(c.id, () => pushUndo?.(`moved “${c.text || 'task'}” to Inbox tasks`, () => updateCommitment(c.id,
      { date: c.date, time: c.time || null, ...(c.openEndedTimer ? { openEndedTimer: c.openEndedTimer } : {}) }, { silent: true })))
  }
  // Preserve the explicit start for this occurrence, not just the series or
  // commitment's planned start. Departure inference remains enabled on other days.
  const keepAfterWorkEdit = (id, label, previous, next) => {
    if (isAfterWorkName(stripTimePrefix(label || "")) && Number.isFinite(next) && previous !== next)
      moveOccurrenceForDay(id, next)
  }
  // Saving a task that was only on this device: a normal task takes its place
  // on the day you chose, and one Undo swaps them back.
  const isLocalTask = (id) => customTasks.some(t => t.id === id)
  const saveLocalTask = async (task, reminderMins) => {
    const id = 'c-' + Date.now()
    if (!addCommitment || (await addCommitment({ ...task, id, createdAt: new Date().toISOString() }, { noUndo: true })) === false) return false
    hideLocalTask(task.id)
    if (pushUndo) pushUndo(`changed “${task.text || 'task'}”`, () => { deleteCommitment?.(id, { silent: true, noUndo: true }); putBack(task.id) })
    setItemReminders(id, reminderMins)
    setEditing(null)
    revealSavedDate(task.date, id)
    if (task.date === dateKey) maybePromptShift(task.id, hhmmToMins(task.time), { newId: id, newDuration: task.durationMins })
  }
  const handleSaveEdit = async (commitment, reminderMins) => {
    if (isLocalTask(commitment.id)) return saveLocalTask(commitment, reminderMins)
    const { id, ...changes } = commitment
    const before = dayRowOf(id)
    if (editing?.parked && (commitment.date !== editing.date || commitment.time !== editing.time)) changes.parked = null
    // Scheduling an Inbox task runs the same cleanup as the Inbox scheduler.
    // A notes-only edit leaves linked missed-task reminders alone.
    const saved = editing && !editing.date && changes.date
      ? await inboxActions().schedule(id, changes)
      : await updateCommitment?.(id, changes, { backfillPast: true })
    if (!updateCommitment || saved === false) return false
    if (commitment.date === dateKey && commitment.block) {
      keepAfterWorkEdit(id, commitment.text, editing?.time ? hhmmToMins(editing.time) : null, commitment.time ? hhmmToMins(commitment.time) : null)
    }
    setItemReminders(id, reminderMins)
    setEditing(null)
    setEditTimeOpen(false)
    revealSavedDate(commitment.date, id)
    // An end on an open timer records what happened, not a request to move the rest.
    if (before?.openEndedTimer && before.openEndedTimer.endAt == null && commitment.durationMins != null) return
    if (commitment.date === dateKey) maybePromptShift(id, hhmmToMins(commitment.time), { newDuration:commitment.durationMins })
  }
  const hideLocalTask = (id) => setDeleted(prev => {
    const next = [...new Set([...prev, id])]
    localStorage.setItem('vivian_deleted_' + dateKey, JSON.stringify(next))
    return next
  })
  // Delete from this day, keeping the reason you gave (if any) in the day's log.
  const handleDelete = (task, reason) => {
    // What came after it moves up into the time it leaves (if it wasn't pinned).
    removeAndClose(task.id, () => {
      if (task.isCommitment && deleteCommitment) {
        // Commitment — remove from commitments array (syncs to Week, Calendar, Commitments tabs)
        deleteCommitment(task.id)
      } else if (task.isRecurring && skipRecurringOccurrence) {
        // Recurring instance — skip just this occurrence (synced → hidden on
        // Today, Week and Calendar everywhere).
        skipRecurringOccurrence(task.id, dateKey)
      } else {
        // Legacy local custom task — add to local deleted list for today only
        const name = task.title || task.text || dayRowOf(task.id)?.title || 'task'
        hideLocalTask(task.id)
        pushUndo?.(`deleted “${name}”`, () => putBack(task.id))
      }
    })
    if (appendLog&&reason) appendLog({date:dateKey,dateLabel:dayLabel(dateKey),label:`${task.isRecurring?'Removed':'Deleted'}: ${task.label||task.text} — ${reason}`,tag:'deleted',ts:new Date().toISOString()})
  }
  // Show the wellness rail for today and any past day (a read-only record of
  // what was tracked then); future days have nothing to show, so no rail.
  const [timerBusy, setTimerBusy] = useState({})
  // `opts` go with the tick, from Focus. Ended on a break, it ended when the break began.
  const requestEndTimer = async (row, opts = {}) => {
    const task = { ...row, date:dateKey, time:row._time, done:effectiveDone(row) }
    const key = pauseKeyFor(task)
    const changes = finishOpenTimer(task, focusPausesNow.current[key]?.pausedAt || Date.now())
    if (!changes || timerBusy[task.id] || !updateCommitment) return false
    setTimerBusy(busy => ({ ...busy, [task.id]:true }))
    try {
      if (await updateCommitment(task.id, changes, opts) === false) return false
      endRun(key)
      return true
    } finally {
      setTimerBusy(busy => ({ ...busy, [task.id]:false }))
    }
  }
  // Mark done and End now in Focus, on a task with no end time: both end its timer.
  const endTimerInFocus = async (task, count) => {
    if (await requestEndTimer(task, { keepSteps: true, note: finishedNote(task, count) })) closeFocus(task, { ended:true })
  }
  // ── The one line above the timeline (lib/oneLine.js) ──────────
  // Everything Today would say or ask, with what the rest of Bloom sent. One
  // is the line; the others wait under "Things to check". A dose that's due is
  // the blob's to ask about (components/MedCare.jsx MedDue).
  const lineName = (t) => String(t.title || t.label || '').replace(/^~?\d{1,2}:\d{2}\s*(?:AM|PM)?\s*[—–-]\s*/i, '')
  const lineClock = (m) => fmtTimeLabel(((Math.round(m) % 1440) + 1440) % 1440)
  const lineAt = (m) => dayStartMs + m * 60000
  const onDay = (ids) => ids.map(id => `${dateKey}_${id}`)
  const busEveningLine = () => {
    const at = new Map(busLine().keep.map(p => [p.id, p.start])), nameOf = lineName, clock = lineClock
    const hrs = (m) => { const h = Math.floor(m / 60), r = m % 60; return r ? `${h} hours ${r} minutes` : `${h} hours` }
    return { key: 'bus-evening', kind: 'bus', testId: 'bus-evening', text: 'On your way home?', sub: `Here’s your evening from ${clock(busHome)}.`, body: <>
      <div data-testid="bus-evening-sleep" className="offer-sub">
        {tomorrowFirst && busBedMins != null && <>Asleep by {clock(busBedMins)} gives you {hrs(busSleep.mins)} before {tomorrowFirst.title} at {tomorrowFirst.firstLabel}. {busSleep.fallback
          ? `${hrs(busSleep.mins)} is your sleep setting.`
          : `Your better days in the last 4 weeks came after about ${hrs(busSleep.mins)} of sleep.`}</>}
        {busMargin > 0 && busLoad && <> After your busiest days, your next-day check-ins averaged mood {busLoad.busy.mood} vs {busLoad.rest.mood}, so this leaves 30 minutes free before bed.</>}
      </div>
      <div>
        {busItems.map(t => {
          const on = busOn(t.id)
          return (
            <div key={t._key || t.id} data-testid="bus-evening-item" data-id={t.id} data-on={on ? '1' : '0'} onClick={() => setBusPick(prev => ({ ...prev, [t.id]: !on }))}
              style={{ display:'flex', alignItems:'center', gap:9, minHeight:44, cursor:'pointer' }}>
              <span style={{ width:18, height:18, borderRadius:5, flexShrink:0, border: on ? 'none' : '2px solid var(--border)', background: on ? 'var(--forest)' : 'transparent', display:'flex', alignItems:'center', justifyContent:'center' }}>
                {on && <span style={{ color:'var(--green-light)', fontSize:11, fontWeight:700 }}>✓</span>}
              </span>
              <span style={{ flex:1, minWidth:0, fontSize:13.5, color: on ? 'var(--text)' : 'var(--muted)', textDecoration: on ? 'none' : 'line-through' }}>{nameOf(t)}</span>
              <span style={{ fontSize:11.5, color:'var(--muted)', flexShrink:0 }}>{on && at.has(t.id) ? clock(at.get(t.id)) : 'Saved tasks'}</span>
            </div>
          )
        })}
        {busPinned.map(t => (
          <div key={'pin-' + (t._key || t.id)} data-testid="bus-evening-pinned" data-id={t.id}
            style={{ display:'flex', alignItems:'center', gap:9, padding:'6px 0' }}>
            <span style={{ width:18, flexShrink:0, textAlign:'center', color:'var(--muted)', fontSize:12 }} aria-hidden="true">•</span>
            <span style={{ flex:1, minWidth:0, fontSize:13.5, color:'var(--text)' }}>{nameOf(t)}</span>
            <span style={{ fontSize:11.5, color:'var(--muted)', flexShrink:0 }}>{clock(t._mins)}, stays</span>
          </div>
        ))}
      </div>
      <div className="work-off-actions">
        <button type="button" data-testid="bus-evening-start" onClick={startBusEvening} className="line-main">Use these times</button>
        <button type="button" data-testid="bus-evening-not-now" onClick={() => markBusAsked(true)}>Not now</button>
      </div>
      <div style={{ fontSize:11, color:'var(--muted)', marginTop:7, lineHeight:1.4 }}>Unticked one-off tasks wait in Saved tasks.</div>
    </> }
  }
  // Your check-ins already say when you left: then it isn't asked, and the
  // line is only the evening from that time.
  const leftSeen = leftWorkMins != null && !workBlock?.stillThere
  const offWorkEvening = () => {
    const keep = offWorkItems.filter(t => !offWorkSkip.has(t.id))
    const at = new Map(offWorkLine(keep).placed.map(p => [p.id, p.start])), nameOf = lineName
    const from = `Here’s your evening from ${fmtTimeLabel(offWorkStart)}.`
    const ask = `${homeSince != null ? 'You’re home.' : 'It looks like you’ve finished work.'} Review your evening from ${fmtTimeLabel(offWorkStart)}?`
    return { key: 'off-work', kind: 'evening', testId: 'off-work', text: leftSeen ? ask : 'Left work?', sub: leftSeen ? '' : from,
      ...(leftSeen ? { review: 'Review evening', onNo: () => hideOffWork(true) } : {}), body: (close) => <>
      <div className="offer-sub">Untick anything you won’t do tonight.</div>
      <div>
        {offWorkItems.map(t => {
          const on = !offWorkSkip.has(t.id)
          return (
            <div key={t._key || t.id} data-testid="off-work-item" data-id={t.id} onClick={() => toggleOffWorkPick(t.id)}
              style={{ display:'flex', alignItems:'center', gap:9, minHeight:44, cursor:'pointer' }}>
              <span style={{ width:18, height:18, borderRadius:5, flexShrink:0, border: on ? 'none' : '2px solid var(--border)', background: on ? 'var(--forest)' : 'transparent', display:'flex', alignItems:'center', justifyContent:'center' }}>
                {on && <span style={{ color:'var(--green-light)', fontSize:11, fontWeight:700 }}>✓</span>}
              </span>
              <span style={{ flex:1, minWidth:0, fontSize:13.5, color: on ? 'var(--text)' : 'var(--muted)', textDecoration: on ? 'none' : 'line-through' }}>{nameOf(t)}</span>
              <span style={{ fontSize:11.5, color:'var(--muted)', flexShrink:0 }}>{on && at.has(t.id) ? fmtTimeLabel(at.get(t.id)) : 'Saved tasks'}</span>
            </div>
          )
        })}
        {eveningPinned.map(t => (
          <div key={'pin-' + (t._key || t.id)} data-testid="off-work-pinned" data-id={t.id}
            style={{ display:'flex', alignItems:'center', gap:9, padding:'6px 0' }}>
            <span style={{ width:18, flexShrink:0, textAlign:'center', color:'var(--muted)', fontSize:12 }} aria-hidden="true">•</span>
            <span style={{ flex:1, minWidth:0, fontSize:13.5, color:'var(--text)' }}>{nameOf(t)}</span>
            <span style={{ fontSize:11.5, color:'var(--muted)', flexShrink:0 }}>{fmtTimeLabel(t._mins)}, stays</span>
          </div>
        ))}
      </div>
      <div className="work-off-actions">
        <button type="button" data-testid="off-work-start" onClick={startAfterWork} className="line-main">{leftSeen ? 'Use these times' : 'Yes, I’ve left'}</button>
        {leftSeen ? <button type="button" data-testid="off-work-cancel" onClick={close}>Cancel</button>
          : <button type="button" data-testid="off-work-not-yet" onClick={hideOffWork}>Not yet</button>}
      </div>
      <div style={{ fontSize:11, color:'var(--muted)', marginTop:7, lineHeight:1.4 }}>Unticked one-off tasks wait in Saved tasks.</div>
    </> }
  }
  const names3 = (list, n) => `${list.slice(0, n).map(t => t.title || t.text || t.label || 'Task').join(', ')}${list.length > n ? '…' : ''}`
  // What Bloom took off today (the evening, while you're still at work, and what
  // didn't fit before bed once you got home) shows on the day, so you can see
  // where it went. Vivian (2026-12-26): "if they're cut, they need to SHOW WHERE
  // THEY are". A repeating one goes when the day ends; a one-off is still in
  // Saved tasks. A tap puts it back, at its time or from now, and it stays.
  const heldBack = (id) => timeOverrides?.['aw:' + id] ?? timeOverrides?.['awleft:' + id]
  const offDay = !isToday ? [] : [
    ...parkedToday.filter(c => !c.done && c.parked?.date === dateKey && c.parked.time).map(c => ({ id: c.id, title: c.text, icon: c.icon, mins: hhmmToMins(c.parked.time), oneOff: true })),
    ...hiddenHere.filter(t => heldBack(t.id) != null).map(t => ({ id: t.id, title: t.title || t.text, icon: t.icon, mins: heldBack(t.id) })),
    ...eveningTasks.filter(t => heldIds.has(t.id) && heldBack(t.id) == null).map(t => ({ id: t.id, title: t.title || stripTimePrefix(t.label || ''), icon: t.icon, mins: t._mins, oneOff: !!t.isCommitment })),
  ].sort((a, b) => a.mins - b.mins)
  const putOnDay = (t) => {
    const mins = Math.max(t.mins, Math.ceil(now / 5) * 5), was = timeOverrides || {}
    const save = (v) => { setTimeOverrides(v); try { localStorage.setItem('vivian_timeshift_' + dateKey, JSON.stringify(v)) } catch {} }
    const { ['aw:' + t.id]: _a, ['awleft:' + t.id]: _b, ...rest } = was
    save({ ...rest, ['awkeep:' + t.id]: 1, ...(t.oneOff ? {} : { [t.id]: mins }) })
    if (t.oneOff) updateCommitment?.(t.id, { time: minsToHHMM(mins), parked: null })
    else putBack(t.id)
  }
  const offDayStrip = offDay.length > 0 && (
    <section className="off-day" data-testid="off-day">
      <small>{homeSince == null ? 'Waiting until you’re home' : 'No room before bed'}</small>
      <div>{offDay.map(t => (
        <button key={t.id} type="button" data-off-id={t.id} aria-label={`Put ${t.title} back on today`} onClick={() => putOnDay(t)}>
          {t.icon && <Icon value={t.icon} size={15} />}<span>{t.title}</span><i aria-hidden="true">+</i>
        </button>))}</div>
    </section>
  )
  const tookOff = hiddenHere.filter(t => !isToday || heldBack(t.id) == null)
  const hiddenLine = tookOff.length > 0 && { key: 'taken-off', kind: 'taken-off', testId: 'hidden-here',
    text: `${tookOff.length} taken off ${isToday ? 'today' : 'this day'}`, sub: names3(tookOff, 2), body: <>
      {tookOff.map(t => (
        <div key={t.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'4px 0', fontSize:13.5 }}>
          <span style={{ color:'var(--muted)', fontSize:12, minWidth:62, fontVariantNumeric:'tabular-nums' }}>{t._time ? fmtTimeLabel(hhmmToMins(t._time)) : 'Any time'}</span>
          <span style={{ flex:1, minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{t.title || t.text || t.label || 'Task'}</span>
          <button type="button" data-testid="put-back" onClick={() => putBack(t.id)}>Put back</button>
        </div>
      ))}
      <div style={{ fontSize:11, color:'var(--muted)', marginTop:8, lineHeight:1.45 }}>Repeating tasks you took off this day.</div>
    </> }
  // A timer you started is running: Focus Now is up, or a task with no end time.
  const timing = isToday && (!!focusTask || tasksWithStatus.some(t => runningOpen(t) && !settled(t)))
  const doNowCard = () => {
    const it = doNow.item || doNow.upcoming
    const at = doNow.mode === 'do' && doNowTask ? nowStepFor(doNowTask) : null
    const steps = doNowTask ? stepsOf(doNowTask) : []
    const idx = at ? steps.findIndex(x => x.id === at.id) : -1
    const head = doNow.mode === 'do' ? (at ? at.text : doNow.item.title) : `Next at ${fmtTimeLabel(doNow.upcoming.start)}: ${doNow.upcoming.title}`
    const sub = doNow.mode === 'do'
      ? `${at ? doNow.item.title : ''}${at && at.subId ? ` · ${at.stepText}` : ''}${idx >= 0 && steps.length > 1 ? ` · step ${idx + 1} of ${steps.length}` : ''}`
      : 'Nothing is timed right now.'
    return (
      <button type="button" data-testid="do-now-card" className={`do-now${timing ? ' timing' : ''}`} style={timing ? { background: deepForWhite(it?.color || '#4A9EB5') } : undefined}
        onClick={() => { if (doNowTask) openFocus(doNowTask) }}>
        <span><small>Do this now</small><strong>{head}</strong>{sub && <span className="offer-sub">{sub}</span>}</span>
        <span className="line-fold-mark" aria-hidden="true">›</span>
      </button>
    )
  }
  const doNowUp = !!doNow && doNow.mode !== 'clear'
  const dayOff = workDaysOff[dateKey]
  const lines = !isToday ? [] : rankLines([
    ...offers,
    fitBack && { key: 'fit-back:' + askBack.id, kind: 'fit-back', about: onDay([askBack.id]), node: fitBack },
    fitAsk && { key: 'fit-ask:' + fitStuck.id, kind: 'fit-ask', about: onDay([fitStuck.id]), until: lineAt((fitItem(fitStuck.id)?.mins ?? 0) + (fitItem(fitStuck.id)?.dur ?? 0)), node: fitAsk },
    fitNote && { key: 'fit-note', kind: 'fit-note', about: onDay(fitMoves.map(m => m.id)), until: lineAt(Math.max(...fitMoves.map(m => m.to))), node: fitNote },
    fitSplitNote && { key: 'fit-split', kind: 'fit-note', about: onDay(fitSplits.map(p => p.id)), until: lineAt(Math.max(...fitSplits.map(p => p.at))), node: fitSplitNote },
    showBusEvening && busEveningLine(),
    showOffWork && !showBusEvening && offWorkEvening(),
    saysWorkOff(dayOff) && { key: 'work-off', topic: 'work', kind: dayOff.maybe ? 'work-maybe' : 'work', node: <WorkOffNote now day={dayOff} date={dateKey} onPutBack={putWorkBack} addVacation={addVacation} deleteVacation={deleteVacation} pushUndo={pushUndo} /> },
    workOffAsk && addVacation && !(dayOff?.maybe && !dayOff.putBack) && { key: 'work-ask', topic: 'work', kind: 'work-ask', node: <WorkOffAsk ask={workOffAsk} today={dateKey} onNo={putWorkBack} onUnsure={workUnsure} addVacation={addVacation} deleteVacation={deleteVacation} pushUndo={pushUndo} /> },
    (shorter || shortNoteUp) && { key: 'shorter', kind: 'shorter', about: onDay([shortNoteUp ? shortId : shorter.id]), node: shorterNote },
    (earlierShown || triedRow) && { key: 'earlier', kind: 'earlier', node: earlierNote },
    ...medNotes.map(a => ({ key: 'med-note:' + a.id, kind: 'med-note', testId: 'med-alerts', text: a.text,
      sub: `${a.title} · ${new Date(a.at).toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' })}`, actions: [{ label: 'Handled', onClick: a.clear }] })),
    wlAbsence && { key: 'away:' + wlAbsence.id, kind: 'away', testId: 'away-ask', text: absenceLine(wlAbsence), actions: [
      { label: 'Log it', testId: 'away-fill', onClick: () => setCatchUp(n => n + 1) },
      ...(wlAbsence.wasLater ? [] : [{ label: 'Later', testId: 'away-later', onClick: () => onLaterAbsence?.(wlAbsence.id) }]),   // it comes back once
      { label: 'Dismiss', testId: 'away-no', onClick: () => onResolveAbsence?.(wlAbsence.id) }] },
    doNowUp && !timing && { key: 'do-now', kind: 'do-now', about: onDay([(doNow.item || doNow.upcoming).id]), node: doNowCard() },
    fitPast.length > 0 && { key: 'changes', kind: 'changes', node: <MoveHistory moves={fitPast} onUndo={m => undoMoves([m])} /> },
    hiddenLine,
  ], { now: Date.now(), focus: timing })

  // It counts as offered only on an evening it was the line.
  const earlierUp = lines[0]?.kind === 'earlier'
  useEffect(() => {
    if (!earlierUp || !earlierName || !tries || (tries[earlierName]?.offered || []).includes(dateKey)) return
    saveTries({ ...tries, [earlierName]: { ...tries[earlierName], offered: [...(tries[earlierName]?.offered || []), dateKey].slice(-6) } })
  }, [earlierUp, earlierName, dateKey, tries])   // eslint-disable-line react-hooks/exhaustive-deps
  const showRail = viewDate <= today
  const anytimeList = (tasks, behind = false) => (
    <AnytimeCard behind={behind} dateKey={dateKey} componentTargets={componentTargets} chooseComponent={chooseComponent} tasks={tasks} categories={categories}
      isDoneOf={effectiveDone}
      onToggle={(t, next)=>syncToggle(t.id,t.label,t.tag,t.isCommitment?null:dateKey, next)}
      isMissed={markedNotDone} onMissed={markNotDone}
      onOpen={openTask} spotlight={spotlight}
      onTomorrow={isToday && updateCommitment ? moveToTomorrow : null} onTaskRow={t => onSpot(t.id)} />
  )
  return (
    <div ref={timelineRoot} className={showRail ? 'today-root has-rail' : 'today-root'}>
      {/* The wellness day-rail: today, the mind blob rides the current time down
          the left edge and logs new moments; on a past day it stays as the
          record of that day's mood moments and status effects. */}
      {showRail && (
        <DayRail
          checkins={wlCheckins} persistCheckins={persistWlCheckins}
          changeFx={changeFx} rateFx={rateFx} endFx={endFx}
          effects={wlEffects} persistEffects={persistWlEffects}
          episodes={wlEpisodes} persistEpisodes={persistWlEpisodes}
          game={wlGame} persistGame={persistWlGame}
          emotionPrefs={wlEmotions} persistEmotionPrefs={persistWlEmotions}
          rules={wlRules} absence={wlAbsence} onResolveAbsence={onResolveAbsence} openCatchUp={catchUp}
          countWaiting={(keys) => unfinishedOn(keys).length} onReleaseDays={releaseDays}
          media={{ sessions: appUse, plays, stops: placeStops, feels: songFeels, onRate: rateSong, nights }} bedtime={bedtime} campfire={campfire} nameAsk={nameAsk} blobAsk={timing ? null : blobAsk} medAsk={medAsk}
          dateKey={viewDate} isToday={isToday} pushUndo={pushUndo} asOneUndo={asOneUndo} momentLogged={momentLogged} onEditMoment={onEditMoment} onLogFood={componentMode ? null : onLogFood} foods={foods} onOpenMeal={onOpenMeal} onPhoto={componentMode ? null : onPhoto} pics={pics} onOpenPic={onOpenPic} onPut={onPut} lineAt={shownAt} />
      )}
      {/* Structured-style header: big date + week strip + progress bar */}
      <WeekStrip
        viewDate={viewDate} setViewDate={setViewDate} today={today}
        commitments={commitments} categories={categories}
        doneCount={doneCount} total={countedTasks.length + autoBlockList.length}
        dayProgress={dayProgress} isToday={isToday} centerNonce={spotNonce} weather={weatherChip?.(viewDate)} />

      {/* Subscribed-calendar visibility toggles — hide/show each imported feed
          across the whole app right from the day view. */}
      <CalendarLegend calendars={externalCalendars} onToggle={toggleCalendar} />

      {/* Imported events for this day, as unscheduled tasks with recommended
          times — tick them off, or add them into your own schedule. */}
      <ImportedCalendarCard rows={importedRows} adoptions={importedAdoptions}
        isDone={isImportedDone} onToggle={onToggleImported} isMissed={row => !!isNotDone?.(row.key, dateKey)} onMissed={missImported} onAdopt={onAdoptImported} onOpen={openImported}
        dayLabel={isToday ? 'today' : new Date(dateKey+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'})} />

      <BandActionsHost />
      {timing && doNowUp && doNowCard()}
      {isToday ? <><QuietOffers lines={lines} />{offDayStrip}</> : <>
        <WorkOffNote now={false} key={dateKey} day={workDaysOff[dateKey]} date={dateKey} onPutBack={putWorkBack} addVacation={addVacation} deleteVacation={deleteVacation} pushUndo={pushUndo} />
        {hiddenLine && <FoldLine {...hiddenLine} />}
      </>}
      {anytimeDone.length > 0 && createPortal(anytimeList(anytimeDone, true), behindJar)}
      <div className={hasAnytime ? 'today-split' : undefined}>
      {/* Unscheduled tasks — top of the day on mobile, sidebar on desktop. */}
      {hasAnytime && (
        <div className="today-split-aside">
          {anytimeList(anytimeOpen)}
        </div>
      )}
      {/* data-timeline-top: where the rail beside it starts, so the blob never
          sits on what's above. An empty day keeps room for it too. */}
      <div className={hasAnytime ? 'today-split-main' : undefined} data-timeline-top=""
        style={showRail ? { marginTop: 22, ...(renderTimed.length===0 && blockSegments.length===0 ? { minHeight: 300 } : {}) } : undefined}>
      {/* Timeline */}
      {renderTimed.length===0 && blockSegments.length===0 ? (
        anytimeTasks.length ? null : (
        <div style={{textAlign:'center',padding: showRail ? '40px 20px 40px 64px' : '40px 20px',color:'var(--muted)',fontSize:13}}>
          No schedule yet.{' '}
          <button onClick={()=>setAddingTask(true)} style={{color:'var(--teal)',background:'none',border:'none',cursor:'pointer',fontSize:13,fontFamily:'DM Sans,sans-serif',textDecoration:'underline'}}>Add a task</button>
          {' '}or set up recurring tasks in Settings → Recurring.
        </div>
        )
      ) : (
        (() => {
        // How many finished tasks each routine has, for the collapse summary.
        const doneRoutineCounts = {}
        tasksWithStatus.forEach(t => { if (t.routine && routineIds.has(t.routine) && t._status==='past') doneRoutineCounts[t.routine] = (doneRoutineCounts[t.routine]||0)+1 })
        const emittedCollapse = {}  // one summary/header per routine, per render
        // One handle per routine per day, wherever its first task lands. A
        // routine whose tasks sit INSIDE a time block loses the band to that
        // block — without this it would get no header, and no way to act on it
        // at all, which is how a routine ended up only reachable from its
        // done-summary row.
        const emittedRoutineHeads = new Set()
        const emittedBlocks = new Set()   // block band segments already placed
        // The "now" line is emitted exactly once. When it falls inside a block's
        // empty band we split the band and drop it in there (so "now" sits at its
        // true time inside the block, not after it); otherwise it's placed
        // between tasks (below).
        const wantNow = isToday && !hasCurrent
        const nowState = { done: false }
        // The time span of each collapsed routine, so the summary row advances
        // the cursor over its whole window (and a gap can open before/after it).
        const routineSpans = {}
        renderTasks.forEach(t => {
          if (t.routine && routineIds.has(t.routine) && t._mins != null) {
            const e = (t._time && t._dur) ? hhmmToMins(t._time)+t._dur : t._mins
            const s = routineSpans[t.routine] || { start: Infinity, end: -Infinity }
            routineSpans[t.routine] = { start: Math.min(s.start, t._mins), end: Math.max(s.end, e) }
          }
        })
        // A single moving "cursor" tracks where on the clock the last emitted row
        // ended, so a gap opens for ANY unscheduled stretch — between two tasks,
        // between a routine and a block, or after a block before the next thing —
        // not just between adjacent tasks. A gap that sits wholly inside a block
        // carries that block's film (and its parents', when nested); boundary
        // gaps between regions stay plain.
        // What a free stretch can offer: today's open to-dos that have no time
        // yet, two at most, and only while your newest mood check-in is okay.
        const gapOffers = (isToday && updateCommitment && moodOkay(wlCheckins, dateKey))
          ? anytimeTasks.filter(t => t.isCommitment && !t.block && !effectiveDone(t)).slice(0, 2) : []
        const cur = { end: null, color: null, band: null }
        const slotBeforeOverlap = (task, i) => {
          if (task._mins == null || !task._dur) return null
          const end = task._mins + task._dur
          const starts = [
            // A row flagged as starting too early still sits on top of this
            // pill, so the overlap shows (Vivian, 2026-12-14: "if it's
            // overlapping the pill above isn't showing that").
            ...renderTimed.slice(i + 1).map(t => t._mins),
            ...blockSegments.filter(sg => !emittedBlocks.has(sg.id)).map(sg => sg.start),
          ].filter(m => m != null && m >= task._mins && m < end)
          return starts.length ? Math.min(...starts) - task._mins : null
        }
        // This row starts while an earlier pill is still drawn behind it.
        const underLayerAt = (task, i) => task._mins != null && renderTimed.slice(0, i).some((t, j) =>
          slotBeforeOverlap(t, j) != null && t._mins + t._dur > task._mins)
        const maybeGap = (startMins, nextColor, upcoming = null) => {
          if (cur.end == null || startMins == null) return null
          const g = startMins - cur.end
          if (g < 5) return null
          // The room left on each side of what a task was split around isn't a break to fill.
          if (g <= 30 && fitRooms.some(x => cur.end >= x.from && startMins <= x.to)) return null
          // Capture this gap's real clock window so its "Add Task" can pre-fill a
          // task that fills the break (minus a transition on each side).
          const gapStart = cur.end, gapEnd = startMins
          const holder = blockAround(gapStart, gapEnd)
          const tint = holder ? holder.color : null
          // Where "now" sits in the break: it counts down while you're in it and
          // becomes "took a break" once it's gone by. A wholly-past day reads as
          // past; other days stay future (no live clock to count against).
          let phase = 'future', remaining = g
          // Work is running over: the planned evening hasn't started, so a
          // break in it hasn't either.
          const workEnd = openWorkEnd()
          if (workEnd != null && gapStart >= workEnd) { /* stays 'future' */ }
          else if (isToday) {
            if (now >= gapEnd) phase = 'past'
            else if (now >= gapStart) { phase = 'active'; remaining = gapEnd - now }
          } else if (isPastDay) {
            phase = 'past'
          }
          // A schedule gap is only a suggested clock window, not evidence of
          // what happened. Logging the part already gone opens the add sheet for what you
          // did; how you felt is the blob's (Vivian, 2026-12-27).
          const elapsedEnd = isPastDay ? gapEnd : isToday ? Math.min(now, gapEnd) : gapStart
          const logGap = !cur.running && elapsedEnd >= gapStart + 1 && minsToHHMM(elapsedEnd) !== minsToHHMM(gapStart)
            ? () => fillGap(gapStart, elapsedEnd)
            : null
          // While the break is live, let the upcoming task be pulled forward and
          // started now — but only a real, movable, still-open timed task.
          // While a task with no end time is running, the free time after it
          // only counts down; it offers nothing to start over it.
          const quiet = !!cur.running
          const canStart = !quiet && upcoming && upcoming._mins != null && !isFixed(upcoming) && !effectiveDone(upcoming)
          // "Now" is inside this break: draw the part already gone, then the
          // now-line, then what's left — so the line (and the blob that rides
          // it) sits 44 minutes above the next task, not three hours.
          if (phase === 'active' && wantNow && !nowState.done) {
            nowState.done = true
            const gone = now - gapStart
            return [
              <GapRow key={'gap-gone-'+gapStart} mins={g} phase="elapsed" spanMins={gone}
                prevColor={cur.color} nextColor={cur.color}
                routineTint={tint || null} routineOpacity={tint ? filmOpacity(gapStart, gapEnd, holder) : 0.5} outerTints={outerTintsOf(holder)} />,
              <NowMarker key={'now-gap-'+gapStart} now={now} bandTint={tint || null} bandOpacity={tint ? filmOpacity(gapStart, gapEnd, holder) : BLOCK_FILM_OPACITY} outerTints={outerTintsOf(holder)} />,
              <GapRow key={'gap-'+cur.end+'-'+startMins} mins={g} phase={phase} remaining={remaining} spanMins={remaining}
                prevColor={cur.color} nextColor={nextColor}
                routineTint={tint || null} routineOpacity={tint ? filmOpacity(gapStart, gapEnd, holder) : 0.5} outerTints={outerTintsOf(holder)} onAdd={()=>addInGap(gapStart, gapEnd)} onLogGap={logGap}
                offers={phase !== 'past' && !quiet ? gapOffers : []} quiet={quiet} onOffer={(t)=>updateCommitment(t.id, { time: minsToHHMM(phase === 'active' ? now : gapStart) })}
                onStartNow={canStart ? ()=>handleShiftToNow(upcoming) : null}
                startLabel={upcoming ? (upcoming.title || stripTimePrefix(upcoming.label)) : ''} />,
            ]
          }
          return <GapRow key={'gap-'+cur.end+'-'+startMins} mins={g} phase={phase} remaining={remaining}
            prevColor={cur.color} nextColor={nextColor}
            routineTint={tint || null} routineOpacity={tint ? filmOpacity(gapStart, gapEnd, holder) : 0.5} outerTints={outerTintsOf(holder)} onAdd={()=>addInGap(gapStart, gapEnd)} onLogGap={logGap}
                offers={phase !== 'past' && !quiet ? gapOffers : []} quiet={quiet} onOffer={(t)=>updateCommitment(t.id, { time: minsToHHMM(phase === 'active' ? now : gapStart) })}
            onStartNow={canStart ? ()=>handleShiftToNow(upcoming) : null}
            startLabel={upcoming ? (upcoming.title || stripTimePrefix(upcoming.label)) : ''} />
        }
        const advance = (endMins, color, band=null) => {
          if (endMins != null && (cur.end == null || endMins >= cur.end)) { cur.end = endMins; cur.color = color || cur.color; cur.running = false }
          cur.band = band
        }
        // Render one block segment, splitting it around "now" when the current
        // time lands inside it so the now-line reads at the right height. A gap
        // opens before the block if the day was idle up to its start.
        const renderSeg = (s) => {
          const b = blocks.find(x=>x.id===s.bid)
          const bandId = 'blk-'+s.bid
          const bb = (seg, controls) => <BlockBand key={'seg-'+seg.id} seg={seg}
            sleepRecord={seg.label && isSleepItem(b) ? b.sleepSaid : null}
            sleepPlanned={!b?.sleepRecorded}
            look={taskLook({ startMs: dayStartMs + seg.start * 60000, endMs: dayStartMs + seg.end * 60000 }, wlCheckins)}
            layers={null}
            onEdit={()=>openContainer(s.bid)}
            menu={containerMenu(s.bid)}
            onAdd={b ? ()=>addInBlock(b, seg.start) : undefined}
            onCollapse={controls ? ()=>toggleBlockCollapsed(s.bid, !!seg.collapsed) : undefined}
            nowAt={seg.collapsed && wantNow && now > seg.start && now < seg.end ? now : null}
            missed={!!b && !autoBlockDone(b) && saidIt(b)}
            onMissed={b ? on=>saveNotDone({ id:b.id, once:b.isCommitment, date:dateKey, title:b.label, cat:b.cat, mins:b.end - b.start, ticked:tickedByHand(blockAsTask(b)) }, on) : null}
            onToggle={b?.auto ? ()=>toggleAutoBlock(b) : (b && isWorkItem({ title: b.label }) && isToday ? ()=>finishWork(b) : null)} checked={b?.auto ? autoBlockDone(b) : (b && isWorkItem({ title: b.label }) ? (hasCompletionRecord(blockAsTask(b)) && isDoneCheck(b.id, b.isCommitment)) : false)} />
          // Gap before this segment — only for a block's true top (roundTop),
          // since head→task→tail within one block are contiguous by construction.
          const gapEl = s.roundTop ? maybeGap(s.start, s.color) : null
          const out = []
          // "Now" hasn't reached this segment yet (a block still to come, or the
          // empty rest of one starting this very minute): the line goes in front
          // of it, not after every block left in the day. Only the open stretch
          // of a block already under way carries its film.
          if (wantNow && !nowState.done && now <= s.start) {
            nowState.done = true
            const inside = now === s.start && !s.roundTop
            out.push(<NowMarker key={'now-'+s.id} now={now} bandTint={inside ? s.color : null} bandOpacity={s.opacity ?? BLOCK_FILM_OPACITY} outerTints={inside ? s.outer : null} />)
          }
          if (gapEl) out.push(gapEl)
          if (wantNow && !nowState.done && !s.collapsed && now > s.start && now < s.end) {
            nowState.done = true
            out.push(
              bb({ ...s, id:s.id+':nt', end:now, roundBottom:false }, true),
              <NowMarker key={'now-'+s.id} now={now} bandTint={s.color} bandOpacity={s.opacity ?? BLOCK_FILM_OPACITY} outerTints={s.outer} />,
              bb({ ...s, id:s.id+':nb', start:now, roundTop:false, label:null }, false),
            )
          } else {
            // Folded with "now" inside: the row itself carries the dot.
            if (wantNow && !nowState.done && s.collapsed && now > s.start && now < s.end) nowState.done = true
            out.push(bb(s, true))
          }
          advance(s.end, s.color, bandId)
          return out
        }
        // Block band segments starting before this task's time, not yet placed —
        // rendered just before it (they sit in the block's empty gaps). Strict
        // `<` so a tail segment starting exactly at a task's time (a task with no
        // duration) renders AFTER that task, not before it.
        // A segment AT the task's time still goes first when it's a zero-length
        // head opening an outer block, or belongs to a block the task isn't in
        // (an inner block's closing tail right where the next thing starts).
        const bandsBefore = (task) => {
          const tm = task._mins ?? Infinity
          const out = []
          for (const s of blockSegments) {
            if (emittedBlocks.has(s.id) || s.start > tm) continue
            if (s.start === tm && !s.lead && withinBlock(blockAt(tm), s.bid)) continue
            emittedBlocks.add(s.id)
            const els = renderSeg(s)
            // A block that hasn't started yet comes after "now". If the free
            // time before it didn't already place the now line, it goes just
            // above the block's head, not down inside it on the first task row.
            if (wantNow && !nowState.done && now < s.start) {
              nowState.done = true
              const at = els.findIndex(e => e && typeof e.key === 'string' && e.key.startsWith('seg-'))
              els.splice(at < 0 ? 0 : at, 0, <NowMarker key={'now-pre-'+s.id} now={now} />)
            }
            out.push(...els)
          }
          return out
        }
        return (
        <div style={{paddingBottom:8}}>
          {renderTimed.map((task,i)=>{
            const before = bandsBefore(task)   // any empty time-block bands due before this row
            // Finished routine tasks collapse into a single summary row unless
            // their routine has been expanded. The first one emits the row (or
            // the expanded header); the rest are hidden while collapsed.
            const isDoneRoutine = task.routine && routineIds.has(task.routine) && task._status==='past' && !(task.openEndedTimer && task.openEndedTimer.endAt == null)
            if (isDoneRoutine) {
              const r = routines.find(x=>x.id===task.routine)
              const isExp = !!expandedRoutines[task.routine]
              const firstOfRoutine = !emittedCollapse[task.routine]
              const span = routineSpans[task.routine]
              // A gap opens before the routine if the day was idle up to it.
              const rtGap = firstOfRoutine && span ? maybeGap(span.start, r?.tint || null) : null
              const header = firstOfRoutine
                ? (emittedCollapse[task.routine] = true, emittedRoutineHeads.add(task.routine),
                   <RoutineCollapseRow key={'rc-'+task.routine} routine={r} count={doneRoutineCounts[task.routine]} expanded={isExp}
                     onEdit={()=>openRoutineTask(task.routine)} menu={routineMenu(task.routine)}
                     onToggle={()=>setExpandedRoutines(p=>({...p,[task.routine]:!p[task.routine]}))} />)
                : null
              if (!isExp) {
                // Collapsed: advance the cursor over the whole routine window once.
                if (firstOfRoutine && span) advance(span.end, r?.tint || null, 'rt-'+task.routine)
                return [...before, rtGap, header]
              }
              // Expanded: advance per task; only the first shows the leading gap.
              const tEnd = (task._time && task._dur) ? hhmmToMins(task._time)+task._dur : task._mins
              advance(tEnd, r?.tint || null, 'rt-'+task.routine)
              const historyBand = blockAt(task._mins)
              return [...before, rtGap, (
                <div key={task._key||task.id} data-task-row={task.id} data-name={task.title || stripTimePrefix(task.label)} data-start-mins={task._mins ?? ''} className={spotlight===task.id ? 'task-spotlight' : undefined}>
                  {header}
                  <TimelineBlock on={step => onSpot(task.id, step)}
                    task={task} categories={categories} status={task._status} now={now}
                    stepMins={stepMinsFor(task)} plannedMins={plannedMinutesFor(task)} onPlanMinutes={(sid, minutes)=>setPlannedMinutes(task,sid,minutes)} doneStepMs={doneStepMsFor(task)} focusChecklist={task.subtasks?.length ? task.subtasks : insideSteps(task)} nowStep={nowStepFor(task)} subStepsMap={subStepsOf(task)} onSubStep={(sid, cid, next) => { markManualCheck(task, subKey(sid, cid)); setSubStep(task, sid, cid, next) }} onRemoveNested={(sid, cid)=>removeNestedStep(task,sid,cid)} onRenameStep={(sid, text)=>renameStep(task,sid,text)} onRenameNested={(sid, cid, text)=>renameNestedStep(task,sid,cid,text)} onRemoveStep={canRemoveStep(task) ? (sid, scope)=>removeStep(task,sid,scope) : null} onOwnStep={(sid, cid, scope)=>makeOwnStep(task,sid,cid,scope)} onAddNested={(sid, text, scope) => addNestedStep(task, sid, text, scope)} asksDays={repeats(task)} splitOffer={toSplit?.task.id === task.id ? toSplit : null} onSplit={splitStep} onKeepTogether={keepStepWhole}
                    routineTint={historyBand?.color || r?.tint || null} filmTop filmBottom
                    outerTints={outerTintsOf(historyBand)}
                    tintOpacity={historyBand ? filmOpacity(task._mins, tEnd, historyBand) : .5}
                    shownMins={slotBeforeOverlap(task,i)} underLayer={underLayerAt(task,i)}
                    isDone dateKey={dateKey} onMissed={canMarkNotDone(task) ? on => markNotDone(task, on) : null} marks={marksOf(task)}
                    onToggle={next=>syncToggle(task.id,task.label,task.tag,task.isCommitment?null:dateKey, typeof next === 'boolean' ? next : !effectiveDone(task))}
                    onOpen={()=>openTask(task)}
                    onShiftToNow={()=>handleShiftToNow(task)} onFocus={()=>openFocus(task)}
                    onToggleSub={sid=>{ markManualCheck(task, sid); toggleSubtask(task, sid) }} />
                </div>
              )]
            }
            // Free-time gap between the previous task's end and this one's start.
            const prev = renderTimed[i-1]
            const next = renderTimed[i+1]
            const colorOf = t => t && (t.color || (categories||[]).find(x=>x.id===t.tag)?.color || TAG_COLORS[t.tag] || null)
            // A task's "band" is its containing time block (label + film), else
            // its routine group. Consecutive tasks in the SAME band read as one
            // continuous wash; the band label shows once at its top.
            const myBand = bandOf(task), prevBand = bandOf(prev), nextBand = bandOf(next)
            const myTint = myBand?.tint || null
            // A neighbour inside a block nested in mine still sits on my film,
            // so the wash runs on past it instead of closing and reopening.
            const sameBand = (other) => !!(myBand && other && (other.id === myBand.id ||
              (myBand.block && other.block && withinBlock(other.block, myBand.block.id))))
            const prevSameRoutine = sameBand(prevBand)
            const nextSameRoutine = sameBand(nextBand)
            const myOuter = outerTintsOf(myBand?.block)
            // Join the task film to a block's head/tail segments: the first task
            // in a block that has a head segment drops its rounded top (and its
            // label, which the segment shows); the last drops its rounded bottom.
            const inBlockId = myBand?.id?.startsWith('blk-') ? myBand.id.slice(4) : null
            const inBlockBand = inBlockId ? blocks.find(b=>b.id===inBlockId) : null
            const isFirstInBand = !!myBand && !prevSameRoutine
            const isLastInBand  = !!myBand && !nextSameRoutine
            const joinHead = !!(inBlockId && isFirstInBand && blockHeadIds.has(inBlockId))
            const joinTail = !!(inBlockId && isLastInBand  && blockTailIds.has(inBlockId))
            // A routine gets a header of its own above its first task on the
            // day — the routine's name plus the ⋯ that clears, edits or deletes
            // it. Emitted for the first task filed under it whether or not the
            // band belongs to a containing time block; when the routine IS the
            // band it also carries the film's rounded top, so the task below
            // joins it flush.
            const myRoutineId = (task.routine && routineIds.has(task.routine)) ? task.routine : null
            const routineBand = (myRoutineId && !emittedRoutineHeads.has(myRoutineId)) ? routineById(myRoutineId) : null
            if (routineBand) emittedRoutineHeads.add(myRoutineId)
            const routineIsBand = !!(routineBand && myBand?.id === 'rt-' + myRoutineId)
            const routineHead = routineBand ? (
              <RoutineBandHead routine={routineBand} film={routineIsBand}
                onEdit={()=>openRoutineTask(myRoutineId)}
                menu={routineMenu(myRoutineId)} />
            ) : null
            // Free time before this task, measured from wherever the day last
            // ended (a task, a routine, or a block) — tinted with the block's
            // film only when the gap sits inside that same block.
            const gapEl = maybeGap(task._mins, colorOf(task), task)
            const tEnd = (task._time && task._dur) ? (hhmmToMins(task._time)+task._dur) : task._mins
            const running = runningOpen(task)
            advance(running ? Math.max(tEnd, now) : tEnd, colorOf(task), myBand?.id || null)
            cur.running = running
            const shownMins = slotBeforeOverlap(task,i)
            // Only drop the between-tasks now-line if a band split didn't already
            // place it (that happens when "now" falls inside a block's gap).
            const emitNow = wantNow && !nowState.done && i===nowInsertIdx
            if (emitNow) nowState.done = true
            // This task starts before another ends: say so, with the fix.
            const clashInfo = clashes.get(rowKey(task))
            const clashKeptHere = !!clashInfo && isClashKept(rowKey(task))
            const clashLive = !!clashInfo && !rowIsHistorical(task)
            // The wake-up carries the morning's flag; while it shows, the
            // tasks in that morning don't add flags of their own.
            const placeFlag = placeFlagFor(rowKey(task))
            const placeLive = !!placeFlag && !effectiveDone(task) && !isPastDay && !(isToday && task._mins + task._dur <= now)
            const clashProp = (morningFlag && rowKey(task) === morningFlag.selfId) ? morningFlag
              : (morningChain.has(rowKey(task)) && !clashKeptHere) ? null
              : (placeFlag && (placeFlag.kept || placeLive)) ? placeFlag
              : (clashInfo && (clashKeptHere || clashLive)) ? {
              selfId: rowKey(task),
              withTitle: clashItems.find(x => x.id === clashInfo.withId)?.title || 'the task before it',
              until: clashInfo.until,
              kept: clashKeptHere,
              moves: clashKeptHere ? [] : (clashPlanFor(rowKey(task)) || []),
              note: noMoveNote(rowKey(task), clashInfo.withId),
              onFix: (moves, scope) => applyClashFix(moves, scope),
              onKeep: () => keepClash(rowKey(task), true),
              onUnkeep: () => keepClash(rowKey(task), false),
            } : null
            return [...before, (
              <div key={task._key||task.id} data-task-row={task.id} data-name={task.title || stripTimePrefix(task.label)} data-start-mins={task._mins ?? ''} data-in-block={inBlockId || ''} className={spotlight===task.id ? 'task-spotlight' : undefined}>
                {emitNow&&<NowMarker now={now} bandTint={(myBand && (joinHead || prevSameRoutine)) ? myTint : null} bandOpacity={inBlockId ? filmOpacity(task._mins, tEnd, blockById(inBlockId)) : 0.5} outerTints={myOuter}/>}
                {gapEl}
                {routineHead}
                <div className={componentTargets?.has(task.id) ? 'component-target' : undefined}>
                {componentTargets?.has(task.id) && <button type="button" className="component-hit component-pulse" aria-label={`Add ${task.title || stripTimePrefix(task.label)}`} onClick={()=>chooseComponent(task.id)} />}
                <TimelineBlock on={step => onSpot(task.id, step)}
                  companions={companionsOf.get(task.id) || []} onCompanion={c => onSpot(c.id)}
                  onOpenCompanion={(c, openTime) => openTask(c, openTime)}
                  onToggleCompanion={(c, next) => syncToggle(c.id, c.label, c.tag, c.isCommitment ? null : dateKey, next)}
                  companionMissed={(c) => markedNotDone(c) || heldMissed(task, c)} companionHeld={(c) => !saidIt(c)} onMissedCompanion={markNotDone}
                  companionDone={(c) => { if (effectiveDone(c)) return true; const hid = outingHost.get(c.id) || duringHost.get(c.id) || riderHost.get(c.id); const host = hid === task.id ? task : (companionsOf.get(task.id) || []).find(x => x.id === hid); return !!host && effectiveDone(host) }}
                  look={task._mins != null ? taskLook({ startMs: dayStartMs + task._mins * 60000, endMs: dayStartMs + (task._mins + (task._dur || 0)) * 60000 }, wlCheckins) : null}
                  layers={null}
                  sameTimeAs={null}
                  clash={clashProp}
                  shownMins={shownMins} underLayer={underLayerAt(task,i)}
                  onEndOpenTimer={() => requestEndTimer(task)}
                  openTimerBusy={timerBusy[task.id]}
                  onDragTo={partPositions[task.id] || (task.openEndedTimer && task.openEndedTimer.endAt == null && task.openEndedTimer.startAt <= Date.now()) ? null : (mins) => dragMoveTo(task, mins)}
                  stepMins={stepMinsFor(task)} plannedMins={plannedMinutesFor(task)} onPlanMinutes={(sid, minutes)=>setPlannedMinutes(task,sid,minutes)} doneStepMs={doneStepMsFor(task)} focusChecklist={task.subtasks?.length ? task.subtasks : insideSteps(task)} nowStep={nowStepFor(task)} subStepsMap={subStepsOf(task)} onSubStep={(sid, cid, next) => { markManualCheck(task, subKey(sid, cid)); setSubStep(task, sid, cid, next) }} onRemoveNested={(sid, cid)=>removeNestedStep(task,sid,cid)} onRenameStep={(sid, text)=>renameStep(task,sid,text)} onRenameNested={(sid, cid, text)=>renameNestedStep(task,sid,cid,text)} onRemoveStep={canRemoveStep(task) ? (sid, scope)=>removeStep(task,sid,scope) : null} onOwnStep={(sid, cid, scope)=>makeOwnStep(task,sid,cid,scope)} onAddNested={(sid, text, scope) => addNestedStep(task, sid, text, scope)} asksDays={repeats(task)} splitOffer={toSplit?.task.id === task.id ? toSplit : null} onSplit={splitStep} onKeepTogether={keepStepWhole}
                  task={task} categories={categories} status={task._status} now={nowHere ?? now}
                  routineTint={myTint} tintOpacity={inBlockId ? filmOpacity(task._mins, tEnd, blockById(inBlockId)) : 0.5} outerTints={myOuter}
                  filmTop={!prevSameRoutine && !joinHead && !routineIsBand} filmBottom={!nextSameRoutine && !joinTail}
                  bandLabel={(isFirstInBand && !joinHead) ? (myBand?.label || null) : null}
                  bandWindow={(isFirstInBand && !joinHead && myBand?.label && myBand.block?.start != null) ? rangeLabel(myBand.block.start, myBand.block.ownEnd ?? myBand.block.end) : null}
                  onBandLabel={inBlockId ? () => openContainer(inBlockId) : null}
                  bandMenu={inBlockId ? containerMenu(inBlockId) : []}
                  onBandCollapse={(inBlockId && isFirstInBand && !joinHead) ? () => toggleBlockCollapsed(inBlockId, false) : null}
                  prevColor={colorOf(prev)} nextColor={colorOf(next)}
                  isDone={task._status==='past'}
                  notDone={notDoneOf(task)} held={!saidIt(task)} onMissed={canMarkNotDone(task) ? on => markNotDone(task, on) : null} marks={marksOf(task)}
                  elapsed={nowHere != null && task._mins!==null && task._mins<=nowHere}
                  dateKey={dateKey}
                  pauseData={focusPauses[`${dateKey}:${task.id}`] || null} focusRun={focusRuns[`${dateKey}:${task.id}`] || null}
                  offerStartNow={!!nextUpcomingRow && (task._key||task.id)===(nextUpcomingRow._key||nextUpcomingRow.id)}
                  showNow={nowTaskKey!=null && (task._key||task.id)===nowTaskKey}
                  usualMins={task.subCount>0 ? usualTotalMins(stepTimes.runs, task.id, task.subtasks) : null}
                  onUseDuration={(mins)=>applyStepDuration(task, mins)}
                  onToggle={next=>{ const done = typeof next === 'boolean' ? next : !effectiveDone(task); if (done && focusPauses[pauseKeyFor(task)]?.startedAt != null) finishStarted(task); else syncToggle(task.id,task.label,task.tag,task.isCommitment?null:dateKey, done) }}
                  onOpen={()=>openTask(task)}
                  onShiftToNow={()=>handleShiftToNow(task)}
                  onFocus={()=>openFocus(task)}
                  onToggleSub={sid=>{ markManualCheck(task, sid); toggleSubtask(task, sid) }}
                />
                </div>
              </div>
            )]
          })}
          {/* Block segments after the last task (or the whole day if task-less). */}
          {blockSegments.filter(s=>!emittedBlocks.has(s.id)).flatMap(s=>{ emittedBlocks.add(s.id); return renderSeg(s) })}
          {wantNow && !nowState.done && <NowMarker now={now}/>}
        </div>
        )
        })()
      )}

      </div>{/* /today-split-main */}
      </div>{/* /today-split */}

      {/* The song playing now (or just played), to rate and say how it felt. */}
      <NowPlaying song={nowSong} feels={songFeels} onRate={rateSong} />

      {componentMode && !composeHost && <button className="component-pick-notice" onClick={endComponentPick}>This task is no longer on this day. Back to task</button>}
      {componentMode === 'day' && composeHost && <div className="component-pick-notice" data-testid="component-day-picker">
        <span role="status">{componentTargets && !componentTargets.size ? 'Nothing to add here' : 'Tap a task'}</span>
        <button type="button" data-testid="saved-open" disabled={componentSaving} onClick={() => { setComponentMode('saved'); setSavedOpen(true) }}>Saved tasks</button>
        <button type="button" className="pick-close" aria-label="Back to task" disabled={componentSaving} onClick={endComponentPick}>×</button>
      </div>}
      {/* FAB — position lives in CSS (.today-fab) so it can lift above the
          mobile bottom bar; inline styles would otherwise override it. */}
      <button onClick={()=>setAddingTask(true)} className="today-fab"
        style={{position:'fixed',width:52,height:52,borderRadius:'50%',border:'none',
          background:'var(--glimmer, var(--teal))',color:'var(--on-accent)',fontSize:24,cursor:'pointer',
          boxShadow:'0 4px 20px rgba(0,0,0,.25)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:100}}>
        +
      </button>
      {/* One "more" button above the +. Only the thought journal and the assistant
          are in it (Vivian, 2026-12-25). Saved and Inbox tasks are in the + sheet,
          and food is the blob's. It carries the assistant's badge while folded. */}
      {fabOpen && <div onClick={()=>setFabOpen(false)} style={{ position:'fixed', inset:0, zIndex:99 }} />}
      <div className={`today-fab-menu${fabOpen ? ' open' : ''}`}>
        <button onClick={()=>setFabOpen(v=>!v)} className={`today-fab-more${!fabOpen && workingCount(queueItems) ? ' working' : ''}`}
          title="More" aria-label={fabOpen ? 'Close' : 'More Timeline actions'} aria-expanded={fabOpen} data-testid="fab-more">
          <span style={{ display:'block', transform: fabOpen ? 'rotate(45deg)' : 'none', transition:'transform .15s', fontSize:20, lineHeight:1 }}>{fabOpen ? '+' : '⋯'}</span>
          {!fabOpen && aiScheduleAvailable && readyCount(queueItems) > 0 && (
            <span data-testid="assistant-badge" className={unseenCount(queueItems) ? 'aq-badge new' : 'aq-badge'}>{readyCount(queueItems)}</span>
          )}
        </button>
        {fabOpen && (<>
          <button onClick={()=>{ setFabOpen(false); setJournalOpen(true) }} className="today-fab-item" title="Thought journal" aria-label="Thought journal"
            style={{ background:'linear-gradient(135deg,#F3D9A4,#E9C7D6)' }}><InlineIcon id="thought" size={18} />Thought journal</button>
          <button onClick={()=>{ setFabOpen(false); setAiToast(null); setPasterOpen(readyCount(queueItems) ? 'queue' : 'new') }} className="today-fab-item"
            title="AI assistant — type it or add a photo" aria-label={`AI assistant${readyCount(queueItems) ? ` — ${readyCount(queueItems)} ready to review` : ''}`}
            style={{ background:'linear-gradient(135deg,#7BBFD4,#C8BFDF)' }}><InlineIcon id="sparkles" size={18} />Assistant{readyCount(queueItems) > 0 ? ` (${readyCount(queueItems)})` : ''}</button>
        </>)}
        {/* Last, so it is on top of whatever the stack holds. */}
        <ScrollJump menuOpen={fabOpen} toNow={jumpToNow} nowSpot={nowSpot} />
      </div>
      {componentMode === 'create' && composeHost && <AddItemModal openTime componentOnly title="New component"
        presetDate={dateKey} lockDate presetText={componentPreset?.template.text || ''}
        presetDescription={componentPreset?.template.description || ''}
        presetIcon={componentPreset?.template.icon || null} presetColor={componentPreset?.template.color || null}
        presetCats={componentPreset?.template.cats || (componentPreset?.template.cat ? [componentPreset.template.cat] : null)}
        presetSubtasks={componentPreset?.template.subtasks || null} categories={categories} labelModel={labelModel}
        onClose={endComponentPick}
        onSave={async draft => {
          if (!draft.durationMins || draft.block || isFixed(draft) || draft.person || draft.location || draft.openEndedTimer || draft.time)
            return false
          const result = await changeComponents(componentIds, { id:componentPreset?.id || draft.id, title:draft.text, dur:draft.durationMins, baseTime:null, template:draft })
          return !result || !!result.showDay
        }} />}
      {savedOpen && componentMode === 'saved' && <SavedTasks templates={chooseSavedParts.map(p=>p.template)} onChooseComponent={selectSavedComponent}
        onClose={()=>{setSavedOpen(false); setComponentMode('day')}} onAdd={addTaskTemplate} categories={categories} />}
      {journalOpen && <Journal onClose={()=>setJournalOpen(false)} />}
      {aiToast && (
        <div className="aq-toast" role="status">
          <span><InlineIcon id="sparkles" /> {aiToast.count ? `${aiToast.count} suggestion${aiToast.count > 1 ? 's' : ''}` : 'Suggestions'} ready for “{aiToast.label}”</span>
          <button onClick={()=>{ setAiToast(null); setPasterOpen('queue') }}>Review</button>
          <button aria-label="Dismiss" onClick={()=>setAiToast(null)}>✕</button>
        </div>
      )}

      {doingSheet}
      {/* Under the chooser it can't be reached, by finger or by keyboard. */}
      {focusTask&&<div style={{ display:'contents' }} inert={shiftPlan ? '' : undefined}><FocusMode
        preview={!isRunning(focusLive) && !effectiveDone(focusLive)}
        startedAt={focusPauses[pauseKeyFor(focusTask)]?.startedAt || null}
        timerFrom={runningOpen(focusLive) ? focusLive.openEndedTimer.startAt : null}
        onStart={()=>handleShiftToNow(focusLive)}
        title={focusTask.title || stripTimePrefix(focusTask.label)}
        icon={focusTask.icon || (categories||[]).find(x=>x.id===focusTask.tag)?.icon || ''}
        color={focusTask.color || (categories||[]).find(x=>x.id===focusTask.tag)?.color || TAG_COLORS[focusTask.tag] || 'var(--teal)'}
        time={wallClock((focusLive || focusTask)._time)}
        durationMins={(focusLive || focusTask)._dur}
        pauses={(focusPauses[pauseKeyFor(focusTask)]||{}).pauses || []}
        pausedAt={(focusPauses[pauseKeyFor(focusTask)]||{}).pausedAt || null}
        steps={(focusLive?.subtasks || []).length ? focusLive.subtasks : (focusLive ? insideSteps(focusLive) : [])}
        subSteps={focusLive ? subStepsOf(focusLive) : {}}
        runs={stepTimes.runs}
        plannedMins={plannedMinutesFor(focusLive || focusTask)}
        recordedMsByStep={doneStepMsFor(focusLive || focusTask)}
        taskKey={focusTask.id} markAt={(path, done, stepDone)=>markAt(focusLive || focusTask, path, done, stepDone)}
        onMissed={canMarkNotDone(focusLive || focusTask) ? ()=>{ markNotDone(focusLive || focusTask); closeFocus(focusTask) } : null}
        sessionKey={pauseKeyFor(focusTask)} pushUndo={pushUndo}
        onStepDone={(sid)=>{ const t = focusLive || focusTask; if (String(sid).startsWith('in:')) { tickInside(t, sid); return } const sub = (t.subtasks||[]).find(x=>x.id===sid); if (sub && !sub.done) toggleSubtask(t, sid) }}
        onStepUndo={(sid)=>{ const t = focusLive || focusTask; if (String(sid).startsWith('in:')) { untickInside(t, sid); return } const sub = (t.subtasks||[]).find(x=>x.id===sid); if (sub && sub.done) toggleSubtask(t, sid) }}
        onSubDone={(sid, cid)=>setSubStep(focusLive || focusTask, sid, cid, true)}
        onSubUndo={(sid, cid)=>setSubStep(focusLive || focusTask, sid, cid, false)}
        onRun={(run)=>{ saveStepTimes(p=>({ ...p, runs: addRun(p.runs, { ...run, day: dateKey }) })); if (!run.parent) keepStudyTime(focusLive || focusTask, run) }}
        onOrder={orderOf(focusLive || focusTask)}
        onAddSub={(sid, text, scope)=>addNestedStep(focusLive || focusTask, sid, text, scope)}
        onAddStep={(focusLive || focusTask).subtasks?.length ? (sid, text, scope)=>addNextStep(focusLive || focusTask, sid, text, scope) : null} addStepAsks={repeats(focusLive || focusTask)} repeating={repeats(focusLive || focusTask)} stillOn={()=>stillOn(focusLive || focusTask, dateKey, (focusLive || focusTask).subtasks)} taskDone={effectiveDone(focusLive || focusTask)}
        shelf={shelfFor(focusLive || focusTask)}
        onRemoveSub={(sid, cid)=>removeNestedStep(focusLive || focusTask, sid, cid)}
        onRemoveStep={canRemoveStep(focusLive || focusTask) ? (sid, scope)=>removeStep(focusLive || focusTask, sid, scope) : null}
        onOwnStep={(sid, cid, scope)=>makeOwnStep(focusLive || focusTask, sid, cid, scope)}
        onRename={(sid, text)=>renameStep(focusLive || focusTask, sid, text)} onRenameSub={(sid, cid, text)=>renameNestedStep(focusLive || focusTask, sid, cid, text)}
        onPlanMinutes={(sid, minutes)=>setPlannedMinutes(focusLive || focusTask, sid, minutes)}
        onDone={(count)=>{ if (runningOpen(focusLive)) { endTimerInFocus(focusLive, count); return } const t = focusLive || focusTask; if(!tickedByHand(t)) finishStarted(t, finishedNote(t, count), { keepSteps: true }); closeFocus(t, { ended:true }) }}
        onPause={()=>pauseFocus(focusTask)}
        onResume={()=>resumeFocus(focusTask)}
        endNowTrims={!!((focusLive || focusTask).isCommitment && (focusLive || focusTask)._dur && !partPositions[(focusLive || focusTask).id])}
        onEndNow={({elapsedMins, count})=>runningOpen(focusLive) ? endTimerInFocus(focusLive, count) : handleEndNow(focusLive || focusTask, elapsedMins, count)}
        onClose={()=>closeFocus(focusTask)} /></div>}
      {shiftPlan&&<ShiftChooser plan={shiftPlan} routines={routines}
        onApply={(ids)=>{
          const apply = () => {
            if (shiftPlan.mode !== 'delta') { applyShift(shiftPlan.pivot, ids, { strictSelection:true }); return }
            const { pivot, delta, targets, pivotTo } = shiftPlan
            const selected = pivotTo != null ? [pivot.id, ...ids] : ids
            const moves = pivotTo != null ? { ...targets, [pivot.id]:pivotTo } : targets
            applyTimeShift(pivot, delta, selected, moves, { strictSelection:true, manual:!!shiftPlan.manual })
          }
          if (shiftPlan.starts) { heldTap(); beginTask(shiftPlan.starts, apply) } else apply()
          setShiftPlan(null)
        }}
        onCancel={()=>setShiftPlan(null)}/>}
      {shiftResult&&<ShiftToast result={shiftResult} onClose={()=>setShiftResult(null)}/>}
      {importRow&&<AddItemModal
        presetDate={dateKey}
        presetText={importRow.span?.label || 'Busy'}
        presetTime={importRow.timeHHMM || ''}
        presetDur={importRow.dur || null}
        presetDescription={importRow.span?.calendarName ? `From ${importRow.span.calendarName}` : 'From a subscribed calendar'}
        categories={categories} routines={routines} templates={taskTemplates} labelModel={labelModel}
        onSave={handleAdoptEdited} onSaveRecurring={addRecurringTask} onClose={()=>setImportRow(null)}
        title="Add to my schedule"/>}
      {addingTask&&<AddItemModal startSaved={!!addPreset?.saved} savedList={{ onAddInbox:saveNew, onAdd:addTaskTemplate, onUpdate:updateTaskTemplate,
        unscheduled: isToday ? anytimeTasks.filter(t => t.isCommitment && !effectiveDone(t)) : [],
        afterWork: isToday ? parkedToday.filter(c => !c.done) : [],
        onOpenExisting: task => {
          if (!(commitments || []).some(c => c.id === task.id)) return false
          openTask({ ...task, isCommitment: true })
          return true
        },
        onInboxSaved: draft => revealSavedDate(draft.date, draft.id) }} onSaveNested={draft=>saveEditorNested({ id:draft.id },draft.day,draft)} presetDate={addPreset?.saved ? today : dateKey} presetTime={addPreset?.time||''} presetDur={addPreset?.dur||null} presetCat={addPreset?.cat||''} categories={categories} routines={routines} templates={taskTemplates} onDeleteTemplate={deleteTaskTemplate} labelModel={labelModel} onSave={handleAdd} onSaveRecurring={addRecurringTask} clashCheck={clashNoteFor} onClose={()=>{ setAddingTask(false); setAddPreset(null) }} title="Add to Today"/>}
      {/* AI assistant: command → plan → confirm → apply. */}
      {pasterOpen&&<AiAssistant categories={categories} tasks={assistantTasks} initialView={pasterOpen}
        busyForDay={date => {
          const d = new Date(date + 'T00:00:00')
          const next = new Date(d); next.setDate(next.getDate() + 1)
          const prev = new Date(d); prev.setDate(prev.getDate() - 1)
          const localDay = day => [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-')
          const rows = [localDay(prev), date].flatMap(day =>
            (scheduledOn?.(day) || []).filter(t => !t.removed && !t.cut && !t.canceled && !t.deferred))
          const at = time => {
            const [h, m] = String(time).split(':').map(Number)
            const edge = new Date(d)
            return edge.setHours(h, m, 0, 0)
          }
          const calendarRows = (events || []).map(e => ({ ...e, startDate:e.startDate || e.date, endDate:e.endDate || e.startDate || e.date }))
          for (const e of importedOn(calendarRows, date)) {
            const startMs = e.allDay || date > e.startDate || !e.startTime ? +d : at(e.startTime)
            const endMs = e.allDay || date < e.endDate || !e.endTime ? +next : at(e.endTime)
            rows.push({ startMs, endMs, title:e.title || e.label || 'Calendar event' })
          }
          return rows
        }}
        onView={v=>setPasterOpen(v)}
        onApply={applyAssistantActions} onClose={()=>setPasterOpen(false)} />}
      {editing&&<AddItemModal key={editing.id} existing={editing} openTime={editTimeOpen} hidden={!!componentMode} components={routineComponents} protectLayout={!!savedHosts[editing.id]} saveBusy={componentSaving}
        nestedSteps={editorNested(editing,editing.date || dateKey)}
        onToggleNested={(sid, cid, next)=>toggleEditorNested(editing, editing.date || dateKey, sid, cid, next)}
        onRemoveNested={(sid, cid)=>removeNestedStep(editing, sid, cid, editing.date || dateKey)}
        onSaveNested={draft=>saveEditorNested(editing,editing.date || dateKey,draft)} categories={categories} routines={routines} clashCheck={clashNoteFor} onSave={handleSaveEdit}
        onSaveRecurring={addRecurringTask}
        onMoveToInbox={(()=>{ const r = sheetRow(editing.id, editing.date); return r?.isCommitment && r._status !== 'past' && !partPositions[r.id] ? () => moveToInboxTasks(r) : null })()}
        onDeleteWhy={sheetRow(editing.id, editing.date) ? (reason => handleDelete(sheetRow(editing.id, editing.date), reason)) : null}
        onDelete={isLocalTask(editing.id) ? (() => handleDelete({ id: editing.id })) : savedHosts[editing.id] ? null : c=>{ if (!deleteCommitment) return; if (c.date === dateKey) removeAndClose(c.id, ()=>deleteCommitment(c.id)); else deleteCommitment(c.id) }}
        onDuplicate={c=>addCommitment&&addCommitment({ ...c, id:'c-'+Date.now(), text:(c.text||'')+' (copy)', done:false, createdAt:new Date().toISOString() })}
        onMoveToThoughts={savedHosts[editing.id] || isLocalTask(editing.id) ? null : c=>moveCommitmentToThoughts&&moveCommitmentToThoughts(c)}
        onSaveToSaved={addTaskTemplate ? (c=>saveTaskToSaved(taskTemplates, addTaskTemplate, c)) : null}
        onMarkDone={!editing.date && !editing.done ? (() => inboxActions().done?.(editing)) : null}
        onFocus={focusableNow(editing.id) ? ()=>setFocusNext(editing.id) : null}
        onNotDone={notDoneRowFor(editing.id, editing.date) ? (()=>{ const r = notDoneRowFor(editing.id, editing.date); markNotDone(r, !saidIt(r)) }) : null}
        notDoneOn={saidIt(notDoneRowFor(editing.id, editing.date))} stepMarks={sheetMarks(editing, editing.date)}
        onClose={()=>{ if (componentPending.current) return; endComponentPick(); setEditing(null);setEditTimeOpen(false) }} title="Edit task"/>}
      {editingRec&&<AddItemModal key={editingRec.id + ':' + editingRecDate} existingRecurring={editingRec} openTime={editTimeOpen} hidden={!!componentMode} components={routineComponents} protectLayout={!!savedHosts[editingRec.id] || !!containerRecipes?.[editingRec.id]} saveBusy={componentSaving}
        nestedSteps={editorNested(editingRec,editingRecDate || dateKey,true)}
        onToggleNested={(sid, cid, next)=>toggleEditorNested(editingRec, editingRecDate || dateKey, sid, cid, next)}
        onRemoveNested={(sid, cid)=>removeNestedStep(editingRec, sid, cid, editingRecDate || dateKey)}
        onSaveNested={draft=>saveEditorNested(editingRec,editingRecDate || dateKey,draft)} categories={categories} routines={routines} clashCheck={clashNoteFor}
        onSaveToSaved={addTaskTemplate ? (r=>saveTaskToSaved(taskTemplates, addTaskTemplate, r)) : null}
        onNotDone={notDoneRowFor(editingRec.id, editingRecDate || dateKey) ? (()=>{ const r = notDoneRowFor(editingRec.id, editingRecDate || dateKey); markNotDone(r, !saidIt(r)) }) : null}
        notDoneOn={saidIt(notDoneRowFor(editingRec.id, editingRecDate || dateKey))} stepMarks={sheetMarks(editingRec, editingRecDate || dateKey)} stepTicks={sheetTicks(editingRec, editingRecDate || dateKey)}
        onDeleteWhy={sheetRow(editingRec.id, editingRecDate || dateKey) ? (reason => handleDelete(sheetRow(editingRec.id, editingRecDate || dateKey), reason)) : null}
        occurrenceDate={editingRecDate}
        onSaveOccurrence={async (origDate, occ, reminderMins, { labelGuessed } = {})=>{
          const pivotId = editingRec.id
          const newMins = occ.time ? hhmmToMins(occ.time) : null
          const shown = moved[pivotId] != null ? moved[pivotId] % 1440 : null
          // Time-only change that stays on the same day → just move it for today
          // and keep it in its series (so it still repeats and keeps its
          // can be deleted for one day or for all), instead of detaching it into a one-off.
          // A day change (occ.date !== origDate) always detaches so it can land
          // on the new day and vacate the old one.
          if (occ.date === origDate && origDate === dateKey && newMins !== null && occurrenceOnlyMovedTime(editingRec, occ, reminderMins, { labelGuessed })) {
            if (shown === newMins) { setEditingRec(null); setEditingRecDate(null); return pivotId }   // saved as it was
            // A dose you said when you took: a new time here is when you took it.
            if (tookAt[pivotId] != null) {
              const was = lifelogSnapshot().dayNotes?.[noteKey(dateKey, pivotId)]?.takenAt
              const put = (at) => setDayNote(dateKey, pivotId, { takenAt: at }, { title: stripTimePrefix(editingRec.label || '') })
              try { await put(new Date(Math.min(Date.now(), dayStartMs + nightMins(newMins, usualStart(pivotId)) * 60000)).toISOString()) } catch { return false }
              pushUndo?.('changed when you took it', () => { put(was).catch(() => {}) })
              setEditingRec(null); setEditingRecDate(null)
              return pivotId
            }
            moveOccurrenceForDay(pivotId, newMins)
            setEditingRec(null); setEditingRecDate(null)
            maybePromptShift(pivotId, newMins)
            return pivotId
          }
          // A real per-occurrence content edit (new title, subtasks, per-day
          // alert, moved to another day, …) detaches: hide the series on its
          // ORIGINAL date and add a one-off commitment carrying the edits, on
          // whatever day it now lands (occ.date). Other days stay as-is.
          // A one-off is on the day its clock says: past midnight, that's the next one.
          if (occ.date === origDate && origDate === dateKey && newMins !== null && nightMins(newMins, usualStart(pivotId)) >= 1440) occ = { ...occ, date: addDays(origDate, 1) }
          if (!addCommitment || (await addCommitment(occ, { inlineConflict: true, quietError: true })) === false) return false
          skipRecurringOccurrence && skipRecurringOccurrence(editingRec.id, origDate)
          if (occ.date === dateKey && occ.block) keepAfterWorkEdit(occ.id, occ.text, labelStartMins(editingRec.label), newMins)
          // The destination date's own occurrence is separate; leave it alone.
          revealSavedDate(occ.date, occ.id)
          setItemReminders(occ.id, reminderMins)
          setEditingRec(null); setEditingRecDate(null)
          if (occ.date === dateKey && origDate === dateKey) maybePromptShift(pivotId, newMins, { newId:occ.id, newDuration:occ.durationMins })
          return occ.id
        }}
        onSaveFuture={(origDate, newSeries, reminderMins)=>{
          // Split the series at this occurrence: end the old template the day
          // before, and begin the edited one from here. Past days keep the old
          // definition, so a change tonight never rewrites the showers you
          // already did.
          const tmpl=(recurringTasks||[]).find(t=>t.id===editingRec.id)
          if (tmpl && updateRecurringTask) {
            const x=new Date(origDate+'T12:00:00'); x.setDate(x.getDate()-1)
            const endDate=`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`
            updateRecurringTask(tmpl.id, { ...tmpl, endDate })
          }
          // The sheet opened on this day's own time. Left alone, it stays this day's and the series keeps its usual one.
          const shown = origDate === dateKey ? moved[editingRec.id] : undefined
          if (tmpl && shown !== undefined && labelStartMins(newSeries.label) === shown % 1440 && labelStartMins(tmpl.label) !== null) {
            newSeries = { ...newSeries, label: shiftLabelTime(newSeries.label, labelStartMins(tmpl.label)) }
            if (timeOverrides[editingRec.id] !== undefined) saveFit({ ...timeOverrides, [newSeries.id]: timeOverrides[editingRec.id] })
          }
          addRecurringTask && addRecurringTask(newSeries)
          if (reminderMins != null) setItemReminders(newSeries.id, reminderMins)
          setEditingRec(null); setEditingRecDate(null)
          if (origDate === dateKey && newSeries.startDate === dateKey) {
            const next = parseTimeMins(newSeries.label)
            if (newSeries.block) keepAfterWorkEdit(newSeries.id, newSeries.label, labelStartMins(editingRec.label), next)
            maybePromptShift(editingRec.id, next, { newId:newSeries.id, newDuration:newSeries.durationMins })
          }
        }}
        onSaveRecurring={t=>{
          const pivotId=t.id
          // The editor opened showing this day's moved time (if it had one).
          // "Apply to all events" must still change what you see today:
          //  • time edited → the new series time wins, so drop the day-only
          //    move from this day onward (it used to keep masking the edit, so
          //    the task looked like it wouldn't change);
          //  • time untouched → keep the day's move, and don't let its moved
          //    time leak into every other day of the series.
          const ov = editingRecDate === dateKey ? moved[pivotId] : undefined
          let saved = t
          if (ov !== undefined) {
            const tmpl = (recurringTasks||[]).find(x=>x.id===pivotId)
            if (labelStartMins(t.label) !== ov % 1440) clearOverrideFrom(pivotId, dateKey)
            else if (tmpl && labelStartMins(tmpl.label) !== null) saved = { ...t, label: shiftLabelTime(t.label, labelStartMins(tmpl.label)) }
          }
          updateRecurringTask&&updateRecurringTask(saved.id,saved); setEditingRec(null); setEditingRecDate(null)
          if (editingRecDate === dateKey) {
            const next = labelStartMins(t.label)
            if (t.block) keepAfterWorkEdit(pivotId, t.label, labelStartMins(editingRec.label), next)
            maybePromptShift(pivotId, next, { newDuration:t.durationMins })
          }
        }}
        onDeleteOccurrence={(savedHosts[editingRec.id] || containerRecipes?.[editingRec.id]) ? null : date=>{ const skip = ()=>skipRecurringOccurrence&&skipRecurringOccurrence(editingRec.id, date); if (date === dateKey) removeAndClose(editingRec.id, skip); else skip(); setEditingRec(null); setEditingRecDate(null) }}
        onDeleteFuture={(savedHosts[editingRec.id] || containerRecipes?.[editingRec.id]) ? null : date=>{
          let ended = false
          const end = ()=>{ ended = endSeriesFrom(editingRec.id, date) }
          if (date === dateKey) removeAndClose(editingRec.id, end); else end()
          if (ended && appendLog) appendLog({ date, dateLabel:dayLabel(date), label:`Ended recurring: ${editingRec.label || editingRec.text} — this day onward`, tag:'deleted', ts:new Date().toISOString() })
          setEditingRec(null); setEditingRecDate(null)
        }}
        onDelete={(savedHosts[editingRec.id] || containerRecipes?.[editingRec.id]) ? null : t=>{ const all = ()=>{ if (deleteRecurringTask) deleteSeries(t.id) }; if ((editingRecDate || dateKey) === dateKey) removeAndClose(t.id, all); else all(); setEditingRec(null); setEditingRecDate(null) }}
        onClose={()=>{ if (componentPending.current) return; endComponentPick(); setEditingRec(null); setEditingRecDate(null); setEditTimeOpen(false) }} title="Edit recurring task"/>}
      {editingRoutine&&<RoutineEditor routine={editingRoutine}
        startMins={routineStartOnDay(editingRoutine.id)} onMoveStart={mins=>moveRoutineStart(editingRoutine.id, mins)}
        taskCount={(recurringTasks||[]).filter(t=>t.routine===editingRoutine.id).length
                 + (commitments||[]).filter(c=>c.routine===editingRoutine.id).length}
        onSave={changes=>updateRoutine&&updateRoutine(editingRoutine.id, changes)}
        onDelete={deleteRoutine ? ()=>deleteRoutine(editingRoutine.id) : null}
        onClose={()=>setEditingRoutine(null)} />}
    </div>
  )
}
