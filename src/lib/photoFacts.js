// What a photo file says about itself: when it was taken and where, from the
// details the camera writes into it. Read on the phone, before the photo is
// shrunk (shrinking drops them). Many photos have no place, and some no time.
//
// Pure: tests/foodGuess.test.mjs.

// → { takenAt: ms | null, lat, lng } (lat and lng null when there is no place)
export function photoFacts(buffer) {
  const none = { takenAt: null, lat: null, lng: null }
  try {
    const bytes = new Uint8Array(buffer), at = findTiff(bytes)
    if (at < 0) return none
    const view = new DataView(bytes.buffer, bytes.byteOffset + at)
    const le = view.getUint16(0) === 0x4949
    const u16 = o => view.getUint16(o, le), u32 = o => view.getUint32(o, le)
    const dir = (o) => {
      const out = new Map(), n = u16(o)
      for (let i = 0; i < n && i < 200; i++) { const e = o + 2 + i * 12; out.set(u16(e), { type: u16(e + 2), n: u32(e + 4), e }) }
      return out
    }
    const text = (t) => {
      if (!t || t.type !== 2) return ''
      const from = t.n <= 4 ? t.e + 8 : u32(t.e + 8)
      let s = ''
      for (let i = 0; i < Math.min(t.n, 64); i++) { const c = view.getUint8(from + i); if (!c) break; s += String.fromCharCode(c) }
      return s
    }
    const degrees = (t) => {
      if (!t || t.type !== 5 || t.n < 3) return null
      const from = u32(t.e + 8), part = i => u32(from + i * 8) / (u32(from + i * 8 + 4) || NaN)
      const v = part(0) + part(1) / 60 + part(2) / 3600
      return Number.isFinite(v) ? v : null
    }
    const main = dir(u32(4))
    const sub = (tag) => { try { return main.has(tag) ? dir(u32(main.get(tag).e + 8)) : new Map() } catch { return new Map() } }
    const exif = sub(0x8769), gps = sub(0x8825)
    let lat = degrees(gps.get(2)), lng = degrees(gps.get(4))
    if (lat != null && text(gps.get(1)) === 'S') lat = -lat
    if (lng != null && text(gps.get(3)) === 'W') lng = -lng
    const placed = lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
    return { takenAt: readTime(text(exif.get(0x9003)), text(exif.get(0x9011))), lat: placed ? lat : null, lng: placed ? lng : null }
  } catch { return none }
}

// The block starts "Exif", two zeros, then II*\0 or MM\0*.
function findTiff(b) {
  for (let i = 0; i + 14 < b.length; i++) {
    if (b[i] !== 0x45 || b[i + 1] !== 0x78 || b[i + 2] !== 0x69 || b[i + 3] !== 0x66 || b[i + 4] || b[i + 5]) continue
    const t = i + 6
    if ((b[t] === 0x49 && b[t + 1] === 0x49 && b[t + 2] === 42) || (b[t] === 0x4D && b[t + 1] === 0x4D && b[t + 3] === 42)) return t
  }
  return -1
}

// "2026:12:18 13:12:05", in the zone the camera wrote, or this phone's.
function readTime(s, zone) {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(s)
  if (!m || +m[1] < 2000) return null
  const ms = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${/^[+-]\d\d:\d\d$/.test(zone) ? zone : ''}`)
  return Number.isFinite(ms) ? ms : null
}
