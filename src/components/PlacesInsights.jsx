// src/components/PlacesInsights.jsx
// ─────────────────────────────────────────────────────────────
// Insights → Places: where your time went over the page's timeframe, from the
// iPhone check-ins (and what the open app saw). One card per question:
//   • Where — a street map, or a globe (TravelMap.jsx), and under
//     it each place, with what you did and logged there, or each route, in
//     the order you choose (lib/travelList.js), with directions to it.
//   • Day by day — each day's stops in order, so "what did Tuesday look like"
//     reads straight off the page.
// The arithmetic is lib/placeInsights.js and lib/travels.js; this file only lays it out.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from 'react'
import { getVisits, VISITS_EVENT } from '../lib/visits.js'
import { placeInsights } from '../lib/placeInsights.js'
import { travels, timedActivities } from '../lib/travels.js'
import { rated } from '../lib/ratingWords.js'
import { modeMeta, tripMode } from '../lib/ride.js'
import { spotName, directionsUrl, PLACE_NAMES_EVENT } from '../lib/placeNames.js'
import { SORTS, sortedBy, listed, farOf } from '../lib/travelList.js'
import { splitTimePrefix } from '../lib/occurrences.js'
import TravelMap, { routeShade } from './TravelMap.jsx'
import { InlineIcon } from './IconPicker.jsx'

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

const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`
// Miles in the US, kilometres elsewhere.
const howFar = (m) => { const us = /-US\b/i.test(navigator.language || 'en-US'), v = m / (us ? 1609.344 : 1000); return `${v < 10 ? Math.max(.1, v).toFixed(1) : Math.round(v)} ${us ? 'mi' : 'km'}` }
const orderName = (s, onPlaces) => (onPlaces && s.places) || s.label
const lastDay = (t) => { const key = new Date(t).toLocaleDateString('en-CA'); return key === new Date().toLocaleDateString('en-CA') ? 'Today' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }
const usualMode = (r) => Object.entries(r.modes).sort((a, b) => b[1] - a[1])[0]?.[0] || ''

// The arrow at the end of a row: the way there in the phone's own maps. On a route
// it's the way to the other end from the one you're at. At neither, it asks which.
function Go({ to, mode, onAsk, asking }) {
  const arrow = <InlineIcon id="navigation" size={19} />
  return to
    ? <a className="tr-go" data-testid="tr-go" href={directionsUrl(to.lat, to.lng, mode)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${placeName(to)} in Maps`}>{arrow}</a>
    : <button type="button" className="tr-go" data-testid="tr-go" aria-expanded={asking} aria-label="Directions in Maps" onClick={onAsk}>{arrow}</button>
}

function Travel({ data, phrase, cut }) {
  const [tab, setTab] = useState(() => (data.routes.length ? 'routes' : 'places')), [picked, setPicked] = useState(null), [all, setAll] = useState(false), [asking, setAsking] = useState(null)
  const [sort, setSort] = useState('most'), [sorting, setSorting] = useState(false), [find, setFind] = useState('')
  const stage = useRef(null)
  const { places, routes } = data, onPlaces = tab === 'places', by = sortedBy(sort)
  const home = useMemo(() => places.find(p => /^home$/i.test(p.name)) || places[0], [places])
  const rows = useMemo(() => listed(onPlaces ? places : routes, { sort, find, from: home }), [places, routes, onPlaces, sort, find, home])
  const shown = all ? rows : rows.slice(0, 6), front = new Set(onPlaces ? [] : shown.map(x => x.row.id))
  const change = (t) => { setTab(t); setPicked(null); setAll(false); setAsking(null) }
  // From the map: its row opens in the list. A search that hides it is cleared.
  const show = (id) => {
    setPicked(id); setAsking(null); if (!id) return
    const isPlace = places.some(p => p.id === id), list = listed(isPlace ? places : routes, { sort, find, from: home })
    setTab(isPlace ? 'places' : 'routes')
    const at = list.findIndex(x => x.row.id === id)
    if (at < 0) setFind('')
    if (at < 0 || at > 5) setAll(true)
  }
  // From the list: the map comes back into sight if you had scrolled past it.
  const see = (id) => {
    show(id); const r = id && stage.current?.getBoundingClientRect()
    if (r && r.bottom < r.height * .7) stage.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  return (
    <section className="in-card tr-card" data-testid="places-where">
      <div ref={stage} className="tr-stage">
        <TravelMap data={data} tab={tab} front={front} picked={picked} onPick={show} onGlobe={() => change('places')} />
        <div className="tr-tabs" role="group" aria-label="What to list">
          {[['places', 'Places'], ['routes', 'Routes']].map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} data-testid={`tr-${id}`} onClick={() => change(id)}>{label}</button>)}
        </div>
      </div>
      <div className="tr-tools">
        <label className="tr-find"><InlineIcon id="search" size={17} /><input type="search" data-testid="tr-find" value={find} placeholder="Search" aria-label={onPlaces ? 'Find a place' : 'Find a route'} onChange={e => { setFind(e.target.value); setPicked(null) }} /></label>
        <button type="button" className="tr-sort" data-testid="tr-sort" aria-expanded={sorting} onClick={() => setSorting(v => !v)}><InlineIcon id="sort" size={17} />{orderName(SORTS.find(s => s.id === sort), onPlaces)}</button>
      </div>
      {sorting && <div className="tr-sorts" role="group" aria-label="Order" data-testid="tr-sorts">{SORTS.map(s => <button key={s.id} type="button" aria-pressed={sort === s.id} onClick={() => { setSort(s.id); setSorting(false) }}>{orderName(s, onPlaces)}</button>)}</div>}
      {cut && <p className="tr-none" data-testid="tr-cut">This covers the last 28 days.</p>}
      {!onPlaces && !routes.length && <p className="tr-none">No trips between two places {phrase}.</p>}
      {find.trim() && !rows.length && <p className="tr-none">No matching {onPlaces ? 'places' : 'routes'}</p>}
      {shown.map(({ row: r, rank }) => {
        const on = picked === r.id, count = onPlaces ? plural(r.visits, 'visit') : plural(r.n, 'trip')
        const how = onPlaces ? '' : Object.entries(r.modes).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${n} ${MODES[m] ? MODES[m][n === 1 ? 0 : 1] : modeMeta(m).label}`).join(', ')
        const more = onPlaces ? [by !== 'n' && count, fmtHM(r.mins), plural(r.days, 'day'), r.here && 'here now'] : [by !== 'n' && count, r.mins && `usually ${fmtHM(r.mins)}`, how]
        const other = onPlaces ? r : r.a.here ? r.b : r.b.here ? r.a : null, mode = onPlaces ? '' : usualMode(r)
        return (
          <div key={r.id} className={`tr-row ${on ? 'on' : ''}`}>
            <div className="tr-line">
              <button type="button" className="tr-main" aria-expanded={onPlaces ? on : undefined} aria-pressed={onPlaces ? undefined : on} data-testid={onPlaces ? 'place-row' : 'route-row'} onClick={() => see(on ? null : r.id)}>
                <span className="tr-rank" style={{ '--c': routeShade(onPlaces ? places.indexOf(r) : routes.indexOf(r)) }}>{rank}</span>
                <span className="tr-name">{onPlaces ? placeName(r) : <>{placeName(r.a)} <InlineIcon id="swap" /><span className="tr-and"> and </span> {placeName(r.b)}</>}</span>
                <span className="tr-much">{by === 'last' ? lastDay(r.last) : by === 'far' ? (onPlaces && r === home ? '' : howFar(farOf(r, home))) : count}</span>
                <small>{more.filter(Boolean).join(' · ')}</small>
              </button>
              {onPlaces && r.here ? <span className="tr-go" /> : <Go to={other} mode={mode} asking={asking === r.id} onAsk={() => setAsking(a => (a === r.id ? null : r.id))} />}
            </div>
            {asking === r.id && <div className="tr-ways" data-testid="tr-ways">{[r.b, r.a].map(p => <a key={p.id} href={directionsUrl(p.lat, p.lng, mode)} target="_blank" rel="noopener noreferrer">To {placeName(p)}</a>)}</div>}
            {on && onPlaces && <AboutPlace p={r} />}
          </div>
        )
      })}
      {rows.length > 6 && <button type="button" className="tr-more" onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </section>
  )
}

export default function PlacesInsights({ data, travel = null, cut = false, phrase, onSetUp }) {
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
      {travel?.places.length > 0 && <Travel data={travel} phrase={phrase} cut={cut} />}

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
