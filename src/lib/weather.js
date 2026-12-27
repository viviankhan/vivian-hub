// src/lib/weather.js
// ─────────────────────────────────────────────────────────────
// The weather, and what it means for the day: when it's wet, how cold it feels
// while you're up, what to wear, and what drifts across the app.
//
// The forecast is Open-Meteo's (open-meteo.com: free for personal use, no key,
// credit asked for, and given wherever it's shown). lib/weatherStore.js fetches
// it and keeps it. Temperatures are kept in °C and wind in km/h, as they come;
// they turn into your units only when shown.
//
//   forecastUrl   what is asked: a place rounded to about 11 km, and nothing else
//   readForecast  the answer, as { at, hours, sun }
//   pastUrl       the days already gone, up to about 3 months back
//   readPast      that answer, as { date: { sun, hi, wet, snow } }: minutes of sun, warmest °C, mm, cm
//   weatherSpot   where to ask about: where you last were, or home
//   nowWeather    this moment
//   dayWeather    a stretch of hours: warmest, coldest, wet spells, wind, sun
//   whatToWear    pieces for it, each with the reason
//
// Pure: tests/weather.test.mjs.
// ─────────────────────────────────────────────────────────────
const HOUR = 3600000
const num = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v))
const keyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export const CREDIT = { text: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' }

const HOURLY = ['temperature_2m', 'apparent_temperature', 'precipitation_probability', 'precipitation', 'snowfall', 'weather_code', 'cloud_cover', 'wind_speed_10m', 'wind_gusts_10m', 'uv_index', 'is_day']
export const roundSpot = ({ lat, lng }) => ({ lat: Math.round(lat * 10) / 10, lng: Math.round(lng * 10) / 10 })
export function forecastUrl(spot) {
  const { lat, lng } = roundSpot(spot)
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&hourly=${HOURLY.join(',')}&daily=sunrise,sunset&timeformat=unixtime&timezone=auto&past_days=3&forecast_days=7`
}
export function readForecast(json, at = Date.now()) {
  const h = json?.hourly
  if (!Array.isArray(h?.time) || !h.time.length) return null
  const col = (k, i) => num(h[k]?.[i])
  const hours = h.time.map((t, i) => ({
    ms: t * 1000, temp: col('temperature_2m', i), feels: col('apparent_temperature', i) ?? col('temperature_2m', i),
    pop: col('precipitation_probability', i), wet: col('precipitation', i) || 0, snow: col('snowfall', i) || 0, code: col('weather_code', i),
    cloud: col('cloud_cover', i), wind: col('wind_speed_10m', i) || 0, gust: col('wind_gusts_10m', i) || 0, uv: col('uv_index', i) || 0, day: col('is_day', i) !== 0,
  })).filter(x => Number.isFinite(x.ms) && x.temp != null)
  if (!hours.length) return null
  const sun = {}
  for (const [i, r] of (json.daily?.sunrise || []).entries()) { const set = json.daily.sunset?.[i]; if (r > 0 && set > 0) sun[keyOf(r * 1000)] = { rise: r * 1000, set: set * 1000 } }
  return { at, hours, sun }
}

export const PAST_DAYS = 90
export function pastUrl(spot, days = PAST_DAYS) {
  const { lat, lng } = roundSpot(spot)
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&daily=temperature_2m_max,sunshine_duration,precipitation_sum,snowfall_sum&timezone=auto&past_days=${Math.max(1, Math.min(PAST_DAYS, Math.round(days)))}&forecast_days=1`
}
// Only days that are over, and only ones with every number.
export function readPast(json, today) {
  const d = json?.daily, out = {}
  for (const [i, date] of (Array.isArray(d?.time) ? d.time : []).entries()) {
    const sun = num(d.sunshine_duration?.[i]), hi = num(d.temperature_2m_max?.[i]), wet = num(d.precipitation_sum?.[i])
    if (date < today && sun != null && hi != null && wet != null) out[date] = { sun: Math.round(sun / 60), hi, wet, snow: num(d.snowfall_sum?.[i]) || 0 }
  }
  return out
}

// Where to ask about. Where you last were beats home, as long as that is from
// the last half day; a place you gave by hand comes last.
export function weatherSpot({ stops = [], home = null, saved = [], given = null, now = Date.now() } = {}) {
  const has = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng)
  const last = [...(stops || [])].reverse().find(s => has(s) && !s.trip)
  if (last && now - (last.end ?? now) < 12 * HOUR) return { ...roundSpot(last), from: 'here' }
  if (has(home)) return { ...roundSpot(home), from: 'home' }
  const own = (saved || []).find(p => has(p) && (p.kind === 'home' || /^\s*home\b/i.test(p.name || '')))
  if (own) return { ...roundSpot(own), from: 'home' }
  return has(given) ? { ...roundSpot(given), from: 'given' } : null
}

// ── One hour ──────────────────────────────────────────────────
// The numbers are the WMO codes Open-Meteo lists in its docs.
const ICE = [56, 57, 66, 67], SNOW = [71, 73, 75, 77, 85, 86]
export function skyKind(code) {
  if (code == null) return null
  if (code <= 1) return 'clear'
  if (code === 2) return 'partly'
  if (code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if (ICE.includes(code)) return 'ice'
  if (SNOW.includes(code)) return 'snow'
  if (code >= 95) return 'storm'
  if (code >= 51 && code <= 82) return 'rain'
  return null
}
const WET = ['rain', 'ice', 'snow', 'storm']
export const isWetKind = (k) => WET.includes(k)
// Only counted as wet when it's likely enough to dress for.
function wetHour(h) {
  const kind = skyKind(h.code), likely = h.pop == null ? 100 : h.pop
  if (isWetKind(kind) && likely >= 40) return kind
  if (likely >= 55 && h.wet >= 0.1) return h.snow > 0 ? 'snow' : 'rain'
  return null
}
export const isWindy = (h) => h.gust >= 50 || h.wind >= 32

// An hour's rain is what fell in the hour before it, so what is falling now is
// on the coming hour's row; the temperature is the nearest hour's.
export function nowWeather(fc, now = Date.now()) {
  if (!fc) return null
  const near = fc.hours.reduce((a, b) => (Math.abs(b.ms - now) < Math.abs(a.ms - now) ? b : a))
  if (Math.abs(near.ms - now) > 1.5 * HOUR) return null
  const next = fc.hours.find(h => h.ms > now) || near
  const wet = isWetKind(skyKind(next.code)) && (next.pop == null || next.pop >= 40) ? skyKind(next.code) : null
  const dry = [skyKind(near.code), skyKind(next.code)].find(k => k && !isWetKind(k)) || 'cloudy'
  return { temp: near.temp, feels: near.feels, kind: wet || dry, day: near.day, windy: isWindy(near), heavy: wet ? next.wet >= 2.5 || next.snow >= 1 : false, cloud: near.cloud }
}

// ── A stretch of the day ──────────────────────────────────────
export function dayWeather(fc, from, to) {
  if (!fc) return null
  const rows = fc.hours.filter(h => h.ms >= from - HOUR / 2 && h.ms <= to)
  if (rows.length < 2) return null
  const of = (k) => rows.map(r => r[k])
  const spells = []
  for (const h of fc.hours.filter(h => h.ms > from && h.ms - HOUR < to)) {
    const kind = wetHour(h); if (!kind) continue
    const s = Math.max(from, h.ms - HOUR), e = h.ms, last = spells.at(-1)
    if (last && s - last.e <= HOUR) { last.e = e; last.kinds.push(kind); last.wet += h.wet; last.snow += h.snow; last.pop = Math.max(last.pop, h.pop ?? 0) }
    else spells.push({ s, e, kinds: [kind], wet: h.wet, snow: h.snow, pop: h.pop ?? 0 })
  }
  const RANK = ['storm', 'ice', 'snow', 'rain']
  const wet = spells.map(({ kinds, ...x }) => ({ ...x, kind: RANK.find(k => kinds.includes(k)) }))
  const count = {}
  for (const h of rows) { const k = skyKind(h.code); if (k && !isWetKind(k)) count[k] = (count[k] || 0) + 1 }
  const dry = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || 'cloudy'
  const most = [...wet].sort((a, b) => (b.e - b.s) - (a.e - a.s))[0]
  return {
    from, to, lo: Math.min(...of('temp')), hi: Math.max(...of('temp')), feelsLo: Math.min(...of('feels')), feelsHi: Math.max(...of('feels')),
    wet, kind: most ? most.kind : dry, windy: rows.filter(isWindy).length >= 2, gust: Math.max(...of('gust')), uv: Math.max(...of('uv')),
    rain: wet.reduce((n, w) => n + w.wet, 0), snow: wet.reduce((n, w) => n + w.snow, 0),
  }
}
// The hours you're likely up and about on a day: from now, or from 7, to 10 PM.
export function dayHours(date, now = Date.now()) {
  const at = (h) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).getTime()
  const from = keyOf(now) === date ? Math.max(now, at(5)) : at(7)
  return from > at(20) ? [from, from + 4 * HOUR] : [from, at(22)]
}
export const wetAt = (day, ms, around = HOUR / 2) => day?.wet.find(w => ms >= w.s - around && ms <= w.e + around) || null

// ── In words ──────────────────────────────────────────────────
export const usesF = (units, zone = '') => (units === 'F' ? true : units === 'C' ? false : /^(America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Detroit|Boise|Juneau|Indiana|Kentucky|North_Dakota)|Pacific\/Honolulu|US\/)/.test(zone))
export const degrees = (c, f) => `${Math.round(f ? c * 9 / 5 + 32 : c)}°`.replace(/^-0°/, '0°')
export const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '').replace(/\u202f/g, ' ')
export const KIND_WORD = { clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog', rain: 'Rain', ice: 'Freezing rain', snow: 'Snow', storm: 'Thunderstorms' }
export function wetWords(w, { now = 0 } = {}) {
  const start = w.s <= now + 5 * 60000, end = clock(w.e)
  return start ? `${KIND_WORD[w.kind]} until about ${end}` : `${KIND_WORD[w.kind]} from about ${clock(w.s)} to ${end}`
}
export function dayWords(day, { f, now = 0 } = {}) {
  if (!day) return []
  const lo = degrees(day.feelsLo, f), hi = degrees(day.feelsHi, f), out = []
  out.push(day.wet.length ? day.wet.slice(0, 2).map((w, i) => (i ? wetWords(w, { now }).replace(/^./, c => c.toLowerCase()) : wetWords(w, { now }))).join(', then ') : KIND_WORD[day.kind])
  out.push(lo === hi ? `Feels like ${lo}` : `Feels like ${lo} to ${hi}`)
  if (day.windy) out.push('Windy')
  return out
}

// ── What to wear ──────────────────────────────────────────────
// `lean` is yours: 'cold' if you get cold easily, 'warm' if you run warm.
// `never` are pieces you've been shown several times and never picked.
export const PIECES = {
  coat: 'Winter coat', jacket: 'Jacket', raincoat: 'Rain jacket', sweater: 'Sweater', longsleeve: 'Long sleeves', tee: 'T-shirt',
  trousers: 'Pants', shorts: 'Shorts', skirt: 'Skirt', dress: 'Dress', boots: 'Snow boots', rainboots: 'Rain boots', shoes: 'Shoes', sandals: 'Sandals',
  hat: 'Warm hat', gloves: 'Gloves', scarf: 'Scarf', umbrella: 'Umbrella', sunglasses: 'Sunglasses', sunhat: 'Sun hat', sunscreen: 'Sunscreen',
}
export function whatToWear(day, { lean = '', never = [], f = true } = {}) {
  if (!day) return []
  const by = lean === 'cold' ? -3 : lean === 'warm' ? 3 : 0, lo = day.feelsLo + by, hi = day.feelsHi + by, out = []
  const feels = `Feels like ${degrees(day.feelsLo, f)} at the coldest`
  const add = (id, why) => { if (!out.some(x => x.id === id)) out.push({ id, name: PIECES[id], why }) }
  const wet = day.wet[0], when = (k) => { const w = day.wet.find(x => k.includes(x.kind)); return w ? wetWords(w) : '' }
  const rain = day.wet.some(w => w.kind === 'rain' || w.kind === 'storm' || w.kind === 'ice'), snow = day.wet.some(w => w.kind === 'snow')
  if (lo <= 4) add('coat', feels)
  else if (lo <= 13) add(rain ? 'raincoat' : 'jacket', rain ? when(['rain', 'storm', 'ice']) : feels)
  if (lo <= 10) add('sweater', lo <= 4 ? 'Under the coat' : feels)
  else if (lo <= 18) add('longsleeve', feels)
  if (hi >= 20) add('tee', `Feels like ${degrees(day.feelsHi, f)} at the warmest`)
  if (hi >= 26) add('shorts', `Feels like ${degrees(day.feelsHi, f)} at the warmest`)
  if (rain) add(day.gust >= 50 ? 'raincoat' : 'umbrella', day.gust >= 50 ? 'Rain with strong gusts' : when(['rain', 'storm', 'ice']))
  if (snow && day.snow >= .5) add('boots', when(['snow']))
  else if (wet?.kind === 'ice') add('boots', when(['ice']))
  else if (rain && day.rain >= 5) add('rainboots', 'A lot of rain')
  if (lo <= 2) add('hat', feels)
  if (lo <= 2) add('gloves', feels)
  if (lo <= -5) add('scarf', feels)
  if (day.uv >= 3) add('sunglasses', `UV index up to ${Math.round(day.uv)}`)
  if (day.uv >= 6) { add('sunscreen', `UV index up to ${Math.round(day.uv)}`); add('sunhat', `UV index up to ${Math.round(day.uv)}`) }
  return out.filter(x => !never.includes(x.id)).slice(0, 7)
}

// The one line under the clothes. ahead: it is about tomorrow.
export function wearLine(day, { lean = '', ahead = false } = {}) {
  if (!day) return ''
  const by = lean === 'cold' ? -3 : lean === 'warm' ? 3 : 0, lo = day.feelsLo + by, hi = day.feelsHi + by, has = (...k) => day.wet.some(w => k.includes(w.kind))
  const [now, then] = has('ice') ? ['Icy out. Wear good boots', 'Good boots tomorrow'] : lo <= 4 ? ['Dress warm. Layer up', 'Layer up tomorrow']
    : has('rain', 'storm') ? (day.gust >= 50 ? ['Rain jacket today', 'Rain jacket tomorrow'] : ['Bring an umbrella', 'An umbrella tomorrow'])
    : hi >= 26 ? (day.uv >= 6 ? ['Dress light. Sunscreen too', 'Dress light tomorrow'] : ['Dress light', 'Dress light tomorrow']) : lo <= 13 ? ['Bring a jacket', 'A jacket tomorrow'] : ['Easy layers today', 'Easy layers tomorrow']
  return ahead ? then : now
}
