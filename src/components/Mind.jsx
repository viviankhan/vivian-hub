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
//       <MorningPrompt>/<MorningSession>  you're up — ten minutes with the mantra
//       <LateNightSheet>                  you were up very late — what kept you up?
//       <FeelingSheet>                    you missed something / got in late — how do you feel?
//       <MindCard>                        Bloom's read (manic · depressive · mixed · stable), with its reasons
//
// One question at a time, each asked once, every one skippable. An answer
// with a mood is also a check-in, so it lands on the rail and in the charts
// with what it was about.
// ─────────────────────────────────────────────────────────────
import { CARE_ITEMS, careItem, eveningOf, nextCareAsk, nextCareReminder, careNight, careMemory } from '../lib/careRoutine.js'
import { nextQuote, daySignals } from '../lib/blobSays.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MoodCloud } from '../lib/critters.jsx'
import GoodnightStrip from './GoodnightStrip.jsx'
import MoodPick from './MoodPick.jsx'
import { nudgeFor, sleepPlan, bodyAskFor, appAskFor } from '../lib/mind.js'
import { setSleepPlan } from '../lib/storage.js'
import MorningSession, { MorningPrompt } from './MorningSession.jsx'
import { getWellnessMind, setWellnessMind } from '../lib/storage.js'
import { getVisits as presenceVisits, PRESENCE_EVENT } from '../lib/presence.js'
import { atPlace } from '../lib/locationCheck.js'
import { dayPath } from '../lib/dayPath.js'
import { spotName, PLACE_NAMES_EVENT } from '../lib/placeNames.js'
import { kindOfStop } from '../lib/placeLog.js'
import { activityLogs } from '../lib/placeKinds.js'
import { tripMode, modeMeta, RIDE_EVENT } from '../lib/ride.js'
import { appSessions, usageByDay, usualMins, daySummary, isVideoApp } from '../lib/usage.js'
import { DayStrip, AppRows } from './ScreenDay.jsx'
import { webByDay, deviceLabel } from '../lib/web.js'
import { webSyncAvailable, getWebSource, saveWebSource, fetchWebVisits, webStatus, saveNightWindow, retryNightWindow, answerNight as saveNightAnswer, sendNightAnswer } from '../lib/webSync.js'
import { nightWindow } from '../lib/nightWatch.js'
import { careLengths, tonightLeft, BEDTIME_CARE, CARE_TODO, CARE_MINS, listWords, minsWords } from '../lib/tonight.js'
import { WebConnect, MusicConnect } from './Connections.jsx'
import { SONG_STATES, fetchRecent, mergePlays, musicByDay, songSigns, suggestTags, fetchListens } from '../lib/music.js'
import { DEFAULT_EFFECTS, effectOnDay, emotionMeta, selectableEmotions, startEpisode, isActive } from '../lib/wellness.js'
import {
  buildMarks, findNight, recentNights, isLateNight, lateStreak, usualBedOffset, fixedNight, withNightFixes,
  justWoke, dayKeyOf, shiftDay, atHour, fmtClock, fmtOffset, srcWord, clockOffsetMins,
} from '../lib/sleep.js'
import { normalizeMind, pruneMind, missedTasks, isStudy, lateArrivals, nextPrompt, promptAbout } from '../lib/mind.js'
import { goodnightDue, upcomingGoodnights, sleepClock, sleepAskMs, scheduledSleep, dayRecap, dayState, namedDone, normalizeBadge, liftPrompt, parseLiftReply, liftLineCount, normalizeLiftLines } from '../lib/goodnight.js'
import { setExtraReminders } from '../lib/notifications.js'
import { mornings as morningHabits, bedPlan, overlaps } from '../lib/bedPlan.js'
import { confidentGlyph } from '../lib/glyphs.jsx'
import DayCoin, { askTilt, needsTiltPermission } from './DayCoin.jsx'
import { Icon } from './IconPicker.jsx'
import { scoreDay, currentRead, readLine, median, STATES, STATE_META, NIGHT_REASONS, RESTED } from '../lib/phase.js'

const MUSIC_CACHE = 'bloom_music_cache', MUSIC_KEEP_DAYS = 30
const HISTORY_DAYS = 28
const SNOOZE_MS = 2 * 3600000
const hm = (mins) => (mins < 60 ? `${mins}m` : mins % 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${Math.floor(mins / 60)}h`)
const dayName = (key, today) => {
  if (key === today) return 'today'
  if (key === shiftDay(today, -1)) return 'yesterday'
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long' })
}

export function useMindWatch({
  ready, now, blocked = false,
  scheduledOn, planVer = null, placeStops = [], placeEvents = [],
  checkins = [], persistCheckins, effects = null, episodes = [], log = [],
  emotionPrefs = null, timeLogs = [], addTimeLog, markDone, persistEpisodes = null, addTask = null, openUntimedOn = null, logCare = null, unlogCare = null, openDay = null, putOff = null, medsDone = null,
}) {
  // ── The synced blob ──────────────────────────────────────────
  const [mind, setMind_] = useState(null)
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
      setWellnessMind(next).catch(() => {})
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
  const [plays, setPlays] = useState(() => { try { return mergePlays(JSON.parse(localStorage.getItem(MUSIC_CACHE) || '[]'), []) } catch { return [] } })
  const [musicNote, setMusicNote] = useState('')
  const lastfmUser = mind?.lastfm?.user || '', lastfmKey = mind?.lastfm?.key || ''
  // ListenBrainz needs only a username, and is used when one is set.
  const lbUser = mind?.listenbrainz?.user || ''
  const musicReady = !!lbUser || (!!lastfmUser && !!lastfmKey)
  const syncing = useRef(false)
  const syncMusic = useCallback(async () => {
    if (!musicReady || syncing.current) return
    syncing.current = true
    try {
      const keepFrom = Date.now() - MUSIC_KEEP_DAYS * 86400000
      const have = mergePlays(playsRef.current, [], { since: keepFrom })
      // From an hour before the newest one held, so nothing at the join is missed.
      // Plays kept from before covers were read have none: fetch the lot once more.
      const from = have.length && !(lbUser && have.some(p => p.cover === undefined)) ? have[have.length - 1].at - 3600000 : keepFrom
      const got = lbUser ? await fetchListens({ user: lbUser, from }) : await fetchRecent({ user: lastfmUser, key: lastfmKey, from })
      const next = mergePlays(have, got.plays, { since: keepFrom })
      setPlays(next)
      try { localStorage.setItem(MUSIC_CACHE, JSON.stringify(next)) } catch {}
      setMusicNote(got.error ? got.error : `Up to date · ${next.length} plays in the last ${MUSIC_KEEP_DAYS} days${got.now ? ` · now: ${got.now.artist} — ${got.now.track}` : ''}`)
    } finally { syncing.current = false }
  }, [lastfmUser, lastfmKey, lbUser, musicReady])
  const playsRef = useRef(plays)
  playsRef.current = plays
  useEffect(() => {
    if (!musicReady) return
    syncMusic()
    const id = setInterval(syncMusic, 20 * 60000)
    const onVis = () => { if (document.visibilityState === 'visible') syncMusic() }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis) }
  }, [musicReady, syncMusic])
  const music = useMemo(() => musicByDay(plays), [plays])
  // Websites and services, from the DNS log the server reads (lib/web.js).
  const [webRows, setWebRows] = useState([])
  const [webSource, setWebSource] = useState(null)
  const loadWeb = useCallback(async () => {
    if (!webSyncAvailable) return
    const src = await getWebSource()
    setWebSource(src)
    if (src) setWebRows(await fetchWebVisits(HISTORY_DAYS))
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
      .filter(t => t.endMs > mind.since)
  }, [recentTasks, now, mind, rules])
  const lates = useMemo(() => {
    if (!mind) return []
    return lateArrivals(recentTasks.filter(t => t.place), placeStops, { now, graceMins: rules.lateGraceMins, near: atPlace })
      .filter(t => t.startMs > mind.since)
  }, [recentTasks, placeStops, now, mind, rules])

  // The late night worth asking about: last night, once you're up again.
  const askNight = useMemo(() => {
    if (!mind || !lastNight || !isLateNight(lastNight, rules.lateAfter)) return null
    const upAt = lastNight.noSleep ? atHour(lastNight.date, 30) : lastNight.wakeMs
    if (!Number.isFinite(upAt) || now < upAt || upAt < mind.since) return null
    return { ...lastNight, streak: lateStreak(nights, rules.lateAfter) }
  }, [mind, lastNight, nights, rules, now])

  const [snoozedUntil, setSnoozedUntil] = useState(0)
  const prompt = useMemo(() => {
    if (!mind) return null
    return nextPrompt({ night: askNight, lates, misses, answered: mind.answered, snoozedUntil, now, rules })
  }, [mind, askNight, lates, misses, snoozedUntil, now, rules])

  const markAnswered = useCallback((keys) => saveMind(m => ({ ...m, answered: { ...m.answered, ...Object.fromEntries(keys.map(k => [k, Date.now()])) } })), [saveMind])
  const logFeeling = useCallback((p, { mood, moodFine, health, emotions = [], note = '' }) => {
    if (mood == null || !persistCheckins) return
    const at = new Date()
    persistCheckins([...(checkins || []), {
      id: 'ci-' + at.getTime().toString(36), date: p.date || dayKeyOf(at.getTime()), mood, ...(moodFine != null && moodFine !== mood ? { moodFine } : {}), ...(health != null ? { health } : {}), energy: 3,
      emotions, note: String(note || '').trim(), photos: [], ts: at.toISOString(), via: p.kind, about: promptAbout(p),
    }])
  }, [checkins, persistCheckins])
  const answerFeeling = useCallback((p, value) => { logFeeling(p, value); markAnswered(p.keys) }, [logFeeling, markAnswered])
  const answerNight = useCallback((p, { reasons, rested, mood, moodFine, health, emotions, note, mine = [] }) => {
    saveMind(m => ({
      ...m,
      nights: { ...m.nights, [p.night.date]: { reasons: reasons || [], rested: rested || '', at: Date.now() } },
      // Reasons you wrote yourself are offered next time alongside Bloom's.
      myReasons: [...new Set([...mine, ...(m.myReasons || [])])].slice(0, 12),
      answered: { ...m.answered, [p.key]: Date.now() },
    }))
    logFeeling(p, { mood, moodFine, health, emotions, note })
  }, [saveMind, logFeeling])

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
      const tasks = scheduledOn(key).filter(x => !x.block)
      const over = tasks.filter(x => (x.endMs ?? x.startMs) < t)
      const missed = over.filter(x => !x.done)
      out[key] = { scheduled: over.length, missed: missed.length, missedStudy: missed.filter(x => isStudy(x, rules.studyWords)).map(x => x.title) }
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
      if (addTask) {
        const d = new Date(a.start), hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        const icon = { 'Bus ride': 'glyph:bus', 'Car ride': 'glyph:car', 'Walk': 'glyph:walk' }[a.title]
        addTask({ id: 'c-' + a.id, text: a.title, date: a.date, time: hhmm, durationMins: Math.max(5, a.mins), cat: '', done: true, description: 'From your check-ins', ...(icon ? { icon } : {}), createdAt: new Date().toISOString() })
      }
      // The time log keeps it too: Insights counts it from there, and the
      // check-in Bloom asks for after an activity reads it from there.
      addTimeLog({ id: a.id, date: a.date, mins: a.mins, cat: '', title: a.title, via: 'place' })
    }
    saveMind(m => ({ ...m, placeLogged: { ...m.placeLogged, ...Object.fromEntries(fresh.map(a => [a.id, Date.now()])) } }))
  }, [mind, rules.logPlaces, placeStops, timeLogs, today, now, namesVer, addTimeLog, addTask, saveMind])

  // ── Before bed ───────────────────────────────────────────────
  // Opened by the hour-before notification (?bed=DATE), or from the rail.
  const [bedOpen, setBedOpen] = useState(() => { try { return new URLSearchParams(window.location.search).get('bed') || null } catch { return null } })
  useEffect(() => {
    const onMsg = (e) => {
      if (e.data?.type !== 'notification-click') return
      const m = /[?&]bed=(\d{4}-\d{2}-\d{2})/.exec(String(e.data.url || ''))
      if (m) setBedOpen(m[1])
    }
    try { navigator.serviceWorker?.addEventListener('message', onMsg) } catch {}
    return () => { try { navigator.serviceWorker?.removeEventListener('message', onMsg) } catch {} }
  }, [])

  // ── After bedtime ────────────────────────────────────────────
  // "Hey, get off Claude. Can it wait for tomorrow?" comes from the server,
  // when the DNS log shows an app in use after bedtime (lib/nightWatch.js).
  // Tapping it opens this (?night=Claude).
  // ?night=Claude&end=1 is the reminder at the end of a plan ("until 11:33 PM").
  const [watchApp, setWatchApp] = useState(() => { try { return new URLSearchParams(window.location.search).get('night') || null } catch { return null } })
  const [watchEnd, setWatchEnd] = useState(() => { try { return new URLSearchParams(window.location.search).get('end') === '1' } catch { return false } })
  useEffect(() => {
    const onMsg = (e) => {
      if (e.data?.type !== 'notification-click') return
      const url = String(e.data.url || '')
      const m = /[?&]night=([^&#]+)/.exec(url)
      if (m) { try { setWatchApp(decodeURIComponent(m[1])) } catch { setWatchApp(m[1]) } setWatchEnd(/[?&]end=1/.test(url)) }
    }
    try { navigator.serviceWorker?.addEventListener('message', onMsg) } catch {}
    return () => { try { navigator.serviceWorker?.removeEventListener('message', onMsg) } catch {} }
  }, [])

  // ── The morning ──────────────────────────────────────────────
  const [forced, setForced] = useState(() => { try { return new URLSearchParams(window.location.search).has('morning') } catch { return false } })
  useEffect(() => {
    const onMsg = (e) => { if (e.data?.type === 'notification-click' && String(e.data.url || '').includes('morning=1')) setForced(true) }
    try { navigator.serviceWorker?.addEventListener('message', onMsg) } catch {}
    return () => { try { navigator.serviceWorker?.removeEventListener('message', onMsg) } catch {} }
  }, [])
  const [session, setSession] = useState(false)
  const woke = useMemo(() => justWoke(marks, now), [marks, now])
  const morningDue = !!mind && !session && (forced || (rules.morning && !mind.mornings[today] && !!woke && woke.wokeMs >= mind.since))
  const beginMorning = useCallback(() => {
    saveMind(m => ({ ...m, mornings: { ...m.mornings, [today]: { at: Date.now(), done: false } } }))
    setForced(false); setSession(true)
  }, [saveMind, today])
  const skipMorning = useCallback(() => {
    saveMind(m => ({ ...m, mornings: { ...m.mornings, [today]: { at: Date.now(), done: false, skipped: true } } }))
    setForced(false)
  }, [saveMind, today])
  const doneMorning = useCallback(() => saveMind(m => ({ ...m, mornings: { ...m.mornings, [today]: { at: Date.now(), done: true } } })), [saveMind, today])

  const options = useMemo(() => selectableEmotions(), [emotionPrefs])

  // A check-in Bloom asks for (lib/mind.js nudgeFor), or one a notification opened.
  const [askedIn, setAskedIn] = useState(() => { try { return new URLSearchParams(window.location.search).has('checkin') } catch { return false } })
  useEffect(() => {
    const onMsg = (e) => { if (e.data?.type === 'notification-click' && String(e.data.url || '').includes('checkin=1')) setAskedIn(true) }
    try { navigator.serviceWorker?.addEventListener('message', onMsg) } catch {}
    return () => { try { navigator.serviceWorker?.removeEventListener('message', onMsg) } catch {} }
  }, [])
  // When you'd need to be asleep for the coming morning's first thing. Kept
  // on the server too, so the phone can be told while Bloom is closed.
  const plan = useMemo(() => {
    const scheduledOn = scheduledRef.current
    if (!scheduledOn || !ready) return null
    const date = new Date(now).getHours() >= 12 ? shiftDay(today, 1) : today
    return sleepPlan({ tasks: scheduledOn(date).filter(t => !t.block), date, needHours: rules.sleepNeedHours })
  }, [planVer, ready, today, rules.sleepNeedHours, Math.floor(now / 3600000)])   // eslint-disable-line react-hooks/exhaustive-deps
  const planKey = plan ? `${plan.date}|${plan.firstStart}|${plan.bedBy}|${plan.title}` : ''
  useEffect(() => { if (ready && mind) setSleepPlan(plan).catch(() => {}) }, [planKey, ready, !!mind])   // eslint-disable-line react-hooks/exhaustive-deps
  const nudge = useMemo(() => {
    if (!mind || snoozedUntil > now) return null
    if (askedIn) return { kind: 'nudge', key: `nudge:${today}:push`, keys: [`nudge:${today}:push`], reason: '' }
    // Not in the first hour Bloom has been watching: it has nothing to go on yet.
    if (now - (mind.since || now) < 3600000) return null
    const acts = (timeLogs || []).filter(t => t.via === 'place' && t.date === today && t.createdAt).map(t => ({ title: t.title, endMs: Date.parse(t.createdAt) })).filter(a => Number.isFinite(a.endMs)).sort((a, b) => b.endMs - a.endMs)
    return nudgeFor({ today, now, checkins, phone: daySummary(sessions, today), activity: acts[0] || null, plan, answered: mind.answered, rules })
  }, [mind, askedIn, snoozedUntil, now, today, checkins, sessions, timeLogs, rules, plan])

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
    return appAskFor({ today, now, sessions, answered: mind.answered, rules })
  }, [mind, snoozedUntil, now, today, sessions, rules, addTimeLog])

  // ── Goodnight (lib/goodnight.js) ─────────────────────────────
  // Eight and a half hours before the time you wake, the blob on Today thinks "Zzz".
  // Nothing opens by itself. Tapping it starts the evening: any question Bloom
  // still has waiting, one check-in, the day said back, then goodnight and the
  // day's coin. `nightOpen` holds the day while its goodnight is on screen, so
  // saving the coin (which marks the night as said) doesn't take the screen
  // away mid-fade. `nightBegun` is the day whose "Zzz" was tapped, and
  // `nightAsk` is true until the check-in has been answered or skipped.
  const [nightOpen, setNightOpen] = useState(null)
  const [nightBegun, setNightBegun] = useState(null)
  const [nightAsk, setNightAsk] = useState(false)
  // `nightCare` is true until the night routine list has been saved or skipped.
  const [nightCare, setNightCare] = useState(false)

  // ── The night routine (lib/careRoutine.js) ───────────────────
  // One question at a time, when you usually do each thing, learned from your
  // answers; and the whole list once more when you start goodnight.
  const careDate = eveningOf(now)
  const [careSnooze, setCareSnooze] = useState({})
  const careItems = rules.care ? rules.careItems : []
  const careAsk = useMemo(() => (mind && careItems.length ? nextCareAsk({ date: careDate, now, items: careItems, care: mind.care, asks: mind.careAsks, snoozed: careSnooze }) : null),
    [mind?.care, mind?.careAsks, careDate, now, careItems.join(), careSnooze])   // eslint-disable-line react-hooks/exhaustive-deps
  // said: 'yes' | 'later' | 'no'
  const answerCare = useCallback((date, id, said, askedAt = Date.now()) => {
    const at = Date.now()
    if (said === 'later') setCareSnooze(s => ({ ...s, [id]: at + 45 * 60000 }))
    let via = null
    if (said === 'yes' && logCare) { try { via = logCare(date, careItem(id), at) || null } catch {} }
    saveMind(m => ({
      ...m,
      care: said === 'later' ? m.care : { ...(m.care || {}), [date]: { ...((m.care || {})[date] || {}), [id]: { done: said === 'yes', at, ...(via ? { via } : {}) } } },
      careAsks: { ...(m.careAsks || {}), [date]: { ...((m.careAsks || {})[date] || {}), [id]: [...(((m.careAsks || {})[date] || {})[id] || []), { at: askedAt, said }] } },
    }))
  }, [saveMind, logCare])
  // The list from goodnight: { id: true | false } for the ones you marked.
  const saveCareNight = useCallback((date, marks) => saveMind(m => {
    const at = Date.now(), night = { ...((m.care || {})[date] || {}) }
    for (const [id, done] of Object.entries(marks)) {
      if (done == null) continue
      const was = night[id] || {}
      let via = was.via || null
      // Ticked now: log it. Unticked after a yes: undo only what that yes added or ticked.
      if (done && !was.done && logCare) { try { via = logCare(date, careItem(id), at) || null } catch {} }
      if (!done && was.done && via) { try { unlogCare?.(via) } catch {} ; via = null }
      night[id] = { done: !!done, at: was.done === !!done ? was.at : at, ...(via ? { via } : {}) }
    }
    return { ...m, care: { ...(m.care || {}), [date]: night } }
  }), [saveMind, logCare, unlogCare])
  const careQueueKey = `${careItems.join()}|${careDate}|${JSON.stringify(mind?.care?.[careDate] || {})}|${JSON.stringify(mind?.careAsks?.[careDate] || {})}`
  useEffect(() => {
    if (!mind) return
    // One reminder at most, and only if you turned them on; what it is about stays in the app.
    const next = rules.careNotify ? nextCareReminder({ date: careDate, now: Date.now(), items: careItems, care: mind.care, asks: mind.careAsks }) : null
    setExtraReminders('care', next ? [{ id: `care:${careDate}:${next.id}`, at: next.at, name: 'Night routine', body: 'Open Bloom to check in.', url: import.meta.env.BASE_URL || '/' }] : [])
  }, [!!mind, careQueueKey, rules.careNotify])   // eslint-disable-line react-hooks/exhaustive-deps
  const openUntimedRef = useRef(openUntimedOn)
  openUntimedRef.current = openUntimedOn
  const [nightForced, setNightForced] = useState(false)
  const badges = mind?.badges
  const nightSeen = useCallback((date) => !!(mind?.badges || {})[date] || `goodnight:${date}` in (mind?.answered || {}), [mind?.badges, mind?.answered])
  // When to ask on the night that ends `date`, read from the schedule (lib/goodnight.js sleepAskMs).
  // How long you take to get out the door, and to get somewhere, from your
  // own mornings (lib/bedPlan.js).
  const habits = useMemo(() => morningHabits({ nights, stops: placeStops }), [nights, placeStops])
  // Tonight's plan: why bedtime is when it is, and what overlaps tomorrow.
  const planFor = useCallback((date) => {
    const scheduledOn = scheduledRef.current, next = shiftDay(date, 1)
    const morning = scheduledOn && ready ? scheduledOn(next) : []
    const plan = bedPlan({ date, morning, mornings: habits, wake: rules.wakeTime })
    // What overlaps tomorrow is shown with or without a bedtime, and a sleep
    // period on tonight's schedule is shown next to the worked-out bedtime.
    const ov = overlaps(morning)
    const scheduled = scheduledSleep({ date, tonight: scheduledOn && ready ? scheduledOn(date) : [], morning })
    if (!plan && !ov.length && !scheduled) return null
    return { first: null, steps: [], unknown: [], conflict: null, bedMs: null, ...(plan || {}), date, overlaps: ov, scheduled }
  }, [planVer, ready, rules.wakeTime, habits])   // eslint-disable-line react-hooks/exhaustive-deps
  const askAt = useCallback((date) => {
    const scheduledOn = scheduledRef.current, next = shiftDay(date, 1)
    const rows = (d) => (scheduledOn && ready ? scheduledOn(d) : [])
    const base = sleepAskMs({ date, tonight: rows(date), morning: rows(next), wake: rules.wakeTime })
    // A sleep period on the schedule is the answer. Otherwise the plan, which
    // also counts getting ready and getting there, when it is earlier.
    const plan = planFor(date)
    if (plan?.scheduled || !Number.isFinite(plan?.bedMs)) return base
    return base == null || plan.bedMs < base ? plan.bedMs : base
  }, [planVer, ready, rules.wakeTime, planFor])   // eslint-disable-line react-hooks/exhaustive-deps
  const nightDue = useMemo(() => (mind && rules.goodnight ? goodnightDue({ now, askAt, seen: nightSeen }) : null), [mind, rules.goodnight, askAt, now, nightSeen])
  // Asked for from settings: the day that is ending (before 5 AM that is still yesterday).
  const nightDate = nightOpen || nightBegun || nightDue?.date || (nightForced ? (new Date(now).getHours() < 5 ? shiftDay(today, -1) : today) : null)
  const recap = useMemo(() => {
    if (!nightDate || !mind) return null
    const scheduledOn = scheduledRef.current
    return dayRecap({
      date: nightDate,
      tasks: scheduledOn ? scheduledOn(nightDate).filter(t => !t.block) : [],
      checkins,
      activities: (timeLogs || []).filter(t => t.via === 'place' && t.date === nightDate).map(t => t.title),
      loggedDone: (log || []).filter(e => (e.date || (e.ts ? String(e.ts).slice(0, 10) : '')) === nightDate).length,
      openUntimed: openUntimedRef.current ? openUntimedRef.current(nightDate) : 0, now,
      glyphOf: confidentGlyph, liftLines: normalizeLiftLines(mind.liftLines),
    })
  }, [nightDate, !!mind, mind?.liftLines, planVer, checkins, timeLogs, log, Math.floor(now / 60000)])   // eslint-disable-line react-hooks/exhaustive-deps
  const saveBadge = useCallback((date, badge) => saveMind(m => ({ ...m, badges: { ...(m.badges || {}), [date]: { ...badge, at: Date.now() } } })), [saveMind])
  // The reminder for it, so it reaches you with Bloom closed (lib/notifications.js).
  // It can only say that the recap is ready: the day isn't over when it is queued.
  // Every night it queues, worked out again when the schedule (askAt), what has
  // been seen, or the minute changes, and re-queued only when one of their
  // times is different: a change to Friday's wake-up moves Thursday's reminder.
  const nightQueue = useMemo(() => (rules.goodnight ? upcomingGoodnights({ now: Date.now(), askAt, seen: nightSeen }) : []),
    [rules.goodnight, askAt, nightSeen, Math.floor(now / 60000)])   // eslint-disable-line react-hooks/exhaustive-deps
  const nightQueueKey = `${ready}|` + nightQueue.map(g => { const p = planFor(g.date); return `${g.date}@${g.at}:${p ? bedSoonLine(p) : ''}` }).join(',')
  useEffect(() => {
    if (!mind) return
    const base = import.meta.env.BASE_URL || '/'
    setExtraReminders('goodnight', nightQueue.flatMap(g => {
      const plan = planFor(g.date)
      const soon = g.at - BED_HEADS_UP_MIN * 60000
      return [
        // An hour before: what tomorrow needs from tonight (tap: the Before bed sheet).
        ...(plan && soon > Date.now() ? [{ id: `bedsoon:${g.date}`, at: soon, name: 'Bloom', body: bedSoonLine(plan), url: `${base}?bed=${g.date}` }] : []),
        { id: `goodnight:${g.date}`, at: g.at, name: 'Bloom', body: 'Bloom wants to go to sleep with you.', url: base },
      ]
    }))
  }, [!!mind, nightQueueKey])   // eslint-disable-line react-hooks/exhaustive-deps

  // ── Tonight: what's left before bed ─────────────────────────
  // How long the routine takes: what you set, else learned from the last 3
  // weeks of timed "Shower" (etc.) tasks, else a guess (lib/tonight.js).
  const careMinsKey = JSON.stringify(rules.careMins || {})
  const lengths = useMemo(() => {
    const scheduledOn = scheduledRef.current
    const history = []
    if (scheduledOn && ready) for (let i = 1; i <= 21; i++) history.push(...scheduledOn(shiftDay(today, -i)))
    return careLengths({ history, set: rules.careMins })
  }, [planVer, ready, today, careMinsKey])   // eslint-disable-line react-hooks/exhaustive-deps
  // Tonight: bedtime (and why), the routine and tasks still to do, the time left.
  const tonight = useMemo(() => {
    if (!mind || !rules.goodnight) return null
    const win = nightWindow({ now, today, yesterday: shiftDay(today, -1), askAt })
    if (!win) return null
    const scheduledOn = scheduledRef.current
    const rows = scheduledOn ? [...scheduledOn(win.date), ...scheduledOn(shiftDay(win.date, 1))] : []
    const left = tonightLeft({ now, bedMs: win.bedMs, rows, items: rules.care ? rules.careItems : [], record: mind.care?.[win.date] || {}, lengths, medsDone: medsDone ? medsDone(win.date) : null })
    const plan = planFor(win.date)
    return { ...win, ...left, plan, why: plan?.first ? `${plan.first.title} at ${fmtClock(plan.first.startMs)}` : '' }
  }, [!!mind, mind?.care, rules.goodnight, rules.care, rules.careItems?.join(), askAt, today, lengths, planVer, Math.floor(now / 60000)])   // eslint-disable-line react-hooks/exhaustive-deps

  // Tonight's window for the server to check the log against: from when the
  // time left runs short (or bedtime) to 8½ hours after bedtime, and what to
  // say about it. Only with the DNS log connected.
  // whyDayMs: the start of that thing's day, so a push after midnight says "today", not "tomorrow".
  const nightBrief = tonight ? { bed: fmtClock(tonight.bedMs), why: tonight.why, ...(tonight.plan?.first ? { whyDayMs: new Date(tonight.plan.first.startMs).setHours(0, 0, 0, 0) } : {}), todo: [...tonight.care, ...tonight.tasks].map(x => x.title) } : null
  const nightSaveKey = tonight && rules.nightWatch ? JSON.stringify([tonight.bedMs, Math.round(tonight.startMs / 300000), nightBrief]) : ''
  useEffect(() => {
    if (!ready || !mind || !webSource) return
    saveNightWindow(nightSaveKey ? { bedMs: tonight.bedMs, wakeMs: tonight.wakeMs, startMs: Math.round(tonight.startMs / 300000) * 300000, brief: nightBrief } : null)
  }, [ready, !!mind, !!webSource, nightSaveKey])   // eslint-disable-line react-hooks/exhaustive-deps

  // A plan made from the sheet ("Shower first, then this until 11:33 PM"):
  // a reminder at that time, on this phone.
  const nightPlan = mind?.nightPlan || null
  // An answer, or tonight's window (turned off included), that didn't reach
  // the cloud is sent again: on open and when back online.
  const [watchUnsaved, setWatchUnsaved] = useState(false)
  useEffect(() => {
    if (!ready || !webSource) return
    const send = () => { retryNightWindow(); return sendNightAnswer().then(ok => setWatchUnsaved(!ok)) }
    send()
    window.addEventListener('online', send)
    return () => window.removeEventListener('online', send)
  }, [ready, !!webSource])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mind) return
    const p = nightPlan
    const base = import.meta.env.BASE_URL || '/'
    setExtraReminders('nightplan', p && p.untilMs > Date.now() ? [{ id: `nightplan:${p.date}:${p.untilMs}`, at: p.untilMs, name: 'Bloom',
      body: `The time you set for ${p.what} is up. Save the rest for tomorrow?`,
      url: `${base}?night=${encodeURIComponent(p.app)}&end=1` }] : [])
  }, [!!mind, nightPlan?.untilMs])   // eslint-disable-line react-hooks/exhaustive-deps

  let overlay = null
  const bedSheetPlan = bedOpen && mind ? planFor(bedOpen) : null
  // The day you wake into: the morning after tonight's window (it can run past
  // 5 AM); without one, after midnight that is today, before it tomorrow.
  const wakeDay = tonight ? shiftDay(tonight.date, 1) : new Date(now).getHours() < 5 ? today : shiftDay(today, 1)
  const answerNightWatch = (...a) => saveNightAnswer(...a).then(ok => { setWatchUnsaved(!ok); return ok })
  // → a promise of whether it was saved: "Added to your Inbox" waits on it.
  const toInbox = async (text) => (addTask ? (await addTask({ id: 'c-' + Date.now(), text, date: null, time: null, forDate: wakeDay, cat: '', done: false, createdAt: new Date().toISOString() })) !== false : false)
  // A new key when the plan's time-up reminder is tapped with the sheet already
  // open, so it switches to "I'm done" / "Put it in my Inbox for tomorrow".
  if (watchApp && mind) overlay = <NightWatchSheet key={watchEnd ? 'end' : 'ask'} app={watchApp} day={wakeDay} now={now} tonight={tonight} lengths={lengths} unsaved={watchUnsaved}
    end={watchEnd && nightPlan ? nightPlan : null}
    onTomorrow={async (what) => {
      // The answer goes only once the task is saved: if it isn't, nothing is lost and you can try again.
      const ok = await toInbox(what || `What I was doing on ${watchApp}`)
      if (ok) answerNightWatch('tomorrow', what)
      return ok
    }}
    onUrgent={(what) => { answerNightWatch('urgent', what); setWatchApp(null) }}
    onPlan={async (what, moves, slot) => {
      // Only after you confirmed them: the tasks you chose move to tomorrow's
      // Inbox (a repeating one is skipped tonight). If one didn't save, no plan
      // or reminder is kept: the sheet shows the plan again with it still on.
      const failed = []
      for (const t of moves) {
        let ok = false
        try { ok = putOff ? (await putOff(t.row, wakeDay)) !== false : false } catch { ok = false }
        if (!ok) failed.push(t)
      }
      if (failed.length) return { failed }
      // The moves took long enough that the stop time has passed: no reminder could
      // come, so nothing is kept and the sheet shows the plan again.
      if (slot.untilMs <= Date.now()) return { failed, expired: true }
      saveMind(m => ({ ...m, nightPlan: { date: tonight.date, what: what || watchApp, app: watchApp, untilMs: slot.untilMs, bedMs: tonight.bedMs } }))
      answerNightWatch('planned', what, { ms: slot.untilMs, label: fmtClock(slot.untilMs) })
      return { failed }
    }}
    onEnded={async (done) => {
      // Either way the server is told, so it stops checking in tonight. Not done: it waits in the Inbox,
      // and only once it is saved there is the plan cleared and the answer sent.
      if (!done && !(await toInbox(nightPlan.what))) return false
      answerNightWatch(done ? 'done' : 'tomorrow', nightPlan.what)
      saveMind(m => ({ ...m, nightPlan: null }))
      if (done) { setWatchApp(null); setWatchEnd(false) }
      return true
    }}
    onClose={() => { setWatchApp(null); setWatchEnd(false) }} />
  else if (bedOpen && mind) overlay = <BedSheet plan={bedSheetPlan} now={now} answered={mind?.answered || {}}
    onChange={(t) => { setBedOpen(null); openDay ? openDay(t.date || shiftDay(bedOpen, 1), t.id) : null }}
    onKeep={(o) => markAnswered([overlapKey(bedOpen, o)])}
    onClose={() => setBedOpen(null)} />
  else if (session) overlay = <MorningSession mantra={rules.mantra} minutes={rules.morningMins} music={rules.music} onDone={doneMorning} onClose={() => setSession(false)} />
  else if (morningDue) overlay = <MorningPrompt minutes={rules.morningMins} onBegin={beginMorning} onSkip={skipMorning} />
  else if (nightBegun && nightAsk && prompt) {
    // Tapped "Zzz": what Bloom was already waiting to ask comes first.
    const later = () => setSnoozedUntil(Date.now() + SNOOZE_MS)
    overlay = prompt.kind === 'night'
      ? <LateNightSheet key={prompt.key} prompt={prompt} options={options} myReasons={mind?.myReasons || []} onSave={(v) => answerNight(prompt, v)} onLater={later} onNever={() => markAnswered(prompt.keys)} />
      : <FeelingSheet key={prompt.key} prompt={prompt} today={today} options={options} onDid={(items) => { for (const i of items) { try { markDone?.(i) } catch {} } markAnswered(items.map(i => i.key)) }} onSave={(v) => answerFeeling(prompt, v)} onLater={later} onNever={() => markAnswered(prompt.keys)} />
  }
  else if (nightBegun && nightCare && careItems.length) {
    // Then the night routine, all of it on one screen.
    overlay = <CareListSheet key={`care:${nightBegun}`} items={careItems} saved={mind?.care?.[nightBegun] || {}}
      memory={careMemory({ date: nightBegun, care: mind?.care, checkins, items: careItems })}
      onSave={(marks) => { saveCareNight(nightBegun, marks); setNightCare(false) }} onSkip={() => setNightCare(false)} />
  }
  else if (nightBegun && nightAsk) {
    // Then the evening check-in. Skipping it goes on to the recap.
    const bed = { kind: 'bedtime', key: `bedcheck:${nightBegun}`, keys: [`bedcheck:${nightBegun}`], reason: '', date: nightBegun }
    overlay = <NudgeSheet key={bed.key} nudge={bed} options={options} skipOnly
      onSave={(v) => { logFeeling(bed, v); setNightAsk(false) }}
      onLater={() => setNightAsk(false)} onNever={() => setNightAsk(false)} />
  }
  else if (recap && nightDate && (nightOpen || nightBegun || nightForced)) {
    const shut = () => { setNightOpen(null); setNightForced(false); setNightBegun(null); setNightAsk(false); setNightCare(false) }
    overlay = <GoodnightSheet key={nightDate} recap={recap} state={dayState({ date: nightDate, checkins, episodes, effects: (effects && effects.length ? effects : DEFAULT_EFFECTS), now, emotionName: (id) => emotionMeta(id)?.name || id })} care={careItems.length ? { last: careNight({ date: shiftDay(nightDate, -1), items: careItems, care: mind?.care }), tonight: careNight({ date: nightDate, items: careItems, care: mind?.care }) } : null} saved={normalizeBadge(badges?.[nightDate])}
      onGoodnight={(badge) => { setNightOpen(nightDate); saveBadge(nightDate, badge) }}
      onPick={(badge) => saveBadge(nightDate, badge)}
      onSkip={() => { markAnswered([`goodnight:${nightDate}`]); shut() }}
      shortcut={nightForced ? "" : rules.sleepShortcut}
      onTimeline={openDay ? () => { shut(); openDay(nightDate) } : shut}
      onClose={shut} />
  }
  else if (prompt && !blocked) {
    const later = () => setSnoozedUntil(Date.now() + SNOOZE_MS)
    overlay = prompt.kind === 'night'
      ? <LateNightSheet key={prompt.key} prompt={prompt} options={options} myReasons={mind?.myReasons || []} onSave={(v) => answerNight(prompt, v)} onLater={later} onNever={() => markAnswered(prompt.keys)} />
      : <FeelingSheet key={prompt.key} prompt={prompt} today={today} options={options} onDid={(items) => { for (const i of items) { try { markDone?.(i) } catch {} } markAnswered(items.map(i => i.key)) }} onSave={(v) => answerFeeling(prompt, v)} onLater={later} onNever={() => markAnswered(prompt.keys)} />
  }

  // A check-in Bloom asks for is a screen of its own, the same as its other
  // questions: it waits its turn behind them, and stays until you answer it,
  // put it off, or say not today.
  if (!overlay && nudge && !blocked && !morningDue && !session) {
    const done = () => { setAskedIn(false); markAnswered(nudge.keys) }
    overlay = <NudgeSheet key={nudge.key} nudge={nudge} options={options}
      onSave={(v) => { logFeeling(nudge, v); done() }}
      onLater={() => { setAskedIn(false); setSnoozedUntil(Date.now() + SNOOZE_MS) }}
      onNever={() => { setAskedIn(false); markAnswered([...nudge.keys, `nudge:${today}:off`]) }} />
  }
  if (!overlay && appAsk && !blocked && !morningDue && !session) {
    // What you called earlier stretches in this app, most used first.
    const used = { ...((mind.appLabels || {})[appAsk.app] || {}) }
    for (const t of (timeLogs || []).filter(t => t.via === 'app' && t.app === appAsk.app)) used[t.what || t.title] = (used[t.what || t.title] || 0) + 1
    const before = Object.entries(used).sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 6)
    overlay = <AppAskSheet key={appAsk.key} ask={appAsk} before={before}
      onSave={(what) => {
        // It goes on the day as a finished task at the time it happened, so it
        // sits on the timeline inside whatever it was part of (a sub-task of
        // Work, or beside the task it overlapped), not off in a separate log.
        const d = new Date(appAsk.s), hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        const span = Math.max(appAsk.mins, Math.round((appAsk.e - appAsk.s) / 60000))
        if (addTask) addTask({ id: 'c-app-' + Math.floor(appAsk.s / 60000).toString(36), text: what, date: dayKeyOf(appAsk.s), time: hhmm, durationMins: Math.max(5, span), cat: '', done: true, description: `In ${appAsk.app}, ${hm(appAsk.mins)} of use`, createdAt: new Date().toISOString() })
        else addTimeLog({ id: 'app-' + Math.floor(appAsk.s / 60000).toString(36), date: dayKeyOf(appAsk.s), mins: appAsk.mins, cat: '', title: `${what} · ${appAsk.app}`, what, app: appAsk.app, via: 'app', startMs: appAsk.s, endMs: appAsk.e })
        saveMind(m => ({ ...m, appLabels: { ...(m.appLabels || {}), [appAsk.app]: { ...((m.appLabels || {})[appAsk.app] || {}), [what]: (((m.appLabels || {})[appAsk.app] || {})[what] || 0) + 1 } }, answered: { ...m.answered, ...Object.fromEntries(appAsk.keys.map(k => [k, Date.now()])) } }))
      }}
      onSkip={() => markAnswered(appAsk.keys)}
      onLater={() => setSnoozedUntil(Date.now() + SNOOZE_MS)}
      onNever={() => markAnswered([...appAsk.keys, `app:${today}:off`])} />
  }
  // The nightly report, if you asked for one: once an evening, after the hour
  // you chose, behind any question Bloom is already asking.
  const [reportSeen, setReportSeen] = useState(() => { try { return localStorage.getItem('bloom_night_report') || '' } catch { return '' } })
  if (!overlay && mind && rules.nightReport && !blocked && new Date(now).getHours() >= rules.nightReportHour && reportSeen !== today) {
    const close = () => { try { localStorage.setItem('bloom_night_report', today) } catch {} setReportSeen(today) }
    overlay = <NightReport read={read} today={today} lastNight={lastNight} use={usage[today] || null} songs={music[today] || null} onClose={close} />
  }
  if (!overlay && bodyAsk && !blocked && !morningDue && !session) {
    const fx = (effects && effects.length ? effects : DEFAULT_EFFECTS).filter(f => !f.hidden)
    overlay = <BodySheet key={bodyAsk.key} ask={bodyAsk} effects={fx} running={(id) => isActive(episodes, id)}
      onSave={(ids) => { let next = episodes; for (const id of ids) if (!isActive(next, id)) next = startEpisode(next, id, new Date(), bodyAsk.kind === 'low' ? 'After a low mood' : 'Bloom asked'); if (next !== episodes) persistEpisodes(next); markAnswered(bodyAsk.keys) }}
      onLater={() => setSnoozedUntil(Date.now() + SNOOZE_MS)}
      onNever={() => markAnswered([...bodyAsk.keys, `body:${today}:off`])} />
  }
  const card = mind ? (<>
    <MindCard read={read} days={days} today={today} lastNight={lastNight} usualBed={usualBedOffset(nights)}
      rules={rules} sessions={sessions} music={music} songTags={songTags || {}} onTagSong={tagSong}
      web={web} webSource={webSource} onWebSource={async (v) => { const err = await saveWebSource(v); await loadWeb(); return err }}
      lastfm={{ ...(mind.lastfm || {}), lb: mind.listenbrainz?.user || '' }} musicNote={musicNote} onSyncMusic={syncMusic}
      onLastfm={(patch) => saveMind(m => ('lb' in patch ? { ...m, listenbrainz: { user: patch.lb } } : { ...m, lastfm: { ...(m.lastfm || {}), ...patch } }))}
      phases={mind.phases} fixes={mind.nightFix || {}} nights={nights} onNightFix={saveNightFix} onPhase={setPhase}
      onRules={(patch) => saveMind(m => ({ ...m, rules: { ...m.rules, ...patch } }))}
      onMorning={() => setForced(true)} onGoodnight={() => setNightForced(true)}
      liftLines={mind.liftLines} onLiftLines={(v) => saveMind(m => ({ ...m, liftLines: v }))} />
  </>) : null
  // What the blob on Today needs to show its "Zzz" thought: the night that is due and how to start it.
  // Between midnight and 5 AM you are still in yesterday: the blob on Today
  // talks about that day's timeline, not the one that has only just begun.
  const stillYesterday = new Date(now).getHours() < 5
  const lateFacts = useMemo(() => {
    const scheduledOn = scheduledRef.current
    if (!stillYesterday || !scheduledOn || !ready) return null
    const rows = scheduledOn(shiftDay(today, -1)).filter(t => !t.block && Number.isFinite(t.startMs))
    const cur = rows.find(t => !t.done && t.startMs <= now && now < t.endMs)
    return {
      done: rows.filter(t => t.done).map(t => t.title),
      open: rows.filter(t => !t.done && t.endMs <= now).map(t => t.title),
      current: cur ? { title: cur.title, endMs: cur.endMs } : null,
      next: null,
    }
  }, [stillYesterday, ready, planVer, today, Math.floor(now / 60000)])   // eslint-disable-line react-hooks/exhaustive-deps
  // `due` is when the thought shows by itself; before that it can be started from the blob's menu.
  const bedDate = nightDue?.date || (new Date(now).getHours() < 5 ? shiftDay(today, -1) : today)
  const bedtime = mind && rules.goodnight && !nightSeen(bedDate) && !nightBegun && !nightOpen && !nightForced
    ? { date: bedDate, due: !!nightDue, start: () => { setNightBegun(bedDate); setNightAsk(true); setNightCare(true) } } : null
  // For Settings → Connections (components/Connections.jsx).
  const connect = mind ? {
    lb: mind.listenbrainz?.user || '', note: musicNote, sync: syncMusic,
    save: (lb) => saveMind(m => ({ ...m, listenbrainz: { user: lb } })),
  } : null
  // A night routine question for the blob on Today to ask, quietly, beside
  // itself: never a screen of its own, and not while anything else is up.
  const careQuestion = careAsk && !overlay && !bedtime?.due ? {
    id: careAsk.id, ask: careAsk.ask,
    memory: careMemory({ id: careAsk.id, date: careDate, care: mind?.care, checkins, items: careItems }),
    answer: (said) => answerCare(careDate, careAsk.id, said),
  } : null
  return { card, overlay, read, lastNight, plays, badges: badges || {}, bedtime, lateFacts, careQuestion, connect, openBed: (date) => setBedOpen(date || nightDate || today) }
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
function AppAskSheet({ ask, before, onSave, onSkip, onLater, onNever }) {
  const [what, setWhat] = useState('')
  const video = isVideoApp(ask.app)
  const ai = /chatgpt|claude|gemini|copilot|perplexity/i.test(ask.app)
  return (
    <div className="mind-scrim">
      <div className="mind-sheet" role="dialog" aria-label="What was that for?" data-testid="app-ask">
        <div className="mind-kicker">{fmtClock(ask.s)} – {fmtClock(ask.e)}</div>
        <div className="mind-title">{hm(ask.mins)} in {ask.app}. {video ? 'What were you watching?' : 'What was it for?'}</div>
        <div className="mind-sub">{ai ? 'Name the task (MCAT review, lab planning, writing…) and the time is logged under it.' : 'A few words and the time is logged under it, so it shows up in search and in your hours.'}</div>
        {before.length > 0 && (
          <div className="rail-emos" style={{ marginTop: 10 }}>
            {before.map(b => <button key={b} type="button" className="rail-emo" data-testid="app-ask-chip" onClick={() => onSave(b)}>{b}</button>)}
          </div>
        )}
        <input className="rail-emo-input" style={{ width: '100%', marginTop: 10, boxSizing: 'border-box' }} value={what} maxLength={80} data-testid="app-ask-input"
          placeholder={video ? 'the show or film…' : ai ? 'what you were working on…' : 'what you were doing…'}
          onChange={e => setWhat(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && what.trim()) onSave(what.trim()) }} />
        <button type="button" className="rail-log" data-testid="app-ask-save" disabled={!what.trim()} onClick={() => onSave(what.trim())}>Log it</button>
        <div className="mind-links">
          <button type="button" className="mind-link" onClick={onSkip}>Skip this one</button>
          <button type="button" className="mind-link" onClick={onLater}>Not now</button>
          <button type="button" className="mind-link" onClick={onNever}>Not today</button>
        </div>
      </div>
    </div>
  )
}

// ── "How is your body feeling?" ────────────────────────────────
// Tap what applies (it starts that condition now, the same as logging it from
// the blob), or say it's fine. Nothing is required.
function BodySheet({ ask, effects, running, onSave, onLater, onNever }) {
  const [picked, setPicked] = useState([])
  const toggle = (id) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  return (
    <div className="mind-scrim">
      <div className="mind-sheet" role="dialog" aria-label="How is your body feeling?" data-testid="body-sheet">
        <div className="mind-kicker">Body check</div>
        <div className="mind-title">How is your body feeling?</div>
        <div className="mind-sub" data-testid="body-reason">{ask.reason} A rough stretch often comes with something physical. Tap anything that applies.</div>
        <div className="rail-emos" style={{ marginTop: 10 }}>
          {effects.map(f => {
            const on = picked.includes(f.id), going = running(f.id)
            return (
              <button key={f.id} type="button" className={`rail-emo ${on || going ? 'on' : ''}`} aria-pressed={on || going} disabled={going} data-testid="body-chip"
                style={on || going ? { borderColor: f.color, background: `color-mix(in srgb, ${f.color} 16%, #fff)` } : undefined}
                onClick={() => toggle(f.id)}>
                <span className="rail-emo-dot" style={{ background: f.color }} />{f.name}{going ? ' · already on' : ''}
              </button>
            )
          })}
        </div>
        <button type="button" className="rail-log" data-testid="body-save" onClick={() => onSave(picked)}>
          {picked.length ? `Log ${picked.length === 1 ? 'it' : 'these'}` : 'Body feels fine'}
        </button>
        <div className="mind-links">
          <button type="button" className="mind-link" data-testid="body-later" onClick={onLater}>Not now</button>
          <button type="button" className="mind-link" data-testid="body-never" onClick={onNever}>Not today</button>
        </div>
      </div>
    </div>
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
// tonight on the first screen, Done on the second), and focus goes back to
// where it was.
// The link that asks the phone's Shortcuts app to run a Shortcut by name.
// Bloom can't lock the phone or turn on a Focus itself; a Shortcut can.
export const shortcutLink = (name) => `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`

const careList = (xs) => (xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
// Keeps keyboard focus inside a sheet: it starts on the [data-autofocus]
// button, Tab wraps, Escape calls onEscape, and on close focus goes back where
// it was, or to the blob if that is gone (the Zzz thought disappears).
function useSheetFocus(ref, onEscape, key = null, on = true) {
  const esc = useRef(onEscape)
  esc.current = onEscape
  useEffect(() => {
    if (!on) return
    const was = document.activeElement
    return () => {
      try {
        if (was && was.isConnected && was !== document.body) was.focus()
        else document.querySelector('.rail-blob-btn')?.focus()
      } catch {}
    }
  }, [])
  useEffect(() => { if (on) ref.current?.querySelector('[data-autofocus]')?.focus() }, [key])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!on) return
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); esc.current?.(); return }
      if (e.key !== 'Tab' || !ref.current) return
      const stops = [...ref.current.querySelectorAll('button, [href], input, textarea, summary, [tabindex]')].filter(el => !el.disabled && el.tabIndex >= 0)
      if (!stops.length) return
      const first = stops[0], last = stops[stops.length - 1], at = document.activeElement
      if (!ref.current.contains(at)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && at === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [ref, on])
}

// Minutes as '3h 20m' / '45m'.
const hmShort = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`)

// ── Tonight: "still using Claude?" ─────────────────────────────
// From the notification. The deadline and its reason come first, then what
// tonight still needs, then one decision. "Make time for Claude" shows what
// it would change (tasks to move or skip, each one yours to untick) and
// waits for "Confirm plan". "Put it in my Inbox for tomorrow" says where it
// goes. Closing it changes nothing; the server may check in again in 30 min.
const dayLabel = (key) => new Date(atHour(key, 12)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
// The order: a task you keep that has already started, then a shower (if one
// is left), then your thing, which ends before the next task you keep starts
// (that task stays at its time), then those tasks, the rest of the routine, and bed.
export function nightSlot(tonight, now, kept = []) {
  if (!tonight) return null
  const shower = tonight.care.find(c => c.id === 'shower') || null
  const after = tonight.care.filter(c => c !== shower)
  const first = kept.filter(t => t.row.startMs <= now)
  const later = kept.filter(t => t.row.startMs > now)
  const tail = after.reduce((n, c) => n + c.mins, 0) + later.reduce((n, t) => n + t.mins, 0)
  const next = later.reduce((m, t) => Math.min(m, t.row.startMs), Infinity)
  const untilMs = Math.floor(Math.min(tonight.bedMs - tail * 60000, next) / 60000) * 60000
  const fromMs = now + (first.reduce((n, t) => n + t.mins, 0) + (shower ? shower.mins : 0)) * 60000
  // Walk the rest of the night from there: each kept task at its own time
  // (or later, if the one before runs over), then the routine. Past bedtime:
  // no time for your thing, and by how much (late, in minutes).
  let at = untilMs
  for (const t of [...later].sort((a, b) => a.row.startMs - b.row.startMs)) at = Math.max(at, t.row.startMs) + t.mins * 60000
  at += after.reduce((n, c) => n + c.mins, 0) * 60000
  const late = Math.max(0, Math.round((at - tonight.bedMs) / 60000))
  const mins = late ? 0 : Math.round((untilMs - fromMs) / 60000)
  return { shower, after, first, kept: later, untilMs, mins, late }
}
// "Shower first, then Bloom until 11:48 PM." / "MCAT study first, then shower, then Bloom until …"
const leadWords = (s, thing) => {
  const lead = [...s.first.map(t => t.title), ...(s.shower ? ['shower'] : [])]
  if (!lead.length) return `${thing} until ${fmtClock(s.untilMs)}.`
  return `${lead[0][0].toUpperCase()}${lead[0].slice(1)} first, ${lead.slice(1).map(x => `then ${x}, `).join('')}then ${thing} until ${fmtClock(s.untilMs)}.`
}
const planWords = (s, thing, bedMs) => [
  leadWords(s, thing),
  (s.kept.length || s.after.length) ? `Then ${listWords([...s.kept.map(t => `${t.title} at ${fmtClock(t.row.startMs)}`), ...s.after.map(c => c.title)])}, and bed by ${fmtClock(bedMs)}.` : `Bed by ${fmtClock(bedMs)}.`,
].join(' ')
const moveWords = (t, day) => (t.row.kind === 'recurring' ? `Skip tonight’s ${t.title}` : `Move ${t.title} to your Inbox for ${dayLabel(day)}`)
function NightWatchSheet({ app, day, now, tonight, lengths = {}, unsaved = false, end: endNow = null, onTomorrow, onUrgent, onPlan, onEnded, onClose }) {
  // The plan as it was when the sheet opened: answering clears it, and the answer still shows.
  const [end] = useState(endNow)
  const [what, setWhat] = useState('')
  const [step, setStep] = useState('ask')   // ask | make | keep | done-plan | done-inbox | ended
  const [moving, setMoving] = useState(() => new Set((tonight?.tasks || []).map(t => t.id)))
  const [result, setResult] = useState(null)
  const [saving, setSaving] = useState(false)
  // Tasks already moved by an earlier try at the plan: the receipt still lists them.
  const [movedBefore, setMovedBefore] = useState([])
  const ref = useRef(null)
  // While something is saving the sheet stays open, so what happened is always shown.
  const shut = () => { if (!saving) onClose() }
  useSheetFocus(ref, shut, step)
  const thing = what.trim() || app
  const later = tonight?.tasks || []
  const moves = later.filter(t => moving.has(t.id))
  const slot = tonight ? nightSlot(tonight, now, later.filter(t => !moving.has(t.id))) : null
  const open0 = tonight ? nightSlot(tonight, now, []) : null   // with every task moved: is there any time at all?
  const guessed = (tonight?.care || []).some(c => !c.row && lengths[c.id]?.from === 'guess')
  const nameField = (
    <label className="mind-field">
      <span>Name what you’re working on (optional)</span>
      <input type="text" value={what} maxLength={120} data-testid="night-what" onChange={e => setWhat(e.target.value)} />
    </label>
  )
  const [inboxFailed, setInboxFailed] = useState(false)
  const toInbox = async () => {
    if (saving) return
    setSaving(true); setInboxFailed(false)
    const ok = await onTomorrow(what.trim())
    setSaving(false)
    if (ok) setStep('done-inbox'); else setInboxFailed(true)
  }
  const failedNote = inboxFailed && <p className="mind-sub" data-testid="night-inbox-failed">Couldn’t save it to your Inbox. Nothing was changed; try again.</p>
  const reason = tonight?.plan?.first ? (() => {
    const st = tonight.plan.steps.find(x => x.text === 'leave') || tonight.plan.steps.find(x => x.text === 'up')
    const when = new Date(tonight.plan.first.startMs).setHours(0, 0, 0, 0) <= now ? 'today' : 'tomorrow'
    return `${tonight.plan.first.title} at ${fmtClock(tonight.plan.first.startMs)} ${when}${st ? ` · ${st.text === 'leave' ? 'Leave by' : 'Wake up by'} ${fmtClock(st.at)}` : ''}.`
  })() : ''
  const body = () => {
    if (end) {
      if (step === 'ended') return <div className="mind-ask" data-testid="night-added">Added to your Inbox for {dayLabel(day)}.</div>
      return (<>
        <div className="mind-ask" data-testid="night-end">The time you set for {end.what} is up.</div>
        <p className="mind-sub">Bed by {fmtClock(end.bedMs)}.</p>
        <button type="button" className="rail-log" data-testid="night-end-done" onClick={() => onEnded(true)}>I’m done</button>
        {failedNote}
        <button type="button" className="rail-log gn-no" data-testid="night-end-later" disabled={saving}
          onClick={async () => { setSaving(true); setInboxFailed(false); const ok = await onEnded(false); setSaving(false); if (ok) setStep('ended'); else setInboxFailed(true) }}>Put it in my Inbox for tomorrow</button>
      </>)
    }
    if (step === 'done-inbox') return (<>
      <div className="mind-ask" data-testid="night-added">Added to your Inbox for {dayLabel(day)}.</div>
      {tonight && <p className="mind-sub" data-testid="night-rest">{[...tonight.care, ...later].length ? `Still tonight: ${listWords([...tonight.care, ...later].map(x => x.title))}. ` : ''}Bed by {fmtClock(tonight.bedMs)}.</p>}
    </>)
    if (step === 'done-plan') return (<>
      <div className="mind-ask" data-testid="night-plan">{planWords(result.slot, result.thing, tonight.bedMs)}</div>
      {result.moved.length > 0 && <p className="mind-sub" data-testid="night-moved">{result.moved.map(t => t.row.kind === 'recurring' ? `Tonight’s ${t.title} is skipped.` : `${t.title} is in your Inbox for ${dayLabel(day)}.`).join(' ')}</p>}
      <p className="mind-note">Bloom will remind you at {fmtClock(result.slot.untilMs)}.</p>
    </>)
    if (step === 'make') return (<>
      {result?.expired && !result.failed.length && <p className="mind-sub" data-testid="night-expired">{result.moved.map(t => t.row.kind === 'recurring' ? `Tonight’s ${t.title} is skipped. ` : `${t.title} is in your Inbox for ${dayLabel(day)}. `).join('')}That time has passed. Review what’s left tonight.</p>}
      {result?.failed?.length > 0 && <p className="mind-sub" data-testid="night-failed">{result.moved.map(t => t.row.kind === 'recurring' ? `Tonight’s ${t.title} is skipped. ` : `${t.title} is in your Inbox for ${dayLabel(day)}. `).join('')}{listWords(result.failed.map(t => t.title))} {result.failed.length === 1 ? 'is' : 'are'} still on tonight’s schedule. Review the updated plan.</p>}
      <div className="mind-ask" data-testid="night-preview">{slot.mins > 0 ? leadWords(slot, thing) : slot.late ? `With ${listWords(slot.kept.map(t => t.title))} kept, tonight runs ${minsWords(slot.late)} past bedtime.` : `That leaves no time for ${thing} before bed.`}</div>
      {later.length > 0 && (
        <fieldset className="night-moves" data-testid="night-moves">
          <legend className="mind-sub">{later.length === 1 ? 'To make the time:' : 'To make the time, choose what to change:'}</legend>
          {later.map(t => (
            <label key={t.id} className="night-move">
              <input type="checkbox" checked={moving.has(t.id)} disabled={saving} onChange={e => setMoving(m => { const n = new Set(m); if (e.target.checked) n.add(t.id); else n.delete(t.id); return n })} />
              <span>{moveWords(t, day)}</span>
            </label>
          ))}
        </fieldset>
      )}
      {nameField}
      {/* Saving: one click only, and what you chose stays on screen until it settles. */}
      <button type="button" className="rail-log" data-testid="night-confirm-plan" disabled={saving || !(slot.mins > 0)}
        onClick={async () => {
          const m = moves, s0 = slot, w = what.trim()
          setSaving(true)
          const { failed, expired } = await onPlan(w, m, s0)
          setSaving(false)
          const moved = [...movedBefore, ...m.filter(t => !failed.includes(t))]
          // Something didn't change, or the time passed while saving: the plan waits for you to look again.
          if (failed.length || expired) { setMovedBefore(moved); setMoving(x => { const n = new Set(x); for (const t of failed) n.delete(t.id); return n }); setResult({ moved, failed, expired: !!expired, untilMs: s0.untilMs }); return }
          setResult({ slot: s0, thing: w || app, moved, failed: [] }); setStep('done-plan')
        }}>{saving ? 'Saving plan…' : 'Confirm plan'}</button>
      <button type="button" className="rail-log gn-no" data-testid="night-back" disabled={saving} onClick={() => { setResult(null); setStep('ask') }}>Go back</button>
    </>)
    if (step === 'keep') return (<>
      <div className="mind-ask" data-testid="night-keep-ask">Keep {listWords(later.map(t => t.title))} tonight, and put what you’re working on in your Inbox for {dayLabel(day)}?</div>
      {nameField}
      {failedNote}<button type="button" className="rail-log" data-testid="night-tomorrow" disabled={saving} onClick={toInbox}>Put it in my Inbox for tomorrow</button>
      <button type="button" className="rail-log gn-no" data-testid="night-back" onClick={() => setStep('ask')}>Go back</button>
    </>)
    return (<>
      {tonight ? (<>
        <div className="mind-ask bed-by" data-testid="night-bed">Bed by {fmtClock(tonight.bedMs)}</div>
        <p className="mind-sub" data-testid="night-app">Recent {app} activity</p>
        {reason && <p className="mind-sub" data-testid="night-why">{reason}</p>}
        {(tonight.care.length + later.length) > 0 && <p className="mind-sub" data-testid="night-need">{[
          tonight.care.length ? `Your routine needs about ${minsWords(tonight.careMins)}.` : '',
          ...later.map(t => `${t.title} has ${minsWords(t.mins)} left${t.pastBed ? `, ${minsWords(t.pastBed)} of it past bedtime` : ''}.`),
        ].filter(Boolean).join(' ')}</p>}
        <p className="mind-sub" data-testid="night-free">{tonight.freeMins >= 0 ? `That leaves ${minsWords(tonight.freeMins)} before bed.` : `About ${minsWords(-tonight.freeMins)} more than the time left before bed.`}</p>
        {(tonight.care.length + later.length) > 0 && (
          <details className="night-details" data-testid="night-details">
            <summary>See tonight’s plan</summary>
            <p className="mind-sub" data-testid="night-left">{[...tonight.care, ...later].map(x => `${x.title} (${minsWords(x.mins)})`).join(', ')}.</p>
            {guessed && <p className="mind-note" data-testid="night-guess">Routine times are estimates. Adjust them in Sleep & evenings.</p>}
          </details>
        )}
      </>) : <div className="mind-ask" data-testid="night-app">Recent {app} activity</div>}
      {open0 && open0.mins > 0 && later.length > 0 ? (<>
        <div className="mind-ask" style={{ fontSize: 17 }} data-testid="night-first">What comes first tonight?</div>
        <button type="button" className="rail-log" data-testid="night-keep" onClick={() => setStep('keep')}>Keep {listWords(later.map(t => t.title))} tonight</button>
        <button type="button" className="rail-log gn-no" data-testid="night-make" onClick={() => setStep('make')}>Make time for {app}</button>
      </>) : open0 && open0.mins > 0 ? (<>
        <button type="button" className="rail-log gn-no" data-testid="night-make" onClick={() => setStep('make')}>Make time for {app}</button>
        {nameField}
        {failedNote}<button type="button" className="rail-log" data-testid="night-tomorrow" disabled={saving} onClick={toInbox}>Put it in my Inbox for tomorrow</button>
      </>) : (<>
        {nameField}
        {failedNote}<button type="button" className="rail-log" data-testid="night-tomorrow" disabled={saving} onClick={toInbox}>Put it in my Inbox for tomorrow</button>
        <button type="button" className="rail-log gn-no" data-testid="night-urgent" onClick={() => onUrgent(what.trim())}>It’s urgent, I’m doing it now</button>
      </>)}
      <p className="mind-note" data-testid="night-note">If you close this, Bloom may check in again in 30 min.</p>
    </>)
  }
  return (
    <div className="mind-scrim">
      <div className="mind-sheet" role="dialog" aria-modal="true" aria-label="Tonight" data-testid="night-sheet" ref={ref}>
        <div className="mind-kicker">Tonight</div>
        {body()}
        {unsaved && step !== 'ask' && <p className="mind-note" data-testid="night-unsaved">Your answer isn’t saved to the cloud yet, so Bloom may still check in. It will try again when you’re online.</p>}
        <p className="sr-only" role="status" data-testid="night-saving">{saving ? 'Saving…' : ''}</p>
        <div className="mind-links"><button type="button" className="mind-link" data-testid="night-close" disabled={saving} onClick={shut}>Close</button></div>
      </div>
    </div>
  )
}

// ── Before bed ─────────────────────────────────────────────────
// An hour before bed, what tomorrow needs from tonight: the time to be in bed
// and the working behind it, and anything that overlaps tomorrow, with what
// to do about it. It says what the schedule and your mornings show.
export const BED_HEADS_UP_MIN = 60
const overlapKey = (date, o) => `overlap:${date}:${o.a.id || o.a.title}:${o.b.id || o.b.title}`
export function bedSoonLine(plan) {
  const first = plan.first ? ` Tomorrow starts with ${plan.first.title} at ${fmtClock(plan.first.startMs)}.` : ''
  // A count of pairs isn't a count of plans (two pairs can be three plans).
  const clash = plan.overlaps?.length ? (plan.overlaps.length === 1 ? ' Two plans overlap tomorrow.' : ' There are overlapping plans tomorrow.') : ''
  return `Hey, check this out.${first}${clash}`
}
const untilText = (ms, now) => {
  const m = Math.round((ms - now) / 60000)
  if (m === 0) return 'Bedtime is now.'
  return m < 0 ? `Your bedtime was ${hm(-m)} ago.` : `${hm(m)} until bedtime.`
}
const STEP_WORD = { leave: 'Leave by', up: 'Wake up by' }
const sleepWords = (mins) => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`
function BedSheet({ plan, now, answered = {}, onChange, onKeep, onClose }) {
  const ref = useRef(null)
  useSheetFocus(ref, onClose)
  const open = (plan?.overlaps || []).filter(o => !(overlapKey(plan.date, o) in answered))
  const span = (t) => `${fmtClock(t.startMs)}–${fmtClock(t.endMs)}`
  const has = Number.isFinite(plan?.bedMs)
  // After midnight, the day too, so it's clear which night it closes.
  const bedDay = has && dayKeyOf(plan.bedMs) !== plan.date ? ` (${new Date(plan.bedMs).toLocaleDateString('en-US', { weekday: 'short' })})` : ''
  const estimate = has && (plan.unknown.includes('ready') || plan.unknown.includes('travel') || plan.unknown.includes('conflict'))
  const sched = plan?.scheduled
  const schedDiffers = sched && (!has || Math.abs(sched.startMs - plan.bedMs) >= 5 * 60000)
  return (
    <div className="mind-scrim">
      <div className="mind-sheet" role="dialog" aria-modal="true" aria-labelledby="bed-title" data-testid="bed-sheet" ref={ref}>
        <div className="mind-kicker">Before bed</div>
        {!has ? (
          <div className="mind-ask" id="bed-title" data-testid="bed-none">No morning plans</div>
        ) : (<>
          <div className="bed-head">
            <div className="mind-ask bed-by" id="bed-title" data-testid="bed-by">Bed by {fmtClock(plan.bedMs)}{bedDay}</div>
            {estimate && <span className="bed-estimate" data-testid="bed-estimate">Estimate</span>}
          </div>
          <p className="mind-sub" data-testid="bed-until">{untilText(plan.bedMs, now)}</p>
          {plan.conflict && (
            <div className="bed-note" data-testid="bed-conflict">
              <p className="mind-sub">Your wake-up is set for {fmtClock(plan.conflict.wake.startMs)}. {plan.conflict.first.title} starts at {fmtClock(plan.conflict.first.startMs)}.</p>
              <button type="button" className="saved-alt" data-testid="bed-conflict-review" onClick={() => onChange(plan.conflict.wake)}>Review wake-up</button>
            </div>
          )}
          <ol className="bed-steps" data-testid="bed-steps">
            {plan.steps.map((st, i) => (
              <li key={i}><b>{fmtClock(st.at)}</b> · <span>{STEP_WORD[st.text] || st.text}</span>{st.why ? <span className="bed-why">{st.why}</span> : null}</li>
            ))}
          </ol>
          {!plan.unknown.includes('ready') && <p className="mind-note" data-testid="bed-sleep">This gives you {sleepWords(plan.sleepMins)} before your planned wake-up.</p>}
          {plan.unknown.includes('ready') && <p className="mind-note" data-testid="bed-unknown-ready">This estimate uses your leave time. Getting ready may mean an earlier bedtime.</p>}
          {plan.unknown.includes('travel') && <p className="mind-note" data-testid="bed-unknown-travel">Travel time isn’t included. Add Prep time to {plan.first?.title} to include it.</p>}
        </>)}
        {schedDiffers && (
          <div className="bed-note" data-testid="bed-scheduled">
            <p className="mind-sub">Your schedule has {sched.title} at {fmtClock(sched.startMs)}{has ? '. The time above works back from tomorrow morning.' : '.'}</p>
            <button type="button" className="saved-alt" onClick={() => onChange(sched)}>Review schedule</button>
          </div>
        )}
        {open.length > 0 && (
          <div className="bed-clash" data-testid="bed-overlaps">
            <div className="mind-ask" style={{ fontSize: 17 }}>Overlapping plans tomorrow</div>
            <p className="mind-sub">What would you like to do?</p>
            {open.map((o, i) => (
              <div key={overlapKey(plan.date, o)} className="bed-clash-row" data-testid="bed-overlap">
                <p className="mind-sub">{o.a.title} ({span(o.a)}) and {o.b.title} ({span(o.b)}).</p>
                <details open={i === 0}>
                  <summary>Review overlap</summary>
                  <div className="saved-actions">
                    <button type="button" className="saved-alt" onClick={() => onChange(o.a)}>Open {o.a.title}</button>
                    <button type="button" className="saved-alt" onClick={() => onChange(o.b)}>Open {o.b.title}</button>
                    <button type="button" className="saved-alt" data-testid="bed-keep" onClick={() => onKeep(o)}>Keep both for now</button>
                  </div>
                </details>
              </div>
            ))}
          </div>
        )}
        <div className="mind-links bed-close-row"><button type="button" className="rail-log" data-testid="bed-close" data-autofocus onClick={onClose}>Close</button></div>
      </div>
    </div>
  )
}

function GoodnightSheet({ recap, state = null, care = null, saved, shortcut = '', onGoodnight, onPick, onSkip, onClose, onTimeline = null }) {
  // Tonight's routine, said once: an item already named among the finished tasks isn't said again.
  const named = namedDone(recap.done)
  const tonightCare = (care?.tonight?.done || []).map((label, i) => ({ label, did: care.tonight.did[i], item: CARE_ITEMS.find(c => c.label === label) }))
    .filter(c => !(c.item?.match && named.names.some(t => c.item.match.test(t)))).map(c => c.did)
  const [night, setNight] = useState(false)
  const [badge, setBadge] = useState(saved || recap.badge)
  // A new quote each time the sheet opens, fitted to the day (lib/blobSays.js).
  const [quote] = useState(() => (recap.signals ? nextQuote(daySignals({ ...recap.signals, hour: new Date().getHours() })) : null))
  const [picking, setPicking] = useState(false)
  const [tilt, setTilt] = useState(() => (needsTiltPermission() ? 'ask' : 'none'))
  const sheet = useRef(null)
  const day = new Date(recap.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
  const go = () => { setNight(true); onGoodnight(badge) }
  const pick = (c) => { const next = { ...c, metal: badge.metal }; setBadge(next); onPick(next) }
  // Done closes the sheet and, when a Shortcut is named in settings, opens it.
  const done = () => { onClose(); if (shortcut) { try { window.location.href = shortcutLink(shortcut) } catch {} } }
  const leave = night ? onClose : onSkip
  useSheetFocus(sheet, leave, night)
  return (
    <div className="mind-scrim gn-scrim">
      <div ref={sheet} className={`mind-sheet gn-sheet ${night ? 'night' : 'dusk'}`} role="dialog" aria-modal="true" aria-label={night ? 'Goodnight' : 'Your day'} data-testid="goodnight">
        {!night ? (<>
          <div className="gn-body">
            <div className="mind-kicker">{day}</div>
            <div className="mind-title">Your day</div>
            {state && <GoodnightStrip state={state} emotionName={(id) => emotionMeta(id)?.name || id} />}
            {(recap.done.length > 0 || recap.loggedCount > 0 || tonightCare.length > 0) && (
              <div className="gn-said" data-testid="goodnight-done">
                {recap.done.length > 0 && <p>You finished {named.more ? `${named.names.join(', ')} and ${named.more} more` : careList(named.names)}.</p>}
                {/* Nothing on the timeline to name (untimed tasks, say), but things were checked off: say how many. */}
                {recap.done.length === 0 && recap.loggedCount > 0 && <p>{recap.loggedCount === 1 ? 'You checked off one item.' : `You checked off ${recap.loggedCount} items.`}</p>}
                {tonightCare.length > 0 && <p data-testid="goodnight-care">Tonight you {careList(tonightCare)}.</p>}
                {named.more > 0 && onTimeline && <button type="button" className="gs-more" data-testid="goodnight-timeline" onClick={onTimeline}>See today’s timeline</button>}
              </div>
            )}
            {recap.lift
              ? <p className="gn-lift" data-testid="goodnight-lift">{recap.lift}</p>
              : quote && <figure className="gn-quote" data-testid="goodnight-quote">
                  <blockquote>“{quote.text}”</blockquote>
                  <figcaption>{quote.who}, {quote.where}</figcaption>
                </figure>}
          </div>
          <div className="gn-choices">
            <button type="button" className="rail-log gn-no" data-testid="goodnight-skip" onClick={onSkip}>Not tonight</button>
            <button type="button" className="rail-log" data-autofocus data-testid="goodnight-go" onClick={go}>Sleep tight</button>
          </div>
        </>) : (<>
          <div className="gn-word" data-testid="goodnight-word">Sleep tight</div>
          <div className="gn-coin" data-testid="goodnight-coin"><DayCoin key={tilt} glyph={badge.glyph} metal={badge.metal} size={132} live /></div>
          <p className="gn-why" data-testid="goodnight-saved">Saved to your calendar.</p>
          {picking && <div className="gn-picks" role="group" aria-label="Symbol">
            {recap.choices.map(c => (
              <button key={c.glyph} type="button" className={`gn-pick ${c.glyph === badge.glyph ? 'on' : ''}`} aria-pressed={c.glyph === badge.glyph} onClick={() => pick(c)}>
                <Icon value={c.glyph} size={22} /><span>{c.why}</span>
              </button>
            ))}
          </div>}
          <button type="button" className="rail-log gn-done" data-autofocus data-testid="goodnight-close" data-shortcut={shortcut || undefined} onClick={done}>Done</button>
          <div className="mind-links">
            {!picking && <button type="button" className="mind-link" data-testid="goodnight-change" onClick={() => setPicking(true)}>Change symbol</button>}
            {tilt === 'ask' && <button type="button" className="mind-link" data-testid="goodnight-tilt" onClick={async () => setTilt((await askTilt()) ? 'on' : 'no')}>Enable tilt</button>}
          </div>
        </>)}
      </div>
    </div>
  )
}

// ── Tonight's report ───────────────────────────────────────────
// The day as Bloom saw it, in a few lines: the read and why, last night's
// sleep, the phone, the songs. Shown once an evening when switched on; the
// same things live in Informatics → How you're running at any time.
function NightReport({ read, today, lastNight, use, songs, onClose }) {
  const meta = STATE_META[read?.state] || STATE_META.unknown
  const why = (read?.why || []).slice(0, 4)
  const slept = lastNight && !lastNight.noSleep && Number.isFinite(lastNight.sleepMins) ? `Slept about ${hm(Math.round(lastNight.sleepMins))}${lastNight.wakeMs ? `, up around ${fmtClock(lastNight.wakeMs)}` : ''}` : lastNight?.noSleep ? 'No sleep last night' : null
  const phone = use ? `Phone: about ${hm(use.mins)} across ${use.opens} open${use.opens === 1 ? '' : 's'}${use.apps?.[0] ? `, most in ${use.apps[0].app}` : ''}` : null
  const heard = songs ? `${songs.count} song${songs.count === 1 ? '' : 's'}${songs.tracks?.[0] ? `, most played ${songs.tracks[0].track}` : ''}` : null
  return (
    <div className="mind-scrim">
      <div className="mind-sheet" role="dialog" aria-label="Tonight's report" data-testid="night-report">
        <div className="mind-sub">{new Date(today + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</div>
        <div className="mind-ask">Tonight’s report</div>
        <p className="mind-sub"><b style={{ color: meta.color }}>{read?.state && read.state !== 'unknown' ? meta.label : 'Not enough to say'}</b>{read?.state && read.state !== 'unknown' && meta.blurb ? ` · ${meta.blurb}` : ''}</p>
        {why.length > 0 && <ul className="mind-list">{why.map((w, i) => <li key={i}>{typeof w === 'string' ? w : w.text}</li>)}</ul>}
        {[slept, phone, heard].filter(Boolean).map((line, i) => <p key={i} className="mind-sub" style={{ margin: '4px 0' }}>{line}</p>)}
        <p className="mind-sub" style={{ color: 'var(--muted)', fontSize: 12 }}>The full picture is in Insights → How you’re running. This is a read from what was recorded, not a diagnosis.</p>
        <div className="mind-links"><button type="button" className="rail-log" data-testid="night-report-close" onClick={onClose}>Close</button></div>
      </div>
    </div>
  )
}

// ── "How do you feel about it?" ────────────────────────────────
function FeelingSheet({ prompt, today, options, onSave, onDid, onLater, onNever }) {
  const [value, setValue] = useState({ mood: null, emotions: [], note: '' })
  const miss = prompt.kind === 'miss'
  const items = miss ? prompt.items : [prompt.item]
  const first = items[0]
  const when = (t) => `${dayName(dayKeyOf(t.startMs), today)} ${fmtClock(t.startMs)}`
  const manyDays = new Set(items.map(i => dayKeyOf(i.startMs))).size > 1
  const shortDay = (ms) => (dayKeyOf(ms) === today ? 'Today' : new Date(ms).toLocaleDateString('en-US', { weekday: 'short' }))
  return (
    <div className="mind-scrim">
      <div className="mind-sheet" role="dialog" aria-label={miss ? 'Something you missed' : 'You were late'} data-testid={miss ? 'miss-sheet' : 'late-sheet'}>
        <div className="mind-kicker">{miss ? (items.some(i => i.study) ? 'Skipped' : 'Missed') : 'Late'}{manyDays ? '' : ` · ${when(first)}`}</div>
        <div className="mind-title">
          {miss
            ? (items.length === 1 ? `${first.title} didn’t happen.` : `${items.length} things didn’t happen.`)
            : `You got to ${first.title} ${first.lateMins} min late.`}
        </div>
        {miss && items.length > 1 && (
          <ul className="mind-list">
            {items.slice(0, 6).map(i => <li key={i.key}><span>{manyDays ? `${shortDay(i.startMs)} ` : ''}{fmtClock(i.startMs)}</span><b>{i.title}</b>
              <button type="button" className="mind-did" data-testid="did-one" aria-label={`${i.title} did happen`} onClick={() => onDid([i])}>✓ Did it</button></li>)}
            {items.length > 6 && <li><span /> and {items.length - 6} more</li>}
          </ul>
        )}
        {miss && (
          <button type="button" className="mind-did wide" data-testid="did-all" onClick={() => onDid(items)}>
            ✓ {items.length === 1 ? 'It did happen' : 'They all happened'} — tick {items.length === 1 ? 'it' : 'them'} off
          </button>
        )}
        {!miss && <div className="mind-sub">Planned for {fmtClock(first.startMs)}; Bloom saw you arrive at {fmtClock(first.arrivedMs)}.</div>}
        <div className="mind-ask">How do you feel about it?</div>
        <MoodPick value={value} onChange={setValue} options={options} whyPlaceholder="What got in the way? (only if you want to)" />
        <button type="button" className="rail-log" data-testid="feeling-save" disabled={value.mood == null} onClick={() => onSave(value)}>
          {value.mood == null ? 'Pick a cloud' : 'Save'}
        </button>
        <div className="mind-links">
          <button type="button" className="mind-link" data-testid="feeling-later" onClick={onLater}>Not now</button>
          <button type="button" className="mind-link" data-testid="feeling-never" onClick={onNever}>Don’t ask about {items.length > 1 ? 'these' : 'this'}</button>
        </div>
      </div>
    </div>
  )
}

// ── A check-in Bloom asked for ─────────────────────────────────
// ── The night routine ──────────────────────────────────────────
// All of it at once, when you start goodnight. Tap what you did.
function CareListSheet({ items, saved = {}, memory = '', onSave, onSkip }) {
  const [marks, setMarks] = useState(() => Object.fromEntries(items.map(id => [id, saved[id] ? !!saved[id].done : null])))
  const flip = (id) => setMarks(m => ({ ...m, [id]: m[id] ? false : true }))
  const ref = useRef(null)
  useSheetFocus(ref, onSkip)
  return (
    <div className="mind-scrim gn-scrim">
      <div ref={ref} className="mind-sheet" role="dialog" aria-modal="true" aria-label="Tonight" data-testid="care-list">
        <div className="mind-kicker">Night routine</div>
        <div className="mind-title">Anything to log before bed?</div>
        <div className="mind-sub">Tap what you did. You can leave the rest blank.</div>
        {memory && <div className="mind-sub" data-testid="care-memory">{memory}</div>}
        <div className="care-list" role="group" aria-label="Night routine">
          {items.map(id => careItem(id)).filter(Boolean).map(item => (
            <button key={item.id} type="button" className={`care-item ${marks[item.id] ? 'on' : ''}`} aria-pressed={!!marks[item.id]} data-testid={`care-${item.id}`} onClick={() => flip(item.id)}>
              {marks[item.id] && <span className="care-tick" aria-hidden="true">✓</span>}{item.label}
            </button>
          ))}
        </div>
        <button type="button" className="rail-log" data-autofocus data-testid="care-save" onClick={() => onSave(Object.fromEntries(items.filter(id => marks[id] || saved[id]?.done).map(id => [id, !!marks[id]])))}>Save and continue</button>
        <div className="mind-links">
          <button type="button" className="mind-link" data-testid="care-skip" onClick={onSkip}>Skip routine</button>
        </div>
      </div>
    </div>
  )
}

function NudgeSheet({ nudge, options, onSave, onLater, onNever, skipOnly = false }) {
  const [value, setValue] = useState({ mood: null, emotions: [], note: '' })
  const ref = useRef(null)
  // At bedtime it is a step in a modal flow: focus stays in it, Escape skips it.
  useSheetFocus(ref, onLater, null, skipOnly)
  return (
    <div className={`mind-scrim ${skipOnly ? 'gn-scrim' : ''}`}>
      <div ref={ref} className="mind-sheet" role="dialog" aria-modal={skipOnly || undefined} aria-label="Check in" data-testid="nudge-sheet">
        <div className="mind-kicker">{nudge.talk ? 'It’s late' : 'Check-in'}</div>
        <div className="mind-title">{nudge.talk ? 'Still up. Want to talk about it?' : 'How are you, right now?'}</div>
        {nudge.reason && <div className="mind-sub" data-testid="nudge-reason">{nudge.reason}{nudge.talk ? '' : ' Bloom is asking so you don’t have to remember to.'}</div>}
        <div style={{ height: 8 }} />
        <MoodPick value={value} onChange={setValue} options={options} whyPlaceholder={nudge.talk ? 'What’s keeping you up?' : 'Anything about it? (only if you want to)'} />
        <button type="button" className="rail-log" data-testid="nudge-save" disabled={value.mood == null} onClick={() => onSave(value)}>
          {value.mood == null ? 'Pick a cloud' : 'Save'}
        </button>
        <div className="mind-links">
          {skipOnly ? <button type="button" className="mind-link" data-autofocus data-testid="nudge-skip" onClick={onLater}>Skip check-in</button> : <>
            <button type="button" className="mind-link" data-testid="nudge-later" onClick={onLater}>Not now</button>
            <button type="button" className="mind-link" data-testid="nudge-never" onClick={onNever}>Not today</button>
          </>}
        </div>
      </div>
    </div>
  )
}

// ── "What kept you up?" ────────────────────────────────────────
function LateNightSheet({ prompt, options, myReasons = [], onSave, onLater, onNever }) {
  const night = prompt.night
  const [reasons, setReasons] = useState([])
  const [rested, setRested] = useState('')
  const [value, setValue] = useState({ mood: null, emotions: [], note: '' })
  const toggle = (id) => setReasons(r => (r.includes(id) ? r.filter(x => x !== id) : [...r, id]))
  // Your own reasons: the ones you've written before, plus any written now.
  // Saved as "my:<your words>" beside Bloom's ids.
  const [mine, setMine] = useState([])
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const own = [...new Set([...mine, ...myReasons])]
  const addOwn = () => {
    const t = draft.replace(/\s+/g, ' ').trim().slice(0, 60)
    if (t) { setMine(m => (m.includes(t) ? m : [t, ...m])); setReasons(r => (r.includes('my:' + t) ? r : [...r, 'my:' + t])) }
    setDraft(''); setAdding(false)
  }
  const ready = reasons.length > 0 || !!rested || value.mood != null
  return (
    <div className="mind-scrim">
      <div className="mind-sheet" role="dialog" aria-label="A late night" data-testid="night-sheet">
        <div className="mind-kicker">Last night{night.streak > 1 ? ` · ${night.streak} late nights in a row` : ''}</div>
        <div className="mind-title">
          {night.noSleep ? 'It looks like you didn’t sleep.' : `You were up until at least ${fmtClock(night.bedMs)}.`}
        </div>
        <div className="mind-sub">
          {night.noSleep
            ? 'Bloom saw you awake right through the night.'
            : `That’s the last sign of you from ${srcWord(night.bedSrc)}${Number.isFinite(night.sleepMins) ? `, and you were up again ${hm(night.sleepMins)} later` : ''}.`}
        </div>
        <div className="mind-ask">What kept you up? <span>pick any</span></div>
        <div className="mind-chips">
          {NIGHT_REASONS.map(r => (
            <button key={r.id} type="button" className={`mind-chip ${reasons.includes(r.id) ? 'on' : ''}`} aria-pressed={reasons.includes(r.id)}
              data-testid={`night-${r.id}`} onClick={() => toggle(r.id)}>{r.label}</button>
          ))}
          {own.map(t => (
            <button key={'my:' + t} type="button" className={`mind-chip ${reasons.includes('my:' + t) ? 'on' : ''}`} aria-pressed={reasons.includes('my:' + t)}
              data-testid="night-own" onClick={() => toggle('my:' + t)}>{t}</button>
          ))}
          {adding ? (
            <span className="mind-own">
              <input autoFocus value={draft} maxLength={60} placeholder="Your own reason" data-testid="night-own-input" aria-label="Your own reason"
                onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addOwn() } }} />
              <button type="button" className="mind-chip on" data-testid="night-own-add" onClick={addOwn}>Add</button>
            </span>
          ) : (
            <button type="button" className="mind-chip add" data-testid="night-own-open" onClick={() => setAdding(true)}>＋ Your own</button>
          )}
        </div>
        <div className="mind-ask">How do you feel on that much sleep?</div>
        <div className="mind-chips">
          {RESTED.map(r => (
            <button key={r.id} type="button" className={`mind-chip ${rested === r.id ? 'on' : ''}`} aria-pressed={rested === r.id}
              data-testid={`rested-${r.id}`} onClick={() => setRested(rested === r.id ? '' : r.id)}>{r.label}</button>
          ))}
        </div>
        <div className="mind-ask">And your mood right now? <span>optional</span></div>
        <MoodPick value={value} onChange={setValue} options={options} size={40} whyPlaceholder="Anything else about the night?" />
        <button type="button" className="rail-log" data-testid="night-save" disabled={!ready} onClick={() => onSave({ reasons, rested, ...value, mine: mine.filter(t => reasons.includes('my:' + t)) })}>
          {ready ? 'Save' : 'Pick anything above'}
        </button>
        <div className="mind-links">
          <button type="button" className="mind-link" onClick={onLater}>Not now</button>
          <button type="button" className="mind-link" data-testid="night-never" onClick={onNever}>Don’t ask about last night</button>
        </div>
      </div>
    </div>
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
function Listening({ day, any, connected, tags, onTag, suggestions = [], onSetup }) {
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
              {s.track} · {s.artist} — {s.days} {STATE_META[s.state].short} days
              <button type="button" className="mind-link inline" onClick={() => onTag(s.key, s.state)}>Call it a {STATE_META[s.state].short} song</button>
            </span>
          ))}
        </div>
      )}
      <div className="mind-note">Tap a song to say which state it goes with. Bloom then counts it on any day it plays.</div>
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
            <label>Fell asleep<input type="time" value={bed} data-testid="fix-bed" onChange={e => setBed(e.target.value)} /></label>
            <label>Got up<input type="time" value={wake} data-testid="fix-wake" onChange={e => setWake(e.target.value)} /></label>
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

function MindCard({ read, days, today, lastNight, usualBed, rules, sessions = [], web = {}, webSource = null, onWebSource, music = {}, songTags = {}, onTagSong, lastfm, musicNote, onSyncMusic, onLastfm, phases = {}, fixes = {}, nights = [], onNightFix, onPhase, onRules, onMorning, onGoodnight, liftLines = null, onLiftLines }) {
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
    { id: 'sleep', icon: '🌙', label: 'Sleep', value: night && Number.isFinite(night.sleepMins) ? hm(night.sleepMins) : night?.noSleep ? 'none' : '—', sub: night?.bedMs ? `till ${fmtClock(night.bedMs)}` : 'add times' },
    phone && { id: 'phone', icon: '📱', label: 'Phone', value: hm(phone.mins), sub: phone.apps.find(a => a.app !== 'Phone')?.app || `${phone.opens} opens` },
    songs && { id: 'songs', icon: '🎧', label: 'Songs', value: String(songs.count), sub: songs.tracks[0]?.track || '' },
    sites && { id: 'sites', icon: '🌐', label: 'Sites', value: hm(sites.mins), sub: sites.sites[0]?.name || '' },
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
                <span className="mind-tile-top"><span aria-hidden="true">{t.icon}</span>{t.label}</span>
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
              <Listening day={songs} any connected={musicOn} tags={songTags} onTag={onTagSong} suggestions={suggestTags(music, phases, songTags)} onSetup={() => setSettings('music')} />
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
            {details && <button type="button" className="mind-ghost" data-testid="mind-morning" onClick={onMorning}>☀ Morning session</button>}
            {details && (!musicOn || !webSource) && <button type="button" className="mind-ghost" data-testid="music-connect" onClick={() => { setSettings(!musicOn ? 'music' : 'web') }}>＋ Connect {[!musicOn && 'music', !webSource && 'websites'].filter(Boolean).join(' · ')}</button>}
            {<button type="button" className="mind-ghost icon" data-testid="mind-settings" aria-label={settings ? 'Hide settings' : 'Settings'} aria-expanded={settings} onClick={() => setSettings(v => !v)}>⚙ Settings</button>}
          </div>
          {settings && <MindSettings focus={settings} rules={rules} onRules={onRules} onGoodnight={onGoodnight} liftLines={liftLines} onLiftLines={onLiftLines} lastfm={lastfm} musicNote={musicNote} onSyncMusic={onSyncMusic} onLastfm={onLastfm} webSource={webSource} onWebSource={onWebSource} />}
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
function LiftWords({ liftLines, onLiftLines }) {
  const [reply, setReply] = useState('')
  const [note, setNote] = useState('')
  const have = liftLineCount(liftLines)
  const copy = async () => {
    const text = liftPrompt(liftLines)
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
function MindSettings({ rules, onRules, onGoodnight, liftLines = null, onLiftLines, lastfm, musicNote, onSyncMusic, onLastfm, webSource, onWebSource, focus = null }) {
  const [open, setOpen] = useState(typeof focus === 'string' ? focus : null)
  const panel = useRef(null)
  useEffect(() => {
    if (typeof focus !== 'string') return
    setOpen(focus)
    const t = setTimeout(() => panel.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 120)
    return () => clearTimeout(t)
  }, [focus])
  const [mantra, setMantra] = useState(rules.mantra)
  const [words, setWords] = useState(rules.studyWords.join(', '))
  const asks = ['askCheckins', 'askMissed', 'askLate', 'askBody', 'askApps', 'askLateNights'].filter(k => rules[k]).length
  const pm = rules.nightReportHour > 12 ? rules.nightReportHour - 12 : rules.nightReportHour
  const webSum = webStatus(webSource).word
  const musicSum = lastfm?.lb ? `ListenBrainz · ${lastfm.lb}` : 'Not connected'
  const go = (id) => setOpen(id)
  return (
    <div className="mind-settings" data-testid="mind-settings-panel" ref={panel}>
      <Section id="ask" open={open} onOpen={go} testid="ms-ask" title="Check-ins" summary={`${asks} of 6 on`}>
        <Toggle on={rules.askCheckins} onChange={v => onRules({ askCheckins: v })}
          more="When the day gives a reason: late phone use, long video, back from the gym, nothing logged, or up too late for tomorrow.">Mood check-ins</Toggle>
        <Toggle on={rules.askMissed} onChange={v => onRules({ askMissed: v })}>After a missed plan</Toggle>
        <Toggle on={rules.askLate} onChange={v => onRules({ askLate: v })}>When I arrive late</Toggle>
        <Toggle on={rules.askBody} onChange={v => onRules({ askBody: v })}
          more="Asks how your body feels after a low mood, or when the day shows a rough pattern: late-night phone, hours of video, little sleep, missed plans.">Body check after a rough day</Toggle>
        <Toggle on={rules.askApps} onChange={v => onRules({ askApps: v })}
          more="After 15 minutes or more in one app, Bloom asks what it was for and logs the time under that name.">Name long app sessions</Toggle>
        <Toggle on={rules.askLateNights} onChange={v => onRules({ askLateNights: v })}
          extra={<input type="time" className="mind-time" value={rules.lateAfter} aria-label="Late after" onChange={e => e.target.value && onRules({ lateAfter: e.target.value })} />}>Late nights past</Toggle>
      </Section>

      <Section id="night" open={open} onOpen={go} testid="ms-night" title="Sleep & evenings" summary={`${rules.sleepNeedHours}h sleep · goodnight ${!rules.goodnight ? 'off' : rules.wakeTime ? `up by ${fmtOffset(clockOffsetMins(rules.wakeTime))}` : 'from your schedule'}`}>
        <Toggle on={rules.goodnight} onChange={v => onRules({ goodnight: v })}
          extra={<input type="time" className="mind-time" value={rules.wakeTime} aria-label="Up by, when nothing is scheduled" data-testid="ms-wake" onChange={e => onRules({ wakeTime: e.target.value })} />}
          more="Bloom reads your schedule. If tonight has a sleep period, the blob on Today thinks “Zzz” when it starts. Otherwise it is eight and a half hours before tomorrow’s wake-up, or the morning’s first timed thing. Tap the thought for a check-in, a short recap and a calendar coin. You can start it earlier from the blob’s menu. The time here is only for mornings with nothing scheduled, or for when you’re up before your first thing. If notifications are on, you’ll get one then.">Go to sleep with Bloom</Toggle>
        <Toggle on={rules.nightWatch} onChange={v => onRules({ nightWatch: v })}
          more="Needs the website log (NextDNS) connected and goodnight on. When the time before bed is about what your night routine and tonight’s tasks still need, if the log shows an app like Claude, YouTube or Instagram in use, you get a notification with your bedtime, why, and what’s still to do. Tap it to plan the rest of the night: what comes first, and what waits in your Inbox for tomorrow. With no answer, or urgent, Bloom checks in 30 minutes later if the app is still in use. The log is read every 15 minutes, so it can come up to 30 minutes late.">Notice apps in use near bedtime</Toggle>
        <div className="mind-field" data-testid="ms-care-mins">
          <span>How long your night routine takes (minutes)</span>
          <div className="mind-care-mins">
            {BEDTIME_CARE.filter(id => rules.careItems.includes(id)).map(id => (
              <label key={id}>{CARE_TODO[id]}
                <input type="number" min={1} max={180} inputMode="numeric" className="mind-time" data-testid={`ms-care-${id}`}
                  value={rules.careMins?.[id] ?? ''} placeholder={String(CARE_MINS[id])}
                  onChange={e => { const v = e.target.value; const next = { ...(rules.careMins || {}) }; if (v === '') delete next[id]; else next[id] = Number(v); onRules({ careMins: next }) }} />
              </label>
            ))}
          </div>
        </div>
        <p className="mind-note">Blank: Bloom uses your timed tasks with that name from the last 3 weeks (3 or more), or the number shown. Used for “Still to do tonight”.</p>
        <label className="mind-field">
          <span>Shortcut to run after Done</span>
          <input type="text" value={rules.sleepShortcut} placeholder="Bloom Sleep" maxLength={60} autoCapitalize="off" autoCorrect="off" spellCheck={false} data-testid="ms-shortcut" onChange={e => onRules({ sleepShortcut: e.target.value })} />
        </label>
        <p className="mind-note" data-testid="ms-shortcut-note">Bloom can’t lock your phone. If you type the exact name of a Shortcut here, Done opens it in the Shortcuts app, and the Shortcut does what you built it to do. Leave blank for none.</p>
        {onGoodnight && <div className="mind-links left"><button type="button" className="mind-link" data-testid="ms-goodnight-now" onClick={onGoodnight}>Show tonight’s now</button></div>}
        {onLiftLines && <LiftWords liftLines={liftLines} onLiftLines={onLiftLines} />}
        <Toggle on={rules.care} onChange={v => onRules({ care: v })}
          more="In the evening the blob asks about one thing at a time, beside itself: at least 40 minutes apart, four a night at most. It learns when to ask from when you say yes.">Night routine</Toggle>
        {rules.care && <>
          <div className="care-list care-pick" role="group" aria-label="Night routine items" data-testid="ms-care-items">
            {CARE_ITEMS.map(item => {
              const on = rules.careItems.includes(item.id)
              return <button key={item.id} type="button" className={`care-item ${on ? 'on' : ''}`} aria-pressed={on}
                onClick={() => onRules({ careItems: on ? rules.careItems.filter(x => x !== item.id) : CARE_ITEMS.map(i => i.id).filter(x => x === item.id || rules.careItems.includes(x)) })}>{item.label}</button>
            })}
          </div>
          <Toggle on={rules.careNotify} onChange={v => onRules({ careNotify: v })}
            more="With Bloom closed, your phone gets the next question only, as “Night routine: Open Bloom to check in.”">Night routine notifications</Toggle>
        </>}
        <Toggle on={rules.nightReport} onChange={v => onRules({ nightReport: v })}
          more={`Once an evening, after ${pm} PM, the first time you open Bloom.`}>Nightly report</Toggle>
        <label className="mind-field">
          <span>Sleep I need, for the late-night check-in (hours)</span>
          <input type="number" min="4" max="12" value={rules.sleepNeedHours} onChange={e => onRules({ sleepNeedHours: Number(e.target.value) || 8 })} />
        </label>
        <p className="mind-note" data-testid="ms-sleep-goal">Bedtime plans and the goodnight reminder use 8½ hours.</p>
      </Section>

      <Section id="morning" open={open} onOpen={go} testid="ms-morning" title="Morning session" summary={rules.morning ? `${rules.morningMins} min${rules.music ? ' · music' : ''}` : 'Off'}>
        <Toggle on={rules.morning} onChange={v => onRules({ morning: v })}>Offer it when I get up</Toggle>
        <Toggle on={rules.music} onChange={v => onRules({ music: v })}>With music</Toggle>
        <label className="mind-field">
          <span>Minutes</span>
          <input type="number" min="1" max="60" value={rules.morningMins} onChange={e => onRules({ morningMins: Number(e.target.value) || 10 })} />
        </label>
        <label className="mind-field wide">
          <span>Mantra</span>
          <textarea rows={3} value={mantra} onChange={e => setMantra(e.target.value)} onBlur={() => onRules({ mantra })} />
        </label>
      </Section>

      <Section id="places" open={open} onOpen={go} testid="ms-places" title="Places & study" summary={rules.logPlaces ? 'Logging places' : 'Places off'}>
        <Toggle on={rules.logPlaces} onChange={v => onRules({ logPlaces: v })}
          more="Time at places like a gym or a restaurant goes in as an activity.">Log time at places</Toggle>
        <label className="mind-field wide">
          <span>Study words <i className="ms-hint">a missed task with one counts as skipped study</i></span>
          <input type="text" value={words} onChange={e => setWords(e.target.value)}
            onBlur={() => onRules({ studyWords: words.split(',').map(w => w.trim()).filter(Boolean) })} />
        </label>
      </Section>

      <Section id="web" open={open} onOpen={go} title="Websites" summary={webSum} testid="web-head">
        <WebConnect source={webSource} onSave={onWebSource} />
      </Section>

      <Section id="music" open={open} onOpen={go} title="Music" summary={musicSum} testid="music-head">
        <MusicConnect lb={lastfm?.lb || ''} note={musicNote} onSave={(lb) => onLastfm({ lb })} onSync={onSyncMusic} />
      </Section>
    </div>
  )
}
