// The forecast, shared by everything that shows weather (lib/weather.js says
// what it means). Asked for once an hour while Bloom is on screen, kept on this
// device, and still used for a while when there's no connection. Only a place
// rounded to about 11 km is sent, straight from the phone to Open-Meteo.
import { useSyncExternalStore } from 'react'
import { forecastUrl, pastUrl, readForecast, readPast, PAST_DAYS } from './weather.js'
import { dbGet, dbSet } from './storage.js'

const KEY = 'bloom_weather', GIVEN = 'bloom_weather_spot', FRESH = 60 * 60000, RETRY = 10 * 60000, OLD = 18 * 3600000
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
const write = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k) } catch {} }

const listeners = new Set()
const saved = read(KEY)
// { on, spot, fc, state: 'off' | 'nowhere' | 'waiting' | 'ok' | 'failed' }
let store = { on: false, spot: null, fc: null, state: 'off' }
let kept = saved?.fc?.hours ? saved : null, tried = 0, asking = null
const set = (next) => { store = { ...store, ...next }; listeners.forEach(fn => fn()) }
const same = (a, b) => !!a && !!b && a.lat === b.lat && a.lng === b.lng

export const useWeather = () => useSyncExternalStore(fn => { listeners.add(fn); return () => listeners.delete(fn) }, () => store)
export const givenSpot = () => read(GIVEN)
export const giveSpot = (spot) => write(GIVEN, spot)

// Called on every tick with where to ask about; does nothing until it's due.
export async function keepWeather({ on, spot, now = Date.now() }) {
  if (!on) { if (store.state !== 'off') set({ on: false, spot: null, fc: null, state: 'off' }); return }
  if (!spot) { if (store.state !== 'nowhere') set({ on: true, spot: null, fc: null, state: 'nowhere' }); return }
  const moved = !same(spot, store.spot)
  const have = kept && same(kept.spot, spot) && now - kept.fc.at < OLD ? kept.fc : null
  if (moved || store.state === 'off' || store.state === 'nowhere') { tried = 0; set({ on: true, spot, fc: have, state: have ? 'ok' : 'waiting' }) }
  else if (store.fc && !have) set({ fc: null, state: 'waiting' })
  if ((have && now - have.at < FRESH) || (now - tried < RETRY && now >= tried) || asking || (typeof document !== 'undefined' && document.hidden)) return
  tried = now
  asking = fetch(forecastUrl(spot), { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(r => (r.ok ? r.json() : null)).then(j => readForecast(j, now)).catch(() => null)
  const fc = await asking; asking = null
  if (!store.on || !same(store.spot, spot)) { tried = 0; return }
  if (fc) { kept = { spot: { lat: spot.lat, lng: spot.lng }, fc }; write(KEY, kept); set({ fc, state: 'ok' }) }
  else if (!store.fc) set({ state: 'failed' })
}

// What each day that's over was like, for Insights. The first time it asks for as far
// back as it can; after that only for the days since. A day once kept stays as it was,
// since you may have been somewhere else by then. → { date: { sun, hi, wet, snow } }
let looked = ''
export async function pastWeather({ spot, today }) {
  const v = await dbGet('weather_days'), had = v && typeof v === 'object' ? v : {}
  const last = Object.keys(had).sort().at(-1), gap = last ? Math.round((Date.parse(today + 'T12:00:00Z') - Date.parse(last + 'T12:00:00Z')) / 86400000) : PAST_DAYS
  if (!spot || gap <= 1 || looked === today) return had
  looked = today
  const got = await fetch(pastUrl(spot, gap), { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(r => (r.ok ? r.json() : null)).then(j => readPast(j, today)).catch(() => ({}))
  if (!Object.keys(got).length) { looked = ''; return had }
  const all = { ...got, ...had }
  dbSet('weather_days', all).catch(() => {})
  return all
}
