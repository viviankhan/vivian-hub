// src/components/PlaceHookSetup.jsx
<<<<<<< HEAD
// The "iPhone check-ins" panel: the one link every Shortcuts automation uses,
// through a "Bloom check-in" shortcut that sends where the phone is. Bloom
// matches each check-in to your places, so it knows where you were all day
// and when located items really started and ended, even with Bloom closed.
// See lib/placeHooks.js.
import { useState, useEffect } from 'react'
import { InlineIcon } from './IconPicker.jsx'
import { getPlaceHookKey, checkinUrl, owntracksUrl, signalUrl, heyBloomUrl, wakeAlarmUrl, fetchLastReceived } from '../lib/placeHooks.js'
=======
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
>>>>>>> origin/main

const btn = { display:'block', width:'100%', boxSizing:'border-box', padding:'10px', borderRadius:10, border:'1px solid var(--border)', background:'transparent', color:'var(--text)', fontWeight:600, fontSize:13, textAlign:'center', textDecoration:'none', cursor:'pointer', fontFamily:'inherit' }
const part = { borderTop:'1px solid var(--border)', paddingTop:12, marginTop:12 }
const head = { fontSize:13.5, fontWeight:600, color:'var(--text)' }
const small = { fontSize:12, color:'var(--muted)', lineHeight:1.5, margin:'4px 0 0' }

export default function PlaceHookSetup() {
  const [key, setKey] = useState(null)
  const [err, setErr] = useState('')
  const [last, setLast] = useState(null)       // what has arrived; null until read
  const [copied, setCopied] = useState('')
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
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2000) } catch { window.prompt('Copy this link:', text) }
  }
  const renew = () => {
    if (window.confirm('Replace this link? OwnTracks and shortcuts using the old link will stop until you reconnect them.')) loadKey(true)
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
<<<<<<< HEAD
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
=======
          {key && <a href={owntracksSetupLink(owntracksUrl(key), places)} data-testid="owntracks-setup" style={btn}>Set up OwnTracks</a>}
          {regions > 0 && <p style={small}>Adds {regions} saved {regions === 1 ? 'place' : 'places'} to OwnTracks so Bloom can record arrivals and departures. Set it up again after adding a place. Deleted places also need to be removed in OwnTracks.</p>}
          <p style={small}>OwnTracks can also report battery level and charging status.</p>
          <details className="ms-steps" style={{ marginTop:6 }}>
            <summary>Manual setup</summary>
            <p style={small}>In OwnTracks’ settings, set the mode to <b>HTTP</b> and paste this as the URL.</p>
            {linkButton('owntracks', 'Copy the URL', owntracksUrl)}
          </details>
>>>>>>> origin/main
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

        <p style={{ ...small, marginTop:12 }}>Keep these links private. Anyone with one can submit check-ins as you.{key && <> <button type="button" className="mind-link inline" data-testid="hook-renew" onClick={renew}>Replace link</button></>}</p>
        {err && <p role="alert" style={{ ...small, color:'#A63A2B' }}>{err}</p>}
      </>}
    </div>
  )
}
