// The weather and what it means for the day (src/lib/weather.js).
import * as W from '../src/lib/weather.js'
let fail = 0
const ok = (n, c, got) => { console.log(`${c ? '✓' : '✗'} ${n}${c ? '' : ' — got ' + JSON.stringify(got)}`); if (!c) fail++ }
const T = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
// Two made-up days, an hour a row, in the shape Open-Meteo answers.
const make = (row, from = T(27, 0), n = 48) => {
  const hourly = { time: [], temperature_2m: [], apparent_temperature: [], precipitation_probability: [], precipitation: [], snowfall: [], weather_code: [], cloud_cover: [], wind_speed_10m: [], wind_gusts_10m: [], uv_index: [], is_day: [] }
  for (let i = 0; i < n; i++) { const ms = from + i * 3600000, r = { t: 5, f: 2, p: 0, w: 0, s: 0, c: 3, cl: 90, v: 8, g: 15, u: 0, d: 1, ...row(new Date(ms).getHours(), i) }
    hourly.time.push(ms / 1000); hourly.temperature_2m.push(r.t); hourly.apparent_temperature.push(r.f); hourly.precipitation_probability.push(r.p); hourly.precipitation.push(r.w); hourly.snowfall.push(r.s); hourly.weather_code.push(r.c); hourly.cloud_cover.push(r.cl); hourly.wind_speed_10m.push(r.v); hourly.wind_gusts_10m.push(r.g); hourly.uv_index.push(r.u); hourly.is_day.push(r.d) }
  return W.readForecast({ hourly, daily: { sunrise: [T(27, 7, 46) / 1000], sunset: [T(27, 16, 38) / 1000] } }, T(27, 7))
}
const wear = (d, o) => W.whatToWear(d, o).map(x => x.id)
const url = W.forecastUrl({ lat: 44.95001, lng: -93.10002 })
ok('only a rounded place is asked about', /latitude=45&longitude=-93\.1&/.test(url) && !/44\.95|93\.10002/.test(url), url)
ok('an answer that isn’t one is nothing', W.readForecast({ error: true }) === null && W.readForecast(null) === null)
const snow = make(h => ({ t: h < 12 ? -6 : -3, f: h < 12 ? -11 : -7, ...(h >= 10 && h <= 13 ? { c: 73, p: 80, w: .6, s: .5 } : {}) }))
ok('sunrise by its day', snow.sun['2026-12-27'].rise === T(27, 7, 46), snow.sun)
const day = W.dayWeather(snow, T(27, 7), T(27, 22))
ok('an hour’s snow is what fell in the hour before it, so 9 to 1', day.wet.length === 1 && day.wet[0].s === T(27, 9) && day.wet[0].e === T(27, 13) && day.wet[0].kind === 'snow', day.wet)
ok('said in words, in °F', W.dayWords(day, { f: true }).join(' | ') === 'Snow from about 9 AM to 1 PM | Feels like 12° to 19°', W.dayWords(day, { f: true }))
ok('once it’s falling, only when it stops', W.dayWords(W.dayWeather(snow, T(27, 11), T(27, 22)), { f: false, now: T(27, 11) })[0] === 'Snow until about 1 PM')
ok('a cold snowy day: coat, boots, hat, gloves, scarf', ['coat', 'boots', 'hat', 'gloves', 'scarf'].every(x => wear(day).includes(x)) && !wear(day).includes('umbrella'), wear(day))
ok('each with a reason from the forecast', W.whatToWear(day, { f: true })[0].why === 'Feels like 12° at the coldest', W.whatToWear(day)[0])
const at11 = W.nowWeather(snow, T(27, 11, 20))
ok('snowing at 11:20', at11.kind === 'snow', at11)
ok('not at 3', W.nowWeather(snow, T(27, 15)).kind === 'cloudy')
ok('a forecast that has run out says nothing', W.nowWeather(snow, T(30, 9)) === null && W.dayWeather(snow, T(30, 7), T(30, 22)) === null)
const hot = W.dayWeather(make(() => ({ t: 30, f: 32, c: 0, u: 8 })), T(27, 7), T(27, 22))
ok('hot and bright', ['tee', 'shorts', 'sunglasses', 'sunscreen', 'sunhat'].every(x => wear(hot).includes(x)) && !wear(hot).includes('jacket'), wear(hot))
const rain = (g) => W.dayWeather(make(h => ({ t: 12, f: 10, g, ...(h >= 14 && h < 18 ? { c: 61, p: 70, w: 2 } : {}) })), T(27, 7), T(27, 22))
ok('rain: an umbrella', wear(rain(20)).includes('umbrella') && wear(rain(20)).includes('raincoat'), wear(rain(20)))
ok('strong gusts: a rain jacket and no umbrella', !wear(rain(60)).includes('umbrella') && wear(rain(60)).includes('raincoat'), wear(rain(60)))
const maybe = W.dayWeather(make(() => ({ c: 61, p: 20, w: .1 })), T(27, 7), T(27, 22))
ok('a small chance isn’t called rain', maybe.wet.length === 0 && !wear(maybe).includes('umbrella'), maybe)
const mild = W.dayWeather(make(() => ({ t: 15, f: 15 })), T(27, 7), T(27, 22))
ok('if you get cold easily, a jacket sooner', !wear(mild).includes('jacket') && wear(mild, { lean: 'cold' }).includes('jacket'), [wear(mild), wear(mild, { lean: 'cold' })])
ok('a piece you never pick is left out', !wear(day, { never: ['scarf'] }).includes('scarf'))
const here = { lat: 44.95, lng: -93.10, start: T(27, 6), end: null }, home = { lat: 43.1, lng: -89.5 }
ok('where you are beats home', W.weatherSpot({ stops: [here], home, now: T(27, 8) }).from === 'here')
ok('an old stop doesn’t', W.weatherSpot({ stops: [{ ...here, end: T(26, 8) }], home, now: T(27, 8) }).from === 'home')
ok('nothing known, nothing guessed', W.weatherSpot({ now: 1 }) === null)
ok('°F in the US, °C elsewhere, or as you chose', W.usesF('', 'America/Chicago') && !W.usesF('', 'Europe/London') && !W.usesF('', 'America/Toronto') && !W.usesF('C', 'America/Chicago'))
const past = W.pastUrl({ lat: 44.95001, lng: -93.10002 }, 400)
ok('days gone by: a rounded place, and no further back than it goes', /latitude=45&longitude=-93\.1&/.test(past) && /past_days=90&/.test(past), past)
const gone = W.readPast({ daily: { time: ['2026-12-25', '2026-12-26', '2026-12-27'], sunshine_duration: [7200, null, 60], temperature_2m_max: [3, 4, 5], precipitation_sum: [0, 1, 1], snowfall_sum: [null, 0, 0] } }, '2026-12-27')
ok('only a day that’s over, with every number', JSON.stringify(gone) === JSON.stringify({ '2026-12-25': { sun: 120, hi: 3, wet: 0, snow: 0 } }), gone)
ok('an answer that isn’t one has no days', Object.keys(W.readPast({ error: true }, '2026-12-27')).length === 0)
ok('no minus zero', W.degrees(-.3, false) === '0°')
if (fail) { console.log(`\n${fail} failed`); process.exit(1) } else console.log('\nall passed')
