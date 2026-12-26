// src/components/AppIcon.jsx
// ─────────────────────────────────────────────────────────────
// An app or a website as a small round picture: its real icon
// (lib/appIcons.js), and its initials on a shade of the theme until, or
// unless, there is one.
//   <AppIcon name="Reddit" size={24} site="reddit.com" />
//   useAppIcons(names) → (name) => address | null
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { findIcon, knownIcon, ICON_FOUND_EVENT } from '../lib/appIcons.js'
import { appInitials } from '../lib/dayLanes.js'
import { appColor } from '../lib/usage.js'

export function useAppIcons(names, site = '') {
  const [, bump] = useState(0)
  useEffect(() => { const h = () => bump(v => v + 1); window.addEventListener(ICON_FOUND_EVENT, h); return () => window.removeEventListener(ICON_FOUND_EVENT, h) }, [])
  useEffect(() => { for (const n of new Set(names)) findIcon(n, site) }, [names.join('|'), site])   // eslint-disable-line react-hooks/exhaustive-deps
  return (name) => (name ? knownIcon(name) : null)
}

export default function AppIcon({ name, site = '', size = 24 }) {
  const url = useAppIcons([name], site)(name)
  return (
    <span className={`app-badge ${size < 20 ? 'tiny' : ''}`} data-testid="app-icon" style={{ width: size, height: size, fontSize: Math.round(size * .38), '--c': appColor(name) }} aria-hidden="true">
      {size < 20 ? '' : appInitials(name)}
      {url && <img key={url} className="app-art" src={url} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
    </span>
  )
}
