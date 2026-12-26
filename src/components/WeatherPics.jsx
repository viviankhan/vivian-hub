// The small picture of the weather beside the date on Today.
const CLOUD = 'M26 70Q10 70 10 56Q10 43 24 42Q28 24 47 24Q64 24 69 40Q90 39 90 56Q90 70 74 70Z'
const Sun = ({ x = 50, y = 50, r = 18 }) => <g fill="#F4B860" stroke="#F4B860" strokeWidth="5" strokeLinecap="round"><circle cx={x} cy={y} r={r} strokeWidth="0" />{[0, 45, 90, 135, 180, 225, 270, 315].map(a => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return <path key={a} d={`M${x + c * (r + 8)} ${y + s * (r + 8)}L${x + c * (r + 15)} ${y + s * (r + 15)}`} /> })}</g>
const Moon = ({ x = 50, y = 50, k = 1 }) => <path transform={`translate(${x} ${y}) scale(${k})`} d="M8 -26A27 27 0 1 0 26 10A22 22 0 0 1 8 -26Z" fill="#E9D9A6" />
const Cloud = ({ up = 0, dark }) => <path transform={`translate(0 ${-up})`} d={CLOUD} fill={dark ? 'color-mix(in srgb, var(--teal) 38%, #9AA6B8)' : 'color-mix(in srgb, var(--teal) 26%, #E4EAF1)'} />
const DROP = { stroke: 'var(--teal)', strokeWidth: 5, strokeLinecap: 'round' }
const Flake = ({ x, y }) => <g stroke="color-mix(in srgb, var(--teal) 62%, #fff)" strokeWidth="3" strokeLinecap="round" transform={`translate(${x} ${y})`}><path d="M0 -6V6M-5.2 -3L5.2 3M-5.2 3L5.2 -3" /></g>
export function WeatherPic({ kind, day = true, size = 28 }) {
  return <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" data-weather={kind} style={{ display: 'block', flex: 'none' }}>
    {kind === 'clear' && (day ? <Sun r={20} /> : <Moon />)}
    {kind === 'partly' && <>{day ? <Sun x={64} y={36} r={15} /> : <Moon x={64} y={34} k={.72} />}<Cloud up={-12} /></>}
    {kind === 'cloudy' && <><g transform="translate(22 -8) scale(.8)"><Cloud dark /></g><Cloud up={-8} /></>}
    {kind === 'fog' && <><Cloud up={14} /><path {...DROP} stroke="color-mix(in srgb, var(--teal) 45%, #B9C2CF)" d="M16 68H84M26 80H74M20 92H66" /></>}
    {kind === 'rain' && <><Cloud up={14} dark /><path {...DROP} d="M32 66l-5 13M50 66l-5 13M68 66l-5 13M41 80l-4 11M59 80l-4 11" /></>}
    {kind === 'ice' && <><Cloud up={14} dark /><path {...DROP} d="M32 66l-5 13M68 66l-5 13" /><Flake x={46} y={76} /><Flake x={56} y={90} /></>}
    {kind === 'snow' && <><Cloud up={14} /><Flake x={30} y={70} /><Flake x={50} y={78} /><Flake x={70} y={70} /><Flake x={38} y={90} /><Flake x={62} y={91} /></>}
    {kind === 'storm' && <><Cloud up={14} dark /><path d="M54 58L38 78H49L43 96L64 72H52L60 58Z" fill="#F4B860" /></>}
  </svg>
}
