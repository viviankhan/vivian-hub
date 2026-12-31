// src/components/Mind.jsx
// ─────────────────────────────────────────────────────────────
// Bloom paying attention, and asking.
//
//   useMindWatch(…)  — the one hook App calls. It works out, from what the app
//     already knows, when you went to bed and got up (lib/sleep.js), what you
//     missed and what you were late to (lib/mind.js), and how you seem to be
//     running (lib/phase.js); and it returns the card for Today plus whatever
//     question is due:
//
//       <MorningSheet>                    good morning, the first time Bloom is opened that day (Daybreak.jsx)
//       <GoodnightSheet>                  goodnight, from the blob's "Zzz" (Daybreak.jsx)
//       <SleepMode>                       only the sky, from goodnight until you wake (Daybreak.jsx)
//       <PromptCheckIn>                   a shared mood and condition check-in
//       <DidItHappen>                     something is still unchecked — did it happen?
//       <HowItFelt>                       it did — how did it feel? Only if you want to say
//       <MindCard>                        Bloom's read (manic · depressive · mixed · stable), with its reasons
//
// One question at a time, each asked once, every one skippable. An answer
// with a mood is also a check-in, so it lands on the rail and in the charts
// with what it was about.
// ─────────────────────────────────────────────────────────────
import TimeField from './TimeField.jsx'
import { NOT_DONE_LABEL } from '../lib/notDone.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PromptCheckIn, { AskClose, PromptSheet, SleepSheetClose } from './PromptCheckIn.jsx'
import { MomentSheet, momentValues } from './DayRail.jsx'
import { savePhotos } from '../lib/photos.js'
import { learnedSleep } from '../lib/eveningPlan.js'
import { laterMorning, undoLater } from '../lib/morningFit.js'
import { nudgeFor, sleepPlan, bodyAskFor, appAskFor, justCheckedIn, automaticMoodAllowed } from '../lib/mind.js'
import { setSleepPlan, setWakeAlarm } from '../lib/storage.js'
import { Closet } from './Wardrobe.jsx'
import CallYou from './CallYou.jsx'
import { GoodnightSheet, MorningSheet, SleepMode, WeatherSheet } from './Daybreak.jsx'
import { WeatherPic } from './WeatherPics.jsx'
import { aheadFor, dayBeads, firstTomorrow, partsOf } from '../lib/daybreak.js'
import { dayHours, dayWeather, dayWords, degrees, nowWeather, usesF, weatherSpot } from '../lib/weather.js'
import { givenSpot, keepWeather, useWeather } from '../lib/weatherStore.js'
import { fill } from '../lib/callYou.js'
import { homeSpot } from '../lib/homeSpot.js'
import { getSavedPlaces } from '../lib/places.js'
import { getWellnessMind, setWellnessMind } from '../lib/storage.js'
import { dbGet, dbMergeSet, currentStorageUser } from '../lib/storage.js'
import { deletePhoto } from '../lib/photos.js'
import FoodLog from './FoodLog.jsx'
import { usePhotoLog } from './PhotoLog.jsx'
import { nutritionWords } from '../lib/foodIntake.js'
import { SLOT_WORD, mealFace, useFoodPhoto, whenWords } from './FoodPhoto.jsx'
import { mealEvidenceFromFood, readFoodEntries, updateFoodEntry } from '../lib/foodIntake.js'
import { removeFoodPhoto, sweepFoodPhotos, writeFoodPhoto } from '../lib/foodPhotoCache.js'
import { getJournal, loadLifelog, snapshot as lifelog } from '../lib/lifelog.js'
import { useMissing } from '../lib/useCoverage.js'
import { useFocusRuns } from '../lib/focusRuns.js'
import { allMoods, linksFrom, breakAsk as findBreakAsk } from '../lib/moodLinks.js'
import { getVisits as presenceVisits, PRESENCE_EVENT } from '../lib/presence.js'
import { dayPath } from '../lib/dayPath.js'
import { spotName, PLACE_NAMES_EVENT } from '../lib/placeNames.js'
import { kindOfStop } from '../lib/placeLog.js'
import { activityLogs } from '../lib/placeKinds.js'
import { tripMode, modeMeta, RIDE_EVENT } from '../lib/ride.js'
import { appSessions, usageByDay, usualMins, daySummary, isVideoApp } from '../lib/usage.js'
import { DayStrip, AppRows } from './ScreenDay.jsx'
import { webByDay, deviceLabel } from '../lib/web.js'
import { Cover } from './NowPlaying.jsx'
import AppIcon from './AppIcon.jsx'
import { webSyncAvailable, getWebSource, fetchWebVisits, webStatus } from '../lib/webSync.js'
import { WebConnect, MusicConnect } from './Connections.jsx'
import { SONG_STATES, fetchRecent, mergePlays, musicByDay, songSigns, suggestTags, fetchListens, readFrom, fetchNowPlaying, pickNowPlaying } from '../lib/music.js'
import { setFeel, normalizeFeels, feelSummary, normalizeChoices, normalizeArt, makeChoice, ownMatch, setArt } from '../lib/songFeel.js'
import { DEFAULT_EFFECTS, effectOnDay, emotionMeta, selectableEmotions, endEpisode, makeEffect, emotionEdits, checkInRecords } from '../lib/wellness.js'
import {
  buildMarks, findNight, recentNights, isLateNight, usualBedOffset, fixedNight, withNightFixes,
  justWoke, dayKeyOf, shiftDay, atHour, fmtClock, fmtOffset, srcWord, clockOffsetMins,
} from '../lib/sleep.js'
import { normalizeMind, pruneMind, missedTasks, moodLogged, isStudy, nextPrompt, promptAbout, appAskLabels, appAnswerName } from '../lib/mind.js'
import { patternSnoozeKey } from '../lib/patterns.js'
import { fetchGenres, genreDays, mergeGenreDays } from '../lib/genres.js'
import { mealGaps, isMealTitle } from '../lib/meals.js'
import { walkName, loggedTitle, plannedWalk, ownDrive } from '../lib/walkName.js'
import { dayFacts, roughStretch, easierDay, careFor, carePushes, weekView, isHunger, MEALS as CARE_MEALS, hmText as careHm, saysNotYet, addMeal, mealTexts, slotAt as foodSlotFor } from '../lib/care.js'
import { asleepNow, campOpen, goodnightCoin, morningReady, wakeFor, goodnightDue, jarDay, zzzFromMs, nightReminders, sleepClock, sleepAskMs, nextWake, alarmLabel, shortcutRunLink, dayRecap, normalizeBadge, liftPrompt, parseLiftReply, liftLineCount, normalizeLiftLines } from '../lib/goodnight.js'
import { setExtraReminders } from '../lib/notifications.js'
import { confidentGlyph } from '../lib/glyphs.jsx'
import { coinsFrom, jarOf, totalOf, usualTotal, worthKey } from '../lib/coinJar.js'
import { goalsOf, matchGoal } from '../lib/compass.js'
import { readCompass } from '../lib/storage.js'
import { PickerRemoveBar, PickerRemoveButton, usePickerRemove, usePickerRemoveMode } from './PickerRemove.jsx'
import { Icon, InlineIcon } from './IconPicker.jsx'
import { scoreDay, currentRead, readLine, median, STATES, STATE_META } from '../lib/phase.js'

const MUSIC_CACHE = 'bloom_music_cache', MUSIC_KEEP_DAYS = 30
// When the last read of the listening record that came back whole began.
const MUSIC_READ_TO = 'bloom_music_read_to'
// Genres by song, and how much of each was played by day (lib/genres.js).
const SONG_GENRES = 'bloom_song_genres', GENRE_DAYS = 'bloom_genre_days'
const readLocal = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {} } catch { return {} } }
const HISTORY_DAYS = 28
const SNOOZE_MS = 2 * 3600000
const hm = (mins) => (mins < 60 ? `${mins}m` : mins % 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${Math.floor(mins / 60)}h`)
const dayName = (key, today) => {
  if (key === today) return 'today'
  if (key === shiftDay(today, -1)) return 'yesterday'
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long' })
}

// The plays kept on this device for one music account. The older single
// cache belongs to whichever account first read it (or to nobody yet).
function readMusicCache(source) {
  try {
    const own = localStorage.getItem(MUSIC_CACHE + ':' + source)
    const legacyOwner = localStorage.getItem(MUSIC_CACHE + ':legacy-source')
    const raw = (source && own) || (!legacyOwner || legacyOwner === source ? localStorage.getItem(MUSIC_CACHE) : null)
    return mergePlays(JSON.parse(raw || '[]'), [])
  } catch { return [] }
}

const unusedFaces = () => { try { return JSON.parse(localStorage.getItem('bloom_faces_unused')) || [] } catch { return [] } }
// One empty object for every field that's empty: a new {} on each render would make
// Insights work its patterns out again every time anything on the screen changed.
const NONE = Object.freeze({})
export function useMindWatch({
  ready, now, todayVisible = true,
  readShifts = null, saveShifts = null, trips = [], usualLen = () => null,   // a day's moved times, and what the morning takes
  scheduledOn, planVer = null, placeStops = [], placeEvents = [],
  checkins = [], persistCheckins, effects = null, episodes = [], log = [],
  emotionPrefs = null, timeLogs = [], addTimeLog, markDone, markDidnt = null, askedElsewhere = null, persistEpisodes = null, addTask = null, openUntimedOn = null, doneUnlistedOn = null, nightDoneOn = null,
  endFx, rateFx, persistEffects = null, persistEmotionPrefs = null, game = null, persistGame = null, setAside = null, renameTask = null, pushUndo = null, momentLogged = null, openDaybreak = null, closeSettings = null,
  medsLeft = () => false, medsVer = '', insightRows = null,   // the rows Insights reads what you did from; is a dose planned before then still not checked off (App.jsx)
}) {
  // ── The synced blob ──────────────────────────────────────────
  const [mind, setMind_] = useState(null)
  const [foods, setFoods] = useState(null)
  // The Log food sheet: { editId | startId, photo, image, ask } while it's open,
  // and what was started on it and not saved (components/FoodLog.jsx).
  const [foodOpen, setFoodOpen] = useState(null)
  const foodDrafts = useRef({})
  const foodsNow = useRef(null), episodesNow = useRef(null)
  foodsNow.current = foods; episodesNow.current = episodes
  useEffect(() => {
    if (!ready) return
    let alive = true
    const load = () => dbGet('wellness_food_intake').then(v => {
      if (alive) setFoods(readFoodEntries(v))
    }).catch(() => {})
    load()
    const owner = currentStorageUser()
    const sweep = () => sweepFoodPhotos(owner, null, { allowed:() => currentStorageUser() === owner })
    sweep()
    const visible = () => { if (!document.hidden) { load(); sweep() } }
    document.addEventListener('visibilitychange', visible)
    return () => { alive = false; document.removeEventListener('visibilitychange', visible) }
  }, [ready])
  // A round picture no meal uses any more is deleted, a minute on, so Undo can
  // still bring it back. The list outlives closing Bloom.
  const dropFace = id => { try { localStorage.setItem('bloom_faces_unused', JSON.stringify([...unusedFaces(), { id, at: Date.now(), owner: currentStorageUser() }])) } catch {} }
  useEffect(() => {
    if (!foods) return
    const sweep = () => {
      const all = unusedFaces(); if (!all.length) return
      const mine = all.filter(x => x.owner === currentStorageUser() && Date.now() - x.at > 60000), used = new Set(Object.values(foodsNow.current || {}).map(r => r.face))
      mine.filter(x => !used.has(x.id)).forEach(x => deletePhoto(x.id))
      if (mine.length) try { localStorage.setItem('bloom_faces_unused', JSON.stringify(all.filter(x => !mine.includes(x)))) } catch {}
    }
    sweep()
    const t = setInterval(sweep, 65000)
    return () => clearInterval(t)
  }, [!!foods])   // eslint-disable-line react-hooks/exhaustive-deps
  // One that never got saved is dropped the same way.
  const saveFoodChange = async (...a) => { let done = false; try { return done = await writeFood(...a) } finally { if (!done && a[1]?.face) dropFace(a[1].face) } }
  const writeFood = async (id, record, expectedUpdatedAt) => {
    const owner = currentStorageUser()
    if (!foods || !owner) return false
    const raw = await dbGet('wellness_food_intake')
    if (owner !== currentStorageUser()) return false
    const next = updateFoodEntry(raw, id, record, expectedUpdatedAt)
    if (!next) throw new Error('This food entry changed on another screen. Close this draft and reopen the latest entry.')
    await dbMergeSet('wellness_food_intake', next, raw || {})
    if (owner !== currentStorageUser()) return false
    const face = foodsNow.current?.[id]?.face
    if (face && face !== record?.face) dropFace(face)
    setFoods(prev => {
      const current = { ...prev }
      if (record) current[id] = record
      else delete current[id]
      return current
    })
    return true
  }
  // One photo in, one entry out (components/FoodPhoto.jsx).
  const foodFacts = useRef({})
  const foodPhoto = useFoodPhoto({ foods, save: saveFoodChange, known: () => foodFacts.current, onEdit: (record, image) => setFoodOpen({ editId: record.id, image }), onFilled: (...a) => saidFood.current(...a) }), saidFood = useRef(null)
  const foodTexts = useCallback(day => mealEvidenceFromFood(foods, at => dayKeyOf(at) === day), [foods])

  useEffect(() => {
    if (!ready) return
    let alive = true
    const load = () => getWellnessMind().then(v => {
      if (!alive) return
      const m = normalizeMind(v)
      // First time ever: start from now, so yesterday isn't a flood of questions.
      if (!v || !Number(v.since)) { m.since = Date.now(); setWellnessMind(m).catch(() => {}) } else m.since = Number(v.since)
      setMind_(m)
    }).catch(() => { if (alive) setMind_(prev => prev || { ...normalizeMind(null), since: Date.now() }) })
    load()
    const onVis = () => { if (!document.hidden) load() }
    document.addEventListener('visibilitychange', onVis)
    return () => { alive = false; document.removeEventListener('visibilitychange', onVis) }
  }, [ready])
  const saveMind = useCallback((fn) => {
    setMind_(prev => {
      if (!prev) return prev
      const next = { ...pruneMind(fn(prev)), since: prev.since }
      setWellnessMind(next, prev).catch(() => {})
      return next
    })
  }, [])
  const rules = (mind || normalizeMind(null)).rules
  const today = dayKeyOf(now)

  // ── Awake marks → nights ─────────────────────────────────────
  const [presenceVer, setPresenceVer] = useState(0)
  useEffect(() => {
    const h = () => setPresenceVer(v => v + 1)
    window.addEventListener(PRESENCE_EVENT, h)
    return () => window.removeEventListener(PRESENCE_EVENT, h)
  }, [])
  // Phone use the phone reported by itself (lib/usage.js).
  const sessions = useMemo(() => appSessions(placeEvents), [placeEvents])
  const usage = useMemo(() => usageByDay(sessions), [sessions])
  // What you listened to: read back from Last.fm (lib/music.js), kept on this
  // device between visits so only what's new is fetched.
  const [musicNote, setMusicNote] = useState('')
  const lastfmUser = mind?.lastfm?.user || '', lastfmKey = mind?.lastfm?.key || ''
  // ListenBrainz needs only a username, and is used when one is set.
  const lbUser = mind?.listenbrainz?.user || ''
  const musicReady = !!lbUser || (!!lastfmUser && !!lastfmKey)
  const musicSource = lbUser ? 'listenbrainz:' + lbUser : musicReady ? 'lastfm:' + lastfmUser : ''
  // What this device already has for this account, shown straight away (and
  // when ListenBrainz can't be reached), before any new read comes back.
  const [musicSnapshot, setMusicSnapshot] = useState(() => ({ source: musicSource, plays: readMusicCache(musicSource) }))
  const plays = useMemo(() => musicSnapshot.source === musicSource ? musicSnapshot.plays : readMusicCache(musicSource), [musicSnapshot, musicSource])
  const syncing = useRef(null)
  const refreshNowPlaying = useRef(null)
  const syncMusic = useCallback(async () => {
    if (!musicReady || syncing.current) return
    const read = {}
    syncing.current = read
    refreshNowPlaying.current?.()
    setMusicNote('Checking listening history…')
    try {
      const startedAt = Date.now()
      const keepFrom = startedAt - MUSIC_KEEP_DAYS * 86400000
      // A different username must neither inherit earlier plays nor skip
      // its own backfill because of the previous account's read marker.
      const cacheKey = MUSIC_CACHE + ':' + musicSource
      const readKey = MUSIC_READ_TO + ':' + musicSource
      let cached = [], readTo = null
      try {
        const legacyOwnerKey = MUSIC_CACHE + ':legacy-source'
        let legacyOwner = localStorage.getItem(legacyOwnerKey)
        if (!legacyOwner) {
          legacyOwner = musicSource
          localStorage.setItem(legacyOwnerKey, musicSource)
        }
        const useLegacy = legacyOwner === musicSource
        cached = JSON.parse(localStorage.getItem(cacheKey) || (useLegacy ? localStorage.getItem(MUSIC_CACHE) : null) || '[]')
        readTo = Number(localStorage.getItem(readKey) || (useLegacy ? localStorage.getItem(MUSIC_READ_TO) : null)) || null
      } catch {}
      const have = mergePlays(cached, [], { since: keepFrom })
      setMusicSnapshot({ source:musicSource, plays:have })
      // The last day again each time, so songs that came in late are picked up
      // (lib/music.js readFrom). Plays kept from before covers were read have
      // none: fetch the lot once more.
      const from = readFrom({ readTo, now: startedAt, keepFrom, everything: !!lbUser && have.some(p => p.cover === undefined || p.song === undefined) })
      const got = lbUser ? await fetchListens({ user: lbUser, from }) : await fetchRecent({ user: lastfmUser, key: lastfmKey, from })
      if (syncing.current !== read) return
      const next = mergePlays(have, got.plays, { since: keepFrom })
      // A full read that couldn't reach every old song still counts as done:
      // mark the rest as read, so the next check doesn't fetch the lot again.
      if (lbUser && !got.error) for (const p of next) { if (p.cover === undefined) p.cover = null; if (p.song === undefined) p.song = null }
      setMusicSnapshot({ source:musicSource, plays:next })
      try { localStorage.setItem(cacheKey, JSON.stringify(next)) } catch {}
      // Only a read that came back whole moves the start of the next one on.
      if (!got.error) try { localStorage.setItem(readKey, String(startedAt)) } catch {}
      // When the newest song was heard: if it's days old, Spotify has stopped
      // reporting to ListenBrainz and the link there needs renewing.
      const newest = next.length ? new Date(next[next.length - 1].at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
      setMusicNote(got.error ? got.error : `Up to date · ${next.length} plays in the last ${MUSIC_KEEP_DAYS} days${newest ? ` · last song ${newest}` : ''}${got.now ? ` · now: ${got.now.artist} — ${got.now.track}` : ''}`)
    } finally { if (syncing.current === read) syncing.current = null }
  }, [lastfmUser, lastfmKey, lbUser, musicReady, musicSource])
  useEffect(() => {
    if (!musicReady) return
    syncMusic()
    const id = setInterval(syncMusic, 20 * 60000)
    const onVis = () => { if (document.visibilityState === 'visible') syncMusic() }
    document.addEventListener('visibilitychange', onVis)
    return () => { syncing.current = null; clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [musicReady, syncMusic])
  const music = useMemo(() => musicByDay(plays), [plays])
  // The genres of what was played. Only songs ListenBrainz has matched have
  // any, so this stays empty for a Last.fm record.
  const [genres, setGenres] = useState({})
  useEffect(() => {
    setGenres(readLocal(GENRE_DAYS + ':' + musicSource))
    if (!lbUser || !plays.length) return
    let alive = true
    const songs = readLocal(SONG_GENRES)
    fetchGenres({ plays, known: songs }).then(got => {
      if (!alive) return
      const days = mergeGenreDays(readLocal(GENRE_DAYS + ':' + musicSource), genreDays(plays, got.known))
      setGenres(days)
      try { localStorage.setItem(SONG_GENRES, JSON.stringify(got.known)); localStorage.setItem(GENRE_DAYS + ':' + musicSource, JSON.stringify(days)) } catch {}
    })
    return () => { alive = false }
  }, [plays, lbUser, musicSource])
  // Use only ListenBrainz's live endpoint for the Now Playing card. The
  // separate history sync still populates the Songs lane.
  const [nowSong, setNowSong] = useState(null)
  const nowSongRef = useRef(null)
  useEffect(() => {
    const show = song => { nowSongRef.current = song; setNowSong(song) }
    show(null)
    if (!lbUser) return
    let alive = true, request = null
    const check = async () => {
      if (request || document.hidden) return
      const controller = new AbortController()
      request = controller
      const timeout = setTimeout(() => controller.abort(), 8000)
      try {
        const got = await fetchNowPlaying({ user: lbUser, signal: controller.signal })
        if (!alive || request !== controller) return
        show(pickNowPlaying({ playing: got.playing, prev: nowSongRef.current }))
      } finally {
        clearTimeout(timeout)
        if (request === controller) request = null
      }
    }
    refreshNowPlaying.current = check
    check()
    const id = setInterval(check, 30000)
    const onVis = () => {
      if (document.hidden) {
        const previous = request
        request = null
        previous?.abort()
        setNowSong(null)
      } else check()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => { alive = false; refreshNowPlaying.current = null; request?.abort(); clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [lbUser])
  // How each play felt (lib/songFeel.js), kept in the synced blob.
  const songFeels = useMemo(() => normalizeFeels(mind?.songFeels), [mind?.songFeels])
  const rateSong = useCallback((play, answer) => saveMind(m => ({ ...m, songFeels: setFeel(m.songFeels, play, answer) })), [saveMind])
  // Your own effects kept as chips, and your own picture for a song. Shared
  // with the song sheets through SongPrefs (components/NowPlaying.jsx).
  const feelChoices = useMemo(() => normalizeChoices(mind?.feelChoices), [mind?.feelChoices])
  const songArt = useMemo(() => normalizeArt(mind?.songArt), [mind?.songArt])
  const songPrefs = useMemo(() => ({
    choices: feelChoices,
    art: songArt,
    // Keep one of your own: returns its id, reusing one already called that.
    addChoice: (name, tone) => {
      const same = ownMatch(name, feelChoices)
      if (same) return same.id
      const c = makeChoice(name, tone)
      if (!c.label) return null
      saveMind(m => ({ ...m, feelChoices: normalizeChoices([...(m.feelChoices || []), c]) }))
      return c.id
    },
    // Take a kept one off the chips. Answers that used it still show its name.
    hideChoice: (id) => saveMind(m => ({ ...m, feelChoices: normalizeChoices((m.feelChoices || []).map(c => c.id === id ? { ...c, hidden: true } : c)) })),
    setSongArt: (song, photoId) => saveMind(m => ({ ...m, songArt: setArt(m.songArt, song, photoId) })),
  }), [feelChoices, songArt, saveMind])
  // Websites and services, from the DNS log the server reads (lib/web.js).
  const [webRows, setWebRows] = useState([])
  const [webSource, setWebSource] = useState(null)
  const loadWeb = useCallback(async () => {
    if (!webSyncAvailable) return
    const src = await getWebSource()
    setWebSource(src)
    if (!src) return
    const { rows, status } = await fetchWebVisits(HISTORY_DAYS)
    setWebRows(prev => (status !== 'complete' && prev.length > rows.length ? prev : rows))
  }, [])
  useEffect(() => {
    if (!ready) return
    loadWeb()
    const id = setInterval(loadWeb, 15 * 60000)
    return () => clearInterval(id)
  }, [ready, loadWeb])
  const web = useMemo(() => webByDay(webRows), [webRows])
  const songTags = mind?.songTags
  const tagSong = useCallback((key, state) => saveMind(m => {
    const next = { ...(m.songTags || {}) }
    if (!state || next[key] === state) delete next[key]; else next[key] = state
    return { ...m, songTags: next }
  }), [saveMind])
  const marks = useMemo(() => buildMarks({ visits: presenceVisits(), events: placeEvents, sessions }), [placeEvents, sessions, now, presenceVer])
  // What Bloom saw, with your own times for a night laid over it.
  const nightFix = mind?.nightFix
  const nights = useMemo(() => withNightFixes(recentNights(marks, HISTORY_DAYS, now), nightFix, { from: shiftDay(today, -HISTORY_DAYS), to: shiftDay(today, -1) }), [marks, now, nightFix, today])
  const lastNight = useMemo(() => { const y = shiftDay(today, -1); return fixedNight(y, nightFix?.[y], findNight(marks, y, now)) }, [marks, today, now, nightFix])
  const saveNightFix = useCallback((date, fix) => saveMind(m => {
    const next = { ...(m.nightFix || {}) }
    if (fix && (fix.bed || fix.wake)) next[date] = { bed: fix.bed || '', wake: fix.wake || '', at: Date.now() }; else delete next[date]
    return { ...m, nightFix: next }
  }), [saveMind])

  // ── What you missed, what you were late to ───────────────────
  // scheduledOn is a new function every render; planVer says when its answers
  // could actually have changed.
  const scheduledRef = useRef(scheduledOn)
  scheduledRef.current = scheduledOn
  const recentTasks = useMemo(() => (scheduledRef.current ? [shiftDay(today, -1), today].flatMap(d => scheduledRef.current(d)) : []), [planVer, today, ready])
  const misses = useMemo(() => {
    if (!mind) return []
    return missedTasks(recentTasks, { now, graceMins: rules.missGraceMins, studyWords: rules.studyWords })
      .filter(t => t.endMs > mind.since && !askedElsewhere?.includes(t.key))
  }, [recentTasks, now, mind, rules, askedElsewhere])
  // "Later" holds even if Bloom is closed and opened again before then.
  const [snoozedUntil, setSnoozed_] = useState(() => { try { return Number(localStorage.getItem('bloom_ask_later')) || 0 } catch { return 0 } })
  const setSnoozedUntil = (at) => { setSnoozed_(at); try { localStorage.setItem('bloom_ask_later', String(at)) } catch {} }
  const prompt = useMemo(() => {
    if (!mind) return null
    return nextPrompt({ misses, answered: mind.answered, snoozedUntil, now, rules })
  }, [mind, misses, snoozedUntil, now, rules])

  const markAnswered = useCallback((keys) => saveMind(m => ({ ...m, answered: { ...m.answered, ...Object.fromEntries(keys.map(k => [k, Date.now()])) } })), [saveMind])
  // ── Something that keeps not happening ───────────────────────
  // A repeating task (a meal especially) not done on most of its recent days:
  // asked about once a week, with the days it saw (lib/patterns.js).
  const patternAsk = useMemo(() => {
    const scheduledOn = scheduledRef.current
    if (!mind || !scheduledOn || !ready || rules.askMissed === false) return null
    const fx = (effects && effects.length) ? effects : DEFAULT_EFFECTS
    const days = {}
    for (let i = 13; i >= 0; i--) { const key = shiftDay(today, -i); days[key] = scheduledOn(key) }
    const conditionsOn = (d) => fx.filter(f => effectOnDay(episodes, f.id, d)).map(f => f.name)
    // Breakfast and lunch are asked about by what says you ate (lib/meals.js),
    // whether or not there is a task for them. Only days you used Bloom count:
    // a tick, a mood, or a condition that day.
    const textsOn = (d) => [
      ...(checkins || []).filter(c => c.note && dayKeyOf(Date.parse(c.ts)) === d).map(c => ({ at: Date.parse(c.ts), text: c.note })),
      ...(episodes || []).filter(e => e.note && dayKeyOf(Date.parse(e.start)) === d).map(e => ({ at: Date.parse(e.start), text: e.note })),
      ...foodTexts(d),
      // Days you told Bloom you had a meal, when there was no task to tick.
      ...Object.keys(mind.hadMeals || {}).filter(k => k.endsWith(':' + d)).map(k => ({ at: 0, text: `had ${k.split(':')[0]}` })),
    ]
    const activeOn = (d) => (days[d] || []).some(t => t.hasRecord && !t.assumed)
      || (checkins || []).some(c => dayKeyOf(Date.parse(c.ts)) === d)
      || (episodes || []).some(e => dayKeyOf(Date.parse(e.start)) === d)
    return mealGaps(days, { now, answered: mind.answered, textsOn, activeOn, conditionsOn })[0] || null
  }, [mind, ready, planVer, today, episodes, checkins, effects, foodTexts, rules.askMissed, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps

  // ── The read ─────────────────────────────────────────────────
  // What was planned and missed on each past day. Walks every repeating
  // task's calendar, so it is worked out per day, not per tick.
  const planHistory = useMemo(() => {
    const out = {}
    const scheduledOn = scheduledRef.current
    if (!scheduledOn || !ready) return out
    const t = Date.now()
    for (let i = HISTORY_DAYS - 1; i >= 0; i--) {
      const key = shiftDay(today, -i)
      const tasks = scheduledOn(key).filter(x => !x.block && !(x.dose && !x.done && !x.notDone))   // a dose with no answer says nothing
      const over = tasks.filter(x => (x.endMs ?? x.startMs) < t)
      // An empty circle says nothing, so it isn't counted either way.
      const missed = over.filter(x => x.notDone && !x.done)
      out[key] = { scheduled: over.filter(x => x.done || x.notDone).length, missed: missed.length, missedStudy: missed.filter(x => isStudy(x, rules.studyWords)).map(x => x.title) }
    }
    return out
  }, [planVer, today, ready, rules.studyWords])   // eslint-disable-line react-hooks/exhaustive-deps

  const days = useMemo(() => {
    if (!mind) return []
    const fx = (effects && effects.length) ? effects : DEFAULT_EFFECTS
    const doneBy = new Map()
    for (const e of log || []) {
      const d = e.date || (e.ts ? String(e.ts).slice(0, 10) : '')
      if (d) doneBy.set(d, (doneBy.get(d) || 0) + 1)
    }
    const keys = Array.from({ length: HISTORY_DAYS }, (_, i) => shiftDay(today, -(HISTORY_DAYS - 1 - i)))
    const usual = median(keys.slice(0, -1).map(k => doneBy.get(k) || 0).filter(n => n > 0))
    const firstMark = marks.length ? dayKeyOf(marks[0].s) : null
    const nightBy = new Map(nights.map(n => [n.date, n]))
    // Phone use per day, and what is usual for you (the median of the other days with any).
    const phoneBy = new Map(keys.map(k => [k, daySummary(sessions, k)]))
    const phoneOf = (key) => {
      const d = phoneBy.get(key)
      if (!d) return null
      const others = keys.filter(k => k !== key && phoneBy.get(k)).map(k => phoneBy.get(k))
      return { opens: d.opens, videoMins: d.videoMins, usualOpens: median(others.map(o => o.opens)), usualVideo: median(others.map(o => o.videoMins)), baseDays: others.length }
    }
    const tonight = findNight(marks, today, now)
    if (tonight) nightBy.set(today, tonight)
    // Bloom only started watching on `since`. Before that it has no sleep, no
    // phone and no place data, so it makes no guess about those days at all
    // (it used to call them stable, and count them into "stable for 20 days").
    const sinceKey = dayKeyOf(mind.since || now)
    return keys.map(key => {
      if (key < sinceKey && !mind.phases[key]) return { date: key, up: 0, down: 0, guess: 'unknown', state: 'unknown', confirmed: false, hasData: false, why: { up: [], down: [] } }
      const mine = (checkins || []).filter(c => c.date === key && c.mood != null)
      const night = nightBy.get(key) || null
      const a = atHour(key, 0), b = atHour(key, 24)
      const plan = planHistory[key] || {}
      return scoreDay({
        date: key,
        night: night && { late: isLateNight(night, rules.lateAfter), noSleep: night.noSleep, sleepMins: night.sleepMins, bedText: night.bedMs ? fmtClock(night.bedMs) : '' },
        nightAnswer: mind.nights[key] || null,
        moods: mine.map(c => c.moodFine ?? c.mood),
        feels: mine.filter(c => c.health != null).map(c => ({ mood: c.moodFine ?? c.mood, health: c.health })),
        feelings: [...new Set(mine.flatMap(c => c.emotions || []))].map(id => emotionMeta(id)?.name).filter(Boolean),
        conditions: fx.filter(f => effectOnDay(episodes, f.id, key)).map(f => f.name),
        tasksDone: doneBy.get(key) || 0, tasksUsual: usual,
        scheduled: plan.scheduled, missed: plan.missed, missedStudy: plan.missedStudy,
        seen: key === today || !firstMark || key < firstMark ? null : marks.some(m => m.e >= a && m.s < b),
        songs: music[key] ? songSigns(music[key], mind.songTags) : null,
        phone: key === today ? null : phoneOf(key),
        self: mind.phases[key] || null,
      })
    })
  }, [mind, effects, episodes, checkins, log, marks, nights, planHistory, today, now, rules.lateAfter, music, sessions])
  const read = useMemo(() => currentRead(days), [days])
  const setPhase = useCallback((state, date = today) => saveMind(m => {
    const phases = { ...m.phases }
    if (phases[date] === state) delete phases[date]; else phases[date] = state
    return { ...m, phases }
  }), [saveMind, today])

  // ── Stays that were an activity → the time log ───────────────
  const [namesVer, setNamesVer] = useState(0)
  useEffect(() => {
    const h = () => setNamesVer(v => v + 1)
    window.addEventListener(PLACE_NAMES_EVENT, h)
    return () => window.removeEventListener(PLACE_NAMES_EVENT, h)
  }, [])
  const writing = useRef(new Set())
  // What's planned on a day and the day before, for naming a logged walk.
  const planTitles = (date) => (scheduledRef.current ? [shiftDay(date, -1), date].flatMap(d => scheduledRef.current(d) || []).map(t => t.title) : [])
  // A walk logged before walks took your name: today's plain "Walk" from your
  // check-ins becomes "Walk Prince" once.
  const renamedWalks = useRef(new Set())
  useEffect(() => {
    if (!ready || !renameTask || !scheduledRef.current) return
    const items = scheduledRef.current(today) || []
    const name = walkName(planTitles(today))
    if (!name) return
    for (const t of items) {
      if (t.kind !== 'commitment' || t.title !== 'Walk' || !/^c-pl-/.test(String(t.id || '')) || renamedWalks.current.has(t.id)) continue
      renamedWalks.current.add(t.id)
      renameTask(t.id, name)
    }
  }, [ready, planVer, today, renameTask])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mind || !rules.logPlaces || !addTimeLog || !placeStops.length) return
    const have = new Set((timeLogs || []).map(t => t.id))
    const fresh = []
    for (const key of [shiftDay(today, -1), today]) {
      const rows = dayPath(placeStops, { from: atHour(key, 0), to: atHour(key, 24), now, nameOf: spotName, kindOf: kindOfStop, modeOf: tripMode, modeLabel: (m) => modeMeta(m).label })
      for (const a of activityLogs(rows, { dateKey: key, logged: mind.placeLogged, now })) {
        if (a.start < mind.since || have.has(a.id) || writing.current.has(a.id)) continue
        fresh.push(a)
      }
    }
    if (!fresh.length) return
    for (const a of fresh) {
      writing.current.add(a.id)
      // A ride or an outing goes on the day as a finished task at the time it
      // happened, the same as named app time, so the timeline shows the bus
      // ride and what you were doing in an app during it sits with it, not
      // alone as if you had been at your desk.
      // A walk the phone saw while a walk you planned was on (Walk/Jog, ticked)
      // is that walk, not a second "Walk" under it (plannedWalk, lib/walkName.js).
      // Vivian (2026-12-28): "there's no way for me to make those first 2 tasks in
      // the app". The time log below still keeps what the phone saw.
      // A car ride during a drive you logged yourself is that drive (ownDrive, same file).
      const onDay = scheduledRef.current ? scheduledRef.current(a.date) || [] : []
      const planned = plannedWalk(a, onDay) || ownDrive(a, onDay)
      if (addTask && !planned) {
        const d = new Date(a.start), hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        const icon = { 'Bus ride': 'glyph:bus', 'Car ride': 'glyph:car', 'Walk': 'glyph:walk' }[a.title]
        // A walk takes the name you give your walks: "Walk Prince" (lib/walkName.js).
        addTask({ id: 'c-' + a.id, text: loggedTitle(a.title, planTitles(a.date)), date: a.date, time: hhmm, durationMins: Math.max(5, a.mins), cat: '', done: true, description: 'From your check-ins', ...(icon ? { icon } : {}), createdAt: new Date().toISOString() })
      }
      // The time log keeps it too: Insights counts it from there, and the
      // check-in Bloom asks for after an activity reads it from there.
      addTimeLog({ id: a.id, date: a.date, mins: a.mins, cat: '', title: a.title, via: 'place' })
    }
    saveMind(m => ({ ...m, placeLogged: { ...m.placeLogged, ...Object.fromEntries(fresh.map(a => [a.id, Date.now()])) } }))
  }, [mind, rules.logPlaces, placeStops, timeLogs, today, now, namesVer, addTimeLog, addTask, saveMind])

  // ── The morning ──────────────────────────────────────────────
  const [forced, setForced] = useState(() => { try { return new URLSearchParams(window.location.search).has('morning') } catch { return false } })
  useEffect(() => {
    // A tapped notification is a one-shot entry, not an instruction on reload.
    try {
      const url = new URL(location.href)
      if (['checkin', 'morning', 'care'].some(k => url.searchParams.has(k))) {
        url.searchParams.delete('care')
        url.searchParams.delete('checkin')
        url.searchParams.delete('morning')
        history.replaceState(history.state, '', url)
      }
    } catch {}
    const onMsg = (e) => { if (e.data?.type === 'notification-click' && String(e.data.url || '').includes('morning=1')) setForced(true) }
    try { navigator.serviceWorker?.addEventListener('message', onMsg) } catch {}
    return () => { try { navigator.serviceWorker?.removeEventListener('message', onMsg) } catch {} }
  }, [])
  // Good morning, open on screen, and today's weather opened from the date.
  const [morningOpen, setMorningOpen] = useState(false)
  const [weatherOpen, setWeatherOpen] = useState(null)
  const woke = useMemo(() => justWoke(marks, now), [marks, now])
  // From when you got up, or from 5 AM to noon when there's no telling.
  const morningDue = !!mind && rules.morning && !mind.mornings[today] && (!!woke || (now >= atHour(today, 5) && now < atHour(today, 12)))
  // When Bloom last came to the front, so good morning opens as you open Bloom
  // and never over something you're in the middle of.
  const cameUp = useRef(Date.now())
  useEffect(() => { const on = () => { if (document.visibilityState === 'visible') cameUp.current = Date.now() }; document.addEventListener('visibilitychange', on); return () => document.removeEventListener('visibilitychange', on) }, [])
  const morningSaid = useCallback(() => saveMind(m => (m.mornings?.[today] ? m : { ...m, mornings: { ...(m.mornings || {}), [today]: { at: Date.now(), done: true } } })), [saveMind, today])

  // ── The weather (lib/weather.js) ─────────────────────────────
  // Where you last were, or home, rounded to about 11 km before it's asked for.
  const wx = useWeather()
  const [spotVer, setSpotVer] = useState(0)
  const wxHome = useMemo(() => homeSpot(placeStops, { dayStartMs: atHour(today, 0) }), [placeStops, today])
  const wxSpot = useMemo(() => weatherSpot({ stops: placeStops, home: wxHome, saved: getSavedPlaces(), given: givenSpot(), now }), [placeStops, wxHome, spotVer, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready && mind) keepWeather({ on: rules.weather, spot: wxSpot, now: Date.now() }) }, [ready, !!mind, rules.weather, wxSpot, Math.floor(now / 60000)])   // eslint-disable-line react-hooks/exhaustive-deps
  const wxF = usesF(rules.units, Intl.DateTimeFormat().resolvedOptions().timeZone), wxPrefs = { f: wxF, lean: rules.lean }
  const wxDay = useCallback((date) => dayWeather(wx.fc, ...dayHours(date, now)), [wx.fc, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  // A piece set to null is taken out.
  const savePieces = useCallback((patch) => saveMind(m => ({ ...m, wardrobe: Object.fromEntries(Object.entries({ ...(m.wardrobe || {}), ...patch }).filter(x => x[1])) })), [saveMind])
  const closet = useMemo(() => ({ wardrobe: mind?.wardrobe || {}, outfits: mind?.outfits || {}, onPieces: savePieces }), [mind?.wardrobe, mind?.outfits, savePieces])
  // Photos of what you're wearing, food or anything else, from the blob.
  const foodFromPhoto = useRef(null)
  const photoLog = usePhotoLog({ mind, saveMind, closet, today, food: foodFromPhoto, feels: (date) => { const d = wxDay(date); return d ? { lo: d.feelsLo, hi: d.feelsHi } : {} } })
  const saveOutfit = useCallback((date, o) => saveMind(m => ({ ...m, outfits: { ...(m.outfits || {}), [date]: { ...(m.outfits?.[date] || {}), ...o, at: Date.now() } } })), [saveMind])

  const options = useMemo(() => selectableEmotions(), [emotionPrefs])

  // A check-in Bloom asks for (lib/mind.js nudgeFor), or one a notification opened.
  const [askedIn, setAskedIn] = useState(() => { try { return new URLSearchParams(window.location.search).has('checkin') } catch { return false } })
  const [askedCare, setAskedCare] = useState(() => { try { return new URLSearchParams(window.location.search).has('care') } catch { return false } })
  useEffect(() => {
    // A tapped notification is a one-shot entry, not an instruction on reload.
    try {
      const url = new URL(location.href)
      if (['checkin', 'morning', 'care'].some(k => url.searchParams.has(k))) {
        url.searchParams.delete('care')
        url.searchParams.delete('checkin')
        url.searchParams.delete('morning')
        history.replaceState(history.state, '', url)
      }
    } catch {}
    const onMsg = (e) => { if (e.data?.type === 'notification-click' && String(e.data.url || '').includes('checkin=1')) setAskedIn(true); if (e.data?.type === 'notification-click' && String(e.data.url || '').includes('care=1')) setAskedCare(true) }
    try { navigator.serviceWorker?.addEventListener('message', onMsg) } catch {}
    return () => { try { navigator.serviceWorker?.removeEventListener('message', onMsg) } catch {} }
  }, [])
  // How much sleep you need (lib/eveningPlan.js learnedSleep): your setting, or what your better days came after.
  const need = useMemo(() => learnedSleep({ nights, checkins, fallbackHours: rules.sleepNeedHours }), [nights, checkins, rules.sleepNeedHours])
  // When you'd need to be asleep for the coming morning's first thing. Kept
  // on the server too, so the phone can be told while Bloom is closed.
  const needBy = useMemo(() => {
    const scheduledOn = scheduledRef.current
    if (!scheduledOn || !ready) return null
    const date = new Date(now).getHours() >= 12 ? shiftDay(today, 1) : today
    return sleepPlan({ tasks: scheduledOn(date).filter(t => !t.block), date, needHours: need.mins / 60 })
  }, [planVer, ready, today, need.mins, Math.floor(now / 3600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  // When to ask on the night that ends `date`, read from the schedule (lib/goodnight.js sleepAskMs).
  // The blob's "Zzz" can come sooner than that (zzzFromMs).
  const nightPlan = useCallback((date) => {
    const scheduledOn = scheduledRef.current, next = shiftDay(date, 1)
    const rows = (d) => (scheduledOn && ready ? scheduledOn(d) : [])
    return { date, tonight: rows(date), morning: rows(next), wake: rules.wakeTime, readyMins: rules.readyMins }
  }, [planVer, ready, rules.wakeTime, rules.readyMins])   // eslint-disable-line react-hooks/exhaustive-deps
  const askAt = useCallback((date) => sleepAskMs(nightPlan(date)), [nightPlan])
  // `bedAt` is your own bedtime that night, the one goodnight goes by. One time
  // for everything that says it's late, here and in place-hook.
  const plan = useMemo(() => {
    if (!needBy) return null
    const bedAt = askAt(shiftDay(needBy.date, -1))
    return Number.isFinite(bedAt) ? { ...needBy, bedAt } : needBy
  }, [needBy, askAt])
  const planKey = plan ? `${plan.date}|${plan.firstStart}|${plan.bedBy}|${plan.bedAt}|${plan.title}|${rules.goodnight}` : ''
  useEffect(() => { if (ready && mind) setSleepPlan(plan && { ...plan, off: !rules.goodnight }).catch(() => {}) }, [planKey, ready, !!mind])   // eslint-disable-line react-hooks/exhaustive-deps
  // The next time you wake, which an alarm Shortcut is handed (lib/goodnight.js
  // nextWake). Kept on the server too, so a Shortcut can read it while Bloom is closed.
  const upNext = useMemo(() => {
    const scheduledOn = scheduledRef.current
    if (!scheduledOn || !ready) return null
    const w = nextWake({ now, rowsOn: (d) => scheduledOn(d), wake: rules.wakeTime, readyMins: rules.readyMins })
    return w ? { ...w, label: alarmLabel(w.at) } : null
  }, [planVer, ready, rules.wakeTime, rules.readyMins, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  const upKey = upNext ? `${upNext.at}|${upNext.from}|${upNext.title}` : ''
  useEffect(() => {
    if (ready && mind) setWakeAlarm(upNext ? { date: upNext.date, at: upNext.at, label: upNext.label, from: upNext.from, title: upNext.title.slice(0, 80) } : null).catch(() => {})
  }, [upKey, ready, !!mind])   // eslint-disable-line react-hooks/exhaustive-deps
  const nudge = useMemo(() => {
    if (!mind || snoozedUntil > now) return null
    if (askedIn && rules.askCheckins && !justCheckedIn(checkins, now) && !mind.answered?.[`nudge:${today}:off`]) return { kind: 'nudge', key: `nudge:${today}:push`, keys: [`nudge:${today}:push`], reason: '' }
    // Not in the first hour Bloom has been watching: it has nothing to go on yet.
    if (now - (mind.since || now) < 3600000) return null
    return nudgeFor({ today, now, checkins, answered: mind.answered, rules })
  }, [mind, askedIn, snoozedUntil, now, today, checkins, rules])

  // "How is your body feeling?" after a low mood or a rough pattern (lib/mind.js bodyAskFor).
  const bodyAsk = useMemo(() => {
    if (!mind || snoozedUntil > now || !persistEpisodes) return null
    const lastBodyMs = Math.max(0, ...(episodes || []).map(e => Date.parse(e.start)).filter(Number.isFinite))
    return bodyAskFor({ today, now, checkins, phone: daySummary(sessions, today), night: lastNight || null, missed: planHistory[today]?.missed || 0, lastBodyMs, answered: mind.answered, rules })
  }, [mind, snoozedUntil, now, today, checkins, sessions, episodes, lastNight, planHistory, rules, persistEpisodes])

  // "What was that for?" after a long stretch in one app (lib/mind.js appAskFor).
  const appAsk = useMemo(() => {
    if (!mind || snoozedUntil > now || !addTimeLog) return null
    if (now - (mind.since || now) < 3600000) return null
    return appAskFor({ today, now, sessions, answered: mind.answered, labels: mind.appLabels, rules })
  }, [mind, snoozedUntil, now, today, sessions, rules, addTimeLog])

  // ── Goodnight (lib/goodnight.js) ─────────────────────────────
  // Eight and a half hours before the time you wake (or at bedtime, if that's sooner), or once the night routine or the day's last task is done, the blob on Today thinks "Zzz".
  // Nothing opens by itself. Tapping it starts the evening: any question Bloom
  // still has waiting, one check-in, the day said back, then goodnight and the
  // day's coin. `told` is the day while it's being said back at the fire. `nightBegun` is the day whose "Zzz" was tapped, and
  // `nightAsk` is true until the check-in has been answered or skipped.
  const [told, setTold] = useState(null)
  const [nightBegun, setNightBegun] = useState(null)
  const [nightAsk, setNightAsk] = useState(false)
  const openUntimedRef = useRef(openUntimedOn)
  openUntimedRef.current = openUntimedOn
  const [nightForced, setNightForced] = useState(false)
  const [naming, setNaming] = useState(false)
  const badges = mind?.badges
  const nightSeen = useCallback((date) => !!(mind?.badges || {})[date] || `goodnight:${date}` in (mind?.answered || {}), [mind?.badges, mind?.answered])
  const wakesOn = (date) => wakeFor({ ...nightPlan(shiftDay(date, -1)), date })?.at ?? null
  const nightDue = useMemo(() => (mind && rules.goodnight ? goodnightDue({ now, askAt, fromAt: (date) => zzzFromMs(nightPlan(date)), seen: nightSeen,
    ready: ready && nightDoneOn ? (date) => nightDoneOn(date, now) : null, wakeOn: wakesOn }) : null), [mind, rules.goodnight, askAt, nightPlan, ready, nightDoneOn, now, nightSeen])
  // Asked for from settings: the day that is ending (before 5 AM that is still yesterday).
  const nightDate = nightBegun || nightDue?.date || (nightForced ? (new Date(now).getHours() < 5 ? shiftDay(today, -1) : today) : null)
  // The day said back, as it stands now (lib/goodnight.js dayRecap). Time blocks
  // go in too, so one still under way keeps the day from counting as finished.
  // For the synopsis: how many days in a row before this one have the finished-day coin.
  const runBeforeOf = (date) => { let n = 0; for (let d = shiftDay(date, -1); n < 366 && (badges || {})[d]?.full === true; d = shiftDay(d, -1)) n++; return n }
  const recapFor = (date) => {
    const scheduledOn = scheduledRef.current
    const bedMs = askAt(date)
    return dayRecap({
      runBefore: runBeforeOf(date),
      date,
      tasks: scheduledOn ? scheduledOn(date) : [],
      checkins,
      activities: (timeLogs || []).filter(t => t.via === 'place' && t.date === date).map(t => t.title),
      loggedDone: (log || []).filter(e => (e.date || (e.ts ? String(e.ts).slice(0, 10) : '')) === date).length,
      openUntimed: openUntimedRef.current ? openUntimedRef.current(date) : 0, now,
      bedMs: Number.isFinite(bedMs) ? bedMs : null,
      glyphOf: confidentGlyph, liftLines: normalizeLiftLines(mind?.liftLines), stuffs: usual == null ? [] : jarOf(coinsOn(date), usual).can,
    })
  }
  // The coin jar at the bottom of Today (lib/coinJar.js): what you ticked. What it
  // buys is for goodnight, priced against your own usual day from the last three weeks.
  const [goals, setGoals] = useState(null)
  useEffect(() => { if (ready && todayVisible) readCompass().then(v => setGoals(was => { const now = goalsOf(v); return JSON.stringify(was) === JSON.stringify(now) ? was : now })).catch(() => {}) }, [ready, todayVisible])
  const unlistedRef = useRef(null); unlistedRef.current = doneUnlistedOn
  const doneOn = (date) => {
    const on = scheduledRef.current ? scheduledRef.current(date) : []
    return [...on, ...(unlistedRef.current ? unlistedRef.current(date, on.map(t => t.id)) : [])]
  }
  const coinsOn = (date) => coinsFrom(doneOn(date), { hers: mind?.worth, goal: (t) => (goals?.length ? goals.findIndex(g => g.id === matchGoal({ title: t.title }, goals)) : -1) })
  const usual = useMemo(() => (mind && ready ? usualTotal(Array.from({ length: 21 }, (_, i) => totalOf(coinsOn(shiftDay(today, -1 - i))))) : null), [today, ready, !!mind, mind?.worth, goals])   // eslint-disable-line react-hooks/exhaustive-deps
  // The day before's until its goodnight is said, however late that is (lib/goodnight.js jarDay).
  const jarDate = useMemo(() => jarDay({ now, seen: nightSeen, mornings: mind?.mornings, wakeOn: wakesOn }), [Math.floor(now / 60000), today, nightSeen, mind?.mornings, nightPlan])   // eslint-disable-line react-hooks/exhaustive-deps
  const jarNow = useMemo(() => {
    if (usual == null) return null
    return { ...jarOf(coinsOn(jarDate), usual), date: jarDate }
  }, [usual, jarDate, planVer, doneUnlistedOn, scheduledOn, mind?.worth, goals])   // eslint-disable-line react-hooks/exhaustive-deps
  const jar = useMemo(() => jarNow && { ...jarNow, onWorth: (title, n) => saveMind(m => ({ ...m, worth: { ...(m.worth || {}), [worthKey(title)]: n } })) }, [jarNow, saveMind])
  const recap = useMemo(() => (nightDate && mind ? recapFor(nightDate) : null),
    [nightDate, !!mind, mind?.liftLines, planVer, askAt, checkins, timeLogs, log, Math.floor(now / 60000)])   // eslint-disable-line react-hooks/exhaustive-deps
  // Of the days whose saved coin is the finished-day coin, the ones where
  // everything planned is still ticked today. The coin keeps its look either
  // way; only these get "everything planned was done" said of them (Calendar).
  const doneDays = useMemo(() => {
    const out = {}
    if (!mind || !ready) return out
    for (const [date, b] of Object.entries(badges || {})) if (b?.full === true && recapFor(date).finished) out[date] = true
    return out
  }, [badges, !!mind, ready, planVer, askAt, log, today])   // eslint-disable-line react-hooks/exhaustive-deps
  const nightParts = partsOf(rules.parts, 'night')
  // Sleep mode: from goodnight until you wake, leave it, or tap one of Bloom's notifications.
  const sleeps = rules.goodnight && nightParts.includes('sleep')
  const night = mind && ready && sleeps ? { now: Math.max(now, Date.now()), answered: mind.answered, mornings: mind.mornings, askAt,
    wakeOn: (date) => wakeFor({ date, morning: scheduledRef.current ? scheduledRef.current(date) : [], wake: rules.wakeTime, readyMins: rules.readyMins })?.at ?? null } : null
  const asleep = night && asleepNow(night)
  // Going to the campfire from the blob is the same sleep mode, and it's only there at night (campOpen).
  const camp = night && campOpen(night)
  const [tapped, setTapped] = useState(false)
  useEffect(() => {
    const onMsg = (e) => { if (e.data?.type === 'notification-click') setTapped(true) }
    try { navigator.serviceWorker?.addEventListener('message', onMsg) } catch {}
    return () => { try { navigator.serviceWorker?.removeEventListener('message', onMsg) } catch {} }
  }, [])
  const wakeUp = () => { if (asleep) markAnswered([`awake:${asleep.date}`]) }
  // Opening Bloom after a night at the campfire (lib/goodnight.js morningReady). Past the
  // waking time, good morning starts by itself. Before it, the fire asks "Good morning?",
  // and Yes starts it. A tapped notification opens what it's about instead.
  const arrived = useRef(null), [arrivals, setArrivals] = useState(0), [asking, setAsking] = useState(false), [bye, setBye] = useState(null)
  if (arrived.current === null) { try { const q = new URLSearchParams(window.location.search); arrived.current = !['checkin', 'care', 'morning', 'doing'].some(k => q.has(k)) } catch { arrived.current = true } }
  useEffect(() => {
    const seen = () => { if (document.visibilityState === 'visible') { arrived.current = true; setArrivals(n => n + 1) } else setAsking(false) }
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [])
  const morn = night && rules.morning ? morningReady(night) : null, fireAt = asleep ? asleep.date : null, wasAt = useRef(null)
  // The fire stays a moment longer and fades, so the morning comes up through it.
  const leaveFire = (date) => { setAsking(false); setBye({ date, since: mind.answered[`asleep:${date}`] }) }
  useEffect(() => { if (!bye) return; const t = setTimeout(() => setBye(null), 2300); return () => clearTimeout(t) }, [bye])
  useEffect(() => {
    const was = wasAt.current; if (night) wasAt.current = fireAt
    if (tapped) { arrived.current = false; return }
    if (!night || today !== dayKeyOf(Date.now())) return
    // Just opened, or the waking time came while the fire was on the screen.
    if (morn === today && (arrived.current || (was && !fireAt))) { if (was) leaveFire(was); if (!morningOpen) setMorningOpen('auto') }
    else if (arrived.current && fireAt && fireAt < today && rules.morning) setAsking(true)
    arrived.current = false
  }, [!!night, arrivals, morn, fireAt, today, tapped])   // eslint-disable-line react-hooks/exhaustive-deps
  const upEarly = () => { leaveFire(asleep.date); wakeUp(); morningSaid(); setMorningOpen(true) }
  useEffect(() => { if (tapped && mind) { setTapped(false); wakeUp() } }, [tapped, !!mind])   // eslint-disable-line react-hooks/exhaustive-deps
  const saveBadge = useCallback((date, badge) => saveMind(m => ({ ...m, badges: { ...(m.badges || {}), [date]: { ...badge, at: m.badges?.[date]?.at ?? Date.now() } } })), [saveMind])
  // The reminder for it, so it reaches you with Bloom closed (lib/notifications.js).
  // It can only say that the recap is ready: the day isn't over when it is queued.
  const nightQueueKey = `${rules.goodnight}|${rules.wakeTime}|${planVer}|${ready}|${today}|${nightSeen(today)}|${nightSeen(shiftDay(today, -1))}|${mind?.you?.nick || ''}|${medsVer}`
  useEffect(() => {
    if (!mind) return
    setExtraReminders('goodnight', !rules.goodnight ? [] : nightReminders({ now: Date.now(), askAt, seen: nightSeen, medsLeft, nick: mind.you?.nick, url: import.meta.env.BASE_URL || '/' }))
  }, [!!mind, nightQueueKey])   // eslint-disable-line react-hooks/exhaustive-deps

  // ── Looking after you (lib/care.js) ──────────────────────────
  // What was recorded each of the last seven days, and from it: "Have you
  // eaten?", an easier day after a rough stretch, and the week card.
  const careTexts = useCallback((d) => [
    ...(checkins || []).filter(c => c.note && dayKeyOf(Date.parse(c.ts)) === d).map(c => ({ at: Date.parse(c.ts), text: c.note })),
    ...(episodes || []).filter(e => e.note && dayKeyOf(Date.parse(e.start)) === d).map(e => ({ at: Date.parse(e.start), text: e.note })),
    ...mealTexts(mind?.meals, d),
    ...foodTexts(d),
  ], [checkins, episodes, mind?.meals, foodTexts])
  const careFx = useMemo(() => [...((effects && effects.length) ? effects : DEFAULT_EFFECTS)], [effects])
  const careWeek = useMemo(() => {
    const scheduledOn = scheduledRef.current
    if (!mind || !scheduledOn || !ready) return []
    return Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6)).map(date => ({
      ...dayFacts({ date, items: scheduledOn(date), texts: careTexts(date), checkins, episodes, effects: careFx, now }),
      items: date === today ? scheduledOn(date) : null,
    }))
  }, [!!mind, ready, planVer, today, checkins, episodes, careFx, careTexts, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  const careToday = careWeek.length ? careWeek[careWeek.length - 1] : null
  // Did you use Bloom today: a tick, a mood, or a condition.
  const careActive = !!careToday && ((careToday.items || []).some(t => t.hasRecord && !t.assumed) || careToday.moods.length > 0
    || (episodes || []).some(e => dayKeyOf(Date.parse(e.start)) === today))
  const careHungry = useMemo(() => {
    const ids = new Set(careFx.filter(isHunger).map(f => f.id))
    const t = (episodes || []).filter(e => ids.has(e.effectId)).map(e => Date.parse(e.start)).filter(ms => Number.isFinite(ms) && dayKeyOf(ms) === today && ms <= now)
    return t.length ? { at: Math.max(...t) } : null
  }, [careFx, episodes, today, now])
  const careMealSince = useCallback((ms) => {
    const items = careToday?.items || []
    if (items.some(t => t.done && !t.assumed && isMealTitle(t.title) && t.startMs >= ms - 15 * 60000)) return true
    return foodTexts(today).some(x => x.at >= ms - (x.unsure ? 3 * 3600000 : 0)) || careTexts(today).some(x => x.at >= ms && CARE_MEALS.some(sl => sl.said.test(x.text)))
  }, [careToday, careTexts, foodTexts, today])
  const careAside = useMemo(() => (careToday?.items ? easierDay(careToday.items.filter(t => !t.block), now).aside : []), [careToday, Math.floor(now / 600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  const careRough = useMemo(() => roughStretch({ facts: careWeek.slice(-3), today, lastNight }), [careWeek, today, lastNight])
  const [careSnooze, setCareSnooze] = useState(0)
  // What goes with your mood (lib/moodLinks.js): the same links the study
  // page shows, and the break ask a found one can bring. The journal's moods
  // and your "Not me" marks are read every 15 minutes.
  const focusRuns = useFocusRuns()
  const [linkExtra, setLinkExtra] = useState({ journal: [], feedback: {}, theories: {}, dayNotes: {} })
  const linkTick = Math.floor(now / 900000)
  useEffect(() => {
    if (!ready) return
    let alive = true
    Promise.all([getJournal().catch(() => []), dbGet('study').catch(() => null), loadLifelog().then(() => lifelog().dayNotes).catch(() => null)])
      .then(([journal, study, dayNotes]) => { if (alive) setLinkExtra({ read: true, journal: Array.isArray(journal) ? journal : [], feedback: (study && study.feedback) || {}, theories: (study && study.theories) || {}, dayNotes: dayNotes || {} }) })
    return () => { alive = false }
  }, [ready, linkTick])
  // Not from a history that was cut off (lib/coverage.js).
  const cutOff = useMissing('place_events', 'web_visits?') !== 'no'
  const moodLinked = useMemo(() => cutOff ? { links: [], sittings: [] } : linksFrom({ appUse: sessions, webRows, checkins, journal: linkExtra.journal, timeLogs, episodes, effects: careFx, plays, songFeels, feelChoices, now }),
    [sessions, webRows, checkins, linkExtra, timeLogs, episodes, careFx, plays, songFeels, feelChoices, cutOff, Math.floor(now / 300000)])   // eslint-disable-line react-hooks/exhaustive-deps
  // What Insights has to say about the day, for the medal's synopsis at the fire
  // (lib/daySays.js). Only at night, and never from a history that was cut off.
  const dayCut = useMissing('completions', 'log', 'commitments', 'recurring_tasks', 'place_events') !== 'no'
  const saysFor = asleep ? asleep.date : told ? told.date : nightDate, [said, setSaid] = useState({ date: null, lines: [] })
  useEffect(() => {
    if (!saysFor || !ready || dayCut || !linkExtra.read || !insightRows?.current) return
    let alive = true
    Promise.all([import('../lib/daySays.js'), import('../lib/insights.js')]).then(([{ daySays }, { computeEntries }]) => {
      if (!alive) return
      const { theories, feedback, journal, dayNotes } = linkExtra
      setSaid({ date: saysFor, lines: daySays({ date: saysFor, now, goals: goals || [], theories, feedback, journal, episodes, effects: careFx, sessions, plays, placeStops, data: { dayNotes },
        entries: computeEntries({ ...insightRows.current, log, timeLogs, focusRuns }), checkins: allMoods({ checkins, journal, dayNotes }) }) })
    }).catch(e => console.warn('The day could not be read for the fire', e))
    return () => { alive = false }
  }, [saysFor, ready, dayCut, linkExtra, checkins, log, timeLogs, goals, focusRuns, planVer])   // eslint-disable-line react-hooks/exhaustive-deps
  const careBreak = useMemo(() => findBreakAsk({ links: moodLinked.links, feedback: linkExtra.feedback, sittings: moodLinked.sittings, now }), [moodLinked, linkExtra, now])
  const careAsk = useMemo(() => {
    if (!mind || careSnooze > now) return null
    if (now - (mind.since || now) < 3600000) return null
    return careFor({
      today, now, answered: mind.answered, on: rules.care, saidGoodnight: nightSeen(today),
      todayFacts: careToday, hungry: careHungry, mealSince: careMealSince, rough: careRough, aside: setAside ? careAside : [], active: careActive,
      breakAsk: careBreak,
    })
  }, [mind, careSnooze, now, today, rules.care, nightSeen, careToday, careHungry, careMealSince, careRough, careAside, careActive, setAside, careBreak])
  // The meal asks, queued for later today so they reach you with Bloom closed.
  const carePushKey = careToday ? `${rules.care}|${today}|${careActive}|${JSON.stringify(careToday.meals)}|${Object.keys(mind?.answered || {}).filter(k => k.startsWith(`care:${today}:`)).join(',')}` : ''
  useEffect(() => {
    if (!mind) return
    setExtraReminders('care', carePushes({ today, now: Date.now(), answered: mind.answered, on: rules.care, todayFacts: careToday, active: careActive, base: import.meta.env.BASE_URL || '/' }))
  }, [!!mind, carePushKey])   // eslint-disable-line react-hooks/exhaustive-deps
  const careWeekView = useMemo(() => weekView({ facts: careWeek, nights }), [careWeek, nights])

  const fxList = effects && effects.length ? effects : DEFAULT_EFFECTS
  // The message says what was saved, with Undo. Undo brings the question back too (`marks` are its answers).
  const saveCheckIn = (moments, ask, { marks = [], undo } = {}) => {
    const stamp = new Date()
    let nextEpisodes = episodes, nextCheckins = checkins, nextGame = game
    for (const moment of moments) {
      const out = checkInRecords({
        ...moment, now: stamp, episodes: nextEpisodes, checkins: nextCheckins, game: nextGame, savePhotos,
        via: ask.key?.startsWith('body:') ? 'body' : ask.kind,
        about: ask.key?.startsWith('body:') ? undefined : (ask.about ?? promptAbout(ask)),
        eventKey: ask.eventKey,
      })
      nextEpisodes = out.episodes ?? nextEpisodes
      nextCheckins = out.checkins ?? nextCheckins
      nextGame = out.game ?? nextGame
    }
    if (nextEpisodes !== episodes) persistEpisodes?.(nextEpisodes)
    if (nextCheckins !== checkins) persistCheckins?.(nextCheckins)
    if (nextGame !== game) persistGame?.(nextGame)
    if (ask.keys) markAnswered(ask.keys)
    momentLogged?.({ checkins, episodes, game }, { checkins: nextCheckins, episodes: nextEpisodes, game: nextGame }, () => {
      const gone = [...(ask.keys || []), ...marks]
      if (gone.length) saveMind(m => ({ ...m, answered: Object.fromEntries(Object.entries(m.answered || {}).filter(([k]) => !gone.includes(k))) }))
      undo?.()
    })
  }
  const checkInProps = {
    emotions: options, effects: fxList, episodes,
    onEndEffect: endFx, onRateEffect: rateFx,
    onAddEffect: persistEffects ? (draft) => { if (!(draft?.name || '').trim()) return; const made = makeEffect(draft); persistEffects([...fxList, made]); return made.id } : undefined,
    onDeleteEffect: persistEffects ? (id) => persistEffects(fxList.map(f => (f.id === id ? { ...f, hidden: true } : f))) : undefined,
    onEditEffects: persistEffects ? (change) => persistEffects(change(fxList)) : undefined,
    ...emotionEdits(emotionPrefs, options, persistEmotionPrefs), checkins,
  }
  const snooze = () => setSnoozedUntil(Date.now() + SNOOZE_MS)
  const closeBedtime = () => {
    setNightForced(false)
    setNightBegun(null)
    setNightAsk(false)
    // Don't immediately put back a check-in that was shown inside bedtime.
    if (nightBegun && nightAsk && prompt) snooze()
  }
  const promptSheet = (ask, onClose) => {
    if (ask.kind === 'miss') {
      // The tick or the mark is the answer, so Undo takes the answer back too.
      // Answering one of several keeps the sheet open for the rest.
      const stay = () => { if (ask.items.length > 1) setOpenKey('kind:miss') }
      // Later brings a thing back once. The second Later on it is the last.
      const later = () => {
        const asked = ask.keys.filter(k => mind?.answered?.[`${k}:later`])
        markAnswered([...asked, ...ask.keys.filter(k => !asked.includes(k)).map(k => `${k}:later`)])
        snooze()
      }
      return <DidItHappen key={ask.key} items={ask.items} today={today} onLater={later} onClose={onClose}
        onDid={item => { try { markDone?.(item) } catch {} ; if (!moodLogged(item, checkins)) setFelt(item); stay() }}
        onMissed={async item => { stay(); try { await markDidnt?.(item) } catch {} }} />
    }
    return null
  }

  // Nothing opens over the day by itself. A question waits with the blob (`asks`)
  // until its "?" is tapped. Something to settle about the day is a line on Today
  // (`offers`, components/QuietOffers.jsx). What you began yourself (Goodnight) still opens.
  const [openKey, setOpenKey] = useState(null)
  const [felt, setFelt] = useState(null)   // what you just said happened, while "How did it feel?" is up
  // Undo the tick, and the question about it goes too.
  const feltTicked = useRef(false)
  useEffect(() => {
    const done = !!felt && !!recentTasks.find(t => t.key === felt.key)?.done
    if (felt && feltTicked.current && !done) setFelt(null)
    feltTicked.current = done
  }, [felt, recentTasks])
  const offers = []
  // The blob asks what to call you, once. After that it's in Settings → Your name.
  const nameAsk = mind && !naming && !mind.you?.nick && !mind.you?.pronouns && !('name:off' in (mind.answered || {})) ? { start: () => setNaming(true) } : null
  const quiet = (key) => `quiet:${key}` in (mind?.answered || {})
  // A question. The blob thinks "?" (DayRail.jsx), and a tap on that opens `sheet`, which is the blob's own.
  // `dismiss` is its ×: that one isn't asked again.
  const asks = []
  const ask = ({ key, kind, about, text, sheet, dismiss = () => markAnswered([`quiet:${key}`]) }) => {
    if (quiet(key)) return
    asks.push({ key, kind, about, think: '?', say: text, sheet, dismiss, open: () => setOpenKey(key) })
  }
  let overlay = null
  if (naming && mind) overlay = (
    <div className="mind-scrim" data-stay=""><div className="mind-sheet" role="dialog" aria-label="Your name" data-testid="name-ask">
      <button type="button" className="rail-sheet-close meds-close" aria-label="Close" onClick={() => setNaming(false)}>×</button>
      <CallYou you={mind.you} onYou={(you) => saveMind(m => ({ ...m, you }))} />
      <button type="button" className="rail-log" data-testid="name-done" onClick={() => { markAnswered(['name:off']); setNaming(false) }}>{mind.you?.nick || mind.you?.pronouns ? 'Done' : 'Skip'}</button>
    </div></div>)
  else if (felt) overlay = <AskClose.Provider value={{ close: () => setFelt(null) }}><HowItFelt key={felt.key} item={felt} checkInProps={checkInProps}
    onSave={(moment, how) => { saveCheckIn([{ ...moment, aboutAt: felt.startMs }], { kind: 'event', key: `event:${felt.key}`, about: felt.title, eventKey: felt.key }, how); setFelt(null) }} /></AskClose.Provider>
  else if (nightBegun && nightAsk && prompt) overlay = promptSheet(prompt, closeBedtime)
  // Bedtime's own check-in is left out when you answered one in the last half hour.
  else if (nightBegun && nightAsk && nightParts.includes('checkin') && !justCheckedIn(checkins, now)) {
    const bed = { kind: 'bedtime', key: `bedcheck:${nightBegun}`, keys: [`bedcheck:${nightBegun}`] }
    overlay = <PromptCheckIn key={bed.key} title="How are you?" testId="nudge-sheet" saveId="nudge-save"
      checkInProps={checkInProps} laterId="nudge-skip" laterLabel="Skip" onClose={closeBedtime}
      onSave={(moments, how) => { saveCheckIn(moments, bed, how); setNightAsk(false) }} onLater={() => setNightAsk(false)} />
  }
  else if (recap && nightDate && (nightBegun || nightForced)) {
    const next = shiftDay(nightDate, 1), rows = scheduledRef.current ? scheduledRef.current(next) : []
    // To the fire: the medal is saved and the day said back there. With sleep mode off, Bloom opens again after "Sleep tight".
    const fire = () => {
      const medal = nightParts.includes('coin'), { badge } = goodnightCoin(normalizeBadge(badges?.[nightDate]), recap)
      // Later than the sleep you need allows: the morning goes later, as far as there's room, and the alarm with it (lib/morningFit.js laterMorning).
      const asleepAt = Date.now(), had = readShifts?.(next) || {}
      const later = readShifts && saveShifts && upNext?.date === next ? laterMorning({ rows, day0: new Date(next + 'T00:00:00').getTime(), asleep: asleepAt, need: need.mins, shifts: had, lengthOf: usualLen, trips, latest: rules.latestWake ? clockOffsetMins(rules.latestWake) : null }) : null
      const up = later ? alarmLabel(later.at) : upNext?.label
      if (later) {
        saveShifts(next, later.shifts)
        pushUndo?.(`Your morning starts at ${up}, for ${careHm(later.sleep)} of sleep`, () => saveShifts(next, undoLater(readShifts(next), later.shifts, had)), { sentence: true })
      }
      setTold({ date: nightDate, since: asleepAt, badge, medal, choices: recap.choices, up: later ? up : '',
        // A tap on that time puts the morning back as planned, and another makes it later again.
        swap: later ? (back) => { const day = readShifts(next); saveShifts(next, back ? undoLater(day, later.shifts, had) : { ...day, ...Object.fromEntries(Object.entries(later.shifts).filter(([k, v]) => had[k] !== v)) }); const t = back ? upNext.label : up; setTold(x => x && ({ ...x, up: t, back, alarm: x.alarm && { ...x.alarm, label: t } })) } : null,
        shortcut: rules.sleepShortcut, alarm: rules.alarmShortcut && upNext ? { name: rules.alarmShortcut, label: up } : null })
      if (medal) saveBadge(nightDate, badge)
      markAnswered([...(medal ? [] : [`goodnight:${nightDate}`]), ...(sleeps ? [`asleep:${nightDate}`] : [])]); closeBedtime()
    }
    // Tomorrow, briefed the way the morning briefs today: the first thing, then the same path of beads (lib/daybreak.js).
    overlay = <GoodnightSheet key={nightDate} recap={recap.lift ? { ...recap, lift: fill(recap.lift, mind.you) } : recap} parts={nightParts} next={{ date: next, first: firstTomorrow(rows), beads: dayBeads(rows, now), ahead: aheadFor({ rows, now, day: wxDay(next) }) }}
      prefs={wxPrefs} outfits={mind.outfits} onOutfit={saveOutfit} onSpot={() => setSpotVer(v => v + 1)} onFire={fire}
      onSkip={() => { markAnswered([`goodnight:${nightDate}`]); closeBedtime() }}
      onEdit={() => { closeBedtime(); openDaybreak?.() }} onClose={closeBedtime} />
  }
  else if (mind && morningOpen) {
    const rows = scheduledRef.current ? scheduledRef.current(today) : [], close = () => { if (morningOpen === 'auto') morningSaid(); setMorningOpen(false) }
    overlay = <MorningSheet key="morning" date={today} now={now} parts={partsOf(rules.parts, 'morning')} ahead={aheadFor({ rows, now, day: wxDay(today) })} beads={dayBeads(rows, now)}
      signals={{ open: rows.filter(t => !t.block && !t.done).map(t => t.title) }}
      sleep={lastNight && !lastNight.noSleep && Number.isFinite(lastNight.bedMs) && Number.isFinite(lastNight.wakeMs) ? `${fmtClock(lastNight.bedMs)} to ${fmtClock(lastNight.wakeMs)}, from ${srcWord(lastNight.wakeSrc)}.` : ''}
      prefs={wxPrefs} nick={mind.you?.nick} outfits={mind.outfits} badges={badges} onOutfit={saveOutfit} onSpot={() => setSpotVer(v => v + 1)} onDone={close} onClose={close} onEdit={() => { close(); openDaybreak?.() }} />
  }
  else if (mind && weatherOpen) overlay = <WeatherSheet date={weatherOpen} today={today} now={now} prefs={wxPrefs} outfits={mind.outfits} onOutfit={saveOutfit} onSpot={() => setSpotVer(v => v + 1)} onClose={() => setWeatherOpen(null)} />

  if (patternAsk) {
    const meal = String(patternAsk.title || '').toLowerCase()
    ask({ key: patternAsk.key, kind: 'pattern', about: patternAsk.slot ? [`meal:${patternAsk.slot}`] : [],
      text: patternAsk.slot ? `I don’t have ${meal} logged on ${numWord(patternAsk.misses.length)} of the last ${numWord(patternAsk.of)} days. Did you have it on those days?` : `${patternAsk.title} wasn’t ticked off on ${patternAsk.misses.length} of its last ${patternAsk.of} days. Want to look at it?`,
      sheet: <PatternSheet key={patternAsk.key} ask={patternAsk} today={today} checkInProps={checkInProps}
      onDid={had => { if (!patternAsk.slot) return; if (had.some(m => !m.task)) saveMind(m => ({ ...m, hadMeals: { ...(m.hadMeals || {}), ...Object.fromEntries(had.filter(x => !x.task).map(x => [`${patternAsk.slot}:${x.date}`, 1])) } })); for (const m of had) { const t = m.task; if (t) { try { markDone?.(t) } catch {} } } markAnswered(patternAsk.keys) }}
      onSave={(moments, how) => saveCheckIn(moments, { ...patternAsk, kind: 'pattern' }, how)}
      onLater={() => markAnswered([patternSnoozeKey(patternAsk.id)])} onNever={() => markAnswered([...patternAsk.keys, `pattern:${patternAsk.id}:off`])} /> })
  }
  const moodOffer = `mood-offer:${today}`
  const activeMood = useRef(null)
  let visibleMood = null
  const allowMood = key => automaticMoodAllowed({ today, now, answered: mind?.answered, showing: activeMood.current === key })
  const finishMood = (suffix, keys = []) => {
    activeMood.current = null
    setAskedIn(false)
    markAnswered([...keys, `${moodOffer}:${suffix}`])
  }
  if (nudge && allowMood(nudge.key)) {
    if (openKey === nudge.key) visibleMood = nudge.key
    ask({ key: nudge.key, kind: 'mood', text: 'How are you feeling?', dismiss: () => finishMood('done'),
      sheet: <PromptCheckIn key={nudge.key} title="How are you?" reason={nudge.reason} pastAt={nudge.aboutAt}
      testId="nudge-sheet" saveId="nudge-save" laterId="nudge-later" neverId="nudge-never" checkInProps={checkInProps}
      onSave={(moments, how) => { saveCheckIn(moments, nudge, { ...how, marks: [`${moodOffer}:done`, `${moodOffer}:shown`] }); finishMood('done') }}
      onLater={() => finishMood('later')}
      onNever={() => finishMood('done', [...nudge.keys, `nudge:${today}:off`])} /> })
  }
  if (appAsk) {
    // What you called earlier stretches in this app (lib/mind.js appAskLabels).
    const used = { ...((mind.appLabels || {})[appAsk.app] || {}) }
    const logged = {}
    for (const t of (timeLogs || []).filter(t => t.via === 'app' && t.app === appAsk.app)) logged[t.what || t.title] = (logged[t.what || t.title] || 0) + 1
    // The same answer can be in both places, so take the larger count, not the sum.
    for (const [what, n] of Object.entries(logged)) used[what] = Math.max(used[what] || 0, n)
    const before = appAskLabels(used, mind.appLabelsOff?.[appAsk.app])
    ask({ key: appAsk.key, kind: 'app', text: `I recorded ${appAsk.estimated ? 'about ' : ''}${spoken(appAsk.mins)} in ${appAsk.app}. What were you using it for?`, dismiss: () => markAnswered(appAsk.keys),
      sheet: <AppAskSheet key={appAsk.key} ask={appAsk} before={before}
      onForget={(what) => saveMind(m => ({ ...m, appLabelsOff: { ...(m.appLabelsOff || {}), [appAsk.app]: [...new Set([...((m.appLabelsOff || {})[appAsk.app] || []), what])] } }))}
      onSave={(answer) => {
        const what = appAnswerName(answer, appAsk.app), named = what === answer
        // It goes on the day as a finished task at the time it happened, so it
        // sits on the timeline inside whatever it was part of (a sub-task of
        // Work, or beside the task it overlapped), not off in a separate log.
        const d = new Date(appAsk.s), hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        const appId = Math.floor(appAsk.s / 60000).toString(36) + '-' + encodeURIComponent(appAsk.app)
        if (addTask) addTask({ id: 'c-app-' + appId, text: what, date: dayKeyOf(appAsk.s), time: hhmm, durationMins: appAsk.mins, cat: '', done: true, description: `In ${appAsk.app}, ${appAsk.estimated ? 'about ' : ''}${hm(appAsk.mins)} of app use`, createdAt: new Date().toISOString() })
        else addTimeLog({ id: 'app-' + appId, date: dayKeyOf(appAsk.s), mins: appAsk.mins, cat: '', title: `${what} · ${appAsk.app}`, what, app: appAsk.app, via: 'app', startMs: appAsk.s, endMs: appAsk.e })
        saveMind(m => ({ ...m, ...(named ? { appLabels: { ...(m.appLabels || {}), [appAsk.app]: { ...((m.appLabels || {})[appAsk.app] || {}), [what]: (((m.appLabels || {})[appAsk.app] || {})[what] || 0) + 1 } } } : {}), answered: { ...m.answered, ...Object.fromEntries(appAsk.keys.map(k => [k, Date.now()])) } }))
      }}
      onLater={() => setSnoozedUntil(Date.now() + SNOOZE_MS)}
      onNever={() => markAnswered([...appAsk.keys, `app:${today}:off`])} /> })
  }
  // One question about how you are, never two.
  if (bodyAsk && !asks.some(o => o.kind === 'mood') && allowMood(bodyAsk.key)) {
    if (openKey === bodyAsk.key) visibleMood = bodyAsk.key
    ask({ key: bodyAsk.key, kind: 'mood', text: 'How are you feeling?', dismiss: () => finishMood('done'),
      sheet: <PromptCheckIn key={bodyAsk.key} title="How are you, mind and body?" reason={bodyAsk.reason} pastAt={bodyAsk.aboutAt}
      testId="body-sheet" saveId="body-save" laterId="body-later" neverId="body-never" checkInProps={checkInProps}
      onSave={(moments, how) => { saveCheckIn(moments, bodyAsk, { ...how, marks: [`${moodOffer}:done`, `${moodOffer}:shown`] }); finishMood('done') }} onLater={() => finishMood('later', [`body:${today}:later`])}
      onNever={() => finishMood('done', [...bodyAsk.keys, `body:${today}:off`])} /> })
  }

  // Putting one entry back as it was, or taking it out if it's new. `also`
  // puts back what saving it had answered.
  const foodUndo = (id, before, image, now_, also) => () => {
    if ((foodsNow.current?.[id]?.updatedAt ?? null) !== (now_?.updatedAt ?? null)) return 'changed'
    const owner = currentStorageUser(), mine = { allowed: () => owner === currentStorageUser() }
    const back = before && { ...before, updatedAt: Math.max(Date.now(), (now_?.updatedAt || 0) + 1) }
    saveFoodChange(id, back, now_?.updatedAt ?? null).then(saved => {
      if (!saved) return
      if (!back) removeFoodPhoto(owner, id, mine)
      else if (image && back.photoAt != null) writeFoodPhoto(owner, id, back.photoAt, image, mine)
    }).catch(() => {})
    also?.()
  }
  saidFood.current = (record, before, also, image = null) => {
    const said = [record.foodNameMissing && !record.guess ? '' : record.food, record.eatenAt == null ? 'not eaten' : `${SLOT_WORD[record.slot]}, ${whenWords(record.eatenAt)}`, nutritionWords(record)?.main].filter(Boolean).join(' · ')
    pushUndo?.(`${before && !before.foodNameMissing ? 'Saved' : 'Logged'} ${said}`, foodUndo(record.id, before, image, record, also), { sentence: true })
  }
  const closeFood = () => { setFoodOpen(null); setOpenKey(k => k && /^care:/.test(k) ? null : k) }
  const foodSheet = ({ ask = null, onKept = null, ...at }) => <FoodLog key={at.editId || at.startId || 'new'} {...at} ask={ask} entries={foods || {}} drafts={foodDrafts}
    infer={foodPhoto.infer} nearAte={foodPhoto.ateNear} onClose={closeFood}
    takePhoto={async (file, typed) => {
      // For an earlier day it only joins the sheet: read by itself, it would be logged for today.
      const got = await foodPhoto.take(file, { typed: typed || !!at.dayAt, onLogged: () => ask?.onAte(), onLocal: photo => setFoodOpen({ photo, ask }) })
      if (!got) closeFood()
      return got
    }}
    onSave={async (record, before, image) => {
      record = foodPhoto.recall(record)
      if (image && record.photoAt != null && !record.face) record = { ...record, ...await mealFace(image, record.crop) }
      const ate = record.eatenAt != null && dayKeyOf(record.eatenAt) === today
      try { if (!await saveFoodChange(record.id, record, before?.updatedAt ?? null)) throw new Error('Write failed') }
      catch (e) {
        // The answer to "Have you eaten?" is kept in the short list, if it can't be in the log.
        if (!ask || before || !ate || /another screen/.test(e?.message)) throw e
        saveMind(m => ({ ...m, meals: addMeal(m.meals, { at: record.eatenAt, slot: record.slot, what: record.foodNameMissing ? '' : record.food }) }))
        ask.onAte(); return true
      }
      onKept?.()
      if (record.maybe) { foodPhoto.askSame(record, image); return true }
      const also = ate ? ask?.onAte() : null
      // Its calories are being filled in: it's said once that's done.
      if (!foodPhoto.fill(record, { before, also })) saidFood.current(record, before, also, image)
      return true
    }}
    onRemove={async (record, image) => {
      if (!await saveFoodChange(record.id, null, record.updatedAt)) return false
      const owner = currentStorageUser()
      removeFoodPhoto(owner, record.id, { allowed: () => owner === currentStorageUser() }).catch(() => {})
      pushUndo?.(`Deleted ${record.food}`, foodUndo(record.id, record, image, null), { sentence: true })
      return true
    }} />
  if (careAsk && !foodOpen) {
    const later = () => {
      // "Not yet" asks once more an hour on; the second time it is an answer.
      const again = `${careAsk.key}:later`
      if (again in (mind.answered || {})) markAnswered(careAsk.keys); else markAnswered([again])
      setCareSnooze(Date.now() + 3600000)
    }
    // You ate: the question is answered, and Hungry, if it is still running, is
    // over. Gives back how to undo both.
    const answeredEat = () => {
      const keys = careAsk.keys.filter(k => !(k in (mind.answered || {})))
      const hungry = careFx.filter(isHunger).flatMap(f => { const e = (episodes || []).find(e => e.effectId === f.id && !e.end); return e ? [e] : [] })
      if (persistEpisodes && hungry.length) persistEpisodes(hungry.reduce((all, e) => endEpisode(all, e.effectId), episodes || []))
      markAnswered(careAsk.keys)
      return () => {
        saveMind(m => ({ ...m, answered: Object.fromEntries(Object.entries(m.answered || {}).filter(([k]) => !keys.includes(k))) }))
        if (persistEpisodes && hungry.length) persistEpisodes((episodesNow.current || []).map(e => hungry.find(h => h.id === e.id) || e))
      }
    }
    if (careAsk.kind === 'eat') {
      const pendingFoods = Object.values(foods || {}).filter(row => row.eatenAt == null && !row.guess && row.photoSource === 'camera' && Number.isFinite(row.photoAt) && row.slot === careAsk.slot && dayKeyOf(row.photoAt) === today)
      const onePending = pendingFoods.length === 1 ? pendingFoods[0] : null
      const meal = String(careAsk.slot || '').toLowerCase(), eatSay = /^(breakfast|lunch|dinner)$/.test(meal) ? `Have you had ${meal}?` : 'Have you eaten?'
      ask({ key: careAsk.key, kind: 'eat', about: [`meal:${careAsk.slot}`], text: eatSay, dismiss: () => markAnswered(careAsk.keys),
        sheet: foodSheet({ startId: onePending?.id || null, ask: { say: eatSay, slot: careAsk.slot, reason: careAsk.reason, key: careAsk.key, onNo: what => saysNotYet(what) && (later(), true), onAte: answeredEat, onNever: () => markAnswered([...careAsk.keys, `care:${today}:eat-off`]) } }) })
    } else if (careAsk.kind === 'easy') {
      ask({ key: careAsk.key, kind: 'easy', text: 'Want to give yourself a bit more room today?', dismiss: () => markAnswered(careAsk.keys),
        sheet: <EasierDaySheet key={careAsk.key} ask={careAsk} keep={easierDay((careToday?.items || []).filter(t => !t.block), now).keep} aside={careAside}
        onAside={(picked) => { setAside?.(picked, 'easier-day'); markAnswered(careAsk.keys) }}
        onNever={() => markAnswered([...careAsk.keys, `care:${today}:off`])} /> })
    } else if (careAsk.kind === 'break') {
      ask({ key: careAsk.key, kind: 'break', text: 'Want a break?', dismiss: () => markAnswered(careAsk.keys),
        sheet: <BreakSheet key={careAsk.key} ask={careAsk}
        onBreak={() => markAnswered(careAsk.keys)}
        onLater={later}
        onNever={() => markAnswered([...careAsk.keys, `care:${today}:break-off`])} /> })
    }
  }
  // Something that happened, or didn't. Never last night: a late one is already recorded.
  if (prompt) {
    const items = prompt.kind === 'miss' ? prompt.items : [prompt.item].filter(Boolean)
    ask({ key: prompt.key, kind: prompt.kind, about: items.map(t => t?.key).filter(Boolean), dismiss: () => markAnswered(prompt.keys), sheet: promptSheet(prompt),
      text: prompt.kind === 'miss' ? (items.length === 1 ? `${items[0].title} is still unchecked.` : items.length === 2 ? 'Two things from earlier are still unchecked.' : `${items.length} things from earlier are still unchecked.`)
        : '' })
  }
  // A reminder you tapped on your phone opens what it was about.
  const tappedKey = askedIn && nudge?.key.endsWith(':push') ? nudge.key : askedCare && careAsk?.kind === 'eat' ? careAsk.key : null
  useEffect(() => { if (tappedKey) { setOpenKey(tappedKey); setAskedCare(false) } }, [tappedKey])
  const opened = openKey ? asks.find(o => o.key === openKey || 'kind:' + o.kind === openKey) : null
  if (!overlay && opened) overlay = <AskClose.Provider value={{ close: () => setOpenKey(null), no: () => { opened.dismiss(); setOpenKey(null) } }}>{opened.sheet}</AskClose.Provider>
  const fire = bye || (told && !overlay ? told : null) || (asleep && !overlay ? { date: asleep.date, since: mind.answered[`asleep:${asleep.date}`] } : null)
  // The day's little synopsis, behind a tap on the medal hanging by the fire (CampLife.jsx). Vivian (2026-12-28): "Only by
  // tapping on it when it's by the campfire is the little synopsis available". What Insights has to say about the day comes first (lib/daySays.js). "Everything you planned is done" only on
  // today's own recap, never on the saved coin's word, since something may have been unticked since.
  const synopsisFor = (date) => {
    const r = recapFor(date), { saysDone } = goodnightCoin(normalizeBadge(badges?.[date]), r)
    const lines = [...(said.date === date ? said.lines : []), ...(saysDone && r.streak >= 2 ? [`Everything you planned is done, ${r.streak} days in a row.`] : [])]
    return lines.length ? lines.slice(0, 2) : r.lines
  }
  if (fire && (!overlay || morningOpen)) overlay = [overlay, <SleepMode key="fire" told={bye ? null : told} nick={mind.you?.nick} synopsis={nightParts.includes('day') ? synopsisFor(fire.date) : null} onPick={(c) => { const badge = { ...told.badge, ...c }; setTold({ ...told, badge }); saveBadge(told.date, badge) }} onTold={() => setTold(null)} leaving={!!bye} ask={asking && !bye} onYes={upEarly} onNo={() => setAsking(false)} now={now} date={fire.date} since={fire.since} outfit={mind.outfits?.[fire.date]} wardrobe={mind.wardrobe} badges={badges} checkins={checkins} onWake={() => { setTold(null); wakeUp() }} />]
  else if (overlay && morningOpen) overlay = [overlay]   // kept in the same place, so the fire can go without the morning starting over
  // Every page that draws an outfit can reach your own clothes.
  if (overlay) overlay = <Closet.Provider value={closet}>{overlay}</Closet.Provider>
  // Answered or put away: closed for good, so it can't come back open later.
  const goneKey = openKey && !opened && !tappedKey ? openKey : null
  useEffect(() => { if (goneKey) setOpenKey(null) }, [goneKey])
  // Remember when a sheet was actually shown, not just eligible. Keep that
  // sheet usable while open, but don't recreate it on the next app launch.
  useEffect(() => {
    if (!visibleMood) { activeMood.current = null; return }
    if (activeMood.current === visibleMood) return
    activeMood.current = visibleMood
    markAnswered([`${moodOffer}:shown`])
  }, [visibleMood, moodOffer, markAnswered])
  // Good morning opens by itself the first time Bloom is opened that day. Vivian
  // (2026-12-26): "It's supposed to START THE FIRST TIME YOU OPEN THE APP". Once a
  // day across devices. A tapped notification opens it too.
  useEffect(() => { if (mind && forced) { setForced(false); setMorningOpen(true); morningSaid() } }, [!!mind, forced, morningSaid])   // eslint-disable-line react-hooks/exhaustive-deps
  // After a night at the campfire, the fire decides when it's morning (morningReady above).
  const greet = ready && morningDue && !morningOpen && !overlay && !mind.answered[`asleep:${shiftDay(today, -1)}`]
  useEffect(() => {
    if (!greet || document.visibilityState !== 'visible' || Date.now() - cameUp.current > 90000 || document.activeElement?.matches?.('input, textarea, [contenteditable="true"]')) return
    setMorningOpen(true); morningSaid()
  }, [greet, now, morningSaid])
  const card = mind ? (<>
    {rules.care && <WeekCare week={careWeekView} today={today} />}
    <MindCard read={read} days={days} today={today} lastNight={lastNight} usualBed={usualBedOffset(nights)}
      rules={rules} sessions={sessions} music={music} songTags={songTags || {}} songFeels={songFeels} feelChoices={feelChoices} onTagSong={tagSong}
      web={web} webSource={webSource} onWebSource={loadWeb}
      lastfm={{ ...(mind.lastfm || {}), lb: mind.listenbrainz?.user || '' }} musicNote={musicNote} onSyncMusic={syncMusic}
      onLastfm={(patch) => saveMind(m => ('lb' in patch ? { ...m, listenbrainz: { user: patch.lb } } : { ...m, lastfm: { ...(m.lastfm || {}), ...patch } }))}
      phases={mind.phases} fixes={mind.nightFix || {}} nights={nights} onNightFix={saveNightFix} onPhase={setPhase}
      onRules={(patch) => saveMind(m => ({ ...m, rules: { ...m.rules, ...patch } }))}
      you={mind.you} liftLines={mind.liftLines} onLiftLines={(v) => saveMind(m => ({ ...m, liftLines: v }))} nextWake={upNext} need={need} />
  </>) : null
  // What the blob on Today needs to show its "Zzz" thought: the night that is due and how to start it.
  // `due` is when the thought shows. It is never a button in the blob's menu; sooner than that, goodnight opens from Settings.
  const bedDate = nightDue?.date || (new Date(now).getHours() < 5 ? shiftDay(today, -1) : today)
  const bedtime = mind && rules.goodnight && !nightSeen(bedDate) && !nightBegun && !nightForced
    ? { date: bedDate, due: !!nightDue, start: (o) => { setNightBegun(bedDate); setNightAsk(o?.ask !== false) } } : null
  // For Settings → Connections (components/Connections.jsx).
  const connect = mind ? {
    lb: mind.listenbrainz?.user || '', note: musicNote, sync: syncMusic,
    save: (lb) => saveMind(m => ({ ...m, listenbrainz: { user: lb } })),
  } : null
  // A stop you may still be at is as fresh as the phone's last check-in.
  const lastPing = useMemo(() => Math.max(0, ...(placeEvents || []).slice(-200).filter(e => e.kind === 'ping').map(e => Date.parse(e.at)).filter(Number.isFinite)), [placeEvents])
  foodFacts.current = { nights, stops: placeStops.map(s => s.end == null ? { ...s, lastAt: Math.max(s.start, lastPing) } : s) }
  const foodOverlay = foodPhoto.ui ? null : foodOpen && foods ? foodSheet(foodOpen) : null
  // What you'd started comes back; else an "I ate" with nothing more said is
  // the entry to add to, not one to repeat.
  // From an earlier day it starts on that day, at this time by the clock.
  const openFood = foods ? (day = today) => {
    if (day !== today) {
      const at = new Date(day + 'T12:00:00'), t = new Date()
      at.setHours(t.getHours(), t.getMinutes(), 0, 0)
      setFoodOpen({ dayAt: at.getTime() })
      return
    }
    const slot = foodSlotFor(Date.now())
    const bare = Object.values(foods).find(r => r.foodNameMissing && !r.guess && r.eatenAt != null && r.slot === slot && dayKeyOf(r.eatenAt) === today)
    setFoodOpen({ startId: bare?.id || null })
  } : null
  const openMeal = id => setFoodOpen({ editId: id })
  // One of the photos from the blob is of food (PhotoLog.jsx): it goes where a food photo goes.
  foodFromPhoto.current = foods ? async (file, dayAt, { at = null, onKept = null, note = '' } = {}) => {
    const got = await foodPhoto.take(file, { typed: !!dayAt, wait: true, at, onKept, note, onLocal: photo => setFoodOpen({ photo, onKept }) })
    if (got?.same) { onKept?.(); setFoodOpen({ editId: got.same.id }) } else if (got) setFoodOpen({ photo: got, dayAt, onKept })
  } : null
  // A meal or a photo dragged onto a task or a step (OnTask.jsx, lib/putOn.js).
  const putOnTask = async (item, on, name) => {
    if (item.kind !== 'food') return photoLog.put(item, on, name)
    const now = foodsNow.current?.[item.id]; if (!now) return
    const { on: _, ...rest } = now
    if (!await saveFoodChange(item.id, { ...rest, ...(on == null ? {} : { on }), updatedAt: Math.max(Date.now(), (now.updatedAt || 0) + 1) }, now.updatedAt)) throw new Error('Not saved')
  }
  // The weather beside a date on Today, for today and the days there's a forecast for.
  const weatherChip = (date) => {
    if (!mind || !wx.fc || date < today) return null
    const cur = date === today ? nowWeather(wx.fc, now) : null, day = cur ? null : wxDay(date)
    if (!cur && (!day || day.to > wx.fc.hours.at(-1).ms + 3600000)) return null
    const text = cur ? degrees(cur.temp, wxF) : degrees(day.hi, wxF)
    return <button type="button" className="wx-chip" data-testid="wx-chip" aria-label={`Weather, ${text}`} onClick={() => setWeatherOpen(date)}><WeatherPic kind={cur?.kind || day.kind} day={cur ? cur.day : true} size={26} />{text}</button>
  }
  // For Settings → Morning & night (components/DaybreakSettings.jsx).
  const daybreak = mind ? {
    closet,
    you: mind.you, onYou: (you) => saveMind(m => ({ ...m, you })),
    rules, f: wxF, setRules: (patch) => saveMind(m => ({ ...m, rules: { ...m.rules, ...patch } })),
    where: wxSpot?.from === 'here' ? 'It’s for where you last were.' : wxSpot?.from === 'home' ? 'It’s for home.' : wxSpot ? 'It’s for the spot you gave.' : 'Bloom doesn’t know where you are yet. Good morning has a button for it.',
    show: (when) => { closeSettings?.(); when === 'morning' ? setMorningOpen(true) : setNightForced(true) },
  } : null
  return { jar, asleep: mind && ready ? !!asleep : null, campfire: camp && !asleep ? { visit: () => markAnswered([`asleep:${camp.date}`]) } : null, nameAsk, askMissed: rules.askMissed, askBody: rules.askBody, weatherChip, daybreak, foods, openMeal, openPhoto: mind ? photoLog.pick : null, pics: photoLog.pics, openPic: photoLog.open, putOnTask: mind && foods ? putOnTask : null, card, overlay: foodPhoto.ui ? <>{foodPhoto.ui}{overlay}</> : foodOverlay || (photoLog.ui ? <>{photoLog.ui}{overlay}</> : overlay), offers, asks, openFood, patternAnswers: mind?.answered, songTags: mind?.songTags || NONE, phases: mind?.phases || NONE, nightFix: mind?.nightFix || NONE, checkInProps, saveCheckIn, read, lastNight, nights, sleepNeedHours: rules.sleepNeedHours, plays, genres, badges: badges || {}, doneDays, bedtime, sleepPlan: plan, connect, webRows, nowSong, songFeels, rateSong, songPrefs, musicOn: !!lbUser }
}

// Open the card's own settings at one group ('ask' | 'night' | 'morning' |
// 'places' | 'web' | 'music'), from anywhere: search lands here. The card
// picks it up when it is next on screen.
let pendingMindFocus = null
export function openMindSettings(id) {
  pendingMindFocus = id || true
  try { window.dispatchEvent(new Event('bloom-mind-focus')) } catch {}
}

// ── "What was that for?" ───────────────────────────────────────
// A long stretch in one app, just ended. One tap on something you have called
// it before, or a few words; it is logged as time with that name.
function AppAskChip({ what, mode, onSave, onForget }) {
  const control = usePickerRemove(true, mode)
  return <span className="rail-emo-wrap">
    <button type="button" {...control.buttonProps} className="rail-emo picker-hold-target" data-testid="app-ask-chip" onClick={e => { if (control.allow(e)) onSave(what) }}>{what}</button>
    <PickerRemoveButton control={control} label={what} onRemove={() => onForget(what)} quiet />
  </span>
}
function AppAskSheet({ ask, before, onForget, onSave, onSkip, onLater, onNever }) {
  const [what, setWhat] = useState('')
  const removing = usePickerRemoveMode(before.length)
  const video = isVideoApp(ask.app)
  return (
    <PromptSheet title={`${ask.estimated ? 'About ' : ''}${hm(ask.mins)} in ${ask.app}. ${video ? 'What were you watching?' : 'What was it for?'}`} sub={`${fmtClock(ask.s)} – ${fmtClock(ask.e)}`} testId="app-ask">
      <PickerRemoveBar mode={removing} />
      {before.length > 0 && (
        <div className="rail-emos" style={{ marginTop: 10 }}>
          {before.map(b => <AppAskChip key={b} what={b} mode={removing} onSave={onSave} onForget={onForget} />)}
        </div>
      )}
      <input className="rail-note" value={what} maxLength={80} data-testid="app-ask-input" aria-label={video ? 'What you were watching' : 'What it was for'}
        onChange={e => setWhat(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && what.trim()) onSave(what.trim()) }} />
      {what.trim() && <div className="rail-save"><button type="button" className="rail-log" data-testid="app-ask-save" onClick={() => onSave(what.trim())}>Save</button></div>}
      <div className="mind-links">
        <button type="button" className="mind-link" onClick={onLater}>Not now</button>
        <button type="button" className="mind-link" onClick={onNever}>Not today</button>
      </div>
    </PromptSheet>
  )
}

// ── A break? (lib/care.js, lib/moodLinks.js) ──────────────────
// A long sitting with Claude or ChatGPT is under way, and your own moods have
// run lower after long ones. What was recorded, and the question. Nothing
// else happens on a tap: the answer only stops the ask for this sitting.
function BreakSheet({ ask, onBreak, onLater, onNever }) {
  return (
    <PromptSheet title="Want a break?" testId="break-sheet">
      {(ask.lines || []).map(l => <div key={l} className="mind-sub" data-testid="break-line">{l}</div>)}
      <button type="button" className="rail-log" data-testid="break-yes" onClick={onBreak}>Taking one</button>
      <div className="mind-links">
        <button type="button" className="mind-link" data-testid="break-later" onClick={onLater}>Not yet</button>
        <button type="button" className="mind-link" data-testid="break-never" onClick={onNever}>Not today</button>
      </div>
    </PromptSheet>
  )
}

// ── An easier day (lib/care.js) ───────────────────────────────
// The morning after a rough stretch: what was logged, today's plans that stay
// (people, places, meals, sleep), and the ones that could go to the inbox for
// later. Nothing moves until you tap the button; untick anything to keep it.
function EasierDaySheet({ ask, keep = [], aside = [], onAside, onNever }) {
  const [on, setOn] = useState(() => new Set(aside.map(t => t.key)))
  const picked = aside.filter(t => on.has(t.key))
  const flip = (k) => setOn(prev => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const time = (t) => fmtClock(t.startMs)
  return (
    <PromptSheet title="Want to give yourself a bit more room today?" testId="easy-sheet">
        {(ask.lines || []).map(l => <div key={l} className="mind-sub" data-testid="easy-line">{l}</div>)}
        {keep.length > 0 && (<>
          <div className="mind-kicker" style={{ marginTop: 12 }}>Still on today</div>
          <div className="care-list">{keep.map(t => <div key={t.key} className="care-row keep"><span>{time(t)}</span><b>{t.title}</b></div>)}</div>
        </>)}
        <div className="mind-kicker" style={{ marginTop: 12 }}>Could go to your inbox for later</div>
        <div className="care-list">
          {aside.map(t => (
            <label key={t.key} className="care-row" data-testid="easy-item">
              <input type="checkbox" checked={on.has(t.key)} onChange={() => flip(t.key)} />
              <span>{time(t)}</span><b>{t.title}</b>
            </label>
          ))}
        </div>
        <button type="button" className="rail-log" data-testid="easy-aside" disabled={!picked.length} onClick={() => onAside(picked)}>
          {picked.length ? `Move ${picked.length} to the inbox` : 'Nothing picked'}
        </button>
        <div className="mind-links">
          <button type="button" className="mind-link" data-testid="easy-never" onClick={onNever}>No more today</button>
        </div>
    </PromptSheet>
  )
}

// ── This week (lib/care.js weekView) ──────────────────────────
// The last seven days as recorded, one row a day: moods, the night before,
// meals, conditions, plans done. No reading into it.
const MOOD_WORD = { 1: 'Rough', 2: 'Low', 3: 'Okay', 4: 'Good', 5: 'Great' }
function WeekCare({ week, today }) {
  const [open, setOpen_] = useState(() => { try { return localStorage.getItem('bloom_week_care_open') === '1' } catch { return false } })
  const setOpen = (v) => { setOpen_(v); try { localStorage.setItem('bloom_week_care_open', v ? '1' : '0') } catch {} }
  if (!week || !week.rows.length) return null
  const t = week.totals
  const head = [
    t.checkins ? `${t.checkins} check-in${t.checkins === 1 ? '' : 's'}` : 'No check-ins',
    t.lowDays ? `${t.lowDays} low day${t.lowDays === 1 ? '' : 's'}` : '',
    t.avgSleep != null ? `about ${careHm(t.avgSleep)} a night` : '',
  ].filter(Boolean).join(' · ')
  const moodText = (r) => (r.moods.length ? [...new Set(r.moods.map(m => MOOD_WORD[Math.round(m)]).filter(Boolean))].join(', ') : '—')
  const nightText = (n) => {
    if (!n) return '—'
    if (n.noSleep) return 'no sleep seen'
    const a = n.bedMs ? fmtClock(n.bedMs) : '?', b = n.wakeMs ? fmtClock(n.wakeMs) : '?'
    return `${a}–${b}${Number.isFinite(n.sleepMins) ? ` · ${careHm(n.sleepMins)}` : ''}`
  }
  const mealText = (m) => { const had = ['breakfast', 'lunch', 'dinner'].filter(k => m?.[k]); return had.length ? had.map(k => k[0].toUpperCase() + k.slice(1)).join(', ') : 'none recorded' }
  return (
    <section className="mind-card" data-testid="week-care">
      <button type="button" className="mind-card-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="mind-card-line">{open ? <span className="mind-card-quiet">The last 7 days, as recorded</span> : <><b>Last 7 days</b> · {head}</>}</span>
        <span className="mind-caret" style={{ transform: open ? 'rotate(180deg)' : 'none' }} aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="mind-card-body">
          <div className="mind-sub">{head}.</div>
          {[...week.rows].reverse().map(r => (
            <div key={r.date} className={`care-day ${r.low ? 'low' : ''}`} data-testid="week-care-day" data-date={r.date}>
              <div className="care-day-name">{r.date === today ? 'Today' : r.day}</div>
              <div className="care-day-facts">
                <span><i>Mood</i>{moodText(r)}</span>
                <span><i>Night before</i>{nightText(r.night)}</span>
                <span><i>Meals</i>{mealText(r.meals)}</span>
                {r.conditions.length > 0 && <span><i>Logged</i>{r.conditions.join(', ')}</span>}
                {r.planned > 0 && <span><i>Plans</i>{r.done} of {r.planned} ticked</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

// ── Goodnight ──────────────────────────────────────────────────
// Two screens in one sheet, over a backdrop dark enough that the day behind
// it can't be read. First the day: what was recorded, and one line to end on,
// with Goodnight and Not tonight side by side. Then the sheet turns to night
// and the day's coin comes up within about a second; Done is there from the
// first frame. The coin is saved as the day's badge the moment it appears.
// "Change symbol" offers others, each called what it is. Tilt is never asked
// for unprompted: where a phone needs permission, "Enable tilt" asks.
//
// It is a modal: focus moves into it and stays there, Escape leaves it (Not
// recording nothing or running a shortcut), and focus goes back to
// where it was.
// The link that asks the phone's Shortcuts app to run a Shortcut by name.
// Bloom can't lock the phone or turn on a Focus itself; a Shortcut can.


// ── "Did it happen?" ───────────────────────────────────────────
// Only the question and its answers. No mood here: that is asked after, and
// only when it happened.
export function DidItHappen({ items, today, sub, onDid, onMissed, onMove, onLater, onClose }) {
  const [busy, setBusy] = useState(false)   // one tap, one answer
  const answer = async (fn, item) => { if (busy) return; setBusy(true); try { await fn(item) } finally { setBusy(false) } }
  const when = (t) => { const d = dayName(dayKeyOf(t.startMs), today); return `${d[0].toUpperCase()}${d.slice(1)} ${fmtClock(t.startMs)}` }
  const one = items.length === 1 ? items[0] : null
  const title = one ? `Did ${one.title} happen?` : 'Did these happen?'
  const buttons = (t) => (
    <div className="sheet-picks">
      <button type="button" data-testid="did-happen" aria-label={one ? undefined : `${t.title}: done`} onClick={() => answer(onDid, t)}>Done</button>
      <button type="button" data-testid="missed-task" aria-label={one ? undefined : `${t.title}: ${NOT_DONE_LABEL}`} onClick={() => answer(onMissed, t)}>{NOT_DONE_LABEL}</button>
      {onMove && <button type="button" data-testid="did-move" onClick={() => answer(onMove, t)}>Do it later</button>}
    </div>
  )
  return (
    <PromptSheet title={title} testId="miss-sheet" onClose={onClose}>
      {one ? <><div className="mind-sub">{when(one)}{sub}</div>{buttons(one)}</>
        : <ul className="did-list">{items.map(t => <li key={t.key}><div><b>{t.title}</b><span>{when(t)}</span></div>{buttons(t)}</li>)}</ul>}
      {onLater && <div className="mind-links"><button type="button" className="mind-link" data-testid="miss-later" onClick={onLater}>Later</button></div>}
    </PromptSheet>
  )
}

// It happened. Optional: nothing is kept unless a cloud is picked, and what is
// kept goes at the event's own time.
function HowItFelt({ item, checkInProps, onSave }) {
  const [draft, setDraft] = useState({})
  const { mood } = momentValues(draft)
  return (
    <PromptSheet title="How did it feel?" sub={item.title} testId="felt-sheet">
      <MomentSheet inSheet moodOnly retrospective isToday={false} {...checkInProps} draft={draft} onDraftChange={setDraft} />
      {mood && <div className="rail-save"><button type="button" className="rail-log" data-testid="felt-save" onClick={() => onSave({ mood })}>Save</button></div>}
    </PromptSheet>
  )
}

// A pattern in the log gives the check-in context and a way to correct it.
// "four", up to nine; figures after that. And minutes said in full on the quiet line.
const numWord = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] || String(n)
const spoken = (mins) => { const m = Math.round(mins), h = Math.floor(m / 60), r = m % 60; return [h ? `${h} hour${h === 1 ? '' : 's'}` : '', r || !h ? `${r} minute${r === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ') }
function PatternSheet({ ask, today, checkInProps, onDid, onSave, onLater, onNever }) {
  const n = ask.misses.length
  const slot = !!ask.slot
  const meal = String(ask.title || '').toLowerCase()
  const title = slot ? `No ${meal} recorded on ${n} of your last ${ask.of} days.` : `${ask.title} wasn’t ticked off on ${n} of its last ${ask.of} days.`
  const dayOf = date => date === today ? 'Today' : new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  const short = date => date === today ? 'today' : new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })
  const [had, setHad] = useState([])   // the days you say you had it; the rest stay unknown
  const pastAt = Math.max(...ask.misses.map(m => m.startMs ?? m.task?.startMs).filter(Number.isFinite))
  return (
    <PromptCheckIn title={title} pastAt={pastAt} checkInProps={checkInProps}
      testId="pattern-sheet" saveId="pattern-save" laterId="pattern-later" neverId="pattern-never"
      onSave={onSave} onLater={onLater} onNever={onNever} neverLabel={`Never ask about this ${slot ? meal : ask.title} pattern`}>
      <ul className="mind-list" data-testid="pattern-days">
        {ask.misses.map(m => <li key={m.key || m.date}><span>{dayOf(m.date)}</span>{!slot && <b>{fmtClock(m.startMs)}</b>}
          {slot && <button type="button" className="mind-did" data-testid="pattern-had" aria-pressed={had.includes(m.date)} aria-label={`Had ${meal} on ${dayOf(m.date)}`}
            onClick={() => setHad(v => v.includes(m.date) ? v.filter(d => d !== m.date) : [...v, m.date])}>{had.includes(m.date) ? '✓ Had it' : 'Had it'}</button>}</li>)}
      </ul>
      {ask.meal && ask.clockTicked > 0 && (
        <div className="mind-sub" data-testid="pattern-clock">The timeline ticked it by the clock on {ask.clockTicked === n ? (n === 1 ? 'that day' : 'all of those days') : `${ask.clockTicked} of those days`}.</div>
      )}
      {ask.conditions.length > 0 && (
        <div className="mind-sub" data-testid="pattern-conditions">Also logged on those days: {ask.conditions.map(c => `${c.name} (${c.dates.map(short).join(', ')})`).join(', ')}.</div>
      )}
      {slot && had.length > 0 && <button type="button" className="mind-did wide" data-testid="pattern-did" onClick={() => onDid(ask.misses.filter(m => had.includes(m.date)))}>
        Save {had.length === 1 ? 'that day' : `those ${had.length} days`}
      </button>}
    </PromptCheckIn>
  )
}

// ── Bloom's read ───────────────────────────────────────────────
// The sites and services of one day, longest first.
function WebDay({ day, any, source, onSetup }) {
  const [all, setAll] = useState(false)
  if (!source) return <div className="mind-night">Not connected. <button type="button" className="mind-link inline" data-testid="web-connect" onClick={onSetup}>Set up websites</button> (also under Settings → Connections) and Bloom records which sites and services your phone and laptop use, with nothing to log.</div>
  if (!day) return <div className="mind-night">{source.last_error ? <>{webStatus(source).detail} <button type="button" className="mind-link inline" onClick={onSetup}>Fix it</button></> : any ? 'Nothing recorded this day.' : 'Nothing has come through yet. The log is read every 15 minutes.'}</div>
  const rows = all ? day.sites : day.sites.slice(0, 8)
  // Worth saying which device only when there is more than one, or one with a name.
  const devices = day.devices || []
  const split = devices.length > 1 || !!devices[0]?.name
  return (
    <div data-testid="mind-web">
      <div className="mind-night">about {hm(day.mins)} online · {fmtClock(day.firstMs)} to {fmtClock(day.lastMs)}{day.nightMins ? ` · ${hm(day.nightMins)} between midnight and 5 AM` : ''}</div>
      {split && <div className="mind-night" data-testid="web-devices">{devices.map(d => `${deviceLabel(d.name)} about ${hm(d.mins)}`).join(' · ')}</div>}
      <ul className="song-list">
        {rows.map(s => (
          <li key={s.name} className="song-row" data-testid="web-row" style={{ cursor: 'default' }}>
            <AppIcon name={s.name} site={s.root} size={24} pick />
            <span className="song-name"><b>{s.name}</b>{devices.length > 1 && s.devices?.length ? <span style={{ color: 'var(--muted)', fontWeight: 400 }}> · {s.devices.map(deviceLabel).join(', ')}</span> : null}</span>
            <span className="song-n">about {hm(s.mins)}</span>
          </li>
        ))}
      </ul>
      {day.sites.length > 8 && <button type="button" className="mind-link" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `All ${day.sites.length}`}</button>}
    </div>
  )
}

// The songs of one day, each with the state you've tied it to. Tap a song to
// say "this is a manic song"; that then counts on every day it plays.
// What your answers on how songs felt add up to over the last 30 days
// (lib/songFeel.js); nothing shows until you have rated one.
function SongFeels({ feels = [], choices = [] }) {
  const sum = feelSummary(feels, { from: Date.now() - 30 * 86400000, choices })
  if (!sum.rated) return null
  const list = (songs) => songs.map((s, i) => <span key={s.key || i}>{i > 0 && ', '}<Cover song={s} size={16} /> {s.track} · {s.artist}{s.n > 1 ? ` (${s.n})` : ''}</span>)
  return (
    <div className="mind-note" data-testid="song-feels">
      How songs felt, last 30 days: {sum.rated} rated. {sum.byFeel.slice(0, 4).map(f => `${f.label} ${f.n}`).join(' · ')}
      {sum.good.length > 0 && <span className="song-suggest">Mostly good for you, by your answers: {list(sum.good)}</span>}
      {sum.hard.length > 0 && <span className="song-suggest">Mostly hard on you, by your answers: {list(sum.hard)}</span>}
    </div>
  )
}

function Listening({ day, any, connected, tags, onTag, suggestions = [], onSetup, feels = [], choices = [] }) {
  const [open, setOpen] = useState(null)
  const [all, setAll] = useState(false)
  const chips = (key) => (
    <span className="song-tags" data-testid="song-tags">
      {SONG_STATES.map(s => (
        <button key={s} type="button" className={`mind-chip sm ${tags[key] === s ? 'on' : ''}`} aria-pressed={tags[key] === s} data-testid={`song-${s}`}
          style={tags[key] === s ? { borderColor: STATE_META[s].color, background: `color-mix(in srgb, ${STATE_META[s].color} 24%, #fff)` } : undefined}
          onClick={() => { onTag(key, s); setOpen(null) }}>{STATE_META[s].label}</button>
      ))}
    </span>
  )
  if (!connected) return <div className="mind-night">Not connected. <button type="button" className="mind-link inline" data-testid="music-connect" onClick={onSetup}>Set up listening</button> and Bloom keeps the record of what you play.</div>
  if (!day) return <div className="mind-night">{any ? 'Nothing played this day.' : 'No plays have come through yet. Play a song on Spotify, then tap “Check now” under Settings → Connections → Music.'}</div>
  const rows = all ? day.tracks : day.tracks.slice(0, 6)
  return (
    <div data-testid="mind-music">
      <div className="mind-night">{day.count} song{day.count === 1 ? '' : 's'} · {fmtClock(day.firstMs)} to {fmtClock(day.lastMs)}{day.night ? ` · ${day.night} between midnight and 5 AM` : ''}</div>
      <ul className="song-list">
        {rows.map(t => (
          <li key={t.key}>
            <button type="button" className="song-row" data-testid="song-row" aria-expanded={open === t.key} onClick={() => setOpen(open === t.key ? null : t.key)}>
              <span className="song-dot" style={{ background: tags[t.key] ? STATE_META[tags[t.key]].color : 'transparent', borderColor: tags[t.key] ? STATE_META[tags[t.key]].color : 'var(--border)' }} aria-hidden="true" />
              <Cover song={t} size={30} />
              <span className="song-name"><b>{t.track}</b> · {t.artist}</span>
              <span className="song-n">{t.n > 1 ? `×${t.n}` : ''}{tags[t.key] ? ` ${STATE_META[tags[t.key]].short}` : ''}</span>
            </button>
            {open === t.key && chips(t.key)}
          </li>
        ))}
      </ul>
      {day.tracks.length > 6 && <button type="button" className="mind-link" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `All ${day.tracks.length} songs`}</button>}
      {suggestions.length > 0 && (
        <div className="mind-note" data-testid="song-suggest">
          Keeps turning up on days you named:
          {suggestions.map(s => (
            <span key={s.key} className="song-suggest">
              <Cover song={s} size={16} /> {s.track} · {s.artist} — {s.days} {STATE_META[s.state].short} days
              <button type="button" className="mind-link inline" onClick={() => onTag(s.key, s.state)}>Call it a {STATE_META[s.state].short} song</button>
            </span>
          ))}
        </div>
      )}
      <SongFeels feels={feels} choices={choices} />
      <div className="mind-note">Tap a song to say which state it goes with. Bloom then counts it on any day it plays. To rate how a song felt, tap it on Today while it plays, or in the songs lane.</div>
    </div>
  )
}

// "41 opens · about 2h 50m · 6:58 AM to 4:52 AM · 35m after midnight · TikTok 1h 20m, Instagram 40m"
function usageLine(usage, key) {
  const d = usage[key]
  if (!d) return Object.keys(usage).length ? 'Nothing from your phone this day.' : 'Not arriving yet. Set up “App use” in settings, under Location & phone signals, and Bloom records it without you logging anything.'
  const usual = usualMins(usage, key)
  const vs = usual && d.mins >= usual * 1.5 && d.mins - usual >= 45 ? ' (well above your usual)' : usual && d.mins <= usual * 0.5 && usual - d.mins >= 45 ? ' (well below your usual)' : ''
  const apps = d.apps.filter(a => a.app !== 'Phone').slice(0, 3).map(a => `${a.app} ${a.mins ? hm(a.mins) : a.opens + '×'}`).join(', ')
  return [
    `${d.opens} open${d.opens === 1 ? '' : 's'}`,
    `${d.exact ? '' : 'about '}${hm(d.mins)}${vs}`,
    `${fmtClock(d.firstMs)} to ${fmtClock(d.lastMs)}`,
    d.nightMins > 0 ? `${hm(d.nightMins)} between midnight and 5 AM` : '',
    apps,
  ].filter(Boolean).join(' · ')
}

function nightLine(night) {
  if (!night) return 'Nothing yet to tell when you went to bed.'
  if (night.noSleep) return 'Awake right through the night.'
  const told = night.bedSrc === 'you', toldUp = night.wakeSrc === 'you'
  const bed = night.bedMs ? (told ? `asleep ${fmtClock(night.bedMs)} (you said)` : `last sign of you awake ${fmtClock(night.bedMs)} (${srcWord(night.bedSrc)})`) : 'no sign of you in the evening'
  const up = night.wakeMs ? `${toldUp ? 'up' : 'up by'} ${fmtClock(night.wakeMs)}` : 'not up yet'
  const len = Number.isFinite(night.sleepMins) ? ` · ${told && toldUp ? '' : told ? 'about ' : 'at most '}${hm(night.sleepMins)} of sleep` : ''
  return `${bed} · ${up}${len}`
}

// One night: what Bloom saw, said short, and the times you can put right.
function NightFix({ date, night, fix, onSave, usual = '' }) {
  const [bed, setBed] = useState(fix?.bed || '')
  const [wake, setWake] = useState(fix?.wake || '')
  const [fixing, setFixing] = useState(!!fix)
  const dirty = bed !== (fix?.bed || '') || wake !== (fix?.wake || '')
  return (
    <div className="mind-fix" data-testid="night-fix">
      <div className="mind-night" data-testid="mind-night">{nightLine(night)}</div>
      {usual && <div className="mind-fine">Your usual bedtime is around {usual}.</div>}
      {!fixing
        ? <button type="button" className="mind-ghost" data-testid="night-wrong" onClick={() => setFixing(true)}>Not right? Set the times</button>
        : (
          <div className="mind-fix-row">
            <label>Fell asleep<TimeField value={bed} data-testid="fix-bed" onChange={setBed} style={{ width: 130 }} /></label>
            <label>Got up<TimeField value={wake} data-testid="fix-wake" onChange={setWake} style={{ width: 130 }} /></label>
            <button type="button" className="mind-chip on" data-testid="fix-save" disabled={!dirty || (!bed && !wake)} onClick={() => onSave(date, { bed, wake })}>Save</button>
            {fix && <button type="button" className="mind-link" data-testid="fix-clear" onClick={() => { setBed(''); setWake(''); onSave(date, null) }}>Use what Bloom saw</button>}
          </div>
        )}
    </div>
  )
}
const dayWord = (key, today) => (key === today ? 'today' : key === shiftDay(today, -1) ? 'yesterday' : new Date(key + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }))
const nextDayWord = (key) => new Date(shiftDay(key, 1) + 'T12:00').toLocaleDateString('en-US', { weekday: 'long' })

// ── The card on Today ──────────────────────────────────────────
// Calm by default: one line. Opened, it is a picture, not a page:
//
//   ◉  Running low                       the read, in two words, with its colour
//      Monday · Bloom's guess
//      (up till 3:05) (mood low) (skipped MCAT)        why, as a few soft chips
//   ● ● ● ● ● ● ● ● ● ● ● ● ● ◉         two weeks; tap a day to look at it
//   ┌ sleep ┐ ┌ phone ┐ ┌ songs ┐ ┌ sites ┐            that day in four numbers;
//   │ 5h 55 │ │ 2h 10 │ │  14   │ │ 1h 40 │            tap one for its detail
//   ○ ○ ○ ○ ○                                           your own word for the day
//
// Nothing is shown that has no data, and nothing explains itself in a
// paragraph: setup and the fine print live behind the gear.
const STATE_WORDS = { manic: 'Running high', depressive: 'Running low', mixed: 'High and low at once', apathetic: 'Flat', stable: 'Steady', unclear: 'Mixed signals', unknown: 'No read yet' }
const stateWord = (s) => STATE_WORDS[s] || STATE_WORDS.unknown
// A reason, cut to chip length: the bracketed detail and lead-in words go (the full sentence is the chip's title).
const shortWhy = (t) => String(t).replace(/\s*\([^)]*\)\s*$/, '').replace(/^You logged /, '').replace(/^Played /, '')

function MindCard({ read, days, today, lastNight, usualBed, rules, sessions = [], web = {}, webSource = null, onWebSource, music = {}, songTags = {}, songFeels = [], feelChoices = [], onTagSong, lastfm, musicNote, onSyncMusic, onLastfm, phases = {}, fixes = {}, nights = [], onNightFix, onPhase, onRules, you = null, liftLines = null, onLiftLines, need = null, nextWake = null }) {
  const [open, setOpen_] = useState(() => { try { return localStorage.getItem('bloom_mind_open') === '1' } catch { return false } })
  const setOpen = (v) => { setOpen_(v); try { localStorage.setItem('bloom_mind_open', v ? '1' : '0') } catch {} }
  const [settings, setSettings] = useState(false)
  useEffect(() => {
    const take = () => { if (!pendingMindFocus) return; const f = pendingMindFocus; pendingMindFocus = null; setOpen(true); setSettings(f) }
    take()
    window.addEventListener('bloom-mind-focus', take)
    return () => window.removeEventListener('bloom-mind-focus', take)
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const [pick, setPick] = useState(today)
  const [tile, setTile] = useState(null)   // 'sleep' | 'phone' | 'songs' | 'sites'
  const [moreWhy, setMoreWhy] = useState(false)
  const [details, setDetails] = useState(false)   // the tiles, fixes and settings: one tap away, not in the way
  const strip = days.slice(-14)
  const picked = days.find(d => d.date === pick) || days[days.length - 1] || { date: today, state: 'unknown', why: { up: [], down: [] } }
  const isToday = picked.date === today
  const state = isToday ? read.state : picked.state
  const meta = STATE_META[state] || STATE_META.unknown
  const headMeta = STATE_META[read.state] || STATE_META.unknown
  const why = (isToday ? read.why : [...(picked.why?.up || []), ...(picked.why?.down || [])]).slice(0, 5)
  const mine = phases[picked.date] || null
  // The sleep you woke from on the picked day.
  const nightKey = shiftDay(picked.date, -1)
  const night = isToday ? lastNight : (nights.find(n => n.date === nightKey) || null)
  const phone = daySummary(sessions, picked.date)
  const songs = music[picked.date] || null
  const sites = web[picked.date] || null
  const musicOn = !!(lastfm?.lb || (lastfm?.user && lastfm?.key))
  const tiles = [
    { id: 'sleep', icon: 'glyph:moon', label: 'Sleep', value: night && Number.isFinite(night.sleepMins) ? hm(night.sleepMins) : night?.noSleep ? 'none' : '—', sub: night?.bedMs ? `till ${fmtClock(night.bedMs)}` : 'add times' },
    phone && { id: 'phone', icon: 'glyph:phoneIphone', label: 'Phone', value: hm(phone.mins), sub: phone.apps.find(a => a.app !== 'Phone')?.app || `${phone.opens} opens` },
    songs && { id: 'songs', icon: 'glyph:headphones', label: 'Songs', value: String(songs.count), sub: songs.tracks[0]?.track || '' },
    sites && { id: 'sites', icon: 'glyph:web', label: 'Sites', value: hm(sites.mins), sub: sites.sites[0]?.name || '' },
  ].filter(Boolean)
  const openTile = tiles.some(t => t.id === tile) ? tile : null
  const dayTitle = dayWord(picked.date, today).replace(/^./, c => c.toUpperCase())
  return (
    <section className="mind-card" data-testid="mind-card" data-state={read.state}>
      <button type="button" className="mind-card-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="mind-dot" style={{ background: headMeta.color }} aria-hidden="true" />
        <span className="mind-card-line">{open ? <span className="mind-card-quiet">How you’re running</span> : <b>{readLine(read)}</b>}</span>
        <span className="mind-caret" style={{ transform: open ? 'rotate(180deg)' : 'none' }} aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="mind-body">
          <div className="mind-hero" data-testid="mind-pick">
            <span className="mind-orb" style={{ '--orb': meta.color }} aria-hidden="true" />
            <div className="mind-hero-text">
              <div className="mind-hero-word">{stateWord(state)}</div>
              <div className="mind-hero-sub">{dayTitle} · {picked.confirmed || (isToday && read.confirmed) ? 'your word' : 'Bloom’s guess'}{isToday && read.days > 1 ? ` · ${read.days} days` : ''}</div>
            </div>
          </div>
          {why.length > 0 && (
            <div className="mind-reasons" data-testid="mind-why">
              {(moreWhy ? why : why.slice(0, 2)).map(t => <span key={t} title={t}>{shortWhy(t)}</span>)}
              {!moreWhy && why.length > 2 && <button type="button" className="mind-more" onClick={() => setMoreWhy(true)}>+{why.length - 2}</button>}
            </div>
          )}

          <div className="mind-ribbon" role="group" aria-label="The last two weeks. Tap a day to look at it.">
            {strip.map(d => {
              const m = STATE_META[d.state] || STATE_META.unknown
              const on = d.date === picked.date
              return (
                <button type="button" key={d.date} className={`mind-bead ${on ? 'on' : ''} ${d.confirmed ? 'said' : ''}`} data-testid="mind-day" data-date={d.date}
                  aria-label={`${dayWord(d.date, today)}: ${stateWord(d.state)}`} aria-pressed={on} onClick={() => { setPick(d.date); setTile(null) }}>
                  <i style={{ background: d.state === 'unknown' ? 'transparent' : m.color, borderColor: d.state === 'unknown' ? 'var(--border)' : m.color }} />
                  <span>{new Date(d.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
                </button>
              )
            })}
          </div>

          {details && <div className="mind-tiles" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
            {tiles.map(t => (
              <button type="button" key={t.id} className={`mind-tile ${openTile === t.id ? 'on' : ''}`} data-testid={`tile-${t.id}`} aria-expanded={openTile === t.id} onClick={() => setTile(openTile === t.id ? null : t.id)}>
                <span className="mind-tile-top"><span aria-hidden="true" style={{ display: 'inline-flex' }}><Icon value={t.icon} size={14} /></span>{t.label}</span>
                <span className="mind-tile-val">{t.value}</span>
                <span className="mind-tile-sub">{t.sub}</span>
              </button>
            ))}
          </div>}

          {details && openTile === 'sleep' && (
            <div className="mind-detail">
              <NightFix key={nightKey + (fixes[nightKey]?.at || '')} date={nightKey} night={night} fix={fixes[nightKey] || null} onSave={onNightFix}
                usual={usualBed != null ? fmtOffset(usualBed) : ''} />
            </div>
          )}
          {details && openTile === 'phone' && phone && (
            <div className="mind-detail" data-testid="mind-usage">
              <DayStrip sessions={sessions} dateKey={picked.date} />
              <div className="mind-fine">{phone.opens} open{phone.opens === 1 ? '' : 's'}{phone.videoMins ? ` · ${hm(phone.videoMins)} video` : ''}{phone.nightMins ? ` · ${hm(phone.nightMins)} after midnight` : ''}</div>
              <AppRows apps={phone.apps} max={6} />
            </div>
          )}
          {details && openTile === 'songs' && (
            <div className="mind-detail">
              <Listening day={songs} any connected={musicOn} tags={songTags} onTag={onTagSong} suggestions={suggestTags(music, phases, songTags)} onSetup={() => setSettings('music')} feels={songFeels} choices={feelChoices} />
            </div>
          )}
          {details && openTile === 'sites' && (
            <div className="mind-detail">
              <WebDay day={sites} any source={webSource} onSetup={() => setSettings('web')} />
            </div>
          )}

          <div className="mind-name-ask">{isToday ? 'What would you call today?' : `What would you call ${dayWord(picked.date, today).split(',')[0]}?`}</div>
          <div className="mind-name">
            {STATES.map(s => (
              <button key={s} type="button" className={`mind-name-dot ${mine === s ? 'on' : ''}`} aria-pressed={mine === s} data-testid={`phase-${s}`}
                style={{ '--c': STATE_META[s].color }} onClick={() => onPhase(s, picked.date)}>
                <i /><span>{STATE_META[s].short}</span>
              </button>
            ))}
          </div>

          <div className="mind-foot">
            <button type="button" className="mind-ghost" data-testid="mind-details" aria-expanded={details} onClick={() => setDetails(v => !v)}>{details ? 'Less' : 'Details'}</button>
            {details && (!musicOn || !webSource) && <button type="button" className="mind-ghost" data-testid="music-connect" onClick={() => { setSettings(!musicOn ? 'music' : 'web') }}>＋ Connect {[!musicOn && 'music', !webSource && 'websites'].filter(Boolean).join(' · ')}</button>}
            {<button type="button" className="mind-ghost icon" data-testid="mind-settings" aria-label={settings ? 'Hide settings' : 'Settings'} aria-expanded={settings} onClick={() => setSettings(v => !v)}><InlineIcon id="settings" /> Settings</button>}
          </div>
          {settings && <MindSettings focus={settings} rules={rules} onRules={onRules} need={need} nextWake={nextWake} you={you} liftLines={liftLines} onLiftLines={onLiftLines} lastfm={lastfm} musicNote={musicNote} onSyncMusic={onSyncMusic} onLastfm={onLastfm} webSource={webSource} onWebSource={onWebSource} />}
        </div>
      )}
    </section>
  )
}

// A setting reads as one short line. Anything longer waits behind a small "?"
// that opens it in place, so the panel stays easy to scan.
function Toggle({ on, onChange, more, extra, children }) {
  const [why, setWhy] = useState(false)
  return (
    <div className="ms-row">
      <div className="ms-line">
        <button type="button" className={`mind-toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
          <span className="mind-toggle-box">{on ? '✓' : ''}</span><span>{children}</span>
        </button>
        {extra}
        {more && <button type="button" className="ms-why" aria-expanded={why} aria-label="What this does" onClick={() => setWhy(v => !v)}>?</button>}
      </div>
      {more && why && <p className="ms-more">{more}</p>}
    </div>
  )
}
// One group of settings: a title and a one-line status; tap to open it.
function Section({ id, open, onOpen, title, summary, testid, children }) {
  const isOpen = open === id
  return (
    <div className={`ms-sec ${isOpen ? 'open' : ''}`}>
      <button type="button" className="ms-head" aria-expanded={isOpen} data-testid={testid} onClick={() => onOpen(isOpen ? null : id)}>
        <span className="ms-title">{title}</span>
        <span className="ms-sum">{summary}</span>
        <span className="ms-chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
      </button>
      {isOpen && <div className="ms-body">{children}</div>}
    </div>
  )
}
// The goodnight line, in words you chose. Bloom can't talk to ChatGPT itself,
// so this is the bridge: copy the question, ask it there, paste its whole
// reply back. Only the lines under its [kind] headings are kept.
function LiftWords({ you, liftLines, onLiftLines }) {
  const [reply, setReply] = useState('')
  const [note, setNote] = useState('')
  const have = liftLineCount(liftLines)
  const copy = async () => {
    const text = liftPrompt(liftLines, you)
    try { await navigator.clipboard.writeText(text); setNote('Copied. Paste it into ChatGPT.') }
    catch { setReply(text); setNote('Couldn’t copy by itself. The question is in the box: select it all and copy.') }
  }
  const save = () => {
    const got = parseLiftReply(reply), n = liftLineCount(got)
    if (!n) { setNote('No lines found. The reply needs headings like [someDone] with the messages under them.'); return }
    onLiftLines({ ...normalizeLiftLines(liftLines), ...got })
    setReply(''); setNote(`Saved ${n} line${n === 1 ? '' : 's'} for ${Object.keys(got).length} kind${Object.keys(got).length === 1 ? '' : 's'} of day.`)
  }
  return (
    <div className="ms-row" data-testid="lift-words">
      <div className="mind-ask" style={{ margin: '12px 0 6px' }}>Goodnight wording <span>{have ? `${have} of your own lines in use` : 'Bloom’s own lines in use'}</span></div>
      <p className="ms-more" style={{ marginTop: 0 }}>Ask ChatGPT what it thinks of the lines and have it write new ones: copy the question, ask it, then paste its whole reply here.</p>
      <div className="mind-links left">
        <button type="button" className="mind-link" data-testid="lift-copy" onClick={copy}>Copy the question</button>
        <a className="mind-link" href="https://chatgpt.com/" target="_blank" rel="noreferrer">Open ChatGPT</a>
        {have > 0 && <button type="button" className="mind-link" data-testid="lift-reset" onClick={() => { onLiftLines({}); setNote('Back to Bloom’s own lines.') }}>Use Bloom’s own</button>}
      </div>
      <label className="mind-field wide">
        <span>ChatGPT’s reply</span>
        <textarea rows={4} value={reply} data-testid="lift-reply" onChange={e => setReply(e.target.value)} placeholder="Paste the whole reply" />
      </label>
      <button type="button" className="rail-log" data-testid="lift-save" disabled={!reply.trim()} onClick={save}>Use these lines</button>
      {note && <p className="ms-more" data-testid="lift-note">{note}</p>}
    </div>
  )
}
// Setting the iPhone alarm. A web app can't, so Bloom hands the wake time to a
// Shortcut the phone runs (it uses Clock's Create Alarm). See ALARM.md.
function AlarmSettings({ rules, onRules, nextWake }) {
  const day = nextWake ? new Date(nextWake.at).toLocaleDateString('en-US', { weekday: 'long' }) : ''
  const from = !nextWake ? '' : nextWake.from === 'typed' ? ', your up-by time'
    : nextWake.from === 'first' ? `, ${rules.readyMins} min before ${nextWake.title || 'your first thing'}` : `, ${nextWake.title}`
  return (<>
    <label className="mind-field">
      <span>Alarm Shortcut</span>
      <input type="text" value={rules.alarmShortcut} placeholder="Bloom Alarm" maxLength={60} autoCapitalize="off" autoCorrect="off" spellCheck={false} data-testid="ms-alarm" onChange={e => onRules({ alarmShortcut: e.target.value })} />
    </label>
    <label className="mind-field">
      <span>Minutes to get ready</span>
      <input type="number" min="0" max="180" value={rules.readyMins} data-testid="ms-ready" onChange={e => onRules({ readyMins: Math.max(0, Math.min(180, Number(e.target.value) || 0)) })} />
    </label>
    <p className="mind-note" data-testid="ms-alarm-next">{nextWake ? `Next wake time: ${nextWake.label} ${day}${from}.` : 'No wake time yet: nothing is on the morning’s schedule and no up-by time is set.'}</p>
    <p className="mind-note">Bloom can’t set your phone’s alarm itself. A Shortcut with the name typed here can: Bloom opens it with the wake time when you tap Done at goodnight, or when you tap Set alarm now. With no wake-up on the schedule, the wake time is the morning’s first thing minus the minutes to get ready, or your up-by time if that is earlier.</p>
    {rules.alarmShortcut && nextWake && (
      <div className="mind-links left"><button type="button" className="mind-link" data-testid="ms-alarm-now" onClick={() => { try { window.location.href = shortcutRunLink(rules.alarmShortcut, nextWake.label) } catch {} }}>Set alarm now ({nextWake.label})</button></div>
    )}
  </>)
}

function MindSettings({ rules, onRules, need = null, nextWake = null, you = null, liftLines = null, onLiftLines, lastfm, musicNote, onSyncMusic, onLastfm, webSource, onWebSource, focus = null }) {
  const [open, setOpen] = useState(typeof focus === 'string' ? focus : null)
  const panel = useRef(null)
  useEffect(() => {
    if (typeof focus !== 'string') return
    setOpen(focus)
    const t = setTimeout(() => panel.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 120)
    return () => clearTimeout(t)
  }, [focus])
  const [words, setWords] = useState(rules.studyWords.join(', '))
  const asks = ['askCheckins', 'askMissed', 'askBody', 'askApps', 'care'].filter(k => rules[k]).length
  const webSum = webStatus(webSource).word
  const musicSum = lastfm?.lb ? `ListenBrainz · ${lastfm.lb}` : 'Not connected'
  const go = (id) => setOpen(id)
  return (
    <div className="mind-settings" data-testid="mind-settings-panel" ref={panel}>
      <Section id="ask" open={open} onOpen={go} testid="ms-ask" title="Check-ins" summary={`${asks} on`}>
        <Toggle on={rules.askCheckins} onChange={v => onRules({ askCheckins: v })}
          more="Only when Bloom has gone three days without hearing how you are.">Mood check-ins</Toggle>
        <Toggle on={rules.askMissed} onChange={v => onRules({ askMissed: v })}>After a plan left empty</Toggle>
        <Toggle on={rules.askBody} onChange={v => onRules({ askBody: v })}
          more="Asks how your body feels after a low mood, or when the day shows a rough pattern: a late night, hours of video, plans you didn’t get to. One of those by itself isn’t a reason. And while a physical condition is still going, the blob asks how strong it is, every couple of hours or longer.">Body checks</Toggle>
        <Toggle on={rules.care} onChange={v => onRules({ care: v })}
          more="“Have you eaten?” when you log hungry, or when no meal is recorded by the afternoon or evening; an easier day after a rough stretch, with plans you can move to the inbox; and Last 7 days. At most twice a day, 8 AM to 10 PM, never after goodnight.">Look after me</Toggle>
        <Toggle on={rules.askApps} onChange={v => onRules({ askApps: v })}
          more="After 15 minutes or more in an app that could be for anything, like Claude, Bloom asks what it was for and logs the time under that name. Not for videos or scrolling, and not once it knows what you use an app for.">Name long app sessions</Toggle>
      </Section>

      <Section id="night" open={open} onOpen={go} testid="ms-night" title="Sleep & evenings" summary={`${rules.sleepNeedHours}h sleep · goodnight ${!rules.goodnight ? 'off' : rules.wakeTime ? `up by ${fmtOffset(clockOffsetMins(rules.wakeTime))}` : 'from your schedule'}`}>
        <label className="mind-field">
          <span>Up by, when nothing is scheduled</span>
          <TimeField className="mind-time" value={rules.wakeTime} data-testid="ms-wake" onChange={v => onRules({ wakeTime: v })} style={{ width: 120, margin: 0 }} />
        </label>
        <p className="mind-note">Goodnight is ready when tonight’s sleep starts on your schedule, or eight and a half hours before tomorrow’s wake time. The time here is for mornings with nothing scheduled, or when you’re up before your first thing. What’s in goodnight, and turning it off, is in Settings → Morning & night.</p>
        <label className="mind-field">
          <span>A night counts as late past</span>
          <TimeField className="mind-time" value={rules.lateAfter} onChange={v => v && onRules({ lateAfter: v })} style={{ width: 120, margin: 0 }} />
        </label>
        <label className="mind-field">
          <span>Shortcut to run after Done</span>
          <input type="text" value={rules.sleepShortcut} placeholder="Bloom Sleep" maxLength={60} autoCapitalize="off" autoCorrect="off" spellCheck={false} data-testid="ms-shortcut" onChange={e => onRules({ sleepShortcut: e.target.value })} />
        </label>
        <p className="mind-note" data-testid="ms-shortcut-note">Bloom can’t lock your phone. If you type the exact name of a Shortcut here, Done opens it in the Shortcuts app, and the Shortcut does what you built it to do. Leave blank for none.</p>
        <AlarmSettings rules={rules} onRules={onRules} nextWake={nextWake} />
        {onLiftLines && <LiftWords you={you} liftLines={liftLines} onLiftLines={onLiftLines} />}
        <label className="mind-field">
          <span>Sleep I need (hours)</span>
          <input type="number" min="4" max="12" value={rules.sleepNeedHours} onChange={e => onRules({ sleepNeedHours: Number(e.target.value) || 8 })} />
        </label>
        <p className="mind-note" data-testid="ms-need">{need?.fallback === false ? `Bloom goes by ${careHm(need.mins)}: what came before your better days in the last 4 weeks.` : 'Bloom goes by this until your better days clearly follow longer nights.'} Say goodnight too late for that much, and it starts your morning later, as far as there’s room before Work or anything else on, and never past the time below. If that still leaves less than 5 hours, it goes as late as your first fixed task allows, and the rest of the day moves with it. A morning you move yourself stays where you put it.</p>
        <label className="mind-field">
          <span>Up by, after a late night</span>
          <TimeField className="mind-time" value={rules.latestWake} data-testid="ms-latest" onChange={v => v && onRules({ latestWake: v })} style={{ width: 120, margin: 0 }} />
        </label>
      </Section>

      <Section id="places" open={open} onOpen={go} testid="ms-places" title="Places & study" summary={rules.logPlaces ? 'Logging places' : 'Places off'}>
        <Toggle on={rules.logPlaces} onChange={v => onRules({ logPlaces: v })}
          more="Time at places like a gym or a restaurant goes in as an activity.">Log time at places</Toggle>
        <label className="mind-field wide">
          <span>Study words <i className="ms-hint">a task with one of these counts as study</i></span>
          <input type="text" value={words} onChange={e => setWords(e.target.value)}
            onBlur={() => onRules({ studyWords: words.split(',').map(w => w.trim()).filter(Boolean) })} />
        </label>
      </Section>

      <Section id="web" open={open} onOpen={go} title="Websites" summary={webSum} testid="web-head">
        <WebConnect onChange={onWebSource} />
      </Section>

      <Section id="music" open={open} onOpen={go} title="Music" summary={musicSum} testid="music-head">
        <MusicConnect lb={lastfm?.lb || ''} note={musicNote} onSave={(lb) => onLastfm({ lb })} onSync={onSyncMusic} />
      </Section>
    </div>
  )
}
