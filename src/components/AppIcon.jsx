// src/components/AppIcon.jsx
// ─────────────────────────────────────────────────────────────
// An app or a website as a small round picture: its real icon
// (lib/appIcons.js), and its initials on a shade of the theme until, or
// unless, there is one.
//   <AppIcon name="Reddit" size={24} site="reddit.com" />
//   <AppIcon … pick />   tap it to choose another icon
//   useAppIcons(names) → (name) => address | null
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { findIcon, knownIcon, searchIcons, chooseIcon, ICON_FOUND_EVENT } from '../lib/appIcons.js'
import { appInitials } from '../lib/dayLanes.js'
import { appColor } from '../lib/usage.js'

export function useAppIcons(names, site = '') {
  const [, bump] = useState(0)
  useEffect(() => { const h = () => bump(v => v + 1); window.addEventListener(ICON_FOUND_EVENT, h); return () => window.removeEventListener(ICON_FOUND_EVENT, h) }, [])
  useEffect(() => { for (const n of new Set(names)) findIcon(n, site) }, [names.join('|'), site])   // eslint-disable-line react-hooks/exhaustive-deps
  return (name) => (name ? knownIcon(name) : null)
}

// The store's icons for a name, to pick from. The words can be changed, for an
// app you call something else.
function IconChooser({ name, onClose }) {
  const [words, setWords] = useState(name)
  const [found, setFound] = useState()   // undefined: looking · null: no answer
  useEffect(() => {
    let alive = true
    setFound(undefined)
    if (!words.trim()) { setFound([]); return }
    const t = setTimeout(() => searchIcons(words.trim()).then(r => { if (alive) setFound(r) }), words === name ? 0 : 600)
    return () => { alive = false; clearTimeout(t) }
  }, [words, name])
  const pick = (url) => { chooseIcon(name, url); onClose() }
  return createPortal(
    <div className="mind-scrim" data-testid="icon-chooser" onClick={(e) => { e.stopPropagation(); onClose() }}>
      <div className="mind-sheet song-sheet" role="dialog" aria-label={`Icon for ${name}`} onClick={(e) => e.stopPropagation()}>
        <div className="mind-ask">Icon for {name}</div>
        <input className="icon-words" type="search" value={words} onChange={(e) => setWords(e.target.value)} aria-label="Search the App Store" />
        <div className="icon-grid">
          <button type="button" onClick={() => pick('')}><span className="app-badge" style={{ width: 52, height: 52, fontSize: 19, '--c': appColor(name) }}>{appInitials(name)}</span><span>Letters</span></button>
          {(found || []).map(f => <button type="button" key={f.url} data-testid="icon-choice" onClick={() => pick(f.url)}><img src={f.url} alt="" referrerPolicy="no-referrer" /><span>{f.name}</span></button>)}
        </div>
        {(found === undefined || found === null || !found.length) && <div className="mind-sub" role="status">{found === undefined ? 'Looking in the App Store…' : found === null ? 'The App Store didn’t answer. Try again in a minute.' : 'Nothing by that name.'}</div>}
        <div className="mind-links"><button type="button" className="rail-log" onClick={onClose}>Close</button></div>
      </div>
    </div>, document.body)
}

export default function AppIcon({ name, site = '', size = 24, pick = false }) {
  const [choosing, setChoosing] = useState(false)
  if (pick) return <>
    <button type="button" className="icon-pick" data-testid="icon-pick" aria-label={`Change the icon for ${name}`} onClick={() => setChoosing(true)}><AppIcon name={name} site={site} size={size} /></button>
    {choosing && <IconChooser name={name} onClose={() => setChoosing(false)} />}
  </>
  return <Badge name={name} site={site} size={size} />
}

function Badge({ name, site, size }) {
  const url = useAppIcons([name], site)(name)
  return (
    <span className={`app-badge ${size < 20 ? 'tiny' : ''}`} data-testid="app-icon" style={{ width: size, height: size, fontSize: Math.round(size * .38), '--c': appColor(name) }} aria-hidden="true">
      {size < 20 ? '' : appInitials(name)}
      {url && <img key={url} className="app-art" src={url} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
    </span>
  )
}
