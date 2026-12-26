// src/lib/appIcons.js
// ─────────────────────────────────────────────────────────────
// The real icon of an app or a website, to show instead of its initials.
//
//   An app, or a service with one (YouTube, Reddit): its App Store icon, from
//   the same Apple search that finds song covers (lib/coverLookup.js).
//   Any other site: its own icon, fetched by Bloom's server (lib/webSync.js),
//   never by the phone, where asking would be logged as a visit.
//
//   knownIcon(name)          → address | null
//   findIcon(name, site)     looks it up once and remembers it on this device
//   ICON_FOUND_EVENT         one was found
//   searchIcons(words)       what the store has, to choose from yourself
//   chooseIcon(name, url)    your choice, which always wins ('' = its letters);
//                            follows you to your other devices (lib/prefs.js)
//
// "None" is remembered too, and asked again after two weeks. No answer at all
// is not remembered; it is asked again the next time Bloom opens.
// ─────────────────────────────────────────────────────────────
import { askApple } from './coverLookup.js'

export const ICON_FOUND_EVENT = 'bloom-icon-found'
const KEY = 'bloom_app_icons', KEEP = 150, AGAIN = 14 * 86400000, GAP_MS = 1500, PX = 48
const RULES = 3   // raise it when pickApp changes, so what it missed before is asked again
const cache = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } })()
const save = () => { try { for (const k of Object.keys(cache).slice(0, -KEEP)) delete cache[k]; localStorage.setItem(KEY, JSON.stringify(cache)) } catch {} }

// Where the name on the App Store starts differently.
const STORE = { Max: 'HBO Max', Outlook: 'Microsoft Outlook', Amazon: 'Amazon Shopping', Teams: 'Microsoft Teams', Maps: 'Apple Maps', Music: 'Apple Music', Books: 'Apple Books', TV: 'Apple TV' }
// The phone's own: the store has only other people's apps under these names.
const NOT_IN_STORE = /^(phone|settings|camera|photos|app store|find my|clock|wallet)$/i
const isBloom = (name) => /^bloom$/i.test(String(name || '').trim())
const plain = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u200e\u200f]/g, '').replace(/\s+/g, ' ').trim()

// The app that is really called this, or null: a near miss would be the wrong
// icon. "Discord - Talk, Play" and "Claude by Anthropic" count for their first
// name; "Notes Plus" does not count for "Notes". A name that runs on ("Firefox
// Private Browser") or starts with its maker ("Google Chrome") counts when the
// app's own id has the word too: org.mozilla.ios.Firefox, com.google.chrome.ios.
// So does one that runs on and is hugely popular: that is the app people mean.
const POPULAR = 50000   // ratings
export function pickApp(results, name) {
  const want = plain(name)
  const list = (results || []).filter(r => r?.trackName && /^https:\/\//.test(r.artworkUrl100 || '')).map(r => ({ r, n: plain(r.trackName) }))
  const starts = ({ n }) => n.startsWith(want) && /^(\s*[-–—:|,.&(]|\s+by\s)/.test(n.slice(want.length))
  const has = ({ n }) => ` ${n} `.includes(` ${want} `)
  const byId = (x) => has(x) && plain(x.r.bundleId).split('.').includes(want.replace(/ /g, ''))
  const popular = (x) => x.n.startsWith(want + ' ') && x.r.userRatingCount >= POPULAR
  const hit = list.find(x => x.n === want) || list.find(starts) || list.find(byId) || list.find(popular) || (want.includes(' ') && list.find(has))
  return hit ? hit.r.artworkUrl100 : null
}

export function knownIcon(name) {
  if (isBloom(name)) return `${import.meta.env?.BASE_URL || '/'}apple-touch-icon.png`
  const mine = picks()[name]
  return mine !== undefined ? mine || null : cache[name]?.u || null
}

const PICKS = 'bloom_icon_picks'
let picksRaw = null, picksRead = {}
function picks() {
  try { const raw = localStorage.getItem(PICKS); if (raw !== picksRaw) { picksRaw = raw; picksRead = JSON.parse(raw || '{}') || {} } } catch { picksRead = {} }
  return picksRead
}
export function chooseIcon(name, url) {
  try { localStorage.setItem(PICKS, JSON.stringify({ ...picks(), [name]: url || '' })) } catch {}
  import('./prefs.js').then(m => m.pushPrefs()).catch(() => {})
  window.dispatchEvent(new Event(ICON_FOUND_EVENT))
}
// → [{ name, url }], or null when Apple didn't answer
export async function searchIcons(words) {
  const json = await askApple({ term: STORE[words] || words, media: 'software', entity: 'software', limit: 25 })
  if (json === undefined) return null
  return (json?.results || []).filter(r => r?.trackName && /^https:\/\//.test(r.artworkUrl100 || '')).slice(0, 12).map(r => ({ name: r.trackName, url: r.artworkUrl100 }))
}

// A site's icon drawn small, so a hundred of them take little room on the device.
function shrink(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onerror = () => resolve(null)
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = PX
        c.getContext('2d').drawImage(img, 0, 0, PX, PX)
        resolve(c.toDataURL('image/png'))
      } catch { resolve(null) }
    }
    img.src = src
  })
}

const asked = new Set()
let apple = Promise.resolve(), sites = Promise.resolve()
export function findIcon(name, site = '') {
  if (!name || asked.has(name) || isBloom(name) || NOT_IN_STORE.test(name)) return
  const had = cache[name]
  if (had && (had.u || (had.v === RULES && Date.now() - had.at < AGAIN))) return
  asked.add(name)
  const keep = (u) => {
    if (u === undefined) return
    cache[name] = { u: u || '', at: Date.now(), v: RULES }; save()
    if (u) window.dispatchEvent(new Event(ICON_FOUND_EVENT))
  }
  // A site with no name of its own is called by its address.
  if (site && site.toLowerCase() === name.toLowerCase()) {
    sites = sites.then(async () => {
      const { fetchSiteIcon } = await import('./webSync.js')
      const got = await fetchSiteIcon(site)
      keep(got ? await shrink(got) : got)
    }).catch(() => {})
    return
  }
  const term = STORE[name] || name
  apple = apple.then(async () => {
    const json = await askApple({ term, media: 'software', entity: 'software', limit: 25 })
    keep(json === undefined ? undefined : pickApp(json?.results, term))
    await new Promise(r => setTimeout(r, GAP_MS))
  }).catch(() => {})
}
