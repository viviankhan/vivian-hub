import { useId } from 'react'

const day = date => new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month:'short', day:'numeric' })

function Stillwater() {
  const id = useId().replaceAll(':','')
  return <svg className="reflection-landscape" viewBox="0 0 520 191" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id+'sky'} x2=".8" y2="1">
        <stop stopColor="#f2d7ac"/><stop offset="1" stopColor="#faf0dd"/>
      </linearGradient>
      <linearGradient id={id+'water'} x2=".9" y2="1">
        <stop stopColor="#9fb6a3"/><stop offset="1" stopColor="#dbe5c9"/>
      </linearGradient>
    </defs>
    <path fill={`url(#${id}sky)`} d="M0 0h520v149H0z"/>
    <path fill="#fbecd4" d="M15 57C52 51 56 55 80 45c27-11 52-15 74-6 15 6 38 9 57 8-22 13-42 17-73 19-39 2-75-2-123-9Zm301 4c36-9 51-9 65-21 11-9 58-13 82 1 10 6 26 8 43 6-18 11-51 22-86 22-35 1-67-1-104-8Z"/>
    <path fill="#849d88" d="M0 109C53 102 104 75 153 84c49 9 65 18 116 18 65 0 96-29 155-29 39 0 57 12 96 17v64H0Z"/>
    <path fill="#bdc9ac" d="M0 112c64-21 132-18 205-2 76 17 109 11 173-2 51-11 93-12 142 1v49H0Z"/>
    <path fill={`url(#${id}water)`} d="M0 120c72-7 130-2 210 11 80 13 157-12 222-12 36 0 62 6 88 11v61H0Z"/>
    <path fill="none" stroke="#fbf2df" strokeWidth="2.5" strokeLinecap="round" d="M5 147c82-12 156 19 239 13 69-5 99-16 166-15m-247 29c79 13 145-7 219-10m58-27c26-2 49 3 71 9" opacity=".78"/>
    <path fill="none" stroke="#557c6e" strokeWidth="1.1" strokeLinecap="round" d="M21 159c55-8 98 5 143 6m198-28c35-5 66-10 101-7m-72 46c44-5 76-6 111 1" opacity=".58"/>
  </svg>
}
export default function ReflectionLead({ lead, records }) {
  return <section className="reflection-lead" aria-labelledby="reflection-lead-title" data-testid="reflection-lead">
    <Stillwater/>
    <div className="reflection-content">
      <p className="reflection-kicker">Your reflection <span aria-hidden="true">·</span> Last 60 days</p>
      <h2 id="reflection-lead-title">{lead ? 'Late phone use and next-day mood' : 'Still learning your rhythm'}</h2>
      {lead ? <>
        <p>After later recorded phone use, your next-day logged mood was {lead.direction} in {lead.support} of {lead.pairs.length} comparisons.</p>
        <details className="reflection-evidence">
          <summary>What this rests on</summary>
          <p>Compared the same weekday within three weeks: phone use logged at 12:30 a.m. or later versus earlier. This is phone activity, not measured sleep. Missing records weren’t used. The timing doesn’t establish cause.</p>
          <ul>{lead.pairs.map(({later,earlier,delta}) => <li key={later.date}>{day(later.date)} vs. {day(earlier.date)}: {later.mood.toFixed(1)} vs. {earlier.mood.toFixed(1)}{(delta === 0 || (delta > 0) !== (lead.direction === 'higher')) && ' (exception)'}</li>)}</ul>
        </details>
      </> : <p>{records ? 'No repeated comparison is strong enough to show here yet.' : 'No usable records in this window yet.'}</p>}
    </div>
  </section>
}
