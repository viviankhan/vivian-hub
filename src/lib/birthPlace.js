// Where you were born, looked up from what you type (Settings → Your name): its spot on
// the map and the clock it goes by. Only the name of the place is sent, to Open-Meteo's
// place search (open-meteo.com), never whose it is. → [{ name, lat, lng, zone }]
export async function findPlaces(text, signal) {
  const q = String(text || '').trim(); if (q.length < 3) return []
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=4&language=en&format=json`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal })
  if (!res.ok) throw new Error('place search ' + res.status)
  return readPlaces(await res.json())
}
export const readPlaces = (json) => (json?.results || []).filter(r => Number.isFinite(r.latitude) && Number.isFinite(r.longitude) && r.timezone).map(r => ({ name: [r.name, r.admin1, r.country].filter((x, i, all) => x && all.indexOf(x) === i).join(', ').slice(0, 60), lat: r.latitude, lng: r.longitude, zone: r.timezone }))
