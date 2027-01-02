import { copyPhotos, deletePhotos } from './lib/photos.js'
import { currentOpenTimer, newOpenTimer } from './lib/openEndedTask.js'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { InlineIcon } from './components/IconPicker.jsx'
import {
  isUsingSupabase,
  getCompletions, setCompletion,
  getLogEntries, addLogEntry, deleteLogEntry,
  getNotes, setNotes, getFcProgress, setFcProgress, getFcStudied, setFcStudied,
  getScheduledTasks, setScheduledTasks,
  getCommitmentMeta, setCommitmentMeta,
  addThought,
  getCommitments, isCommitmentIdConflict, addCommitment as dbAddCommitment, updateCommitment as dbUpdateCommitment, deleteCommitment as dbDeleteCommitment, deleteInboxCommitment as dbDeleteInboxCommitment,
  getVacations, addVacation as dbAddVacation, deleteVacation as dbDeleteVacation,
  getEvents, addEvent as dbAddEvent, deleteEvent as dbDeleteEvent,
  getExternalCalendars, setExternalCalendars, getRemovedCalendars, setRemovedCalendars,
  getImportedAdoptions, setImportedAdoptions,
  getTimeLogs, setTimeLogs,
  getChangeHistory, setChangeHistory,
  getTaskTemplates, setTaskTemplates,
  getLabelMeta, setLabelMeta,
  getTrackerFolders, setTrackerFolders, getTrackerPeople, setTrackerPeople,
  getTrackerEntries, setTrackerEntries,
  getRecurringTasks, addRecurringTask, updateRecurringTask, deleteRecurringTask, clearRecurringTasks,
  getRecurringExceptions, setRecurringExceptions,
  getRecurringMeta, setRecurringMeta,
  getRoutineGroups, setRoutineGroups,
  getWellnessCheckins, setWellnessCheckins,
  getWellnessEffects, setWellnessEffects,
  getWellnessEpisodes, setWellnessEpisodes,
  getWellnessGame, setWellnessGame,
  getWellnessEmotions, setWellnessEmotions,
  getWellnessTreasures, setWellnessTreasures,
  getWellnessRules, setWellnessRules,
  getArtOverrides, setArtOverrides,
  READ_LANDED_EVENT, readFresh,
  addCategory as dbAddCategory, updateCategory as dbUpdateCategory, deleteCategory as dbDeleteCategory,
  dbGet, dbSet, currentStorageUser,
} from './lib/storage.js'
import { savedMatch } from './lib/savedTasks.js'
import useSavedRepeats from './lib/useSavedRepeats.js'
import { getContainerPartRows, compareSetContainerPart } from './lib/containerPartStorage.js'
import { containerPartKey, containerLayoutMap, partsForDay, resolveContainerDay, placedPartClock, ownTime } from './lib/containerParts.js'
import { setOpenComponents } from './lib/openComponents.js'
import { takeMade, wasMade } from './lib/madeTask.js'
import AddItemModal from './components/AddItemModal.jsx'
import { setDayRows, minsOn } from './lib/nextTo.js'
import { RECIPE_KEY, withRecipe, recipeFill, missingRecipes } from './lib/containerRecipes.js'
import { occKey, recurringOccurrencesForDate, splitTimePrefix, withDetachedExceptions } from './lib/occurrences.js'
import { loadBlockParts, blockPartsSnapshot, BLOCK_PARTS_EVENT, BLOCK_PARTS_UI_ENABLED, visibleBlockParts, partOccId, layoutParts, dayParts, isStepTickId, partForOccId } from './lib/blockParts.js'
import { activeEpisode, endEpisode, registerEmotionPrefs, DEFAULT_EFFECTS } from './lib/wellness.js'
import { dueCheck, rateEpisode, skipCheck } from './lib/conditionCheck.js'
import { addedMoments, savedWords } from './lib/quickLog.js'
import { MomentDetails } from './components/DayRail.jsx'
import { workOff, withWorkOff, setWorkOffSkips, unsureKey } from './lib/timeOff.js'
import { splitMins } from './lib/fitDay.js'
import { stepOnDay, stepDates, tickedWithIt, tickedByHand, stepsWait, stillOn } from './lib/stepList.js'
import { insideIds, nestedWithLast } from './lib/nestedSteps.js'
import { getStepTimes } from './lib/storage.js'
import { usualTotalMins } from './lib/stepTimer.js'
import { medsToMark } from './lib/medName.js'
import { coverageOf } from './lib/coverage.js'
import { withLast, withHeld, waits } from './lib/fromLast.js'
import { hasOwnSteps } from './lib/autoBlocks.js'
import { DEFAULT_ABSENCE_RULE, normalizeRule, checkInGap } from './lib/absence.js'
import { loadPresence, startPresence, markAbsenceHandled, markAbsenceLater } from './lib/presence.js'
import { runMigrationIfNeeded, seedCategoriesIfNeeded } from './lib/migrate.js'
import {
  registerLabelMeta, registerRecordFolders, normalizeLabelMeta,
  syncTaskEntries, removeTaskEntries, mergeFolders as mergeRecordFolders, remapLabelFolders,
} from './lib/labels.js'
import { sortLabels, applyOrder, orderChanges, registerLabelReorder, registerLabelAdd, registerLabelEdit } from './lib/labelOrder.js'
import { ACCENT_COLORS } from './lib/trackers.js'
import TaskMenuSettings from './components/TaskMenuSettings.jsx'

import Today       from './components/Today.jsx'
import { SongPrefs } from './components/NowPlaying.jsx'
import Calendar    from './components/Calendar.jsx'
import Notes       from './components/Notes.jsx'
import Edits       from './components/Edits.jsx'
import History     from './components/History.jsx'
import VersionHistory from './components/VersionHistory.jsx'
import RecurringTasksManager from './components/RecurringTasksManager.jsx'
import ExternalCalendars from './components/ExternalCalendars.jsx'
import Insights from './components/Insights.jsx'
import Informatics from './components/Informatics.jsx'
import DaybreakSettings from './components/DaybreakSettings.jsx'
import CallYou from './components/CallYou.jsx'
import { WardrobePage } from './components/Wardrobe.jsx'
import BloomWellness from './components/BloomWellness.jsx'
import ArtStudio from './components/ArtStudio.jsx'
import { loadOverrides, isAdmin } from './lib/art.js'
import { authEnabled, getCurrentUser, isSessionUnverified, signOut } from './lib/auth.js'
import { refreshCalendar, loadCachedCalendar, clearCachedCalendar, eventsToSpans } from './lib/calendars.js'
import { importedKey, importedOn, assumedDuration } from './lib/importedTasks.js'
import { applyCalendarChange, rememberRemoved, forgetRemoved, pruneRemoved, canPutBack, asSubscription } from './lib/calendarList.js'
import { pastValues } from './lib/versions.js'
import { foldersBack } from './lib/fxFolders.js'
import { eventsFor, useFollowUp } from './components/FollowUp.jsx'
import { useFocusRuns } from './lib/focusRuns.js'
import { computeEntries } from './lib/insights.js'
import { tagPeople } from './lib/people.js'
import { useMissWhy } from './components/MissWhy.jsx'
import ThoughtsBoard from './components/ThoughtsBoard.jsx'
import Papers from './components/Papers.jsx'
import McatReport from './components/McatReport.jsx'
import NotificationsSettings from './components/NotificationsSettings.jsx'
import Connections from './components/Connections.jsx'
import { FoodPhotoSettings } from './components/FoodPhoto.jsx'
import SearchOverlay, { SearchIcon } from './components/SearchOverlay.jsx'
import { registerServiceWorker, syncReminders, notifyArrival, getDefaultLeads, setExtraReminders, EXTRA_REMINDERS_EVENT } from './lib/notifications.js'
import SyncStatus from './components/SyncStatus.jsx'
import { isOnline, pendingCount } from './lib/offline.js'
import { ensureBackgroundPush, syncScheduledPushesDebounced } from './lib/push.js'
import { buildLabelModel, historyFromData } from './lib/predictLabel.js'
import { geolocationSupported, watchArrivals, distanceMeters } from './lib/geofence.js'
import { usualTrips, leaveReminders } from './lib/leaveTimes.js'
import { placeHooksAvailable, fetchPlaceEvents, fetchCheckins, placeStamps, checkinStops, locatedStamps } from './lib/placeHooks.js'
import { TRIP_FRESH_MS } from './lib/placeStamps.js'
import { tripMode, modeMeta, RIDE_EVENT } from './lib/ride.js'
import { appSessions, firstUseOn } from './lib/usage.js'
import { routineBlocksPlan } from './lib/routineBlocks.js'
import { guessFixed, isFixed } from './lib/fixed.js'
import { cleanDuring } from './lib/during.js'
import { placeOf } from './lib/placeClash.js'
import { pullDayMoves, pushDayMoves, dayMovesPulled, DAY_MOVES_EVENT } from './lib/dayMoves.js'
import { fridayRepairPlan, fridayEventPins, FRIDAY, FRIDAY_PINS_KEY, REPAIR_KEY } from './lib/fridayRepair.js'
import { startBloomUse, pullBloomUse, bloomUseNow, BLOOM_USE_EVENT } from './lib/bloomUse.js'
import { bloomAppSessions } from './lib/bloomUsePure.js'
import { getSavedPlaces, getRecentPlaces, onSavedPlaces } from './lib/places.js'
import { startVisitTracking, setExtraPlaces, setCheckinStops, getVisits, VISITS_EVENT } from './lib/visits.js'
import { LIFELOG_EVENT, loadLifelog, isMedSync, getMedIds, setMedTask, setDayNote, getDayNote, snapshot as lifelogSnapshot } from './lib/lifelog.js'
import { nightMins } from './lib/dayMovesPure.js'
import { doseTakenMins } from './lib/doseTime.js'
import { noteKey, doseMarks, dosePlan } from './lib/lifelogPure.js'
import { doseRecords, doseAnswer, doseId, ownDoseSteps } from './lib/doseRecords.js'
import { NOT_DONE_LABEL, saidNotDone, missedBelow } from './lib/notDone.js'
import { eveningDone } from './lib/goodnight.js'
import { DONE_ICON_EVENT } from './lib/doneIcon.js'
import { MedDue, useUnticked, announceMedSkip } from './components/MedCare.jsx'
import { pendingMedChecks, dayKey, askAgainAt, plannedMins, moveDose, putDoseBack, takeNow } from './lib/medCheck.js'
import { DOSE_ANSWER_EVENT } from './components/DoseCant.jsx'
import { reviewLocatedTasks, lineUp, suggestTaskPlaces, DEFAULT_TASK_MINS } from './lib/locationCheck.js'
import { loadInbox, inboxSnapshot, addToInbox, removeFromInbox, decide, INBOX_EVENT } from './lib/inbox.js'
import { activeFocusPause, finalInsightEnd, observedInsightEnd, insightAutoBands, temporaryInsightExclusions } from './lib/insightSchedule.js'
import { isInboxTask, publishInboxTasks } from './lib/inboxTasks.js'
import { useTodoCatcher } from './lib/useTodoCatcher.js'
import { inboxSinceOnChange, inboxCheer } from './lib/inboxWait.js'
import { isAlreadyOver, shouldBackfillSchedule } from './lib/alreadyOver.js'
import { usualLeaveMins } from './lib/offWork.js'
import { spotName, PLACE_NAMES_EVENT } from './lib/placeNames.js'
import { inboxOffer, didYouDoAsk } from './components/LocationPanel.jsx'
import { DidItHappen, useMindWatch, openMindSettings } from './components/Mind.jsx'
import { AskClose } from './components/PromptCheckIn.jsx'
import { rankLines } from './lib/oneLine.js'
import { elsewhereDuring } from './lib/placeLog.js'
import { useLifelogVersion } from './components/DayNote.jsx'
import { Glyph } from './lib/glyphs.jsx'
import Customization from './components/Customization.jsx'
import InboxCheer from './components/InboxCheer.jsx'
import { getFontPref, setFontPref, applyFont, getThemePref, setThemePref, applyTheme,
  getCustomColor, setCustomColor,
  getLayoutPref, setLayoutPref, applyLayout, getSoundEnabled, setSoundEnabled,
  getMotions, setMotions,
  getSeasonPref, setSeasonPref, applyLook, resolveSeason,
  getBackgroundPref, setBackgroundPref, applyBackground,
  getCustomBackground, setCustomBackground,
  getMobileBackgroundPref, setMobileBackgroundPref,
  getMobileCustomBackground, setMobileCustomBackground, applySavedAppearance } from './lib/appearance.js'
import { hydratePrefs, pushPrefs, reconcileBackgroundImages, pushBackgroundImage } from './lib/prefs.js'
import { RECURRING_FILTER_EVENT } from './lib/viewFilter.js'
import SeasonalEffects from './components/SeasonalEffects.jsx'
import { WeatherGround } from './components/AppWeather.jsx'
import { drawn } from './lib/motion.js'
import ScreenGuard from './components/ScreenGuard.jsx'
import { useSwipeNav } from './lib/swipeNav.js'
import ScrollJump from './components/ScrollJump.jsx'
import PagePlace, { openingAnItem } from './components/PagePlace.jsx'

// Build id baked in at build time (see vite.config.js). Shown in Settings so
// it's obvious on-device which version is actually running after a deploy.
const BUILD_ID = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev'

// Today's date as a YYYY-MM-DD string (local time), matching how dates are
// stored on commitments/recurring rows everywhere else in the app.
function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

// Routine groups tasks can be filed under. Each carries a soft "film" tint that
// washes behind its tasks on the timeline (pink morning, blue night by default).
// Users can rename/add/delete these; these two are just the initial seed.
const DEFAULT_ROUTINES = [
  { id:'morning', name:'Morning routine', tint:'#FBE79E' },
  { id:'night',   name:'Night routine',   tint:'#BBD5F0' },
]
// Old seed tints we quietly upgrade on load (so an existing morning routine
// still on the original pink picks up the new pale yellow, without touching a
// tint the user has since customized).
const LEGACY_ROUTINE_TINTS = { morning: '#F9C9D9' }

// Every page. The menu (the side menu on a phone, the row of tabs on a computer)
// lists the ones without `off`, in this order, with a gap before `gap`. The
// others are reached where their job is done: Saved tasks from + on Today, and
// the rest from Settings. They stay pages, so search and a bottom bar
// button kept from before still open them.
const TABS = [
  { id:'today',       label:'Today',       glyph:'list' },
  { id:'calendar',    label:'Calendar',    glyph:'grid' },
  { id:'thoughts',    label:'Thoughts',    glyph:'bulb' },
  { id:'wellness',    label:'Wellness',    glyph:'flower' },
  { id:'informatics', label:'Insights',    glyph:'chart' },
  { id:'papers',      label:'Papers',      glyph:'headphones', gap:true },
  { id:'mcat',        label:'MCAT',        glyph:'gradcap' },
  { id:'taskmenu',    label:'Saved tasks', glyph:'clipboard', off:true },   // not a page: opens the list on Today (see setTab)
  { id:'recurring',   label:'Recurring',   glyph:'repeat', off:true },
  { id:'events',      label:'Events',      glyph:'ticket', off:true },      // not a page: opens Events & time off on Calendar (see setTab)
  { id:'records',     label:'Records',     glyph:'book', off:true },
]
const MENU_TABS = TABS.filter(t => !t.off)

// ── Customizable bottom bar (mobile) ───────────────────────────
// The phone bottom bar is a user-arranged list of destinations, dragged in
// from the side menu and dragged off to remove. It holds any tab plus the
// special 'settings' entry (opens the Settings drawer). Stored device-local,
// like the last-open tab. Default: Calendar · Timeline · Thoughts.
const BOTTOM_BAR_KEY = 'bloom_bottom_bar'
const DEFAULT_BOTTOM_BAR = ['calendar', 'today', 'thoughts']
const BAR_VALID = new Set([...TABS.map(t => t.id), 'settings'])
// The bottom bar keeps its own shorter vocabulary for a couple of tabs, so it
// reads the way it always has even though the side menu uses the full names.
const BAR_LABELS = { today: 'Timeline' }
function barItemMeta(id) {
  if (id === 'settings') return { id, label: 'Settings', glyph: null, settings: true }
  const t = TABS.find(x => x.id === id)
  const label = BAR_LABELS[id] || (t ? t.label : id)
  return { id, label, glyph: t ? t.glyph : 'list' }
}
function loadBottomBar() {
  try {
    const v = JSON.parse(localStorage.getItem(BOTTOM_BAR_KEY) || 'null')
    if (Array.isArray(v)) {
      const seen = new Set()
      const clean = v.filter(id => BAR_VALID.has(id) && !seen.has(id) && seen.add(id))
      if (clean.length) return clean
    }
  } catch {}
  return [...DEFAULT_BOTTOM_BAR]
}
function saveBottomBar(items) {
  try { localStorage.setItem(BOTTOM_BAR_KEY, JSON.stringify(items)) } catch {}
}

// ── Account panel (Settings → Account) ─────────────────────────
// Shows who's signed in and a sign-out button. Only rendered when Supabase-
// backed accounts are enabled (see src/lib/auth.js).
function AccountPanel() {
  const user = getCurrentUser()
  const [busy, setBusy] = useState(false)
  // True when we're running on the account this device remembers, because there
  // was no connection to confirm the session with. Worth saying plainly — the
  // app is fully usable, it just hasn't checked in with the server yet.
  const unverified = isSessionUnverified()
  const out = async () => {
    if (busy) return
    setBusy(true)
    try { await signOut() } catch (e) { alert(e?.message || 'Could not sign out.'); setBusy(false) }
    // On success the auth listener swaps the app for the login screen.
  }
  return (
    <div>
      <div style={{ fontSize:13, color:'var(--text)', marginBottom:6 }}>Signed in as</div>
      <div style={{ fontSize:15, fontWeight:700, color:'var(--forest)', marginBottom: unverified ? 10 : 16, overflowWrap:'anywhere' }}>{user?.email || 'your account'}</div>
      {unverified && (
        <div style={{ fontSize:12, color:'#8A5A00', background:'#FFF4E5', border:'1px solid #F5D9AE', borderRadius:10, padding:'9px 12px', marginBottom:16, lineHeight:1.45 }}>
          Working offline from this device’s saved sign-in. Everything you do is kept here and syncs when you’re back online.
        </div>
      )}
      <button onClick={out} disabled={busy}
        style={{ padding:'12px 20px', borderRadius:12, border:'1px solid var(--border)', background:'white', color:'var(--coral)',
          cursor: busy ? 'default' : 'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:700, fontSize:14 }}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
      <div style={{ fontSize:11.5, color:'var(--muted)', marginTop:14, lineHeight:1.5 }}>
        Your planner, hours and expense records are private to this account.
      </div>
    </div>
  )
}

// A day's moved times on this device, and minutes as 'HH:MM'.
const readShifts = (date) => { try { return JSON.parse(localStorage.getItem('vivian_timeshift_' + date) || '{}') || {} } catch { return {} } }
const hhmmOf = (mins) => `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`

// ── Settings Drawer ────────────────────────────────────────────
function SettingsDrawer({ open, onClose, daybreak = null, pushUndo, settingsTab, setSettingsTab, notes, updateNotes, events, commitments, recurring, locatedCount, changeHistory, undoChange, clearChangeHistory, connect, settingsFocus, externalCalendars, calendarStatuses, addCalendar, toggleCalendar, removeCalendar, refreshOneCalendar, updateCalendar, removedCalendars, putBackCalendar, font, setFont, theme, setTheme, season, setSeason, customColor, setCustom, background, setBackground, customBg, setCustomBg, mobileBackground, setMobileBackground, mobileCustomBg, setMobileCustomBg, layout, setLayout, soundOn, setSound, motions, pickMotions, admin, persistArt, onOpenPage }) {
  const scroller = useRef(null)
  // The page behind stays still, so a swipe always moves Settings and never the page under it.
  useEffect(() => {
    if (!open) return
    document.documentElement.classList.add('settings-open')
    return () => document.documentElement.classList.remove('settings-open')
  }, [open])
  // Each section opens at its top, not as far down as the last one was.
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0 }, [settingsTab])
  if (!open) return null
  // One list, in groups. Everything is one tap from it, and "Settings" at the
  // bottom comes back to it. A `true` at the end is a whole page: tapping it
  // leaves Settings for that page.
  const GROUPS = [
    ['You', [
      ['you','Your name','and pronouns'],
      ['daybreak','Morning & night','and weather'],
      ['wardrobe','Wardrobe','your clothes'],
      ['foodphotos','Food','AI for calories'],
    ]],
    ['Planner', [
      ['reminders','Reminders','and saved places'],
      ['calendars','Calendars','Google, Apple, Outlook'],
      ['recurring','Recurring','repeating tasks', true],
      ['records','Records','money, hours, miles', true],
      ['taskmenu','Task editor rows',''],
    ]],
    ['App', [
      ['customize','Look','theme, motion, font'],
      ['connections','Connections','music, websites, phone'],
      ...(authEnabled ? [['account','Account','']] : []),
      // Owner-only: upload custom art to replace the code-drawn creatures/props.
      ...(admin ? [['artstudio','Art studio','']] : []),
    ]],
    ['Looking back', [
      ['history','Undo history',''],
      ['versions','Saved versions','backups'],
      ['edits','What changed in Bloom',''],
      // The old scratch page (Thoughts took over): only while there is still writing on it.
      ...(notes?.trim() ? [['notes','Notes','old scratch page']] : []),
    ]],
  ]
  const here = GROUPS.flatMap(g => g[1]).find(x => x[0] === settingsTab)
  return (
    <>
      <div onClick={onClose} style={{ position:'fixed', inset:0, background:'var(--film)', zIndex:400 }} />
      <div style={{ position:'fixed', top:0, right:0, bottom:0, width:Math.min(520, window.innerWidth), background:'var(--cream)', zIndex:500, display:'flex', flexDirection:'column', boxShadow:'-8px 0 40px rgba(0,0,0,.2)' }}>
        {/* Header — title only; you leave via the bottom bar, not a top ✕. */}
        <div style={{ background:'var(--forest)', padding:'max(18px, calc(env(safe-area-inset-top) + 14px)) 22px 16px', flexShrink:0 }}>
          <div className="serif" style={{ color:'var(--green-light)', fontSize:23, fontWeight:600, lineHeight:1.1 }}>Settings</div>
          {here && <div style={{ color:'var(--green-light)', opacity:.65, fontSize:12.5, marginTop:3 }}>{here[1]}</div>}
        </div>
        {/* Scrollable content */}
        <ScrollJump key={settingsTab} box={scroller} alone />
        <div ref={scroller} data-testid="settings-scroll" style={{ flex:1, minHeight:0, overflowY:'auto', overscrollBehavior:'contain', WebkitOverflowScrolling:'touch' }}>
          <div style={{ padding:'20px 24px' }}>
            {!here && (
              <div data-testid="settings-list" className="set-list">
                {GROUPS.map(([name, rows]) => (
                  <section key={name}>
                    {name && <h3>{name}</h3>}
                    <div className="set-group">
                      {rows.map(([id, label, hint, page]) => (
                        <button key={id} type="button" onClick={() => page ? onOpenPage(id) : setSettingsTab(id)}>
                          <b>{label}</b><span>{hint}</span><i aria-hidden="true">›</i>
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
            {settingsTab==='customize'  && <Customization font={font} onFont={setFont} theme={theme} onTheme={setTheme} season={season} onSeason={setSeason} customColor={customColor} onCustomColor={setCustom} background={background} onBackground={setBackground} customBackground={customBg} onCustomBackground={setCustomBg} mobileBackground={mobileBackground} onMobileBackground={setMobileBackground} mobileCustomBackground={mobileCustomBg} onMobileCustomBackground={setMobileCustomBg} layout={layout} onLayout={setLayout} soundOn={soundOn} onSound={setSound} motions={motions} onMotions={pickMotions} onDoneIcon={pushPrefs} />}

            {settingsTab==='reminders'  && <NotificationsSettings events={events} commitments={commitments} recurring={recurring} locatedCount={locatedCount} pushUndo={pushUndo} />}
            {settingsTab==='connections' && <Connections music={connect} focus={settingsFocus} pushUndo={pushUndo} />}
            {settingsTab==='calendars'  && <ExternalCalendars calendars={externalCalendars} statuses={calendarStatuses} onAdd={addCalendar} onToggle={toggleCalendar} onRemove={removeCalendar} onRefresh={refreshOneCalendar} onUpdate={updateCalendar} removed={removedCalendars} onPutBack={putBackCalendar} />}
            {settingsTab==='foodphotos' && <FoodPhotoSettings />}
            {settingsTab==='wardrobe' && <WardrobePage closet={daybreak?.closet} />}
            {settingsTab==='you' && <CallYou key={daybreak?.you ? 'on' : 'off'} you={daybreak?.you} onYou={daybreak?.onYou} />}
            {settingsTab==='daybreak' && <DaybreakSettings daybreak={daybreak} />}
            {settingsTab==='taskmenu'   && <TaskMenuSettings />}
            {settingsTab==='notes'      && <Notes notes={notes} updateNotes={updateNotes} />}
            {settingsTab==='history'    && <History history={changeHistory} onUndo={undoChange} onClear={clearChangeHistory} />}
            {settingsTab==='versions'   && <VersionHistory />}
            {settingsTab==='edits'      && <Edits />}
            {settingsTab==='account'    && <AccountPanel />}
            {settingsTab==='artstudio' && admin && <ArtStudio persistArt={persistArt} />}
          </div>
          <div style={{ padding:'4px 24px 20px', textAlign:'center', fontSize:11, color:'var(--muted)' }}>
            Bloom · build {BUILD_ID}
          </div>
        </div>
{/* Bottom bar: back to the list, or Done to leave. */}
        <nav style={{ flexShrink:0, display:'flex', alignItems:'stretch', gap:6, background:'white', borderTop:'1px solid var(--border)', boxShadow:'0 -6px 20px rgba(60,72,88,.06)', padding:'8px 8px calc(8px + env(safe-area-inset-bottom))' }}>
          <div style={{ flex:1, minWidth:0 }}>
            {here && <button type="button" className="set-back" data-testid="settings-back" onClick={() => setSettingsTab('home')}>‹ Settings</button>}
          </div>
          <button onClick={onClose} aria-label="Close settings"
            style={{ flexShrink:0, border:'none', cursor:'pointer', borderRadius:12, padding:'7px 14px 6px', background:'var(--forest)', color:'var(--green-light)',
              display:'flex', flexDirection:'column', alignItems:'center', gap:3, fontFamily:'DM Sans,sans-serif' }}>
            <Glyph id="check" size={20} />
            <span style={{ fontSize:10, fontWeight:700, whiteSpace:'nowrap' }}>Done</span>
          </button>
        </nav>
      </div>
    </>
  )
}

// A simple 3-line "menu" icon for the mobile header hamburger.
function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" aria-hidden="true">
      <line x1="4" y1="7"  x2="20" y2="7"  />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </svg>
  )
}

// ── Line icons for the Structured-style bottom bar ─────────────
const svgProps = { viewBox:'0 0 24 24', width:23, height:23, fill:'none', stroke:'currentColor', strokeWidth:1.9, strokeLinecap:'round', strokeLinejoin:'round', 'aria-hidden':true }
// Settings = gear.
function GearIcon() {
  return (<svg {...svgProps}><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>)
}
// The icon for a bottom-bar entry — the gear for Settings, otherwise the tab's
// own glyph (same set the side menu uses).
function BottomBarGlyph({ id, size = 22 }) {
  if (id === 'settings') return <GearIcon />
  return <Glyph id={barItemMeta(id).glyph} size={size} />
}
// ── Mobile side-nav drawer ─────────────────────────────────────
// Slides in from the left on phones: tap the menu button, or swipe right
// anywhere to bring it in and left to put it away (lib/swipeNav.js). Always rendered so it can animate;
// the `.open` class drives the slide + scrim fade, and it's display:none on
// desktop (where the horizontal tab bar is used instead). Hold a row to carry
// it down to the bottom bar.
function MobileNav({ open, onOpen, onClose, tab, setTab, onOpenSettings, bind, dragging }) {
  const nav = useRef(null), scrim = useRef(null)
  useSwipeNav({ nav, scrim, open, busy: dragging, onOpen, onClose })
  const go = (id) => { setTab(id); onClose() }
  return (
    <>
      <div ref={scrim} className={`mobile-nav-scrim ${open ? 'open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside ref={nav} className={`mobile-nav ${open ? 'open' : ''}`} aria-hidden={!open}>
        <div className="mobile-nav-head">
          <div className="serif mobile-nav-brand">Bloom</div>
          <button className="mobile-nav-close" onClick={onClose} aria-label="Close menu">✕</button>
        </div>
        <nav className="mobile-nav-list">
          {MENU_TABS.map(t => (
            <div key={t.id} className={`mobile-nav-item ${tab===t.id ? 'active' : ''}${t.gap ? ' gap' : ''}`}>
              <button className="mobile-nav-item-main" aria-current={tab===t.id ? 'page' : undefined} onClick={() => go(t.id)} {...bind(t.id, 'menu', 'row')}>
                <span className="mobile-nav-icon"><Glyph id={t.glyph} size={21} /></span>
                <span className="mobile-nav-label">{t.label}</span>
              </button>
            </div>
          ))}
        </nav>
        <div className="mobile-nav-item mobile-nav-settings-row">
          <button className="mobile-nav-item-main" onClick={() => { onClose(); onOpenSettings() }} {...bind('settings', 'menu', 'row')}>
            <span className="mobile-nav-icon"><GearIcon /></span>
            <span className="mobile-nav-label">Settings</span>
          </button>
        </div>
        <div className="mobile-nav-tip">Hold and drag a page to your bottom bar.</div>
      </aside>
    </>
  )
}

export default function App() {
  // Remember the last tab you were on across reloads — purely a local UI
  // preference, not synced data, so plain localStorage is enough.
  const [tab, setShownTab] = useState(() => {
    try {
      const saved = localStorage.getItem('vivian_last_tab')
      if (saved === 'taskmenu') return 'today'   // it was a page once; openSaved below opens the list
      if (saved === 'events') return 'calendar'
      return TABS.some(t => t.id === saved) ? saved : 'today'
    } catch { return 'today' }
  })
  // Saved tasks is one list, in the + sheet on Today. Every way to it (the
  // bottom bar, search, the page left open last time) ends here.
  const [openSaved, setOpenSaved] = useState(() => {
    try { return localStorage.getItem('vivian_last_tab') === 'taskmenu' } catch { return false }
  })
  // Events and time off are a sheet on Calendar, reached the same way.
  const [openEvents, setOpenEvents] = useState(false)
  const setTab = useCallback(id => {
    setOpenSaved(id === 'taskmenu'); setOpenEvents(id === 'events')
    setShownTab(id === 'taskmenu' ? 'today' : id === 'events' ? 'calendar' : id)
  }, [])
  useEffect(() => {
    try { localStorage.setItem('vivian_last_tab', tab) } catch {}
  }, [tab])
  // Papers stays mounted once opened (hidden, not unmounted, on other tabs) so
  // a paper keeps playing while you use the rest of Bloom.
  const [papersMounted, setPapersMounted] = useState(tab === 'papers')
  useEffect(() => { if (tab === 'papers') setPapersMounted(true) }, [tab])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsFocus, setSettingsFocus] = useState(null)   // a part of a Settings section to bring into view
  const [insightsNonce, setInsightsNonce] = useState(0)      // remounts Insights so it opens on a view search picked
  const [settingsTab,  setSettingsTab]  = useState('home')
  const openSettings = () => { setSettingsFocus(null); setSettingsTab('home'); setSettingsOpen(true) }   // the gear always starts at the list
  // Owner-only art-upload gate (see lib/art.js). `?admin=1` in the URL turns it
  // on for this device; read once at mount so the Art Studio section only shows
  // for the owner. Read-only for everyone else — the rendering path is identical.
  const [admin] = useState(isAdmin)
  // Appearance — device-local font + accent theme. main.jsx applies the saved
  // values before first paint; these setters keep the live app in step.
  const [font,   setFontState]   = useState(getFontPref)
  const [theme,  setThemeState]  = useState(getThemePref)
  const [season, setSeasonState] = useState(getSeasonPref)
  const [layout, setLayoutState] = useState(getLayoutPref)
  const [soundOn,setSoundState]  = useState(getSoundEnabled)
  // Ambient seasonal motion (falling leaves / petals / snow / bubbles) on/off.
  const [motions,setMotionState] = useState(getMotions)
  // Arrival-started recurring occurrences (device-local): occKey → timestamp.
  // A recurring task with a location auto-starts on arrival like a one-off, but
  // per-day, so it needs its own started map keyed by occurrence.
  const [occStarted, setOccStarted] = useState(() => {
    try { return JSON.parse(localStorage.getItem('bloom_occ_started') || '{}') } catch { return {} }
  })
  // …and when you left: a located block (Work) ends when you leave its place.
  const [occEnded, setOccEnded] = useState(() => {
    try { return JSON.parse(localStorage.getItem('bloom_occ_ended') || '{}') } catch { return {} }
  })
  // Check-ins and arrivals/departures sent by iPhone Shortcuts automations
  // while Bloom was closed (see lib/placeHooks.js). The places they're matched
  // to are your saved and recent places plus the ones tasks are tagged with.
  const [placeEvents, setPlaceEvents] = useState([])
  const [placeEventsRead, setPlaceEventsRead] = useState(!placeHooksAvailable)
  const [placeList, setPlaceList] = useState(() => [...getSavedPlaces(), ...getRecentPlaces()])
  useEffect(() => onSavedPlaces(() => setPlaceList([...getSavedPlaces(), ...getRecentPlaces()])), [])
  // Each setter mirrors the choice to the synced prefs blob (pushPrefs), so the
  // look & settings follow the user to their other devices.
  const setFont    = useCallback(v  => { setFontState(v);    setFontPref(v);    applyFont(v);   pushPrefs() }, [])
  // Accent: 'season' follows the active season; a preset id or 'custom' overrides.
  // applyLook re-lays the season banner + the resolved accent in one go.
  const setTheme   = useCallback(v  => { setThemeState(v);   setThemePref(v);   applyLook(getSeasonPref(), v); pushPrefs() }, [])
  // Season drives the banner + ambient motion (and the accent when following it).
  const setSeason  = useCallback(v  => { setSeasonState(v);  setSeasonPref(v);  applyLook(v, getThemePref()); pushPrefs() }, [])
  const [customColor, setCustomColorState] = useState(getCustomColor)
  // Picking a custom color stores it, switches the accent to 'custom', and
  // re-derives every surface from that one color (banner stays season-driven).
  const setCustom  = useCallback(hex => { setCustomColorState(hex); setCustomColor(hex); setThemeState('custom'); setThemePref('custom'); applyLook(getSeasonPref(), 'custom'); pushPrefs() }, [])
  // Optional decorative background illustration (built-in scene or an upload).
  // Chosen independently for desktop and mobile (portrait phones); CSS picks
  // which layer shows by viewport. applyBackground() re-reads both saved prefs.
  const [background, setBackgroundState] = useState(getBackgroundPref)
  const [customBg, setCustomBgState] = useState(getCustomBackground)
  const [mobileBackground, setMobileBackgroundState] = useState(getMobileBackgroundPref)
  const [mobileCustomBg, setMobileCustomBgState] = useState(getMobileCustomBackground)
  const setBackground = useCallback(id => { setBackgroundState(id); setBackgroundPref(id); applyBackground(); pushPrefs() }, [])
  // The uploaded image itself rides its own synced kv_store row (pushBackground-
  // Image), separate from the pref blob (pushPrefs) which only carries the
  // choice id — so a big photo syncs across devices without bloating that blob.
  const setCustomBg   = useCallback(uri => { setCustomBackground(uri); setCustomBgState(uri); setBackgroundState('custom'); setBackgroundPref('custom'); applyBackground(); pushPrefs(); pushBackgroundImage('bloom_bg_custom') }, [])
  const setMobileBackground = useCallback(id => { setMobileBackgroundState(id); setMobileBackgroundPref(id); applyBackground(); pushPrefs() }, [])
  const setMobileCustomBg   = useCallback(uri => { setMobileCustomBackground(uri); setMobileCustomBgState(uri); setMobileBackgroundState('custom'); setMobileBackgroundPref('custom'); applyBackground(); pushPrefs(); pushBackgroundImage('bloom_bg_custom_mobile') }, [])
  const setLayout  = useCallback(v  => { setLayoutState(v);  setLayoutPref(v);  applyLayout(v); pushPrefs() }, [])
  const setSound   = useCallback(on => { setSoundState(on);  setSoundEnabled(on); pushPrefs() }, [])
  // Ambient motion toggle — flips the drifting particles without touching the
  // season's banner/accent. SeasonalEffects renders nothing when this is off.
  const pickMotions = useCallback(list => { setMotionState(list); setMotions(list); pushPrefs() }, [])

  // ── Customizable mobile bottom bar ───────────────────────────
  // `barItems` is the ordered list of destinations shown in the phone bottom
  // bar. Items are dragged in from the side menu and dragged off to remove;
  // stored device-local like the last-open tab.
  const [barItems, setBarItems] = useState(loadBottomBar)
  const persistBar = useCallback((next) => { setBarItems(next); saveBottomBar(next) }, [])
  // Live drag state for render (the ghost + drop preview); a ref mirrors it so
  // the commit on pointer-up reads the latest without a stale closure.
  const [drag, setDrag] = useState(null)
  const dragLive = useRef(null)     // mirror of `drag` for commit
  const dragPending = useRef(null)  // the in-flight press (may not be a drag yet)
  // How tall a slice of the bottom of the screen counts as "over the bar" when
  // deciding a drop — generous so dropping is forgiving.
  const BAR_DROP_H = 96
  const computeZone = useCallback((x, y, baseLen) => {
    const overBar = y >= (window.innerHeight - BAR_DROP_H)
    if (!overBar) return { overBar: false, index: null }
    const slots = baseLen + 1
    const slotW = window.innerWidth / slots
    const index = Math.max(0, Math.min(baseLen, Math.floor(x / slotW)))
    return { overBar: true, index }
  }, [])
  const startDragNow = (id, source, x, y) => {
    const d = { id, source, x, y, overBar: false, index: null, removing: false }
    dragLive.current = d
    setDrag(d)
    try { document.body.style.userSelect = 'none' } catch {}
    try { navigator.vibrate && navigator.vibrate(8) } catch {}
  }
  const commitDrag = (cancel = false) => {
    const d = dragLive.current
    dragLive.current = null
    setDrag(null)
    try { document.body.style.userSelect = '' } catch {}
    if (!d || cancel) return
    const base = barItems.filter(x => x !== d.id)
    if (d.overBar) {
      const idx = Math.max(0, Math.min(base.length, d.index ?? base.length))
      persistBar([...base.slice(0, idx), d.id, ...base.slice(idx)])
    } else if (d.source === 'bar' && base.length >= 1) {
      persistBar(base)   // dragged off the bar → remove (keep at least one)
    }
    // A menu item dropped off the bar just cancels — nothing changes.
  }
  const beginPress = (e, id, source, mode) => {
    if (e.button != null && e.button !== 0) return
    const pid = e.pointerId, sx = e.clientX, sy = e.clientY, el = e.currentTarget
    const p = { id, source, mode, startX: sx, startY: sy, active: false, timer: null, el, pointerId: pid }
    // A drag only begins after a short press, so a tap still opens the page and
    // a swipe or scroll that starts here is left alone. 'hold' (the bar's own
    // buttons) opens on the lift; 'row' (the side menu) leaves that to its click.
    {
      p.timer = setTimeout(() => {
        const cur = dragPending.current
        if (!cur || cur.pointerId !== pid) return
        cur.active = true
        try { el.setPointerCapture(pid) } catch {}
        startDragNow(id, source, sx, sy)
      }, mode === 'row' ? 350 : 240)
    }
    dragPending.current = p
  }
  const movePress = (e) => {
    const p = dragPending.current
    if (!p || p.pointerId !== e.pointerId) return
    if (!p.active) {
      const moved = Math.abs(e.clientX - p.startX) > 7 || Math.abs(e.clientY - p.startY) > 7
      if (moved) { clearTimeout(p.timer); dragPending.current = null }  // a scroll or swipe, not a drag
      return
    }
    e.preventDefault()
    const base = barItems.filter(x => x !== p.id)
    const zone = computeZone(e.clientX, e.clientY, base.length)
    const removing = p.source === 'bar' && !zone.overBar
    const d = { id: p.id, source: p.source, x: e.clientX, y: e.clientY, overBar: zone.overBar, index: zone.index, removing }
    dragLive.current = d
    setDrag(d)
  }
  const endPress = (e) => {
    const p = dragPending.current
    if (!p || p.pointerId !== e.pointerId) return
    if (p.timer) clearTimeout(p.timer)
    const wasActive = p.active
    dragPending.current = null
    if (!wasActive) {
      if (p.mode === 'hold') onTapItem(p.id, p.source)  // a plain tap on a bar button
      return
    }
    try { p.el.releasePointerCapture(p.pointerId) } catch {}
    if (p.mode === 'row') eatClick()
    commitDrag()
  }
  const cancelPress = (e) => {
    const p = dragPending.current
    if (!p || (e && p.pointerId !== e.pointerId)) return
    if (p.timer) clearTimeout(p.timer)
    if (p.active) commitDrag(true)
    dragPending.current = null
  }
  // The click that follows a lift, dropped: the lift already did its job.
  const eatClick = () => {
    const eat = e => { e.stopPropagation(); e.preventDefault() }
    window.addEventListener('click', eat, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', eat, true), 400)
  }
  const onTapItem = (id, source) => {
    if (id === 'settings') { if (source === 'menu') setNavOpen(false); openSettings(); return }
    // The bar acts as the finger lifts, and the list opens over it: without this
    // the same tap's click would land on the list's own bottom button.
    if (id === 'taskmenu' || id === 'events') eatClick()
    setSettingsOpen(false); setTab(id)
    if (source === 'menu') setNavOpen(false)
  }
  const bindDrag = useCallback((id, source, mode) => ({
    onPointerDown: (e) => beginPress(e, id, source, mode),
    onPointerMove: (e) => movePress(e),
    onPointerUp:   (e) => endPress(e),
    onPointerCancel: (e) => cancelPress(e),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [barItems])

  // On load, pull the synced look & view prefs and apply them so this device
  // matches the others. localStorage already gave an instant look pre-paint;
  // this reconciles to the shared source of truth and re-syncs React state.
  useEffect(() => {
    let alive = true
    let lastPull = 0
    const pull = (isFirst) => {
      lastPull = Date.now()
      hydratePrefs().then(changed => {
        if (!alive) return
        if (changed) {
          setFontState(getFontPref()); setThemeState(getThemePref()); setSeasonState(getSeasonPref())
          setCustomColorState(getCustomColor()); setBackgroundState(getBackgroundPref()); setCustomBgState(getCustomBackground())
          setMobileBackgroundState(getMobileBackgroundPref()); setMobileCustomBgState(getMobileCustomBackground())
          setLayoutState(getLayoutPref()); setSoundState(getSoundEnabled())
          setMotionState(getMotions())
          try { window.dispatchEvent(new Event(DONE_ICON_EVENT)) } catch {}
          applySavedAppearance()   // re-apply theme/season/background/font/layout from the hydrated values
          // Nudge components that read their own device-local stores to refresh.
          try { window.dispatchEvent(new Event(RECURRING_FILTER_EVENT)) } catch {}
          try { window.dispatchEvent(new Event('bloom-saved-colors')) } catch {}
          try { window.dispatchEvent(new Event('bloom-duration-presets')) } catch {}
          try { window.dispatchEvent(new Event('bloom-default-alerts')) } catch {}
        }
        // On the very first load, upload any pref that only exists on this
        // device so it can reach the others. This is what carries a default
        // alert set (or background) chosen *before* syncing was wired up — the
        // hydrate above never overwrites a key the cloud doesn't have yet, so
        // without this push a pre-existing default would stay stuck locally.
        if (isFirst) { try { getDefaultLeads() } catch {} ; pushPrefs() }
      })
      // The uploaded background images sync via their own rows (not the pref
      // blob), so reconcile them separately — this is what auto-populates a
      // loved background onto a fresh desktop instead of demanding a re-upload.
      reconcileBackgroundImages().then(bgChanged => {
        if (!alive || !bgChanged) return
        setCustomBgState(getCustomBackground())
        setMobileCustomBgState(getMobileCustomBackground())
        applyBackground()
      })
    }
    pull(true)
    // Re-pull when the app returns to the foreground. Prefs used to hydrate only
    // once at launch, so on an installed PWA (which rarely fully restarts) a
    // change made on another device — background, default alerts — never showed
    // up. Reopening the app now reconciles to the shared source of truth.
    const onVis = () => { if (!document.hidden && Date.now() - lastPull > 4000) pull() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', onVis)
    return () => { alive = false; document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis) }
  }, [])

  // Saved colors, the repeating filter, duration presets, and the default
  // reminder alerts are changed inside components (which broadcast these
  // events) — mirror those to the cloud too. Without 'bloom-default-alerts'
  // here, editing your default alerts saved locally but never synced, so the
  // change never reached other devices or their new-task defaults.
  useEffect(() => {
    const h = () => pushPrefs()
    const evs = ['bloom-saved-colors', RECURRING_FILTER_EVENT, 'bloom-duration-presets', 'bloom-default-alerts']
    evs.forEach(e => window.addEventListener(e, h))
    return () => evs.forEach(e => window.removeEventListener(e, h))
  }, [])
  const [searchOpen,   setSearchOpen]   = useState(false)
  const [navOpen,      setNavOpen]      = useState(false)  // mobile side-nav drawer
  // Set when a search suggestion is picked → Calendar navigates to this date.
  // The nonce lets re-picking the same date re-trigger the jump.
  const [jumpTo,       setJumpTo]       = useState(null)
  // Set when a task is held down on the Calendar → Today opens on that task's
  // day with the task itself scrolled to and spotlighted. Today clears it once
  // it has landed, so returning to the tab later doesn't replay the jump.
  const [todayJump,    setTodayJump]    = useState(null)
  // Adding a component from any task sheet opens that task on Today (lib/openComponents.js).
  useEffect(() => {
    setOpenComponents(({ id, date, kind }) => { setTodayJump({ date, components:{ id, date, kind }, nonce: Date.now() }); setTab('today') })
    return () => setOpenComponents(null)
  }, [])

  // Undoing a task you just made opens its sheet again, filled in (lib/madeTask.js).
  const [madeAgain, setMadeAgain] = useState(null)
  const backToMaking = (id) => { const sheet = takeMade(id); if (!sheet) return; setMadeAgain({ ...sheet, key: id }); return 'open' }

  // "completions" replaces the old separate todos/weekState blobs — every
  // consumer already reads todos[k] || weekState[k], which were confirmed to
  // always hold the identical value, so both props below point at this one
  // object rather than keeping two copies in sync.
  const [completions,     setCompletions_]     = useState({})
  const [log,              setLog_]             = useState([])
  const [notes,            setNotes_]           = useState('')
  const [fcProgress,       setFcProgress_]      = useState({})
  const [fcStudied,        setFcStudied_]       = useState({})
  const [scheduled,        setScheduled_]       = useState([])
  const [commitments,      setCommitments_]     = useState([])
  const [commitmentMeta,   setCommitmentMeta_]  = useState({})
  const [partSnapshot, setPartSnapshot] = useState(null)
  const partsOwner = currentStorageUser()
  const containerPartRows = partSnapshot?.owner === partsOwner ? partSnapshot.rows : null
  const containerParts = useMemo(() => containerLayoutMap(containerPartRows), [containerPartRows])
  const containerPartsRef = useRef(null)
  const partsGeneration = useRef(0)
  const partReader = useRef(null)
  const partsMounted = useRef(true)
  const pendingParts = useRef(new Set())
  const acceptParts = (rows, owner) => {
    const snapshot = { rows, owner }
    containerPartsRef.current = snapshot
    setPartSnapshot(snapshot)
  }
  const refreshContainerParts = useCallback(async (owner = currentStorageUser()) => {
    if (!partsMounted.current || !owner || owner !== currentStorageUser() || pendingParts.current.size) return
    // Several core reads may finish together. Do not keep restarting a
    // bounded read and accidentally starve a healthy connection.
    if (partReader.current?.owner === owner) return
    partReader.current?.controller.abort()
    const controller = new AbortController()
    const request = { owner, controller }
    partReader.current = request
    // Until this owner’s list is verified, draw the original schedule.
    if (containerPartsRef.current?.owner !== owner || containerPartsRef.current?.rows) acceptParts(null, owner)
    const generation = partsGeneration.current
    let timer
    try {
      const rows = await Promise.race([
        getContainerPartRows({ owner, signal:controller.signal }),
        new Promise(resolve => { timer = setTimeout(() => { controller.abort(); resolve(null) }, 4500) }),
      ])
      if (partsMounted.current && partReader.current === request && owner === currentStorageUser() &&
          generation === partsGeneration.current && !pendingParts.current.size) acceptParts(rows, owner)
    } finally {
      clearTimeout(timer)
      if (partReader.current === request) partReader.current = null
    }
  }, [])
  useEffect(() => {
    partsMounted.current = true
    const onOnline = () => { void refreshContainerParts() }
    window.addEventListener('online', onOnline)
    return () => {
      partsMounted.current = false
      partReader.current?.controller.abort()
      partReader.current = null
      window.removeEventListener('online', onOnline)
    }
  }, [refreshContainerParts])
  const saveContainerParts = useCallback(async (date, id, layout, expected) => {
    const key = containerPartKey(date)
    const uid = currentStorageUser()
    const pendingKey = uid + ':' + key
    if (!uid || containerPartsRef.current?.owner !== uid || !containerPartsRef.current?.rows ||
        pendingParts.current.has(pendingKey)) return 'failed'
    pendingParts.current.add(pendingKey)
    partsGeneration.current++
    try {
      const result = await compareSetContainerPart(key, id, expected, layout)
      if (!partsMounted.current || uid !== currentStorageUser()) return 'failed'
      if (result.status === 'saved' || result.status === 'conflict' || result.status === 'reserved') {
        const next = { ...containerPartsRef.current.rows }
        if (result.row) next[key] = result.row
        else delete next[key]
        acceptParts(next, uid)
      }
      return result.status
    } catch { return 'failed' }
    finally {
      pendingParts.current.delete(pendingKey)
      partsGeneration.current++
    }
  }, [])
  // Components of a repeating block, kept so they come back each day the block
  // does (lib/containerRecipes.js). null until read, so nothing is filled in
  // from a list that hasn't loaded.
  const [containerRecipes, setContainerRecipes] = useState(null)
  const recipesRef = useRef(null)
  const saveContainerRecipe = useCallback(async (hostId, recipe) => {
    const next = withRecipe(recipesRef.current || {}, hostId, recipe)
    recipesRef.current = next
    setContainerRecipes(next)
    try { await dbSet(RECIPE_KEY, next); return true } catch (e) { console.warn('[Bloom] block components save failed:', e); return false }
  }, [])
  const [recurringTaskRows,setRecurringTaskRows]= useState([])
  const [recurringExceptions,setRecurringExceptions_] = useState({})
  const savedExceptions = useMemo(() => withDetachedExceptions(recurringExceptions, commitments), [recurringExceptions, commitments])
  const [savedRecurringMeta, setRecurringMeta_] = useState({})
  const [vacations,        setVacations_]       = useState([])
  const [events,           setEvents_]          = useState([])
  const [changeHistory,    setChangeHistory_]   = useState([])
  // Subscribed (external, read-only) calendars — config + their fetched spans +
  // per-calendar sync status. See src/lib/calendars.js.
  const [extCalendars,     setExtCalendars_]    = useState([])
  const [extSpans,         setExtSpans_]        = useState({})   // id → span[]
  const [calStatuses,      setCalStatuses_]     = useState({})   // id → { state, error, count, fetchedAt }
  const [importedAdoptions, setImportedAdoptions_] = useState({}) // importedKey → commitment id
  const [categories,       setCategories_]      = useState([])
  const [timeLogs,         setTimeLogs_]        = useState([])   // manual hours logged on the Informatics page
  const [manualTaskTemplates, setTaskTemplates_]   = useState([])   // reusable date-less task presets (Saved tasks)
  const [routines,         setRoutines_]         = useState([])   // routines are gone: any still stored become time blocks on load (lib/routineBlocks.js)
  // ── Labels & records ──────────────────────────────────────────
  // `labelMeta` is what turns a plain label into a record label: the folders it
  // files into and the fields it adds to the add-task sheet (see lib/labels.js).
  // The tracker folders/people/entries used to load inside the Records tab;
  // they live here now because a task saved anywhere in the app has to be able
  // to write itself into the folders its labels point at.
  const [labelMeta,        setLabelMeta_]        = useState({})
  const [trackerFolders,   setTrackerFolders_]   = useState([])
  const [trackerPeople,    setTrackerPeople_]    = useState([])
  const [trackerEntries,   setTrackerEntries_]   = useState([])
  // ── Wellness (mood check-ins, DnD-style status effects, companion game) ──
  const [wlCheckins,       setWlCheckins_]       = useState([])
  const [wlEffects,        setWlEffects_]        = useState(null)   // null → seed defaults in the tab
  const [wlEpisodes,       setWlEpisodes_]       = useState([])
  const [wlGame,           setWlGame_]           = useState(null)
  const [wlEmotions,       setWlEmotions_]       = useState({ custom: [], hidden: [] })
  const [wlTreasures,      setWlTreasures_]      = useState([])
  // The rule for when to ask about days without a check-in. See lib/absence.js.
  const [wlRules,          setWlRules_]          = useState(DEFAULT_ABSENCE_RULE)
  const [loading,          setLoading]          = useState(true)

  // Pull everything out of storage and into React state. Runs at launch, and
  // again once the offline outbox drains: at that moment the cloud has just
  // changed under us, so what's on screen has to be reconciled with it (and
  // with anything the user's other devices did while this one was away).
  //
  // Wrapped end to end: `loading` gates the whole app, so anything that throws
  // in here without being caught leaves every user looking at "Loading…" with
  // no way forward. Whatever fails, the app opens — on the offline mirror, or
  // on empty state — which is always more use than a screen that never moves.
  const loadedOnce = useRef(false), loadAllRef = useRef(null)
  const loadAll = useCallback(async ({ migrate = false } = {}) => {
    const owner = currentStorageUser()
    try {
      if (migrate) await runMigrationIfNeeded()
      // A tick made while this is being read has to survive it (readFresh in lib/storage.js).
      const read = await readFresh(() => Promise.all([
        getCompletions(), getLogEntries(), getNotes(),
        getFcProgress(), getFcStudied(), getScheduledTasks(),
        getCommitments(), getRecurringTasks(), getVacations(), getEvents(),
        seedCategoriesIfNeeded(), getCommitmentMeta(), getRecurringExceptions(), getRecurringMeta(),
        getRoutineGroups(), getTimeLogs(), getTaskTemplates(), getChangeHistory(),
        getWellnessCheckins(), getWellnessEffects(), getWellnessEpisodes(), getWellnessGame(),
        getWellnessEmotions(), getWellnessTreasures(), getArtOverrides(),
        getWellnessRules(),
        getLabelMeta(), getTrackerFolders(), getTrackerPeople(), getTrackerEntries(),
      ]), loadedOnce.current ? {} : { tries: 1, waitMs: 0 })   // nothing can be ticked before the first one
      if (!read.fresh && loadedOnce.current) { setTimeout(() => loadAllRef.current?.().catch(() => {}), 5000); return }
      loadedOnce.current = true
      const [comp, l, n, fcp, fcs, sch, com, rt, vac, evs, cats, cmeta, rexc, rmeta, rout, tlogs, tpls, chist, wlc, wlfx, wlep, wlg, wlem, wltr, artov, wlrules, lmeta, tfolders, tpeople, tentries] = read.value
      // Mirror the label/record wiring into the module registers before the
      // first render, so an add sheet opened straight away already knows which
      // labels record into which folder (same trick as the emotion palette).
      const cleanMeta = normalizeLabelMeta(lmeta)
      registerLabelMeta(cleanMeta); registerRecordFolders(tfolders)
      setLabelMeta_(cleanMeta)
      setTrackerFolders_(Array.isArray(tfolders) ? tfolders : [])
      setTrackerPeople_(Array.isArray(tpeople) ? tpeople : [])
      setTrackerEntries_(Array.isArray(tentries) ? tentries : [])
      setCompletions_(comp); setLog_(l); setNotes_(n)
      setFcProgress_(fcp); setFcStudied_(fcs); setScheduled_(sch)
      setCommitments_(com); setRecurringTaskRows(rt); setVacations_(vac); setEvents_(evs)
      setCategories_(sortLabels(cats)); setCommitmentMeta_(cmeta); setRecurringExceptions_(rexc); setRecurringMeta_(rmeta)
      setTimeLogs_(Array.isArray(tlogs) ? tlogs : [])
      setTaskTemplates_(Array.isArray(tpls) ? tpls : [])
      setChangeHistory_(Array.isArray(chist) ? chist : [])
      setWlCheckins_(Array.isArray(wlc) ? wlc : [])
      setWlEffects_(Array.isArray(wlfx) ? wlfx : null)
      setWlEpisodes_(Array.isArray(wlep) ? wlep : [])
      setWlGame_(wlg && typeof wlg === 'object' ? wlg : null)
      // Emotion palette: mirror the synced prefs into the module registers up
      // front so custom/hidden emotions resolve on the very first render.
      // Taken whole, as getWellnessEmotions gives it: a part left out here is erased by the next change to it.
      registerEmotionPrefs(wlem)
      setWlEmotions_(wlem)
      setWlTreasures_(Array.isArray(wltr) ? wltr : [])
      setWlRules_(normalizeRule(wlrules))
      // Seed the custom-art override store from the synced blob so any uploaded
      // images replace their code-drawn defaults on first paint.
      loadOverrides(artov)
      // Routine groups: use what's saved, or seed the Morning/Night defaults.
      if (rout) {
        // One-time tint upgrade: bump any routine still on an old seed tint to
        // its current default (leaves customized tints alone).
        let changed = false
        const upgraded = rout.map(r => {
          const legacy = LEGACY_ROUTINE_TINTS[r.id]
          if (legacy && (r.tint || '').toUpperCase() === legacy.toUpperCase()) {
            changed = true
            const def = DEFAULT_ROUTINES.find(d => d.id === r.id)
            return { ...r, tint: def ? def.tint : r.tint }
          }
          return r
        })
        setRoutines_(upgraded)
        if (changed) setRoutineGroups(upgraded).catch(() => {})
      }
    } catch (e) {
      console.error('[Bloom] loading your data failed:', e)
    } finally {
      setLoading(false)
      // Container layout sync never delays authenticated core schedule render.
      void refreshContainerParts(owner)
      dbGet(RECIPE_KEY).then(v => {
        recipesRef.current = v && typeof v === 'object' && !Array.isArray(v) ? v : {}
        setContainerRecipes(recipesRef.current)
      }).catch(() => {})
    }
  }, [refreshContainerParts])
  loadAllRef.current = loadAll

  useEffect(() => { loadAll({ migrate: true }) }, [loadAll])

  // ── When you go quiet ────────────────────────────────────────
  // While the app is in front of you it quietly records that it had you, every
  // few minutes (lib/presence.js). The same record keeps what you've answered
  // about days without a check-in, so it is read first.
  const presenceStarted = useRef(false)
  useEffect(() => {
    if (loading || presenceStarted.current) return
    presenceStarted.current = true
    let stop = null, alive = true
    const begin = (prev) => {
      if (!alive) return
      if (prev) setAwayMarks(prev)
      stop = startPresence()
    }
    loadPresence().then(begin).catch(() => begin(null))
    return () => { alive = false; if (stop) stop() }
  }, [loading])

  // Queued offline changes just finished uploading — re-read so the app shows
  // the reconciled result rather than only this device's optimistic copy. The
  // same goes for a read that was too slow to wait for at launch (the app
  // opened on this device's copy) and has since come back with something newer.
  useEffect(() => {
    const onFlushed = () => { loadAll().catch(e => console.warn('[Bloom] post-sync refresh failed:', e)) }
    window.addEventListener('bloom-sync-flushed', onFlushed)
    window.addEventListener(READ_LANDED_EVENT, onFlushed)
    return () => {
      window.removeEventListener('bloom-sync-flushed', onFlushed)
      window.removeEventListener(READ_LANDED_EVENT, onFlushed)
    }
  }, [loadAll])

  // Coming back to the app: read tasks, check-offs and task details again, so
  // a change made on another device (or by Claude) shows up without having to
  // close Bloom completely. An installed app on a phone rarely restarts, so
  // before this a moved task kept its old time on screen for hours. Skipped
  // while this device still has changes waiting to upload; those trigger
  // their own re-read once they land.
  const lastRefresh = useRef(Date.now())
  useEffect(() => {
    if (loading) return
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastRefresh.current < 15000) return
      if (!isOnline() || pendingCount() > 0) return
      lastRefresh.current = Date.now()
      loadAll().catch(e => console.warn('[Bloom] refresh on return failed:', e))
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', onVis) }
  }, [loading, loadAll])

  // ── Subscribed (external) calendars ──────────────────────────
  // Sync one subscription: fetch + parse its .ics, map the events to read-only
  // spans, and record the outcome. On failure we keep whatever was last cached
  // so the calendar doesn't blink empty on a flaky connection.
  const syncCalendar = useCallback(async (sub) => {
    // With no network there's nothing to fetch, and the cached events are still
    // the best answer there is — so leave them, and leave the calendar's status
    // alone rather than flipping a working subscription to a red error just
    // because the device is offline. The reconnect handler below retries.
    if (!isOnline()) return
    setCalStatuses_(prev => ({ ...prev, [sub.id]: { ...(prev[sub.id] || {}), state: 'syncing' } }))
    try {
      const { events: parsed, fetchedAt } = await refreshCalendar(sub)
      const spans = eventsToSpans(sub, parsed)
      setExtSpans_(prev => ({ ...prev, [sub.id]: spans }))
      setCalStatuses_(prev => ({ ...prev, [sub.id]: { state: 'ok', count: parsed.length, fetchedAt } }))
    } catch (e) {
      setCalStatuses_(prev => ({ ...prev, [sub.id]: { ...(prev[sub.id] || {}), state: 'error', error: e?.message || 'Sync failed' } }))
    }
  }, [])

  // On load: read the synced subscription list, show any cached events instantly,
  // then refresh the enabled ones in the background.
  useEffect(() => {
    let alive = true
    getExternalCalendars().then(list => {
      if (!alive) return
      const subs = Array.isArray(list) ? list : []
      setExtCalendars_(subs)
      const cachedSpans = {}, cachedStatus = {}
      for (const sub of subs) {
        const cached = loadCachedCalendar(sub.id)
        if (cached) {
          cachedSpans[sub.id] = eventsToSpans(sub, cached.events)
          cachedStatus[sub.id] = { state: 'ok', count: cached.events.length, fetchedAt: cached.fetchedAt }
        }
      }
      setExtSpans_(cachedSpans)
      setCalStatuses_(cachedStatus)
      // Refresh the enabled feeds against the network (best-effort).
      subs.filter(s => s.enabled !== false).forEach(s => syncCalendar(s))
    })
    getImportedAdoptions().then(map => { if (alive && map && typeof map === 'object') setImportedAdoptions_(map) })
    return () => { alive = false }
  }, [syncCalendar])

  // Subscribed feeds skipped their refresh while offline — pick them up as soon
  // as there's a connection again.
  useEffect(() => {
    const onBack = () => extCalendars.filter(s => s.enabled !== false).forEach(s => syncCalendar(s))
    window.addEventListener('online', onBack)
    return () => window.removeEventListener('online', onBack)
  }, [extCalendars, syncCalendar])

  // Every change to the subscription list is one change to one calendar,
  // applied to the list as the cloud has it right now (see lib/calendarList.js).
  // Saving this window's whole copy instead is what dropped the Mayo feed on
  // Dec 8: a window opened before it was added saved a list without it.
  // Changes from this window run one after another so two quick taps can't
  // read the same list and save over each other.
  const calChain = useRef(Promise.resolve())
  const changeCalendars = useCallback((change, onSaved) => {
    setExtCalendars_(prev => applyCalendarChange(prev, change))
    calChain.current = calChain.current.then(async () => {
      const fresh = await getExternalCalendars()
      const next = applyCalendarChange(fresh, change)
      await setExternalCalendars(next)
      setExtCalendars_(next)
      if (onSaved) await onSaved(next)
    }).catch(e => console.warn('[Bloom] calendar config save failed:', e))
    return calChain.current
  }, [])

  // Calendars that can be put back: the ones removed in the last two months
  // (synced), and any that dropped out of an earlier copy of the list this
  // device still remembers (its version history, a week back).
  const [removedCalendars, setRemovedCalendars_] = useState([])
  const loadRemovedCalendars = useCallback(async (current) => {
    const removed = pruneRemoved(await getRemovedCalendars().catch(() => []))
    let earlier = []
    try { earlier = (await pastValues('external_calendars')).flat() } catch {}
    setRemovedCalendars_(canPutBack(current, [...removed, ...earlier]))
  }, [])

  // Read the list again when coming back to the app, so a calendar added on
  // another device shows up here (and gets fetched) without a restart.
  const reloadCalendars = useCallback(async () => {
    const list = await getExternalCalendars()
    const known = new Set(extCalRef.current.map(c => c.id))
    setExtCalendars_(list)
    list.filter(c => !known.has(c.id) && c.enabled !== false).forEach(c => syncCalendar(c))
    loadRemovedCalendars(list)
  }, [syncCalendar, loadRemovedCalendars])
  const extCalRef = useRef([])
  useEffect(() => { extCalRef.current = extCalendars }, [extCalendars])
  useEffect(() => { getExternalCalendars().then(loadRemovedCalendars).catch(() => {}) }, [loadRemovedCalendars])
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && isOnline()) reloadCalendars().catch(() => {}) }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('bloom-sync-flushed', onVis)
    window.addEventListener(READ_LANDED_EVENT, onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('bloom-sync-flushed', onVis)
      window.removeEventListener(READ_LANDED_EVENT, onVis)
    }
  }, [reloadCalendars])

  const addCalendar = useCallback((cal) => {
    const sub = { id: 'cal-' + Date.now().toString(36), name: cal.name, url: cal.url, color: cal.color, enabled: true, createdAt: new Date().toISOString() }
    changeCalendars({ op: 'add', sub }, next => loadRemovedCalendars(next))
    syncCalendar(sub)
  }, [changeCalendars, syncCalendar, loadRemovedCalendars])
  const toggleCalendar = useCallback((id) => {
    const sub = extCalendars.find(c => c.id === id)
    changeCalendars({ op: 'toggle', id })
    // Turning one back on with no cached events yet → fetch it.
    if (sub && sub.enabled === false && !extSpans[id]) syncCalendar({ ...sub, enabled: true })
  }, [extCalendars, extSpans, changeCalendars, syncCalendar])
  const removeCalendar = useCallback((id) => {
    const sub = extCalendars.find(c => c.id === id)
    clearCachedCalendar(id)
    setExtSpans_(prev => { const n = { ...prev }; delete n[id]; return n })
    setCalStatuses_(prev => { const n = { ...prev }; delete n[id]; return n })
    changeCalendars({ op: 'remove', id }, async next => {
      if (sub) await setRemovedCalendars(rememberRemoved(await getRemovedCalendars(), sub))
      await loadRemovedCalendars(next)
    })
  }, [extCalendars, changeCalendars, loadRemovedCalendars])
  // Subscribe again to a removed (or dropped) calendar, same link and name.
  const putBackCalendar = useCallback((id) => {
    const cal = removedCalendars.find(c => c.id === id)
    if (!cal) return
    const sub = asSubscription(cal)
    changeCalendars({ op: 'add', sub }, async next => {
      await setRemovedCalendars(forgetRemoved(await getRemovedCalendars(), id))
      await loadRemovedCalendars(next)
    })
    syncCalendar(sub)
  }, [removedCalendars, changeCalendars, syncCalendar, loadRemovedCalendars])
  const refreshOneCalendar = useCallback((id) => {
    const sub = extCalendars.find(c => c.id === id)
    if (sub) syncCalendar(sub)
  }, [extCalendars, syncCalendar])
  // Edit a subscription's display fields (name / color / icon). The URL and
  // enabled flag have their own paths; this is just the cosmetics, but it also
  // recolors the already-fetched spans in place so the change shows instantly
  // without waiting for the next sync.
  const updateCalendar = useCallback((id, changes) => {
    changeCalendars({ op: 'update', id, changes })
    const sub0 = extCalendars.find(c => c.id === id)
    const sub = sub0 ? { ...sub0, ...changes, id, url: sub0.url } : null
    if (sub) setExtSpans_(sp => (sp[id] ? { ...sp, [id]: eventsToSpans(sub, sp[id].map(s => ({
      uid: s.uid, summary: s.label, startDate: s.startDate, endDate: s.endDate, allDay: s.allDay,
      startTime: s.startTime, endTime: s.endTime, location: s.location,
    }))) } : sp))
  }, [extCalendars, changeCalendars])

  // Enabled calendars' events, as spans, merged into what the Calendar renders.
  const externalSpans = useMemo(
    () => extCalendars.filter(c => c.enabled !== false).flatMap(c => extSpans[c.id] || []),
    [extCalendars, extSpans],
  )

  // ── Reminders / PWA ──────────────────────────────────────────
  // Register the service worker once (enables installability + lets reminders
  // show even when the tab is backgrounded).
  useEffect(() => {
    console.log('[Bloom] build', BUILD_ID)
    // Register the SW, then (if background push was turned on) make sure this
    // device's stored push subscription is still current.
    registerServiceWorker().then(() => ensureBackgroundPush())
  }, [])

  // ── Derived schedule ─────────────────────────────────────────
  // recurring_tasks is a real table (one row per task). Today, Week and
  // Calendar now compute their own per-day recurring instances from these raw
  // rows via lib/occurrences.js (one shared computation), so the app no longer
  // pre-splits them into week/day maps here. The Recurring tab still takes the
  // wrapped form for its editor.
  const recurringTasksWrapped = { tasks: recurringTaskRows }
  // Rows enriched with their recurrence rule (freq/interval/monthDay) from the
  // meta blob — this is what Today/Week/Calendar compute occurrences from.
  const lifelogVer = useLifelogVersion()   // the medication list loads or changes
  // As saved, plus when each thing that counts from its last time was last done
  // (lib/fromLast.js). Only what is saved is ever written back.
  const recurringMeta = useMemo(() => {
    const { medIds, dayNotes } = lifelogSnapshot()
    // Each task's name, so a step named the same as a task counts as that task.
    const names = Object.fromEntries(recurringTaskRows.map(r => [r.id, splitTimePrefix(r.label || '').title]))
    return withLast({ meta: savedRecurringMeta, completions, dayNotes, medIds, log, names, commitments: commitments.map(c => ({ ...c, subtasks: commitmentMeta[c.id]?.subtasks })) })
  }, [savedRecurringMeta, completions, log, commitments, commitmentMeta, lifelogVer, recurringTaskRows])
  // And where a task is already a step of another one, so it's on the day once.
  const recurringTasksEnriched = useMemo(() => withHeld(recurringTaskRows.map(t => ({ ...t, ...(recurringMeta[t.id] || {}) })), {
    medIds: lifelogSnapshot().medIds, nameOf: t => splitTimePrefix(t.label || '').title,
    commitments: commitments.map(c => ({ id: c.id, date: c.date, subtasks: commitmentMeta[c.id]?.subtasks })),
  }), [recurringTaskRows, recurringMeta, commitments, commitmentMeta, lifelogVer])
  const savedRepeats = useSavedRepeats({ loading, series:recurringTasksEnriched, completions,
    exceptions:savedExceptions, manualTemplates:manualTaskTemplates })
  const taskTemplates = [...manualTaskTemplates, ...savedRepeats.generated]

  // Where you were each day, from the check-ins, and each located item's
  // start/end from them. These are the real times, so for any item and day
  // they cover they win over what the open app happened to see. An item opts
  // in the same way as for the open app: Start on arrival.
  // The clock the stops are read against: a trip with no word from the phone
  // for a while becomes an arrival (lib/placeStamps.js), so this has to tick.
  const [stopsNow, setStopsNow] = useState(() => Date.now())
  useEffect(() => { const id = setInterval(() => setStopsNow(Date.now()), 5 * 60000); return () => clearInterval(id) }, [])
  const stopPlaces = useMemo(() => {
    const taskPlaces = [
      ...Object.values(commitmentMeta || {}).map(m => m && m.location),
      ...recurringTaskRows.map(r => recurringMeta[r.id]?.location),
    ].filter(l => l && l.name && Number.isFinite(l.lat) && Number.isFinite(l.lng))
    return [...placeList, ...taskPlaces]
  }, [placeList, commitmentMeta, recurringTaskRows, recurringMeta])
  const placeStops = useMemo(() => checkinStops(placeEvents, stopPlaces, { now: stopsNow }), [placeEvents, stopPlaces, stopsNow])
  // Everything else here reads two weeks. Insights looks further back, so what's
  // lately can be told from what's usual, and reads the rest when it opens.
  const [olderPings, setOlderPings] = useState(null)
  useEffect(() => {
    if (tab !== 'informatics' || olderPings?.length || !placeEventsRead) return
    let alive = true
    fetchPlaceEvents(60, 13).then(({ rows }) => { if (alive) setOlderPings(rows) }).catch(() => {})
    return () => { alive = false }
  }, [tab, placeEventsRead])   // eslint-disable-line react-hooks/exhaustive-deps
  const longPings = useMemo(() => {
    if (!olderPings?.length) return null
    const first = placeEvents.length ? Date.parse(placeEvents[0].at) : Infinity
    return [...olderPings.filter(e => Date.parse(e.at) < first), ...placeEvents]
  }, [olderPings, placeEvents])
  const longStops = useMemo(() => (longPings ? checkinStops(longPings, stopPlaces, { now: stopsNow }) : placeStops), [longPings, placeStops, stopPlaces, stopsNow])
  const mapStops = useMemo(() => longStops.filter(s => !(s.start < stopsNow - 28 * 86400000)), [longStops, stopsNow])   // the map and the blobs say 28 days
  // Time in Bloom itself, which Bloom notes on its own (lib/bloomUse.js).
  const [bloomUse, setBloomUse] = useState(() => bloomUseNow())
  useEffect(() => {
    const onUse = () => setBloomUse(bloomUseNow())
    window.addEventListener(BLOOM_USE_EVENT, onUse)
    startBloomUse()
    return () => window.removeEventListener(BLOOM_USE_EVENT, onUse)
  }, [])
  // App use the phone reported itself (lib/usage.js), and time in Bloom: for
  // the day's phone line and Informatics.
  const appUse = useMemo(() => [...appSessions(placeEvents), ...bloomAppSessions(bloomUse)].sort((a, b) => a.s - b.s), [placeEvents, bloomUse])
  const longUse = useMemo(() => (longPings ? [...appSessions(longPings), ...bloomAppSessions(bloomUse)].sort((a, b) => a.s - b.s) : appUse), [longPings, bloomUse, appUse])
  const placeByOcc = useMemo(() => {
    const located = [
      ...Object.entries(commitmentMeta || {}).filter(([, m]) => m?.location?.autoStart).map(([id, m]) => ({ id, location: m.location })),
      ...recurringTaskRows.filter(r => recurringMeta[r.id]?.location?.autoStart).map(r => ({ id: r.id, location: recurringMeta[r.id].location })),
    ]
    return { ...placeStamps(placeEvents), ...locatedStamps(placeStops, located) }
  }, [placeEvents, placeStops, commitmentMeta, recurringTaskRows, recurringMeta])
  useEffect(() => { setCheckinStops(placeStops) }, [placeStops])
  // When you usually leave work: from the check-ins at the places your located
  // blocks (Work) happen. Drives when Today offers the Off work button.
  const usualLeave = useMemo(() => {
    const workPlaces = [
      ...Object.values(commitmentMeta || {}).filter(m => m?.block && m.location?.autoStart).map(m => m.location),
      ...recurringTaskRows.filter(r => recurringMeta[r.id]?.block && recurringMeta[r.id]?.location?.autoStart).map(r => recurringMeta[r.id].location),
    ]
    return usualLeaveMins(placeStops, workPlaces)
  }, [placeStops, commitmentMeta, recurringTaskRows, recurringMeta])
  const occStartedAll = useMemo(() => {
    const out = { ...occStarted }
    for (const [k, v] of Object.entries(placeByOcc)) out[k] = v.start
    return out
  }, [occStarted, placeByOcc])
  const occEndedAll = useMemo(() => {
    const out = { ...occEnded }
    for (const [k, v] of Object.entries(placeByOcc)) { if (v.end) out[k] = v.end; else delete out[k] }
    return out
  }, [occEnded, placeByOcc])

  // Expand the next week of timed recurring occurrences into reminder items so
  // notifications fire for them too (commitments/events already do). Each id
  // carries its date so every day's instance fires once; the leadId is the
  // template so per-item reminder overrides still apply. Completed instances
  // and skipped occurrences are dropped.
  // Today keeps a day's shifted times and removed tasks per device
  // (vivian_timeshift_<date>, vivian_deleted_<date>) and announces changes, so
  // reminders follow the day as it actually is — not the series' usual time.
  const [dayEditsVer, setDayEditsVer] = useState(0)
  useEffect(() => {
    const h = () => setDayEditsVer(v => v + 1)
    window.addEventListener('bloom-day-edits', h)
    return () => window.removeEventListener('bloom-day-edits', h)
  }, [])
  // Days off work, from the time off you added or from where your phone was
  // (lib/timeOff.js). Work and its commutes are hidden on them everywhere the
  // schedule is read, exactly like a repeat taken off for one day.
  const workOffText = useMemo(() => JSON.stringify(loading ? { days:{}, skips:{}, ask:null } : workOff({
    tasks:recurringTasksEnriched, vacations, events:[...events, ...externalSpans], exceptions:savedExceptions, now:stopsNow,
    stops:[...placeStops, ...getVisits().filter(v => !v.checkin)],
    isMed:isMedSync, keepIds:new Set([...Object.keys(containerRecipes || {}), ...Object.keys(blockPartsSnapshot().blocks || {})]),
    sessions:appUse,
    logged:commitments.filter(c => c.done && c.time && c.date).map(c => { const s = new Date(`${c.date}T${String(c.time).slice(0, 5)}:00`).getTime(); return { title:c.text, cat:c.cat, s, e:s + (c.durationMins || 15) * 60000 } })
      .concat(timeLogs.filter(t => t?.date && t.mins > 0).map(t => ({ title:t.title, cat:t.cat, date:t.date, mins:t.mins, s:t.startMs, e:Number.isFinite(t.startMs) ? t.startMs + t.mins * 60000 : undefined }))),
    recorded:(id, date) => !!completions[`${date}_${id}`] || !!occStartedAll[occKey(id, date)],
    workElse:(date) => commitments.some(c => c.date === date && /^\s*work\s*$/i.test(c.text || '')),
    startOf:(id, date) => { try { const v = JSON.parse(localStorage.getItem('vivian_timeshift_' + date) || '{}')?.[id]; return Number.isFinite(v) ? v : null } catch { return null } },
  })), [loading, recurringTasksEnriched, vacations, events, externalSpans, savedExceptions, placeStops, stopsNow, appUse, commitments, timeLogs, containerRecipes, completions, occStartedAll, dayEditsVer])
  const workDaysOff = useMemo(() => JSON.parse(workOffText), [workOffText])
  const scheduleExceptions = useMemo(() => { setWorkOffSkips(workDaysOff.skips); return withWorkOff(savedExceptions, workDaysOff.skips) }, [savedExceptions, workDaysOff])
  // "Put work back": saved as false, so it isn't taken off that day again.
  const putWorkBack = useCallback((byDate) => {
    setRecurringExceptions_(prev => {
      const next = { ...prev }
      for (const [date, ids] of Object.entries(byDate)) for (const id of ids) next[occKey(id, date)] = false
      setRecurringExceptions(next).catch(reportSaveError)
      return next
    })
  }, [])
  const workUnsure = useCallback((dates) => {
    setRecurringExceptions_(prev => {
      const next = { ...prev, ...Object.fromEntries(dates.map(d => [unsureKey(d), true])) }
      setRecurringExceptions(next).catch(reportSaveError)
      return next
    })
  }, [])
  // Share one current projection. Calendar won't have to approximate what
  // Today shows, and alerts use the same fallbacks when a new anchor appears.
  const containerDayFor = useMemo(() => {
    const cache = new Map()
    const readDay = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback } catch { return fallback } }
    return date => {
      if (cache.has(date)) return cache.get(date)
      const wired = c => {
        const key = `${c.id}@${date}`
        const stamp = placeByOcc[key]
        return { ...c, startedAt:stamp?.start ?? c.startedAt, endedAt:stamp?.end ?? c.endedAt,
          recorded:completions[c.recurring ? `${date}_${c.id}` : c.id] === true }
      }
      const moves = readDay('vivian_timeshift_' + date, {}), notes = lifelogSnapshot().dayNotes || {}
      // A dose you gave a time for is at that time, wherever it was planned.
      for (const t of recurringTasksEnriched) {
        const at = isMedSync(t.id) ? doseTakenMins({ done:completions[`${date}_${t.id}`] === true, note:notes[noteKey(date, t.id)], date }) : null
        if (at != null) moves[t.id] = at % 1440
      }
      const rows = [
        ...commitments.filter(c => c.date === date).map(c => wired({ ...c, ...commitmentMeta[c.id] })),
        ...recurringOccurrencesForDate(recurringTasksEnriched,date,scheduleExceptions).map(o =>
          wired({ ...o, recurring:true, time:o._time, durationMins:o._dur, startedAt:occStartedAll[occKey(o.id,date)], endedAt:occEndedAll[occKey(o.id,date)] })),
      ]
      const projected = resolveContainerDay(containerParts,date,{ rows,
        moves, removed:readDay('vivian_deleted_' + date, []) })
      cache.set(date,projected)
      return projected
    }
  }, [containerParts, commitments, commitmentMeta, recurringTasksEnriched, scheduleExceptions, completions, placeByOcc, occStartedAll, occEndedAll, dayEditsVer, lifelogVer])
  // Parts inside blocks (lib/blockParts.js) for the next week, as Today lays
  // them out: each part's time from its block's start (moved for the day, if
  // it was), and the tasks they were made from, which Today hides on those
  // days, so those aren't announced at their old times as well.
  const [partsVer, setPartsVer] = useState(0)
  useEffect(() => {
    const h = () => setPartsVer(v => v + 1)
    window.addEventListener(BLOCK_PARTS_EVENT, h)
    if (BLOCK_PARTS_UI_ENABLED) loadBlockParts()
    return () => window.removeEventListener(BLOCK_PARTS_EVENT, h)
  }, [])
  const partDays = useMemo(() => {
    const state = blockPartsSnapshot()
    const out = {}
    if (!Object.keys(state.blocks || {}).length) return out
    const enriched = recurringTaskRows.map(t => ({ ...t, ...(recurringMeta[t.id] || {}) }))
    const readDay = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb } catch { return fb } }
    const toMins = (t) => { const [h, m] = String(t || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null }
    const base = new Date()
    for (let d = 0; d < 8; d++) {
      const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + d)
      const key = `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`
      const shifts = readDay('vivian_timeshift_' + key, {})
      const removed = new Set(readDay('vivian_deleted_' + key, []))
      const occs = recurringOccurrencesForDate(enriched, key, scheduleExceptions)
      const dayCs = commitments.filter(c => c.date === key)
      const hosts = [
        ...occs.filter(o => o.block && o._time && !removed.has(o.id))
          .map(o => ({ id: o.id, start: Number.isFinite(shifts[o.id]) ? shifts[o.id] : toMins(o._time) })),
        ...dayCs.filter(c => c.time && commitmentMeta[c.id]?.block).map(c => ({ id: c.id, start: toMins(c.time) })),
      ]
      // A part made from a fixed or already ticked task leaves that task (and
      // its reminder) where it is, as on Today.
      const anchored = (id) => {
        const c = dayCs.find(x => x.id === id)
        if (c) return isFixed({ ...c, ...(commitmentMeta[c.id] || {}) }) || !!c.done || !!completions[c.id]
        const o = occs.find(x => x.id === id)
        return !!o && (isFixed(o) || !!completions[`${key}_${o.id}`])
      }
      const skipped = (id) => !!(scheduleExceptions || {})[occKey(id, key)] || removed.has(id)
      const { items: laid, hides: hidden } = dayParts(state, hosts, { anchored, skipped })
      const items = []
      for (const { id, part, start } of laid) {
        if (completions[`${key}_${id}`]) continue
        items.push({ id: `rec:${id}@${key}`, leadId: id, date: key, time: `${String(Math.floor(start / 60) % 24).padStart(2, '0')}:${String(start % 60).padStart(2, '0')}`, text: part.text || 'Task', durationMins: part.dur ?? part.durationMins, medCheck: false, arrive: null, fixed: false })
      }
      if (hidden.size || items.length) out[key] = { hidden, items }
    }
    return out
  }, [recurringTaskRows, recurringMeta, scheduleExceptions, completions, commitments, commitmentMeta, dayEditsVer, partsVer])   // eslint-disable-line react-hooks/exhaustive-deps
  const recurringReminderItems = useMemo(() => {
    const enriched = recurringTaskRows.map(t => ({ ...t, ...(recurringMeta[t.id] || {}) }))
    const readDay = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb } catch { return fb } }
    const out = []
    const base = new Date()
    for (let d = 0; d < 8; d++) {
      const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + d)
      const key = `${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`
      const shifts = { ...readDay('vivian_timeshift_' + key, {}), ...containerDayFor(key).partMoves }
      const removed = new Set(readDay('vivian_deleted_' + key, []))
      // A block's parts remind at their own times; a task made into a part is
      // announced as the part, not at its old time.
      if (partDays[key]) out.push(...partDays[key].items)
      for (const o of recurringOccurrencesForDate(enriched, key, scheduleExceptions)) {
        if (!o._time) continue                          // only timed tasks remind
        if (partDays[key]?.hidden.has(o.id)) continue   // it is a part of a block that day
        if (o.block) continue                           // time blocks aren't tasks
        if (completions[`${key}_${o.id}`]) continue     // already done that day
        if (removed.has(o.id)) continue                 // taken off that day (or pushed to the next)
        // Shifted on Today → remind at the shifted time.
        // A dose Bloom moved to when you opened it was already asked about: no new reminder.
        const ov = shifts['medto:' + o.id] === shifts[o.id] ? shifts['medwas:' + o.id] ?? shifts[o.id] : shifts[o.id]
        const time = Number.isFinite(ov) ? `${String(Math.floor(ov / 60)).padStart(2, '0')}:${String(ov % 60).padStart(2, '0')}` : o._time
        // Moved past midnight: it's reminded of that night, which is the next date.
        const [oh, om] = o._time.split(':').map(Number), on = Number.isFinite(ov) && nightMins(ov, oh * 60 + (om || 0)) >= 1440 ? dayKey(new Date(day).setHours(36)) : key
        // A med with no answer yet also gets "Did you take it?" a little after
        // its time (lib/medCheck.js); answering drops it from the queue.
        // "Remind me when I get there" (set on the task's place): reminded on
        // arrival, or at its time if already there — see buildReminders.
        const arrive = o.location?.remindOnArrival && Number.isFinite(o.location.lat)
          ? { place: o.location, notBefore: o.location.notBefore || null } : null
        // An arrival-reminded med isn't followed up at a fixed time: when it's
        // due depends on when you got there.
        // One you can't take gets no reminders until you change that.
        const answer = isMedSync(o.id) ? doseAnswer({ done: completions[`${key}_${o.id}`], note: lifelogSnapshot().dayNotes[noteKey(key, o.id)] }) : null
        if (answer === 'unavailable') continue
        const medCheck = !arrive && isMedSync(o.id) && !answer
        out.push({ id: `rec:${o.id}@${key}`, leadId: o.id, date: on, time, text: o.title || o.text || 'Task', durationMins: splitMins(shifts, o.id, time) ?? containerDayFor(key).where[o.id]?.dur ?? o._dur, medCheck, arrive, fixed: isFixed(o) })
      }
    }
    return out
  }, [recurringTaskRows, recurringMeta, scheduleExceptions, completions, dayEditsVer, lifelogVer, partDays, containerDayFor])

  // ── "Did you take your meds?" ────────────────────────────────
  // Yesterday's and today's doses with no answer yet, once their time (plus a
  // little grace) has gone by. Answering ticks or skips the dose; "Ask me
  // later" waits an hour. See lib/medCheck.js.
  const [medNow, setMedNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setMedNow(Date.now())
    const t = setInterval(tick, 60000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [])
  const [medSnooze, setMedSnooze] = useState(() => { try { return JSON.parse(localStorage.getItem('bloom_med_snooze') || '{}') } catch { return {} } })
  const lastSpot = useMemo(() => placeEvents.filter(e => e.kind === 'ping' && Number.isFinite(e.lat)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).at(-1) || null, [placeEvents])
  const { ask: pendingMeds, moved: movedMeds } = useMemo(() => {
    if (loading) return { ask: [], moved: [] }
    const enriched = recurringTaskRows.map(t => ({ ...t, ...(recurringMeta[t.id] || {}) }))
    // A weekly dose kept as a step is asked about by itself. One reminded on
    // arrival is asked about after its planned time too, unless your phone was
    // last seen somewhere else (lib/medCheck.js AWAY_WAIT_MIN).
    const { medIds, dayNotes } = lifelogSnapshot()
    const doses = doseRecords({ recurring: enriched, exceptions: scheduleExceptions, completions, dayNotes, medIds, from: dayKey(new Date(medNow).setHours(12) - 8 * 86400000), to: dayKey(medNow), now: medNow })
      .map(d => {
        const task = enriched.find(t => t.id === d.taskId), mins = plannedMins(d.taskId, { ...readShifts(d.date), ...containerDayFor(d.date).partMoves }, d.plannedTime)
        const at = task?.location?.remindOnArrival ? task.location : null
        return { ...d, movedMs: Date.parse(dayNotes[d.key]?.movedTo || '') || null, startedMs: Date.parse(dayNotes[d.key]?.startedAt || '') || null, id: doseId(d.taskId, d.stepId), cat: task?.cat, time: mins == null ? null : hhmmOf(mins),
          away: !!at && !!lastSpot && medNow - Date.parse(lastSpot.at) < 12 * 3600000 && distanceMeters(lastSpot, at) > (at.radius || 150) + 50 }
      })
    const answered = new Set(doses.filter(d => !['unanswered', 'notYet'].includes(d.status)).map(d => d.key))
    return { ask: pendingMedChecks({ doses, answered: (date, id) => answered.has(`${date}_${id}`), snoozed: medSnooze, now: medNow }), moved: doses.filter(d => !answered.has(d.key) && d.movedMs > medNow) }
  }, [loading, recurringTaskRows, recurringMeta, scheduleExceptions, completions, medSnooze, medNow, lifelogVer, dayEditsVer, lastSpot, containerDayFor])
  // Opening Bloom with today's dose still not checked off moves it to now, on
  // Today too. Once per opening; "Put it back" leaves it alone for the day.
  const saveShifts = useCallback((date, next) => {
    let removed = []
    try { removed = JSON.parse(localStorage.getItem('vivian_deleted_' + date) || '[]'); localStorage.setItem('vivian_timeshift_' + date, JSON.stringify(next)) } catch {}
    pushDayMoves(date, next, removed)
    try { window.dispatchEvent(new Event(DAY_MOVES_EVENT)); window.dispatchEvent(new Event('bloom-day-edits')) } catch {}
  }, [])
  const [opening, setOpening] = useState(0)
  // How long a task's steps really take you, added up (lib/stepTimer.js), once each has been timed.
  const stepRuns = useRef([])
  useEffect(() => { if (!loading) getStepTimes().then(v => { stepRuns.current = v.runs }).catch(() => {}) }, [loading, opening])
  const usualLen = useCallback((id) => { const t = recurringTasksEnriched.find(x => x.id === id); return t?.subtasks?.length ? usualTotalMins(stepRuns.current, id, t.subtasks) : null }, [recurringTasksEnriched])
  useEffect(() => {
    const h = () => { if (!document.hidden) setOpening(n => n + 1) }
    document.addEventListener('visibilitychange', h)
    return () => document.removeEventListener('visibilitychange', h)
  }, [])
  const medMoved = useRef({})
  const [asleep, setAsleep] = useState(null)   // sleep mode is up; null until that's known
  const askedDose = pendingMeds[0]
  useEffect(() => {
    const d = askedDose
    // Not behind the night sky, where you wouldn't see it. It waits until you're up.
    if (asleep !== false || !d || d.movedMs || d.startedMs || d.stepId || d.yesterday || !d.time || !takeNow(d) || document.hidden || !dayMovesPulled()) return
    const once = `${d.date}_${d.id}`, shifts = readShifts(d.date), n = new Date()
    if (medMoved.current[once] === opening || shifts['medstay:' + d.id] || partDays[d.date]?.hidden.has(d.id)) return
    medMoved.current[once] = opening
    const [h, m] = d.time.split(':').map(Number), mins = n.getHours() * 60 + n.getMinutes()
    if (shifts[d.id] !== mins) saveShifts(d.date, moveDose(shifts, d.id, h * 60 + m, mins))
  }, [asleep, askedDose, opening, saveShifts, partDays, dayEditsVer])
  const medMovedTo = useCallback((d) => {
    const s = readShifts(d.date), to = s['medto:' + d.id]
    return Number.isFinite(to) && s[d.id] === to ? new Date(`${d.date}T${hhmmOf(to)}:00`).getTime() : null
  }, [dayEditsVer])   // eslint-disable-line react-hooks/exhaustive-deps
  const putMedBack = useCallback((d) => saveShifts(d.date, putDoseBack(readShifts(d.date), d.id)), [saveShifts])
  // For the reminder before bed: is a dose planned before then not checked off?
  const medsLeft = useCallback((date, untilMs) => {
    const enriched = recurringTaskRows.map(t => ({ ...t, ...(recurringMeta[t.id] || {}) })), { medIds, dayNotes } = lifelogSnapshot()
    return doseRecords({ recurring: enriched, exceptions: scheduleExceptions, completions, dayNotes, medIds, from: date, to: date, now: Date.now() })
      .some(d => {
        if (d.stepId || !['unanswered', 'notYet'].includes(d.status)) return false
        const mins = plannedMins(d.taskId, { ...readShifts(date), ...containerDayFor(date).partMoves }, d.plannedTime)
        return mins == null || new Date(`${date}T00:00:00`).getTime() + mins * 60000 <= untilMs
      })
  }, [recurringTaskRows, recurringMeta, scheduleExceptions, completions, lifelogVer, dayEditsVer, containerDayFor])   // eslint-disable-line react-hooks/exhaustive-deps
  // What you've written, for what may be behind a missed dose (lib/doseWhy.js).
  const doseTexts = useMemo(() => {
    const { journal, dayNotes } = lifelogSnapshot()
    return [...(journal || []).map(j => ({ at: j.at, text: j.text, mood: j.mood })), ...Object.values(dayNotes || {}).map(n => ({ at: n?.at, text: n?.text, mood: n?.mood })),
      ...(wlCheckins || []).map(c => ({ at: c.ts, text: c.note, mood: c.mood })), ...(wlEpisodes || []).map(e => ({ at: e.start, text: e.note }))].filter(x => x.text)
  }, [wlCheckins, wlEpisodes, lifelogVer])
  // A dose you moved reminds you at its new time.
  useEffect(() => { setExtraReminders('doses', movedMeds.map(d => ({ id: `dose:${d.key}`, name: `Time for ${d.title}`, at: d.movedMs }))) }, [movedMeds])

  // ── Where you are vs. what you planned ───────────────────────
  // Tasks with a place are checked against your check-ins and what the open
  // app saw (lib/locationCheck.js). Seen somewhere else → the inbox. Not seen
  // anywhere → "Did you do it?". See components/LocationPanel.jsx.
  const [inboxVer, setInboxVer] = useState(0)
  const [geoVer, setGeoVer] = useState(0)
  useEffect(() => {
    const bumpInbox = () => setInboxVer(v => v + 1), bumpGeo = () => setGeoVer(v => v + 1)
    window.addEventListener(INBOX_EVENT, bumpInbox)
    window.addEventListener(PLACE_NAMES_EVENT, bumpGeo)
    window.addEventListener(VISITS_EVENT, bumpGeo)
    loadInbox().catch(() => {})
    return () => { window.removeEventListener(INBOX_EVENT, bumpInbox); window.removeEventListener(PLACE_NAMES_EVENT, bumpGeo); window.removeEventListener(VISITS_EVENT, bumpGeo) }
  }, [])
  const inbox = useMemo(() => inboxSnapshot(), [inboxVer])   // eslint-disable-line react-hooks/exhaustive-deps
  const locEvidence = useMemo(() => {
    const named = (s) => s.key ? s : { ...s, name: spotName(s.lat, s.lng) }
    const stops = placeStops.map(named)
    const points = placeEvents.filter(e => e.kind === 'ping' && Number.isFinite(e.lat) && Number.isFinite(e.lng)).map(e => {
      const at = Date.parse(e.at)
      const s = stops.find(x => at >= x.start && at < (x.end ?? Infinity))
      return { lat: e.lat, lng: e.lng, at, name: s?.name || '' }
    })
    const stays = getVisits().filter(v => !v.checkin).map(v => ({ ...v, name: v.name || spotName(v.lat, v.lng) }))
    return { stops, points, stays }
  }, [placeStops, placeEvents, geoVer])   // eslint-disable-line react-hooks/exhaustive-deps
  // Located tasks on a day: one-offs with a place and a time, and repeating
  // occurrences with a place and a time. Time blocks aren't tasks.
  const locatedTasksOn = useCallback((date) => {
    const at = (time) => { const [y, m, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime() }
    const out = []
    for (const c of commitments) {
      const m = commitmentMeta[c.id] || {}
      if (c.date !== date || !c.time || !m.location?.lat || m.block) continue
      const timer = currentOpenTimer({ ...c, openEndedTimer:m.openEndedTimer })
      if (timer && timer.endAt == null) continue
      const startMs = at(c.time)
      out.push({ key: `${date}_${c.id}`, id: c.id, kind: 'commitment', date, time: c.time, title: c.text || 'Task', cat: c.cat || '', place: m.location,
        startMs, endMs: startMs + (c.durationMins || DEFAULT_TASK_MINS) * 60000, done: !!c.done })
    }
    for (const o of recurringOccurrencesForDate(recurringTasksEnriched, date, scheduleExceptions)) {
      // "When I get home" tasks (shower, bed, meds) aren't missed appointments:
      // if you never got there they just didn't happen (meds get "Did you take
      // it?" instead), so they stay out of the location review and the inbox.
      if (!o._time || !o.location?.lat || o.block || o.location.remindOnArrival) continue
      const startMs = at(o._time)
      // One reminded on arrival can happen whenever you get there that day.
      const endMs = o.location.remindOnArrival ? at('23:59') + 59000 : startMs + (o._dur || DEFAULT_TASK_MINS) * 60000
      out.push({ key: `${date}_${o.id}`, id: o.id, kind: 'recurring', date, time: o._time, title: o.title || o.text || 'Task', cat: o.cat || '', place: o.location,
        startMs, endMs, done: !!completions[`${date}_${o.id}`] })
    }
    return out
  }, [commitments, commitmentMeta, recurringTasksEnriched, scheduleExceptions, completions])   // eslint-disable-line react-hooks/exhaustive-deps
  // Everything with a time on a day — one-offs and repeating occurrences, as
  // Today shows them (moved times and removed tasks included). What Bloom
  // checks for "you missed this" and "you got there late" (components/Mind.jsx).
  // Meds are left out: they have their own "Did you take it?".
  const routineIdSet = useMemo(() => new Set((routines || []).map(r => r.id)), [routines])
  const scheduledOn = useCallback((date, { forInsights = false } = {}) => {
    const at = (time) => { const [y, m, d] = date.split('-').map(Number); const [h, mi] = String(time).split(':').map(Number); return new Date(y, m - 1, d, h, mi || 0).getTime() }
    const readDay = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb } catch { return fb } }
    const catName = (id) => { const c = categories.find(x => x.id === id); return c ? (c.name || c.label || '') : '' }
    const catIcon = (id) => categories.find(x => x.id === id)?.icon || ''
    const out = []
    const { where:partPositions, hosts:partHosts, savedHosts } = containerDayFor(date)
    const reservedParts = new Set(Object.values(savedHosts).flatMap(host => host.parts.map(p => p.id)))
    // "Didn't get to it" marks for the day (lib/notDone.js): a recorded miss.
    const dayNotes = lifelogSnapshot().dayNotes || {}
    const note = (id) => dayNotes[noteKey(date, id)]
    const marked = (id) => saidNotDone(note(id))
    const deferredPrefix = 'deferred:' + date + ':'
    const deferred = new Set(commitments.filter(c => typeof c.id === 'string' && c.id.startsWith(deferredPrefix)).map(c => c.id.slice(deferredPrefix.length)))
    const shifts = { ...readDay('vivian_timeshift_' + date, {}), ...containerDayFor(date).partMoves }
    const removed = new Set(readDay('vivian_deleted_' + date, []))
    const dismissed = forInsights ? new Set(readDay('bloom_off_dismissed_' + date, [])) : null
    const liveOff = forInsights ? temporaryInsightExclusions(date) : null
    const pauses = forInsights ? readDay('bloom_focus_pauses', {}) : null
    const paused = (id) => forInsights && activeFocusPause(date, id, pauses)
    const cut = (id, placed = false) => !!(liveOff?.has(id) || dismissed?.has(id) || (!placed && Number.isFinite(shifts['aw:' + id])))
    // Fixed time, a person or a place: an easier day leaves it alone (lib/care.js).
    const staysPut = (x) => isFixed(x) || !!x.person || !!x.location
    const layout = [], waiting = new Set()   // waiting: a step is still open (lib/stepList.js stepsWait)
    const describe = (row, source, dur, timer = null) => {
      const clock = new Date(row.startMs)
      row.fixed = isFixed(source)
      row.where = placeOf({ ...source, title:row.title })
      if (stepsWait(source.subtasks, s => !!s.done || completions[`${date}_${row.id}~${s.id}`] === true, { autoComplete: source.autoComplete === true })) waiting.add(row.id)
      const start = partHosts[row.id]?.start ?? (row.kind !== 'recurring' && Number.isFinite(shifts[row.id]) ? shifts[row.id] : clock.getHours() * 60 + clock.getMinutes() + (row.startMs >= at('24:00') ? 1440 : 0))
      layout.push({ id:row.id, start, dur:dur || 0, title:row.title, block:row.block,
        removed:row.removed, cut:row.cut, deferred:row.deferred, openTimer:row.openTimer, timer:!!timer, partsHost:!!partHosts[row.id],
        inRoutine:!!source.routine && routineIdSet.has(source.routine), during:source.during, ownSteps:hasOwnSteps(row.id, source.subtasks, row.kind === 'recurring'),
        place:row.block ? null : row.where?.key || null })
    }
    for (const c of commitments) {
      if (c.date !== date) continue
      const m = commitmentMeta[c.id] || {}
      const part = partPositions[c.id]
      const arrival = placeByOcc[`${c.id}@${date}`]?.start
      const time = placedPartClock({ ...c, ...m, startedAt:arrival ?? m.startedAt }, part) || c.time
      if (!time) continue
      const timer = currentOpenTimer({ ...c, openEndedTimer:m.openEndedTimer })
      // A current placement is the shared assignment; stale shifted or
      // step-derived windows cannot stretch or shorten its reserved slot.
      const startMs = timer?.startAt ?? at(time)
      const stepEnd = forInsights && !timer && !reservedParts.has(c.id) ? observedInsightEnd(date, c.id, startMs, c.durationMins) : null
      const insightEnd = forInsights ? finalInsightEnd({ ...c, extraSlots:m.extraSlots }, { startMs, at, timerEnd:timer?.endAt ?? stepEnd }) : null
      out.push({ key: `${date}_${c.id}`, id: c.id, kind: 'commitment', date, title: c.text || 'Task', cat: c.cat || '', catName: catName(c.cat), icon: m.icon || catIcon(c.cat),
        block: !!m.block, dose: isMedSync(c.id), stays: staysPut({ ...c, ...m }), cut: cut(c.id, !!part), removed: removed.has(c.id),
        canceled: note(c.id)?.skipped === true || (isMedSync(c.id) && note(c.id)?.unavailable === true), createdMs: Date.parse(c.createdAt),
        endKnown: insightEnd?.endKnown, pausedFocus: paused(c.id),
        explicitCompletion: c.done === true || completions[c.id] === true,
        place: Number.isFinite(m.location?.lat) ? m.location : null,
        startMs, endMs: insightEnd?.endMs ?? timer?.endAt ?? (startMs + (c.durationMins || DEFAULT_TASK_MINS) * 60000),
        openTimer: !!timer && timer.endAt == null, noLength: !timer && !c.durationMins,
        hasRecord: !!c.done || c.id in completions || marked(c.id), done: !marked(c.id) && (!!c.done || !!completions[c.id]), notDone: marked(c.id), noteMood: note(c.id)?.mood ?? null, auto: !!part || !!m.autoComplete || (!!m.routine && routineIdSet.has(m.routine)) })
      describe(out.at(-1), { ...c, ...m }, c.durationMins, timer)
    }
    for (const o of recurringOccurrencesForDate(recurringTasksEnriched, date, scheduleExceptions)) {
      if (!o._time || removed.has(o.id) || isMedSync(o.id) || o.location?.remindOnArrival) continue
      const [oh, om] = o._time.split(':').map(Number), ov = o.block ? shifts[o.id] : nightMins(shifts[o.id], oh * 60 + (om || 0))
      const startMs = Number.isFinite(ov) ? at(`${Math.floor(ov / 60)}:${ov % 60}`) : at(o._time)
      // Ticked, or answered some other way (skipped on purpose): not a miss.
      out.push({ key: `${date}_${o.id}`, id: o.id, kind: 'recurring', date, title: o.title || o.text || 'Task', cat: o.cat || '', catName: catName(o.cat), icon: o.icon || catIcon(o.cat),
        block: !!o.block, stays: staysPut(o), deferred: deferred.has(o.id), canceled: note(o.id)?.skipped === true,
        noLength: !o._dur, cut: cut(o.id), pausedFocus: paused(o.id), createdMs: Date.parse(o.createdAt), place: Number.isFinite(o.location?.lat) ? o.location : null,
        startMs, endMs: (forInsights && observedInsightEnd(date, o.id, startMs, o._dur)) || startMs + (o._dur || DEFAULT_TASK_MINS) * 60000,
        // Keep the explicit completion visible to Insights even during miss-note cleanup.
        explicitCompletion: completions[`${date}_${o.id}`] === true, endKnown: Number.isFinite(o._dur) && o._dur > 0,
        hasRecord: `${date}_${o.id}` in completions || marked(o.id), done: !marked(o.id) && !!completions[`${date}_${o.id}`], notDone: marked(o.id), noteMood: note(o.id)?.mood ?? null, auto: !!o.autoComplete || (!!o.routine && routineIdSet.has(o.routine)) })
      describe(out.at(-1), o, o._dur)
    }
    // The timeline ticks some tasks by the clock, with no tap: ones set to
    // auto-complete, routine steps, and anything inside a time block (Today's
    // effectiveDone). Bloom assumed those happened, so they are not misses.
    const { autoIds, bands } = insightAutoBands(layout)
    const rowsById = new Map(layout.map(row => [row.id, row]))
    const blocks = out.filter(t => t.block && !partHosts[t.id])
    // One you didn't get to carries that to what is in it and has no answer
    // of its own (lib/notDone.js missedBelow), as Today shows it.
    const missedBlocks = out.filter(b => (b.block || autoIds.has(b.id) || partHosts[b.id]) && marked(b.id))
    for (const t of out) if (!t.block && !t.openTimer && !t.notDone && missedBlocks.some(b => b.id !== t.id && (partPositions[t.id] ? partPositions[t.id].host === b.id : t.startMs >= b.startMs && t.startMs < b.endMs))
      && missedBelow(true, t)) { t.notDone = true; t.hasRecord = true }
    for (const t of out) {
      if (t.block || t.hasRecord || t.openTimer) continue
      const band = autoIds.has(t.id) ? rowsById.get(t.id) : null
      const insideBand = band && bands.some(b => b.id !== t.id && band.start >= b.start && band.start < b.start + b.dur)
      if (!(t.auto || insideBand || blocks.some(b => b.id !== t.id && t.startMs >= b.startMs && t.startMs < b.endMs))) continue
      // Timeline doesn't use location to mark a container's checkbox undone.
      // Its ordinary tasks still use the usual location-evidence check.
      if (!band && elsewhereDuring(placeStops, t.startMs, t.endMs, { ownPlace: t.place })) continue
      // Nor when the phone was first picked up after it had already ended (still asleep).
      { const d0 = new Date(t.startMs); d0.setHours(0, 0, 0, 0); const woke = firstUseOn(appUse, d0.getTime()); if (woke != null && t.endMs <= woke) continue }
      // Not with a step still open, or with something inside it that has one, as on
      // Today. It says so, and nothing asks about it: the empty circle is enough.
      if (waiting.has(t.id) || (partHosts[t.id]?.parts || []).some(p => waiting.has(p.id) && rowsById.has(p.id) && !out.find(x => x.id === p.id)?.hasRecord)) { t.stepsOpen = true; continue }
      t.done = true; t.assumed = true
    }
    return out
  }, [containerDayFor, commitments, commitmentMeta, recurringTasksEnriched, scheduleExceptions, completions, categories, routineIdSet, placeStops, placeByOcc, dayEditsVer, lifelogVer])   // eslint-disable-line react-hooks/exhaustive-deps
  // How long you normally take to get somewhere, said a little before it's time to
  // leave for something with a set time (lib/leaveTimes.js).
  const [tripPings, setTripPings] = useState([])
  useEffect(() => {
    if (!placeEventsRead) return
    let alive = true
    fetchCheckins().then(({ rows }) => { if (alive) setTripPings(rows) }).catch(() => {})
    return () => { alive = false }
  }, [placeEventsRead])
  const trips = useMemo(() => {
    const last = tripPings.length ? Date.parse(tripPings.at(-1).at) : -Infinity
    return usualTrips(checkinStops([...tripPings, ...placeEvents.filter(e => Date.parse(e.at) > last)], stopPlaces))
  }, [tripPings, placeEvents, stopPlaces])
  useEffect(() => {
    if (loading || !placeEventsRead) return
    const now = Date.now(), days = []
    for (let d = 0; d < 8; d++) {
      const day = new Date(now); day.setHours(12, 0, 0, 0); day.setDate(day.getDate() + d)
      const date = dayKey(day.getTime()), off = workDaysOff.days[date]
      days.push({ date, rows: scheduledOn(date), remote: off?.mode === 'remote' && !off.putBack })
    }
    setExtraReminders('leave', leaveReminders({ days, trips, now, url: import.meta.env.BASE_URL || '/' }))
  }, [loading, placeEventsRead, trips, scheduledOn, workDaysOff])
  // What is on around a day, for "Start after last" and "End before next" in every task's
  // sheet (lib/nextTo.js): the day itself, what ran over from the night before, and what
  // starts just after midnight. Every piece of a task done in pieces counts, and so do
  // events with a time. What was taken off or not got to doesn't.
  useEffect(() => {
    setDayRows(date => {
      const noon = new Date(date + 'T12:00:00').getTime(), out = []
      for (const day of [dayKey(noon - 86400000), date, dayKey(noon + 86400000)]) {
        const { where } = containerDayFor(day)
        for (const t of scheduledOn(day)) {
          if (t.removed || t.cut || t.canceled || t.deferred || t.notDone) continue
          const row = { id:t.id, title:t.title, block:t.block, host:where[t.id]?.host ?? null }
          const start = minsOn(date, t.startMs)
          out.push({ ...row, start, end: t.openTimer ? null : t.noLength ? start : minsOn(date, t.endMs) })
          for (const x of (t.kind === 'commitment' && commitmentMeta[t.id]?.extraSlots) || []) {
            if (!x?.time) continue
            const from = minsOn(date, new Date(`${day}T${x.time.slice(0, 5)}:00`).getTime())
            out.push({ ...row, start:from, end:from + (x.durationMins || 0) })
          }
        }
        for (const e of importedOn([...events, ...externalSpans], day)) {
          if (e.allDay || !e.startTime || e.startDate !== day || importedAdoptions[importedKey(e)]) continue
          const from = minsOn(date, new Date(`${day}T${e.startTime.slice(0, 5)}:00`).getTime())
          const to = e.endTime && e.endDate > day ? minsOn(date, new Date(`${e.endDate}T${e.endTime.slice(0, 5)}:00`).getTime()) : from + assumedDuration(e)
          out.push({ id:e.id || importedKey(e), title:e.label || e.title || 'Calendar event', start:from, end:to })
        }
      }
      return out
    })
    return () => setDayRows(null)
  }, [scheduledOn, containerDayFor, commitmentMeta, events, externalSpans, importedAdoptions])
  // Is the evening of `date` done: the night routine, or the last task of the day
  // (lib/goodnight.js eveningDone)? Your own ticks and answers count, meds included, and so
  // does what Today ticks by the clock once its time is over.
  const nightDoneOn = useCallback((date, now = Date.now()) => {
    const [y, mo, d] = date.split('-').map(Number), eve = new Date(y, mo - 1, d, 17).getTime(), dawn = new Date(y, mo - 1, d + 1, 4).getTime()
    const readDay = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb } catch { return fb } }
    const list = []
    for (const day of [date, dayKey(dawn)]) {
      const gone = new Set(readDay('vivian_deleted_' + day, [])), { hosts, partMoves } = containerDayFor(day), moves = { ...readDay('vivian_timeshift_' + day, {}), ...partMoves }
      const rows = scheduledOn(day).filter(r => !r.removed && !r.deferred && !r.cut), notes = lifelogSnapshot().dayNotes || {}
      const [dy, dm, dd] = day.split('-').map(Number)
      const said = (id) => {
        const row = rows.find(r => r.id === id), note = notes[noteKey(day, id)]
        const ticked = completions[`${day}_${id}`] === true || completions[id] === true || commitments.some(c => c.id === id && c.done)
        if (isMedSync(id)) { const a = doseAnswer({ done: ticked, note }); return { done: a === 'taken', missed: !!a && a !== 'taken' } }
        return { done: !saidNotDone(note) && (ticked || !!(row?.done && (!row.assumed || row.endMs <= now))), missed: saidNotDone(note) }
      }
      // Medications and "when I get home" tasks aren't in scheduledOn.
      const others = recurringOccurrencesForDate(recurringTasksEnriched, day, scheduleExceptions)
        .filter(o => o._time && !o.block && !gone.has(o.id) && (isMedSync(o.id) || o.location?.remindOnArrival))
        .map(o => { const [h, m] = o._time.split(':').map(Number), startMs = new Date(dy, dm - 1, dd, 0, Number.isFinite(moves[o.id]) ? nightMins(moves[o.id], h * 60 + (m || 0)) : h * 60 + (m || 0)).getTime(); return { id: o.id, title: o.title || o.text, startMs, endMs: startMs + (o._dur || 0) * 60000 } })
      const all = [...rows, ...others], blocks = rows.filter(r => r.block)
      const inside = (b) => hosts[b.id] ? hosts[b.id].parts.map(p => p.id) : all.filter(x => !x.block && x.startMs >= b.startMs && x.startMs < b.endMs).map(x => x.id)
      const held = new Set(blocks.flatMap(inside))
      for (const r of all) {
        // Not what is in a block, which the block speaks for, nor time in an app put down afterwards.
        if (r.startMs < eve || r.startMs >= dawn || held.has(r.id) || String(r.id).startsWith('c-app-')) continue
        const own = notes[noteKey(day, r.id)]
        list.push({ title: r.title, cat: r.cat, catName: r.catName, startMs: r.startMs, endMs: r.endMs,
          ...(r.block ? { done: !saidNotDone(own) && (completions[`${day}_${r.id}`] === true || r.explicitCompletion), missed: saidNotDone(own), items: inside(r).map(said) } : said(r.id)) })
      }
    }
    return eveningDone(list)
  }, [scheduledOn, containerDayFor, commitments, recurringTasksEnriched, scheduleExceptions, completions, lifelogVer])   // eslint-disable-line react-hooks/exhaustive-deps
  // What is on a day with no time and still unticked. scheduledOn only holds
  // timed things; goodnight needs these too before it says the whole plan is done.
  const openUntimedOn = useCallback((date) => {
    const readDay = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? fb } catch { return fb } }
    const removed = new Set(readDay('vivian_deleted_' + date, []))
    let n = 0
    const parts = containerDayFor(date).where
    for (const c of commitments) if (c.date === date && !c.time && !parts[c.id] && !commitmentMeta[c.id]?.block && !c.done && !completions[c.id]) n++
    for (const o of recurringOccurrencesForDate(recurringTasksEnriched, date, scheduleExceptions)) {
      if (o._time || o.block || removed.has(o.id) || completions[`${date}_${o.id}`]) continue
      if (isMedSync(o.id) && doseAnswer({ note: lifelogSnapshot().dayNotes[noteKey(date, o.id)] })) continue
      n++
    }
    return n
  }, [containerDayFor, commitments, commitmentMeta, recurringTasksEnriched, scheduleExceptions, completions, dayEditsVer])   // eslint-disable-line react-hooks/exhaustive-deps
  // Everything else you ticked that day, which scheduledOn leaves out: things with
  // no time, a medication, one that waits until you get somewhere. Each is a coin
  // too (lib/coinJar.js). `listed`: the ids scheduledOn already has.
  const doneUnlistedOn = useCallback((date, listed) => {
    let removed = []; try { removed = JSON.parse(localStorage.getItem('vivian_deleted_' + date) || '[]') || [] } catch { /* none */ }
    const skip = new Set([...listed, ...removed]), out = []
    for (const c of commitments) if (c.date === date && !skip.has(c.id) && !commitmentMeta[c.id]?.block && (c.done || completions[c.id])) out.push({ id: c.id, title: c.text, done: true, dose: isMedSync(c.id), stays: !!(commitmentMeta[c.id]?.person || commitmentMeta[c.id]?.location) })
    for (const o of recurringOccurrencesForDate(recurringTasksEnriched, date, scheduleExceptions)) if (!skip.has(o.id) && !o.block && completions[`${date}_${o.id}`]) out.push({ id: o.id, title: o.title || o.text, done: true, dose: isMedSync(o.id), stays: !!(o.person || o.location) })
    return out
  }, [commitments, commitmentMeta, recurringTasksEnriched, scheduleExceptions, completions, dayEditsVer, lifelogVer])   // eslint-disable-line react-hooks/exhaustive-deps
  const locReview = useMemo(() => {
    if (loading || !placeEventsRead) return []
    const tasks = [dayKey(medNow - 86400000), dayKey(medNow)].flatMap(locatedTasksOn)
    // One already marked "Didn't get to it" has its answer. Where you were says
    // nothing about a dose, so it never moves one.
    const dayNotes = lifelogSnapshot().dayNotes || {}
    return reviewLocatedTasks(tasks.filter(t => !isMedSync(t.id) && !saidNotDone(dayNotes[noteKey(t.date, t.id)])), locEvidence, { now: medNow, decided: k => k in inbox.decided })
  }, [loading, placeEventsRead, locatedTasksOn, locEvidence, medNow, inbox, lifelogVer])   // eslint-disable-line react-hooks/exhaustive-deps
  const pendingAsks = locReview.filter(t => t.action === 'ask')
  const todayLined = useMemo(() => lineUp(locatedTasksOn(dayKey(medNow)), locEvidence, medNow), [locatedTasksOn, locEvidence, medNow])
  const [rideVer, setRideVer] = useState(0)
  useEffect(() => { const h = () => setRideVer(v => v + 1); window.addEventListener(RIDE_EVENT, h); return () => window.removeEventListener(RIDE_EVENT, h) }, [])
  const locationNow = useMemo(() => {
    const short = (n) => String(n || '').split(',')[0].trim()
    const stop = [...locEvidence.stops].sort((a, b) => a.start - b.start).at(-1)
    const stay = [...locEvidence.stays].sort((a, b) => a.end - b.end).at(-1)
    // Moving right now (lib/placeStamps.js): say so, not the road it's on.
    const moving = stop && !stop.key && stop.trip && stop.end == null && medNow - (stop.seenAt ?? stop.start) < TRIP_FRESH_MS
    const mode = moving ? modeMeta(tripMode(stop)) : null
    const fromStop = stop && { label: moving ? mode.label : stop.key ? short(stop.name) : (stop.name || 'an unnamed spot'), emoji: mode?.emoji || '', since: stop.start, live: stop.end == null, seen: stop.end ?? stop.start, lat: stop.lat, lng: stop.lng }
    const fromStay = stay && { label: short(stay.name) || 'an unnamed spot', since: stay.start, live: medNow - stay.end < 15 * 60000, seen: stay.end, lat: stay.lat, lng: stay.lng }
    const best = [fromStop, fromStay].filter(Boolean).sort((a, b) => b.seen - a.seen)[0]
    return best && medNow - best.seen < 3 * 86400000 ? best : null
  }, [locEvidence, medNow, rideVer])
  const [suggestNo, setSuggestNo] = useState(() => { try { return JSON.parse(localStorage.getItem('bloom_place_suggest_no') || '{}') } catch { return {} } })
  const placeSuggestions = useMemo(() => {
    if (loading) return []
    const places = placeList.filter(p => p && (p.name || '').trim() && Number.isFinite(p.lat))
    if (!places.length) return []
    const occ = []
    for (let d = 1; d <= 21; d++) {
      const date = dayKey(medNow - d * 86400000)
      for (const o of recurringOccurrencesForDate(recurringTasksEnriched, date, scheduleExceptions)) {
        if (o.location || o.block || !o._time || suggestNo[o.id]) continue
        const [y, m, dd] = date.split('-').map(Number), [h, mi] = o._time.split(':').map(Number)
        const startMs = new Date(y, m - 1, dd, h, mi).getTime()
        occ.push({ taskId: o.id, title: o.title || o.text || 'Task', startMs, endMs: startMs + (o._dur || DEFAULT_TASK_MINS) * 60000 })
      }
    }
    return suggestTaskPlaces(occ, places, locEvidence, { now: medNow })
  }, [loading, placeList, recurringTasksEnriched, scheduleExceptions, suggestNo, locEvidence, medNow])   // eslint-disable-line react-hooks/exhaustive-deps

  // How many open tasks carry a place — shown in Settings so the user can see
  // whether location arrivals have anything to act on.
  const locatedTaskCount = useMemo(
    () => commitments.filter(c => !c.done && commitmentMeta[c.id]?.location).length,
    [commitments, commitmentMeta],
  )

  // ── Reminders ────────────────────────────────────────────────
  // Recompute reminders whenever the data that drives them changes, and again
  // each time the app is brought back to the foreground (so it "catches up" on
  // anything that came due while it was closed). No-ops unless the user has
  // turned reminders on in Settings.
  useEffect(() => {
    if (loading) return
    // Time blocks (containers) aren't tasks — don't remind about them.
    // Nor about what's waiting for you to get home (After work in Today.jsx).
    const remindable = commitments.filter(c => !commitmentMeta[c.id]?.block && !(commitmentMeta[c.id]?.parked && !c.time)).map(c => {
      const part = containerDayFor(c.date).where[c.id]
      const meta = commitmentMeta[c.id] || {}
      const startedAt = placeByOcc[`${c.id}@${c.date}`]?.start ?? meta.startedAt
      const time = placedPartClock({ ...c, ...meta, startedAt }, part)
      // `fixed`: keeps its time, so the task you're in the middle of never holds its alerts (lib/notifications.js heldBack).
      const fixed = isFixed({ ...c, ...meta })
      // Split around an appointment: it wraps up when the rest of it ends, not during the appointment.
      let moves = null
      try { moves = JSON.parse(localStorage.getItem('vivian_timeshift_' + c.date) || 'null') } catch {}
      return time && !c.done ? { ...c, time, fixed, durationMins: splitMins(moves, c.id, time) ?? c.durationMins } : { ...c, fixed }
    })
    const resync = () => syncReminders(events, remindable, recurringReminderItems)
    resync()
    // Also hand the upcoming reminders to the cloud queue so they can be pushed
    // when Bloom is closed (no-op unless background push is turned on). Only on
    // data changes — not the 60s heartbeat below — since the schedule only
    // changes when the underlying items do.
    syncScheduledPushesDebounced(events, remindable, recurringReminderItems)
    // Re-sync on any signal that the app came back to life, plus a steady
    // heartbeat. A single long setTimeout drifts badly when the device sleeps,
    // so instead of trusting one timer per reminder we recompute every minute
    // while open: syncReminders is idempotent (the "fired" map guarantees each
    // reminder fires once), so this only ever *catches up* a due reminder that a
    // drifted/suspended timer would otherwise miss — the main way reminders got
    // dropped on an open tab.
    const onVis = () => { if (!document.hidden) resync() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', resync)
    window.addEventListener('online', resync)
    // The default-alert set can change from a cross-device sync (or the Settings
    // panel) — re-arm timers against the new leads when it does.
    window.addEventListener('bloom-default-alerts', resync)
    // Goodnight's reminder moved (a new bedtime, or tonight's was said): local and cloud both.
    const onExtra = () => { resync(); syncScheduledPushesDebounced(events, remindable, recurringReminderItems) }
    window.addEventListener(EXTRA_REMINDERS_EVENT, onExtra)
    const beat = setInterval(() => { if (!document.hidden) resync() }, 60 * 1000)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('focus', resync)
      window.removeEventListener('online', resync)
      window.removeEventListener('bloom-default-alerts', resync)
      window.removeEventListener(EXTRA_REMINDERS_EVENT, onExtra)
      clearInterval(beat)
    }
  }, [containerDayFor, loading, events, commitments, commitmentMeta, recurringReminderItems, placeByOcc, dayEditsVer])

  // ── Label prediction model ───────────────────────────────────
  // Learn which labels your tasks tend to carry, so the add sheet can predict a
  // label from a new title instead of forcing a blind default. Rebuilds when the
  // history (commitments / recurring templates) changes.
  const labelModel = useMemo(
    () => buildLabelModel(historyFromData({ commitments, recurring: recurringTaskRows })),
    [commitments, recurringTaskRows],
  )

  // Read the Shortcut's arrivals when the app opens and each time you come
  // back to it, and every few minutes while it's on screen.
  useEffect(() => {
    if (loading || !placeHooksAvailable) return
    let alive = true, read = 0, retry
    const load = () => {
      if (document.visibilityState !== 'visible') return
      const request = ++read
      fetchPlaceEvents().then(({ rows, status }) => {
        if (!alive || request !== read) return
        // Cut short, it doesn't replace a longer list already here.
        setPlaceEvents(prev => (status !== 'complete' && prev.length > rows.length ? prev : rows))
        setPlaceEventsRead(true)
        setMedNow(Date.now())
      })
    }
    // An app's exit shortcut can arrive just after our foreground read.
    const onReturn = () => {
      clearTimeout(retry)
      if (document.visibilityState !== 'visible') return
      load()
      retry = setTimeout(load, 6000)
    }
    onReturn()
    const t = setInterval(load, 5 * 60 * 1000)
    document.addEventListener('visibilitychange', onReturn)
    return () => { alive = false; clearTimeout(retry); clearInterval(t); document.removeEventListener('visibilitychange', onReturn) }
  }, [loading])

  // ── Location arrival auto-start ──────────────────────────────
  // Watch the device position while Bloom is open; when it reaches a task's
  // tagged location, stamp `startedAt` so the task's progress begins — no matter
  // the time it was set for — and nudge you that it started.
  //
  // Only tasks whose location opts in with `autoStart` are watched. A tagged
  // place is informative by default (it just shows where the task happens);
  // arrival auto-start is a per-task toggle set in the add sheet.
  useEffect(() => {
    // Wait for the iPhone check-ins: they already say when you got to work
    // this morning. Watching before they load, the open app sees you at work,
    // finds no arrival yet, and announces "Started: Work" hours late.
    if (loading || !geolocationSupported() || !placeEventsRead) return
    const dd = new Date()
    const today = `${dd.getFullYear()}-${String(dd.getMonth()+1).padStart(2,'0')}-${String(dd.getDate()).padStart(2,'0')}`
    // Current set of not-done, located, not-yet-started items whose location
    // asked to auto-start on arrival — commitments AND today's recurring
    // occurrences. Read fresh on each position update via the getter so it
    // tracks live state. Recurring ones use an "occ:" id so arrival marks the
    // per-day occurrence, not the commitment.
    const getLocatedTasks = () => {
      const commits = commitments
        .filter(c => !c.done && commitmentMeta[c.id]?.location?.autoStart && !commitmentMeta[c.id]?.startedAt)
        .map(c => ({ id: c.id, name: c.text, location: commitmentMeta[c.id].location }))
      const recs = recurringOccurrencesForDate(recurringTasksEnriched, today, scheduleExceptions)
        .filter(o => o.location?.autoStart && !completions[`${today}_${o.id}`] && !occStartedAll[occKey(o.id, today)])
        .map(o => ({ id: 'occ:' + occKey(o.id, today), name: o.title || o.text || 'Task', location: o.location }))
      return [...commits, ...recs]
    }
    // Blocks you've arrived at end when you leave: the block's window runs from
    // arrival to departure instead of its scheduled times.
    const getLeavingTasks = () => {
      const commits = commitments
        .filter(c => { const m = commitmentMeta[c.id]; return m?.block && m.location?.autoStart && m.startedAt && !m.endedAt })
        .map(c => ({ id: c.id, name: c.text, location: commitmentMeta[c.id].location }))
      const recs = recurringOccurrencesForDate(recurringTasksEnriched, today, scheduleExceptions)
        .filter(o => o.block && o.location?.autoStart && occStartedAll[occKey(o.id, today)] && !occEndedAll[occKey(o.id, today)])
        .map(o => ({ id: 'occ:' + occKey(o.id, today), name: o.title || o.text || 'Block', location: o.location }))
      return [...commits, ...recs]
    }
    if (!getLocatedTasks().length && !getLeavingTasks().length) return

    const stop = watchArrivals(getLocatedTasks, (task) => {
      if (typeof task.id === 'string' && task.id.startsWith('occ:')) {
        const key = task.id.slice(4)
        setOccStarted(prev => {
          if (prev[key]) return prev
          const next = { ...prev, [key]: Date.now() }
          try { localStorage.setItem('bloom_occ_started', JSON.stringify(next)) } catch {}
          return next
        })
        notifyArrival(task.name)
        return
      }
      setCommitmentMeta_(prev => {
        if (prev[task.id]?.startedAt) return prev            // already started
        const merged = { ...(prev[task.id] || {}), startedAt: Date.now() }
        const next = { ...prev, [task.id]: merged }
        setCommitmentMeta(next, prev).catch(reportSaveError)
        return next
      })
      notifyArrival(task.name)
    }, {
      getLeaving: getLeavingTasks,
      onLeave: (task, leftAt) => {
        if (typeof task.id === 'string' && task.id.startsWith('occ:')) {
          const key = task.id.slice(4)
          setOccEnded(prev => {
            if (prev[key]) return prev
            const next = { ...prev, [key]: leftAt }
            try { localStorage.setItem('bloom_occ_ended', JSON.stringify(next)) } catch {}
            return next
          })
          return
        }
        setCommitmentMeta_(prev => {
          if (prev[task.id]?.endedAt) return prev
          const next = { ...prev, [task.id]: { ...(prev[task.id] || {}), endedAt: leftAt } }
          setCommitmentMeta(next, prev).catch(reportSaveError)
          return next
        })
      },
      onError: (err) => console.warn('[Bloom] location arrival watch:', err && (err.message || err.code)),
    })
    return stop
  }, [loading, placeEventsRead, commitments, commitmentMeta, recurringTasksEnriched, scheduleExceptions, completions, occStartedAll, occEndedAll])

  // Remember where you spend time (only while Bloom is open, only on this
  // device) so the assistant can answer "how long was I at work?". Task places
  // count as places too, so a stay at one is filed under its name.
  useEffect(() => {
    if (loading) return
    const locs = [
      ...Object.values(commitmentMeta || {}).map(m => m && m.location),
      ...(recurringTasksEnriched || []).map(r => r && r.location),
    ].filter(l => l && l.name && Number.isFinite(l.lat) && Number.isFinite(l.lng))
    setExtraPlaces(locs)
    startVisitTracking()
    loadLifelog().catch(() => {})
  }, [loading, commitmentMeta, recurringTasksEnriched])

  // ── Persist helpers ──────────────────────────────────────────
  // Cloud write failures are surfaced instead of swallowed — otherwise a delete
  // looks like it worked (local state updates) but silently reverts on next load.
  // (In-flight kv_store writes are tracked centrally in storage.js's dbSet,
  // which warns before the tab closes/reloads while a save is still pending.)
  const reportSaveError = err => { console.error(err); alert(`${err.message || err}\n\nThis change was NOT saved to the cloud and may revert. Check your connection and try again.`) }

  // Notes save as you type, but the cloud write is debounced: typing a page
  // used to fire one Supabase upsert per keystroke (a real Disk IO / WAL drain).
  // Local state still updates instantly; the cloud gets one write per pause,
  // and any pending write is flushed when the tab is hidden or closed so the
  // last keystrokes are never lost.
  const notesTimer   = useRef(null)
  const notesPending = useRef(null)
  const flushNotes = useCallback(() => {
    if (notesTimer.current) { clearTimeout(notesTimer.current); notesTimer.current = null }
    if (notesPending.current == null) return
    const v = notesPending.current
    notesPending.current = null
    Promise.resolve(setNotes(v)).catch(reportSaveError)
  }, [])
  const updateNotes = useCallback(v => {
    setNotes_(v)
    notesPending.current = v
    if (notesTimer.current) clearTimeout(notesTimer.current)
    notesTimer.current = setTimeout(flushNotes, 800)
  }, [flushNotes])
  useEffect(() => {
    const onHide = () => { if (document.hidden) flushNotes() }
    window.addEventListener('beforeunload', flushNotes)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('beforeunload', flushNotes)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [flushNotes])
  const updateFcProgress = useCallback(async v => { setFcProgress_(v); try { await setFcProgress(v) } catch (e) { reportSaveError(e) } }, [])
  const updateFcStudied  = useCallback(async v => { setFcStudied_(v);  try { await setFcStudied(v) }  catch (e) { reportSaveError(e) } }, [])

  const appendLog = useCallback(async entry => {
    const newEntry = { ...entry, ts: new Date().toISOString() }
    setLog_(prev => [...prev, newEntry])
    try { await addLogEntry(newEntry) } catch (e) { reportSaveError(e) }
  }, [])

  // ── Recurring tasks CRUD (real per-row table) ────────────────
  const addRecurringTaskFn = useCallback(async task => {
    try {
      const created = await addRecurringTask(task)
      setRecurringTaskRows(prev => [...prev, created])
      if (wasMade(task.id)) pushUndo('added “' + (splitTimePrefix(task.label || '').title || 'task') + '”', () => { deleteRecurringTaskFn(created.id); return backToMaking(task.id) })
      // Repeat rule extras (freq/interval/monthDay/durationMins) + routine group
      // aren't table columns — stash them in the synced recurring_meta blob
      // keyed by row id.
      const { freq, interval, monthDay, durationMins, routine, icon, color, block, location, autoComplete, fixed, subtasks, during, waitsFrom } = task
    // A repeating task's checklist (template items: id, text, optional weekdays).
    const checklist = Array.isArray(subtasks) ? subtasks.filter(x => x && (x.text || '').trim()).map(({ id, text, days, ...x }) => ({ ...stepDates(x), id: id || 'st-' + Math.random().toString(36).slice(2, 8), text, ...(Array.isArray(days) && days.length ? { days } : {}) })) : undefined
      if ((freq && freq !== 'weekly') || (interval && interval > 1) || monthDay || durationMins || routine || icon || color || block || location || autoComplete || typeof fixed === 'boolean' || waitsFrom || checklist?.length || cleanDuring(during).length) {
        setRecurringMeta_(prev => {
          const next = { ...prev, [created.id]: {
            ...(freq ? { freq } : {}),
            ...(waitsFrom ? { fromLast: waitsFrom } : {}),
            ...(interval && interval > 1 ? { interval } : {}),
            ...(monthDay ? { monthDay } : {}),
            ...(durationMins ? { durationMins } : {}),
            ...(routine ? { routine } : {}),
            ...(icon ? { icon } : {}),
            ...(color ? { color } : {}),
            ...(block ? { block: true } : {}),
            ...(location ? { location } : {}),
            ...(autoComplete ? { autoComplete: true } : {}),
            ...(typeof fixed === 'boolean' ? { fixed } : {}),
            ...(cleanDuring(during).length ? { during: cleanDuring(during) } : {}),
            ...(checklist?.length ? { subtasks: checklist } : {}),
          } }
          setRecurringMeta(next, prev).catch(reportSaveError)
          return next
        })
      }
    } catch (e) { reportSaveError(e) }
  }, [])
  const updateRecurringTaskFn = useCallback(async (id, task) => {
    const wasDays = recurringRowsRef.current.find(t => t.id === id)?.days
    try {
      const updated = await updateRecurringTask(id, task)
      setRecurringTaskRows(prev => prev.map(t => t.id===id ? updated : t))
    } catch (e) { reportSaveError(e) }
    // Keep the rule extras (freq/interval/monthDay/durationMins) + routine group
    // in sync with the edit — set them when present, clear them when it's back
    // to plain weekly with no duration and no routine.
    const { freq, interval, monthDay, durationMins, routine, icon, color, block, location, autoComplete, fixed, subtasks, during, waitsFrom } = task
    // A repeating task's checklist (template items: id, text, optional weekdays).
    const checklist = Array.isArray(subtasks) ? subtasks.filter(x => x && (x.text || '').trim()).map(({ id, text, days, ...x }) => ({ ...stepDates(x), id: id || 'st-' + Math.random().toString(36).slice(2, 8), text, ...(Array.isArray(days) && days.length ? { days } : {}) })) : undefined
    const extra = {
      ...(freq && freq !== 'weekly' ? { freq } : {}),
      ...(interval && interval > 1 ? { interval } : {}),
      ...(monthDay ? { monthDay } : {}),
      ...(durationMins ? { durationMins } : {}),
      ...(routine ? { routine } : {}),
      ...(icon ? { icon } : {}),
      ...(color ? { color } : {}),
      ...(block ? { block: true } : {}),
      ...(location ? { location } : {}),
      ...(autoComplete ? { autoComplete: true } : {}),
      ...(typeof fixed === 'boolean' ? { fixed } : {}),
    }
    setRecurringMeta_(prev => {
      // Keep the checklist when this save didn't carry one. An editor opened
      // on one day only sees that day's items, so items limited to other
      // weekdays (zentrol on Fridays) and each item's weekdays are kept.
      const had = Array.isArray(prev[id]?.subtasks) ? prev[id].subtasks : []
      // A whole list from the sheet: a step it never showed (added from another screen or
      // phone since it opened) stays where it was, so a Save only takes off what it showed.
      const seen = task.subtasksComplete && Array.isArray(task.subtasksSeen) ? new Set(task.subtasksSeen) : null
      const unseenKept = (list) => {
        let out = list
        had.forEach((h, i) => {
          if (seen.has(h.id) || out.some(c => c.id === h.id)) return
          const before = had.slice(0, i).reverse().find(x => out.some(c => c.id === x.id))
          const at = before ? out.findIndex(c => c.id === before.id) + 1 : 0
          out = [...out.slice(0, at), h, ...out.slice(at)]
        })
        return out
      }
      const keep = checklist === undefined ? had : task.subtasksComplete ? (seen ? unseenKept(checklist) : checklist) : [
        ...checklist.map(c => { const p = had.find(h => h.id === c.id); return { ...c, ...(c.days ? {} : p?.days ? { days: p.days } : {}), ...stepDates(p) } }),
        ...had.filter(h => (h.days?.length || Object.keys(stepDates({ ...h, at: null })).length) && !checklist.some(c => c.id === h.id)),
      ]
      if (keep && keep.length) extra.subtasks = keep
      // What happens during it (lib/during.js): kept when this save didn't say.
      const carried = cleanDuring(during === undefined ? prev[id]?.during : during)
      if (carried.length) extra.during = carried
      // Set apart from the editor, so an edit there doesn't take them off.
      for (const k of ['fromLast', 'inventory']) if (prev[id]?.[k]?.length) extra[k] = prev[id][k]
      // Weekly on no particular day (lib/fromLast.js): `waitsFrom` is null once it has one.
      if (waitsFrom) extra.fromLast = waitsFrom
      else if (waitsFrom === null && waits({ ...prev[id], days: wasDays })) delete extra.fromLast
      const has = id in prev
      if (!Object.keys(extra).length && !has) return prev
      const next = { ...prev }
      if (Object.keys(extra).length) next[id] = extra
      else delete next[id]
      setRecurringMeta(next, prev).catch(reportSaveError)
      return next
    })
  }, [])
  const deleteRecurringTaskFn = useCallback(async id => {
    setRecurringTaskRows(prev => prev.filter(t => t.id !== id))
    setRecurringMeta_(prev => {
      if (!(id in prev)) return prev
      const n = { ...prev }; delete n[id]
      setRecurringMeta(n, prev).catch(reportSaveError)
      return n
    })
    try { await deleteRecurringTask(id) } catch (e) { reportSaveError(e) }
  }, [])
  const clearRecurringTasksFn = useCallback(async () => {
    setRecurringTaskRows([])
    setRecurringMeta_({})
    setRecurringMeta({}).catch(reportSaveError)
    try { await clearRecurringTasks() } catch (e) { reportSaveError(e) }
  }, [])

  // ── Recurring occurrence skips (one shared, synced map) ──────
  // Hide a single instance of a recurring task on one date. Because the map is
  // cloud-synced and every view reads it, skipping on Today/Week/Calendar hides
  // that occurrence everywhere. Unskip restores it. Also drops any completion
  // that was recorded for the now-hidden instance so it can't linger.
  const skipRecurringOccurrence = useCallback((recurringId, date, opts = {}) => {
    const key = occKey(recurringId, date)
    setRecurringExceptions_(prev => {
      if (prev[key]) return prev
      const next = { ...prev, [key]: true }
      setRecurringExceptions(next).catch(reportSaveError)
      return next
    })
    // Clear a stale completion for the hidden instance (storage key is date_id).
    const compKey = `${date}_${recurringId}`
    const wasTicked = !!completionsRef.current[compKey]
    if (!opts.silent) pushUndo('removed a repeating task for the day', () => {
      unskipRecurringOccurrence(recurringId, date)
      if (!wasTicked) return
      setCompletions_(prev => ({ ...prev, [compKey]: true }))
      setCompletion(compKey, true, { keep: true }).catch(reportSaveError)
    })
    setCompletions_(prev => {
      if (!prev[compKey]) return prev
      const n = { ...prev }; delete n[compKey]
      setCompletion(compKey, false).catch(reportSaveError)
      return n
    })
  }, [])
  const unskipRecurringOccurrence = useCallback((recurringId, date) => {
    const key = occKey(recurringId, date)
    setRecurringExceptions_(prev => {
      if (!prev[key]) return prev
      const n = { ...prev }; delete n[key]
      setRecurringExceptions(n).catch(reportSaveError)
      return n
    })
  }, [])

  // ── Categories CRUD (shared, real per-row table) ─────────────
  const addCategoryFn = useCallback(async (cat, { inlineError = false } = {}) => {
    try {
      const created = await dbAddCategory(cat)
      setCategories_(prev => sortLabels([...prev, created]))
      return created
    } catch (e) {
      if (inlineError) throw e
      reportSaveError(e)
      return null
    }
  }, [])
  const updateCategoryFn = useCallback(async (id, changes) => {
    try {
      const updated = await dbUpdateCategory(id, changes)
      setCategories_(prev => sortLabels(prev.map(c => c.id===id ? { ...c, ...updated } : c)))
    } catch (e) { reportSaveError(e) }
  }, [])
  const deleteCategoryFn = useCallback(async id => {
    setCategories_(prev => prev.filter(c => c.id !== id))
    try { await dbDeleteCategory(id) } catch (e) { reportSaveError(e) }
  }, [])
  // Dragging a label up or down the chain. The new order shows immediately —
  // it's the answer to a gesture, so it can't wait on a round trip — and then
  // only the rows whose place actually changed are written, each through the
  // same update path any other label edit takes (so it queues and replays if
  // the drag happened offline).
  const reorderCategoriesFn = useCallback(async orderedIds => {
    const before = categoriesRef.current
    const changes = orderChanges(before, orderedIds)
    if (!changes.length) return
    const next = applyOrder(before, orderedIds)
    categoriesRef.current = next
    setCategories_(next)
    try {
      for (const ch of changes) await dbUpdateCategory(ch.id, { sortOrder: ch.sortOrder })
    } catch (e) { reportSaveError(e) }
  }, [])
  // The add-task sheet is opened from a dozen places that never see label CRUD,
  // so the chain there reaches for the commit through the register.
  useEffect(() => { registerLabelReorder(reorderCategoriesFn); return () => registerLabelReorder(null) }, [reorderCategoriesFn])
  useEffect(() => { registerLabelAdd(addCategoryFn); return () => registerLabelAdd(null) }, [addCategoryFn])

  // ── Routine groups CRUD (one synced kv blob) ─────────────────
  // The whole list is one blob, so each op writes the next array. Deleting a
  // group also unfiles any recurring task that pointed at it (clears the
  // routine key in the meta blob) so no task references a ghost group.
  const persistRoutines = useCallback(next => { setRoutines_(next); setRoutineGroups(next).catch(reportSaveError); return next }, [])
  // ── Routines → time blocks, once ─────────────────────────────
  // Each routine that still has timed repeating tasks becomes one repeating
  // block spanning them; every task keeps its time and loses only its filing;
  // the routine list empties. Runs when the data has loaded and there is
  // anything left to convert, and never again after.
  const routinesConverted = useRef(false)
  useEffect(() => {
    if (loading || routinesConverted.current) return
    routinesConverted.current = true
    const filed = (m) => Object.values(m || {}).some(v => v && v.routine)
    if (!routines.length && !filed(recurringMeta) && !filed(commitmentMeta)) return
    const plan = routineBlocksPlan({ routines, rows: recurringTaskRows, meta: recurringMeta, today: todayStr() })
    ;(async () => {
      for (const b of plan.blocks) if (!recurringTaskRows.some(r => r.id === b.id)) await addRecurringTaskFn(b)
      const unfile = (prev) => {
        let touched = false
        const next = {}
        for (const [k, v] of Object.entries(prev || {})) {
          if (v && v.routine) { const { routine: _gone, ...rest } = v; if (Object.keys(rest).length) next[k] = rest; touched = true }
          else next[k] = v
        }
        return touched ? next : null
      }
      setRecurringMeta_(prev => { const next = unfile(prev); if (next) setRecurringMeta(next, prev).catch(reportSaveError); return next || prev })
      setCommitmentMeta_(prev => { const next = unfile(prev); if (next) setCommitmentMeta(next, prev).catch(reportSaveError); return next || prev })
      if (routines.length) persistRoutines([])
    })()
  }, [loading])   // eslint-disable-line react-hooks/exhaustive-deps

  // One time: give what was already on the calendar its Fixed tag, so only new
  // things ever need it set by hand. Anything whose label or name says it
  // happens at a set time (a class, meeting, appointment, deadline…) and whose
  // switch has never been touched gets fixed: true. See lib/fixed.js.
  // Times moved for a day on another device: fetch them once the app has
  // loaded, and again each time it comes back to the front.
  useEffect(() => {
    if (loading) return
    pullDayMoves()
    pullBloomUse()
    const onVis = () => { if (document.visibilityState === 'visible') { pullDayMoves(); pullBloomUse() } }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [loading])

  const fixedStamped = useRef(false)
  useEffect(() => {
    if (loading || fixedStamped.current) return
    fixedStamped.current = true
    try { if (localStorage.getItem('bloom_fixed_stamp_v1')) return; localStorage.setItem('bloom_fixed_stamp_v1', '1') } catch { return }
    const today = todayStr()
    const stamp = (prev, ids) => {
      let touched = false
      const next = { ...(prev || {}) }
      for (const id of ids) if (typeof next[id]?.fixed !== 'boolean') { next[id] = { ...(next[id] || {}), fixed: true }; touched = true }
      return touched ? next : null
    }
    const cIds = (commitments || []).filter(c => (!c.date || c.date >= today) && guessFixed({ text: c.text, cat: c.cat, cats: commitmentMeta[c.id]?.cats })).map(c => c.id)
    const rIds = (recurringTaskRows || []).filter(r => (!r.endDate || r.endDate >= today) && guessFixed({ label: r.label, cat: r.cat })).map(r => r.id)
    if (cIds.length) setCommitmentMeta_(prev => { const next = stamp(prev, cIds); if (next) setCommitmentMeta(next, prev).catch(reportSaveError); return next || prev })
    if (rIds.length) setRecurringMeta_(prev => { const next = stamp(prev, rIds); if (next) setRecurringMeta(next, prev).catch(reportSaveError); return next || prev })
  }, [loading])   // eslint-disable-line react-hooks/exhaustive-deps

  const addRoutineFn = useCallback((name, tint) => {
    const id = 'rt-' + Date.now().toString(36)
    setRoutines_(prev => persistRoutines([...prev, { id, name: (name || 'New routine').trim(), tint: tint || '#D9C7EE' }]))
  }, [persistRoutines])
  const updateRoutineFn = useCallback((id, changes) => {
    setRoutines_(prev => persistRoutines(prev.map(r => r.id === id ? { ...r, ...changes } : r)))
  }, [persistRoutines])
  // Put a deleted routine group back, re-filing the tasks that were in it. Used
  // by both Ctrl+Z and the Edits list, so the two agree on what "undo" means.
  const restoreRoutineFn = useCallback((group, filings) => {
    if (!group) return
    const refile = (prev, keys) => {
      if (!keys || !keys.length) return null
      const next = { ...prev }
      for (const k of keys) next[k] = { ...(next[k] || {}), routine: group.id }
      return next
    }
    setRoutines_(prev => prev.some(r => r.id === group.id) ? prev : persistRoutines([...prev, group]))
    setRecurringMeta_(prev => {
      const next = refile(prev, filings?.recurring)
      if (next) setRecurringMeta(next, prev).catch(reportSaveError)
      return next || prev
    })
    setCommitmentMeta_(prev => {
      const next = refile(prev, filings?.commitment)
      if (next) setCommitmentMeta(next, prev).catch(reportSaveError)
      return next || prev
    })
  }, [persistRoutines])

  // Deleting a routine group is a whole-history change — it takes the group off
  // every day at once — so it is snapshotted first and put on the undo stack and
  // in the edit history, like every other destructive op. (It used to be
  // neither, which made a mis-tap unrecoverable.)
  const deleteRoutineFn = useCallback(id => {
    let snapGroup = null
    const snapFilings = { recurring: [], commitment: [] }
    setRoutines_(prev => {
      snapGroup = prev.find(r => r.id === id) || null
      return persistRoutines(prev.filter(r => r.id !== id))
    })
    // Unfile everything that pointed at the group — repeating tasks AND one-off
    // commitments, both of which can be filed under a routine — so nothing is
    // left tinted by a routine that no longer exists. Which keys were unfiled is
    // remembered so the undo can put the group back with its members.
    const unfile = (prev, into) => {
      let touched = false
      const next = {}
      for (const [k, v] of Object.entries(prev)) {
        if (v && v.routine === id) { const { routine, ...rest } = v; if (Object.keys(rest).length) next[k] = rest; into.push(k); touched = true }
        else next[k] = v
      }
      return touched ? next : null
    }
    setRecurringMeta_(prev => {
      const next = unfile(prev, snapFilings.recurring)
      if (next) setRecurringMeta(next, prev).catch(reportSaveError)
      return next || prev
    })
    setCommitmentMeta_(prev => {
      const next = unfile(prev, snapFilings.commitment)
      if (next) setCommitmentMeta(next, prev).catch(reportSaveError)
      return next || prev
    })
    if (!snapGroup) return
    // The inverse is plain data, not a closure — the edit history is persisted,
    // so a routine deleted days ago can still be put back from Settings → Edits.
    recordChange({ kind: 'delete', entity: 'routine', label: 'Deleted routine “' + (snapGroup.name || 'routine') + '”',
      inverse: { op: 'restoreRoutine', group: snapGroup, filings: snapFilings } })
    pushUndo('deleted the routine “' + (snapGroup.name || 'routine') + '”', () => restoreRoutineFn(snapGroup, snapFilings))
  }, [persistRoutines, restoreRoutineFn])

  const addScheduledTask = useCallback(async task => {
    setScheduled_(prev => { const next = [...prev, task]; setScheduledTasks(next); return next })
  }, [])

  // ── Undo (Ctrl/Cmd+Z) ────────────────────────────────────────
  // A small stack of "how to reverse the last thing you did." Each mutating
  // action below pushes an inverse; Ctrl+Z pops and runs the most recent one.
  // `undoingRef` keeps an undo from itself being recorded as a new action.
  const undoStackRef = useRef([])
  const undoingRef = useRef(false)
  const undoGroupRef = useRef(null)   // see asOneUndo
  // The toast is an object: { text, action }. When `action` is true it's the
  // "you just did X" prompt and carries a tappable Undo button (the only way to
  // undo on a phone, where there's no Ctrl+Z); otherwise it's a brief result
  // message ("Undid: X" / "Nothing to undo").
  const [undoToast, setUndoToast] = useState(null)
  // A task that waited in the Inbox a while, just finished (lib/inboxWait.js).
  const [inboxCheerShown, setInboxCheerShown] = useState(null)
  const undoTimerRef = useRef(null)
  const showToast = useCallback((text, action = false, sentence = false) => {
    clearTimeout(undoTimerRef.current)
    setUndoToast({ text, action, sentence })
    // Leave the Undo prompt up long enough to actually reach for it on mobile.
    undoTimerRef.current = setTimeout(() => setUndoToast(null), action ? 6000 : 2000)
  }, [])
  // `sentence`: the label is already a whole sentence, so undoing it says Undone.
  // An undo that returns 'changed' did nothing, because the thing was edited since.
  const pushUndo = useCallback((label, undo, { sentence = false } = {}) => {
    if (undoingRef.current) return
    if (undoGroupRef.current) { undoGroupRef.current.push({ label, undo, sentence }); return }
    undoStackRef.current.push({ label, undo, sentence })
    if (undoStackRef.current.length > 25) undoStackRef.current.shift()
    // Surface the "Undo" affordance the moment the change lands.
    showToast(label, true, sentence)
  }, [showToast])
  // A task named for taking meds is one, however it was made, unless the switch
  // was set (lib/medName.js). Undo turns it off for good.
  const medMarking = useRef(false)
  useEffect(() => {
    if (loading || medMarking.current) return
    const find = (medIds) => medsToMark({ recurring: recurringTaskRows.map(t => ({ ...t, block: savedRecurringMeta[t.id]?.block })), commitments: commitments.map(c => ({ ...c, block: commitmentMeta[c.id]?.block })), medIds, today: dayKey(Date.now()) })
    if (!find(lifelogSnapshot().medIds).length) return
    medMarking.current = true
    getMedIds().then(async medIds => {
      // One that couldn't be read looks like an empty one: don't save over it.
      if (coverageOf('kv:med_tasks')?.status === 'unknown') return
      const found = find(medIds)
      for (const t of found) await setMedTask(t.id, true)
      if (found.length) pushUndo(`Keeping “${found[0].title}”${found.length > 1 ? ` and ${found.length - 1} more` : ''} as a medication.`, () => { (async () => { for (const t of found) await setMedTask(t.id, false) })().catch(reportSaveError) }, { sentence: true })
    }).catch(reportSaveError).finally(() => { medMarking.current = false })
  }, [loading, recurringTaskRows, savedRecurringMeta, commitments, commitmentMeta, pushUndo])
  // One tap that changes several things (a delete, and what moves up after it)
  // gets one Undo that puts all of it back, last change first. It's named
  // after the first change, the one you asked for.
  const asOneUndo = useCallback((run) => {
    if (undoGroupRef.current) { run(); return }
    const group = undoGroupRef.current = []
    try { run() } finally { undoGroupRef.current = null }
    if (group.length) pushUndo(group[0].label, () => { [...group].reverse().forEach(g => g.undo()) }, { sentence: group[0].sentence })
  }, [pushUndo])
  const runUndo = useCallback(() => {
    const entry = undoStackRef.current.pop()
    if (!entry) { showToast('Nothing to undo'); return }
    undoingRef.current = true
    let result = null
    try { result = entry.undo() } finally { setTimeout(() => { undoingRef.current = false }, 0) }
    if (result === 'open') { clearTimeout(undoTimerRef.current); setUndoToast(null); return }   // the sheet it was made in is back, which says it
    showToast(result === 'changed' ? 'You’ve changed this step since then.' : entry.sentence ? 'Undone.' : 'Undid: ' + entry.label)
  }, [showToast])
  useEffect(() => {
    const onKey = (e) => {
      const z = e.key === 'z' || e.key === 'Z'
      if (!z || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return
      // Don't hijack the browser's text-undo while typing.
      const t = e.target
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      e.preventDefault()
      runUndo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [runUndo])

  // ── Commitments CRUD — each is one atomic row operation now, never a
  // whole-array overwrite, so two edits in flight at once can't clobber
  // each other the way they used to. ──────────────────────────
  // description + subtasks live in the kv_store meta blob (no commitments-table
  // columns), so they're split off from the core row write here.
  // Extra category labels beyond the primary live in the meta blob too (the
  // commitments table has a single `cat` column). Only stored when there's more
  // than one — a single label is fully covered by the `cat` column.
  // ── Change history (a reversible "recent edits" list, shown in Settings) ──
  // Live mirrors of state so the (dep-stable) CRUD callbacks can read the value
  // BEFORE a change to build an inverse, without re-creating on every edit.
  const commitmentsRef    = useRef([])
  const commitmentMetaRef = useRef({})
  const eventsRef         = useRef([])
  const changeHistoryRef  = useRef([])
  useEffect(() => { commitmentsRef.current = commitments },       [commitments])
  useEffect(() => { commitmentMetaRef.current = commitmentMeta }, [commitmentMeta])
  useEffect(() => { eventsRef.current = events },                 [events])
  useEffect(() => { changeHistoryRef.current = changeHistory },   [changeHistory])

  // When a one-off was given the time it has: added, or last moved by hand.
  // Bloom only moves something for what came after that (lib/fitDay.js).
  const arrangedAt = useCallback((id) => {
    const moved = changeHistoryRef.current.find(h => !h.undone && h.kind === 'edit' && h.inverse?.id === id && ('time' in (h.inverse.before || {}) || 'date' in (h.inverse.before || {})))
    return Math.max(Date.parse(commitmentsRef.current.find(c => c.id === id)?.createdAt) || 0, Date.parse(moved?.ts) || 0)
  }, [])

  // Append one reversible entry (newest first, capped). CRUD ops call this
  // unless invoked with { silent:true } (which the undo path uses so reversing a
  // change doesn't itself land in the history).
  const recordChange = useCallback(entry => {
    try {
      const row = { id: 'h-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ts: new Date().toISOString(), undone: false, ...entry }
      setChangeHistory_(prev => { const next = [row, ...prev].slice(0, 120); setChangeHistory(next).catch(() => {}); return next })
    } catch {}
  }, [])

  const addCommitment = useCallback(async (c, opts = {}) => {
    const { description: desc0, note: noteIn, thoughtSourcePhotos, subtasks, cats, color, icon, location, startedAt, endedAt, block, routine, autoComplete, fixed, recordValues, extraSlots, during, openEndedTimer, startExact: _shownExact, ...core } = c   // startExact: display-only (commitmentsView), never stored
    // Scheduling an item into time that's already over — a day that's gone, or
    // earlier today with its end already passed — means it happened: land it
    // already checked off (a real completion that counts toward progress),
    // unless it's a time block or the caller already set done. See
    // lib/alreadyOver.js. Skipped for silent adds (undo/redo restores keep
    // their snapshot's state).
    // A `note` ("Shifted from … — ran out of day") is kept as the task's description; the table has no column for it.
    const description = (desc0 && desc0.trim()) ? desc0 : (noteIn || desc0)
    const backfillDone = !opts.silent && !block && !openEndedTimer && !core.done && isAlreadyOver({ ...core, extraSlots })
    if (openEndedTimer && openEndedTimer.endAt == null) core.done = false
    else if (backfillDone) core.done = true
    try {
      let created
      let inserted = false
      if (thoughtSourcePhotos?.length) {
        // One completion per original note, even if saving its board marker
        // failed or a second device retries from a stale copy of the board.
        // Never publish a completed row before its pictures are saved.
        try {
          created = await dbAddCommitment({ ...core, done: false })
          inserted = true
        } catch (error) {
          created = (await getCommitments()).find(row => row.id === core.id)
          if (!created) throw error
        }
        const before = await getCommitmentMeta()
        let details = before[core.id]
        if (!details?.thoughtPhotoIds?.length) {
          const copies = await copyPhotos(thoughtSourcePhotos)
          details = { ...details, description: details?.description || description || '', thoughtPhotoIds: copies }
          try {
            if (await setCommitmentMeta({ ...before, [core.id]: details }, before) === false) throw new Error('Attachment metadata save rejected')
          } catch (error) {
            // A lost response is not proof of no write. Keep any copies that
            // the saved task already references; discard only confirmed extras.
            const readBack = await getCommitmentMeta().catch(() => null)
            const actual = readBack?.[core.id]?.thoughtPhotoIds
            if (!actual?.length) throw error
            deletePhotos(copies.filter(id => !actual.includes(id)))
            details = readBack[core.id]
          }
        }
        setCommitmentMeta_(prev => ({ ...prev, [core.id]: details }))
        if (!created.done) {
          const update = await dbUpdateCommitment(core.id, { done: true })
          if (!update || update.done !== true) throw new Error('Completion save rejected')
          created = { ...created, ...update }
        }
        setCommitments_(prev => [created, ...prev.filter(row => row.id !== created.id)])
        if (!inserted) return created
      } else {
        created = await dbAddCommitment(core)
        setCommitments_(prev => [created, ...prev])
      }
      if (backfillDone) {
        // Mirror a manual check-off: record the completion and log it so the
        // item counts toward the Informatics stats and streak, same as syncToggle.
        setCompletions_(prev => { const n = { ...prev, [created.id]: true }; setCompletion(created.id, true).catch(reportSaveError); return n })
        const d = new Date()
        const entry = { date: todayStr(), dateLabel: d.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' }), label: created.text || 'task', tag: core.cat || '', ts: d.toISOString(), storageKey: created.id }
        setLog_(prev => [...prev, entry])
        addLogEntry(entry).catch(reportSaveError)
      }
      if (!opts.noUndo) pushUndo('added “' + (created.text || 'task') + '”', () => { deleteCommitment(created.id); return backToMaking(created.id) })
      if (!opts.silent) recordChange({ kind: 'add', entity: 'task', label: 'Added “' + (created.text || 'task') + '”', inverse: { op: 'delete', entity: 'task', id: created.id } })
      const hasCats = Array.isArray(cats) && cats.length > 1
      const hasRecord = recordValues && Object.keys(recordValues).length > 0
      // More time slots on the same day — the task was worked on in pieces
      // (e.g. 9–10 and 11–1). The row's own time is the first slot.
      const hasSlots = Array.isArray(extraSlots) && extraSlots.length > 0
      const extra = { ...(openEndedTimer ? { openEndedTimer } : {}), ...(hasCats ? { cats } : {}), ...(color ? { color } : {}), ...(icon ? { icon } : {}), ...(location ? { location } : {}), ...(startedAt ? { startedAt } : {}), ...(block ? { block: true } : {}), ...(routine ? { routine } : {}), ...(autoComplete ? { autoComplete: true } : {}), ...(typeof fixed === 'boolean' ? { fixed } : {}), ...(hasRecord ? { recordValues } : {}), ...(hasSlots ? { extraSlots } : {}), ...(cleanDuring(during).length ? { during: cleanDuring(during) } : {}) }
      if (!thoughtSourcePhotos?.length && ((description && description.trim()) || (subtasks && subtasks.length) || hasCats || color || icon || location || startedAt || openEndedTimer || block || routine || autoComplete || typeof fixed === 'boolean' || hasRecord || hasSlots || cleanDuring(during).length)) {
        setCommitmentMeta_(prev => {
          const next = { ...prev, [created.id]: { description: description || '', subtasks: backfillDone ? (subtasks || []).map(x => ({ ...x, done: true })) : (subtasks || []), ...extra } }
          setCommitmentMeta(next, prev).catch(reportSaveError)
          return next
        })
      }
      // File it into any record folder its labels point at. The task lands on
      // the day AND in the books, from one save — and in every folder it's
      // tagged for, not just the first.
      recordTask({ id: created.id, text: created.text, date: created.date, durationMins: created.durationMins },
        (Array.isArray(cats) && cats.length) ? cats : (core.cat ? [core.cat] : []), recordValues || {})
      return created
    } catch (e) {
      if (opts.inlineConflict && isCommitmentIdConflict(e)) throw e
      if (opts.quietError) console.error(e)
      else if (isCommitmentIdConflict(e)) alert('Bloom found another task with this ID. The existing task was not changed. Your new changes were not saved.')
      else reportSaveError(e)
      return false
    }
  }, [])

  // A repeating block you arranged by hand, with nothing kept for the days
  // after: the latest day you arranged is what its later days get. Before Dec 28
  // a block's components were saved for that day only unless a box was ticked,
  // so the same ones had to be picked again every night (Vivian, 2026-12-28:
  // "I JUST ADDED the MEDS COMPONENT YESTERDAY"). Once per sign-in.
  const recipesKept = useRef(null)
  useEffect(() => {
    if (loading || !containerRecipes || !containerPartRows) return
    const uid = currentStorageUser()
    if (!uid || recipesKept.current === uid) return
    recipesKept.current = uid
    const repeats = new Map(recurringTasksEnriched.map(t => [t.id, t]))
    const found = missingRecipes(containerPartRows, containerRecipes, {
      isRepeat: id => repeats.has(id),
      rowOf: (id, date) => {
        const rec = repeats.get(id)
        if (rec) return { text: splitTimePrefix(rec.label).title, cat: rec.cat ?? null }
        return commitments.find(c => c.id === id && c.date === date) || null
      },
    })
    void (async () => {
      for (const [hostId, recipe] of Object.entries(found)) {
        if (currentStorageUser() !== uid) return
        await saveContainerRecipe(hostId, recipe)
      }
    })()
  }, [loading, containerRecipes, containerPartRows, recurringTasksEnriched, commitments, saveContainerRecipe])

  // A repeating block's components come back each day: on a day the block is
  // on and has nothing saved for its components yet, copy the kept tasks onto
  // the day and save their order, the same as arranging them by hand. A day
  // you already arranged or cleared is left as it is.
  const recipeTried = useRef(new Map())
  const recipePending = useRef(new Set())
  const recipeEpoch = useRef(0)
  const [recipeRetry, setRecipeRetry] = useState(0)
  useEffect(() => {
    const retry = () => {
      recipeEpoch.current++
      setRecipeRetry(n => n + 1)
    }
    window.addEventListener('online', retry)
    window.addEventListener('bloom-sync-flushed', retry)
    return () => {
      window.removeEventListener('online', retry)
      window.removeEventListener('bloom-sync-flushed', retry)
    }
  }, [])
  useEffect(() => {
    if (loading || !containerRecipes || !containerPartRows || !isOnline() || pendingCount() || recipePending.current.size) return
    const uid = currentStorageUser()
    if (!uid) return
    const date = todayStr()
    const epoch = recipeEpoch.current
    let removed = []
    try { removed = JSON.parse(localStorage.getItem('vivian_deleted_' + date) || '[]') || [] } catch {}
    const occs = recurringOccurrencesForDate(recurringTasksEnriched, date, scheduleExceptions)
    const day = containerDayFor(date)
    const key = containerPartKey(date)
    const existing = new Map(commitments.filter(c => c.date === date)
      .map(c => [c.id, { ...c, done: c.done || completions[c.id] === true }]))
    for (const [hostId, recipe] of Object.entries(containerRecipes)) {
      const tag = uid + ':' + date + ':' + hostId
      if (recipePending.current.has(tag) || recipeTried.current.get(tag) === epoch) continue
      const occ = occs.find(o => o.id === hostId)
      if (!occ || removed.includes(hostId)) continue
      const plan = recipeFill({ uid, date, hostId, recipe, hostStart: day.hostStarts?.[hostId], hostLen: occ._dur || 0,
        dayEntry: containerPartRows[key]?.value?.blocks?.[hostId], existing,
        repeats: new Map(occs.filter(o => !o.block && o.id !== hostId && !removed.includes(o.id)).map(o => [o.id, { id: o.id, time: ownTime(o.id, o._time, readShifts(date)), durationMins: o._dur, fixed: isFixed(o), done: completions[`${date}_${o.id}`] === true }])) })
      if (!plan) continue
      recipeTried.current.set(tag, epoch)
      recipePending.current.add(tag)
      const recipeStamp = JSON.stringify(recipe)
      const stillValid = () => {
        const snap = containerPartsRef.current
        let skipped = false
        try { skipped = (JSON.parse(localStorage.getItem('vivian_deleted_' + date) || '[]') || []).includes(hostId) } catch {}
        return partsMounted.current && currentStorageUser() === uid && todayStr() === date &&
          isOnline() && !pendingCount() && !skipped && snap?.owner === uid && snap.rows &&
          !snap.rows[key]?.value?.blocks?.[hostId] && !pendingParts.current.has(uid + ':' + key) &&
          JSON.stringify(recipesRef.current?.[hostId]) === recipeStamp
      }
      void (async () => {
        try {
          for (const c of plan.adds) {
            if (!stillValid() || !await addCommitment(c, { silent:true, noUndo:true, quietError:true })) return
          }
          if (stillValid()) await saveContainerParts(date, hostId, plan.layout, null)
        } finally {
          recipePending.current.delete(tag)
          // Re-read the latest layout before filling a second block. The
          // epoch also lets a reconnect that arrived mid-save retry this one.
          if (partsMounted.current) setRecipeRetry(n => n + 1)
        }
      })()
      break
    }
  }, [loading, containerRecipes, containerPartRows, commitments, completions, recurringTasksEnriched, scheduleExceptions, containerDayFor, addCommitment, saveContainerParts, recipeRetry])

  // ── Imported-event adoptions ─────────────────────────────────
  // "Add to my schedule" copies a read-only imported event into a real
  // commitment the user owns (so they can move/edit it freely), then records the
  // adoption so it reads as "Added" everywhere and is never offered twice.
  // Remember that an imported event now has a commitment of the user's own
  // standing in for it, so it reads as "Added" everywhere and is never offered
  // twice. Shared by "+ Schedule" and by editing an imported event into your
  // own schedule from Today.
  const markImportedAdopted = useCallback((key, commitmentId) => {
    setImportedAdoptions_(prev => {
      const next = { ...prev, [key]: commitmentId }
      setImportedAdoptions(next).catch(e => console.warn("[Bloom] adoption save failed:", e))
      return next
    })
  }, [])
  const adoptImportedEvent = useCallback((span, dateStr, timeHHMM, durationMins) => {
    const key = importedKey(span)
    if (importedAdoptions[key]) return
    // Random tail: "Spread out" adopts a whole pile in one tick, and a bare
    // timestamp would hand every one of them the same id.
    const cid = 'c-imp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    // A copy placed on a different day than the original says when it's
    // really due, so the deadline is never lost.
    const due = dateStr !== span.startDate && span.startDate
      ? ' · due ' + new Date(span.startDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      : ''
    addCommitment({
      id: cid,
      text: (span.label || 'Busy').trim(),
      date: dateStr,
      time: timeHHMM || null,
      durationMins: durationMins || null,
      cat: '', done: false,
      color: span.color || null,
      icon: span.icon || null,
      location: span.location || '',
      // Note where it came from. This must be `description` (kept in the meta
      // blob), NOT `note` — `commitments` has no `note` column, so passing one
      // makes the cloud insert fail ("could not find the 'note' column").
      description: (span.calendarName ? `From ${span.calendarName}` : 'From a subscribed calendar') + due,
      createdAt: new Date().toISOString(),
    })
    markImportedAdopted(key, cid)
  }, [importedAdoptions, addCommitment, markImportedAdopted])
  const updateCommitment = useCallback(async (id, changes, opts = {}) => {
    const { description, subtasks: stepsIn, cats, color, icon, location, startedAt, endedAt, block, routine, autoComplete, fixed, recordValues, extraSlots, during, parked, openEndedTimer: nextOpenTimer, inboxSince: _inboxSince, startExact: _shownExact, ...core } = changes   // startExact: display-only, never stored
    // Snapshot the prior values of exactly the fields being changed, so this
    // edit can be reversed later. Pure check-offs (only `done`) and pure subtask
    // check-offs (same subtask count) are skipped — they're not "edits".
    const beforeC = commitmentsRef.current.find(x => x.id === id) || {}
    const beforeMeta = commitmentMetaRef.current[id] || {}
    const subtasks = tickedByHand(stepsIn, beforeMeta.subtasks)
    let openEndedTimer = nextOpenTimer
    if (openEndedTimer === undefined && beforeMeta.openEndedTimer && beforeMeta.openEndedTimer.endAt == null) {
      if (block || core.durationMins > 0) openEndedTimer = null
      else if ((core.date !== undefined && core.date !== beforeC.date) || (core.time !== undefined && core.time !== beforeC.time)) {
        openEndedTimer = newOpenTimer({ ...beforeC, ...core })
      }
    }
    const timerAfter = openEndedTimer !== undefined ? openEndedTimer : beforeMeta.openEndedTimer
    if (timerAfter && timerAfter.endAt == null && core.done === true) delete core.done
    const coreKeys = Object.keys(core)
    const before = {}
    for (const k of coreKeys) if (k !== 'done') before[k] = beforeC[k] ?? null
    if (description !== undefined) before.description = beforeMeta.description ?? ''
    if (subtasks !== undefined)   before.subtasks = Array.isArray(beforeMeta.subtasks) ? beforeMeta.subtasks : []
    if (cats !== undefined)       before.cats = beforeMeta.cats
    if (color !== undefined)      before.color = beforeMeta.color ?? ''
    if (icon !== undefined)       before.icon = beforeMeta.icon ?? ''
    if (location !== undefined)   before.location = beforeMeta.location ?? ''
    if (openEndedTimer !== undefined) before.openEndedTimer = beforeMeta.openEndedTimer ?? null
    if (fixed !== undefined) before.fixed = beforeMeta.fixed ?? null
    if (extraSlots !== undefined) before.extraSlots = Array.isArray(beforeMeta.extraSlots) ? beforeMeta.extraSlots : []
    const subLen = Array.isArray(subtasks) ? subtasks.length : null
    const beforeSubLen = Array.isArray(beforeMeta.subtasks) ? beforeMeta.subtasks.length : 0
    // Given a day after waiting in the Inbox, or taken off its day: keep when
    // the wait started, so finishing it later can say how long it waited.
    const waitFrom = inboxSinceOnChange(beforeC, beforeMeta, core)
    // A step ticked after all: its own "Didn't get to it" comes off.
    if (Array.isArray(subtasks) && beforeC.date) for (const s of subtasks) {
      const sid = `${id}~${s.id}`
      if (s.done && !beforeMeta.subtasks?.find(x => x.id === s.id)?.done && saidNotDone(lifelogSnapshot().dayNotes[noteKey(beforeC.date, sid)])) setDayNote(beforeC.date, sid, { notDone: false, didntHappen: false, skipped: false }).catch(reportSaveError)
    }
    const ticked = opts.silent || !Array.isArray(subtasks) ? [] : subtasks.filter(s => s.done && beforeMeta.subtasks?.some(x => x.id === s.id && !x.done))
    if (ticked.length) checkOffInside(id, beforeC.date || dayKey(new Date()), ticked.map(s => s.id))
    const opened = opts.silent || !Array.isArray(subtasks) ? [] : subtasks.filter(s => !s.done && beforeMeta.subtasks?.some(x => x.id === s.id && x.done))
    if (opened.length) openInside(id, beforeC.date || dayKey(new Date()), opened.map(s => s.id))
    const meaningful =
      coreKeys.some(k => k !== 'done') ||
      (description !== undefined && (beforeMeta.description || '') !== (description || '')) ||
      (subLen !== null && subLen !== beforeSubLen) ||
      cats !== undefined || color !== undefined || icon !== undefined || location !== undefined ||
      (fixed !== undefined && fixed !== beforeMeta.fixed) || openEndedTimer !== undefined ||
      (extraSlots !== undefined && JSON.stringify(beforeMeta.extraSlots || []) !== JSON.stringify(extraSlots || []))
    try {
      if (Object.keys(core).length) {
        const updated = await dbUpdateCommitment(id, core)
        // Merge rather than replace: an edit made offline resolves to the
        // changed fields, so swapping the whole row in would blank the rest.
        setCommitments_(prev => prev.map(c => c.id===id ? { ...c, ...updated, ...('done' in core ? {} : { done: c.done }) } : c))   // a tick made beside this edit stands
      }
      if (description !== undefined || subtasks !== undefined || cats !== undefined || color !== undefined || icon !== undefined || location !== undefined || startedAt !== undefined || block !== undefined || routine !== undefined || autoComplete !== undefined || fixed !== undefined || recordValues !== undefined || extraSlots !== undefined || during !== undefined || parked !== undefined || openEndedTimer !== undefined || waitFrom !== undefined) {
        setCommitmentMeta_(prev => {
          const merged = { ...(prev[id] || {}) }
          if (openEndedTimer !== undefined) {
            if (openEndedTimer) merged.openEndedTimer = openEndedTimer
            else delete merged.openEndedTimer
          }
          if (waitFrom !== undefined) merged.inboxSince = waitFrom
          if (description !== undefined) merged.description = description
          if (subtasks !== undefined) merged.subtasks = subtasks
          if (cats !== undefined) {
            if (Array.isArray(cats) && cats.length > 1) merged.cats = cats
            else delete merged.cats
          }
          if (color !== undefined) {
            if (color) merged.color = color
            else delete merged.color
          }
          if (icon !== undefined) {
            if (icon) merged.icon = icon
            else delete merged.icon
          }
          if (location !== undefined) {
            if (location) merged.location = location
            else delete merged.location
          }
          if (startedAt !== undefined) {
            if (startedAt) merged.startedAt = startedAt
            else delete merged.startedAt
          }
          if (block !== undefined) {
            if (block) merged.block = true
            else delete merged.block
          }
          if (routine !== undefined) {
            if (routine) merged.routine = routine
            else delete merged.routine
          }
          if (autoComplete !== undefined) {
            if (autoComplete) merged.autoComplete = true
            else delete merged.autoComplete
          }
          if (fixed !== undefined) {
            if (typeof fixed === 'boolean') merged.fixed = fixed
            else delete merged.fixed
          }
          if (during !== undefined) {
            if (cleanDuring(during).length) merged.during = cleanDuring(during)
            else delete merged.during
          }
          if (recordValues !== undefined) {
            if (recordValues && Object.keys(recordValues).length) merged.recordValues = recordValues
            else delete merged.recordValues
          }
          if (extraSlots !== undefined) {
            if (Array.isArray(extraSlots) && extraSlots.length) merged.extraSlots = extraSlots
            else delete merged.extraSlots
          }
          // Taken off the day while Work ran over: when it was planned, so it
          // can go back (components/Today.jsx, After work).
          if (parked !== undefined) {
            if (parked) merged.parked = parked
            else delete merged.parked
          }
          const next = { ...prev, [id]: merged }
          setCommitmentMeta(next, prev).catch(reportSaveError)
          return next
        })
      }
      // Auto-complete the parent when all its subtasks are checked (and
      // un-complete it if one gets unchecked). Only kicks in when the item
      // actually has subtasks — a plain task is never forced done.
      if (Array.isArray(subtasks) && subtasks.length > 0 && !timerAfter) {
        const allDone = subtasks.every(s => s.done)
        setCommitments_(prev => {
          const cur = prev.find(x => x.id === id)
          if (!cur || !!cur.done === allDone) return prev
          if (allDone && stillOn({ ...cur, ...core, startedAt: startedAt ?? beforeMeta.startedAt }, core.date || cur.date, subtasks)) return prev
          dbUpdateCommitment(id, { done: allDone }).catch(reportSaveError)
          setCompletions_(cp => { const n = { ...cp, [id]: allDone }; setCompletion(id, allDone).catch(reportSaveError); return n })
          return prev.map(x => x.id === id ? { ...x, done: allDone } : x)
        })
      }
      if (!opts.silent && meaningful) recordChange({ kind: 'edit', entity: 'task', label: 'Edited “' + (beforeC.text || 'task') + '”', inverse: { op: 'update', entity: 'task', id, before } })
      // Keep the books in step with the edit: re-file the task into the folders
      // its labels point at now, and drop the entries a removed label orphaned.
      const after = { ...beforeC, ...core }
      const nextCats = cats !== undefined
        ? (cats || [])
        : ((Array.isArray(beforeMeta.cats) && beforeMeta.cats.length) ? beforeMeta.cats : (after.cat ? [after.cat] : []))
      const nextValues = recordValues !== undefined ? (recordValues || {}) : (beforeMeta.recordValues || {})
      recordTask({ id, text: after.text, date: after.date, durationMins: after.durationMins }, nextCats, nextValues)
      return true
    } catch (e) { reportSaveError(e); return false }
  }, [])
  const deleteCommitment = useCallback(async (id, opts = {}) => {
    // A picker snapshot can be stale. Only remove an Inbox task still undated
    // and unfinished at the storage boundary, before hiding it in the UI.
    if (opts.inboxOnly) {
      try { await dbDeleteInboxCommitment(id) }
      catch (e) { console.error(e); alert('Couldn’t remove this Inbox task. It may have been scheduled or completed elsewhere. Refresh Inbox and try again if it’s still there.'); return false }
    }
    // Snapshot what we're removing so Ctrl+Z can put it back exactly.
    // Read before the change: React may not have run the updaters below yet, and
    // a snapshot taken inside them came back without the notes, steps and color.
    const snapC = commitmentsRef.current.find(c => c.id === id) || null
    const snapMeta = commitmentMetaRef.current[id] || null
    setCommitments_(prev => prev.filter(c => c.id !== id))
    setCompletions_(prev => { const n = {...prev}; delete n[id]; return n })
    setCommitmentMeta_(prev => {
      if (!(id in prev)) return prev
      const n = { ...prev }; delete n[id]
      setCommitmentMeta(n, prev).catch(reportSaveError)
      return n
    })
    if (snapC) {
      const c = snapC, meta = snapMeta
      if (!opts.silent) recordChange({ kind: 'delete', entity: 'task', label: 'Deleted “' + (c.text || 'task') + '”', inverse: { op: 'restore', entity: 'task', snapshot: { core: c, meta } } })
      if (!opts.noUndo) pushUndo('deleted “' + (c.text || 'task') + '”', async () => {
        try {
          const created = await dbAddCommitment(c)   // c keeps its id → same row back
          setCommitments_(prev => [created, ...prev.filter(x => x.id !== created.id)])
          if (meta) setCommitmentMeta_(prev => { const n = { ...prev, [created.id]: meta }; setCommitmentMeta(n, prev).catch(reportSaveError); return n })
          // …and so does whatever it had written into the record folders.
          if (!opts.inboxOnly) recordTask({ id: created.id, text: created.text, date: created.date, durationMins: created.durationMins },
            (Array.isArray(meta?.cats) && meta.cats.length) ? meta.cats : (created.cat ? [created.cat] : []),
            meta?.recordValues || {})
        } catch (e) { reportSaveError(e) }
      })
    }
    // Whatever this task had written into the record folders goes with it.
    if (!opts.inboxOnly) {
      const trimmed = removeTaskEntries(trackerEntriesRef.current, id)
      if (trimmed !== trackerEntriesRef.current) saveTrackerEntries(trimmed)
    }
    try { await Promise.all([opts.inboxOnly ? null : dbDeleteCommitment(id), setCompletion(id, false)]); return true }
    catch (e) { reportSaveError(e); return false }
  }, [])

  // Pull a scheduled task off the calendar and pin it to the Thoughts board as
  // a sticky note — the replacement for the old "Move to Inbox". The task's text
  // becomes the note; the commitment itself is then deleted (which registers its
  // own undo, so Ctrl+Z brings the task back).
  const moveCommitmentToThoughts = useCallback(async c => {
    try { await addThought(c?.text || '') } catch (e) { reportSaveError(e) }
    deleteCommitment(c.id)
  }, [deleteCommitment])

  // ── Vacations CRUD ──────────────────────────────────────────
  const addVacation = useCallback(async v => {
    try {
      const created = await dbAddVacation(v)
      setVacations_(prev => [...prev, created])
    } catch (e) { reportSaveError(e) }
  }, [])
  const deleteVacation = useCallback(async id => {
    setVacations_(prev => prev.filter(v => v.id !== id))
    try { await dbDeleteVacation(id) } catch (e) { reportSaveError(e) }
  }, [])

  // ── Events CRUD (multi-day spans, non-blocking) ─────────────
  const addEvent = useCallback(async (e, opts = {}) => {
    try {
      const created = await dbAddEvent(e)
      setEvents_(prev => [...prev, created])
      if (!opts.silent) recordChange({ kind: 'add', entity: 'event', label: 'Added event “' + (created.label || 'event') + '”', inverse: { op: 'delete', entity: 'event', id: created.id } })
    } catch (err) { reportSaveError(err) }
  }, [])
  const deleteEvent = useCallback(async (id, opts = {}) => {
    const snap = eventsRef.current.find(e => e.id === id) || null
    setEvents_(prev => prev.filter(e => e.id !== id))
    if (snap && !opts.silent) recordChange({ kind: 'delete', entity: 'event', label: 'Deleted event “' + (snap.label || 'event') + '”', inverse: { op: 'restore', entity: 'event', snapshot: snap } })
    try { await dbDeleteEvent(id) } catch (e) { reportSaveError(e) }
  }, [])

  // Reverse one recorded change (the "delete an edit" action in Settings). Reads
  // the entry from the live mirror, applies its inverse with { silent:true } so
  // the reversal isn't itself logged, then marks the entry undone.
  const undoChange = useCallback(id => {
    const entry = changeHistoryRef.current.find(h => h.id === id)
    if (!entry || entry.undone) return
    const inv = entry.inverse || {}
    try {
      if (inv.op === 'delete') {
        if (inv.entity === 'event') deleteEvent(inv.id, { silent: true })
        else deleteCommitment(inv.id, { silent: true })
      } else if (inv.op === 'restore') {
        if (inv.entity === 'event') { if (inv.snapshot) addEvent(inv.snapshot, { silent: true }) }
        else { const s = inv.snapshot || {}; addCommitment({ ...(s.core || {}), ...(s.meta || {}) }, { silent: true }) }
      } else if (inv.op === 'update') {
        if (inv.entity === 'task') updateCommitment(inv.id, inv.before || {}, { silent: true })
      } else if (inv.op === 'restoreRoutine') {
        restoreRoutineFn(inv.group, inv.filings)
      }
    } catch (e) { reportSaveError(e) }
    setChangeHistory_(prev => {
      const next = prev.map(h => h.id === id ? { ...h, undone: true, undoneAt: new Date().toISOString() } : h)
      setChangeHistory(next).catch(() => {})
      return next
    })
  }, [addCommitment, updateCommitment, deleteCommitment, addEvent, deleteEvent, restoreRoutineFn])

  // Friday, Dec 11: put back what the midnight time and the late Sleep moved
  // (lib/fridayRepair.js). Once per device, only while that day isn't over,
  // and only for what is still where the bad move left it. Each change is in
  // the Edits list, so it can be undone there.
  const fridayRepaired = useRef(false)
  useEffect(() => {
    if (loading || fridayRepaired.current) return
    fridayRepaired.current = true
    try { if (localStorage.getItem(REPAIR_KEY)) return } catch { return }
    let gone = false
    ;(async () => {
      let moves = null
      try { moves = (await dbGet('day_moves'))?.[FRIDAY] || null } catch {}
      if (gone) return
      const plan = fridayRepairPlan(commitmentsRef.current, moves, todayStr())
      try { localStorage.setItem(REPAIR_KEY, new Date().toISOString()) } catch {}
      if (!plan) return
      for (const u of plan.updates) updateCommitment(u.id, u.changes)
      for (const id of plan.deletes) deleteCommitment(id)
      if (plan.moves) {
        try {
          localStorage.setItem('vivian_timeshift_' + FRIDAY, JSON.stringify(plan.moves.shifts))
          localStorage.setItem('vivian_deleted_' + FRIDAY, JSON.stringify(plan.moves.removed))
        } catch {}
        pushDayMoves(FRIDAY, plan.moves.shifts, plan.moves.removed)
        try { window.dispatchEvent(new Event(DAY_MOVES_EVENT)) } catch {}
      }
    })()
    return () => { gone = true }
  }, [loading])   // eslint-disable-line react-hooks/exhaustive-deps

  // Apply the two fixed times independently of the earlier Friday repair.
  // Remember each task separately so a later sync can still bring in the other.
  const fridayPinAttempts = useRef(new Set())
  useEffect(() => {
    if (loading || todayStr() < FRIDAY) return
    const readApplied = () => {
      try {
        const ids = JSON.parse(localStorage.getItem(FRIDAY_PINS_KEY) || '[]')
        return Array.isArray(ids) ? ids : []
      } catch { return [] }
    }
    const applied = new Set(readApplied())
    for (const { id, changes } of fridayEventPins(commitments, commitmentMeta)) {
      if (applied.has(id) || fridayPinAttempts.current.has(id)) continue
      fridayPinAttempts.current.add(id)
      const keepApplied = () => {
        try { localStorage.setItem(FRIDAY_PINS_KEY, JSON.stringify([...new Set([...readApplied(), id])])) } catch {}
      }
      if (Object.keys(changes).length) updateCommitment(id, changes).then(saved => { if (saved) keepApplied() })
      else keepApplied()
    }
  }, [loading, commitments, commitmentMeta, updateCommitment])

  // Wipe the history list (does not touch any tasks/events — just clears the log).
  const clearChangeHistory = useCallback(() => {
    setChangeHistory_(() => { setChangeHistory([]).catch(() => {}); return [] })
  }, [])

  // ── Manual time logs (Informatics) ──────────────────────────
  const addTimeLog = useCallback(entry => {
    const row = { id: 'tl-' + Date.now().toString(36), createdAt: new Date().toISOString(), ...entry }
    setTimeLogs_(prev => { const next = [row, ...prev]; setTimeLogs(next).catch(reportSaveError); return next })
  }, [])
  const deleteTimeLog = useCallback(id => {
    const at = timeLogs.findIndex(t => t.id === id), gone = timeLogs[at]
    setTimeLogs_(prev => { const next = prev.filter(t => t.id !== id); setTimeLogs(next).catch(reportSaveError); return next })
    if (gone) pushUndo('removed “' + (gone.title || 'logged time') + '”', () => setTimeLogs_(prev => {
      if (prev.some(t => t.id === id)) return prev
      const next = [...prev.slice(0, at), gone, ...prev.slice(at)]; setTimeLogs(next).catch(reportSaveError); return next
    }))
  }, [timeLogs, pushUndo])

  // ── Labels ↔ record folders ──────────────────────────────────
  // Everything that lets a tagged task write itself into a record folder. The
  // label wiring and the tracker blobs are mirrored into refs (and into the
  // lib/labels.js registers) so the dep-stable commitment CRUD below can read
  // the latest values without being rebuilt on every edit.
  const labelMetaRef      = useRef({})
  const categoriesRef     = useRef([])
  const trackerFoldersRef = useRef([])
  const trackerPeopleRef  = useRef([])
  const trackerEntriesRef = useRef([])
  const commitmentsLiveRef = useRef([])
  useEffect(() => { labelMetaRef.current = labelMeta; registerLabelMeta(labelMeta) }, [labelMeta])
  useEffect(() => { categoriesRef.current = categories }, [categories])
  useEffect(() => { trackerFoldersRef.current = trackerFolders; registerRecordFolders(trackerFolders) }, [trackerFolders])
  useEffect(() => { trackerPeopleRef.current = trackerPeople }, [trackerPeople])
  useEffect(() => { trackerEntriesRef.current = trackerEntries }, [trackerEntries])
  useEffect(() => { commitmentsLiveRef.current = commitments }, [commitments])

  // Each tracker blob is written whole, like the routine groups and time logs.
  // The ref is updated alongside the state so a second change in the same tick
  // (a task recording into two folders at once) builds on the first.
  const saveTrackerFolders = useCallback(next => {
    trackerFoldersRef.current = next; registerRecordFolders(next)
    setTrackerFolders_(next); setTrackerFolders(next).catch(reportSaveError)
  }, [])
  const saveTrackerPeople = useCallback(next => {
    trackerPeopleRef.current = next
    setTrackerPeople_(next); setTrackerPeople(next).catch(reportSaveError)
  }, [])
  const saveTrackerEntries = useCallback(next => {
    trackerEntriesRef.current = next
    setTrackerEntries_(next); setTrackerEntries(next).catch(reportSaveError)
  }, [])

  // Write (or clear) one label's record wiring. Passing null forgets it — used
  // when the label itself is deleted.
  const updateLabelMeta = useCallback((labelId, next) => {
    const merged = { ...labelMetaRef.current }
    if (next && ((next.folders || []).length || (next.fields || []).length)) merged[labelId] = { folders: next.folders || [], fields: next.fields || [] }
    else delete merged[labelId]
    const clean = normalizeLabelMeta(merged)
    labelMetaRef.current = clean
    registerLabelMeta(clean)
    setLabelMeta_(clean)
    setLabelMeta(clean).catch(reportSaveError)
  }, [])

  // Find (or quietly create) the person a record field named, inside one
  // folder. Newly created people are returned so the caller can persist them in
  // one write rather than one per field.
  const makePersonResolver = (pending) => (folderId, name) => {
    const wanted = (name || '').trim().toLowerCase()
    if (!wanted) return null
    const all = [...trackerPeopleRef.current, ...pending]
    const found = all.find(p => p.folderId === folderId && (p.name || '').trim().toLowerCase() === wanted)
    if (found) return found.id
    const person = {
      id: 'p-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      folderId, name: name.trim(),
      color: ACCENT_COLORS[all.filter(p => p.folderId === folderId).length % ACCENT_COLORS.length],
      createdAt: new Date().toISOString(),
    }
    pending.push(person)
    return person.id
  }

  // File one task into every record folder its labels link to — creating,
  // refreshing or removing its entries so the books always match the task. A
  // no-op when nothing changed, so it's safe to call on every save.
  const recordTask = useCallback((task, catIds, values) => {
    if (!task?.id) return
    const pending = []
    const next = syncTaskEntries({
      entries: trackerEntriesRef.current, task,
      catIds: catIds || [], values: values || {},
      categories: categoriesRef.current,
      resolvePerson: makePersonResolver(pending),
    })
    if (pending.length) saveTrackerPeople([...trackerPeopleRef.current, ...pending])
    if (next !== trackerEntriesRef.current) saveTrackerEntries(next)
  }, [saveTrackerEntries, saveTrackerPeople])

  // Re-file every task carrying a label whose record wiring just changed. This
  // is what makes tagging first and linking later work: link "Rental" to the
  // Rental folder and the tasks already tagged with it appear in that folder.
  const resyncLabel = useCallback((labelId) => {
    const meta = commitmentMetaRef.current
    for (const c of commitmentsLiveRef.current) {
      const m = meta[c.id] || {}
      const catIds = (Array.isArray(m.cats) && m.cats.length) ? m.cats : (c.cat ? [c.cat] : [])
      if (!catIds.includes(labelId)) continue
      recordTask({ id: c.id, text: c.text, date: c.date, durationMins: c.durationMins }, catIds, m.recordValues || {})
    }
  }, [recordTask])
  const saveLabelMeta = useCallback((labelId, next) => {
    updateLabelMeta(labelId, next)
    // Let the register settle before re-filing, so the sync reads the new links.
    setTimeout(() => resyncLabel(labelId), 0)
  }, [updateLabelMeta, resyncLabel])
  // Changing or deleting a label from a task sheet's row of labels.
  useEffect(() => {
    registerLabelEdit({
      update: updateCategoryFn,
      remove: (id) => {
        const cat = categoriesRef.current.find(c => c.id === id), meta = labelMetaRef.current[id]
        if (!cat) return
        deleteCategoryFn(id)
        if (meta) saveLabelMeta(id, null)
        pushUndo('deleted the label “' + cat.label + '”', async () => {
          await addCategoryFn({ ...cat })
          if (meta) saveLabelMeta(id, meta)
        })
      },
    })
    return () => registerLabelEdit(null)
  }, [updateCategoryFn, deleteCategoryFn, addCategoryFn, saveLabelMeta, pushUndo])

  // ── Record folders (the Records tab's trackers) ──────────────
  const addTrackerFolder = useCallback(folder => { saveTrackerFolders([...trackerFoldersRef.current, folder]) }, [saveTrackerFolders])
  const updateTrackerFolder = useCallback((id, changes) => {
    saveTrackerFolders(trackerFoldersRef.current.map(f => f.id === id ? { ...f, ...changes } : f))
  }, [saveTrackerFolders])
  const writeLabelMeta = useCallback(next => {
    labelMetaRef.current = next; registerLabelMeta(next)
    setLabelMeta_(next); setLabelMeta(next).catch(reportSaveError)
  }, [])
  // Deleting a folder takes its entries, its people and the labels that filed into
  // it along, and one Undo puts all of that back. Vivian (2026-12-27): deleting is
  // never the phone's "are you sure?" box.
  const deleteTrackerFolder = useCallback(id => {
    const at = trackerFoldersRef.current.findIndex(f => f.id === id), gone = trackerFoldersRef.current[at]
    if (!gone) return
    const entries = trackerEntriesRef.current.filter(e => e.folderId === id)
    const people = trackerPeopleRef.current.filter(p => p.folderId === id)
    const meta = labelMetaRef.current
    saveTrackerFolders(trackerFoldersRef.current.filter(f => f.id !== id))
    saveTrackerEntries(trackerEntriesRef.current.filter(e => e.folderId !== id))
    saveTrackerPeople(trackerPeopleRef.current.filter(p => p.folderId !== id))
    // Any label that filed into it stops pointing at a folder that's gone.
    const cleaned = {}
    let touched = false
    for (const [k, v] of Object.entries(meta)) {
      const folders = (v.folders || []).filter(l => l.folderId !== id)
      if (folders.length !== (v.folders || []).length) touched = true
      cleaned[k] = { ...v, folders }
    }
    if (touched) writeLabelMeta(normalizeLabelMeta(cleaned))
    pushUndo(`deleted the “${gone.name}” records`, () => {
      const now = trackerFoldersRef.current
      if (!now.some(f => f.id === id)) saveTrackerFolders([...now.slice(0, at), gone, ...now.slice(at)])
      const haveE = new Set(trackerEntriesRef.current.map(e => e.id))
      saveTrackerEntries([...trackerEntriesRef.current, ...entries.filter(e => !haveE.has(e.id))])
      const haveP = new Set(trackerPeopleRef.current.map(p => p.id))
      saveTrackerPeople([...trackerPeopleRef.current, ...people.filter(p => !haveP.has(p.id))])
      if (touched) writeLabelMeta(meta)
    })
  }, [saveTrackerFolders, saveTrackerEntries, saveTrackerPeople, writeLabelMeta, pushUndo])

  // Merge one record folder into another. Categories, people and entries move
  // across; labels that pointed at the old folder now point at the new one; and
  // a task that had been recorded in both folders collapses back into a single
  // entry, so it reads as one task again rather than two records of it.
  const mergeTrackerFolders = useCallback((sourceId, targetId) => {
    const res = mergeRecordFolders({
      folders: trackerFoldersRef.current, entries: trackerEntriesRef.current,
      people: trackerPeopleRef.current, sourceId, targetId,
    })
    if (!res) return null
    const before = { folders: trackerFoldersRef.current, people: trackerPeopleRef.current, entries: trackerEntriesRef.current, meta: labelMetaRef.current }
    saveTrackerFolders(res.folders); saveTrackerPeople(res.people); saveTrackerEntries(res.entries)
    writeLabelMeta(normalizeLabelMeta(remapLabelFolders(labelMetaRef.current, sourceId, targetId)))
    // Undo puts both folders back as they were; anything added since stays.
    const keepNew = (now, after, was) => { const ids = new Set(after.map(x => x.id)); return [...was, ...now.filter(x => !ids.has(x.id))] }
    pushUndo(`merged “${res.from}” into “${res.name}”`, () => {
      saveTrackerFolders(keepNew(trackerFoldersRef.current, res.folders, before.folders))
      saveTrackerPeople(keepNew(trackerPeopleRef.current, res.people, before.people))
      saveTrackerEntries(keepNew(trackerEntriesRef.current, res.entries, before.entries))
      writeLabelMeta(before.meta)
    })
    return res
  }, [saveTrackerFolders, saveTrackerPeople, saveTrackerEntries, writeLabelMeta, pushUndo])

  const addTrackerEntry = useCallback(entry => { saveTrackerEntries([...trackerEntriesRef.current, entry]) }, [saveTrackerEntries])
  const addTrackerEntries = useCallback(list => { saveTrackerEntries([...trackerEntriesRef.current, ...list]) }, [saveTrackerEntries])
  const deleteTrackerEntry = useCallback(id => {
    const at = trackerEntriesRef.current.findIndex(e => e.id === id), gone = trackerEntriesRef.current[at]
    saveTrackerEntries(trackerEntriesRef.current.filter(e => e.id !== id))
    if (gone) pushUndo('deleted an entry', () => {
      const now = trackerEntriesRef.current
      if (!now.some(e => e.id === id)) saveTrackerEntries([...now.slice(0, at), gone, ...now.slice(at)])
    })
  }, [saveTrackerEntries, pushUndo])
  const addTrackerPerson = useCallback(p => {
    const person = { id: 'p-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), color: ACCENT_COLORS[trackerPeopleRef.current.length % ACCENT_COLORS.length], createdAt: new Date().toISOString(), ...p }
    saveTrackerPeople([...trackerPeopleRef.current, person])
    return person
  }, [saveTrackerPeople])
  const updateTrackerPerson = useCallback((id, ch) => { saveTrackerPeople(trackerPeopleRef.current.map(p => p.id === id ? { ...p, ...ch } : p)) }, [saveTrackerPeople])
  const deleteTrackerPerson = useCallback(id => { saveTrackerPeople(trackerPeopleRef.current.filter(p => p.id !== id)) }, [saveTrackerPeople])

  // ── Saved tasks (one synced kv blob) ─────────────────
  // Reusable, date-less task presets. Each op writes the whole next array, like
  // the routine groups + time logs above.
  const addTaskTemplate = useCallback(tpl => {
    const row = { id: tpl.id || ('tpl-' + Date.now().toString(36)), createdAt: tpl.createdAt || new Date().toISOString(), ...tpl }
    setTaskTemplates_(prev => {
      if (prev.some(t => t.id === row.id) || (row.sourceRecurringId && savedMatch(prev, row))) return prev
      const next = [...prev, row]; setTaskTemplates(next, prev).catch(reportSaveError); return next
    })
  }, [])
  const updateTaskTemplate = (id, changes) => {
    if (typeof id === 'string' && id.startsWith('tpl-auto-repeat-')) return savedRepeats.change(id, changes).then(saved => {
      if (!saved) alert('This saved copy is no longer available. Your recurring task is unchanged.')
      return saved
    }).catch(e => { alert(e.message); return false })
    setTaskTemplates_(prev => { const next = prev.map(t => t.id === id ? { ...t, ...changes } : t); setTaskTemplates(next, prev).catch(reportSaveError); return next })
  }
  // Preset deletion never changes an existing day. Generated copies use a
  // confirmed tombstone, not an Undo that could overwrite another device's edit.
  const deleteTaskTemplate = id => {
    if (typeof id === 'string' && id.startsWith('tpl-auto-repeat-')) {
      const copy = savedRepeats.generated.find(t => t.id === id)
      if (!copy) return false
      return savedRepeats.change(id, null).then(gone => {
        if (gone) pushUndo('removed “' + (copy.text || 'task') + '” from Saved tasks', () => { savedRepeats.putBack(copy).catch(reportSaveError) })
        return gone
      }).catch(e => { alert(e.message); return false })
    }
    const at = manualTaskTemplates.findIndex(t => t.id === id)
    const gone = at >= 0 ? manualTaskTemplates[at] : null
    setTaskTemplates_(prev => { const next = prev.filter(t => t.id !== id); setTaskTemplates(next, prev).catch(reportSaveError); return next })
    if (gone) pushUndo('removed “' + (gone.text || 'task') + '” from Saved tasks', () => {
      setTaskTemplates_(prev => {
        if (prev.some(t => t.id === gone.id)) return prev
        const next = [...prev.slice(0, at), gone, ...prev.slice(at)]
        setTaskTemplates(next, prev).catch(reportSaveError); return next
      })
    })
  }

  // ── Wellness persist helpers (each one synced kv blob) ───────
  // The wellness tab composes the pure game/analysis logic in lib/wellness.js
  // and hands us the whole next value to save — mirroring the routine-group /
  // time-log pattern above (local state first, cloud write best-effort).
  const persistWlCheckins = useCallback(next => { setWlCheckins_(next); setWellnessCheckins(next).catch(reportSaveError) }, [])
  const persistWlEffects  = useCallback(next => { setWlEffects_(next);  setWellnessEffects(next).catch(reportSaveError) }, [])
  const persistWlEpisodes = useCallback(next => { setWlEpisodes_(next); setWellnessEpisodes(next).catch(reportSaveError) }, [])
  const persistWlGame     = useCallback(next => { setWlGame_(next);     setWellnessGame(next).catch(reportSaveError) }, [])
  const persistWlEmotions = useCallback(next => { registerEmotionPrefs(next); setWlEmotions_(next); setWellnessEmotions(next).catch(reportSaveError) }, [])
  // Feelings grouped on this phone before Bloom kept their folders through a restart
  // are put back from its version history, once (foldersBack in lib/fxFolders.js).
  const wlEmotionsRef = useRef(wlEmotions); wlEmotionsRef.current = wlEmotions
  useEffect(() => {
    if (loading) return
    const DONE = 'bloom-feeling-folders-back'
    try { if (localStorage.getItem(DONE)) return } catch { return }
    pastValues('wellness_emotions').then(past => {
      try { localStorage.setItem(DONE, '1') } catch { return }
      const now = wlEmotionsRef.current, back = foldersBack(now, past), ids = Object.keys(back)
      if (!ids.length) return
      persistWlEmotions({ ...now, folders: { ...now.folders, ...back } })
      pushUndo('Your feelings are back in their folders.', () => {
        const cur = wlEmotionsRef.current, folders = { ...cur.folders }
        for (const id of ids) if (folders[id] === back[id]) delete folders[id]
        persistWlEmotions({ ...cur, folders })
      }, { sentence: true })
    }).catch(e => console.warn('[Bloom] feeling folders not looked for:', e))
  }, [loading, persistWlEmotions, pushUndo])
  const persistWlTreasures = useCallback(next => { setWlTreasures_(next); setWellnessTreasures(next).catch(reportSaveError) }, [])
  const persistWlRules     = useCallback(next => {
    const clean = normalizeRule(next)
    setWlRules_(clean)
    setWellnessRules(clean).catch(reportSaveError)
  }, [])
  // A few days since your last check-in (lib/absence.js), worth one line on
  // Today. `awayMarks` is what you've already answered about it, from any of your
  // devices; null until that has been read.
  const [awayMarks, setAwayMarks] = useState(null)
  const wlAbsence = useMemo(() => (loading || !awayMarks ? null
    : checkInGap({ checkins: wlCheckins, episodes: wlEpisodes, rule: wlRules, marks: awayMarks })),
  [loading, awayMarks, wlCheckins, wlEpisodes, wlRules, Math.floor(medNow / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  // Answered or dismissed, it's done with. Returns how to bring it back, for Undo.
  const resolveWlAbsence = useCallback(id => { const was = awayMarks?.handled || null; setAwayMarks(markAbsenceHandled(id)); return () => setAwayMarks(markAbsenceHandled(was)) }, [awayMarks])
  // Later brings it back once.
  const laterWlAbsence = useCallback(id => setAwayMarks(markAbsenceLater(id)), [])
  // A mood, conditions or both were saved (components/DayRail.jsx MomentSheet).
  // The message says what and when, and takes it back.
  const wlNow = useRef({})
  wlNow.current = { checkins: wlCheckins, episodes: wlEpisodes, game: wlGame }
  const [momentEdit, setMomentEdit] = useState(null)   // { checkinId } while a saved one is open to change
  const momentLogged = useCallback((was, next, undo) => {
    const added = addedMoments(was, next)
    if (!added.length) return
    const effects = wlEffects?.length ? wlEffects : DEFAULT_EFFECTS
    const words = added.map(m => savedWords({ ...m, effects })).join(' · ')
    const cis = new Set(added.map(m => m.checkin?.id).filter(Boolean)), eps = new Set(added.flatMap(m => m.episodes.map(e => e.id)))
    pushUndo(words, () => {
      const L = wlNow.current
      if (cis.size) persistWlCheckins(L.checkins.filter(c => !cis.has(c.id)))
      if (eps.size) persistWlEpisodes(L.episodes.filter(e => !eps.has(e.id)))
      // Only what this one earned goes back; anything earned since stays.
      if (next.game && L.game === next.game) persistWlGame(was.game)
      undo?.()
    }, { sentence: true })
  }, [pushUndo, wlEffects, persistWlCheckins, persistWlEpisodes, persistWlGame])
  // One condition already logged, changed from wherever it's shown. `words` says so, with Undo for that one only.
  const changeFx = useCallback((epId, change, words = '') => {
    const was = wlNow.current.episodes.find(e => e.id === epId)
    if (!was) return
    const next = change(wlNow.current.episodes); wlNow.current = { ...wlNow.current, episodes: next }; persistWlEpisodes(next)
    if (words) pushUndo(words, () => persistWlEpisodes(wlNow.current.episodes.map(e => (e.id === epId ? was : e))), { sentence: true })
  }, [pushUndo, persistWlEpisodes])
  const fxName = (id) => (wlEffects?.length ? wlEffects : DEFAULT_EFFECTS).find(f => f.id === id)?.name || 'Condition'
  const rateFx = (epId, n) => changeFx(epId, list => rateEpisode(list, epId, n))
  const endFx = (effectId) => { const ep = activeEpisode(wlNow.current.episodes, effectId); if (ep) changeFx(ep.id, list => endEpisode(list, effectId), `${fxName(effectId)} ended`) }
  const saveMomentDetails = (next) => {
    const was = { checkins: wlCheckins, episodes: wlEpisodes }
    if (next.checkins !== was.checkins) persistWlCheckins(next.checkins)
    if (next.episodes !== was.episodes) persistWlEpisodes(next.episodes)
    setMomentEdit(null)
    pushUndo('Details saved.', () => {
      if (next.checkins !== was.checkins) persistWlCheckins(was.checkins)
      if (next.episodes !== was.episodes) persistWlEpisodes(was.episodes)
    }, { sentence: true })
  }
  // Bloom's read, and its questions: something missed, getting
  // somewhere late, the morning session. See components/Mind.jsx.
  // (planVer changes only when what's planned or ticked does, so the hook
  // doesn't re-walk every repeating task on each render.)
  // What is ticked. A one-off saved as finished (a ride Bloom logged, time in
  // an app, anything written straight to the table) is done even when no tick
  // was ever recorded for it; a recorded tick or untick still has the last word.
  const ticks = useMemo(() => {
    let out = completions
    for (const c of commitments) if (c.done && !(c.id in completions)) { if (out === completions) out = { ...completions }; out[c.id] = true }
    return out
  }, [completions, commitments])
  const planVer = useMemo(() => ({}), [commitments, commitmentMeta, recurringTaskRows, recurringMeta, scheduleExceptions, completions, categories, dayEditsVer, lifelogVer])   // eslint-disable-line react-hooks/exhaustive-deps
  // Where a search result for a page or a setting takes you (lib/appMap.js).
  const goToPlace = (go) => {
    if (!go) return
    if (go.settings) { setSettingsFocus(go.focus || null); setSettingsTab(go.settings); setSettingsOpen(true); return }
    setSettingsOpen(false)
    if (go.mind || go.view) openingAnItem()
    if (go.mind) { try { localStorage.setItem('bloom_insights_open', 'state') } catch {} ; openMindSettings(go.mind); setInsightsNonce(n => n + 1); setTab('informatics'); return }
    if (go.view) { try { localStorage.setItem('bloom_insights_open', go.view) } catch {} ; setInsightsNonce(n => n + 1) }
    if (go.tab) setTab(go.tab)
  }
  const setAsideRef = useRef(null)
  const markNotDoneRef = useRef(null)
  const placeAskKeys = useMemo(() => locReview.map(t => t.key), [locReview])
  // Changes when an answer about today's doses would change the reminder before bed.
  const medsVer = useMemo(() => [0, 1, 2, 3, 4, 5, 6].map(i => { const d = dayKey(new Date().setHours(12) + i * 86400000); return medsLeft(d, Infinity) ? 1 : 0 }).join(''), [medsLeft, medNow])
  const insightRows = useRef(null)   // filled below, once the tasks have their details
  const mindWatch = useMindWatch({
    insightRows, momentLogged, endFx, rateFx, medsLeft, medsVer,
    ready: !loading && placeEventsRead, now: medNow, todayVisible: tab === 'today',
    scheduledOn, planVer, placeStops, placeEvents,
    checkins: wlCheckins, persistCheckins: persistWlCheckins,
    effects: wlEffects, episodes: wlEpisodes, persistEpisodes: persistWlEpisodes, log,
    persistEffects: persistWlEffects, persistEmotionPrefs: persistWlEmotions, game: wlGame, persistGame: persistWlGame,
    readShifts, saveShifts, trips, usualLen,
    addTask: (c) => addCommitment(c, { silent: true }), openUntimedOn, doneUnlistedOn, nightDoneOn,
    emotionPrefs: wlEmotions, timeLogs, addTimeLog: addTimeLog,
    // "It did happen": tick it, the same as tapping its circle on the timeline.
    markDone: (t) => syncToggle(t.id, t.title, t.cat, t.kind === 'commitment' ? null : t.date, true),
    // Didn't get to it: record that, and leave the task on its day.
    markDidnt: (t) => markNotDoneRef.current?.(t),
    // Where your phone was already answers these, or asks about them (didYouDoAsk), so not asked here.
    askedElsewhere: placeAskKeys,
    // "An easier day?": move a plan to the inbox for later (moveToInbox is set up further down).
    setAside: (list, reason) => setAsideRef.current?.(list, reason),
    // A logged "Walk" takes the name you give your walks ("Walk Prince").
    renameTask: (id, text) => updateCommitment(id, { text }),
    pushUndo,
    openDaybreak: () => { setSettingsFocus(null); setSettingsTab('daybreak'); setSettingsOpen(true) }, closeSettings: () => setSettingsOpen(false),
  })
  useEffect(() => setAsleep(mindWatch.asleep), [mindWatch.asleep])
  // Custom-art uploads: the Art Studio mutates the in-memory override store
  // (lib/art.js) for an instant re-render, then hands us the whole map to sync.
  const persistArt         = useCallback(map  => { setArtOverrides(map).catch(reportSaveError) }, [])

  // Checking a task off checks off its checklist too. A one-off's subtasks
  // live in its meta; a repeating task's are ticked for that day only (the
  // same per-day keys the timeline writes, `${date}_${id}~${subId}`), and only
  // the ones that apply on that weekday. Unchecking it: openSubtasks, below.
  // Returns how to open again exactly the steps this ticked, for its Undo.
  // Except a weekly dose inside a medication: it is its own dose, and ticking
  // the medication doesn't say you took it (lib/doseRecords.js).
  const recurringMetaRef = useRef({})
  useEffect(() => { recurringMetaRef.current = savedRecurringMeta }, [savedRecurringMeta])
  const recurringLastRef = useRef({})
  useEffect(() => { recurringLastRef.current = recurringMeta }, [recurringMeta])
  const recurringRowsRef = useRef([])
  useEffect(() => { recurringRowsRef.current = recurringTaskRows }, [recurringTaskRows])
  const stepsTickedWith = useCallback((id, date) => {
    if (!date) return commitmentMetaRef.current[id]?.subtasks || []
    // A part inside a block (lib/blockParts.js) keeps its steps in the block's list.
    const subs = recurringMetaRef.current[id]?.subtasks || partForOccId(blockPartsSnapshot(), id)?.subtasks || []
    const own = isMedSync(id) ? new Set(ownDoseSteps({ ...recurringRowsRef.current.find(t => t.id === id), ...recurringMetaRef.current[id] }).map(s => s.id)) : null
    // With when each was last done, so one that isn't due isn't ticked.
    const last = (s) => recurringLastRef.current[id]?.subtasks?.find(x => x.id === s.id)?.last
    return subs.filter(s => stepOnDay({ ...s, last: last(s) }, date) && !own?.has(s.id))
  }, [])
  // Checking a step checks what is inside it, and checking a task checks what is
  // inside each of its steps, on every screen. One you said you didn't get to
  // keeps that. Returns how to open again exactly the ones this ticked.
  const checkOffInside = useCallback((id, day, stepIds) => {
    let takenBack = false, keys = []
    const setTicks = (done) => {
      setCompletions_(prev => ({ ...prev, ...Object.fromEntries(keys.map(k => [k, done])) }))
      keys.forEach(k => setCompletion(k, done, { keep: true }).catch(reportSaveError))
    }
    getStepTimes().then(({ subs }) => {
      if (takenBack) return
      keys = insideIds(nestedWithLast(subs, completionsRef.current), id, stepIds, day).filter(x => !saidNotDone(lifelogSnapshot().dayNotes[noteKey(day, x)]))
        .map(x => `${day}_${x}`).filter(k => !completionsRef.current[k])
      if (keys.length) setTicks(true)
    }).catch(reportSaveError)
    return () => { takenBack = true; if (keys.length) setTicks(false) }
  }, [])
  const checkOffSubtasks = useCallback((id, date) => {
    const meta = commitmentMetaRef.current[id]
    if (!date && Array.isArray(meta?.subtasks) && meta.subtasks.some(s => !s.done)) {
      const opened = new Set(meta.subtasks.filter(s => !s.done).map(s => s.id))
      const setSteps = (which, done) => setCommitmentMeta_(prev => {
        const cur = prev[id]
        if (!cur || !Array.isArray(cur.subtasks)) return prev
        const next = { ...prev, [id]: { ...cur, subtasks: cur.subtasks.map(s => { if (!which(s)) return s; const { withTask, ...x } = s; return done ? { ...x, done, withTask: true } : { ...x, done } }) } }
        setCommitmentMeta(next, prev).catch(reportSaveError)
        return next
      })
      setSteps(s => !s.done, true)
      return () => setSteps(s => opened.has(s.id), false)
    }
    if (!date) return null
    const keys = stepsTickedWith(id, date)
      .map(s => `${date}_${id}~${s.id}`)
      .filter(k => !completionsRef.current[k])
    if (!keys.length) return null
    const setTicks = (done) => {
      setCompletions_(prev => ({ ...prev, ...Object.fromEntries(keys.map(k => [k, done])) }))
      // Written one after another (setCompletion queues them), so none is lost.
      keys.forEach(k => setCompletion(k, done, { keep: true }).catch(reportSaveError))
    }
    setTicks(true)
    return () => setTicks(false)
  }, [])

  // Un-ticking a task or a step opens what its tick had ticked with it, and
  // leaves what you ticked yourself. Vivian (2026-12-26), of a routine whose
  // steps all stayed ticked: "I hadn't done any of it". Each returns how to tick
  // those again, for Undo.
  const openTicks = useCallback((keys) => {
    const setTicks = (done) => {
      setCompletions_(prev => ({ ...prev, ...Object.fromEntries(keys.map(k => [k, done])) }))
      keys.forEach(k => setCompletion(k, done, { keep: true }).catch(reportSaveError))
    }
    if (keys.length) setTicks(false)
    return () => { if (keys.length) setTicks(true) }
  }, [])
  const openInside = useCallback((id, day, stepIds) => {
    let takenBack = false, again = null
    const ticks = completionsRef.current, taps = logRef.current   // as they were at the tap
    getStepTimes().then(({ subs }) => {
      if (!takenBack) again = openTicks(tickedWithIt(insideIds(nestedWithLast(subs, ticks), id, stepIds, day).map(x => `${day}_${x}`), ticks, taps))
    }).catch(reportSaveError)
    return () => { takenBack = true; again?.() }
  }, [openTicks])
  const openSubtasks = useCallback((id, date, day) => {
    if (date) {
      const own = `${date}_${id}~`
      const keys = tickedWithIt(stepsTickedWith(id, date).map(s => own + s.id), completionsRef.current, logRef.current)
      const back = [openTicks(keys), keys.length ? openInside(id, day, keys.map(k => k.slice(own.length))) : null]
      return () => back.forEach(f => f?.())
    }
    const ids = new Set((commitmentMetaRef.current[id]?.subtasks || []).filter(s => s.done && s.withTask).map(s => s.id))
    if (!ids.size) return null
    const setSteps = (done) => setCommitmentMeta_(prev => {
      const cur = prev[id]
      if (!Array.isArray(cur?.subtasks)) return prev
      const next = { ...prev, [id]: { ...cur, subtasks: cur.subtasks.map(s => { if (!ids.has(s.id)) return s; const { withTask, ...x } = s; return done ? { ...x, done, withTask: true } : { ...x, done } }) } }
      setCommitmentMeta(next, prev).catch(reportSaveError)
      return next
    })
    setSteps(false)
    const inside = openInside(id, day, [...ids])
    return () => { setSteps(true); inside() }
  }, [openTicks, openInside, stepsTickedWith])

  // Change one task's steps, from what they are now (not from what a screen
  // showed earlier), so nothing else changed since is lost. fn: list → list.
  // Returns the new list, or null if nothing changed.
  const editSteps = useCallback((id, repeating, fn) => {
    const ref = repeating ? recurringMetaRef : commitmentMetaRef
    const before = ref.current, had = before[id]?.subtasks || []
    const list = fn(had)
    if (list === had) return null
    const next = { ...before, [id]: { ...(before[id] || {}), subtasks: list } }
    ref.current = next
    ;(repeating ? setRecurringMeta_ : setCommitmentMeta_)(prev => ({ ...prev, [id]: { ...(prev[id] || {}), subtasks: fn(prev[id]?.subtasks || []) } }))
    ;(repeating ? setRecurringMeta : setCommitmentMeta)(next, before).catch(reportSaveError)
    return list
  }, [])
  // A routine's inventory (components/FocusShelf.jsx), the same way.
  const editInventory = useCallback((id, fn) => {
    const before = recurringMetaRef.current, had = before[id]?.inventory || [], list = fn(had)
    if (list === had) return
    const next = { ...before, [id]: { ...(before[id] || {}), inventory: list } }
    recurringMetaRef.current = next
    setRecurringMeta_(prev => ({ ...prev, [id]: { ...(prev[id] || {}), inventory: fn(prev[id]?.inventory || []) } }))
    setRecurringMeta(next, before).catch(reportSaveError)
  }, [])
  // A ticked step now goes by another id: its tick and its one line in the log
  // move with it, at the time it was ticked, so it still counts once.
  const completionsRef = useRef({})
  useEffect(() => { completionsRef.current = completions }, [completions])
  const logRef = useRef([])
  useEffect(() => { logRef.current = log }, [log])
  const moveStepTick = useCallback(async (date, fromId, toId) => {
    const from = `${date}_${fromId}`, to = `${date}_${toId}`
    if (!completionsRef.current[from]) return
    completionsRef.current = { ...completionsRef.current, [from]: false, [to]: true }
    setCompletions_(prev => ({ ...prev, [from]: false, [to]: true }))
    const was = logRef.current.filter(e => e.storageKey === from)
    setLog_(prev => prev.map(e => e.storageKey === from ? { ...e, storageKey: to } : e))
    try {
      await setCompletion(to, true, { keep: true })
      await setCompletion(from, false, { keep: true })
      for (const e of was) {
        const { id, ...entry } = e
        await addLogEntry({ ...entry, storageKey: to })
        await deleteLogEntry(e.label, from)
      }
    } catch (e) { reportSaveError(e) }
  }, [])

  // ── Unified toggle ───────────────────────────────────────────
  const syncToggle = useCallback(async (id, label, tag, date, explicitNext, opts = {}) => {
    const storageKey = date ? `${date}_${id}` : id
    const isCommitment = commitments.some(c => c.id===id)
    const currentDone = isCommitment
      ? commitments.find(c => c.id===id)?.done
      : !!ticks[storageKey]
    // Callers that track an effective done-state (e.g. routine tasks that
    // auto-complete by time) pass the exact next value so the tap always flips
    // what's shown, not just the stored record.
    const nowDone = explicitNext === undefined ? !currentDone : !!explicitNext
    const timer = isCommitment && commitmentMetaRef.current[id]?.openEndedTimer
    if (nowDone && timer && timer.endAt == null && !opts.endedOpenTimer) return
    // Finished after waiting in the Inbox for days: the bigger celebration.
    if (nowDone && !currentDone && isCommitment && !commitmentMetaRef.current[id]?.block) {
      const cheer = inboxCheer(commitments.find(c => c.id === id), commitmentMetaRef.current[id])
      if (cheer) setInboxCheerShown({ ...cheer, key: Date.now() })
    }

    // A tick or un-tick of a dose (a medication, or a step of one) replaces
    // what you'd said about it; Undo puts that back too.
    let doseWas = null
    const isDose = isMedSync(id) || isMedSync(String(id).split('~')[0])
    // The steps this tick ticks (below), so Undo can open those and no others.
    let takenBack = false, reopenSteps = null
    pushUndo(opts.note || (nowDone ? 'checked off' : 'unchecked') + ' “' + (label || 'task') + '”', () => {
      takenBack = true
      syncToggle(id, label, tag, date, !!currentDone, { keepSteps: true, quiet: isDose, keepMarks: !!doseWas })
      reopenSteps?.()
      if (doseWas) setDayNote(doseWas.date, id, doseWas.marks).catch(() => {})
    }, { sentence: !!opts.note })

    // An event from a subscribed calendar that has been added to the schedule
    // exists twice over: the event itself, keyed by the feed, is what the
    // calendar views tick, and the task it became, keyed by its own id, is what
    // the timeline ticks. They are one thing to the user, so a tick on either
    // writes both — otherwise a task reads as done on one screen and not on the
    // next, and unchecking in one place leaves the other struck through.
    const twins = []
    for (const [impKey, cid] of Object.entries(importedAdoptions || {})) {
      if (!cid) continue
      if (cid === storageKey) twins.push(impKey)
      else if (impKey === storageKey) twins.push(cid)
    }
    const doneCommitments = [id, ...twins].filter(k => commitments.some(c => c.id === k))
    if (isCommitment || doneCommitments.length) {
      setCommitments_(prev => prev.map(c => doneCommitments.includes(c.id) ? {...c, done:nowDone} : c))
      doneCommitments.forEach(cid => dbUpdateCommitment(cid, { done: nowDone }).catch(reportSaveError))
    }
    // From the latest state, so several ticks in one go (a whole list ticked
    // off at once) each keep the others.
    setCompletions_(prev => {
      const next = { ...prev, [storageKey]: nowDone }
      twins.forEach(k => { next[k] = nowDone })
      return next
    })
    try {
      // An explicit tap is kept even when it's an un-tick, so a task that
      // auto-completes (a medication) stays un-ticked after a reload.
      await setCompletion(storageKey, nowDone, { keep: true })
      if (isDose) window.dispatchEvent(new Event(LIFELOG_EVENT))   // its open details read the tick again
      if (date && !String(id).includes('~')) window.dispatchEvent(new CustomEvent('bloom-repeat-check-saved', { detail:id }))
      for (const k of twins) await setCompletion(k, nowDone, { keep: true })
    } catch (e) { reportSaveError(e) }
    // `keepSteps`: finished early from Focus Now, so its open steps stay open.
    // `takenBack`: Undo was tapped before we got here.
    if (nowDone && !opts.keepSteps && !takenBack && !String(id).includes('/')) {
      const step = isStepTickId(id), cut = String(id).lastIndexOf('~'), task = step ? id.slice(0, cut) : id
      const day = date || opts.day || commitments.find(c => c.id === task)?.date || dayKey(new Date())
      const steps = step ? [id.slice(cut + 1)] : stepsTickedWith(id, date).map(s => s.id)
      const reopen = [step ? null : checkOffSubtasks(id, date), steps.length ? checkOffInside(task, day, steps) : null]
      reopenSteps = () => reopen.forEach(f => f?.())
    }
    // And un-ticking it opens those again, with Undo ticking them back.
    if (!nowDone && !opts.keepSteps && !takenBack && !String(id).includes('/')) {
      const step = isStepTickId(id), cut = String(id).lastIndexOf('~'), task = step ? id.slice(0, cut) : id
      const day = date || opts.day || commitments.find(c => c.id === task)?.date || dayKey(new Date())
      reopenSteps = step ? openInside(task, day, [id.slice(cut + 1)]) : openSubtasks(id, date, day)
    }
    // Ticked after all: the day's "Didn't get to it" (lib/notDone.js) comes off.
    if (nowDone) {
      const markDate = date || opts.day || commitments.find(c => c.id === id)?.date
      if (markDate) getDayNote(markDate, id).then(n => { if (saidNotDone(n)) return setDayNote(markDate, id, { notDone: false, didntHappen: false, skipped: false }) }).catch(() => {})
    }

    // A medication gets extra care: un-ticking it asks how you're doing (and
    // files that as the day's note); ticking it again clears the "skipped" or
    // "can't take it", and keeps why it was late.
    if (isDose) {
      const d0 = new Date()
      const medDate = date || commitments.find(c => c.id === id)?.date
        || `${d0.getFullYear()}-${String(d0.getMonth()+1).padStart(2,'0')}-${String(d0.getDate()).padStart(2,'0')}`
      if (!opts.keepMarks) getDayNote(medDate, id).then(n => {
        const marks = doseMarks(n)
        if (!Object.values(marks).some(Boolean)) return
        doseWas = { date: medDate, marks }
        return setDayNote(medDate, id, nowDone ? { skipped: false, unavailable: false } : { takenAt: null, unavailable: false, unavailableReason: null })
      }).catch(() => {})
      if (!nowDone && !opts.quiet && isMedSync(id)) {
        laterMedCheck({ id, date: medDate })   // the line below asks now, so the card waits
        const time = commitments.find(c => c.id === id)?.time || splitTimePrefix(label).time
        const pastAt = time ? Date.parse(`${medDate}T${time}`) : NaN
        announceMedSkip({ taskId: id, date: medDate, aboutAt: pastAt <= Date.now() ? pastAt : undefined,
          title: String(label || '').replace(/^\d{1,2}:\d{2}\s*[AP]M\s*—\s*/i, '') })
      }
    }

    if (nowDone) {
      // Add log entry on check
      const d = new Date()
      const dateKey   = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
      const dateLabel = d.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' })
      const entry = { date:dateKey, dateLabel, label, tag, ts:d.toISOString(), storageKey }
      setLog_(prev => [...prev, entry])
      addLogEntry(entry).catch(reportSaveError)
    } else {
      // Remove log entry on uncheck — match by label + storageKey
      setLog_(prev => {
        const next = prev.filter(e => !(e.label === label && e.storageKey === storageKey))
        // Also try matching just by label (older entries may not have storageKey)
        const next2 = next.length < prev.length ? next : prev.filter((e, i) => {
          if (e.label !== label) return true
          // Remove only the most recent matching entry
          const laterIdx = prev.findIndex((e2, i2) => i2 > i && e2.label === label)
          return laterIdx !== -1
        })
        return next2
      })
      deleteLogEntry(label, storageKey).catch(reportSaveError)
    }
  }, [completions, commitments, importedAdoptions, checkOffSubtasks])

  // An intentional save into elapsed time should work from every editor,
  // not just the new-task form and Inbox. Wait for the schedule save before
  // recording the checkmark; automatic timeline moves never opt in.
  const saveCommitmentSchedule = useCallback(async (id, changes, opts = {}) => {
    const before = commitmentsRef.current.find(c => c.id === id)
    const meta = commitmentMetaRef.current[id] || {}
    const snap = containerPartsRef.current
    const plan = partsForDay(containerLayoutMap(snap?.owner === currentStorageUser() ? snap?.rows : null), before?.date)
    const oldClock = before?.time?.slice(0, 5) || null
    const changesClock = ('time' in changes && (changes.time?.slice(0, 5) || null) !== oldClock)
    if ((plan.where[id] || plan.hosts[id]) &&
        (changesClock || ('date' in changes && changes.date !== before?.date) || changes.fixed === true || changes.location?.lat != null ||
          (plan.where[id] && (('durationMins' in changes && Number(changes.durationMins) !== Number(before?.durationMins)) ||
            changes.extraSlots?.length || changes.openEndedTimer)))) {
      if (!opts.silent && !opts.quietError) alert('Manage this task’s time in its block components first. Its schedule was not changed.')
      return false
    }
    const backfill = opts.backfillPast === true && !opts.silent && !isMedSync(id) && !completions[id]
      && shouldBackfillSchedule(before && { ...before, ...meta }, changes)
    const finishedTimer = !!before && !before.done && !completions[id] && !opts.silent
      && !!meta.openEndedTimer && meta.openEndedTimer.endAt == null && changes.openEndedTimer?.endAt != null
    const saved = await updateCommitment(id, changes, opts)
    if (saved && (backfill || finishedTimer)) await syncToggle(id, changes.text ?? before.text, changes.cat ?? before.cat, null, true, { endedOpenTimer: finishedTimer, ...(opts.keepSteps ? { keepSteps: true, note: opts.note } : {}) })
    return saved
  }, [completions, updateCommitment, syncToggle])

  // Answers from the medication card (MedDue). "took" ticks the dose and says
  // nothing about when; "skip" marks it missed (quietly: you already said so);
  // "start" and "move" keep it open and say when to ask (`at` for a move);
  // "saidSkip" is a missed one you say you skipped; "cant" says you couldn't take it, and leaves it open; "reason" says why;
  // "clear" takes the answer off, so it can be asked about again. The dose's
  // own details (DayNote.jsx) send the same answers. The plan never changes.
  // timeDose keeps the time you gave for it, and only that (lib/doseTime.js).
  const answerMedCheck = useCallback((dose, answer, reason) => {
    const { id, date, title } = dose, oneOff = commitmentsRef.current.find(c => c.id === id)
    const cat = dose.cat ?? oneOff?.cat ?? recurringRowsRef.current.find(t => t.id === String(id).split('~')[0])?.cat ?? ''
    if (answer === 'took') { syncToggle(id, title, cat, oneOff ? null : date, true); return }
    if (answer === 'reason') { setDayNote(date, id, { unavailableReason: reason || null }, { title }).catch(reportSaveError); return }
    if (answer === 'start' || answer === 'move') {
      const had = lifelogSnapshot().dayNotes[noteKey(date, id)], before = { ...doseMarks(had), ...dosePlan(had) }
      asOneUndo(() => {
        const at = answer === 'move' ? new Date(reason).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : ''
        pushUndo(at ? `${title} moved to ${at}.` : `Started ${title}.`, () => { setDayNote(date, id, before, { title }).catch(reportSaveError) }, { sentence: true })
        // Today's own row starts too, as its Start now does.
        if (!at && date === dayKey(Date.now())) window.dispatchEvent(new CustomEvent('bloom-start-dose', { detail: { id: String(id).split('~')[0] } }))
      })
      setDayNote(date, id, answer === 'move' ? { movedTo: reason, startedAt: null, skipped: false, unavailable: false, saidSkipped: false } : { startedAt: new Date().toISOString(), movedTo: null }, { title }).catch(reportSaveError)
      return
    }
    const key = oneOff ? id : `${date}_${id}`, was = completionsRef.current[key], marks = doseMarks(lifelogSnapshot().dayNotes[noteKey(date, id)])
    const tick = (v) => {
      setCompletions_(prev => { const next = { ...prev }; if (v === undefined) delete next[key]; else next[key] = v; return next })
      setCompletion(key, v === true, { keep: v !== undefined }).then(() => window.dispatchEvent(new Event(LIFELOG_EVENT))).catch(reportSaveError)
    }
    const next = answer === 'skip' || answer === 'saidSkip' ? { skipped: true, takenAt: null, notDone: false, didntHappen: false, saidSkipped: answer === 'saidSkip' } : answer === 'cant' ? { unavailable: true, unavailableReason: null, saidSkipped: false } : { skipped: false, unavailable: false, unavailableReason: null, saidSkipped: false, movedTo: null, startedAt: null, notDone: false, didntHappen: false }
    asOneUndo(() => {
      const plan = dosePlan(lifelogSnapshot().dayNotes[noteKey(date, id)])
      pushUndo(answer === 'skip' || answer === 'saidSkip' ? `${title}: ${NOT_DONE_LABEL.toLowerCase()}.` : answer === 'cant' ? `Can’t take ${title}.` : `Cleared the answer for ${title}.`, () => {
        if (was !== true && was !== completionsRef.current[key]) tick(was)
        setDayNote(date, id, { ...marks, ...plan }, { title }).catch(reportSaveError)
      }, { sentence: true })
      if (was === true || oneOff?.done) syncToggle(id, title, cat, oneOff ? null : date, false, { quiet: true, keepMarks: true })
      else if (answer === 'skip') tick(false)
    })
    setDayNote(date, id, next, { title }).catch(reportSaveError)
  }, [syncToggle, asOneUndo, pushUndo])
  useEffect(() => {
    const h = (e) => answerMedCheck(e.detail.dose, e.detail.answer, e.detail.reason)
    window.addEventListener(DOSE_ANSWER_EVENT, h)
    return () => window.removeEventListener(DOSE_ANSWER_EVENT, h)
  }, [answerMedCheck])
  const timeDose = useCallback((dose, at) => setDayNote(dose.date, dose.id, { takenAt: at, skipped: false }, { title: dose.title }), [])
  // ── The inbox (located tasks that didn't happen there) ───────
  const fmt12 = (hhmm) => { if (!hhmm) return ''; const [h, m] = hhmm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }
  const moveToInbox = useCallback(async (t, reason) => {
    await addToInbox({ key: t.key, kind: t.kind, taskId: t.id, date: t.date, time: t.time, time12: fmt12(t.time), title: t.title, cat: t.cat,
      place: t.place, seen: t.seen ? { name: t.seen.name || '' } : null, reason })
    // Quietly: the inbox itself is the way back, not an undo toast.
    if (t.kind === 'recurring') skipRecurringOccurrence(t.id, t.date, { silent: true })
    else updateCommitment(t.id, { date: null, time: null }, { silent: true })
  }, [skipRecurringOccurrence, updateCommitment])   // eslint-disable-line react-hooks/exhaustive-deps
  // The easier-day sheet hands over plain timeline items, which carry the start
  // time as a clock reading rather than "HH:MM".
  // All of them move together, and one Undo puts each back on its day and time.
  setAsideRef.current = (list, reason) => {
    const moves = list.map(t => {
      const d = new Date(t.startMs), time = Number.isFinite(t.startMs) ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : (t.time || null)
      const was = t.kind === 'commitment' ? commitmentsRef.current.find(c => c.id === t.id) : null
      return { t, was: was && { date: was.date, time: was.time }, saved: moveToInbox({ ...t, time }, reason).catch(reportSaveError) }
    })
    if (!moves.length) return
    pushUndo(moves.length === 1 ? `Moved ${list[0].title} to the inbox.` : `Moved ${moves.length} plans to the inbox.`, () => {
      for (const { t, was, saved } of moves) saved.then(async () => {
        const item = inboxSnapshot().items.find(i => i.key === t.key)
        // Already dealt with from the inbox since: leave it as it is.
        if (!item) return
        if (t.kind === 'recurring') unskipRecurringOccurrence(t.id, t.date)
        else if (was) await updateCommitment(t.id, was, { silent: true })
        await removeFromInbox(item.id)
      }).catch(reportSaveError)
    }, { sentence: true })
  }
  const didDo = useCallback((t) => {
    syncToggle(t.id, t.title, t.cat, t.kind === 'recurring' ? t.date : null, true)
    decide(t.key, 'done').catch(() => {})
  }, [syncToggle])
  const didNotDo = useCallback((t) => { moveToInbox(t, 'said-no').catch(() => {}) }, [moveToInbox])
  // "Didn't get to it" (lib/notDone.js), from wherever you say it: the circle,
  // a task's menu, "Did it happen?", the location question. The day keeps the
  // task, marked so, and nothing goes to the inbox. A tick comes off with it,
  // and one Undo puts both back. t: { id, date, title, cat, time, mins }, and
  // `once` when its tick isn't kept by day (a one-off, a synced event).
  const markNotDone = useCallback(async (t, on = true) => {
    // Nothing to take off: its dash comes from what it is in.
    if (!on && !saidNotDone(lifelogSnapshot().dayNotes[noteKey(t.date, importedAdoptions?.[t.id] || t.id)])) return
    const id = importedAdoptions?.[t.id] || t.id, { date, title } = t, oneOff = commitmentsRef.current.find(c => c.id === id)
    if (isMedSync(id) || isMedSync(String(id).split('~')[0])) { answerMedCheck({ id, date, title, cat: t.cat }, on ? 'skip' : 'clear'); return }
    const once = !!oneOff || !!t.once, was = lifelogSnapshot().dayNotes[noteKey(date, id)]
    const before = { notDone: !!was?.notDone, didntHappen: !!was?.didntHappen, skipped: !!was?.skipped }
    const meta = { title, time: t.time || '', durationMins: t.mins ?? (Number.isFinite(t.endMs) ? Math.round((t.endMs - t.startMs) / 60000) : null) }
    // A step of a one-off task keeps its tick in the task's own list.
    const [parent, sid] = String(id).split('~'), box = isStepTickId(id) && commitmentMetaRef.current[parent]?.subtasks?.find(s => s.id === sid)
    const setBox = (done) => setCommitmentMeta_(prev => {
      if (!Array.isArray(prev[parent]?.subtasks)) return prev
      const next = { ...prev, [parent]: { ...prev[parent], subtasks: prev[parent].subtasks.map(s => s.id === sid ? { ...s, done } : s) } }
      setCommitmentMeta(next, prev).catch(reportSaveError)
      return next
    })
    let saved
    asOneUndo(() => {
      if (on && box?.done) { setBox(false); pushUndo(`${title}: ${NOT_DONE_LABEL.toLowerCase()}.`, () => setBox(true), { sentence: true }) }
      pushUndo(on ? `${title}: ${NOT_DONE_LABEL.toLowerCase()}.` : `${title}: cleared.`, () => { saved.then(() => setDayNote(date, id, before, meta)).catch(reportSaveError) }, { sentence: true })
      if (on && (oneOff?.done || t.ticked || completionsRef.current[once ? id : `${date}_${id}`] === true)) syncToggle(id, title, t.cat, once ? null : date, false, { quiet: true })
    })
    saved = setDayNote(date, id, { notDone: !!on, didntHappen: false, skipped: false }, meta)
    try { await saved } catch (e) { reportSaveError(e); throw e }
  }, [answerMedCheck, asOneUndo, importedAdoptions, pushUndo, syncToggle])
  markNotDoneRef.current = markNotDone
  // Did you say so for this task on this day? A synced event you added to the
  // schedule is the task it became.
  const isNotDone = useCallback((id, date) => saidNotDone(lifelogSnapshot().dayNotes[noteKey(date, importedAdoptions?.[id] || id)]), [importedAdoptions])
  const didntDo = useCallback((t) => { markNotDone(t).then(() => decide(t.key, 'not-done')).catch(() => {}) }, [markNotDone])
  const inboxToday = useCallback((i) => {
    const today = dayKey(Date.now())
    if (i.kind === 'commitment') updateCommitment(i.taskId, { date: today, time: null })
    else addCommitment({ id: 'c-ib-' + Date.now().toString(36), text: i.title, date: today, time: null, cat: i.cat || '', done: false, location: i.place, createdAt: new Date().toISOString() })
    removeFromInbox(i.id).catch(() => {})
  }, [updateCommitment, addCommitment])
  const inboxDone = useCallback((i) => {
    if (i.kind === 'commitment') {
      updateCommitment(i.taskId, { date: i.date, time: i.time || null })
      syncToggle(i.taskId, i.title, i.cat, null, true)
    } else {
      unskipRecurringOccurrence(i.taskId, i.date)
      syncToggle(i.taskId, i.title, i.cat, i.date, true)
    }
    removeFromInbox(i.id, 'done').catch(() => {})
  }, [updateCommitment, syncToggle, unskipRecurringOccurrence])
  const inboxRemove = useCallback((i) => { removeFromInbox(i.id).catch(() => {}) }, [])
  // What the rest of Bloom would say above today's timeline. Today puts these
  // in order with its own and shows one (lib/oneLine.js).
  const bigDays = useMemo(() => eventsFor(commitments, externalSpans), [commitments, externalSpans])
  const repeats = useMemo(() => recurringTaskRows.map(r => String(r?.label || '').replace(/^\d\d?:\d\d\s*—\s*/, '')), [recurringTaskRows])
  const missWhy = useMissWhy({ on: mindWatch.askMissed !== false, planOf: scheduledOn, stops: placeStops, sessions: appUse, texts: doseTexts, checkins: wlCheckins, episodes: wlEpisodes, effects: wlEffects, now: medNow, pushUndo })
  const focusRuns = useFocusRuns()
  const whoEntries = useCallback(() => tagPeople(computeEntries({ log, commitments, recurringTasks: recurringTaskRows, completions, timeLogs, focusRuns })), [log, commitments, recurringTaskRows, completions, timeLogs, focusRuns])
  const feelingNames = useMemo(() => Object.fromEntries((wlEmotions?.custom || []).map(e => [e.id, e.name])), [wlEmotions])
  const howItWent = useFollowUp({ repeats, planOf: (d) => scheduledOn(d).filter(t => Number.isFinite(t.startMs)).map(t => ({ s: t.startMs, e: t.endMs, done: t.done, block: t.block })), events: bigDays, checkins: wlCheckins, feels: mindWatch.songFeels, quiet: !!missWhy.line || missWhy.askedToday, episodes: wlEpisodes, now: medNow, pushUndo, entriesOf: whoEntries, feelings: feelingNames })
  const quietOffers = [...(mindWatch.offers || []),
    inboxOffer(inbox.items, { onToday: inboxToday, onDone: inboxDone, onRemove: inboxRemove })].filter(Boolean)
  // Meds are asked about by the blob too: its "?" stays until the dose is answered.
  const [untickedMed, clearUnticked] = useUnticked()
  const medAsk = { due: !!untickedMed || pendingMeds.length > 0, sheet: (close) => <MedDue nick={mindWatch.daybreak?.you?.nick} movedTo={medMovedTo} onPutBack={putMedBack} pending={pendingMeds} isTaken={d => completions[`${d.date}_${d.id}`] === true} onTime={timeDose} onAnswer={answerMedCheck} texts={doseTexts} unticked={untickedMed} onUnticked={clearUnticked} onEmpty={close} /> }
  // Everything else Bloom asks comes from the blob, one at a time: what's about right now, then why something
  // was missed or how it went, then what's from earlier. Two about the same task are one question.
  const [didOpen, setDidOpen] = useState(null)
  const didAsk = didYouDoAsk(pendingAsks, () => setDidOpen(pendingAsks[0].key))
  const asks = rankLines([...(mindWatch.asks || []).filter(a => !(missWhy.quietMood && a.kind === 'mood')), didAsk], { now: medNow })
  // A physical condition that's still going (lib/conditionCheck.js).
  const checkNow = () => {
    if (mindWatch.askBody === false || !wlEpisodes.some(e => !e.end)) return null
    const day = dayKey(Date.now()), t = Date.now()
    const wokeAt = (mindWatch.nights || []).map(n => n.wakeMs).filter(ms => ms <= t && dayKey(ms) === day).at(-1) || null
    const busyUntil = Math.max(0, ...scheduledOn(day).filter(x => x.stays && !x.block && (!x.done || x.assumed) && !x.notDone && x.startMs <= t && x.endMs > t && x.endMs - x.startMs <= 3 * 3600000).map(x => x.endMs))
    const due = dueCheck({ episodes: wlEpisodes, effects: wlEffects?.length ? wlEffects : DEFAULT_EFFECTS, now: t, wokeAt, busyUntil })
    return due && { key: `fx:${due.ep.id}:${due.ep.checkedAt || ''}`, check: due.ep.id, icon: due.fx.icon, about: [], say: `Bloom is asking about ${due.fx.name}.`,
      onSave: n => changeFx(due.ep.id, list => rateEpisode(list, due.ep.id, n), n ? `${due.fx.name}, ${n}/10` : `${due.fx.name}, still going`),
      onClose: () => changeFx(due.ep.id, list => skipCheck(list, due.ep.id)) }
  }
  const nowAsk = asks.find(a => ['eat', 'break', 'easy'].includes(a.kind))
  const aboutIt = [howItWent, missWhy.line].find(a => a && !asks.some(o => ['did', 'miss'].includes(o.kind) && o.about?.some(id => a.about.includes(id))))
  const blobAsk = nowAsk || checkNow() || aboutIt || asks[0] || null
  const didSheet = didAsk && didOpen === didAsk.item.key && <AskClose.Provider value={{ close: () => setDidOpen(null) }}>
    <DidItHappen items={[didAsk.item]} today={dayKey(Date.now())} sub={didAsk.sub} onDid={didDo} onMissed={didntDo} onMove={didNotDo} /></AskClose.Provider>
  // ── Inbox tasks (no date, not done) ──────────────────────────
  // Published to a small shared store so the add sheet's "Inbox tasks" bubble
  // and the Thoughts page show the same list. Giving one a day, finishing it or
  // deleting it also clears any "didn't happen at its place" inbox entry that
  // pointed at the same task, so it isn't left asking about a task that moved.
  useEffect(() => {
    const clearMissed = (id) => inboxSnapshot().items.filter(i => i.kind === 'commitment' && i.taskId === id)
      .forEach(i => removeFromInbox(i.id).catch(() => {}))
    const list = commitments.filter(c => isInboxTask({ ...c, block: commitmentMeta[c.id]?.block }, completions)).map(c => ({
      ...c,
      description: commitmentMeta[c.id]?.description ?? '',
      subtasks: commitmentMeta[c.id]?.subtasks ?? [],
      cats: commitmentMeta[c.id]?.cats ?? (c.cat ? [c.cat] : []),
      color: commitmentMeta[c.id]?.color ?? null,
      icon: commitmentMeta[c.id]?.icon ?? null,
      location: commitmentMeta[c.id]?.location ?? null,
      routine: commitmentMeta[c.id]?.routine ?? null,
      autoComplete: commitmentMeta[c.id]?.autoComplete ?? false,
      fixed: commitmentMeta[c.id]?.fixed,
      recordValues: commitmentMeta[c.id]?.recordValues ?? null,
      during: commitmentMeta[c.id]?.during ?? [],
      extraSlots: commitmentMeta[c.id]?.extraSlots ?? [],
      openEndedTimer: commitmentMeta[c.id]?.openEndedTimer ?? null,
      startedAt: commitmentMeta[c.id]?.startedAt ?? null,
    }))
    publishInboxTasks(list, {
      schedule: async (id, changes) => {
        // An editor opened from Inbox is for this undated task. If another
        // action has already moved or completed it, don't let a stale draft
        // reschedule, overwrite, or resurrect that record.
        const current = commitmentsRef.current.find(c => c.id === id)
        if (!current || !isInboxTask({ ...current, block: commitmentMetaRef.current[id]?.block }, completions)) return false
        const saved = await saveCommitmentSchedule(id, changes, { backfillPast: true })
        if (saved && changes?.date) clearMissed(id)
        return saved
      },
      // Finished without ever being scheduled: it lands on today, checked off.
      done: async (t) => {
        const current = commitmentsRef.current.find(c => c.id === t.id)
        if (!current || !isInboxTask({ ...current, block: commitmentMetaRef.current[t.id]?.block }, completions)) return false
        if (!await updateCommitment(t.id, { date: dayKey(Date.now()), time: null }, { silent: true })) return false
        await syncToggle(t.id, current.text, current.cat, null, true)
        clearMissed(t.id)
        return true
      },
      remove: (id) => { deleteCommitment(id); clearMissed(id) },
      removeFromPicker: async (id) => {
        if (!list.some(t => t.id === id) || !await deleteCommitment(id, { inboxOnly: true })) return false
        clearMissed(id)
        return true
      },
    })
  }, [commitments, commitmentMeta, completions, updateCommitment, saveCommitmentSchedule, syncToggle, deleteCommitment])
  // To-dos jotted while doing something else ("I need to order sunscreen" in a
  // routine step, a task's checklist, the Notes page) become saved tasks once
  // that step is finished, unless one already covers them (lib/useTodoCatcher.js).
  const catcherTasks = useMemo(() => commitments.map(c => ({ ...c,
    description: commitmentMeta[c.id]?.description ?? '', subtasks: commitmentMeta[c.id]?.subtasks ?? [], block: commitmentMeta[c.id]?.block })), [commitments, commitmentMeta])
  const catcherRecurring = useMemo(() => recurringTaskRows.map(t => ({ ...t, ...(recurringMeta[t.id] || {}) })), [recurringTaskRows, recurringMeta])
  useTodoCatcher({ loading, tasks: catcherTasks, templates: taskTemplates, recurring: catcherRecurring, completions, notes, act: {
    addTask: (row) => addCommitment(row),
    deleteTask: (id) => deleteCommitment(id),
    setSteps: (id, subtasks) => updateCommitment(id, { subtasks }),
    pushUndo,
  } })
  // A suggested place: yes gives the repeating task that place (in its meta);
  // no stops suggesting it.
  const acceptPlaceSuggestion = useCallback(async (sg) => {
    // From now on: yesterday's and today's earlier occurrences aren't reviewed
    // (recorded first, so the new place can't trigger a question about them).
    const now = Date.now()
    await decide([dayKey(now - 86400000), dayKey(now)].map(date => `${date}_${sg.taskId}`), 'kept').catch(() => {})
    const { name, lat, lng, radius } = sg.place
    setRecurringMeta_(prev => {
      const next = { ...prev, [sg.taskId]: { ...(prev[sg.taskId] || {}), location: { name, lat, lng, radius: radius || null, autoStart: false } } }
      setRecurringMeta(next, prev).catch(reportSaveError)
      return next
    })
  }, [])
  const dismissPlaceSuggestion = useCallback((sg) => {
    setSuggestNo(prev => {
      const next = { ...prev, [sg.taskId]: true }
      try { localStorage.setItem('bloom_place_suggest_no', JSON.stringify(next)) } catch {}
      return next
    })
  }, [])

  const laterMedCheck = useCallback((dose) => {
    setMedSnooze(prev => {
      const now = Date.now(), key = `${dose.date}_${dose.id}`, yesterday = dayKey(new Date(now).setHours(12) - 86400000)
      const next = Object.fromEntries(Object.entries(prev).filter(([k]) => k.slice(0, 10) >= yesterday))
      next[key] = askAgainAt(now)
      try { localStorage.setItem('bloom_med_snooze', JSON.stringify(next)) } catch {}
      return next
    })
  }, [])

  // Drop a task's stored completion record entirely (as opposed to syncToggle,
  // which records an explicit true/false). With no record, a routine / block /
  // auto-complete task falls back to being ticked purely by the clock — checked
  // once its window has passed, unchecked until then. Used when the timeline
  // re-times such a task so its checkmark follows the new time, not a stale tap.
  const clearCompletion = useCallback((id, date) => {
    const storageKey = date ? `${date}_${id}` : id
    setCompletions_(prev => {
      if (!(storageKey in prev)) return prev
      const next = { ...prev }; delete next[storageKey]
      setCompletion(storageKey, false).catch(reportSaveError)
      return next
    })
  }, [])

  if (loading) return (
    <div style={{ minHeight:'100vh', background:'#FAFAF7', display:'flex', alignItems:'center', justifyContent:'center' }}>
      <div style={{ textAlign:'center' }}>
        <div style={{ fontFamily:'Cormorant Garamond, serif', fontSize:28, color:'#1C2B1A', marginBottom:8 }}>Loading…</div>
        <div style={{ fontSize:12, color:'#9B8E7E' }}>{isUsingSupabase ? 'Connecting to cloud storage' : 'Using local storage'}</div>
      </div>
    </div>
  )

  // Commitments as the UI sees them: core rows merged with their description +
  // subtasks from the meta blob. Internal logic (syncToggle, reminders) keeps
  // using the raw `commitments` state; only children get this enriched view.
  const commitmentsView = commitments.map(c => ({
    ...c,
    description: commitmentMeta[c.id]?.description ?? '',
    thoughtPhotoIds: commitmentMeta[c.id]?.thoughtPhotoIds ?? [],
    subtasks: commitmentMeta[c.id]?.subtasks ?? [],
    cats: commitmentMeta[c.id]?.cats ?? (c.cat ? [c.cat] : []),
    color: commitmentMeta[c.id]?.color ?? null,
    icon: commitmentMeta[c.id]?.icon ?? null,
    location: commitmentMeta[c.id]?.location ?? null,
    startedAt: placeByOcc[`${c.id}@${c.date}`]?.start ?? commitmentMeta[c.id]?.startedAt ?? null,
    endedAt: placeByOcc[`${c.id}@${c.date}`] ? placeByOcc[`${c.id}@${c.date}`].end : (commitmentMeta[c.id]?.endedAt ?? null),
    startExact: !!placeByOcc[`${c.id}@${c.date}`],
    block: commitmentMeta[c.id]?.block ?? false,
    parked: commitmentMeta[c.id]?.parked ?? null,
    openEndedTimer: commitmentMeta[c.id]?.openEndedTimer ?? null,
    routine: commitmentMeta[c.id]?.routine ?? null,
    autoComplete: commitmentMeta[c.id]?.autoComplete ?? false,
    fixed: commitmentMeta[c.id]?.fixed,
    during: commitmentMeta[c.id]?.during ?? [],
    recordValues: commitmentMeta[c.id]?.recordValues ?? null,
    extraSlots: commitmentMeta[c.id]?.extraSlots ?? [],
  }))
  insightRows.current = { commitments: commitmentsView, recurringTasks: recurringTasksEnriched, completions }

  const sharedProps = {
    // Every consumer reads todos[k] || weekState[k] — both point at the same
    // completions object rather than keeping two copies in sync.
    todos: ticks, weekState: ticks, syncToggle, markNotDone, isNotDone, clearCompletion, pushUndo, asOneUndo,
    log, appendLog, notes, updateNotes,
    fcProgress, updateFcProgress, fcStudied, updateFcStudied,
    scheduled, addScheduledTask,
    containerDayFor, containerPartRows, saveContainerParts: containerPartRows ? saveContainerParts : null, containerRecipes, saveContainerRecipe: containerRecipes ? saveContainerRecipe : null,
    commitments: commitmentsView, addCommitment, updateCommitment: saveCommitmentSchedule, deleteCommitment, moveCommitmentToThoughts,
    vacations, addVacation, deleteVacation,
    // The Calendar sees the user's own events plus the read-only spans from any
    // enabled subscribed calendars (Mom's family calendar, etc.). Editing/adding
    // still only ever touches the user's own `events` (EventsManager gets those
    // raw), and reminders never fire for the external ones.
    events: [...events, ...externalSpans], addEvent, deleteEvent,
    // Subscribed-calendar plumbing the Day/Week/Month views share: the config
    // (for the visibility legend + its toggle), the read-only event spans (only
    // from enabled calendars), and the "add to my schedule" adoption map + action.
    externalCalendars: extCalendars, toggleCalendar,
    externalEvents: externalSpans,
    importedAdoptions, adoptImportedEvent, markImportedAdopted,
    categories,
    // History-based label prediction for the add sheet (no blind defaults).
    labelModel,
    // Unified recurring schedule — the rule-enriched templates, the synced skip
    // map, and the operations Today/Week/Calendar share so all three stay in sync.
    recurringTasks: recurringTasksEnriched,
    arrangedAt, recurringExceptions: scheduleExceptions, workDaysOff: workDaysOff.days, workOffAsk: workDaysOff.ask, putWorkBack, workUnsure,
    occStarted: occStartedAll,
    // Check-ins and place visits have loaded, so Work reads as located if you checked in.
    placesReady: !loading && placeEventsRead,
    occEnded: occEndedAll,
    // Which of those came from the Shortcut (a real arrival) rather than the
    // first time the open app happened to see you there.
    occExact: placeByOcc,
    placeStops,
    addRecurringTask: addRecurringTaskFn,
    updateRecurringTask: updateRecurringTaskFn, editSteps, editInventory, moveStepTick,
    deleteRecurringTask: deleteRecurringTaskFn,
    skipRecurringOccurrence,
    unskipRecurringOccurrence,
    // Routine groups + their CRUD, shared so Today/Calendar can tint by them
    // and the Recurring tab can manage them.
    routines,
    addRoutine: addRoutineFn,
    updateRoutine: updateRoutineFn,
    deleteRoutine: deleteRoutineFn,
    // Saved tasks — reusable date-less presets the add sheet can pull from.
    taskTemplates,
    // …and its changes, so a task on the day can be saved into it and the
    // Saved tasks sheet can file them in folders and remove them.
    addTaskTemplate, updateTaskTemplate, deleteTaskTemplate,
  }

  return (
    <div className="app-page">
      <div className="shimmer-bg" aria-hidden="true" />
      <div className="bg-illustration" aria-hidden="true" />
      {tab === 'today' && <WeatherGround weather={motions.includes('weather')} jar={mindWatch.jar} />}
      <SeasonalEffects layers={drawn(motions, resolveSeason(season).effect)} />
      <header className="header">
        <div className="header-top">
          <div className="header-left">
            <button className="hamburger-btn" onClick={() => setNavOpen(true)}
              title="Menu" aria-label="Open menu">
              <MenuIcon />
            </button>
            <h1 className="header-title">Bloom</h1>
          </div>
          <div className="header-actions">
            <span className={`storage-badge ${isUsingSupabase ? 'cloud' : 'local'}`}>
              {isUsingSupabase ? 'Cloud sync on' : 'Local storage'}
            </span>
            <button className="icon-btn" onClick={() => setSearchOpen(true)}
              title="Search" aria-label="Search">
              <SearchIcon />
            </button>
            <button className="icon-btn" onClick={openSettings}
              title="Settings" aria-label="Settings">
              <GearIcon />
            </button>
          </div>
        </div>
        <nav className="nav">
          {MENU_TABS.map(t => (
            <button key={t.id} className={`nav-btn ${tab===t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="content">
        {momentEdit && <MomentDetails key={momentEdit.checkinId} {...mindWatch.checkInProps} checkinId={momentEdit.checkinId} checkins={wlCheckins} episodes={wlEpisodes}
          title={momentEdit.title} sub={momentEdit.sub} pics={momentEdit.pics} onSave={(next) => { saveMomentDetails(next); momentEdit.onSaved?.() }} onClose={() => setMomentEdit(null)} />}
        <SongPrefs.Provider value={mindWatch.songPrefs || null}>
        {tab==='today' && <ScreenGuard name="today"><Today       {...sharedProps} jarDate={mindWatch.jar?.date} campfire={mindWatch.campfire} nameAsk={mindWatch.nameAsk} blobAsk={blobAsk} medAsk={medAsk} weatherChip={mindWatch.weatherChip} offers={quietOffers} appendLog={appendLog} scheduled={scheduled} deleteCommitment={deleteCommitment} usualLeaveMins={usualLeave} scheduledOn={scheduledOn} onLogFood={mindWatch.openFood} onPhoto={mindWatch.openPhoto} pics={mindWatch.pics} onOpenPic={mindWatch.openPic} putOnTask={mindWatch.putOnTask} foods={mindWatch.foods} onOpenMeal={mindWatch.openMeal}
          appUse={appUse} plays={mindWatch.plays} bedtime={mindWatch.bedtime} sleepPlan={mindWatch.sleepPlan} nights={mindWatch.nights} sleepBadges={mindWatch.badges} sleepNeedHours={mindWatch.sleepNeedHours}
          nowSong={mindWatch.nowSong} songFeels={mindWatch.songFeels} rateSong={mindWatch.rateSong}
          placesExtras={{ now: locationNow, plans: todayLined, suggestions: placeSuggestions, onAcceptSuggestion: acceptPlaceSuggestion, onDismissSuggestion: dismissPlaceSuggestion }}
          wlCheckins={wlCheckins} persistWlCheckins={persistWlCheckins}
          wlEffects={wlEffects} persistWlEffects={persistWlEffects}
          wlEpisodes={wlEpisodes} persistWlEpisodes={persistWlEpisodes}
          wlGame={wlGame} persistWlGame={persistWlGame}
          wlEmotions={wlEmotions} persistWlEmotions={persistWlEmotions}
          wlRules={wlRules} wlAbsence={wlAbsence} onResolveAbsence={resolveWlAbsence} onLaterAbsence={laterWlAbsence} momentLogged={momentLogged} changeFx={changeFx} rateFx={rateFx} endFx={endFx} onEditMoment={setMomentEdit}
          jumpTo={todayJump} onJumpConsumed={() => setTodayJump(null)} openSaved={openSaved} onSavedOpened={() => setOpenSaved(false)}
          onOpenWellness={() => setTab('wellness')} /></ScreenGuard>}
        {tab==='calendar' && <ScreenGuard name="calendar"><Calendar    {...sharedProps} jumpTo={jumpTo} dayBadges={mindWatch.badges} doneDays={mindWatch.doneDays}
          ownEvents={events} openEvents={openEvents} onEventsOpened={() => setOpenEvents(false)}
          openInToday={(date, taskId) => { openingAnItem(); setTodayJump({ date, taskId, nonce: Date.now() }); setTab('today') }} /></ScreenGuard>}
        {tab==='thoughts' && <ScreenGuard name="thoughts"><ThoughtsBoard addCommitment={addCommitment} addRecurringTask={addRecurringTaskFn}
          categories={categories} routines={routines} taskTemplates={taskTemplates} labelModel={labelModel}
          appendLog={appendLog} pushUndo={pushUndo} /></ScreenGuard>}
        {papersMounted && <ScreenGuard name="papers"><Papers hidden={tab !== 'papers'} onShow={() => { setSettingsOpen(false); setTab('papers') }} /></ScreenGuard>}
        {tab==='mcat' && <ScreenGuard name="mcat"><McatReport /></ScreenGuard>}
        {tab==='recurring' && <ScreenGuard name="recurring"><RecurringTasksManager recurringTasks={{ tasks: recurringTasksEnriched }}
          addRecurringTask={addRecurringTaskFn} updateRecurringTask={updateRecurringTaskFn}
          deleteRecurringTask={deleteRecurringTaskFn} clearRecurringTasks={clearRecurringTasksFn} pushUndo={pushUndo}
          categories={categories} taskTemplates={taskTemplates} labelModel={labelModel}
          routines={routines} addRoutine={addRoutineFn} updateRoutine={updateRoutineFn} deleteRoutine={deleteRoutineFn} /></ScreenGuard>}
        {tab==='wellness' && <ScreenGuard name="wellness"><BloomWellness
          checkins={wlCheckins} persistCheckins={persistWlCheckins}
          effects={wlEffects} persistEffects={persistWlEffects}
          episodes={wlEpisodes} persistEpisodes={persistWlEpisodes}
          game={wlGame} persistGame={persistWlGame} momentLogged={momentLogged} rateFx={rateFx} endFx={endFx}
          treasures={wlTreasures} persistTreasures={persistWlTreasures}
          emotionPrefs={wlEmotions} persistEmotionPrefs={persistWlEmotions}
          rules={wlRules} persistRules={persistWlRules}
          log={log} onOpenInsights={() => { try { localStorage.setItem('bloom_insights_open', 'body') } catch {} ; setInsightsNonce(n => n + 1); setTab('informatics') }} /></ScreenGuard>}
        {tab==='informatics' && <ScreenGuard name="informatics"><Informatics key={insightsNonce} stateCard={mindWatch.card} patternAnswers={mindWatch.patternAnswers} openTaskDate={(date, taskId) => { openingAnItem(); setTodayJump({ date, taskId, nonce: Date.now() }); setTab('today') }} scheduledOn={scheduledOn} placesExtras={{ now: locationNow, plans: todayLined, suggestions: placeSuggestions, onAcceptSuggestion: acceptPlaceSuggestion, onDismissSuggestion: dismissPlaceSuggestion }} commitments={commitmentsView} recurringTasks={recurringTasksEnriched} completions={completions} log={log} categories={categories} timeLogs={timeLogs} addTimeLog={addTimeLog} deleteTimeLog={deleteTimeLog} wlCheckins={wlCheckins} wlEffects={wlEffects} wlEpisodes={wlEpisodes} placeStops={placeStops} mapStops={mapStops} longStops={longStops} longUse={longUse} appUse={appUse} webRows={mindWatch.webRows} plays={mindWatch.plays} genres={mindWatch.genres} nights={mindWatch.nights} songTags={mindWatch.songTags} phases={mindWatch.phases} nightFix={mindWatch.nightFix} songFeels={mindWatch.songFeels} feelChoices={mindWatch.songPrefs?.choices || []} /></ScreenGuard>}
        {tab==='records' && <ScreenGuard name="records"><Insights
          folders={trackerFolders} people={trackerPeople} entries={trackerEntries}
          addFolder={addTrackerFolder} updateFolder={updateTrackerFolder} deleteFolder={deleteTrackerFolder}
          mergeFolders={mergeTrackerFolders}
          addEntry={addTrackerEntry} addEntries={addTrackerEntries} deleteEntry={deleteTrackerEntry}
          addPerson={addTrackerPerson} updatePerson={updateTrackerPerson} deletePerson={deleteTrackerPerson}
          commitments={commitmentsView} categories={categories} labelMeta={labelMeta}
          addCategory={addCategoryFn} updateLabelMeta={saveLabelMeta} pushUndo={pushUndo} /></ScreenGuard>}
        </SongPrefs.Provider>
      </main>
      <PagePlace page={tab} />
      {/* Today has it in its own ⋯ stack. */}
      {tab !== 'today' && <ScrollJump key={tab} alone />}

      <SettingsDrawer daybreak={mindWatch.daybreak}
        open={settingsOpen} onClose={() => setSettingsOpen(false)} pushUndo={pushUndo}
        settingsTab={settingsTab} setSettingsTab={(t) => { setSettingsFocus(null); setSettingsTab(t) }}
        connect={mindWatch.connect} settingsFocus={settingsFocus}
        changeHistory={changeHistory} undoChange={undoChange} clearChangeHistory={clearChangeHistory}
        notes={notes} updateNotes={updateNotes}
        events={events} commitments={commitments}
        recurring={recurringReminderItems} locatedCount={locatedTaskCount}
        externalCalendars={extCalendars} calendarStatuses={calStatuses}
        addCalendar={addCalendar} toggleCalendar={toggleCalendar}
        removeCalendar={removeCalendar} refreshOneCalendar={refreshOneCalendar}
        updateCalendar={updateCalendar} removedCalendars={removedCalendars} putBackCalendar={putBackCalendar}
        font={font} setFont={setFont} theme={theme} setTheme={setTheme}
        season={season} setSeason={setSeason}
        customColor={customColor} setCustom={setCustom}
        background={background} setBackground={setBackground} customBg={customBg} setCustomBg={setCustomBg}
        mobileBackground={mobileBackground} setMobileBackground={setMobileBackground}
        mobileCustomBg={mobileCustomBg} setMobileCustomBg={setMobileCustomBg}
        layout={layout} setLayout={setLayout} soundOn={soundOn} setSound={setSound}
        motions={motions} pickMotions={pickMotions}
        admin={admin} persistArt={persistArt} onOpenPage={id => { setSettingsOpen(false); setTab(id) }} />

      {mindWatch.overlay || didSheet}
      <SearchOverlay
        open={searchOpen} onClose={() => setSearchOpen(false)}
        commitments={commitmentsView} events={events} log={log} notes={notes}
        onOpenTab={(t) => setTab(t)}
        onGo={goToPlace}
        onJump={date => { openingAnItem(); setTab('calendar'); setJumpTo({ date, nonce: Date.now() }) }} />

      {madeAgain && <AddItemModal key={madeAgain.key} {...madeAgain.props} refill={madeAgain.held} startSaved={false} categories={categories} routines={routines}
        templates={taskTemplates} labelModel={labelModel} onClose={() => setMadeAgain(null)} />}

      <InboxCheer cheer={inboxCheerShown} onDone={() => setInboxCheerShown(null)} />

      {/* Timeline shift results and global Undo share one stack, so a
          schedule change cannot put either message over the other's buttons. */}
      <div className="bloom-feedback-stack">
        <div id="bloom-shift-feedback" className="bloom-shift-feedback" />
        {undoToast && (
          <div className="bloom-undo-toast" data-testid="undo-toast" data-sentence={undoToast.sentence ? '' : undefined} style={{ padding: undoToast.action ? '8px 8px 8px 18px' : '10px 18px',
            pointerEvents: undoToast.action ? 'auto' : 'none' }}>
            <span style={{ minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}><InlineIcon id="undo" /> {undoToast.text}</span>
            {undoToast.action && (
              <button type="button" onClick={runUndo}
                style={{ flexShrink:0, background:'rgba(255,255,255,.16)', color:'white', border:'none', borderRadius:999,
                  padding:'6px 16px', fontSize:13, fontWeight:700, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }}>
                Undo
              </button>
            )}
          </div>
        )}
      </div>

      {/* Mobile side-nav drawer (phones only; CSS hides it on desktop). Its
          rows are drag sources: hold one and drag it onto the bottom bar. */}
      <MobileNav open={navOpen} onOpen={() => setNavOpen(true)} onClose={() => setNavOpen(false)}
        tab={tab} setTab={setTab} onOpenSettings={openSettings}
        bind={bindDrag} dragging={() => !!dragLive.current} />

      {/* Mobile bottom tab bar (phones only) — a user-arranged set of
          destinations. Drag rows in from the side menu; long-press one and drag
          it off to remove. Everything not on the bar still lives in the side
          menu (top-left) and Settings is always reachable there. */}
      <nav className={`bottom-nav ${drag ? 'dragging-src' : ''}`}>
        {barItems.map(id => {
          const m = barItemMeta(id)
          const active = id === 'settings' ? settingsOpen : (tab === id && !settingsOpen)
          return (
            <button key={id} className={`bottom-nav-btn ${active ? 'active' : ''}`}
              style={{ touchAction: 'none' }} {...bindDrag(id, 'bar', 'hold')}>
              <span className="bottom-nav-icon"><BottomBarGlyph id={id} /></span>
              <span className="bottom-nav-label">{m.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Drag overlay — the floating item under the finger + a live preview of
          where it will land on the bar (or a "release to remove" cue). */}
      {drag && (() => {
        const base = barItems.filter(x => x !== drag.id)
        let list, activeIndex
        if (drag.overBar) {
          const i = Math.max(0, Math.min(base.length, drag.index ?? base.length))
          list = [...base.slice(0, i), drag.id, ...base.slice(i)]
          activeIndex = i
        } else {
          list = base; activeIndex = -1
        }
        const meta = barItemMeta(drag.id)
        return (
          <div className="bar-drag-layer">
            <nav className="bottom-nav bar-drag-preview">
              {list.map((id, i) => {
                const m = barItemMeta(id)
                return (
                  <div key={id} className={`bottom-nav-btn ${i === activeIndex ? 'drop-target' : ''}`}>
                    <span className="bottom-nav-icon"><BottomBarGlyph id={id} /></span>
                    <span className="bottom-nav-label">{m.label}</span>
                  </div>
                )
              })}
            </nav>
            {drag.removing && (
              <div className="bar-remove-hint">Release to remove {meta.label}</div>
            )}
            <div className={`bar-drag-ghost ${drag.removing ? 'removing' : ''}`} style={{ left: drag.x, top: drag.y }}>
              <span className="bottom-nav-icon"><BottomBarGlyph id={drag.id} /></span>
              <span className="bottom-nav-label">{drag.removing ? 'Remove' : meta.label}</span>
            </div>
          </div>
        )
      })()}

      {/* Quietly reports the connection and anything still waiting to upload.
          Renders nothing at all when online with an empty queue. */}
      <SyncStatus />
    </div>
  )
}
