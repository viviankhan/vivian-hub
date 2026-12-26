// src/components/PlaceHookSetup.jsx
// The "iPhone check-ins" panel: the one link every Shortcuts automation uses,
// through a "Bloom check-in" shortcut that sends where the phone is. Bloom
// matches each check-in to your places, so it knows where you were all day
// and when located items really started and ended, even with Bloom closed.
// See lib/placeHooks.js.
import { useState, useEffect } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import { getPlaceHookKey, checkinUrl, owntracksUrl, signalUrl, heyBloomUrl, wakeAlarmUrl, fetchLastReceived } from '../lib/placeHooks.js'

const btn = { width:'100%', padding:'10px', borderRadius:10, border:'1px solid var(--border)', background:'white', color:'var(--text)', fontWeight:600, fontSize:13, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }
const head = { fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', margin:'14px 0 4px' }
const steps = { fontSize:11.5, color:'var(--muted)', lineHeight:1.55, margin:0, paddingLeft:18 }

export default function PlaceHookSetup({ startOpen = false }) {
  const [open, setOpen] = useState(startOpen)
  const [key, setKey] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)

  // What has actually arrived, so "is it recording?" has an answer on screen.
  const [last, setLast] = useState(null)
  const [copiedWhat, setCopiedWhat] = useState('')
  const [appName, setAppName] = useState('')
  useEffect(() => {
    if (!open) return
    let alive = true
    const load = () => fetchLastReceived().then(r => { if (alive) setLast(r) }).catch(() => {})
    load()
    const t = setInterval(load, 30000)
    return () => { alive = false; clearInterval(t) }
  }, [open])
  const copyText = async (what, text) => {
    try { await navigator.clipboard.writeText(text); setCopiedWhat(what) }
    catch { window.prompt('Copy this link:', text) }
    setTimeout(() => setCopiedWhat(''), 2000)
  }
  const ago = (ms) => {
    const m = Math.round((Date.now() - ms) / 60000)
    if (m < 1) return 'just now'
    if (m < 60) return `${m} min ago`
    if (m < 48 * 60) return `${Math.round(m / 60)} h ago`
    return `${Math.round(m / 1440)} days ago`
  }

  const loadKey = async (fresh = false) => {
    setBusy(true); setErr('')
    try { setKey(await getPlaceHookKey({ fresh })) }
    catch (e) { setErr(e.message || String(e)) }
    finally { setBusy(false) }
  }
  useEffect(() => { if (open && !key) loadKey() }, [open])   // eslint-disable-line react-hooks/exhaustive-deps
  const copy = async () => {
    if (!key) return
    const url = checkinUrl(key)
    try { await navigator.clipboard.writeText(url); setCopied(true) }
    catch { window.prompt('Copy this link:', url) }
    setTimeout(() => setCopied(false), 2000)
  }
  const renew = () => {
    if (window.confirm('Make a new link? The Bloom check-in shortcut will stop working until you paste the new one in.')) loadKey(true)
  }

  return (
    <div style={{ marginTop:14, paddingTop:14, borderTop:'1px solid #F1EDF2' }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        style={{ display:'flex', alignItems:'center', width:'100%', gap:8, padding:0, border:'none', background:'none', cursor:'pointer', fontFamily:'DM Sans,sans-serif', textAlign:'left' }}>
        <span style={{ flex:1, minWidth:0 }}>
          <span style={{ display:'block', fontSize:13.5, fontWeight:500, color:'var(--text)' }}>Location &amp; phone signals</span>
          <span style={{ display:'block', fontSize:11, color:'var(--muted)', marginTop:1, lineHeight:1.35 }}>Record where you are and when the phone is in use, even with Bloom closed.</span>
        </span>
        <span style={{ fontSize:9, color:'var(--muted)' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ marginTop:10 }}>
          <div data-testid="hook-status" style={{ fontSize:12, lineHeight:1.5, padding:'8px 10px', borderRadius:10, background: last?.ping ? '#E7F3EC' : '#FDEFD9', color: last?.ping ? '#2F6B4F' : '#9A4B0B' }}>
            {!last ? 'Checking what Bloom has received…'
              : last.error ? `Bloom couldn’t read your check-ins: ${last.error}`
              : last.ping ? `Location is arriving: last check-in ${ago(last.ping.at)}.`
              : 'No location has arrived yet. Until one does, Bloom only knows where you are while it’s open.'}
            {last && !last.error && (last.signal ? ` Last phone signal ${ago(last.signal.at)} (${last.signal.name}).` : ' No phone signals yet.')}
          </div>

          <div style={head}>Easiest: the OwnTracks app</div>
          <ol style={steps}>
            <li>Install <b>OwnTracks</b> and allow location <b>Always</b>.</li>
            <li>In its settings, set the mode to <b>HTTP</b> and paste this as the <b>URL</b>:</li>
          </ol>
          <button type="button" disabled={!key} onClick={() => copyText('ot', owntracksUrl(key))} style={{ ...btn, margin:'8px 0' }}>{copiedWhat === 'ot' ? 'Copied ✓' : 'Copy OwnTracks URL'}</button>
          <div style={{ fontSize:10.5, color:'var(--muted)', lineHeight:1.45 }}>
            <b>For places you stop at (the gym, a café):</b> in OwnTracks, open <b>Regions</b> and add each one. OwnTracks then tells Bloom the moment you enter and leave it, even in “significant” mode, which otherwise says little once you’ve stopped. Or switch the mode to <b>Move</b>, which reports often and costs more battery.<br /><br />
            It then reports where the phone is in the background, with no automations. Its “significant changes” mode is easy on the battery; “move” mode is more exact. Come back here after a walk: the line above should say a check-in arrived.
          </div>

          <div style={head}>From OwnTracks alone, no Shortcuts</div>
          <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5 }}>
            OwnTracks also tells Bloom the battery level and whether the phone is charging. From that Bloom works out when you plugged in, when you unplugged, when the battery was falling fast because you were on it, and when you’re up for the day (which sends the good-morning notification). Nothing to set up. It only knows what OwnTracks reports: in “significant” mode that is very little while you’re home at night; “Move” mode reports through the night, for more battery.
          </div>

          <div style={head}>Hey Bloom: say a to-do out loud</div>
          <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5 }}>
            Make a shortcut named <b>Bloom</b> with three actions: <b>Dictate Text</b>; <b>Get Contents of URL</b> (this link, Method POST, Request Body JSON, one Text field named <b>text</b> set to the Dictated Text); <b>Show Result</b>. Then “Hey Siri, Bloom”, wait for it to listen, and say “I need to buy paper towels”. It lands on tomorrow unless you name a day (“tonight”, “on Friday”).
          </div>
          <button type="button" disabled={!key} data-testid="hey-bloom-link" onClick={() => copyText('hey', heyBloomUrl(key))} style={{ ...btn, margin:'8px 0 0' }}>{copiedWhat === 'hey' ? 'Copied ✓' : 'Copy link: Hey Bloom'}</button>

          <div style={head}>Wake-up alarm</div>
          <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5 }}>
            This link answers with Bloom’s next wake time, like “7:30 AM”, or “none”. A Shortcut can read it and set your alarm while Bloom is closed. It needs a connection that reaches Bloom. The steps are under How you’re running → settings → Sleep & evenings.
          </div>
          <button type="button" disabled={!key} data-testid="wake-alarm-link" onClick={() => copyText('wake', wakeAlarmUrl(key))} style={{ ...btn, margin:'8px 0 0' }}>{copiedWhat === 'wake' ? 'Copied ✓' : 'Copy link: wake time'}</button>

          <div style={head}>Optional: Shortcuts, for more detail</div>
          <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5 }}>
            Which apps you use, and the exact minute the alarm stops, are things only the phone’s own Shortcuts can report. Skip this unless you want them. In <b>Shortcuts → Automation</b>, make an automation for each of these that runs <b>Get Contents of URL</b> with its link (Run Immediately):
          </div>
          {[
            ['active', 'When I open an app', 'Trigger: App → pick the apps you use most → Is Opened. This is what tells Bloom the phone is in use late at night.'],
            ['awake', 'When I wake up', 'Trigger: Alarm → Is Stopped, or Sleep → Waking Up. Also sends the good-morning notification.'],
            ['asleep', 'When I go to bed', 'Trigger: Sleep → Bedtime Begins, or the Sleep Focus turning on.'],
            ['plug', 'When I plug in to charge', 'Trigger: Charger → Is Connected. Optional.'],
          ].map(([sig, title, how]) => (
            <div key={sig} style={{ marginTop:8 }}>
              <button type="button" disabled={!key} data-testid={`signal-${sig}`} onClick={() => copyText(sig, signalUrl(key, sig))} style={btn}>{copiedWhat === sig ? 'Copied ✓' : `Copy link: ${title}`}</button>
              <div style={{ fontSize:10.5, color:'var(--muted)', lineHeight:1.45, marginTop:3 }}>{how}</div>
            </div>
          ))}
          <div style={head}>App use: recorded without you logging</div>
          <div style={{ fontSize:11.5, color:'var(--muted)', lineHeight:1.5 }}>
            iPhone doesn’t let a web app read Screen Time. This is the way round it: the phone tells Bloom each time you open the apps you choose, so your late nights and your phone use are on record even on days you log nothing. In <b>Shortcuts → Automation → App</b>, pick an app, <b>Is Opened</b>, Run Immediately, and add <b>Get Contents of URL</b> with the link below. Do one per app you want named (or pick several apps in one automation and leave the name blank). A second automation with <b>Is Closed</b> and the “left” link lets Bloom measure time between the two signals. Without it, the minutes are an estimate.
          </div>
          <input type="text" value={appName} onChange={e => setAppName(e.target.value)} placeholder="App name, e.g. Claude (optional)" maxLength={40} data-testid="app-name"
            style={{ width:'100%', boxSizing:'border-box', margin:'8px 0 0', padding:'8px 10px', border:'1px solid var(--border)', borderRadius:10, fontFamily:'inherit', fontSize:16, background:'#fff', color:'var(--text)' }} />
          <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:8 }}>
            <button type="button" disabled={!key} data-testid="signal-open" onClick={() => copyText('open', signalUrl(key, 'open', appName))} style={btn}>{copiedWhat === 'open' ? 'Copied ✓' : `Copy link: ${appName.trim() || 'an app'} opened`}</button>
            <button type="button" disabled={!key} data-testid="signal-close" onClick={() => copyText('close', signalUrl(key, 'close', appName))} style={btn}>{copiedWhat === 'close' ? 'Copied ✓' : `Copy link: ${appName.trim() || 'an app'} left`}</button>
          </div>
          <div style={{ fontSize:10.5, color:'var(--muted)', lineHeight:1.45, marginTop:8 }}>
            For ChatGPT, Claude, or WhatsApp, make a named pair for each app. It records when you open or leave the app, not your messages, call times, or activity in a browser tab. Trigger names differ a little between iOS versions. Without these, bedtime is read from the last time Bloom itself was open and the last time the phone moved.
          </div>

          <div style={head}>Or: a shortcut per place</div>
          <ol style={steps}>
            <li>In <b>Shortcuts</b>, on the <b>Shortcuts</b> tab, tap <b>+</b> and name it <b>Bloom check-in</b>.</li>
            <li>Add the action <b>Get Current Location</b>.</li>
            <li>Add <b>Get Contents of URL</b> and paste this link:</li>
          </ol>
          <button type="button" disabled={!key} onClick={copy} style={{ ...btn, margin:'8px 0' }}>{copied ? 'Copied ✓' : busy ? 'Getting your link…' : 'Copy check-in link'}</button>
          <ol start={4} style={steps}>
            <li>In the pasted link, select <b>LAT</b>, tap <b>Current Location</b> above the keyboard, then tap the blue bubble and pick <b>Latitude</b>.</li>
            <li>Do the same for <b>LNG</b> with <b>Longitude</b>.</li>
            <li>Tap <InlineIcon id="play" /> to test it: it should say <b>Bloom: checked in.</b></li>
          </ol>
          <div style={head}>For each place</div>
          <ol style={steps}>
            <li><b>Automation</b> → <b>+</b> → <b>Arrive</b> or <b>Leave</b>, pick the place, <b>Run Immediately</b>.</li>
            <li><b>New Blank Automation</b> → add <b>Run Shortcut</b> → choose <b>Bloom check-in</b>.</li>
          </ol>
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:10, lineHeight:1.45 }}>
            Bloom puts each check-in under the nearest place you've saved; anywhere else shows as “Somewhere else” under Where you were on Today, and you can name it there. A block with a place and Start on arrival runs from when you got there to when you left. Keep the link private: anyone with it can check you in.
          </div>
          {err && <div style={{ fontSize:10.5, color:'#DC2626', marginTop:8 }}>{err}</div>}
          {key && (
            <button type="button" onClick={renew}
              style={{ marginTop:10, fontSize:11, padding:'5px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border:'1px solid var(--border)', background:'white', color:'var(--muted)' }}>
              Make a new link
            </button>
          )}
        </div>
      )}
    </div>
  )
}
