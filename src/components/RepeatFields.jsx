// How often something repeats: the one set of controls for it, used by a task's
// Repeat row and by each of its steps (AddItemModal.jsx), with the words that sum
// it up. A change to how repeating is picked goes here, so both always match.
import DateField from './DateField.jsx'

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const WEEKDAY_SHORT = { sunday:'Su', monday:'Mo', tuesday:'Tu', wednesday:'We', thursday:'Th', friday:'Fr', saturday:'Sa' }
export const WEEKDAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
export function weekdayOf(dateStr) {
  if (!dateStr) return null
  return WEEKDAYS[new Date(dateStr + 'T12:00:00').getDay()]
}
function daysSummary(days) {
  const set = new Set(days)
  if (set.size === 7) return 'Every day'
  const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
  if (weekdays.every(d => set.has(d)) && set.size === 5) return 'Weekdays'
  return WEEKDAY_ORDER.filter(d => set.has(d)).map(d => WEEKDAY_SHORT[d]).join(' · ')
}
export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

// `value`: { freq, interval, days, date, end }, where date is the day it starts.
export function repeatSummary({ freq, interval = 1, days, date }) {
  const every = interval > 1
  if (freq === 'daily') return every ? `Every ${interval} days` : 'Daily'
  if (freq === 'monthly') {
    const d = date ? parseInt(date.slice(8, 10), 10) : new Date().getDate()
    return `Monthly on the ${ordinal(d)}${every ? ` · every ${interval} mo` : ''}`
  }
  if (freq === 'yearly') {
    const on = date ? new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'this date'
    return `${every ? `Every ${interval} years` : 'Yearly'} on ${on}`
  }
  // On no particular day: from the last time (lib/fromLast.js).
  if (!days?.length) return `${every ? `${interval} weeks` : 'A week'} after the last`
  return `${every ? `Every ${interval} weeks` : 'Weekly'} · ${daysSummary(days)}`
}

const inp = { background:'var(--glass)', color:'var(--text)', width:'100%', fontSize:14, padding:'10px 12px', borderRadius:10, border:'1px solid var(--border)', fontFamily:'DM Sans,sans-serif', outline:'none', boxSizing:'border-box', flex:1 }
const heading = { fontSize:10, color:'var(--muted)', letterSpacing:1, textTransform:'uppercase' }
const clearBtn = { fontSize:11, padding:'8px 12px', borderRadius:16, cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, border:'1px solid var(--border)', background:'white', color:'var(--muted)', whiteSpace:'nowrap' }
const FREQS = [['once','Once'],['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['yearly','Yearly']]

export default function RepeatFields({ value, once = false, canClearDate = true, dateNote, endNote, onFreq, onInterval, onDay, onDate, onEnd }) {
  const { freq, interval = 1, days = [], date = '', end = '' } = value
  const unit = freq === 'daily' ? 'day' : freq === 'monthly' ? 'month' : freq === 'yearly' ? 'year' : 'week'
  const bump = (d) => onInterval(Math.max(1, Math.min(99, interval + d)))
  return (
    <>
      {/* Once / Daily / Weekly / Monthly / Yearly */}
      <div style={{ display:'flex', gap:4, padding:4, borderRadius:12, background:'#EAE7EE', marginBottom: freq !== 'once' ? 14 : 0 }}>
        {FREQS.filter(([v]) => once || v !== 'once').map(([v, l]) => {
          const on = freq === v
          return (
            <button key={v} type="button" aria-pressed={on} onClick={() => onFreq(v)}
              style={{ flex:1, padding:'8px 4px', borderRadius:9, border:'none', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontSize:12.5, fontWeight:600,
                background: on ? 'var(--forest)' : 'transparent', color: on ? 'var(--green-light)' : 'var(--muted)' }}>{l}</button>
          )
        })}
      </div>
      {freq !== 'once' && <>
        {/* Interval stepper */}
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8, marginBottom:14 }}>
          <span style={{ fontSize:13.5, color:'var(--text)' }}>Every {interval > 1 ? interval : ''} {unit}{interval > 1 ? 's' : ''}</span>
          <div style={{ display:'flex', alignItems:'center', gap:0, border:'1px solid var(--border)', borderRadius:10, overflow:'hidden' }}>
            <button type="button" aria-label="Less often" onClick={() => bump(-1)} disabled={interval <= 1}
              style={{ width:38, height:34, border:'none', background:'white', cursor: interval<=1?'default':'pointer', fontSize:18, color: interval<=1?'#CBD2DA':'var(--text)' }}>−</button>
            <span style={{ width:34, textAlign:'center', fontSize:14, fontWeight:600, color:'var(--text)' }}>{interval}</span>
            <button type="button" aria-label="More apart" onClick={() => bump(1)}
              style={{ width:38, height:34, border:'none', borderLeft:'1px solid var(--border)', background:'white', cursor:'pointer', fontSize:18, color:'var(--text)' }}>+</button>
          </div>
        </div>
        {/* Weekday picker (weekly) */}
        {freq === 'weekly' && (
          <>
            <div style={{ display:'flex', gap:6, flexWrap:'wrap', marginBottom:6 }}>
              {WEEKDAY_ORDER.map(d => {
                const on = days.includes(d)
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => onDay(d)}
                    style={{ width:38, height:38, borderRadius:'50%', border: on ? 'none' : '1px solid var(--border)', background: on ? 'var(--forest)' : 'white', color: on ? 'var(--green-light)' : 'var(--muted)', cursor:'pointer', fontFamily:'DM Sans,sans-serif', fontWeight:600, fontSize:11.5 }}>
                    {WEEKDAY_SHORT[d]}
                  </button>
                )
              })}
            </div>
            {!days.length && <div style={{ fontSize:10.5, color:'var(--muted)', margin:'8px 0 12px' }}>No day picked: it comes {interval > 1 ? `${interval} weeks` : 'a week'} after the last time, and stays until it’s done.</div>}
          </>
        )}
        {/* Monthly note */}
        {freq === 'monthly' && (
          <div style={{ fontSize:12.5, color:'var(--muted)', marginBottom:12 }}>
            Repeats on the <b style={{ color:'var(--text)' }}>{ordinal(date ? parseInt(date.slice(8,10), 10) : new Date().getDate())}</b> of each month{date ? '' : ' (from today)'}.
          </div>
        )}
        {freq === 'yearly' && (
          <div style={{ fontSize:12.5, color:'var(--muted)', marginBottom:12 }}>
            Repeats every year on <b style={{ color:'var(--text)' }}>{new Date((date || new Date().toISOString().slice(0, 10)) + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</b>{date ? '' : ' (from today)'} — set the start date to the day it falls on.
          </div>
        )}
        {/* Start date — the first day it can appear. Independent of the
            end date, so it can be set (or changed) even when it repeats
            indefinitely. */}
        <div style={{ ...heading, margin:'6px 0 6px' }}>Starts</div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          <DateField value={date} onChange={onDate} style={inp} />
          {date && canClearDate && <button type="button" onClick={() => onDate('')} style={clearBtn}>Clear</button>}
        </div>
        <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:8 }}>{date ? 'First day this can appear.' : dateNote}</div>
        {/* End date */}
        <div style={{ ...heading, margin:'16px 0 6px' }}>Ends</div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          <DateField value={end} onChange={onEnd} style={inp} />
          {end && <button type="button" onClick={() => onEnd('')} style={clearBtn}>Clear</button>}
        </div>
        <div style={{ fontSize:10.5, color:'var(--muted)', marginTop:8 }}>{end ? 'Stops repeating after this date.' : endNote}</div>
      </>}
    </>
  )
}
