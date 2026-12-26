// src/lib/owntracks.js
// ─────────────────────────────────────────────────────────────
// One link that sets up OwnTracks: opening owntracks:///config?inline=… on a
// phone that has the app fills in its settings (owntracks.org/booklet, "URL
// config" and _type=configuration). It carries the web address OwnTracks posts
// to, and your saved places as its regions, so it reports arriving at and
// leaving each one without them being added there by hand.
//
// How often it reports (its Significant and Move modes) is left as it is.
// Pure: tests/owntracks.test.mjs.
// ─────────────────────────────────────────────────────────────

const HTTP = 3
const MOST = 18          // an iPhone watches at most 20 regions for one app
const SMALLEST = 100     // metres; phones miss circles much smaller than this
const USUAL = 150

// OwnTracks tells regions apart by this number, so the same place has to give
// the same one each time or it would be added twice.
function stampOf(place) {
  let h = 0
  for (const c of `${place.lat.toFixed(4)},${place.lng.toFixed(4)}`) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return 1500000000 + (h % 100000000)
}

export function regionsFrom(places) {
  const used = new Set()
  const out = []
  for (const p of places || []) {
    const name = String(p?.name || '').trim().slice(0, 60)
    if (!name || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || out.length >= MOST) continue
    let desc = name
    for (let i = 2; used.has(desc); i++) desc = `${name} ${i}`   // the iPhone app goes by name
    used.add(desc)
    out.push({ _type: 'waypoint', desc, lat: p.lat, lon: p.lng, rad: Math.max(SMALLEST, Math.round(Number(p.radius) || USUAL)), tst: stampOf(p) })
  }
  return out
}

export function owntracksSetupLink(url, places = []) {
  const waypoints = regionsFrom(places)
  const config = { _type: 'configuration', mode: HTTP, url, auth: false, tid: 'me', ...(waypoints.length ? { waypoints } : {}) }
  // Written so that its base64 has no +, / or = in it, which one phone or
  // another could read differently inside a link: those only come from ?, >, ~
  // and accented letters (sent as \uXXXX) and from a length not divisible by 3.
  let text = JSON.stringify(config).replace(/[?>~\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
  while (text.length % 3) text += ' '
  return 'owntracks:///config?inline=' + btoa(text)
}
