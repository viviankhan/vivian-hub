// src/lib/placeLog.js
// What kind of place a check-in stop is, read from everything Bloom has on
// it: the kind you chose when you labelled it, what the map said the spot is
// (lib/placeNames.js spotKind), and the words in its name. Used by the day's
// path (components/PlacesDay.jsx) and by the activity log (components/Mind.jsx).
import { spotKind } from './placeNames.js'
import { placeKind } from './placeKinds.js'

// For dayPath's `kindOf` option.
export function kindOfStop({ stop, label }) {
  const osm = spotKind(stop.lat, stop.lng)
  return { kind: placeKind({ name: label, chosen: stop.kind || '', osm: osm?.kind || '' }), sport: osm?.sport || '' }
}
