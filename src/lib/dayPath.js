// src/lib/dayPath.js
// ─────────────────────────────────────────────────────────────
// A day's check-in stops as a person would tell it:
//
//   Heritage Manor Apartments   until 8:06 AM        8h 6m
//   On the way                  8:06 – 8:30 AM        24m   (via 2 stops)
//   Guggenheim Building         8:30 AM – now          55m
//
// • Stops are cut to the day.
// • Back-to-back stops with the same name are one stay.
// • A short stop at no place you've named (under TRAVEL_MINS) is travel:
//   runs of them become one "On the way" row that remembers what it passed.
//   A long one stays a row of its own, under its looked-up name.
//
// Pure: tested in tests/dayPath.test.mjs.
// ─────────────────────────────────────────────────────────────

export const TRAVEL_MINS = 15
// A trip (lib/placeStamps.js) is travel; modeOf says how you were going —
// walking, the car, the bus (lib/ride.js) — and the row is labelled with it.
const TRIP_FRESH_MS = 15 * 60 * 1000

// stops:  checkinStops() output [{ key, name, lat, lng, start, end }]
// nameOf: (lat, lng) → looked-up name or ''
// kindOf: ({ stop, label, named }) → { kind, sport } — what kind of place it
//         is (lib/placeKinds.js); rows carry it as placeKind / sport.
export function dayPath(stops, { from, to, now = Date.now(), nameOf = () => '', kindOf = null, modeOf = null, modeLabel = null } = {}) {
  const rows = []
  for (const s of stops || []) {
    const a = Math.max(s.start, from)
    const end = s.end ?? now
    const b = Math.min(end, to, now)
    if (b <= a && !(s.end == null && s.start < to && a <= now)) continue
    const named = !!s.key
    const label = named ? String(s.name || '').split(',')[0].trim() : (nameOf(s.lat, s.lng) || '')
    const mins = Math.max(0, Math.round((b - a) / 60000))
    const k = kindOf ? (kindOf({ stop: s, label, named }) || {}) : {}
    // A trip is travel however long it ran — except one still open whose last
    // check-in is old: you've stopped somewhere Bloom hasn't heard from.
    const stale = s.end == null && now - (s.seenAt ?? s.start) > TRIP_FRESH_MS
    const trip = !named && !!s.trip && !stale
    rows.push({
      placeKind: k.kind || '', sport: k.sport || '',
      kind: !named && (mins < TRAVEL_MINS || trip) ? 'travel' : 'stay',
      trip, mode: trip && modeOf ? (modeOf(s) || '') : '', stop: trip ? s : null,
      label: label || 'Unnamed spot', named, auto: !named && !!label,
      lat: s.lat, lng: s.lng,
      start: a, end: b, mins,
      fromBefore: s.start < from,
      ongoing: s.end == null && to > now,
      via: [],
    })
  }
  // The last stop is where you are: never travel, however short so far —
  // unless the check-ins say you are moving right now.
  if (rows.length && rows.at(-1).ongoing && !rows.at(-1).trip) rows.at(-1).kind = 'stay'

  const out = []
  for (const r of rows) {
    const prev = out.at(-1)
    if (prev && r.kind === 'stay' && prev.kind === 'stay' && prev.label === r.label) {
      Object.assign(prev, { end: r.end, mins: prev.mins + r.mins, ongoing: r.ongoing })
      continue
    }
    if (r.kind === 'travel') {
      const passed = r.label !== 'Unnamed spot' ? [r.label] : []
      if (prev?.kind === 'travel') {
        // A short stop in the middle of a journey (not itself a trip) is a wait:
        // at a bus stop, for a transfer. Kept, because it is what tells a bus
        // from a car.
        if (!r.trip) prev.waited = (prev.waited || 0) + r.mins
        prev.end = r.end; prev.mins += r.mins; prev.ongoing = r.ongoing
        if (r.mode && !prev.mode) { prev.mode = r.mode; prev.stop = r.stop; prev.trip = true; prev.label = (modeLabel && modeLabel(r.mode)) || 'On the way' }
        for (const p of passed) if (!prev.via.includes(p)) prev.via.push(p)
        prev.stops++
        continue
      }
      out.push({ ...r, label: (r.mode && modeLabel && modeLabel(r.mode)) || 'On the way', via: passed, stops: 1 })
      continue
    }
    out.push(r)
  }
  // Wheels with a wait of four minutes or more along the way, then on again:
  // that is a bus (a car doesn't sit at the kerb for ten minutes mid-journey).
  // A journey that ends in a wait doesn't count: that is just arriving.
  for (const r of out) {
    if (r.kind !== 'travel' || r.mode !== 'car' || !(r.waited >= 4) || r.stops < 3) continue
    r.mode = 'bus'; r.guessed = true
    if (modeLabel) r.label = modeLabel('bus') || r.label
  }
  return out
}
