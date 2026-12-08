// src/lib/placeLog.js
// What kind of place a check-in stop is, read from everything Bloom has on
// it: the kind you chose when you labelled it, what the map said the spot is
// (lib/placeNames.js spotKind), and the words in its name. Used by the day's
// path (components/PlacesDay.jsx) and by the activity log (components/Mind.jsx).
import { spotKind, spotName } from './placeNames.js'
import { placeKind, describeStay } from './placeKinds.js'
import { distanceMeters } from './geofence.js'

// For dayPath's `kindOf` option.
export function kindOfStop({ stop, label }) {
  const osm = spotKind(stop.lat, stop.lng)
  return { kind: placeKind({ name: label, chosen: stop.kind || '', osm: osm?.kind || '' }), sport: osm?.sport || '' }
}

// Were you somewhere doing something else for the whole of a task's time?
// A task the timeline would tick by the clock (it sits in a block, or is a
// routine step) can't have happened if the check-ins have you at the climbing
// gym or out to eat from before it started until after it ended. Returns that
// place's name, or '' — only for places that are an activity (lib/placeKinds.js),
// never home or work, and never the task's own place.
//   stops: checkinStops() output      ownPlace: the task's { lat, lng }, if it has one
export function elsewhereDuring(stops, startMs, endMs, { now = Date.now(), ownPlace = null } = {}) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return ''
  for (const s of stops || []) {
    if (s.trip || s.start > startMs || (s.end ?? now) < endMs) continue
    if (ownPlace && Number.isFinite(ownPlace.lat) && distanceMeters(ownPlace, s) <= 150) continue
    const label = s.key ? String(s.name || '').split(',')[0].trim() : (spotName(s.lat, s.lng) || '')
    const k = kindOfStop({ stop: s, label })
    if (describeStay({ label, kind: k.kind, sport: k.sport }).activity) return label || 'somewhere else'
  }
  return ''
}
