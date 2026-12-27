// The leaves and petals Bloom draws: drifting over the page (SeasonalEffects.jsx), and
// on the ground and in the coin jar (Ground.jsx, jarWeather.js). Each fits a 24 by 24 box.
export const LEAF_PATHS = {
  leaf: 'M12 2c5 3 8 7 8 12 0 4-3 8-8 8-1-6 0-12 3-16-4 2-7 6-8 11-1-4 0-11 5-15Z',
  maple: 'M12 1.6l1.5 3.6 2.9-1.6-1.1 3.4 3.9-.6-2.6 2.7 3.6 1.6-3.7 1 1.7 3.3-3.6-1.4-.3 3.9-1.8-2.6v5.1h-1v-5.1l-1.8 2.6-.3-3.9-3.6 1.4 1.7-3.3-3.7-1 3.6-1.6-2.6-2.7 3.9.6-1.1-3.4 2.9 1.6z',
  oak: 'M12 2c.7 1.3 1.6 1.4 2.6.7-.3 1.4.5 2 1.7 1.7-.6 1.3.2 2 1.5 2-1 1-1 1.8.2 2.4-1.2.5-1.2 1.4-.2 2.2-1.3.1-1.6 1-1 2.2-1.3-.5-1.9.2-1.8 1.7-1-.8-1.9-.5-2.5.8-.6-1.3-1.5-1.6-2.5-.8.1-1.5-.5-2.2-1.8-1.7.6-1.2.3-2.1-1-2.2 1-.8 1-1.7-.2-2.2 1.2-.6 1.2-1.4.2-2.4 1.3 0 2.1-.7 1.5-2 1.2.3 2-.3 1.7-1.7 1 .7 1.9.6 2.6-.7z',
  petal: 'M12 22c-3-1-7.5-6-7.5-11.5C4.500 5.500 8 2.500 11 2.500c.6 0 .8.900 1 1.700.2-.8.4-1.700 1-1.700 3 0 6.500 3 6.500 8C19.500 16 15 21 12 22Z',
}
export const LEAF_KINDS = { leaf: ['maple', 'oak', 'maple', 'leaf'], petal: ['petal'] }
export const LEAF_COLORS = {
  leaf: ['#C8452E', '#E0692F', '#E8A32E', '#D98A2B', '#B8632E', '#CF7A3A', '#E6B84A', '#A83C28'],
  petal: ['#F4A6C0', '#F6C6D4', '#EBB6E4', '#F7D9E4', '#F2B8CE', '#E7C7F0'],
}
// One of them, not placed yet. `what` is 'leaf' or 'petal', `rnd` gives 0 to 1.
export function newLeaf(what, rnd = Math.random) {
  const one = (a) => a[Math.floor(rnd() * a.length)]
  return { what, kind: one(LEAF_KINDS[what]), color: one(LEAF_COLORS[what]), r: what === 'petal' ? 5.5 + rnd() * 2.5 : 9 + rnd() * 4, spin: rnd() * 6.3 }
}
// Each kind in each color is drawn once, and copied from then on.
const kept = {}, S = 72
function picture(l) {
  const key = l.kind + l.color; if (kept[key]) return kept[key]
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), path = new Path2D(LEAF_PATHS[l.kind]); x.scale(S / 24, S / 24)
  x.fillStyle = l.color; x.fill(path)
  // A lit side, and the line down its middle.
  const f = x.createLinearGradient(4, 2, 20, 21); f.addColorStop(0, 'rgba(255,255,255,.42)'); f.addColorStop(.5, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(70,20,30,.24)'); x.fillStyle = f; x.fill(path)
  if (l.what === 'leaf') { x.strokeStyle = 'rgba(70,25,15,.35)'; x.lineWidth = .7; x.beginPath(); x.moveTo(12, 4); x.lineTo(12, 18); x.stroke() }
  return kept[key] = c
}
// Draws it at 0,0: `turn` is how it leans, `open` how much of its face shows (0 to 1).
export function drawLeaf(x, l, turn = 0, open = 1) {
  const k = l.r / 10.5
  x.save(); x.rotate(turn); x.scale(k, k * Math.max(.24, open)); x.rotate(l.spin); x.drawImage(picture(l), -12, -11, 24, 24); x.restore()
}
