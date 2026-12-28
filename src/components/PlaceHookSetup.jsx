// src/components/PlaceHookSetup.jsx
// Location and phone signals, in Settings → Connections and nowhere else:
// whether they are arriving, and how to set them up on the phone.
//   • Where you are comes from the OwnTracks app, set up by one link
//     (lib/owntracks.js). It also reports the battery and charging
//     (lib/phoneSigns.js).
//   • Which apps you use comes from one Shortcuts automation per app.
//   • The rest (Hey Bloom, the wake time, bed and wake automations) is folded.
// Older links (a shortcut per place, "an app opened") still work; they are no
// longer offered because these two cover them. See lib/placeHooks.js.
import { useState, useEffect, useMemo } from 'react'
import { getPlaceHookKey, owntracksUrl, signalUrl, heyBloomUrl, wakeAlarmUrl, fetchLastReceived } from '../lib/placeHooks.js'
import { owntracksSetupLink, regionsFrom } from '../lib/owntracks.js'
import { getSavedPlaces } from '../lib/places.js'
import { thisDevice, lastHeard, lastReport } from '../lib/web.js'
import StatusPill from './StatusPill.jsx'

const btn = { display:'block', width:'100%', boxSizing:'border-box', padding:'10px', borderRadius:10, border:'1px solid var(--border)', background:'transparent', color:'var(--text)', fontWeight:600, fontSize:13, textAlign:'center', textDecoration:'none', cursor:'pointer', fontFamily:'inherit' }
const part = { borderTop:'1px solid var(--border)', paddingTop:12, marginTop:12 }
const head = { fontSize:13.5, fontWeight:600, color:'var(--text)' }
const small = { fontSize:12, color:'var(--muted)', lineHeight:1.5, margin:'4px 0 0' }

export default function PlaceHookSetup() {
  const [key, setKey] = useState(null)
  const [err, setErr] = useState('')
  const [last, setLast] = useState(null)       // what has arrived; null until read
  const [copied, setCopied] = useState('')
  const [byHand, setByHand] = useState('')   // a link to copy yourself, when the clipboard can't be written
  const [renewArmed, setRenewArmed] = useState(false)   // Replace link takes two taps: the old link stops working
  const [app, setApp] = useState('')
  const places = useMemo(() => getSavedPlaces(), []), regions = regionsFrom(places).length
  const onPhone = useMemo(() => !['Mac', 'computer'].includes(thisDevice(navigator.userAgent, navigator.maxTouchPoints).kind), [])

  useEffect(() => {
    let alive = true
    const load = () => fetchLastReceived().then(r => { if (alive) setLast(r) }).catch(() => {})
    load()
    const t = setInterval(load, 30000)
    return () => { alive = false; clearInterval(t) }
  }, [])
  const loadKey = async (fresh = false) => {
    setErr('')
    try { setKey(await getPlaceHookKey({ fresh })) } catch (e) { setErr(e.message || String(e)) }
  }
  useEffect(() => { if (onPhone) loadKey() }, [onPhone])
  const copy = async (what, text) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2000) } catch { setByHand(text) }
  }
  // Replacing the link can't be undone (OwnTracks and the shortcuts keep the old one
  // until they're set up again), so it takes a second tap, never the phone's question.
  const renew = () => {
    if (!renewArmed) { setRenewArmed(true); return }
    setRenewArmed(false); loadKey(true)
  }
  // `what` names the button for "Copied"; `words` is what it says until then.
  const linkButton = (what, words, url) => <button type="button" style={{ ...btn, marginTop:8 }} disabled={!key} data-testid={`copy-${what}`} onClick={() => copy(what, url(key))}>{copied === what ? 'Copied' : words}</button>

  const row = (name, at, testid) => {
    const h = at ? lastHeard(at) : null
    return (
      <div data-testid={testid} style={{ display:'flex', alignItems:'center', gap:8, padding:'5px 0', fontSize:13, color:'var(--text)' }}>
        <span style={{ flex:1, minWidth:0 }}>{name}</span>
        <StatusPill tone={!h ? 'off' : h.quiet ? 'wait' : 'ok'}>{h ? lastReport(at) : 'No reports yet'}</StatusPill>
      </div>
    )
  }
  return (
    <div data-testid="place-setup">
      {!last ? <p style={small}>Checking what has arrived…</p>
        : last.error ? <p style={small} data-testid="hook-error">Bloom couldn’t check what has arrived: {last.error}</p>
        : <>
            {row('Location', last.ping?.at, 'hook-location')}
            {row('Apps', last.app?.at, 'hook-apps')}
            {last.apps?.length > 0 && <p style={{ ...small, margin:0 }} data-testid="hook-app-names">{last.apps.join(', ')}</p>}
          </>}

      {!onPhone && <p style={{ ...small, ...part }} data-testid="hook-on-phone">This is set up on your phone. Open this page on it.</p>}
      {onPhone && <>
        <div style={part} data-testid="setup-location">
          <div style={head}>Location</div>
          <ol className="mind-steps">
            <li>Install <a href="https://apps.apple.com/app/id692424691" target="_blank" rel="noreferrer">OwnTracks</a>. To log arrivals and departures in the background, choose <b>Always</b> when asked for location access.</li>
            <li>Return here, then tap <b>Set up OwnTracks</b>.</li>
          </ol>
          {key && <a href={owntracksSetupLink(owntracksUrl(key), places)} data-testid="owntracks-setup" style={btn}>Set up OwnTracks</a>}
          {regions > 0 && <p style={small}>Adds {regions} saved {regions === 1 ? 'place' : 'places'} to OwnTracks so Bloom can record arrivals and departures. Set it up again after adding a place. Deleted places also need to be removed in OwnTracks.</p>}
          <p style={small}>OwnTracks can also report battery level and charging status.</p>
          <details className="ms-steps" style={{ marginTop:6 }}>
            <summary>Manual setup</summary>
            <p style={small}>In OwnTracks’ settings, set the mode to <b>HTTP</b> and paste this as the URL.</p>
            {linkButton('owntracks', 'Copy the URL', owntracksUrl)}
          </details>
        </div>

        <div style={part} data-testid="setup-apps">
          <div style={head}>Which apps you use</div>
          <ol className="mind-steps">
            <li>In <b>Shortcuts → Automation</b>, tap <b>+</b>, then <b>App</b>. Pick one app and tick both <b>Is Opened</b> and <b>Is Closed</b>. Choose <b>Run Immediately</b>.</li>
            <li>Add <b>Get Contents of URL</b> and paste the link for that app.</li>
          </ol>
          <input type="text" value={app} onChange={e => setApp(e.target.value)} placeholder="App name, like YouTube" aria-label="App name" maxLength={40} data-testid="app-name"
            style={{ width:'100%', boxSizing:'border-box', padding:'8px 10px', border:'1px solid var(--border)', borderRadius:10, fontFamily:'inherit', fontSize:16, background:'transparent', color:'var(--text)' }} />
          <button type="button" style={{ ...btn, marginTop:8 }} disabled={!key || !app.trim()} data-testid="copy-app" onClick={() => copy('app', signalUrl(key, 'toggle', app))}>{copied === 'app' ? 'Copied' : `Copy the link${app.trim() ? ` for ${app.trim()}` : ''}`}</button>
          <p style={small}>Do this once for each app you want. Bloom records when you open and close the apps you choose, not what you do in them.</p>
        </div>

        <details className="ms-steps" style={part}>
          <summary>More Shortcuts</summary>
          <p style={{ ...small, marginTop:10 }}><b>Hey Bloom.</b> Make a shortcut named <b>Bloom</b>: <b>Dictate Text</b>, then <b>Get Contents of URL</b> with this link (Method POST, Request Body JSON, a Text field named <b>text</b> set to the Dictated Text), then <b>Show Result</b>. Say “Hey Siri, Bloom”, then a to-do.</p>
          {linkButton('hey', 'Copy the Hey Bloom link', heyBloomUrl)}
          <p style={{ ...small, marginTop:14 }}><b>Wake time.</b> Answers with your next wake time, so a shortcut can set the alarm. The steps are under How you’re running → settings → Sleep &amp; evenings.</p>
          {linkButton('wake', 'Copy the wake time link', wakeAlarmUrl)}
          <p style={{ ...small, marginTop:14 }}><b>Waking up and going to bed.</b> In Automation, use Alarm → Is Stopped or Sleep → Waking Up for the first link, and Sleep → Bedtime Begins for the second. Each runs <b>Get Contents of URL</b>.</p>
          {linkButton('awake', 'Copy the waking up link', k => signalUrl(k, 'awake'))}
          {linkButton('asleep', 'Copy the going to bed link', k => signalUrl(k, 'asleep'))}
        </details>

        {byHand && <input readOnly value={byHand} aria-label="Link to copy" onFocus={e => e.target.select()}
          style={{ width:'100%', boxSizing:'border-box', marginTop:8, padding:'8px 10px', border:'1px solid var(--border)', borderRadius:10, fontFamily:'inherit', fontSize:13, background:'transparent', color:'var(--text)' }} />}
        <p style={{ ...small, marginTop:12 }}>Keep these links private. Anyone with one can submit check-ins as you.{key && <> <button type="button" className={'mind-link inline' + (renewArmed ? ' armed' : '')} data-testid="hook-renew" onClick={renew} onBlur={() => setRenewArmed(false)}>{renewArmed ? 'Tap again to replace it. The old link stops working.' : 'Replace link'}</button></>}</p>
        {err && <p role="alert" style={{ ...small, color:'#A63A2B' }}>{err}</p>}
      </>}
    </div>
  )
}
