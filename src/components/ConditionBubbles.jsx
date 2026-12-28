// Your conditions and your feelings, as bubbles: the shapes, pictures and sizes
// from Insights. A bigger one was logged on more of the last 28 days. A folder
// is a blob with what's in it drawn inside. ConditionPart and FeelingPart in
// DayRail.jsx hold what's picked; the rules are in lib/fxFolders.js.
//
//   BubbleFolders   the bubbles with their folders: opening, naming and filling one, and adding
//   Bubbles         only the bubbles, and moving them
//
// Hold one to move it: onto another one, onto a folder, or off the open
// folder's blob.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import ColorPickRow from './ColorPickRow.jsx'
import { cellPath, hugPath } from '../lib/blob.js'
import { bubblesOf, fillFolder, foldersOf, layOut, nameFor, putIn, renameFolder, suggestFor } from '../lib/fxFolders.js'
import { pack } from '../lib/scene.js'
import { MoodCloud } from '../lib/critters.jsx'
import { Living, Pic, colorOf } from './InsightPictures.jsx'

const HOLD_MS = 450
const pic = (f) => ({ kind: 'symptom', icon: f.icon, color: f.color })
// A feeling is the mood's own cloud with no face, in its color and with its effect.
export const Face = ({ it, size }) => (it.kind === 'feeling'
  ? <span className="fx-cloud"><MoodCloud v={it.v} size={size * 1.04} emotions={[it.id]} face={false} /></span>
  : <Pic it={it} size={size} />)
const seedOf = (s) => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 7

function FolderArt({ it, art }) {
  const s = it.s, w = s * .7, h = s * .46, x = (s - w) / 2, y = s * .16, shown = it.list.slice(0, s > 140 ? 5 : 3)
  const minis = pack(shown.map((f, i) => ({ id: f.id, fx: f, size: 1 - i * .12, label: '', wide: 1, tall: 1 })), w, h, { most: s * .3, least: 14, gap: 2 })
  return <>
    <Living className="fx-shape" w={s} h={s} d={cellPath(s, s, seedOf(it.folder))} spots={[{ x: s / 2, y: s * .42, r: s * .72, color: it.list.length ? colorOf(art(it.list[0])) : 'color-mix(in srgb, var(--teal) 45%, var(--cream))' }]} />
    {minis.map(m => <span key={m.id} className="fx-mini" style={{ left: x + m.x - m.s * .42, top: y + m.y - m.s * .42 }}><Face it={art(m.fx)} size={m.s} /></span>)}
    <b style={{ top: s * .64, fontSize: Math.max(13, Math.min(s * .16, 26, s * 1.5 / (it.folder.length || 1))) }}>{it.folder}</b>
  </>
}

function Bubbles({ list, days, art, within, flat, editing, stateOf, onTap, onFolder, onDrop, onHold, onDelete, onUngroup, onAdd, addLabel, noAdd }) {
  const box = useRef(null), [w, setW] = useState(0)
  useLayoutEffect(() => { const el = box.current, see = () => setW(Math.round(el.clientWidth)); see(); const o = new ResizeObserver(see); o.observe(el); return () => o.disconnect() }, [])
  const pad = within ? 14 : 0
  const { placed, h } = useMemo(() => layOut(bubblesOf(list, days, { flat: flat || !!within, add: !!onAdd }), w - pad * 2), [list.map(f => [f.id, f.name, f.folder, f.color, f.icon, f.v].join()).join('|'), days, flat, within, !!onAdd, w])   // eslint-disable-line react-hooks/exhaustive-deps
  const H = h + pad * 2, at = placed.filter(p => !(p.add && noAdd)).map(p => ({ ...p, x: p.x + pad, y: p.y + pad }))   // its room is kept, so nothing jumps while you hold one
  const shape = within && at.length ? hugPath(at.flatMap(p => { const r = Math.min(p.w, p.h) / 2, dx = p.w / 2 - r, dy = p.h / 2 - r; return [{ x: p.x - dx, y: p.y - dy, r }, { x: p.x + dx, y: p.y + dy, r }] }), { w, h: H, pad: 12, seed: seedOf(within) }) : null
  const main = within && at.find(p => p.fx)

  // Hold one and it lifts under your finger, ready to move, like an app on a
  // phone's home screen (Vivian, 2026-12-27). Everything wiggles from then on,
  // and while it does one moves without the hold.
  const [drag, setDrag] = useState(null)   // { id, dx, dy, over }
  const press = useRef(null), quiet = useRef(false), held = useRef(null)
  const put = (d) => { held.current = d; setDrag(d) }
  const overAt = (id, x, y) => at.filter(p => p.id !== id && !p.add).find(p => Math.hypot(p.x - x, p.y - y) < Math.max(26, p.s * .5))
  const lift = (d) => { d.up = true; quiet.current = true; try { d.el.setPointerCapture(d.pointer) } catch { /* already let go */ } put({ id: d.p.id, dx: 0, dy: 0 }) }
  const down = (e, p) => {
    quiet.current = false; end()
    if (!onDrop && !onHold) return
    const d = press.current = { p, x: e.clientX, y: e.clientY, el: e.currentTarget, pointer: e.pointerId }
    if (!editing && onHold) d.timer = setTimeout(() => { d.timer = null; navigator.vibrate?.(8); onHold(); if (p.fx && onDrop) lift(d); else quiet.current = true }, HOLD_MS)
  }
  const move = (e) => {
    const d = press.current; if (!d) return
    let dx = e.clientX - d.x, dy = e.clientY - d.y
    if (d.timer) { if (Math.hypot(dx, dy) > 9) end(); return }   // that's a scroll
    if (!d.up) { if (!d.p.fx || !onDrop || Math.hypot(dx, dy) < 7) return; lift(d) }
    // By the sheet's edge, it scrolls along.
    const sheet = box.current.closest('.rail-sheet'), r = sheet?.getBoundingClientRect()
    if (r) { const was = sheet.scrollTop; sheet.scrollTop += e.clientY < r.top + 80 ? -9 : e.clientY > r.bottom - 60 ? 9 : 0; d.y -= sheet.scrollTop - was; dy = e.clientY - d.y }
    put({ id: d.p.id, dx, dy, over: within ? null : overAt(d.p.id, d.p.x + dx, d.p.y + dy)?.id })
  }
  const end = () => { clearTimeout(press.current?.timer); press.current = null }
  const letGo = () => {
    const d = press.current, g = held.current; end(); put(null)
    if (!d?.up || !g) return
    const spot = { x: d.p.x + g.dx, y: d.p.y + g.dy }
    if (within) { const path = box.current.querySelector('.fx-shape.big .ground'), pt = path?.ownerSVGElement.createSVGPoint(); if (pt) { pt.x = spot.x; pt.y = spot.y; if (!path.isPointInFill(pt)) onDrop(d.p.id, null) } return }
    const over = overAt(d.p.id, spot.x, spot.y); if (over) onDrop(d.p.id, over)
  }
  // Once one is lifted the sheet mustn't scroll or close under it. React's own touch events can't stop that.
  useEffect(() => {
    const el = box.current, stop = (e) => { if (press.current?.up) { e.preventDefault(); e.stopPropagation() } }
    el.addEventListener('touchmove', stop, { passive: false })
    return () => { el.removeEventListener('touchmove', stop); clearTimeout(press.current?.timer) }
  }, [])
  const tap = (p) => { if (quiet.current) { quiet.current = false; return } if (p.add) onAdd(); else if (p.folder) onFolder(p.folder); else if (!editing && !stateOf(p.fx).lock) onTap(p.fx) }

  return <div ref={box} className={`fx-field ${editing ? 'editing' : ''}`} style={{ height: H || 150 }} data-testid="fx-field">
    {shape && <Living className="fx-shape big" w={w} h={H} d={shape} soft={.6} spots={at.map(p => ({ x: p.x, y: p.y, r: Math.max(p.w, p.h) * .7 + 40, color: colorOf(art(main.fx)) }))} />}
    {at.map(p => {
      const st = p.fx ? stateOf(p.fx) : p.folder ? { picked: p.list.some(f => { const s = stateOf(f); return s.picked || s.on }) } : {}, moving = drag?.id === p.id
      const name = p.add ? addLabel : p.folder ? `${p.folder}, folder of ${p.list.length}` : p.fx.name
      return <span key={p.id} className={`fx-at ${moving ? 'moving' : ''}`} style={{ left: p.x - p.w / 2, top: p.y - p.h / 2, width: p.w, height: p.h, ...(moving ? { transform: `translate(${drag.dx}px, ${drag.dy}px) scale(1.12)` } : {}) }}>
        <button type="button" className={`fx-bub ${p.folder ? 'folder' : p.add ? 'add' : ''} ${st.picked ? 'sel' : ''} ${st.on ? 'on' : ''} ${drag?.over === p.id ? 'over' : ''}`} aria-disabled={(!editing && st.lock) || undefined} aria-label={name}
          aria-pressed={p.fx ? !!st.picked : undefined} data-n={p.n} data-testid={p.add ? 'fx-add' : p.folder ? 'fx-folder' : 'fx-one'} style={{ '--fx': p.folder ? p.list[0].color : p.fx?.color }}
          onClick={() => tap(p)} onPointerDown={e => down(e, p)} onPointerMove={move} onPointerUp={letGo} onPointerCancel={() => { end(); put(null) }} onPointerLeave={() => { if (press.current?.timer) end() }} onContextMenu={e => e.preventDefault()}>
          {p.folder ? <FolderArt it={p} art={art} /> : p.add ? '＋' : <><span className="fx-disc" style={{ marginTop: p.s * .02, marginBottom: p.s * .08 }}><Face it={art(p.fx)} size={p.s * .88} /></span><i>{p.label}</i></>}
        </button>
        {editing && !moving && (p.folder ? onUngroup : p.fx && !st.on) && <button type="button" className="rail-emo-del" style={{ right: Math.max(0, p.w / 2 - p.s * .44 - 4) }} aria-label={p.folder ? `Let everything out of ${p.folder}` : `Remove ${p.fx.name}`} data-testid="fx-del"
          onClick={() => (p.folder ? onUngroup(p.folder) : onDelete(p.fx.id))}>✕</button>}
      </span>
    })}
  </div>
}

// Hold one to move it: they wiggle with a ✕ each, and one dropped on another makes
// a folder, open, with its name there to change. Edit list starts the wiggle too.
//   word     what one is called: condition, feeling
//   art      how one is drawn (Pic in InsightPictures.jsx)
//   blank    what a new one starts as, given what's in the open folder
//   colors   the colors a new one can be
//   preview  a new one as it will look, given { draft, setDraft }
//   form     what else is asked about a new one, if anything
//   onEdit   gets a change to make to the whole list (lib/fxFolders.js)
export default function BubbleFolders({ list, days, word, art = pic, kinds, stateOf, onTap, onEdit, onAdd, onDelete, onClose, blank, colors, preview, form, most = 24, busy, className, label, testId, before, children }) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(null)       // the folder you're in
  const [gather, setGather] = useState(null)   // choosing what goes in one: { name, ids, fresh }
  const [title, setTitle] = useState(null)     // its name while you change it
  const [draft, setDraft] = useState(null)     // { name, … } while adding one, or { makes: 'folder', name }
  const partRef = useRef(null)
  const inside = list.filter(f => f.folder === open), names = foldersOf(list), Word = word[0].toUpperCase() + word.slice(1)
  // The last one left it: back to all of them.
  useEffect(() => { if (open && !inside.length && !gather) setOpen(null) }, [open, inside.length, gather])
  const fits = draft?.makes ? suggestFor(draft.name, list, kinds) : []
  const openAdd = () => setDraft({ name: '', ...blank(open ? inside : []), ...(open ? { folder: open } : {}) })
  // Made while choosing what goes in a folder, it's ticked for that folder and you're back there.
  const commitAdd = () => {
    if (!draft?.name.trim()) return
    const { folder, ...bare } = draft, id = onAdd?.(gather ? bare : draft)
    if (gather && id) setGather(g => ({ ...g, ids: [...g.ids, id] }))
    setDraft(null)
  }
  const startFolder = () => {
    const name = draft.name.trim(); if (!name) return
    const had = names.find(n => n.toLowerCase() === name.toLowerCase())
    setGather({ name: had || name, ids: had ? list.filter(f => f.folder === had).map(f => f.id) : suggestFor(name, list, kinds), fresh: !had })
    setDraft(null)
  }
  const saveGather = () => { onEdit(l => fillFolder(l, gather.name, gather.ids)); setOpen(gather.ids.length ? gather.name : null); setGather(null) }
  const saveTitle = () => {
    const to = (title || '').trim(); setTitle(null)
    if (!to || to === open) return
    onEdit(l => renameFolder(l, open, to)); setOpen(names.find(n => n !== open && n.toLowerCase() === to.toLowerCase()) || to)
  }
  const back = () => { if (draft) setDraft(null); else if (gather) setGather(null); else if (open) { if (title != null) saveTitle(); setOpen(null) } else setEditing(false) }
  const drop = (id, onto) => {
    if (open) onEdit(l => putIn(l, [id], null))
    else if (onto?.folder) onEdit(l => putIn(l, [id], onto.folder))
    else if (onto) { const name = nameFor([onto.fx, list.find(f => f.id === id)], names, kinds); onEdit(l => putIn(l, [onto.id, id], name)); setOpen(name) }
  }
  // Tapping outside the open blob goes back one step, on the sheet or on the page behind it. With none open, it ends the wiggle.
  const deep = !busy && !!(open || gather || editing), choosing = !!(gather || draft), backRef = useRef(back); backRef.current = back
  useEffect(() => {
    if (!deep) return
    const tap = (e) => {
      const t = e.target, part = partRef.current, sheet = part?.closest('.rail-sheet')
      if (!sheet || !(t instanceof Element) || !t.isConnected) return
      if (!sheet.contains(t)) { if (!t.closest('.rail-film')) return }
      else if (choosing || t.closest('button, input, textarea, label, .rail-running, [data-stay]') || !(part.contains(t) || t === sheet)) return
      else if (t.closest('.fx-shape') && t.tagName !== 'svg') return
      e.stopPropagation(); e.preventDefault(); backRef.current()
    }
    document.addEventListener('click', tap, true)
    return () => document.removeEventListener('click', tap, true)
  }, [deep, choosing])
  const tapOne = (f) => { if (gather) setGather(g => ({ ...g, ids: g.ids.includes(f.id) ? g.ids.filter(x => x !== f.id) : [...g.ids, f.id] })); else onTap(f) }

  return (
    <div className={className} role="group" aria-label={label} data-testid={testId} ref={partRef}>
      {!draft && before}
      {!draft && (open || gather) && (
        <div className="fx-top" data-stay>
          <button type="button" className="fx-back" aria-label="Back" data-testid="fx-back" onClick={back}>‹</button>
          {editing && open && !gather
            ? <input className="rail-emo-input" aria-label="Folder name" maxLength={24} value={title ?? open} onChange={e => setTitle(e.target.value)} onBlur={() => title != null && saveTitle()} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
            : <b>{gather ? `What goes in ${gather.name}?` : open}</b>}
        </div>
      )}
      {!draft && <Bubbles key={gather ? 'gather' : open ? 'in' : 'all'} list={gather || !open ? list : inside} days={days} art={art} within={gather ? null : open} flat={!!gather}
        editing={editing && !gather} stateOf={gather ? f => ({ picked: gather.ids.includes(f.id) }) : stateOf}
        onTap={tapOne} onFolder={setOpen} onDrop={onEdit && drop} onHold={() => { if (!gather) setEditing(true) }}
        onDelete={onDelete} onUngroup={onEdit && (name => onEdit(l => renameFolder(l, name, null)))}
        noAdd={editing && !gather} onAdd={open && !gather && onEdit ? () => setGather({ name: open, ids: inside.map(f => f.id) }) : openAdd}
        addLabel={gather ? `Add a new ${word}` : open ? `Add to ${open}` : `Add a ${word} or a folder`} />}
      {gather && !draft && <button type="button" className="rail-log" data-testid="fx-gather" disabled={gather.fresh && !gather.ids.length} onClick={saveGather}>Done</button>}
      {!gather && !draft && (editing
        ? <>
            <div className="rail-gap-ask soft" data-stay>{open ? 'Move one off the bubble to take it out.' : 'Move one onto another to make a folder. ✕ on a folder lets out what’s in it.'} ✕ on a {word} removes it. What you already logged with it stays.</div>
            <button type="button" className="rail-log" data-testid="fx-edit" onClick={() => setEditing(false)}>Done</button>
          </>
        : list.length > 0 && <button type="button" className="rail-addnote" data-testid="fx-edit" onClick={() => setEditing(true)}>Edit list</button>)}

      {/* Naming a new one has the sheet to itself, so all of it fits above the keyboard:
          the bubble as it will look, its name, and Save. ‹ goes back to the rest. */}
      {draft && (
        <div className="fx-new" data-stay data-testid="fx-new">
          <div className="rail-sheet-head">
            <button type="button" className="fx-back" aria-label="Back" onClick={() => setDraft(null)}>‹</button>
            <div className="rail-sheet-title">{draft.makes ? 'New folder' : `New ${word}`}</div>
            {onClose ? <button type="button" className="rail-sheet-close" aria-label="Close" onClick={onClose}>×</button> : <span className="fx-back" />}
          </div>
          {!open && !gather && onEdit && (
            <div className="rail-fx-seg">
              {[[undefined, Word], ['folder', 'Folder']].map(([k, w]) => <button key={w} type="button" className={`rail-fx-seg-btn ${draft.makes === k ? 'on' : ''}`} aria-pressed={draft.makes === k} onClick={() => setDraft({ ...draft, makes: k })}>{w}</button>)}
            </div>
          )}
          {draft.makes ? <div className="fx-new-pic"><FolderArt art={art} it={{ s: 90, folder: '', list: list.filter(f => fits.includes(f.id)) }} /></div> : preview({ draft, setDraft })}
          <input key={draft.makes || 'one'} className="rail-emo-input" autoFocus value={draft.name} maxLength={draft.makes ? 24 : most} autoComplete="off"
            placeholder={draft.makes ? 'name the folder…' : `name a ${word}…`} aria-label={draft.makes ? 'Folder name' : `${Word} name`} data-testid={draft.makes ? 'fx-folder-name' : 'fx-new-name'}
            onChange={ev => setDraft({ ...draft, name: ev.target.value })} onKeyDown={ev => { if (ev.key === 'Enter') (draft.makes ? startFolder : commitAdd)(); if (ev.key === 'Escape') { ev.stopPropagation(); setDraft(null) } }} />
          {!draft.makes && <>
            <ColorPickRow colors={colors} value={draft.color} onChange={color => setDraft({ ...draft, color })} />
            {form?.({ draft, setDraft })}
          </>}
          <button type="button" className="rail-log" data-testid="fx-new-save" disabled={!draft.name.trim()} onClick={draft.makes ? startFolder : commitAdd}>{draft.makes ? 'Next' : 'Save'}</button>
        </div>
      )}
      {!draft && children}
    </div>
  )
}
