// src/components/PlacesInsights.jsx
// ─────────────────────────────────────────────────────────────
// Insights → Places: where your time went over the page's timeframe, from the
// iPhone check-ins (and what the open app saw). One card per question:
//   • Where — a globe that opens into a street map (TravelMap.jsx), and under
//     it each place, with what you did and logged there, or each route.
//   • Day by day — each day's stops in order, so "what did Tuesday look like"
//     reads straight off the page.
// The arithmetic is lib/placeInsights.js and lib/travels.js; this file only lays it out.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from 'react'
import { getVisits, VISITS_EVENT } from '../lib/visits.js'
import { placeInsights } from '../lib/placeInsights.js'
import { travels, timedActivities } from '../lib/travels.js'
import { rated } from '../lib/ratingWords.js'
import { modeMeta, tripMode } from '../lib/ride.js'
import { spotName, PLACE_NAMES_EVENT } from '../lib/placeNames.js'
import { splitTimePrefix } from '../lib/occurrences.js'
import TravelMap from './TravelMap.jsx'

export function fmtHM(mins) {
  const m = Math.round(mins); if (m < 60) return `${m}m`
  const h = Math.floor(m / 60), r = m % 60
  return r ? `${h}h ${r}m` : `${h}h`
}
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dayLabel = (key) => new Date(key + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

// Your stays, kept fresh as check-ins arrive and the open app logs more.
function useStays() {
  const [stays, setStays] = useState(() => getVisits())
  useEffect(() => {
    const h = () => setStays(getVisits())
    window.addEventListener(VISITS_EVENT, h)
    return () => window.removeEventListener(VISITS_EVENT, h)
  }, [])
  return stays
}

// The headline numbers, for the tiles at the top of Insights.
export function usePlaceInsights({ placeStops = [], checkins = [], fromKey, toKey }) {
  const stays = useStays()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t) }, [])
  return useMemo(() => placeInsights({
    stays,
    elsewhere: (placeStops || []).filter(s => !s.key),
    checkins, fromKey, toKey, now,
  }), [stays, placeStops, checkins, fromKey, toKey, now])
}

// Where you were and how you got between, for any days asked for (`from` and
// `to` as YYYY-MM-DD, or neither for the 28 days of check-ins Bloom reads).
// Ask uses it too (lib/placeAnswer.js).
export function useTravels({ stops = [], checkins = [], episodes = [], effects = [], commitments = [], recurringTasks = [], completions = {}, timeLogs = [] }) {
  const stays = useStays(), [named, setNamed] = useState(0)
  useEffect(() => { const h = () => setNamed(n => n + 1); window.addEventListener(PLACE_NAMES_EVENT, h); return () => window.removeEventListener(PLACE_NAMES_EVENT, h) }, [])
  const activities = useMemo(() => timedActivities({ commitments, recurringTasks, completions, timeLogs, split: splitTimePrefix }), [commitments, recurringTasks, completions, timeLogs])
  return useMemo(() => {
    // What the open app saw counts only where the phone's own check-ins say nothing.
    const seen = stays.filter(v => !v.checkin && !stops.some(s => s.start < v.end && (s.end ?? Infinity) > v.start)), all = [...stops, ...seen], kept = new Map()
    return (from, to) => {
      const id = `${from}|${to}`
      if (!kept.has(id)) {
        const now = Date.now(), tonight = new Date(now).setHours(24, 0, 0, 0), a = from ? new Date(from + 'T00:00:00').getTime() : now - 28 * 86400000, b = to ? new Date(new Date(to + 'T12:00:00').setHours(24, 0, 0, 0)).getTime() : tonight
        kept.set(id, travels({ stops: all, checkins, activities, episodes, effects, from: a, to: b, now, nameOf: spotName, modeOf: tripMode }))
      }
      return kept.get(id)
    }
  }, [stops, stays, checkins, activities, episodes, effects, named])   // eslint-disable-line react-hooks/exhaustive-deps
}

const placeName = (p) => p.name || 'Unnamed spot'
const MODES = { car: ['drive', 'drives'], walk: ['walk', 'walks'], bus: ['bus ride', 'bus rides'], bike: ['bike ride', 'bike rides'], train: ['train ride', 'train rides'] }

// What was recorded while you were there. Beside it, the same thing everywhere
// else, when both have enough check-ins to compare.
function AboutPlace({ p }) {
  const rate = [['mood', 'Mood'], ['energy', 'Energy'], ['body', 'Body']].filter(([k]) => p[k])
  const some = (list) => list.slice(0, 5).map(x => <span key={x.what}>{x.what}{x.n > 1 ? ` ×${x.n}` : ''}</span>)
  return (
    <div className="tr-about" data-testid="place-about">
      {rate.map(([k, word]) => <div key={k}><b>{word}</b><p><span>{rated(p[k].avg, k)}</span><small>{p[k].n} check-in{p[k].n === 1 ? '' : 's'}{p[k].elsewhere != null ? ` · elsewhere ${rated(p[k].elsewhere, k)}` : ''}</small></p></div>)}
      {p.doing.length > 0 && <div><b>Did</b><p>{some(p.doing)}</p></div>}
      {p.symptoms.length > 0 && <div><b>Began here</b><p>{some(p.symptoms)}</p></div>}
      {!rate.length && !p.doing.length && !p.symptoms.length && <div><p>Nothing was logged while you were here.</p></div>}
    </div>
  )
}

function Travel({ data, phrase, cut, near }) {
  const [tab, setTab] = useState('places'), [picked, setPicked] = useState(null), [all, setAll] = useState(false)
  const { places, routes } = data, most = Math.max(1, ...places.map(p => p.mins)), trips = Math.max(1, ...routes.map(r => r.n))
  const show = (id) => { setPicked(id); if (id) { const isPlace = places.some(p => p.id === id); setTab(isPlace ? 'places' : 'routes'); if (isPlace && places.findIndex(p => p.id === id) > 5) setAll(true) } }
  const rows = tab === 'places' ? places : routes, shown = all ? rows : rows.slice(0, 6)
  return (
    <section className="in-card tr-card" data-testid="places-where">
      <TravelMap data={data} picked={picked} onPick={show} near={near} />
      <div className="tr-tabs" role="group" aria-label="What to list">
        {[['places', 'Places'], ['routes', 'Routes']].map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} data-testid={`tr-${id}`} onClick={() => { setTab(id); setPicked(null); setAll(false) }}>{label}</button>)}
      </div>
      {cut && <p className="tr-none" data-testid="tr-cut">This covers the last 28 days.</p>}
      {tab === 'routes' && !routes.length && <p className="tr-none">No trips between two places {phrase}.</p>}
      {shown.map(r => {
        const on = picked === r.id, place = tab === 'places'
        const how = place ? '' : Object.entries(r.modes).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${n} ${MODES[m] ? MODES[m][n === 1 ? 0 : 1] : modeMeta(m).label}`).join(', ')
        return (
          <div key={r.id} className={`tr-row ${on ? 'on' : ''}`}>
            <button type="button" aria-expanded={place ? on : undefined} aria-pressed={place ? undefined : on} data-testid={place ? 'place-row' : 'route-row'} onClick={() => show(on ? null : r.id)}>
              <span className="tr-name">{place ? placeName(r) : <>{placeName(r.a)} ↔ {placeName(r.b)}</>}</span>
              <span className="tr-much">{place ? fmtHM(r.mins) : `${r.n} trip${r.n === 1 ? '' : 's'}`}</span>
              <i style={{ width: `${100 * (place ? r.mins / most : r.n / trips)}%` }} />
              <small>{place ? `${r.visits} visit${r.visits === 1 ? '' : 's'} · ${r.days} day${r.days === 1 ? '' : 's'}${r.here ? ' · here now' : ''}` : [r.mins && `usually ${fmtHM(r.mins)}`, how].filter(Boolean).join(' · ')}</small>
            </button>
            {on && place && <AboutPlace p={r} />}
          </div>
        )
      })}
      {rows.length > 6 && <button type="button" className="tr-more" onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </section>
  )
}

export default function PlacesInsights({ data, travel = null, cut = false, near = null, phrase, onSetUp }) {
  const [openDay, setOpenDay] = useState(null)
  const { places, byDay } = data

  if (!places.length && !travel?.places.length) {
    return (
      <section className="in-card" data-testid="places-empty">
        <div className="in-card-head"><h3 className="serif">Where you were</h3></div>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
          No check-ins {phrase}. Your iPhone automations send one each time you arrive at or leave a place, and they show up here as hours at each place.
          {onSetUp && <> <button type="button" className="in-pill" style={{ marginLeft: 4 }} onClick={onSetUp}>Set up check-ins</button></>}
        </p>
      </section>
    )
  }

  return (
    <>
      {travel?.places.length > 0 && <Travel data={travel} phrase={phrase} cut={cut} near={near} />}

      <section className="in-card" data-testid="places-days">
        <div className="in-card-head"><h3 className="serif">Day by day</h3></div>
        {byDay.map(({ date, stops }) => {
          const open = openDay === date || byDay.length === 1
          const sum = stops.reduce((a, s) => a + s.mins, 0)
          const named = [...new Set(stops.filter(s => !/^Somewhere else$/.test(s.name)).map(s => s.name))]
          return (
            <div key={date} style={{ borderTop: '1px solid var(--border)', padding: '8px 0' }}>
              <button type="button" onClick={() => setOpenDay(open ? null : date)}
                style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'baseline', border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', color: 'var(--text)', textAlign: 'left' }}>
                <span style={{ fontWeight: 600, fontSize: 13.5, flexShrink: 0 }}>{dayLabel(date)}</span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{named.join(' · ') || 'Somewhere else'}</span>
                <span style={{ fontSize: 12, fontWeight: 600, flexShrink: 0 }}>{fmtHM(sum)}</span>
              </button>
              {open && (
                <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {stops.map((s, i) => (
                    <div key={i} style={{ display: 'flex', gap: 10, fontSize: 12.5 }}>
                      <span style={{ color: 'var(--muted)', width: 128, flexShrink: 0 }}>{clock(s.start)}–{s.ongoing ? 'now' : clock(s.end)}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>{s.name}</span>
                      <span style={{ color: 'var(--muted)', flexShrink: 0 }}>{fmtHM(s.mins)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </section>
    </>
  )
}
