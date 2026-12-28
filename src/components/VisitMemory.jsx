// src/components/VisitMemory.jsx
// Settings → Connections → Location & phone signals: remember where you spend
// time while Bloom is open, on this device only (lib/visits.js). Separate from
// OwnTracks above it, which also works while Bloom is closed.
import { useState, useEffect } from 'react'
import { geolocationSupported } from '../lib/geofence.js'
import { trackingEnabled, setTracking, getVisits, VISITS_EVENT } from '../lib/visits.js'

const small = { fontSize:12, color:'var(--muted)', lineHeight:1.5, margin:'4px 0 0' }

export default function VisitMemory({ pushUndo = null }) {
  const [on, setOn] = useState(false)
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    const sync = () => { trackingEnabled().then(setOn).catch(() => {}); setCount(getVisits().length) }
    sync()
    window.addEventListener(VISITS_EVENT, sync)
    return () => window.removeEventListener(VISITS_EVENT, sync)
  }, [])
  const toggle = async () => {
    setBusy(true); setErr('')
    try { await setTracking(!on); setOn(!on) }
    catch (e) { setErr(e && e.code === 1 ? 'Location is blocked for Bloom — allow it in your device settings first.' : 'Couldn’t get your location just now. Try again.') }
    finally { setBusy(false) }
  }
  // One tap forgets them; Undo puts the list back as it was.
  const clear = () => {
    let before = null
    try { before = localStorage.getItem('bloom_visits') } catch {}
    try { localStorage.removeItem('bloom_visits') } catch {}
    try { window.dispatchEvent(new Event(VISITS_EVENT)) } catch {}
    pushUndo?.('forgot the places Bloom remembered', () => {
      try { if (before != null) localStorage.setItem('bloom_visits', before) } catch {}
      try { window.dispatchEvent(new Event(VISITS_EVENT)) } catch {}
    })
  }
  if (!geolocationSupported()) return null
  return (
    <div data-testid="visit-memory" style={{ borderTop:'1px solid var(--border)', paddingTop:12, marginTop:12 }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12 }}>
        <div>
          <div style={{ fontSize:13.5, fontWeight:600, color:'var(--text)' }}>Only while Bloom is open</div>
          <p style={small}>Remembers where you spend time, so you can ask the Assistant “How long was I at work?”. Kept only on this device.</p>
        </div>
        <button type="button" onClick={toggle} disabled={busy} role="switch" aria-checked={on} aria-label="Remember where I spend time while Bloom is open" data-testid="visit-memory-toggle"
          style={{ flexShrink:0, borderRadius:10, padding:'10px 16px', fontSize:13, fontWeight:600, cursor:'pointer', fontFamily:'DM Sans,sans-serif', background: on ? 'transparent' : 'var(--forest)', color: on ? 'var(--teal)' : 'var(--green-light)', border:`1px solid ${on ? 'var(--teal)' : 'var(--forest)'}` }}>
          {busy ? '…' : on ? 'On' : 'Turn on'}
        </button>
      </div>
      {err && <p role="alert" style={{ ...small, color:'var(--coral)' }}>{err}</p>}
      {count > 0 && (
        <p style={small}>{count} visit{count > 1 ? 's' : ''} remembered · <button type="button" onClick={clear} style={{ border:'none', background:'none', padding:0, color:'var(--coral)', font:'inherit', cursor:'pointer', textDecoration:'underline' }}>Forget them</button></p>
      )}
    </div>
  )
}
