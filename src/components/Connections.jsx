// src/components/Connections.jsx
// Everything that connects Bloom to something outside it, in one place:
// Settings → Connections. Websites (NextDNS), music (ListenBrainz), and the
// phone's location and signals. The same Websites and Music forms are also in
// the How you're running card's own settings.
import { useState, useEffect, useRef, useMemo } from 'react'
import { webSyncAvailable, getWebSource, connectWeb, deviceProfileUrl, fetchWebDevices } from '../lib/webSync.js'
import { webStatus, webStatusWith, thisDevice, dnsAddress, lastHeard, deviceLabel } from '../lib/web.js'
import { placeHooksAvailable } from '../lib/placeHooks.js'
import PlaceHookSetup from './PlaceHookSetup.jsx'

const TONE = { ok: ['#E7F3EC', '#2F6B4F'], bad: ['#FBE4E1', '#A63A2B'], wait: ['#FDEFD9', '#9A4B0B'], off: ['#EEF0F3', '#5F6B7A'] }
export function StatusPill({ tone = 'off', children, testid }) {
  const [bg, fg] = TONE[tone] || TONE.off
  return <span data-testid={testid} style={{ display: 'inline-block', padding: '2px 9px', borderRadius: 12, background: bg, color: fg, fontSize: 11.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{children}</span>
}

const go = { display: 'block', width: '100%', boxSizing: 'border-box', padding: '10px', borderRadius: 10, border: '1px solid var(--border)', background: 'white', color: 'var(--text)', fontWeight: 600, fontSize: 13, textAlign: 'center', textDecoration: 'none', cursor: 'pointer', fontFamily: 'inherit' }
const APPLE = ['iPhone', 'iPad', 'Mac']

// Websites (NextDNS): paste one key, then one button on each device. `onChange`
// tells whoever shows it that the connection changed; `onStatus` hands up the
// state for a pill.
export function WebConnect({ onChange, onStatus }) {
  const [src, setSrc] = useState(undefined)      // undefined until read
  const [devices, setDevices] = useState(null)
  const load = async () => {
    const s = await getWebSource().catch(() => null)
    const d = s ? await fetchWebDevices().catch(() => null) : null
    setSrc(s); setDevices(d); onStatus?.(webStatusWith(s, d))
  }
  useEffect(() => { if (webSyncAvailable) load(); else onStatus?.(webStatus(null)) }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  const [key, setKey] = useState('')
  const [note, setNote] = useState('')
  const [choose, setChoose] = useState(null)
  const [busy, setBusy] = useState(false)
  const connect = async (profileId = '') => {
    setBusy(true); setNote('Checking with NextDNS…')
    const r = await connectWeb({ apiKey: key, profileId })
    setBusy(false)
    if (r.error) return setNote(r.error)
    if (r.choose) { setChoose(r.choose); return setNote('') }
    setChoose(null); setKey('')
    setNote(r.logsOff ? 'NextDNS is connected, but website logging is off. Turn on Logs in NextDNS Settings.' : 'Connected.')
    await load(); onChange?.()
  }

  const here = useMemo(() => thisDevice(navigator.userAgent, navigator.maxTouchPoints), [])
  const [name, setName] = useState(here.name)
  const [copied, setCopied] = useState('')
  const copy = async (what, text) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2000) } catch { window.prompt('Copy this:', text) }
  }

  if (!webSyncAvailable) return <div className="mind-field wide" data-testid="web-setup"><span>Sign in to connect websites.</span></div>
  if (src === undefined) return <div className="mind-field wide" data-testid="web-setup"><span>Loading…</span></div>

  const st = webStatus(src)
  const apple = APPLE.includes(here.kind)
  const called = name.trim() || here.name
  const keyForm = (
    <>
      <input type="password" value={key} placeholder="NextDNS API key" autoComplete="off" autoCapitalize="off" autoCorrect="off" aria-label="NextDNS API key" data-testid="dns-key" onChange={e => { setKey(e.target.value); setChoose(null) }} />
      {choose
        ? <div data-testid="dns-choose"><span>Which NextDNS configuration do your devices use?</span>
            <div className="mind-links left">{choose.map(p => <button key={p.id} type="button" className="mind-link" disabled={busy} onClick={() => connect(p.id)}>{p.name}{p.name !== p.id && ` (${p.id})`}</button>)}</div></div>
        : <div className="mind-links left"><button type="button" className="mind-link" data-testid="dns-save" disabled={!key.trim() || busy} onClick={() => connect()}>Connect</button></div>}
    </>
  )
  return (
    <div className="mind-field wide" data-testid="web-setup">
      {st.tone === 'bad' && <div data-testid="dns-problem" style={{ padding: '8px 10px', borderRadius: 10, background: TONE.bad[0], color: TONE.bad[1], fontSize: 12.5, lineHeight: 1.45 }}>{st.detail}</div>}
      {!src && (
        <>
          <ol className="mind-steps">
            <li><a href="https://my.nextdns.io/signup" target="_blank" rel="noreferrer">Create a NextDNS account</a> or sign in.</li>
            <li>Copy your API key from the bottom of the <a href="https://my.nextdns.io/account" target="_blank" rel="noreferrer">NextDNS Account page</a>. Paste it here and keep it private.</li>
          </ol>
          {keyForm}
        </>
      )}
      {note && <span role="status" data-testid="dns-note">{note}</span>}
      {src && (
        <>
          {devices === null ? <span>Bloom couldn’t check your devices just now.</span>
            : !devices.length ? <span data-testid="web-devices-none">No devices have reported yet.</span>
            : <div data-testid="web-devices-heard">{devices.map(d => {
                const h = lastHeard(d.at)
                return <div key={d.name} data-testid="web-device" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', fontSize: 13, color: 'var(--text)' }}>
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{deviceLabel(d.name)}</span>
                  <StatusPill tone={h.quiet ? 'wait' : 'ok'}>{h.words}</StatusPill>
                </div>
              })}</div>}

          <div data-testid="web-this" style={{ borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 4 }}>
            <label style={{ display: 'block', fontSize: 12.5, color: 'var(--text)' }}>Name for this {here.kind}
              <input type="text" value={name} maxLength={40} data-testid="dns-name" onChange={e => setName(e.target.value.replace(/[|/]/g, ' '))} /></label>
            {apple ? (
              <>
                <a href={deviceProfileUrl(src.profile_id, called)} target="_blank" rel="noreferrer" data-testid="dns-profile" style={{ ...go, marginTop: 8 }}>Set up this {here.kind}</a>
                <ol className="mind-steps">
                  {here.kind === 'Mac'
                    ? <><li>Open the file that downloads.</li><li>In System Settings → General → Device Management, double-click <b>Bloom websites</b> and install it. On an older Mac it’s under Privacy &amp; Security → Profiles.</li></>
                    : <><li>Tap <b>Allow</b> to download the profile.</li><li>Open Settings, tap <b>Profile Downloaded</b> near the top, then <b>Install</b>.</li></>}
                  <li>If an older NextDNS profile conflicts, replace only that profile, not unrelated profiles.{here.kind !== 'Mac' && ' They’re in General → VPN & Device Management.'}</li>
                </ol>
                {here.kind !== 'Mac' && <div className="mind-links left"><button type="button" className="mind-link" data-testid="dns-copy-profile" onClick={() => copy('profile', deviceProfileUrl(src.profile_id, called))}>{copied === 'profile' ? 'Copied' : 'Nothing downloaded? Copy the link for Safari'}</button></div>}
              </>
            ) : here.kind === 'Android' ? (
              <span>On Android, install the NextDNS app and enter the ID <b>{src.profile_id}</b> in its settings.</span>
            ) : (
              <>
                <button type="button" data-testid="dns-copy" style={{ ...go, marginTop: 8 }} onClick={() => copy('dns', dnsAddress(src.profile_id, called))}>{copied === 'dns' ? 'Copied' : 'Copy the address'}</button>
                <ol className="mind-steps">
                  <li>In Chrome or Edge settings, search for <b>secure DNS</b>.</li>
                  <li>Choose a custom provider and paste the address.</li>
                </ol>
                <span>That covers this browser. For every app on a Windows computer, use the NextDNS app with the ID <b>{src.profile_id}</b>.</span>
              </>
            )}
            <span>Setting up another device? Open this page on it.</span>
          </div>

          <details className="ms-steps" open={st.tone === 'bad' || !!choose || undefined}>
            <summary>Change the API key</summary>
            <p className="ms-more">It’s at the bottom of NextDNS’s <a href="https://my.nextdns.io/account" target="_blank" rel="noreferrer">Account page</a>. Your devices don’t use it, so nothing changes on them.</p>
            {keyForm}
          </details>
        </>
      )}
      <details className="ms-steps">
        <summary>What it can see</summary>
        <p className="ms-more">Which site or service each device contacted and when. Never the page, the video or what you typed. Minutes are an estimate, counted in fives: a device checking mail on its own counts too. A VPN, iCloud Private Relay or a browser’s own “secure DNS” can hide lookups from it.</p>
      </details>
    </div>
  )
}

// The ListenBrainz form. The username lives with the rest of the card's
// settings, so it is always handed in.
export function MusicConnect({ lb = '', note = '', onSave, onSync }) {
  const [name, setName] = useState(lb || '')
  useEffect(() => { if (lb && !name) setName(lb) }, [lb])   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mind-field wide" data-testid="music-setup">
      <details className="ms-steps" open={!lb}>
        <summary>How to connect (ListenBrainz)</summary>
        <ol className="mind-steps">
          <li>Make a free account at <a href="https://listenbrainz.org" target="_blank" rel="noreferrer">listenbrainz.org</a>.</li>
          <li>There, in Settings → Connect services, connect Spotify and choose to record listens.</li>
          <li>Put your ListenBrainz username below (not your Spotify username). No key is needed.</li>
          <li>Completed tracks may take a few minutes to arrive. Now Playing appears only when ListenBrainz reports active playback.</li>
        </ol>
      </details>
      <input type="text" value={name} placeholder="ListenBrainz username" autoCapitalize="off" autoCorrect="off" data-testid="lb-user"
        onChange={e => setName(e.target.value)} onBlur={() => onSave?.(name.trim())} />
      <div className="mind-links left">
        <button type="button" className="mind-link" data-testid="music-sync" disabled={!name.trim()} onClick={() => { const user = name.trim(); if (user === lb) onSync?.(); else onSave?.(user) }}>Check now</button>
      </div>
      {note && <span data-testid="music-note">{note}</span>}
      <details className="ms-steps">
        <summary>YouTube and privacy</summary>
        <p className="ms-more">On a computer, the Web Scrobbler browser add-on can send YouTube plays to the same account. The YouTube phone app can’t report what it plays. Anyone who knows your ListenBrainz username can read your listens.</p>
      </details>
    </div>
  )
}

const box = { border: '1px solid var(--border)', background: 'white', borderRadius: 14, padding: '14px 14px 12px', marginTop: 12 }
const head = { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }
const h = { flex: 1, minWidth: 0, fontSize: 15, fontWeight: 650, color: 'var(--text)' }
const sub = { fontSize: 12, color: 'var(--muted)', lineHeight: 1.45, margin: '0 0 8px' }

// Settings → Connections. `music`: { lb, note, save(name), sync() } from the
// mind watch (absent until it has loaded). `focus`: 'web' | 'music' | 'place',
// the part to bring into view (search lands here).
export default function Connections({ music = null, focus = null }) {
  const [ws, setWs] = useState(null)
  const refs = { web: useRef(null), music: useRef(null), place: useRef(null) }
  useEffect(() => { const el = focus && refs[focus]?.current; if (el) setTimeout(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80) }, [focus])   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div data-testid="connections">
      <div className="page-title" style={{ marginBottom: 4 }}>Connections</div>
      <div className="page-sub">Everything Bloom reads from outside itself, and whether it is working.</div>

      <div style={box} ref={refs.web} data-testid="conn-web">
        <div style={head}><span style={h}>Websites</span>{ws && <StatusPill tone={ws.tone} testid="conn-web-status">{ws.word}</StatusPill>}</div>
        <p style={sub}>Which sites and services your devices use, read from NextDNS every 15 minutes.</p>
        <div className="mind-settings" style={{ border: 'none', padding: 0, margin: 0 }}><WebConnect onStatus={setWs} /></div>
      </div>

      <div style={box} ref={refs.music} data-testid="conn-music">
        <div style={head}><span style={h}>Music</span><StatusPill tone={music?.lb ? 'ok' : 'off'}>{music?.lb ? `ListenBrainz · ${music.lb}` : 'Not connected'}</StatusPill></div>
        <p style={sub}>What you listen to, read from ListenBrainz.</p>
        {music
          ? <div className="mind-settings" style={{ border: 'none', padding: 0, margin: 0 }}><MusicConnect lb={music.lb} note={music.note} onSave={music.save} onSync={music.sync} /></div>
          : <p style={sub}>Still loading your settings.</p>}
      </div>

      <div style={box} ref={refs.place} data-testid="conn-place">
        <div style={head}><span style={h}>Location &amp; phone signals</span></div>
        <p style={sub}>Where the phone is and when it is in use: OwnTracks, Shortcuts automations, app use, and “Hey Bloom”.</p>
        {placeHooksAvailable ? <PlaceHookSetup startOpen={focus === 'place'} key={focus === 'place' ? 'open' : 'shut'} /> : <p style={sub}>Sign in to set these up.</p>}
      </div>

      <p style={{ ...sub, marginTop: 14 }}>Calendars from Google, Apple or Outlook are under <b>Calendars</b>, in the bar below.</p>
    </div>
  )
}
