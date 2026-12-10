// src/components/NowPlaying.jsx
// ─────────────────────────────────────────────────────────────
// The song you're listening to, on Today, while it plays and for a few
// minutes after it ends (lib/music.js pickNowPlaying). Tap it to give it stars
// and say what it did: soothed you, lifted your mood, agitated you, and so on,
// with a note if you like (lib/songFeel.js). The same sheet opens from a song
// in the listening sheet on the songs lane (components/DayLayers.jsx).
//
//   <NowPlaying song feels onRate />   the card in the corner of Today
//   <FeelSheet play feel live onSave onClose />   stars, effects and a note
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { FEELS, feelFor, feelMeta } from '../lib/songFeel.js'
import { trackKey } from '../lib/music.js'
import { findCover, knownCover, COVER_FOUND_EVENT } from '../lib/coverLookup.js'

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

// The cover the song came with, else one found online (looked up once).
function useCover(song) {
  const [, bump] = useState(0)
  useEffect(() => { const h = () => bump(v => v + 1); window.addEventListener(COVER_FOUND_EVENT, h); return () => window.removeEventListener(COVER_FOUND_EVENT, h) }, [])
  useEffect(() => { if (song && !song.cover && song.track && knownCover(song) === undefined) findCover(song) }, [song?.artist, song?.track])   // eslint-disable-line react-hooks/exhaustive-deps
  return (song && (song.cover || knownCover(song))) || null
}

function Cover({ song, size = 44 }) {
  const url = useCover(song)
  return (
    <span className="song-cover np-cover" style={{ width: size, height: size }}>♪{url && <img key={url} src={url} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = 'none' }} />}</span>
  )
}

// One line saying what was saved for a play: its stars and its effects.
export function feelLine(feel) {
  if (!feel) return ''
  const bits = []
  if (feel.stars) bits.push('★'.repeat(feel.stars))
  for (const id of feel.feels || []) { const m = feelMeta(id); if (m) bits.push(m.label) }
  if (!bits.length && feel.note) bits.push('note saved')
  return bits.join(' · ')
}

export function FeelSheet({ play, feel = null, live = false, onSave, onClose }) {
  const [stars, setStars] = useState(feel?.stars || 0)
  const [feels, setFeels] = useState(feel?.feels || [])
  const [note, setNote] = useState(feel?.note || '')
  const toggle = (id) => setFeels(cur => {
    if (cur.includes(id)) return cur.filter(x => x !== id)
    // "No effect" stands alone.
    return id === 'none' ? ['none'] : [...cur.filter(x => x !== 'none'), id]
  })
  const empty = !stars && !feels.length && !note.trim()
  const save = () => { onSave?.({ stars: stars || undefined, feels, note: note.trim() }); onClose?.() }
  return createPortal(
    // Clicks stop here: the sheet can open from inside another one (the
    // listening sheet), which would otherwise close too.
    <div className="mind-scrim" onClick={(e) => { e.stopPropagation(); onClose?.() }} data-testid="feel-sheet">
      <div className="mind-sheet np-sheet" role="dialog" aria-label="How this song felt" onClick={(e) => e.stopPropagation()}>
        <div className="np-head">
          <Cover song={play} size={52} />
          <div className="np-what">
            <b>{play.track}</b>
            <span>{play.artist}</span>
            <span className="np-when">{live ? `Playing now, since ${clock(play.at)}` : `Played ${clock(play.at)}`}</span>
          </div>
        </div>
        <div className="mind-ask">Your rating</div>
        <div className="np-stars" role="group" aria-label="Stars">
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" className={`np-star ${n <= stars ? 'on' : ''}`} data-testid={`feel-star-${n}`}
              aria-label={`${n} star${n === 1 ? '' : 's'}`} aria-pressed={n <= stars} onClick={() => setStars(stars === n ? 0 : n)}>★</button>
          ))}
        </div>
        <div className="mind-ask">What it did <span>pick any</span></div>
        <div className="mind-chips">
          {FEELS.map(f => (
            <button key={f.id} type="button" className={`mind-chip sm ${feels.includes(f.id) ? 'on' : ''}`} data-testid={`feel-${f.id}`}
              aria-pressed={feels.includes(f.id)} onClick={() => toggle(f.id)}>{f.label}</button>
          ))}
        </div>
        <div className="mind-ask">Note <span>optional</span></div>
        <textarea className="np-note" data-testid="feel-note" rows={2} maxLength={300} value={note} placeholder="Anything else about it"
          onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="rail-log" data-testid="feel-save" disabled={empty && !feel} onClick={save}>
          {empty && feel ? 'Clear what was saved' : 'Save'}
        </button>
        <div className="mind-links"><button type="button" className="mind-link" onClick={onClose}>Close</button></div>
      </div>
    </div>,
    document.body,
  )
}

// The card in the corner of Today. Hidden once you close it, until the next song.
export default function NowPlaying({ song, feels = [], onRate }) {
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState('')
  if (!song) return null
  const id = `${trackKey(song.artist, song.track)}@${song.at}`
  const feel = feelFor(feels, song)
  if (hidden === id && !open) return null
  return (
    <>
      <div className={`np-card ${song.live ? 'live' : ''}`} data-testid="now-playing">
        <button type="button" className="np-main" onClick={() => setOpen(true)} aria-label={`${song.live ? 'Playing now' : 'Just played'}: ${song.track} by ${song.artist}. Rate it`}>
          <Cover song={song} size={40} />
          <span className="np-what">
            <span className="np-kicker">{song.live ? <><i className="np-eq" aria-hidden="true"><b /><b /><b /></i>Playing now</> : 'Just played'}</span>
            <b>{song.track}</b>
            <span>{song.artist}</span>
          </span>
          <span className={`np-rate ${feel ? 'done' : ''}`} data-testid="now-playing-rate">{feel ? feelLine(feel) : 'Rate'}</span>
        </button>
        <button type="button" className="np-x" aria-label="Hide until the next song" onClick={() => setHidden(id)}>×</button>
      </div>
      {open && <FeelSheet play={song} feel={feel} live={song.live} onSave={(a) => onRate?.(song, a)} onClose={() => setOpen(false)} />}
    </>
  )
}
