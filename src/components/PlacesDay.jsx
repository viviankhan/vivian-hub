// src/components/PlacesDay.jsx
// ─────────────────────────────────────────────────────────────
// Today's places, in one card:
//
//   📍 WHERE YOU ARE
//   Harborview Building
//   since 8:30 AM · 55m
//
//   ● Home                         8h 6m
//     until 8:06 AM
//   ┊ On the way                     24m
//     8:06 – 8:30 AM · via Parking off E Orchard Rd NE, Five Guys
//   ◉ Harborview Building            55m
//     8:30 AM – now
//
//   PLANS WITH A PLACE
//   1:00 PM  Okafor Lab Meeting   ✓ You were there
//
// The path comes from lib/dayPath.js (stops merged, short unnamed ones folded
// into "On the way"); unnamed spots carry the name OpenStreetMap gives them
// (lib/placeNames.js) and can be renamed with the ✎ beside them, which saves
// a place so later check-ins there carry its name. On other days the card is
// just the path ("Where you were").
//
// Each stay is written down as what it was (lib/placeKinds.js): a climbing
// gym reads "Climbed at Summit", a restaurant "Ate at Five Guys", and somewhere
// that is just a place reads as the place. A long stay somewhere you haven't
// labelled gets one question — "Want to label this place?" — where you give
// it your own name (Mom's place) and say what kind of place it is.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { addSavedPlace } from '../lib/places.js'
import { pushPrefs } from '../lib/prefs.js'
import { spotName, mapsUrl } from '../lib/placeNames.js'
import { dayPath } from '../lib/dayPath.js'
import { MODES, modeMeta, tripMode, labelTrip, RIDE_EVENT } from '../lib/ride.js'
import { kindOfStop } from '../lib/placeLog.js'
import { PLACE_KINDS, describeStay, kindMeta } from '../lib/placeKinds.js'
import { InlineIcon, Icon } from './IconPicker.jsx'

// A stay this long somewhere unlabelled is worth one question.
const ASK_LABEL_MINS = 20
const NO_KEY = 'bloom_place_label_no'
const spotId = (r) => `${r.lat.toFixed(3)},${r.lng.toFixed(3)}`
const readNo = () => { try { return JSON.parse(localStorage.getItem(NO_KEY) || '{}') || {} } catch { return {} } }

const dayBounds = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number)
  return [new Date(y, m - 1, d).getTime(), new Date(y, m - 1, d + 1).getTime()]
}
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const dur = (mins) => {
  const m = Math.max(0, Math.round(mins))
  if (m < 60) return `${m}m`
  return m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`
}
const short = (n) => String(n || '').split(',')[0].trim()

const STATUS = {
  there:     { icon: '✓', color: '#2F6B4F', bg: '#E7F3EC', text: () => 'You were there' },
  elsewhere: { icon: '!', color: '#9A4B0B', bg: '#FDEFD9', text: (t) => t.seen?.name ? `You were at ${short(t.seen.name)}` : 'You were elsewhere' },
  now:       { icon: '…', color: '#6B5B12', bg: '#FBF5D8', text: () => 'Not there yet' },
  upcoming:  { icon: '', color: 'var(--muted)', bg: '#F4F2F6', text: () => 'Later' },
  unknown:   { icon: '?', color: 'var(--muted)', bg: '#F4F2F6', text: () => 'No check-in' },
}
const kicker = { fontSize: 10.5, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--muted)' }
const smallBtn = (primary) => ({
  padding: '6px 11px', borderRadius: 12, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'DM Sans,sans-serif',
  border: primary ? 'none' : '1px solid var(--border)', background: primary ? 'var(--forest)' : 'white', color: primary ? 'var(--green-light)' : 'var(--text)',
})

// extras (today only): { now: { label, since, seen, live } | null, plans, suggestions, onAcceptSuggestion, onDismissSuggestion }

export default function PlacesDay({ stops = [], dateKey, extras = null }) {
  // Folded to one line unless you open it (remembered on this device).
  const [open, setOpen_] = useState(() => { try { return localStorage.getItem('bloom_places_open') === '1' } catch { return false } })
  const setOpen = (f) => setOpen_(o => { const n = typeof f === 'function' ? f(o) : f; try { localStorage.setItem('bloom_places_open', n ? '1' : '0') } catch {} return n })
  const [naming, setNaming] = useState(null)   // row being named
  const [name, setName] = useState('')
  const [kind, setKind] = useState('')
  const [no, setNo] = useState(readNo)
  const [from, to] = dayBounds(dateKey)
  const now = Date.now()
  const [, setRideVer] = useState(0)
  useEffect(() => { const h = () => setRideVer(v => v + 1); window.addEventListener(RIDE_EVENT, h); return () => window.removeEventListener(RIDE_EVENT, h) }, [])
  const [moding, setModing] = useState(null)   // start of the trip row whose mode is being changed
  const rows = dayPath(stops, { from, to, now, nameOf: spotName, kindOf: kindOfStop, modeOf: tripMode, modeLabel: (m) => modeMeta(m).label })
  // "That was the bus": remembered for this route from now on (lib/ride.js).
  const setMode = (r, mode) => {
    const next = stops[stops.indexOf(r.stop) + 1]
    if (labelTrip(r.stop, mode, { to: next?.key || null })) pushPrefs()
    setModing(null)
  }
  // The newest long stay somewhere you haven't labelled (and haven't waved off).
  const toLabel = naming ? null : [...rows].reverse().find(r => r.kind === 'stay' && !r.named && r.mins >= ASK_LABEL_MINS && Number.isFinite(r.lat) && !no[spotId(r)]) || null
  const startNaming = (r) => { setNaming(r); setName(r.named || r.auto ? r.label : ''); setKind(r.placeKind && r.placeKind !== 'place' ? r.placeKind : '') }
  const notThis = (r) => { const next = { ...no, [spotId(r)]: Date.now() }; setNo(next); try { localStorage.setItem(NO_KEY, JSON.stringify(next)) } catch {} }
  const here = extras?.now || null
  const plans = extras?.plans || []
  const suggestions = extras?.suggestions || []
  if (!rows.length && !here && !plans.length && !suggestions.length) return null

  const save = () => {
    const n = name.trim()
    if (!n || !naming) return
    addSavedPlace({ name: n, lat: naming.lat, lng: naming.lng, ...(kind ? { kind } : {}) })
    pushPrefs()
    setNaming(null); setName(''); setKind('')
  }

  return (
    <section className="places-day" data-testid="places-day"
      style={{ margin: '10px 0 12px', padding: open ? '12px 14px 13px' : '10px 14px', borderRadius: 16, background: 'var(--card, white)', border: '1px solid var(--border)', boxShadow: '0 4px 14px rgba(60,72,88,.05)' }}>
      {/* One line: where you are (today) or how many places (another day).
          Tap to unfold the day's path and plans. */}
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} data-testid="location-now"
        style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 8, padding: 0, border: 'none', background: 'none', cursor: 'pointer', fontFamily: 'DM Sans,sans-serif', textAlign: 'left' }}>
        <span aria-hidden="true" style={{ flexShrink: 0, display: 'inline-flex' }}><Icon value={(here?.live && here.emoji) || 'glyph:pin'} size={14} /></span>
        <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 14 }}>
          {extras ? (here
            ? <><b style={{ fontWeight: 650, color: 'var(--text)' }}>{here.live ? here.label : `Last seen at ${here.label}`}</b>
                <span style={{ color: 'var(--muted)', fontSize: 12.5 }}> · {here.live ? `since ${clock(here.since)}` : clock(here.seen)}</span></>
            : <span style={{ color: 'var(--muted)' }}>No check-ins yet today</span>)
            : <><b style={{ fontWeight: 650, color: 'var(--text)' }}>Where you were</b>
                <span style={{ color: 'var(--muted)', fontSize: 12.5 }}> · {rows.filter(r => r.kind === 'stay').length} place{rows.filter(r => r.kind === 'stay').length === 1 ? '' : 's'}</span></>}
        </span>
        <span style={{ fontSize: 10, color: 'var(--muted)', flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>▾</span>
      </button>

      {open && rows.length > 0 && (
        <ol style={{ listStyle: 'none', margin: '12px 0 0', padding: 0 }} data-testid="day-path">
          {rows.map((r, i) => {
            const travel = r.kind === 'travel'
            const last = i === rows.length - 1
            const when = r.fromBefore ? `until ${clock(r.end)}` : r.ongoing ? `${clock(r.start)} – now` : `${clock(r.start)} – ${clock(r.end)}`
            return (
              <li key={r.start} data-testid="path-row" data-kind={r.kind} style={{ display: 'flex', gap: 10, position: 'relative', paddingBottom: last ? 0 : 10 }}>
                <span aria-hidden="true" style={{ width: 12, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 5 }}>
                  <span style={{
                    width: travel ? 6 : 10, height: travel ? 6 : 10, borderRadius: '50%', flexShrink: 0,
                    background: r.ongoing ? 'var(--forest)' : travel ? 'transparent' : 'var(--teal)',
                    border: travel ? '1.5px solid var(--muted)' : r.ongoing ? '2px solid color-mix(in srgb, var(--forest) 30%, white)' : 'none',
                    boxShadow: r.ongoing ? '0 0 0 3px color-mix(in srgb, var(--forest) 18%, transparent)' : 'none',
                  }} />
                  {!last && <span style={{ flex: 1, width: 0, borderLeft: travel ? '1.5px dashed var(--border)' : '1.5px solid var(--border)', marginTop: 3 }} />}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: travel ? 500 : 650, color: travel ? 'var(--muted)' : 'var(--text)', lineHeight: 1.3 }}>
                      {travel ? <>
                        {r.mode && <span aria-hidden="true" style={{ marginRight: 5, display: 'inline-flex', verticalAlign: '-0.15em' }}><Icon value={modeMeta(r.mode).emoji} size={14} /></span>}{r.label}
                        {r.trip && r.stop?.track?.length > 0 && (
                          <button type="button" aria-label="Change how you were travelling" title="Bus? Car? Walking?" data-testid="trip-mode"
                            onClick={() => setModing(moding === r.start ? null : r.start)}
                            style={{ marginLeft: 6, padding: '0 4px', border: 'none', background: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 12 }}>✎</button>
                        )}
                        {moding === r.start && (
                          <span data-testid="trip-modes" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '7px 0 2px' }}>
                            {MODES.map(m => (
                              <button key={m.id} type="button" data-testid={`trip-mode-${m.id}`} aria-pressed={r.mode === m.id} onClick={() => setMode(r, m.id)}
                                style={{ border: `1.5px solid ${r.mode === m.id ? 'var(--forest)' : 'var(--border)'}`, background: r.mode === m.id ? 'color-mix(in srgb, var(--forest) 12%, #fff)' : '#fff', color: 'var(--text)', borderRadius: 999, padding: '5px 10px', fontSize: 12.5, fontFamily: 'inherit', cursor: 'pointer' }}>
                                <Icon value={m.emoji} size={14} style={{ display: 'inline-block', verticalAlign: '-0.15em' }} /> {m.id === 'walk' ? 'Walk' : m.id.charAt(0).toUpperCase() + m.id.slice(1)}
                              </button>
                            ))}
                            <span style={{ flexBasis: '100%', fontSize: 11, color: 'var(--muted)', fontWeight: 400 }}>Bloom will remember this route.</span>
                          </span>
                        )}
                      </> : (() => {
                        const d = describeStay({ label: r.label, kind: r.placeKind, sport: r.sport })
                        return <><span aria-hidden="true" data-testid="stay-kind" data-kind={d.kind} style={{ marginRight: 5, display: 'inline-flex', verticalAlign: '-0.15em' }}><Icon value={d.emoji} size={14} /></span>{d.activity ? d.text : r.label}</>
                      })()}
                      {!travel && (
                        <button type="button" aria-label={`Label ${r.label}`} title="Label this place" data-testid="name-spot"
                          onClick={() => startNaming(r)}
                          style={{ marginLeft: 6, padding: '0 4px', border: 'none', background: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: 12 }}>✎</button>
                      )}
                    </span>
                    {r.mins > 0 && <span style={{ fontSize: 12, color: 'var(--muted)', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{dur(r.mins)}</span>}
                  </span>
                  <span style={{ display: 'block', fontSize: 11.5, color: 'var(--muted)', marginTop: 1, lineHeight: 1.4 }}>
                    {when}{travel && r.via.length > 0 ? ` · via ${r.via.join(', ')}` : ''}
                    {r.ongoing && <b style={{ color: 'var(--forest)', fontWeight: 700 }}> · here now</b>}
                    {!travel && !r.named && Number.isFinite(r.lat) && (
                      <> · <a href={mapsUrl(r.lat, r.lng, r.auto ? r.label : '')} target="_blank" rel="noopener noreferrer" data-testid="spot-map"
                        style={{ color: 'var(--teal)', fontWeight: 600, textDecoration: 'none' }}>Map <InlineIcon id="openNew" size={12} /></a></>
                    )}
                  </span>
                </span>
              </li>
            )
          })}
        </ol>
      )}

      {toLabel && (
        <div data-testid="label-ask" style={{ marginTop: 12, padding: '10px 11px', borderRadius: 12, background: '#F4F1F8' }}>
          <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.45 }}>
            You were at <b>{toLabel.auto ? toLabel.label : 'a spot with no name'}</b> for {dur(toLabel.mins)}{toLabel.ongoing ? ' so far' : ''}. Want to label it — like “Mom’s place”?
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 7, flexWrap: 'wrap' }}>
            <button type="button" data-testid="label-yes" style={smallBtn(true)} onClick={() => startNaming(toLabel)}>Label it</button>
            <button type="button" data-testid="label-no" style={smallBtn(false)} onClick={() => notThis(toLabel)}>Not this place</button>
            <a href={mapsUrl(toLabel.lat, toLabel.lng, toLabel.auto ? toLabel.label : '')} target="_blank" rel="noopener noreferrer"
              style={{ ...smallBtn(false), textDecoration: 'none', color: 'var(--teal)' }}>Map <InlineIcon id="openNew" size={12} /></a>
          </div>
        </div>
      )}

      {naming && (
        <div style={{ marginTop: 12 }} data-testid="label-form">
          <div style={{ display: 'flex', gap: 8 }}>
            <input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && save()}
              placeholder="e.g. Mom’s place, Home, Lab" aria-label="Name for this place"
              style={{ flex: 1, minWidth: 0, padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)', fontSize: 13, fontFamily: 'DM Sans,sans-serif' }} />
            <button type="button" onClick={save} disabled={!name.trim()} style={smallBtn(true)} data-testid="label-save">Save</button>
            <button type="button" onClick={() => setNaming(null)} style={{ ...smallBtn(false), color: 'var(--muted)' }}>Cancel</button>
          </div>
          <div style={{ ...kicker, margin: '10px 0 6px' }}>What kind of place? <span style={{ fontWeight: 500, textTransform: 'none', letterSpacing: 0 }}>optional</span></div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {PLACE_KINDS.filter(k => k.id !== 'place').map(k => (
              <button key={k.id} type="button" aria-pressed={kind === k.id} data-testid={`kind-${k.id}`} onClick={() => setKind(kind === k.id ? '' : k.id)}
                style={{ ...smallBtn(false), fontWeight: 600, borderColor: kind === k.id ? 'var(--forest)' : 'var(--border)', background: kind === k.id ? 'color-mix(in srgb, var(--forest) 12%, white)' : 'white' }}>
                <Icon value={k.emoji} size={14} style={{ display: 'inline-block', verticalAlign: '-0.15em' }} /> {k.label}
              </button>
            ))}
          </div>
          {kind && kindMeta(kind).activity && (
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 7, lineHeight: 1.4 }}>Time here will also go in your time log as “{kindMeta(kind).activity}”.</div>
          )}
        </div>
      )}

      {open && plans.length > 0 && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <div style={kicker}>Plans with a place</div>
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {plans.map(t => {
              const s = STATUS[t.status] || STATUS.unknown
              return (
                <div key={t.key} data-testid="located-task" data-status={t.status} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--muted)', width: 58, flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>{clock(t.startMs)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                    <span style={{ display: 'block', fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{short(t.place.name) || 'its place'}</span>
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: s.color, background: s.bg, borderRadius: 10, padding: '3px 8px', flexShrink: 0, maxWidth: '42%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.icon ? `${s.icon} ` : ''}{s.text(t)}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {suggestions.slice(0, 2).map(sg => (
        <div key={sg.taskId} data-testid="place-suggestion" style={{ marginTop: 12, padding: '9px 10px', borderRadius: 12, background: '#F4F1F8' }}>
          <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.45 }}>
            <b>{sg.title}</b> {sg.why === 'history' ? `happened at ${short(sg.place.name)} the last ${sg.times} times.` : `sounds like it happens at ${short(sg.place.name)}.`} Give it that place?
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 7 }}>
            <button type="button" style={smallBtn(true)} onClick={() => extras.onAcceptSuggestion(sg)}>Add place</button>
            <button type="button" style={smallBtn(false)} onClick={() => extras.onDismissSuggestion(sg)}>No</button>
          </div>
        </div>
      ))}
    </section>
  )
}
