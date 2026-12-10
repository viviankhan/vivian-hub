// DUET's shell: sign-in, the owner check, the data load, live updates and the menu.
// The whole app is sized to the part of the screen the phone keyboard leaves visible,
// so the chat's text box always sits just above the keyboard.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as api from './api.js'
import { Chat, Menu, Needs, Projects, Activity, More } from './screens.jsx'

// The chat is the whole app; everything else is one tap away behind Menu.
const TITLES = { menu: 'Menu', needs: 'Needs you', projects: 'Projects', activity: 'Activity', more: 'Settings' }
const REFRESH_MS = 30000

// Keeps --app-h and --app-top equal to the visible part of the screen. On an iPhone the
// keyboard shrinks the visible part without resizing the page, so this is what keeps
// the text box above it.
function useVisibleViewport() {
  useEffect(() => {
    const vv = window.visualViewport
    const root = document.documentElement
    const set = () => {
      root.style.setProperty('--app-h', `${vv ? vv.height : window.innerHeight}px`)
      root.style.setProperty('--app-top', `${vv ? vv.offsetTop : 0}px`)
    }
    set()
    vv?.addEventListener('resize', set)
    vv?.addEventListener('scroll', set)
    window.addEventListener('resize', set)
    return () => {
      vv?.removeEventListener('resize', set)
      vv?.removeEventListener('scroll', set)
      window.removeEventListener('resize', set)
    }
  }, [])
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [access, setAccess] = useState(null)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [view, setView] = useState('chat')
  const [openProject, setOpenProject] = useState(null)
  const [since, setSince] = useState(null)
  const seenMarked = useRef(false)
  useVisibleViewport()

  useEffect(() => {
    if (api.demo) { setSession({ demo: true }); return }
    if (!api.configured) { setSession(null); return }
    api.supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = api.supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) { setAccess(null); return }
    api.claim().then(setAccess).catch(e => setError(e.message))
  }, [session])

  const refresh = useCallback(async () => {
    try {
      const d = await api.loadAll()
      setData(d)
      setError('')
      if (!seenMarked.current) {
        // Remember when she was last here before this visit, then record this visit.
        seenMarked.current = true
        setSince(d.control?.last_seen_at || null)
        api.markSeen().catch(() => {})
      }
    } catch (e) { setError(e.message) }
  }, [])

  useEffect(() => {
    if (access !== 'owner' && access !== 'claimed') return
    refresh()
    const t = setInterval(() => { if (document.visibilityState === 'visible') refresh() }, REFRESH_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    // A new message reloads the screen within a second or two, instead of at the next refresh.
    let pending = null
    const stop = api.onMessagesChange(() => { clearTimeout(pending); pending = setTimeout(refresh, 400) })
    return () => { clearInterval(t); clearTimeout(pending); stop(); document.removeEventListener('visibilitychange', onVisible) }
  }, [access, refresh])

  // Runs a change, then reloads so the screen shows what the database now holds.
  const act = useCallback(async fn => {
    try { await fn(); await refresh() } catch (e) { setError(e.message); throw e }
  }, [refresh])

  const signOut = () => api.supabase?.auth.signOut()

  if (!api.configured) return <Shell><p>DUET was built without its database settings, so it can't load.</p></Shell>
  if (session === undefined) return <Shell><p className="muted">Loading…</p></Shell>
  if (!session) return <Shell><SignIn /></Shell>
  if (access === 'not_owner') return (
    <Shell><p>This account isn't the one DUET belongs to.</p><button onClick={signOut}>Sign out</button></Shell>
  )
  if (!data) return <Shell>{error ? <p className="warn">{error}</p> : <p className="muted">Loading…</p>}</Shell>

  const pending = data.decisions.filter(d => d.status === 'pending').length
  const go = v => { setView(v); if (v === 'projects') setOpenProject(null) }
  return (
    <div className="app">
      <header className="top">
        {view === 'chat' ? <h1>DUET</h1> : (
          <button className="link back-top" onClick={() => go(view === 'menu' ? 'chat' : 'menu')}>
            ‹ {view === 'menu' ? 'Chat' : 'Menu'}
          </button>
        )}
        {view !== 'chat' && <span className="top-title">{TITLES[view]}</span>}
        {api.demo && <span className="demo-tag">Sample data</span>}
        {view === 'chat' && (
          <button className="menu-button" onClick={() => go('menu')}>Menu{pending ? <span className="dot" aria-label="needs you" /> : null}</button>
        )}
      </header>
      {error && <div className="banner banner-error"><span>{error}</span><button onClick={() => setError('')}>OK</button></div>}
      <main className={view === 'chat' ? 'main-chat' : 'main-scroll'}>
        {view === 'chat' && <Chat data={data} act={act} go={go} />}
        {view === 'menu' && <Menu data={data} go={go} />}
        {view === 'needs' && <Needs data={data} act={act} />}
        {view === 'projects' && <Projects data={data} act={act} open={openProject} setOpen={setOpenProject} />}
        {view === 'activity' && <Activity data={data} since={since} />}
        {view === 'more' && <More data={data} act={act} signOut={signOut} />}
      </main>
    </div>
  )
}

function Shell({ children }) {
  return <div className="app"><header className="top"><h1>DUET</h1></header><main className="main-scroll">{children}</main></div>
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async e => {
    e.preventDefault()
    setBusy(true); setErr('')
    const { error } = await api.supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setErr(error.message)
    setBusy(false)
  }
  return (
    <form className="signin" onSubmit={submit}>
      <p>Sign in with your Bloom account.</p>
      <input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" />
      <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" />
      {err && <p className="warn small">{err}</p>}
      <button className="primary wide" disabled={busy || !email || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  )
}
