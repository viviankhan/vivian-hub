import React, { useState, useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import Auth from './components/Auth.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './styles/index.css'
import { applySavedAppearance } from './lib/appearance.js'
import { authEnabled, initAuth, onAuth } from './lib/auth.js'
import { sheetOpen, swipeSheets } from './lib/swipeClose.js'
import { registerServiceWorker } from './lib/notifications.js'

// Apply the saved font + accent theme before the first paint, so the app never
// flashes the default look on load. Guarded so a bad saved value can't stop the
// app from mounting.
try { applySavedAppearance() } catch (e) { console.error('[Bloom] appearance init failed:', e) }

// Ask the browser to keep our storage durable. Supabase keeps the signed-in
// session in localStorage; when the OS evicts a web app's storage (iOS/WebKit
// does this under storage pressure or its script-writable-storage timer), that
// session goes with it and the next open lands on the login screen. Requesting
// persistent storage is the one web-platform lever against that eviction — it's
// honored on Android/desktop installed PWAs, a harmless no-op where it isn't.
// Best-effort: never let it block startup.
try {
  if (navigator.storage?.persist) {
    navigator.storage.persisted?.().then(already => {
      if (!already) navigator.storage.persist().catch(() => {})
    }).catch(() => {})
  }
} catch (e) { /* storage API unavailable — ignore */ }

// Register the service worker at startup rather than from inside <App>. The
// worker is what caches the app itself (index.html + the hashed bundles), so it
// has to be installed before the first time the network is gone — including on
// the very first visit, and whether or not anyone is signed in yet. It's
// memoized, so the later call from the notifications panel joins this one.
try { registerServiceWorker(sheetOpen) } catch (e) { console.warn('[Bloom] service worker registration failed:', e) }

// ── Account gate ────────────────────────────────────────────────
// Without Supabase (local dev / localStorage mode) there are no accounts — the
// app just opens. With Supabase configured, the app is gated behind a real
// login; App only mounts once someone is signed in, so its data load runs for
// the right account. Keying <App> on the user id remounts it cleanly when the
// account changes (sign out → sign in as someone else).
function Root() {
  // `ready` flips once the initial session has loaded, so a signed-in user never
  // flashes the login screen while that resolves. `uid` is the current account.
  const [ready, setReady] = useState(!authEnabled)
  const [uid, setUid] = useState(null)

  useEffect(() => {
    if (!authEnabled) return
    let alive = true
    // Nothing below this screen can be reached until `ready` flips, so it must
    // never be the last word. initAuth caps how long it will wait on Supabase,
    // but it also touches this device's storage on the way — and a browser
    // whose storage never answers would otherwise leave everyone parked on the
    // splash forever. Past this deadline we show the gate anyway: signing in
    // still works, and a session that resolves late still lands the user
    // straight in their planner.
    const deadline = setTimeout(() => {
      if (!alive) return
      console.warn('[Bloom] the session took too long to load — opening the sign-in screen')
      setReady(true)
    }, 12000)
    const open = () => { clearTimeout(deadline); if (alive) setReady(true) }
    initAuth().then(open, open)
    // onAuth fires immediately with the current user, then on every change.
    const off = onAuth(user => { if (alive) setUid(user?.id || null) })
    return () => { alive = false; clearTimeout(deadline); off() }
  }, [])

  if (!ready) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="serif" style={{ fontSize: 34, fontWeight: 700, color: 'var(--forest)', opacity: .5 }}>Bloom</div>
      </div>
    )
  }
  // `uid` is set from a remembered account when there's no network to confirm
  // the session with (see initAuth), so an offline launch lands in the app on
  // cached data instead of on a login screen the user couldn't get past anyway.
  if (authEnabled && !uid) return <Auth />
  return <App key={uid || 'local'} />
}

swipeSheets()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Root />
    </ErrorBoundary>
  </React.StrictMode>
)
