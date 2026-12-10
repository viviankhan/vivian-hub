// DUET's service worker. Its scope is /<repo>/duet/, which is longer than Bloom's, so
// inside DUET this worker answers and Bloom's does not. It keeps the app shell so DUET
// opens with no network. Data (Supabase) always goes to the network and is never cached,
// so what DUET shows is never an old copy dressed up as current.
const BUILD = '__BUILD_ID__'
const CACHE = 'duet-' + BUILD
const PRECACHE = ['__PRECACHE__']
const BASE = new URL('./', self.location).pathname

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll([BASE, BASE + 'index.html', ...PRECACHE.map(p => BASE + p)]).catch(() => {}))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('duet-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

function keep(req, res) {
  if (res && res.ok && res.type === 'basic') {
    const copy = res.clone()
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})
  }
  return res
}

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  let url
  try { url = new URL(req.url) } catch { return }
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith(BASE)) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(res => keep(req, res))
        .catch(() => caches.match(req).then(r => r || caches.match(BASE + 'index.html')).then(r => r || Response.error()))
    )
    return
  }
  if (url.pathname.includes('/assets/')) {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => keep(req, res))))
    return
  }
  event.respondWith(fetch(req).then(res => keep(req, res)).catch(() => caches.match(req).then(r => r || Response.error())))
})
