// src/components/NowPlaying.jsx
// ─────────────────────────────────────────────────────────────
// The song ListenBrainz says is playing now (lib/music.js pickNowPlaying).
// Tap it to give it stars
// and say what it did: soothed you, lifted your mood, agitated you, and so on,
// with a note if you like (lib/songFeel.js). The same sheet opens from a song
// in the listening sheet on the songs lane (components/DayLayers.jsx).
//
//   <NowPlaying song feels onRate />   the card in the corner of Today
//   <FeelSheet play feel live onSave onClose />   stars, effects and a note
// In the sheet you can tap the cover to give the song your own picture, and
// add effects of your own: kept as a chip, or used just this once.
// ─────────────────────────────────────────────────────────────
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FEELS, feelFor, answerLabels, artFor, ownMatch, MAX_OWN } from '../lib/songFeel.js'
import { trackKey } from '../lib/music.js'
import { findCover, coverFor, wantsCover, coverFailed, COVER_FOUND_EVENT } from '../lib/coverLookup.js'
import { compressPhoto, savePhoto, deletePhoto, loadPhoto, peekPhoto } from '../lib/photos.js'
import { Glyph } from '../lib/glyphs.jsx'
import { themeShade } from '../lib/usage.js'

const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

// Your own effects and your own song pictures, with the ways to change them
// (made in components/Mind.jsx, given out in App.jsx). Null where no mind
// data is around, and then the sheets offer neither.
//   { choices, art, addChoice(name, tone) → id, hideChoice(id), setSongArt(song, photoId) }
export const SongPrefs = createContext(null)
export const useSongPrefs = () => useContext(SongPrefs)

// Your own picture for a song, if you set one: its data URL once read.
export function useOwnArt(song) {
  const prefs = useSongPrefs()
  const id = artFor(prefs?.art, song)
  const [, bump] = useState(0)
  useEffect(() => { if (id && peekPhoto(id) === undefined) loadPhoto(id).then(() => bump(v => v + 1)) }, [id])
  return id ? (peekPhoto(id) || null) : null
}

// Each song's cover: the one it came with, else one found online (looked up
// once and remembered; lib/coverLookup.js). Re-renders when one is found.
export function useSongCovers(songs) {
  const [, bump] = useState(0)
  useEffect(() => { const h = () => bump(v => v + 1); window.addEventListener(COVER_FOUND_EVENT, h); return () => window.removeEventListener(COVER_FOUND_EVENT, h) }, [])
  const wanted = songs.filter(wantsCover).slice(0, 40)
  useEffect(() => { for (const sg of wanted) findCover(sg) }, [wanted.map(sg => `${sg.artist}|${sg.track}`).join('~')])   // eslint-disable-line react-hooks/exhaustive-deps
  return coverFor
}

// Your picture first, then the song's own cover. The note shows until (or
// unless) there is one. Under 20px it is drawn plainer, to sit in a line of words.
export function Cover({ song, size = 44 }) {
  const own = useOwnArt(song)
  const found = useSongCovers([song])(song)
  const url = own || found
  return (
    <span className={`song-cover ${size < 20 ? 'tiny' : 'np-cover'}`} style={{ width: size, height: size, '--c': themeShade(song?.track) }}>♪{url && <img key={url} src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = 'none'; coverFailed(url) }} />}</span>
  )
}

// One line saying what was saved for a play: its stars and its effects.
export function feelLine(feel, choices = []) {
  if (!feel) return ''
  const bits = []
  if (feel.stars) bits.push('★'.repeat(feel.stars))
  bits.push(...answerLabels(feel, choices))
  if (!bits.length && feel.note) bits.push('note saved')
  return bits.join(' · ')
}

// The cover in the sheet: tap it to pick your own picture for the song. It is
// kept at once, for every play of the song from then on.
function CoverPick({ play, onErr }) {
  const prefs = useSongPrefs()
  const fileRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const mine = artFor(prefs?.art, play)
  if (!prefs?.setSongArt) return <Cover song={play} size={52} />
  const pick = async (file) => {
    onErr(''); setBusy(true)
    try {
      const url = await compressPhoto(file, { maxDim: 400, quality: 0.8 })
      const id = savePhoto(url)
      if (mine) deletePhoto(mine)
      prefs.setSongArt(play, id)
    } catch { onErr('Could not read that picture.') }
    setBusy(false)
  }
  return (
    <>
      <button type="button" className="np-coverbtn" data-testid="feel-cover" disabled={busy}
        aria-label={mine ? 'Change your picture for this song' : 'Add your own picture for this song'}
        onClick={() => fileRef.current && fileRef.current.click()}>
        <Cover song={play} size={52} />
        <span className="np-coverbadge" aria-hidden="true"><Glyph id="camera" size={11} /></span>
      </button>
      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} data-testid="feel-cover-file"
        onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) pick(f) }} />
    </>
  )
}

const TONES = [
  { id: 'good', label: 'Good for me' },
  { id: 'hard', label: 'Hard on me' },
  { id: 'neutral', label: 'Neither' },
]

export function FeelSheet({ play, feel = null, live = false, onSave, onClose }) {
  const prefs = useSongPrefs()
  const choices = prefs?.choices || []
  const [stars, setStars] = useState(feel?.stars || 0)
  const [feels, setFeels] = useState(feel?.feels || [])
  const [own, setOwn] = useState(feel?.own || [])        // just this time
  const [note, setNote] = useState(feel?.note || '')
  const [coverErr, setCoverErr] = useState('')
  const mine = artFor(prefs?.art, play)
  // Adding one of your own: its name and tone, then keep it or use it once.
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [tone, setTone] = useState('neutral')
  // Hold one of your kept chips and they show a ✕ each, until Done.
  const [editing, setEditing] = useState(false)
  const hold = useRef(null), held = useRef(false)
  const startHold = () => { held.current = false; clearTimeout(hold.current); hold.current = setTimeout(() => { held.current = true; setEditing(true) }, 450) }
  const endHold = () => clearTimeout(hold.current)
  useEffect(() => () => clearTimeout(hold.current), [])

  const toggle = (id) => {
    if (held.current) { held.current = false; return }
    if (editing) return
    setFeels(cur => {
      if (cur.includes(id)) return cur.filter(x => x !== id)
      // "No effect" stands alone.
      return id === 'none' ? ['none'] : [...cur.filter(x => x !== 'none'), id]
    })
    if (id === 'none') setOwn([])
  }
  const pickOn = (id) => setFeels(cur => cur.includes(id) ? cur : [...cur.filter(x => x !== 'none'), id])
  const name = draft.replace(/\s+/g, ' ').trim()
  const closeAdd = () => { setDraft(''); setTone('neutral'); setAdding(false) }
  const keep = () => {
    if (!name) return
    const same = ownMatch(name, choices)
    const id = same ? same.id : prefs?.addChoice?.(name, tone)
    if (id) pickOn(id)
    closeAdd()
  }
  const once = () => {
    if (!name) return
    const same = ownMatch(name, choices)
    if (same) pickOn(same.id)
    else {
      setOwn(cur => cur.some(o => o.label.toLowerCase() === name.toLowerCase()) || cur.length >= MAX_OWN ? cur : [...cur, { label: name.slice(0, 30), tone }])
      setFeels(cur => cur.filter(x => x !== 'none'))
    }
    closeAdd()
  }
  const kept = choices.filter(c => !c.hidden || feels.includes(c.id))
  const empty = !stars && !feels.length && !own.length && !note.trim()
  const save = () => { onSave?.({ stars: stars || undefined, feels, own, note: note.trim() }); onClose?.() }
  return createPortal(
    // Clicks stop here: the sheet can open from inside another one (the
    // listening sheet), which would otherwise close too.
    <div className="mind-scrim" onClick={(e) => { e.stopPropagation(); onClose?.() }} data-testid="feel-sheet">
      <div className="mind-sheet np-sheet" role="dialog" aria-label="How this song felt" onClick={(e) => e.stopPropagation()}>
        <div className="np-head">
          <CoverPick play={play} onErr={setCoverErr} />
          <div className="np-what">
            <b>{play.track}</b>
            <span>{play.artist}</span>
            <span className="np-when">{live ? `Playing now, since ${clock(play.at)}` : `Played ${clock(play.at)}`}</span>
            {coverErr && <span className="np-covererr">{coverErr}</span>}
            {mine && prefs?.setSongArt && <button type="button" className="np-coverreset" data-testid="feel-cover-reset"
              onClick={() => { deletePhoto(mine); prefs.setSongArt(play, null) }}>Use the song's own cover</button>}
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
        <div className={`mind-chips ${editing ? 'np-editing' : ''}`}>
          {FEELS.map(f => (
            <button key={f.id} type="button" className={`mind-chip sm ${feels.includes(f.id) ? 'on' : ''}`} data-testid={`feel-${f.id}`}
              aria-pressed={feels.includes(f.id)} disabled={editing} onClick={() => toggle(f.id)}>{f.label}</button>
          ))}
          {kept.map(c => (
            <span key={c.id} className="np-own">
              <button type="button" className={`mind-chip sm ${feels.includes(c.id) ? 'on' : ''}`} data-testid="feel-kept"
                aria-pressed={feels.includes(c.id)} onClick={() => toggle(c.id)}
                onPointerDown={startHold} onPointerUp={endHold} onPointerLeave={endHold} onContextMenu={(e) => e.preventDefault()}>{c.label}</button>
              {editing && !c.hidden && <button type="button" className="np-own-x" data-testid="feel-kept-x" aria-label={`Take ${c.label} off your list`}
                onClick={() => { prefs?.hideChoice?.(c.id); setFeels(cur => cur.filter(x => x !== c.id)) }}>✕</button>}
            </span>
          ))}
          {own.map(o => (
            <button key={o.label} type="button" className="mind-chip sm on np-once" data-testid="feel-once" aria-pressed="true"
              aria-label={`${o.label}, just this time. Tap to take it off`} onClick={() => setOwn(cur => cur.filter(x => x !== o))}>{o.label}</button>
          ))}
          {!adding && !editing && prefs && (
            <button type="button" className="mind-chip sm add" data-testid="feel-add" onClick={() => setAdding(true)}>＋ Your own</button>
          )}
        </div>
        {editing && (
          <button type="button" className="rail-log np-done" data-testid="feel-kept-done" onClick={() => setEditing(false)}>Done</button>
        )}
        {adding && (
          <div className="np-adder" data-testid="feel-adder">
            <input className="np-input" autoFocus value={draft} maxLength={30} placeholder="What did it do?" data-testid="feel-own-name"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') closeAdd() }} />
            <div className="mind-chips" role="group" aria-label="Was it good for you?">
              {TONES.map(t => (
                <button key={t.id} type="button" className={`mind-chip sm ${tone === t.id ? 'on' : ''}`} data-testid={`feel-tone-${t.id}`}
                  aria-pressed={tone === t.id} onClick={() => setTone(t.id)}>{t.label}</button>
              ))}
            </div>
            <div className="np-adder-go">
              <button type="button" className="rail-log" data-testid="feel-own-keep" disabled={!name} onClick={keep}>Keep it</button>
              <button type="button" className="np-once-btn" data-testid="feel-own-once" disabled={!name} onClick={once}>Just this time</button>
              <button type="button" className="mind-link" onClick={closeAdd}>Cancel</button>
            </div>
          </div>
        )}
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

// The live card in the corner of Today. A rating stays on its chosen song.
export default function NowPlaying({ song, feels = [], onRate }) {
  const prefs = useSongPrefs()
  const [ratingSong, setRatingSong] = useState(null)
  const [hidden, setHidden] = useState('')
  const id = song ? `${trackKey(song.artist, song.track)}@${song.at}` : ''
  const feel = song ? feelFor(feels, song) : null
  return (
    <>
      {song && hidden !== id && <div className="np-card live" data-testid="now-playing">
        <button type="button" className="np-main" onClick={() => setRatingSong(song)} aria-label={`Playing now: ${song.track} by ${song.artist}. Rate it`}>
          <Cover song={song} size={40} />
          <span className="np-what">
            <span className="np-kicker"><i className="np-eq" aria-hidden="true"><b /><b /><b /></i>Playing now</span>
            <b>{song.track}</b>
            <span>{song.artist}</span>
          </span>
          <span className={`np-rate ${feel ? 'done' : ''}`} data-testid="now-playing-rate">{feel ? feelLine(feel, prefs?.choices) : 'Rate'}</span>
        </button>
        <button type="button" className="np-x" aria-label="Hide until the next song" onClick={() => setHidden(id)}>×</button>
      </div>}
      {ratingSong && <FeelSheet play={ratingSong} feel={feelFor(feels, ratingSong)} live={!!song && id === `${trackKey(ratingSong.artist, ratingSong.track)}@${ratingSong.at}`} onSave={a => onRate?.(ratingSong, a)} onClose={() => setRatingSong(null)} />}
    </>
  )
}
