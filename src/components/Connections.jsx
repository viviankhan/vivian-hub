// src/components/Connections.jsx
// Everything that connects Bloom to something outside it, in one place:
// Settings → Connections. Websites (NextDNS), music (ListenBrainz), and the
// phone's location and signals. The same Websites and Music forms are also in
// the How you're running card's own settings.
import { useState, useEffect, useRef } from 'react'
import { webSyncAvailable, getWebSource, saveWebSource, webStatus } from '../lib/webSync.js'
import { placeHooksAvailable } from '../lib/placeHooks.js'
import PlaceHookSetup from './PlaceHookSetup.jsx'

const TONE = { ok: ['#E7F3EC', '#2F6B4F'], bad: ['#FBE4E1', '#A63A2B'], wait: ['#FDEFD9', '#9A4B0B'], off: ['#EEF0F3', '#5F6B7A'] }
export function StatusPill({ tone = 'off', children, testid }) {
  const [bg, fg] = TONE[tone] || TONE.off
  return <span data-testid={testid} style={{ display: 'inline-block', padding: '2px 9px', borderRadius: 999, background: bg, color: fg, fontSize: 11.5, fontWeight: 600, whiteSpace: 'nowrap' }}>{children}</span>
}

// The NextDNS form. `source` and `onSave` come from the card when it is shown
// there; left out (Settings), it reads and saves by itself.
export function WebConnect({ source, onSave }) {
  const own = source === undefined
  const [mine, setMine] = useState(null)
  const load = () => getWebSource().then(setMine).catch(() => {})
  useEffect(() => { if (own && webSyncAvailable) load() }, [own])
  const src = own ? mine : source
  const [dnsId, setDnsId] = useState(src?.profile_id || '')
  useEffect(() => { if (src?.profile_id && !dnsId) setDnsId(src.profile_id) }, [src?.profile_id])   // eslint-disable-line react-hooks/exhaustive-deps
  const [dnsKey, setDnsKey] = useState('')
  const [note, setNote] = useState('')
  const save = async () => {
    setNote('Saving…')
    const err = own ? await saveWebSource({ profileId: dnsId, apiKey: dnsKey }) : await onSave({ profileId: dnsId, apiKey: dnsKey })
    if (own) await load()
    setNote(err ? `Couldn’t save: ${err}` : 'Saved. The first sites appear within 15 minutes.')
    if (!err) setDnsKey('')
  }
  const st = webStatus(src)
  if (!webSyncAvailable) return <div className="mind-field wide" data-testid="web-setup"><span>Sign in to connect websites.</span></div>
  return (
    <div className="mind-field wide" data-testid="web-setup">
      {st.tone === 'bad' && <div data-testid="dns-problem" style={{ padding: '8px 10px', borderRadius: 10, background: TONE.bad[0], color: TONE.bad[1], fontSize: 12.5, lineHeight: 1.45 }}>{st.detail}</div>}
      <details className="ms-steps" open={!src}>
        <summary>How to connect (NextDNS)</summary>
        <ol className="mind-steps">
          <li>Make an account at <a href="https://my.nextdns.io/signup" target="_blank" rel="noreferrer">my.nextdns.io/signup</a>.</li>
          <li>On your iPhone open <a href="https://apple.nextdns.io" target="_blank" rel="noreferrer">apple.nextdns.io</a>, enter your ID and a device name (<b>iPhone</b>), download the profile, then Settings → Profile Downloaded → Install.</li>
          <li>On your laptop, use the same ID with a different device name (<b>Laptop</b>). A Mac takes the same page: download the profile, then System Settings → Privacy &amp; Security → Profiles → install. On Windows, install the NextDNS app from the Setup tab’s Windows section and enter the ID and name in its settings.</li>
          <li>Your <b>ID</b> is on NextDNS’s Setup tab. Your <b>API key</b> is at the bottom of its <a href="https://my.nextdns.io/account" target="_blank" rel="noreferrer">Account page</a>. Devices only use the ID; the key is only for Bloom, so making a new key changes nothing on your devices.</li>
        </ol>
      </details>
      <input type="text" value={dnsId} placeholder="NextDNS ID (6 characters)" autoCapitalize="off" autoCorrect="off" data-testid="dns-id" onChange={e => setDnsId(e.target.value)} />
      <input type="password" value={dnsKey} placeholder={src?.hasKey ? 'API key (saved; paste to replace)' : 'NextDNS API key'} autoCapitalize="off" autoCorrect="off" data-testid="dns-key" onChange={e => setDnsKey(e.target.value)} />
      <div className="mind-links left">
        <button type="button" className="mind-link" data-testid="dns-save" disabled={!dnsId.trim() || !dnsKey.trim()} onClick={save}>Save</button>
      </div>
      <span data-testid="dns-note">{note || (st.tone === 'bad' ? '' : st.detail)}</span>
      <details className="ms-steps">
        <summary>What it can see</summary>
        <p className="ms-more">Which site or service each device contacted and when, from every app and browser, with the phone and the laptop shown apart by the names you gave them. Never the page, the video or what you typed. Minutes are an estimate, counted in fives: a device checking mail on its own counts too, and a browser set to its own “secure DNS” provider, a VPN or iCloud Private Relay can hide lookups from it.</p>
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
  const [web, setWeb] = useState(undefined)
  useEffect(() => { if (webSyncAvailable) getWebSource().then(setWeb).catch(() => setWeb(null)); else setWeb(null) }, [])
  const refs = { web: useRef(null), music: useRef(null), place: useRef(null) }
  useEffect(() => { const el = focus && refs[focus]?.current; if (el) setTimeout(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80) }, [focus])   // eslint-disable-line react-hooks/exhaustive-deps
  const ws = webStatus(web)
  return (
    <div data-testid="connections">
      <div className="page-title" style={{ marginBottom: 4 }}>Connections</div>
      <div className="page-sub">Everything Bloom reads from outside itself, and whether it is working.</div>

      <div style={box} ref={refs.web} data-testid="conn-web">
        <div style={head}><span style={h}>Websites</span>{web !== undefined && <StatusPill tone={ws.tone} testid="conn-web-status">{ws.word}</StatusPill>}</div>
        <p style={sub}>Which sites and services your phone and laptop use, read from NextDNS every 15 minutes.</p>
        <div className="mind-settings" style={{ border: 'none', padding: 0, margin: 0 }}><WebConnect /></div>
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
