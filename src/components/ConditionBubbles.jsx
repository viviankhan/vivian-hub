// What's going on in your body or mind, as bubbles: the shapes, icon circles and
// sizes from Insights. A bigger one was logged on more of the last 28 days. A
// folder is a blob with its conditions' icons in it. ConditionPart in
// DayRail.jsx holds what's picked; the rules are in lib/fxFolders.js.
//
// While editing, each can be dragged: onto another one, onto a folder, or off
// the open folder's blob.
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cellPath, hugPath } from '../lib/blob.js'
import { bubblesOf, layOut } from '../lib/fxFolders.js'
import { pack } from '../lib/scene.js'
import { Living, Pic, colorOf } from './InsightPictures.jsx'

const HOLD_MS = 450
const pic = (f) => ({ kind: 'symptom', icon: f.icon, color: f.color })
const seedOf = (s) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 7

function FolderArt({ it }) {
  const s = it.s, w = s * .7, h = s * .46, x = (s - w) / 2, y = s * .16, shown = it.list.slice(0, s > 140 ? 5 : 3)
  const minis = pack(shown.map((f, i) => ({ id: f.id, fx: f, size: 1 - i * .12, label: '', wide: 1, tall: 1 })), w, h, { most: s * .3, least: 14, gap: 2 })
  return <>
    <Living className="fx-shape" w={s} h={s} d={cellPath(s, s, seedOf(it.folder))} spots={[{ x: s / 2, y: s * .42, r: s * .72, color: colorOf(pic(it.list[0])) }]} />
    {minis.map(m => <span key={m.id} className="fx-mini" style={{ left: x + m.x - m.s * .42, top: y + m.y - m.s * .42 }}><Pic it={pic(m.fx)} size={m.s} /></span>)}
    <b style={{ top: s * .64, fontSize: Math.max(13, Math.min(s * .16, 26, s * 1.5 / it.folder.length)) }}>{it.folder}</b>
  </>
}

export default function ConditionBubbles({ list, days, within, flat, editing, stateOf, onTap, onFolder, onDrop, onHold, onDelete, onUngroup, onAdd, addLabel }) {
  const box = useRef(null), [w, setW] = useState(0)
  useLayoutEffect(() => { const el = box.current, see = () => setW(Math.round(el.clientWidth)); see(); const o = new ResizeObserver(see); o.observe(el); return () => o.disconnect() }, [])
  const pad = within ? 14 : 0
  const { placed, h } = useMemo(() => layOut(bubblesOf(list, days, { flat: flat || !!within, add: !!onAdd }), w - pad * 2), [list.map(f => [f.id, f.name, f.folder, f.color, f.icon].join()).join('|'), days, flat, within, !!onAdd, w])   // eslint-disable-line react-hooks/exhaustive-deps
  const H = h + pad * 2, at = placed.map(p => ({ ...p, x: p.x + pad, y: p.y + pad }))
  const shape = within && at.length ? hugPath(at.flatMap(p => { const r = Math.min(p.w, p.h) / 2, dx = p.w / 2 - r, dy = p.h / 2 - r; return [{ x: p.x - dx, y: p.y - dy, r }, { x: p.x + dx, y: p.y + dy, r }] }), { w, h: H, pad: 12, seed: seedOf(within) }) : null
  const main = within && at.find(p => p.fx)

  const [drag, setDrag] = useState(null)   // { id, dx, dy, over }
  const press = useRef(null), quiet = useRef(false)
  const overAt = (id, x, y) => at.filter(p => p.id !== id && !p.add).find(p => Math.hypot(p.x - x, p.y - y) < Math.max(26, p.s * .5))
  const down = (e, p) => {
    quiet.current = false
    if (editing) { if (p.fx && onDrop) { press.current = { p, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture?.(e.pointerId) } return }
    clearTimeout(press.current?.timer)
    press.current = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { quiet.current = true; onHold?.() }, HOLD_MS) }
  }
  const move = (e) => {
    const d = press.current; if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (d.timer) { if (Math.hypot(dx, dy) > 9) up(); return }
    if (!drag && Math.hypot(dx, dy) < 7) return
    quiet.current = true
    setDrag({ id: d.p.id, dx, dy, over: within ? null : overAt(d.p.id, d.p.x + dx, d.p.y + dy)?.id })
  }
  const up = () => { clearTimeout(press.current?.timer); press.current = null }
  const letGo = (e) => {
    const d = press.current; up()
    if (!d?.p || !drag) return
    const spot = { x: d.p.x + drag.dx, y: d.p.y + drag.dy }; setDrag(null)
    if (within) { const path = box.current.querySelector('.fx-shape.big .ground'), pt = path?.ownerSVGElement.createSVGPoint(); if (pt) { pt.x = spot.x; pt.y = spot.y; if (!path.isPointInFill(pt)) onDrop(d.p.id, null) } return }
    const over = overAt(d.p.id, spot.x, spot.y); if (over) onDrop(d.p.id, over)
  }
  const tap = (p) => { if (quiet.current) { quiet.current = false; return } if (p.add) onAdd(); else if (p.folder) onFolder(p.folder); else if (!editing) onTap(p.fx) }

  return <div ref={box} className={`fx-field ${editing ? 'editing' : ''}`} style={{ height: H || 150 }} data-testid="fx-field">
    {shape && <Living className="fx-shape big" w={w} h={H} d={shape} soft={.6} spots={at.map(p => ({ x: p.x, y: p.y, r: Math.max(p.w, p.h) * .7 + 40, color: colorOf(pic(main.fx)) }))} />}
    {at.map(p => {
      const st = p.fx ? stateOf(p.fx) : p.folder ? { picked: p.list.some(f => { const s = stateOf(f); return s.picked || s.on }) } : {}, moving = drag?.id === p.id
      const name = p.add ? addLabel : p.folder ? `${p.folder}, folder of ${p.list.length}` : p.fx.name
      return <span key={p.id} className={`fx-at ${moving ? 'moving' : ''}`} style={{ left: p.x - p.w / 2, top: p.y - p.h / 2, width: p.w, height: p.h, ...(moving ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : {}) }}>
        <button type="button" className={`fx-bub ${p.folder ? 'folder' : p.add ? 'add' : ''} ${st.picked ? 'sel' : ''} ${st.on ? 'on' : ''} ${drag?.over === p.id ? 'over' : ''}`} disabled={!editing && st.lock} aria-label={name}
          aria-pressed={p.fx ? !!st.picked : undefined} data-n={p.n} data-testid={p.add ? 'fx-add' : p.folder ? 'fx-folder' : 'fx-one'} style={{ '--fx': p.folder ? p.list[0].color : p.fx?.color }}
          onClick={() => tap(p)} onPointerDown={e => down(e, p)} onPointerMove={move} onPointerUp={letGo} onPointerCancel={() => { up(); setDrag(null) }} onPointerLeave={() => { if (press.current?.timer) up() }} onContextMenu={e => e.preventDefault()}>
          {p.folder ? <FolderArt it={p} /> : p.add ? '＋' : <><span className="fx-disc" style={{ marginTop: p.s * .02, marginBottom: p.s * .08 }}><Pic it={pic(p.fx)} size={p.s * .88} /></span><i>{p.label}</i></>}
        </button>
        {editing && !moving && (p.folder ? onUngroup : p.fx && !st.on) && <button type="button" className="rail-emo-del" aria-label={p.folder ? `Let everything out of ${p.folder}` : `Remove ${p.fx.name}`} data-testid="fx-del"
          onClick={() => (p.folder ? onUngroup(p.folder) : onDelete(p.fx.id))}>✕</button>}
      </span>
    })}
  </div>
}
