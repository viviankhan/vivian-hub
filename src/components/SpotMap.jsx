// src/components/SpotMap.jsx
// ─────────────────────────────────────────────────────────────
// The small map that opens to the left of a place in the layers sidebar: where
// you were, when, and for how long. A trip shows where it began and ended. It
// stays until you tap outside it, or tap the place's line again.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from 'react'
import { spotMap } from '../lib/spotMap.js'
import { mapsUrl } from '../lib/placeNames.js'

const MAP_H = 150
export const SPOT_MAP_H = 236   // about how tall the whole card is

export default function SpotMap({ mark, when, top, right, width, onClose }) {
  const box = useRef(null)
  const [missing, setMissing] = useState(0)
  const spots = mark.spots || []
  const map = useMemo(() => spotMap(spots, width, MAP_H), [mark, width])   // eslint-disable-line react-hooks/exhaustive-deps
  const end = spots.at(-1)

  // A tap anywhere else puts it away, and does nothing more: what is under your
  // finger isn't pressed too. Scrolling the day leaves it open. A tap on a mark in
  // the sidebar still counts: its own line closes it, another opens that instead.
  useEffect(() => {
    let from = null
    const down = (e) => {
      from = { x: e.clientX, y: e.clientY }
      // The line down the left acts on the press itself, not on the click.
      if (!box.current?.contains(e.target) && !e.target.closest?.('.layer-mark')) e.stopPropagation()
    }
    const up = (e) => {
      const tapped = from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 10
      from = null
      if (!tapped || box.current?.contains(e.target) || e.target.closest?.('.layer-mark.showing')) return
      if (!e.target.closest?.('.layer-mark')) {
        const only = (c) => { c.stopPropagation(); c.preventDefault() }
        document.addEventListener('click', only, { capture: true, once: true })
        setTimeout(() => document.removeEventListener('click', only, true), 400)
      }
      onClose()
    }
    const key = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('pointerdown', down, true); document.addEventListener('pointerup', up, true); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('keydown', key) }
  }, [onClose])

  return (
    <div ref={box} className="spot-card" data-testid="spot-card" role="dialog" aria-label={`Map of ${mark.label}`} style={{ top, right, width }} onClick={(e) => e.stopPropagation()}>
      <div className="spot-words"><b>{mark.label}</b><span>{when}</span></div>
      {map && (
        <div className="spot-map" style={{ height: MAP_H }}>
          {map.tiles.map(t => <img key={t.url + t.left} src={t.url} alt="" draggable="false" style={{ left: t.left, top: t.top, width: t.size, height: t.size }} onError={(e) => { e.currentTarget.style.display = 'none'; setMissing(n => n + 1) }} />)}
          {missing >= map.tiles.length && <span className="spot-none">The map couldn’t load</span>}
          {map.pins.map((p, i) => <span key={i} className={`spot-pin ${map.pins.length > 1 && i === 0 ? 'began' : ''}`} style={{ left: p.x, top: p.y }} />)}
          <a className="spot-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
        </div>
      )}
      {end && <a className="spot-open" href={mapsUrl(end.lat, end.lng, mark.travel || mark.unnamed ? '' : mark.label)} target="_blank" rel="noopener noreferrer">Open in Maps</a>}
    </div>
  )
}
