// src/components/PlaceHookSetup.jsx
// The "iPhone check-ins" panel: the one link every Shortcuts automation uses,
// through a "Bloom check-in" shortcut that sends where the phone is. Bloom
// matches each check-in to your places, so it knows where you were all day
// and when located items really started and ended, even with Bloom closed.
// See lib/placeHooks.js.
import { useState, useEffect } from 'react'
import { getPlaceHookKey, checkinUrl, owntracksUrl, saveOwntracksRegions } from '../lib/placeHooks.js'
import { waypointsFile } from '../lib/owntracks.js'

const btn = { width:'100%', padding:'10px', borderRadius:10, border:'1px solid var(--border)', background:'white', color:'var(--text)', fontWeight:600, fontSize:13, cursor:'pointer', fontFamily:'DM Sans,sans-serif' }
const head = { fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase', margin:'14px 0 4px' }
const steps = { fontSize:11.5, color:'var(--muted)', lineHeight:1.55, margin:0, paddingLeft:18 }

export default function PlaceHookSetup({ startOpen = false }) {
  const [open, setOpen] = useState(startOpen)
  const [key, setKey] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)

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
  // OwnTracks: its own link (it posts the location itself), and your places
  // as its regions. The list is the one App keeps saved to the cloud.
  const [otCopied, setOtCopied] = useState(false)
  const [otNote, setOtNote] = useState('')
  const regions = () => { try { const r = JSON.parse(localStorage.getItem('bloom_owntracks_regions') || '[]'); return Array.isArray(r) ? r : [] } catch { return [] } }
  const copyOt = async () => {
    if (!key) return
    const url = owntracksUrl(key)
    try { await navigator.clipboard.writeText(url); setOtCopied(true) }
    catch { window.prompt('Copy this link:', url) }
    setTimeout(() => setOtCopied(false), 2000)
  }
  const resendRegions = async () => {
    const list = regions()
    if (!list.length) { setOtNote('No named places yet. Give a task a place with a name, or save one, and it will be sent.'); return }
    setOtNote('Sending…')
    const saved = await saveOwntracksRegions(list, { resend: true }).catch(() => false)
    setOtNote(saved
      ? `${list.length} place${list.length === 1 ? '' : 's'} queued. OwnTracks gets them the next time it reports in (tap its upload button to do that now).`
      : 'Couldn’t save them. Has supabase_owntracks_regions.sql been run?')
  }
  const downloadRegions = () => {
    const list = regions()
    if (!list.length) { setOtNote('No named places yet. Give a task a place with a name, or save one.'); return }
    const url = URL.createObjectURL(new Blob([waypointsFile(list)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url; a.download = 'bloom-places.otrw'
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  const renew = () => {
    if (window.confirm('Make a new link? The Bloom check-in shortcut will stop working until you paste the new one in.')) loadKey(true)
  }

  return (
    <div style={{ marginTop:14, paddingTop:14, borderTop:'1px solid #F1EDF2' }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        style={{ display:'flex', alignItems:'center', width:'100%', gap:8, padding:0, border:'none', background:'none', cursor:'pointer', fontFamily:'DM Sans,sans-serif', textAlign:'left' }}>
        <span style={{ flex:1, minWidth:0 }}>
          <span style={{ display:'block', fontSize:13.5, fontWeight:500, color:'var(--text)' }}>iPhone check-ins</span>
          <span style={{ display:'block', fontSize:11, color:'var(--muted)', marginTop:1, lineHeight:1.35 }}>Know where you were all day, even with Bloom closed. One shortcut, used by every place.</span>
        </span>
        <span style={{ fontSize:9, color:'var(--muted)' }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{ marginTop:10 }}>
          <div style={head}>Once: make the shortcut</div>
          <ol style={steps}>
            <li>In <b>Shortcuts</b>, on the <b>Shortcuts</b> tab, tap <b>+</b> and name it <b>Bloom check-in</b>.</li>
            <li>Add the action <b>Get Current Location</b>.</li>
            <li>Add <b>Get Contents of URL</b> and paste this link:</li>
          </ol>
          <button type="button" disabled={!key} onClick={copy} style={{ ...btn, margin:'8px 0' }}>{copied ? 'Copied ✓' : busy ? 'Getting your link…' : 'Copy check-in link'}</button>
          <ol start={4} style={steps}>
            <li>In the pasted link, select <b>LAT</b>, tap <b>Current Location</b> above the keyboard, then tap the blue bubble and pick <b>Latitude</b>.</li>
            <li>Do the same for <b>LNG</b> with <b>Longitude</b>.</li>
            <li>Tap ▶︎ to test it: it should say <b>Bloom: checked in.</b></li>
          </ol>
          <div style={head}>For each place</div>
          <ol style={steps}>
            <li><b>Automation</b> → <b>+</b> → <b>Arrive</b> or <b>Leave</b>, pick the place, <b>Run Immediately</b>.</li>
            <li><b>New Blank Automation</b> → add <b>Run Shortcut</b> → choose <b>Bloom check-in</b>.</li>
          </ol>
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:10, lineHeight:1.45 }}>
            Bloom puts each check-in under the nearest place you've saved; anywhere else shows as “Somewhere else” under Where you were on Today, and you can name it there. A block with a place and Start on arrival runs from when you got there to when you left. Keep the link private: anyone with it can check you in.
          </div>
          <div style={{ ...head, marginTop:18 }}>Or: OwnTracks (no shortcuts)</div>
          <ol style={steps}>
            <li>In <b>OwnTracks</b> → <b>ⓘ</b> → <b>Settings</b>, set <b>Mode</b> to <b>HTTP</b> and paste this link as the <b>URL</b>:</li>
          </ol>
          <button type="button" data-testid="owntracks-link" disabled={!key} onClick={copyOt} style={{ ...btn, margin:'8px 0' }}>{otCopied ? 'Copied ✓' : busy ? 'Getting your link…' : 'Copy OwnTracks link'}</button>
          <ol start={2} style={steps}>
            <li>Turn on <b>Remote commands</b> (<b>cmd</b>) there, so Bloom can give OwnTracks your places as its regions.</li>
            <li>Tap OwnTracks’ upload button once. Your places should appear under <b>Regions</b>.</li>
          </ol>
          <div style={{ display:'flex', gap:8, marginTop:8 }}>
            <button type="button" data-testid="owntracks-resend" onClick={resendRegions} style={{ ...btn, flex:1 }}>Send my places again</button>
            <button type="button" data-testid="owntracks-file" onClick={downloadRegions} style={{ ...btn, flex:1 }}>Get them as a file</button>
          </div>
          {otNote && <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:8, lineHeight:1.45 }}>{otNote}</div>}
          <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:10, lineHeight:1.45 }}>
            Every saved place and every named place on a task becomes an OwnTracks region with the same pin and radius, and stays in step as you change them. Crossing one tells Bloom right then, so a task at that place starts and ends when you actually arrive and leave. If the places don’t show up, get them as a file and open it with OwnTracks. A place you delete here stays in OwnTracks until you remove it there.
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
