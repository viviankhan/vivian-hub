// DUET's shell: sign-in, the owner check, the data load, live updates and the tab bar.
// The whole app is sized to the part of the screen the phone keyboard leaves visible,
// so the chat's text box always sits just above the keyboard.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as api from './api.js'
import { Chat, Today, Projects, More } from './screens.jsx'

const TABS = [['chat', 'Chat'], ['today', 'Today'], ['projects', 'Projects'], ['more', 'More']]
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

// True while a text box is being typed in, so the tab bar can step aside for the keyboard.
function useTyping() {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const isField = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(el.type)))
    const onIn = e => { if (isField(e.target)) setTyping(true) }
    const onOut = () => setTimeout(() => setTyping(isField(document.activeElement)), 50)
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut) }
  }, [])
  return typing
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [access, setAccess] = useState(null)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('chat')
  const [openProject, setOpenProject] = useState(null)
  const [since, setSince] = useState(null)
  const seenMarked = useRef(false)
  useVisibleViewport()
  const typing = useTyping()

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

  const pending = data.decisions.some(d => d.status === 'pending')
  return (
    <div className={`app ${typing ? 'typing' : ''} tab-${tab}`}>
      <header className="top">
        <h1>{tab === 'chat' ? 'DUET' : TABS.find(t => t[0] === tab)[1]}</h1>
        {api.demo && <span className="demo-tag">Sample data</span>}
      </header>
      {error && <div className="banner banner-error"><span>{error}</span><button onClick={() => setError('')}>OK</button></div>}
      <main className={tab === 'chat' ? 'main-chat' : 'main-scroll'}>
        {tab === 'chat' && <Chat data={data} act={act} setData={setData} />}
        {tab === 'today' && <Today data={data} since={since} act={act} />}
        {tab === 'projects' && <Projects data={data} act={act} open={openProject} setOpen={setOpenProject} />}
        {tab === 'more' && <More data={data} act={act} signOut={signOut} />}
      </main>
      <nav className="tabbar">
        {TABS.map(([k, t]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (k === 'projects') setOpenProject(null) }}>
            {t}{k === 'today' && pending && <span className="dot" aria-label="needs you" />}
          </button>
        ))}
      </nav>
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
