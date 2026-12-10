// DUET's shell: sign-in, the owner check, the data load, the refresh loop and the tab bar.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as api from './api.js'
import { Home, Talk, Projects, Activity, More } from './screens.jsx'
import { ago } from './ui.jsx'

const TABS = [['home', 'Home'], ['talk', 'Talk'], ['projects', 'Projects'], ['activity', 'Activity'], ['more', 'More']]
const REFRESH_MS = 30000

export default function App() {
  const [session, setSession] = useState(undefined)
  const [access, setAccess] = useState(null)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('home')
  const [openProject, setOpenProject] = useState(null)
  const [busy, setBusy] = useState(false)
  const [since, setSince] = useState(null)
  const seenMarked = useRef(false)

  useEffect(() => {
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
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible) }
  }, [access, refresh])

  // Runs a change, then reloads so the screen shows what the database now holds.
  const act = useCallback(async fn => {
    setBusy(true)
    try { await fn(); await refresh() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }, [refresh])

  const signOut = () => api.supabase.auth.signOut()

  if (!api.configured) return <Shell><p>DUET was built without its database settings, so it can't load.</p></Shell>
  if (session === undefined) return <Shell><p className="muted">Loading…</p></Shell>
  if (!session) return <Shell><SignIn /></Shell>
  if (access === 'not_owner') return (
    <Shell><p>This account isn't the one DUET belongs to.</p><button onClick={signOut}>Sign out</button></Shell>
  )
  if (!data) return <Shell>{error ? <p className="warn">{error}</p> : <p className="muted">Loading…</p>}</Shell>

  return (
    <div className="app">
      <header className="top">
        <h1>DUET</h1>
        <button className="link small" onClick={refresh} disabled={busy}>
          {busy ? 'Saving…' : `Updated ${ago(data.loadedAt)}`}
        </button>
      </header>
      {error && <div className="banner banner-error">{error} <button onClick={() => setError('')}>OK</button></div>}
      <main>
        {tab === 'home' && <Home data={data} since={since} act={act} go={setTab} />}
        {tab === 'talk' && <Talk data={data} act={act} />}
        {tab === 'projects' && <Projects data={data} act={act} open={openProject} setOpen={setOpenProject} />}
        {tab === 'activity' && <Activity data={data} />}
        {tab === 'more' && <More data={data} act={act} signOut={signOut} />}
      </main>
      <nav className="tabbar">
        {TABS.map(([k, t]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (k === 'projects') setOpenProject(null) }}>
            {t}{k === 'home' && data.decisions.some(d => d.status === 'pending') ? ' •' : ''}
          </button>
        ))}
      </nav>
    </div>
  )
}

function Shell({ children }) {
  return <div className="app"><header className="top"><h1>DUET</h1></header><main>{children}</main></div>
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
    <form className="section" onSubmit={submit}>
      <p>Sign in with your Bloom account.</p>
      <input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" />
      <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" />
      {err && <p className="warn small">{err}</p>}
      <button className="primary" disabled={busy || !email || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  )
}
