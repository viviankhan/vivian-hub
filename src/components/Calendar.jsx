import DateField from './DateField.jsx'
import TaskCheck, { StepBox, tapBox } from './TaskCheck.jsx'
import { stepMarks } from '../lib/stepMarks.js'
import { stepTicks, stepsWait } from '../lib/stepList.js'
import { isMedSync } from '../lib/lifelog.js'
import { useLifelogVersion } from './DayNote.jsx'
import { placedPartClock } from '../lib/containerParts.js'
import ShiftChooser from './ShiftChooser.jsx'
import { occurrenceOnlyMovedTime } from '../lib/occurrenceEdit.js'
import { manualScheduleShift } from '../lib/slideDay.js'
import { isFixed } from '../lib/fixed.js'
import { currentOpenTimer } from '../lib/openEndedTask.js'
import { useState, useEffect, useRef } from 'react'
import { Icon } from './IconPicker.jsx'
import AddItemModal from './AddItemModal.jsx'
import { setItemReminders } from '../lib/notifications.js'
import { autoBlockIds, hasOwnSteps } from '../lib/autoBlocks.js'
import { recurringOccurrencesForDate, splitTimePrefix, occKey } from '../lib/occurrences.js'
import { blockPartsSnapshot, loadBlockParts, BLOCK_PARTS_EVENT, BLOCK_PARTS_UI_ENABLED, dayParts } from '../lib/blockParts.js'
import { DAY_MOVES_EVENT, pushDayMoves } from '../lib/dayMoves.js'
import { nightMins } from '../lib/dayMovesPure.js'
import { iconColorOn } from '../lib/glyphs.jsx'
import RecurringFilter from './RecurringFilter.jsx'
import { getRecurringFilter, RECURRING_FILTER_EVENT, visibleRecurring } from '../lib/viewFilter.js'
import CalendarLegend from './CalendarLegend.jsx'
import EventsManager from './EventsManager.jsx'
import DayCoin from './DayCoin.jsx'
import { saveTaskToSaved } from '../lib/savedTasks.js'
import { importedKey, assumedDuration, isTimed, courseOf, spreadGroupKey, planSpread } from '../lib/importedTasks.js'

// Shading for how busy a day is (number of events on it). Derived from the
// active theme accent (var(--teal)) via color-mix — a light→accent wash — so it
// recolors with the rest of the app per theme/season instead of a fixed purple.
const BUSY_LEVELS = [14, 26, 42, 60]   // % of the accent mixed into white
function busyWash(pct) { return `color-mix(in srgb, var(--teal) ${pct}%, #FFFFFF)` }
function busyShade(count) {
  if (count <= 0) return null
  return busyWash(BUSY_LEVELS[Math.min(count, BUSY_LEVELS.length) - 1])
}

const calNavBtn = { fontSize:16, lineHeight:1, width:32, height:32, borderRadius:9, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }

function ds(year, month, day) {
  return `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`
}
function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
function fmt12(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${h >= 12 ? 'PM' : 'AM'}`
}
// Read only explicit, saved occurrence moves. Keep inferred wake/arrival
// projections separate; those are not calendar appointment times.
function savedMoves(date) {
  try { return JSON.parse(localStorage.getItem('vivian_timeshift_' + date) || '{}') || {} }
  catch { return {} }
}
function movedClock(mins) {
  return Number.isInteger(mins) && mins >= 0 && mins < 1440
    ? `${String(Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`
    : null
}
const atTime = (label, time) => time ? `${fmt12(time)} — ${splitTimePrefix(label).title}` : label
// End time from a start "HH:MM" + duration in minutes (for start–end display).
function endTimeFrom(start, mins) {
  if (!start || !mins) return ''
  const [h, m] = start.split(':').map(Number)
  const total = (h * 60 + m + mins) % 1440   // past midnight reads as the next morning's time
  return `${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`
}

export default function Calendar({ containerDayFor = () => ({where:{},hosts:{}}), commitments, vacations, events, log, categories, jumpTo, addCommitment, updateCommitment, deleteCommitment, moveCommitmentToThoughts, todos, weekState, syncToggle, markNotDone, isNotDone = null, recurringTasks, recurringExceptions, skipRecurringOccurrence, pushUndo, addRecurringTask, updateRecurringTask, deleteRecurringTask, routines = [], taskTemplates = [], addTaskTemplate = null, deleteTaskTemplate = null, labelModel = null, externalCalendars = [], toggleCalendar, importedAdoptions = {}, adoptImportedEvent, openInToday, dayBadges = {}, doneDays = {}, ownEvents = [], addEvent, deleteEvent, addVacation, deleteVacation, openEvents = false, onEventsOpened }) {
  // Where each repeating task was moved to on a day, a block's order included.
  const dayMoves = date => ({ ...savedMoves(date), ...containerDayFor(date).partMoves })
  // monthOffset shifts by whole months from the current month: 0 = this month,
  // -1 = last month, +1 = next month, and so on — unbounded either way.
  const [monthOffset, setMonthOffset] = useState(0)
  const [selected, setSelected] = useState(null)
  useLifelogVersion()
  // "Didn't get to it" (lib/notDone.js), for a day that has come.
  const missOn = (t) => (markNotDone ? on => markNotDone({ ...t, date:selected }, on) : null)
  // A task's own page: its steps, and its menu's "Didn't get to it".
  const sheetMissed = (t, date) => {
    if (!markNotDone || !date) return {}
    const said = !!isNotDone?.(t.id, date)
    return { stepMarks: stepMarks(t, date, { above: said, save: markNotDone }), notDoneOn: said, onNotDone: () => markNotDone({ id:t.id, once:!!t.date, date, title:t.text || splitTimePrefix(t.label || '').title || 'Task', cat:t.cat, mins:t.durationMins || null }, !said) }
  }
  const [adding, setAdding] = useState(false)
  // Events & time off, the sheet. Search and the bottom bar open it too.
  const [managing, setManaging] = useState(false)
  useEffect(() => { if (openEvents) { setManaging(true); onEventsOpened?.() } }, [openEvents])
  // Redraw when block parts load or change (they live in their own synced store).
  const [, setPartsVer] = useState(0)
  useEffect(() => {
    const h = () => setPartsVer(v => v + 1)
    window.addEventListener(BLOCK_PARTS_EVENT, h)
    if (BLOCK_PARTS_UI_ENABLED) loadBlockParts()
    return () => window.removeEventListener(BLOCK_PARTS_EVENT, h)
  }, [])
  const [editing, setEditing] = useState(null)
  const [editingRec, setEditingRec] = useState(null)  // recurring template being edited
  // "Spread out": which day+class pile has its start-date picker open, and the
  // start date chosen in it.
  const [spreading, setSpreading] = useState(null)
  const [spreadStart, setSpreadStart] = useState('')
  const [shiftPlan, setShiftPlan] = useState(null)
  const [editingRecDate, setEditingRecDate] = useState(null)  // occurrence date for single-event edits
  // Which repeating groups / everyday habits show here (synced with the Week view).
  const [recFilter, setRecFilter] = useState(getRecurringFilter)
  const [, setMovesVersion] = useState(0)
  useEffect(() => {
    const refresh = () => setMovesVersion(v => v + 1)
    window.addEventListener(DAY_MOVES_EVENT, refresh)
    return () => window.removeEventListener(DAY_MOVES_EVENT, refresh)
  }, [])

  useEffect(() => {
    const h = () => setRecFilter(getRecurringFilter())
    window.addEventListener(RECURRING_FILTER_EVENT, h)
    return () => window.removeEventListener(RECURRING_FILTER_EVENT, h)
  }, [])
  const today = todayStr()
  const withoutOccurrenceClock = task => {
    if (!editingRec?.savedOccurrenceTime || splitTimePrefix(task.label).time !== editingRec.savedOccurrenceTime) return task
    const template = (recurringTasks || []).find(r => r.id === editingRec.id)
    if (!template) return task
    const base = splitTimePrefix(template.label).time
    return { ...task, label: base ? atTime(task.label,base) : splitTimePrefix(task.label).title }
  }

  // ── Tap for details, hold to teleport ────────────────────────
  // A task row on a day behaves like one on Today: a tap opens its full editor
  // (subtasks, notes, alerts — "just this event" vs the series for a repeating
  // one), and a press-and-hold jumps to Today on that task's own day with the
  // task itself scrolled to and spotlighted on the timeline.
  const HOLD_MS = 480
  const HOLD_SLOP = 12          // px of finger drift allowed before it's a scroll
  const holdTimer = useRef(null)
  const holdFired = useRef(false)
  const holdFrom = useRef({ x:0, y:0 })
  // Navigating away mid-press means the click that ends the press would land on
  // whatever Today just put under the finger — swallow that one click.
  const swallowNextClick = () => {
    let timer = null
    const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); done() }
    const done = () => { window.removeEventListener('click', eat, true); clearTimeout(timer) }
    timer = setTimeout(done, 700)
    window.addEventListener('click', eat, true)
  }
  const startHold = (e, dateStr, taskId) => {
    holdFired.current = false
    holdFrom.current = { x: e.clientX, y: e.clientY }
    clearTimeout(holdTimer.current)
    if (!openInToday) return
    holdTimer.current = setTimeout(() => {
      holdFired.current = true
      // A short buzz confirms the hold registered before the view changes.
      try { navigator.vibrate && navigator.vibrate(14) } catch {}
      swallowNextClick()
      openInToday(dateStr, taskId)
    }, HOLD_MS)
  }
  const endHold = () => clearTimeout(holdTimer.current)
  // Scrolling the day list must not count as a hold — any real drift cancels it.
  const moveHold = (e) => {
    if (Math.abs(e.clientX - holdFrom.current.x) > HOLD_SLOP ||
        Math.abs(e.clientY - holdFrom.current.y) > HOLD_SLOP) endHold()
  }
  // The click that follows a completed hold is swallowed — the jump already ran.
  const tapRow = (open) => { if (holdFired.current) { holdFired.current = false; return } open() }
  // Handlers for a whole task row: tap opens `open`, hold teleports to Today.
  const rowPress = (dateStr, taskId, open) => ({
    onClick: () => tapRow(open),
    onPointerDown: (e) => startHold(e, dateStr, taskId),
    onPointerMove: moveHold,
    onPointerUp: endHold,
    onPointerLeave: endHold,
    onPointerCancel: endHold,
    onContextMenu: (e) => e.preventDefault(),
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } },
    role: 'button', tabIndex: 0,
    // Suppresses the text-selection / callout a long press otherwise triggers.
    className: 'cal-task-row',
    title: openInToday ? 'Tap for details · hold to open it in Today' : 'Tap for details',
  })
  // A control sitting inside a row (checkbox, ✎, ✕, a subtask) acts on its own —
  // it must not open the row or start a hold.
  const stopRow = {
    onPointerDown: (e) => { e.stopPropagation(); endHold() },
    onPointerUp: (e) => e.stopPropagation(),
  }
  useEffect(() => () => clearTimeout(holdTimer.current), [])

  // Open a recurring occurrence's editor — the same sheet its ✎ opens, and the
  // same one Today shows when you tap a repeating task.
  const openRecurring = (id, dateStr) => {
    const t = (recurringTasks || []).find(r => r.id === id)
    if (t) {
      const clock = movedClock(dayMoves(dateStr)[id])
      setEditingRecDate(dateStr)
      setEditingRec(clock ? { ...t, label: atTime(t.label,clock), savedOccurrenceTime:clock } : t)
    }
  }

  // ── Effective done, mirroring Today & Week ───────────────────
  // A task that sits inside a time block, belongs to a routine, or opts in via
  // autoComplete gets ticked once its window has passed WITHOUT storing a
  // record (that's the whole point of clock-based completion). The Calendar used
  // to read only the stored record, so those items — checked off on Today —
  // still looked un-done here. These helpers reproduce that logic so the three
  // views agree. An explicit tap (a stored record) always wins over the default.
  const nowMins = (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })()
  const routineIdSet = new Set((routines || []).map(r => r.id))
  const hhmm = (t) => { if (!t) return null; const [h, m] = String(t).split(':').map(Number); return h * 60 + m }

  // Add a commitment on any date (long-term planning), with its own optional
  // duration + reminder times. Shows immediately on the calendar + Week.
  const handleAdd = async (commitment, reminderMins) => {
    if (!addCommitment || (await addCommitment(commitment)) === false) return false
    setItemReminders(commitment.id, reminderMins)
  }
  const handleEdit = async (commitment, reminderMins) => {
    const { id, ...changes } = commitment
    const old = editing
    if (!updateCommitment || (await updateCommitment(id, changes, { backfillPast: true })) === false) return false
    setItemReminders(id, reminderMins)
    setEditing(null)
    if (old?.date === changes.date && !(old.openEndedTimer && old.openEndedTimer.endAt == null)) {
      offerCalendarShift(old.date, old, changes)
    }
  }
  const toggleSubtask = (raw, sid) => {
    if (!updateCommitment) return
    const subs = (Array.isArray(raw.subtasks) ? raw.subtasks : []).map(s => s.id === sid ? { ...s, done: !s.done } : s)
    updateCommitment(raw.id, { subtasks: subs })
  }

  // Jump the calendar to the month containing a given date and select it.
  const goToDate = (dateStr) => {
    const [y, m] = dateStr.split('-').map(Number)
    const nowD = new Date()
    setMonthOffset((y - nowD.getFullYear()) * 12 + (m - 1 - nowD.getMonth()))
    setSelected(dateStr)
  }

  // The global search overlay hands us a { date, nonce } when the user picks a
  // suggestion — navigate there. The nonce makes re-picking the same date work.
  useEffect(() => {
    if (jumpTo && jumpTo.date) goToDate(jumpTo.date)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo?.date, jumpTo?.nonce])

  // Completion history — each time a task was checked off it was logged
  // (date + label). This stays even after the task itself is deleted, so the
  // calendar keeps a record of what happened when.
  const doneByDate = {}
  ;(log || []).forEach(e => {
    const d = e.date || (e.ts ? e.ts.split('T')[0] : null)
    if (!d) return
    ;(doneByDate[d] = doneByDate[d] || []).push(e)
  })

  const now = new Date()
  const base = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1)
  const year = base.getFullYear(), month = base.getMonth()
  const monthName = base.toLocaleString('en-US', { month:'long' })
  const daysInMonth = new Date(year, month+1, 0).getDate()
  const firstDay = new Date(year, month, 1).getDay()

  const goMonth = (delta) => { setMonthOffset(o => o + delta); setSelected(null) }

  const resolveCat = (id) => {
    const found = (categories || []).find(c => c.id === id)
    return { color: found?.color || '#9CA3AF', icon: found?.icon || '', label: found?.label || id || 'Commitment' }
  }

  // Each commitment event now carries its own category's color + icon, so the
  // calendar matches the tag you picked on the Commitments tab (no longer a
  // single generic "commitment" style).
  const composedTime = (c) => {
    const part = containerDayFor(c.date).where[c.id]
    return placedPartClock(c, part) || c.time
  }
  const allEvents = (commitments || [])
    .filter(c => c.date && !c.block)   // time blocks are a Today-timeline concept
    .map(c => {
      const cat = resolveCat(c.cat)
      const time = composedTime(c)
      const end = endTimeFrom(time, c.durationMins)
      const timeLabel = time ? `${fmt12(time)}${end ? '–'+fmt12(end) : ''} ` : ''
      return {
        id: c.id, raw: c,
        date: c.date,
        text: c.text,
        label: `${timeLabel}${c.text}`,
        done: c.done,
        isRecurring: false,
        _mins: time ? hhmm(time) : null, _dur: c.durationMins || null,
        autoComplete: !!c.autoComplete, routine: c.routine || null,
        description: c.description, subtasks: Array.isArray(c.subtasks) ? c.subtasks : [],
        color: cat.color, icon: cat.icon, catLabel: cat.label,
      }
    })
  // Parts inside a block (lib/blockParts.js), laid out as Today lays them: each
  // part at its own time from the block's start, and a task made into a part
  // shown as the part, not again at its old time. A fixed or ticked task keeps
  // its own time and stays as itself.
  const partsOn = (dateStr) => {
    if (!BLOCK_PARTS_UI_ENABLED) return { items: [], hides: new Set() }
    const moves = savedMoves(dateStr)
    const occs = recurringOccurrencesForDate(recurringTasks, dateStr, recurringExceptions)
    const dayCs = (commitments || []).filter(c => c.date === dateStr)
    const hosts = [
      ...occs.filter(o => o.block && o._time).map(o => ({ id: o.id, start: Number.isInteger(moves[o.id]) ? moves[o.id] : hhmm(o._time) })),
      ...dayCs.filter(c => c.block && c.time).map(c => ({ id: c.id, start: hhmm(c.time) })),
    ]
    const anchored = (id) => {
      const c = dayCs.find(x => x.id === id)
      if (c) return isFixed(c) || !!c.done || !!(todos && todos[c.id])
      const o = occs.find(x => x.id === id)
      return !!o && (isFixed(o) || !!(todos && todos[`${dateStr}_${o.id}`]))
    }
    const skipped = (id) => !!(recurringExceptions || {})[occKey(id, dateStr)]
    return dayParts(blockPartsSnapshot(), hosts, { anchored, skipped })
  }
  const partEventsOn = (dateStr, { items }) => items.map(({ id, part, start, dur, blockId }) => {
    const cat = resolveCat(part.cat || 'personal')
    const clock = movedClock(start)
    return {
      id, date: dateStr, isRecurring: true, isPart: true, partOf: blockId,
      text: part.text || 'Part', label: atTime(part.text || 'Part', clock), cat: part.cat || 'personal',
      done: !!(todos && todos[`${dateStr}_${id}`]),
      _mins: start, _dur: dur, autoComplete: false, routine: null,
      color: part.color || cat.color, icon: part.icon || cat.icon, catLabel: cat.label,
    }
  })
  const selectedParts = selected ? partsOn(selected) : { items: [], hides: new Set() }
  const selectedEvents = selected ? allEvents.filter(e => e.date === selected && !selectedParts.hides.has(e.id)) : []

  // Recurring instances landing on a date — the SAME computation Today and Week
  // use. Which repeating groups (and whether everyday habits) show is up to the
  // user via the Repeating filter; everyday habits are hidden here by default so
  // they don't land on every cell.
  const calendarRecurring = visibleRecurring(recurringTasks, recFilter)
  const recurringEventsOn = (dateStr) => {
    const moves = dayMoves(dateStr)
    return recurringOccurrencesForDate(calendarRecurring, dateStr, recurringExceptions).filter(o => !o.block).map(o => {
    const clock = movedClock(moves[o.id])
    const cat = resolveCat(o.cat)
    return {
      id: o.id, date: dateStr, isRecurring: true,
      text: o.text, label: atTime(o.label,clock), cat: o.cat,
      done: !!(todos && todos[`${dateStr}_${o.id}`]),
      // Moved past midnight, it's still that night: last on its day, not first.
      _mins: nightMins(hhmm(clock || o._time), hhmm(o._time)), _dur: o._dur || null,
      autoComplete: !!o.autoComplete, routine: o.routine || null, steps: o.subtasks,
      color: cat.color, icon: cat.icon, catLabel: cat.label,
    }
    })
  }

  // Time blocks on a date (block commitments + repeating block occurrences), so
  // a task sitting inside one auto-completes here just as it does on Today/Week.
  // An event that holds another counts as a block too (lib/autoBlocks.js), the
  // same as on Today — worked out from every repeating task, not just the ones
  // the filter shows, so hiding a group here doesn't change what's done.
  const blocksOn = (dateStr) => {
    const occs = recurringOccurrencesForDate(recurringTasks, dateStr, recurringExceptions).filter(o => o._time)
    const layout = containerDayFor(dateStr)
    const dayCs = (commitments || []).filter(c => c.date === dateStr).map(c => ({ ...c, time:composedTime(c) })).filter(c => c.time)
    const windows = (id, time, dur) => {
      const h = layout.hosts[id]
      if (!h) return { start:hhmm(time), end:hhmm(time) + dur }
      return { start:h.start, end:Math.max(h.until ?? 0, h.end) }   // around all it holds, as on Today
    }
    // One that ran over isn't a block around what came next (Today, plannedLen).
    const ran = savedMoves(dateStr) || {}, planned = (id, dur) => Math.min(dur, ran['ran:' + id] ?? Infinity)
    const auto = autoBlockIds([
      ...dayCs.map(c => ({ id: c.id, start: hhmm(c.time), dur: planned(c.id, c.durationMins || 0), block: !!c.block, ownSteps: hasOwnSteps(c.id, c.subtasks) })),
      ...occs.map(o => ({ id: o.id, start: hhmm(o._time), dur: planned(o.id, o._dur || 0), block: !!o.block, ownSteps: hasOwnSteps(o.id, o.subtasks, true) })),
    ])
    const shownRec = new Set(recurringOccurrencesForDate(calendarRecurring, dateStr, recurringExceptions).map(o => o.id))
    return [
      ...occs.filter(o => (o.block ? shownRec.has(o.id) : auto.has(o.id) || layout.hosts[o.id]) && (o._dur || layout.hosts[o.id]))
        .map(o => ({ id:o.id, ...windows(o.id, o._time, o._dur) })),
      ...dayCs.filter(c => (c.block || auto.has(c.id) || layout.hosts[c.id]) && (c.durationMins || layout.hosts[c.id]))
        .map(c => ({ id:c.id, ...windows(c.id, c.time, c.durationMins) })),
    ]
  }
  // The done-state actually shown: an explicit record (or a commitment's own
  // stored done) wins; otherwise a block/routine/autoComplete task ticks once
  // its window has passed (today) or the whole day is over (a past day).
  // Said of it, or of the block it is in when nothing was said of it.
  const missedOn = (e, dateStr, dayBlocks) => !!isNotDone?.(e.id, dateStr) || (e._mins != null && !e.isBlock && !e.raw?.block && !isMedSync(e.id)
    && (dayBlocks || []).some(b => b.id !== e.id && e._mins >= b.start && e._mins < b.end && isNotDone?.(b.id, dateStr)))
  const effectiveDone = (e, dateStr, dayBlocks) => {
    const key = e.isRecurring ? `${dateStr}_${e.id}` : e.id
    const timer = currentOpenTimer(e.raw)
    if (timer && timer.endAt == null) return false
    if (todos && key in todos) return !!todos[key]
    if (!e.isRecurring && e.done) return true
    if (missedOn(e, dateStr, dayBlocks)) return false
    // A step still open: the clock never ticks it, as on Today.
    const open = (id, steps, auto) => stepsWait(steps, s => !!s.done || !!todos?.[`${dateStr}_${id}~${s.id}`], { autoComplete: auto === true })
    if (open(e.id, e.steps || e.subtasks, e.autoComplete)) return false
    // Nor one that holds others while one of those waits.
    const inside = containerDayFor(dateStr).hosts[e.id]?.parts || []
    if (inside.length) {
      const rows = [...recurringOccurrencesForDate(recurringTasks, dateStr, recurringExceptions), ...(commitments || []).filter(c => c.date === dateStr)]
      if (rows.some(r => inside.some(p => p.id === r.id) && !r.done && !todos?.[`${dateStr}_${r.id}`] && !todos?.[r.id] && !isNotDone?.(r.id, dateStr)
        && (isMedSync(r.id) || open(r.id, r.subtasks, r.autoComplete)))) return false
    }
    const autoRoutine = e.routine && routineIdSet.has(e.routine)
    const inBlock = e._mins != null && (dayBlocks || []).some(b => e._mins >= b.start && e._mins < b.end)
    if ((e.autoComplete === true || autoRoutine || inBlock) && e._mins != null) {
      return dateStr === today ? nowMins >= e._mins + (e._dur || 0) : dateStr < today
    }
    return false
  }

  const keepsTime = task => isFixed(task) || (task.fixed !== false && !!task.person)
  const shiftRows = date => {
    const moves = dayMoves(date)
    const repeating = recurringOccurrencesForDate(recurringTasks, date, recurringExceptions)
    const rows = [
      ...(commitments || []).filter(c=>c.date === date && c.time && !c.parked).map(c=>({ ...c, mins:hhmm(composedTime(c)), dur:c.durationMins || 0, fixed:containerDayFor(date).where[c.id] ? true : c.fixed })),
      ...repeating.map(o=>({ ...o, time:movedClock(moves[o.id]) || o._time, mins:hhmm(movedClock(moves[o.id]) || o._time), dur:o._dur || 0, isRecurring:true })),
    ]
    const dayBlocks = blocksOn(date)
    return rows.filter(r=>Number.isFinite(r.mins)).map(r=>({
      ...r, title:r.text || splitTimePrefix(r.label || '').title, _mins:r.mins, isBlock:!!r.block,
      keeps:keepsTime(r) || !!r.startedAt || !!r.openEndedTimer || !!r.extraSlots?.length,
      done:effectiveDone({ ...r, raw:r, _mins:r.mins, _dur:r.dur }, date, dayBlocks),
    }))
  }
  const latestRows = useRef(shiftRows)
  latestRows.current = shiftRows
  const nowFor = date => {
    const n = new Date()
    return date === todayStr() ? n.getHours()*60+n.getMinutes() : null
  }
  const offerCalendarShift = (date, old, next, newId = null) => {
    if (!date || date < todayStr()) return
    const pool = shiftRows(date)
    const pivot = { id:old.id, mins:hhmm(old.time), dur:old.durationMins || 0, title:old.text || splitTimePrefix(old.label || '').title, isBlock:!!old.block, fixed:keepsTime(old) }
    const nowMins = nowFor(date)
    const result = manualScheduleShift(pool, { pivot, newMins:hhmm(next.time), newDuration:next.durationMins, newId, nowMins })
    if (!result) return
    const rest = pool.filter(r=>!r.keeps && !r.done && !r.started
      && movedClock(result.targets[r.id]) != null && result.targets[r.id] !== r.mins)
      .sort((a,b)=>a.mins-b.mins)
    if (rest.length) setShiftPlan({ ...result, mode:'delta', pivot, rest, date })
  }
  const writeMoves = (date, shifts) => {
    const removed = (()=>{ try { return JSON.parse(localStorage.getItem('vivian_deleted_'+date) || '[]') } catch { return [] } })()
    localStorage.setItem('vivian_timeshift_'+date,JSON.stringify(shifts))
    pushDayMoves(date,shifts,Array.isArray(removed)?removed:[])
    window.dispatchEvent(new Event(DAY_MOVES_EVENT))
  }
  const applyCalendarShift = async ids => {
    const plan = shiftPlan
    setShiftPlan(null)
    if (!ids.length || plan.date < todayStr()) return
    const moves = savedMoves(plan.date), changed = [], recurring = []
    const cutoff = nowFor(plan.date)
    for (const before of plan.rest) {
      if (!ids.includes(before.id)) continue
      const row = latestRows.current(plan.date).find(r=>r.id===before.id)
      const target = plan.targets[before.id]
      if (!row || row.mins !== before.mins || row.keeps || row.done || (cutoff != null && (row.mins <= cutoff || target <= cutoff))) continue
      if (row.isRecurring) recurring.push({ id:row.id, before:moves[row.id], after:target })
      else if (await updateCommitment?.(row.id,{time:movedClock(target)})) changed.push({ id:row.id, before:row.time, after:target })
    }
    const verified = recurring.filter(r=>savedMoves(plan.date)[r.id] === r.before)
    if (verified.length) {
      const next = savedMoves(plan.date)
      verified.forEach(r=>{ next[r.id]=r.after })
      writeMoves(plan.date,next)
    }
    if (verified.length || changed.length) pushUndo?.('moved the rest of the day',()=>{
      const next = savedMoves(plan.date)
      let did = false
      for (const r of verified) if (next[r.id] === r.after) {
        if (r.before == null) delete next[r.id]
        else next[r.id] = r.before
        did = true
      }
      if (did) writeMoves(plan.date,next)
      const live = latestRows.current(plan.date)
      for (const r of changed) if (live.find(x=>x.id===r.id)?.mins === r.after) updateCommitment?.(r.id,{time:r.before})
    })
  }
  const selectedRecurring = selected ? [...recurringEventsOn(selected).filter(e => !selectedParts.hides.has(e.id)), ...partEventsOn(selected, selectedParts)]
    .sort((a, b) => (a._mins ?? 1e9) - (b._mins ?? 1e9)) : []
  const selectedBlocks = selected ? blocksOn(selected) : []

  // Multi-day events covering a given date (for the colored bands + detail).
  // Time off is a band too, first, in the theme's color.
  const timeOff = (vacations || []).map(v => ({ ...v, label: v.label || 'Time off', off: true, allDay: true, icon: 'glyph:beach', color: 'var(--teal)' }))
  const eventsOn = (dateStr) => [...timeOff, ...(events || [])].filter(ev => dateStr >= ev.startDate && dateStr <= ev.endDate)
  const selectedSpans = selected ? eventsOn(selected) : []
  // Piles worth spreading: two or more imported items from the same class, due
  // on the selected day, not yet ticked off or added to the schedule. Only for
  // a day still ahead, since there have to be days before it to spread onto.
  const spreadGroups = (() => {
    if (!selected || selected <= today || !adoptImportedEvent) return []
    const groups = new Map()
    for (const ev of selectedSpans) {
      if (!ev.external || ev.startDate !== selected) continue
      const k = importedKey(ev)
      if (importedAdoptions[k] || todos?.[k] || weekState?.[k]) continue
      const g = spreadGroupKey(ev)
      if (!groups.has(g)) groups.set(g, { key: g, name: courseOf(ev) || ev.calendarName || 'Subscribed calendar', color: ev.color, spans: [] })
      groups.get(g).spans.push(ev)
    }
    return [...groups.values()].filter(g => g.spans.length >= 2)
  })()
  const spreadOut = (group) => {
    const start = spreadStart && spreadStart < selected ? spreadStart : today
    for (const { span, date } of planSpread(group.spans, start, selected)) {
      adoptImportedEvent(span, date, null, assumedDuration({ ...span, startTime: null }))
    }
    setSpreading(null)
  }

  return (
    <div>
      <div className="page-title">Calendar</div>
      <div className="page-sub">Plan ahead — add anything to any day, with its own time, duration, and reminders.</div>

      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, marginBottom:14, flexWrap:'wrap' }}>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <button onClick={()=>goMonth(-1)} title="Previous month" style={calNavBtn}>‹</button>
          <div className="serif" style={{ fontSize:18, fontWeight:600, color:'var(--text)', minWidth:150, textAlign:'center' }}>{monthName} {year}</div>
          <button onClick={()=>goMonth(1)} title="Next month" style={calNavBtn}>›</button>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
          {monthOffset !== 0 && (
            <button onClick={()=>{ setMonthOffset(0); setSelected(null) }}
              style={{ fontSize:11, padding:'7px 12px', borderRadius:9, border:'1px solid var(--teal)', background:'#F0FDFB', color:'var(--teal)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
              This month
            </button>
          )}
          <RecurringFilter routines={routines} rows={recurringTasks} />
          <button onClick={()=>setManaging(true)} data-testid="events-open"
            style={{ display:'inline-flex', alignItems:'center', gap:6, fontSize:11, padding:'7px 11px', borderRadius:9, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
            <Icon value="glyph:beach" size={14} color="currentColor" />Events & time off
          </button>
          <button onClick={()=>setAdding(true)}
            style={{ fontSize:11, padding:'7px 14px', borderRadius:9, border:'none', background:'var(--forest)', color:'var(--green-light)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600 }}>
            + Add
          </button>
        </div>
      </div>

      <CalendarLegend calendars={externalCalendars} onToggle={toggleCalendar} />

      <div className="cal-scroll">
        <div className="cal-grid">
          {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => (
            <div key={d} className="cal-day-header">{d}</div>
          ))}
          {Array.from({ length: firstDay }).map((_, i) => <div key={'e'+i} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1
            const dateStr = ds(year, month, day)
            const dp = partsOn(dateStr)
            const evs = [...allEvents.filter(e => e.date === dateStr && !dp.hides.has(e.id)), ...recurringEventsOn(dateStr).filter(e => !dp.hides.has(e.id)), ...partEventsOn(dateStr, dp)]
            const dayBlocks = blocksOn(dateStr)
            const spans = eventsOn(dateStr)
            const dow = new Date(dateStr+'T12:00:00').getDay()
            const isSel = dateStr === selected
            const isTdy = dateStr === today
            // Busier days get a deeper pastel wash. Selected keeps its own bg.
            const shade = busyShade(evs.length)
            // The coin the day was given at goodnight (components/Mind.jsx). It takes
            // the space under the number; hovering or selecting the day lifts it
            // away to show what was on that day. A finished-day coin keeps its look,
            // but "everything planned was done" is only said while it is still true
            // (doneDays, from components/Mind.jsx).
            const coin = dayBadges[dateStr]?.glyph ? dayBadges[dateStr] : null
            return (
              <div key={day}
                className={`cal-cell ${isSel ? 'selected' : ''} ${isTdy ? 'today-cell' : ''} ${coin ? 'has-coin' : ''}`}
                style={!isSel && shade ? { background: shade } : undefined}
                role="button" tabIndex={0} aria-pressed={isSel}
                onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSelected(isSel ? null : dateStr) } }}
                onClick={() => setSelected(isSel ? null : dateStr)}>
                <div className="cal-day-num" style={{ color: isTdy ? 'var(--teal)' : undefined, fontWeight: isTdy ? 700 : undefined }}>{day}</div>
                {coin && <span className="cal-coin" data-testid={`cal-coin-${dateStr}`} title={`${coin.why || 'Coin'}${coin.full === true && doneDays[dateStr] === true ? ' · everything planned was done' : ''}`}><DayCoin stuff={coin.stuff} glyph={coin.glyph} metal={coin.metal} date={dateStr} full={coin.full === true} size={30} /></span>}
                <div className="cal-info">
                {/* Multi-day event bands — label shows on the event's start day or a week's first column */}
                {spans.slice(0,2).map((ev, j) => {
                  const isStart = dateStr === ev.startDate
                  const isEnd = dateStr === ev.endDate
                  const showLabel = isStart || dow === 0
                  return (
                    <div key={'sp'+j} title={ev.label}
                      style={{ display:'flex', alignItems:'center', gap:2, height:13, marginTop:2, paddingLeft:3, overflow:'hidden',
                        background: ev.off ? 'color-mix(in srgb, var(--teal) 34%, var(--cream))' : ev.color, color: ev.off ? 'var(--forest)' : iconColorOn(ev.color),
                        borderTopLeftRadius:isStart?4:0, borderBottomLeftRadius:isStart?4:0,
                        borderTopRightRadius:isEnd?4:0, borderBottomRightRadius:isEnd?4:0,
                        marginLeft:isStart?0:-5, marginRight:isEnd?0:-5 }}>
                      {showLabel && ev.icon && <Icon value={ev.icon} size={9} />}
                      {showLabel && <span style={{ fontSize:8, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', fontWeight:600 }}>{ev.label}</span>}
                    </div>
                  )
                })}
                {spans.length > 2 && <div style={{ fontSize:8, color:'var(--muted)', marginTop:1 }}>+{spans.length-2} event(s)</div>}
                {evs.slice(0,2).map((e, j) => {
                  const done = effectiveDone(e, dateStr, dayBlocks)
                  return (
                  <div key={j} className="cal-evt">
                    <div className="cal-evt-dot" style={{ background: e.color, opacity: done ? .4 : 1 }} />
                    <div className="cal-evt-label" style={{ textDecoration: done ? 'line-through' : 'none', opacity: done ? .5 : 1 }}>{e.label}</div>
                  </div>
                )})}
                {evs.length > 2 && <div style={{ fontSize:8, color:'var(--muted)', marginTop:1 }}>+{evs.length-2}</div>}
                {(doneByDate[dateStr]?.length > 0) && (
                  <div style={{ fontSize:8, color:'#52B788', marginTop:1, fontWeight:700 }}>✓ {doneByDate[dateStr].length}</div>
                )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {selected && (
        <div style={{ marginTop:14, background:'white', borderRadius:14, border:'1px solid var(--border)', padding:'16px 20px' }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, marginBottom:10 }}>
            <div className="serif" style={{ fontSize:20, color:'var(--text)', fontWeight:600 }}>
              {new Date(selected+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}
            </div>
            <button onClick={()=>setAdding(true)}
              style={{ fontSize:11, padding:'6px 12px', borderRadius:9, border:'1px solid var(--teal)', background:'#F0FDFB', color:'var(--teal)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, whiteSpace:'nowrap' }}>
              + Add to this day
            </button>
          </div>
          {(selectedEvents.length > 0 || selectedRecurring.length > 0) && (
            <div style={{ fontSize:11, color:'var(--muted)', marginBottom:8 }}>
              Tap a task for its full details{openInToday ? ' · hold to open it in Today' : ''}.
            </div>
          )}
          {selectedEvents.length === 0 && selectedSpans.length === 0 && selectedRecurring.length === 0 && !(doneByDate[selected]?.length > 0) && (
            <div style={{ fontSize:12, color:'var(--muted)', fontStyle:'italic', paddingBottom:2 }}>Nothing scheduled yet. Use “+ Add to this day.”</div>
          )}
          {/* Multi-day events covering this day. Subscribed-calendar events can be
              ticked off (a real completion, reflected everywhere) or added into
              your own schedule as a commitment you can then move around. */}
          {/* A class that piled several items onto this one due date: adopt them
              all as your own tasks, spaced out over the days before it. */}
          {spreadGroups.map(g => {
            const open = spreading === selected + '|' + g.key
            return (
            <div key={'spread'+g.key} style={{ padding:'10px 12px', borderRadius:10, marginBottom:8, background:`${g.color}10`, border:`1px dashed ${g.color}88` }}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <div style={{ flex:1, minWidth:0, fontSize:12.5, color:'var(--text)', lineHeight:1.4 }}>
                  <b>{g.spans.length} {g.name}</b> items are all due this day.
                </div>
                {!open && (
                  <button onClick={() => { setSpreading(selected + '|' + g.key); setSpreadStart(today) }}
                    style={{ fontSize:11, padding:'5px 11px', borderRadius:14, border:`1px solid ${g.color}`, background:'white', color:g.color, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, flexShrink:0, whiteSpace:'nowrap' }}>Spread out</button>
                )}
              </div>
              {open && (
                <div style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:8, marginTop:9 }}>
                  <label style={{ fontSize:12, color:'var(--muted)', display:'flex', alignItems:'center', gap:6 }}>
                    Start
                    <DateField value={spreadStart} min={today} max={selected} onChange={setSpreadStart}
                      style={{ width:150, fontSize:12, padding:'4px 6px', borderRadius:7, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif' }} />
                  </label>
                  <button onClick={() => spreadOut(g)}
                    style={{ fontSize:11, padding:'5px 11px', borderRadius:14, border:'none', background:g.color, color:iconColorOn(g.color), cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700 }}>Spread {g.spans.length} tasks</button>
                  <button onClick={() => setSpreading(null)}
                    style={{ fontSize:11, padding:'5px 9px', borderRadius:14, border:'1px solid var(--border)', background:'white', color:'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>Cancel</button>
                  <div style={{ flexBasis:'100%', fontSize:11, color:'var(--muted)', lineHeight:1.45 }}>
                    Each one becomes a task of yours, spaced out from the start date to this day. The Canvas originals stay here so you still see the real deadline.
                  </div>
                </div>
              )}
            </div>
          )})}
          {selectedSpans.map((ev, i) => {
            const impKey = ev.external ? importedKey(ev) : null
            const impDone = impKey ? !!(todos?.[impKey] || weekState?.[impKey]) : false
            const impAdopted = impKey ? !!importedAdoptions[impKey] : false
            return (
            <div key={'sp'+i} style={{ display:'flex', gap:10, alignItems:'center', padding:'9px 12px', borderRadius:8, marginBottom:6, background:`color-mix(in srgb, ${ev.color} 9%, transparent)`, borderLeft:`4px solid ${ev.color}`, border:`1px solid color-mix(in srgb, ${ev.color} 27%, transparent)`, opacity: impDone ? .6 : 1 }}>
              {ev.external && syncToggle && (
                <TaskCheck name={ev.label} done={impDone} missed={!!isNotDone?.(impKey, selected)} color={ev.color} size={20}
                  onDone={next => syncToggle(impKey, ev.label || 'Busy', null, null, next, { day:selected })} onMissed={missOn({ id:impKey, once:true, title:ev.label || 'Busy', cat:'', time:ev.allDay ? '' : ev.startTime, ticked:impDone })} />
              )}
              {ev.icon && <Icon value={ev.icon} size={14} />}
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, color:'var(--text)', fontWeight:600, textDecoration: impDone ? 'line-through' : 'none' }}>{ev.label}</div>
                <div style={{ fontSize:10, color:ev.color, fontWeight:600, letterSpacing:.5 }}>
                  {(ev.external ? (ev.calendarName || 'Subscribed calendar') : ev.off ? 'Time off' : 'Event')} · {ev.allDay || !ev.startTime ? 'all day' : `${fmt12(ev.startTime)}${ev.endTime ? '–'+fmt12(ev.endTime) : ''}`}
                  {ev.location ? ` · ${ev.location}` : ''}
                </div>
              </div>
              {ev.external && (impAdopted
                ? <span style={{ fontSize:8.5, letterSpacing:.5, textTransform:'uppercase', color:'#5C8A5C', fontWeight:700, flexShrink:0 }}>✓ Added</span>
                : adoptImportedEvent && (
                  <button onClick={() => adoptImportedEvent(ev, selected, isTimed(ev) ? ev.startTime : null, assumedDuration(ev))} title="Add to my schedule"
                    style={{ fontSize:10, padding:'3px 9px', borderRadius:14, border:`1px solid ${ev.color}`, background:'white', color:ev.color, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, flexShrink:0, whiteSpace:'nowrap' }}>+ Schedule</button>
                ))}
              {ev.external && (
                <span title="From a subscribed calendar — read-only" style={{ fontSize:8.5, letterSpacing:.6, textTransform:'uppercase', color:ev.color, border:`1px solid ${ev.color}66`, borderRadius:20, padding:'2px 7px', fontWeight:700, flexShrink:0 }}>Synced</span>
              )}
            </div>
          )})}
          {selectedEvents.map((e, i) => {
            const done = effectiveDone(e, selected, selectedBlocks), missed = !done && missedOn(e, selected, selectedBlocks)
            const marks = stepMarks(e.raw, selected, { above: missed, save: markNotDone })
            return (
            <div key={i} {...rowPress(selected, e.id, () => setEditing(e.raw))}
              style={{ padding:'9px 12px', borderRadius:8, marginBottom:6, background:`${e.color}14`, border:`1px solid ${e.color}44`, opacity: done ? .6 : 1, cursor:'pointer' }}>
              <div style={{ display:'flex', gap:10, alignItems:'center' }}>
                <span {...stopRow}><TaskCheck name={e.text} done={done} missed={missed} held={!isNotDone?.(e.id, selected)} color={e.color} size={20}
                  onDone={next => syncToggle?.(e.id, e.text, e.raw.cat, null, next)} onMissed={missOn({ id:e.id, once:true, title:e.text, cat:e.raw.cat, time:e.raw.time, mins:e._dur || e.raw.durationMins || null })} /></span>
                <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:10, letterSpacing:1, textTransform:'uppercase', color:e.color, minWidth:70, fontWeight:600 }}>
                  {e.icon && <Icon value={e.icon} size={12} />}{e.catLabel}
                </span>
                <div style={{ flex:1, fontSize:13, color:'var(--text)', textDecoration: done ? 'line-through' : 'none' }}>{e.label}</div>
                <button {...stopRow} onClick={(ev) => { ev.stopPropagation(); setEditing(e.raw) }} title="Edit"
                  style={{ background:'none', border:'none', cursor:'pointer', color:'#9CA3AF', fontSize:13, padding:'0 2px', flexShrink:0 }}>✎</button>
              </div>
              {e.description && (
                <div style={{ fontSize:12, color:'var(--muted)', lineHeight:1.5, whiteSpace:'pre-wrap', marginTop:6, paddingLeft:2 }}>{e.description}</div>
              )}
              {e.subtasks.length > 0 && (
                <div style={{ marginTop:6, paddingLeft:2 }}>
                  {e.subtasks.map(s => (
                    <div key={s.id} {...stopRow} className="step-tap" onClick={tapBox}
                      style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4, cursor:'pointer' }}>
                      <StepBox done={!!s.done} name={s.text} {...marks?.of(s.id, !!s.done)} color={e.color} size={15} radius={4} mark={9}
                        onDone={() => toggleSubtask(e.raw, s.id)} onMissed={marks ? on => marks.set(s.id, s.text, on) : null} />
                      <span style={{ fontSize:12.5, color: s.done ? 'var(--muted)' : 'var(--text)', textDecoration: s.done ? 'line-through' : 'none' }}>{s.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )})}
          {/* Recurring instances on this day — same items shown on Today/Week.
              The ✕ skips just this occurrence (synced to every view). */}
          {selectedRecurring.map((e, i) => {
            const done = effectiveDone(e, selected, selectedBlocks), missed = !done && missedOn(e, selected, selectedBlocks)
            return (
            <div key={'rec'+i} {...rowPress(selected, e.id, () => e.isPart ? openInToday?.(selected, e.id) : openRecurring(e.id, selected))}
              style={{ display:'flex', gap:10, alignItems:'center', padding:'9px 12px', borderRadius:8, marginBottom:6, background:`${e.color}14`, border:`1px solid ${e.color}44`, opacity: done ? .6 : 1, cursor:'pointer' }}>
              <span {...stopRow}><TaskCheck name={splitTimePrefix(e.label || e.text || '').title} done={done} missed={missed} held={!isNotDone?.(e.id, selected)} color={e.color} size={20}
                onDone={next => syncToggle?.(e.id, e.text, e.cat, selected, next)} onMissed={missOn({ id:e.id, title:splitTimePrefix(e.label || e.text || '').title, cat:e.cat, mins:e._dur || null })} /></span>
              <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:10, letterSpacing:1, textTransform:'uppercase', color:e.color, minWidth:70, fontWeight:600 }}>
                {e.icon && <Icon value={e.icon} size={12} />}{e.catLabel}
              </span>
              <div style={{ flex:1, fontSize:13, color:'var(--text)', textDecoration: done ? 'line-through' : 'none' }}>{e.label}</div>
              <span style={{ fontSize:9, letterSpacing:.5, textTransform:'uppercase', color:'var(--muted)', flexShrink:0 }}>{e.isPart ? 'Part' : 'Repeats'}</span>
              <button {...stopRow} onClick={(ev) => { ev.stopPropagation(); e.isPart ? openInToday?.(selected, e.id) : openRecurring(e.id, selected) }} title="Edit"
                style={{ background:'none', border:'none', cursor:'pointer', color:'#9CA3AF', fontSize:13, padding:'0 2px', flexShrink:0 }}>✎</button>
              <button {...stopRow} onClick={(ev) => { ev.stopPropagation(); skipRecurringOccurrence && skipRecurringOccurrence(e.id, selected) }} title="Skip just this day"
                style={{ background:'none', border:'none', cursor:'pointer', color:'#9CA3AF', fontSize:14, padding:'0 2px', flexShrink:0 }}>✕</button>
            </div>
          )})}
          {/* Completed that day — history that persists even after deletion */}
          {(doneByDate[selected] || []).map((e, i) => (
            <div key={'done'+i} style={{ display:'flex', gap:10, alignItems:'center', padding:'7px 12px' }}>
              <span style={{ color:'#52B788', fontSize:13, flexShrink:0 }}>✓</span>
              <div style={{ fontSize:12, color:'var(--muted)', textDecoration:'line-through' }}>{e.label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="divider" />
      {/* Busyness legend */}
      <div style={{ display:'flex', alignItems:'center', gap:6, marginTop:18 }}>
        <span style={{ fontSize:11, color:'var(--muted)' }}>Quieter</span>
        <div style={{ width:16, height:16, borderRadius:4, background:'white', border:'1px solid var(--border)' }} />
        {BUSY_LEVELS.map(p => <div key={p} style={{ width:16, height:16, borderRadius:4, background:busyWash(p) }} />)}
        <span style={{ fontSize:11, color:'var(--muted)' }}>Busier</span>
      </div>

      {shiftPlan && <ShiftChooser plan={shiftPlan} routines={routines} onApply={applyCalendarShift} onCancel={()=>setShiftPlan(null)} />}
      {managing && <EventsManager events={ownEvents} addEvent={addEvent} deleteEvent={deleteEvent} day={selected || ''}
        vacations={vacations} addVacation={addVacation} deleteVacation={deleteVacation} pushUndo={pushUndo} onClose={() => setManaging(false)} />}
      {adding && (
        <AddItemModal
          routines={routines}
          presetDate={selected || ''}
          categories={categories}
          templates={taskTemplates}
          onDeleteTemplate={deleteTaskTemplate}
          labelModel={labelModel}
          onSave={handleAdd}
          onSaveRecurring={addRecurringTask}
          onClose={()=>setAdding(false)}
          title="Add to calendar" />
      )}
      {editing && (
        <AddItemModal
          existing={editing} {...sheetMissed(editing, editing.date)}
          categories={categories}
          routines={routines}
          onSave={handleEdit}
          onSaveRecurring={addRecurringTask}
          onDelete={c => deleteCommitment && deleteCommitment(c.id)}
          onDuplicate={c => addCommitment && addCommitment({ ...c, id:'c-'+Date.now(), text:(c.text||'')+' (copy)', done:false, createdAt:new Date().toISOString() })}
          onMoveToThoughts={c => moveCommitmentToThoughts && moveCommitmentToThoughts(c)}
          onSaveToSaved={addTaskTemplate ? (c => saveTaskToSaved(taskTemplates, addTaskTemplate, c)) : null}
          onClose={()=>setEditing(null)}
          title="Edit event" />
      )}
      {editingRec && (
        <AddItemModal
          existingRecurring={editingRec} {...sheetMissed(editingRec, editingRecDate)}
          stepTicks={stepTicks(editingRec, editingRecDate, { todos, syncToggle, taskDone: todos?.[`${editingRecDate}_${editingRec.id}`] === true })}
          onSaveToSaved={addTaskTemplate ? (r => saveTaskToSaved(taskTemplates, addTaskTemplate, r)) : null}
          occurrenceDate={editingRecDate}
          categories={categories}
          routines={routines}
          onSaveOccurrence={async (origDate, occ, reminderMins, { labelGuessed } = {}) => {
            const old = { ...editingRec, time:editingRec.savedOccurrenceTime || splitTimePrefix(editingRec.label).time }
            if (occ.date === origDate && occ.time && occurrenceOnlyMovedTime(editingRec, occ, reminderMins, { labelGuessed })) {
              const prev = savedMoves(origDate)
              const mins = hhmm(occ.time)
              if (mins !== hhmm(old.time)) {
                writeMoves(origDate,{...prev,[old.id]:mins})
                pushUndo?.('moved the task',()=>{
                  const live=savedMoves(origDate)
                  if (live[old.id] !== mins) return
                  if (prev[old.id] == null) delete live[old.id]
                  else live[old.id] = prev[old.id]
                  writeMoves(origDate,live)
                })
                offerCalendarShift(origDate,old,occ)
              }
              setEditingRec(null); setEditingRecDate(null)
              return old.id
            }
            // This edit replaces only its original occurrence. A different
            // occurrence already scheduled on the destination is independent.
            if (!addCommitment || (await addCommitment(occ, { inlineConflict: true, quietError: true })) === false) return false
            skipRecurringOccurrence?.(editingRec.id, origDate)
            setItemReminders(occ.id, reminderMins)
            setEditingRec(null); setEditingRecDate(null)
            if (occ.date === origDate) offerCalendarShift(origDate,old,occ,occ.id)
            return occ.id
          }}
          onSaveFuture={(origDate, newSeries, reminderMins) => {
            // Split the series here: cap the old template the day before this
            // occurrence, start the edited one from here. Past days untouched.
            const tmpl=(recurringTasks||[]).find(t=>t.id===editingRec.id)
            if (tmpl && updateRecurringTask) {
              const x=new Date(origDate+'T12:00:00'); x.setDate(x.getDate()-1)
              const endDate=`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`
              updateRecurringTask(tmpl.id, { ...tmpl, endDate })
            }
            addRecurringTask && addRecurringTask(withoutOccurrenceClock(newSeries))
            if (reminderMins != null) setItemReminders(newSeries.id, reminderMins)
            setEditingRec(null); setEditingRecDate(null)
          }}
          onSaveRecurring={t => { updateRecurringTask && updateRecurringTask(t.id, withoutOccurrenceClock(t)); setEditingRec(null); setEditingRecDate(null) }}
          onDeleteOccurrence={date => { skipRecurringOccurrence && skipRecurringOccurrence(editingRec.id, date); setEditingRec(null); setEditingRecDate(null) }}
          onDeleteFuture={date => {
            const tmpl=(recurringTasks||[]).find(t=>t.id===editingRec.id)
            if (tmpl && updateRecurringTask) {
              const x=new Date(date+'T12:00:00'); x.setDate(x.getDate()-1)
              const endDate=`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`
              updateRecurringTask(tmpl.id, { ...tmpl, endDate })
            }
            setEditingRec(null); setEditingRecDate(null)
          }}
          onDelete={t => { deleteRecurringTask && deleteRecurringTask(t.id); setEditingRec(null); setEditingRecDate(null) }}
          onClose={()=>{ setEditingRec(null); setEditingRecDate(null) }}
          title="Edit recurring task" />
      )}
    </div>
  )
}
