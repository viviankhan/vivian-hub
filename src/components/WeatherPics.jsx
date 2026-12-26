// Pictures of the weather and of clothes, for the morning, the night, and the
// small reading by today's date (lib/weather.js says which ones to show).
// Drawn flat, in shades of the theme's own colours, so they change with it.
import { useId } from 'react'

// Each piece leans a different way from the theme's colour, so they aren't all one shade.
const LEAN = { coat: 'var(--forest)', jacket: 'var(--lavender)', raincoat: 'var(--sea)', sweater: 'var(--peach)', longsleeve: 'var(--lavender)', tee: 'var(--sea)', trousers: 'var(--forest)', shorts: 'var(--peach)', skirt: 'var(--peach)', dress: 'var(--lavender)', boots: 'var(--forest)', rainboots: 'var(--sea)', shoes: 'var(--lavender)', sandals: 'var(--peach)', hat: 'var(--lavender)', gloves: 'var(--peach)', scarf: 'var(--sea)', umbrella: 'var(--sea)', sunglasses: 'var(--forest)', sunhat: 'var(--peach)', sunscreen: 'var(--sea)' }
const SLEEVES = 'M36 22L20 32L10 66L22 70L29 46V88H71V46L78 70L90 66L80 32L64 22Q50 32 36 22Z'
const pair = (one) => <>{one}<g transform="translate(100 0) scale(-1 1)">{one}</g></>
// fill: the body; `d` marks are drawn over it in the darker shade.
const DRAW = {
  coat: (f, k) => <><path {...f} d="M36 18L19 28L9 68L22 72L28 48V92H72V48L78 72L91 68L81 28L64 18L50 28Z" /><path {...k} d="M50 28V92M37 19L43 36L50 28L57 36L63 19M34 64h9M57 64h9" /><g className="wp-dot"><circle cx="55" cy="46" r="2.4" /><circle cx="55" cy="58" r="2.4" /><circle cx="55" cy="72" r="2.4" /></g></>,
  jacket: (f, k) => <><path {...f} d="M36 22L20 32L11 66L23 70L29 48V80H71V48L77 70L89 66L80 32L64 22L50 30Z" /><path {...k} d="M50 30V80M36 22L42 34L50 30L58 34L64 22M29 74H71M35 60l7 5M65 60l-7 5" /></>,
  raincoat: (f, k) => <><path {...f} d="M50 8C36 8 32 20 34 28L20 36L11 70L23 74L29 52V90H71V52L77 74L89 70L80 36L66 28C68 20 64 8 50 8Z" /><path {...k} d="M41 29C41 18 59 18 59 29L50 36ZM50 36V90M36 66h8M56 66h8" /></>,
  sweater: (f, k) => <><path {...f} d={SLEEVES} /><path {...k} d="M38 23Q50 38 62 23M29 80H71M11 61L23 65M89 61L77 65M33 52l5.7-6 5.6 6 5.7-6 5.7 6 5.6-6 5.7 6" /></>,
  longsleeve: (f, k) => <><path {...f} d={SLEEVES} /><path {...k} d="M38 23Q50 36 62 23" /></>,
  tee: (f, k) => <><path {...f} d="M36 20L14 34L23 52L30 47V86H70V47L77 52L86 34L64 20Q50 32 36 20Z" /><path {...k} d="M37 21Q50 36 63 21" /></>,
  trousers: (f, k) => <><path {...f} d="M30 12H70L76 90H57L50 40L43 90H24Z" /><path {...k} d="M30 21H70M50 21V40M32 25Q34 33 28 34M68 25Q66 33 72 34" /></>,
  shorts: (f, k) => <><path {...f} d="M26 26H74L82 72H55L50 52L45 72H18Z" /><path {...k} d="M25 35H75M50 35V52" /></>,
  skirt: (f, k) => <><path {...f} d="M34 20H66L84 80Q50 90 16 80Z" /><path {...k} d="M32 28H68M44 34L38 82M56 34L62 82" /></>,
  dress: (f, k) => <><path {...f} d="M36 10L40 10Q50 26 60 10L64 10L66 40L82 88Q50 96 18 88L34 40Z" /><path {...k} d="M34 42Q50 48 66 42M45 50L40 90M55 50L60 90" /></>,
  boots: (f, k) => <><path {...f} d="M30 12H60V54Q82 58 84 74V80H30Z" /><path {...k} d="M42 32h14M42 42h14M42 52h16" /><path className="wp-pale" d="M27 9H63V21H27Z" /><path className="wp-dark" d="M28 80H86V88H28Z" /></>,
  rainboots: (f, k) => <><path {...f} d="M32 12H58V56Q80 60 82 76V82H32Z" /><path {...k} d="M32 22H58" /><path className="wp-dark" d="M30 81H84V88H30Z" /></>,
  shoes: (f, k) => <><path {...f} d="M14 40L40 38Q52 56 76 58Q88 60 88 72H14Z" /><path {...k} d="M42 46l9-5M48 52l9-5M55 56l8-5" /><path className="wp-pale" d="M12 71H89V79H12Z" /></>,
  sandals: (f, k) => pair(<><path {...f} d="M28 14Q44 14 43 40Q42 84 30 86Q17 84 15 40Q14 14 28 14Z" /><path {...k} d="M16 48Q28 30 42 48M29 24V38" /></>),
  hat: (f, k) => <><circle className="wp-pale" cx="50" cy="16" r="9" /><path {...f} d="M20 66Q20 24 50 24Q80 24 80 66Z" /><path {...k} d="M36 32Q32 46 32 64M50 26V64M64 32Q68 46 68 64" /><path className="wp-dark" d="M15 63H85Q88 72 85 82H15Q12 72 15 63Z" /></>,
  gloves: (f, k) => pair(<><path {...f} d="M12 30Q12 18 26 18Q38 18 38 32V46Q42 38 47 42Q49 47 42 58Q38 64 37 70H14Z" /><path className="wp-dark" d="M12 70H39V82H12Z" /></>),
  scarf: (f, k) => <><path {...f} d="M22 26Q50 12 78 26Q84 40 70 46L66 46V88H48V48Q30 48 20 42Q16 34 22 26Z" /><path {...k} d="M22 34Q50 48 78 34M48 62H66M48 74H66M52 88v6M57 88v6M62 88v6" /></>,
  umbrella: (f, k) => <><path className="wp-line" d="M50 14V78Q50 90 60 90Q68 90 68 82" /><path {...f} d="M8 52Q12 16 50 14Q88 16 92 52Q85 44 78 52Q71 44 64 52Q57 44 50 52Q43 44 36 52Q29 44 22 52Q15 44 8 52Z" /><path {...k} d="M50 14Q36 28 36 51M50 14Q64 28 64 51" /></>,
  sunglasses: (f, k) => <><path className="wp-dark" d="M10 38H90V46Q86 68 70 68Q56 68 53 50H47Q44 68 30 68Q14 68 10 46Z" /><path {...f} d="M16 44H42Q40 62 30 62Q19 62 16 44ZM58 44H84Q81 62 70 62Q60 62 58 44Z" /></>,
  sunhat: (f, k) => <><ellipse {...f} cx="50" cy="62" rx="44" ry="15" /><path {...f} d="M28 60Q28 26 50 26Q72 26 72 60Q50 70 28 60Z" /><path className="wp-dark" d="M28 50Q50 60 72 50V61Q50 70 28 61Z" /></>,
  sunscreen: (f, k) => <><path className="wp-dark" d="M38 10H62V26H38Z" /><path {...f} d="M32 26H68Q74 28 73 40L70 90H30L27 40Q26 28 32 26Z" /><circle className="wp-pale" cx="50" cy="58" r="8" /><path {...k} d="M50 42v5M50 69v5M34 58h5M61 58h5M39 47l3 3M58 66l3 3M61 47l-3 3M42 66l-3 3" /></>,
}
export function Piece({ id, size = 64 }) {
  const uid = 'wp' + useId().replace(/:/g, ''), draw = DRAW[id]
  if (!draw) return null
  const f = { fill: `url(#${uid})`, stroke: 'var(--wp-edge)', strokeWidth: 2.4, strokeLinejoin: 'round' }, k = { fill: 'none', stroke: 'var(--wp-edge)', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return <svg className="wp" data-piece={id} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ '--wp': `color-mix(in srgb, var(--teal) 48%, ${LEAN[id]})` }}>
    <defs><linearGradient id={uid} x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stopColor="color-mix(in srgb, var(--wp) 58%, #fff)" /><stop offset="1" stopColor="var(--wp)" /></linearGradient></defs>
    {draw(f, k)}
  </svg>
}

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
