// A photo as a round icon. Vivian, Dec 26: "just use a good snapshot for the
// bubble icon, and let the user reposition it if they don't like it".
//
// An icon can be a photo: 'photo:<photo id>' (Bloom picks the part to show) or
// 'photo:<photo id>@x,y,z' once it has been moved. x and y are the middle of
// the circle across and down the photo, from 0 to 1; z is how much of the
// photo's shorter side the circle covers, so smaller is closer in.
//
// Pure: tests/photoFace.test.mjs.
import { noteKey } from './lifelogPure.js'

export const CLOSEST = 0.2
const within = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const isPhotoIcon = v => typeof v === 'string' && v.startsWith('photo:')
export function readPhotoIcon(v) {
  if (!isPhotoIcon(v)) return null
  const [id, at] = v.slice(6).split('@'), n = (at || '').split(',').map(Number)
  return id ? { id, crop: n.length === 3 && n.every(Number.isFinite) ? { x: n[0], y: n[1], z: n[2] } : null } : null
}
export const photoIcon = (id, crop = null) => `photo:${id}${crop ? '@' + [crop.x, crop.y, crop.z].map(n => +n.toFixed(3)).join(',') : ''}`

// The crop, kept inside a photo of this size.
export function fitCrop(crop, w, h) {
  const short = Math.min(w, h), z = within(crop?.z ?? 1, CLOSEST, 1), half = z * short / 2
  return { x: within(crop?.x ?? 0.5, half / w, 1 - half / w), y: within(crop?.y ?? 0.5, half / h, 1 - half / h), z }
}
// The square of the photo it stands for, in its own pixels.
export function squareOf(crop, w, h) {
  const c = fitCrop(crop, w, h), s = c.z * Math.min(w, h)
  return { x: c.x * w - s / 2, y: c.y * h - s / 2, s }
}
// Around a box the photo reader gave: [top, left, bottom, right], each 0 to 1000.
export function cropAround(box, w, h) {
  if (!Array.isArray(box) || box.length !== 4 || !box.every(n => Number.isFinite(n) && n >= 0 && n <= 1000) || box[2] - box[0] < 50 || box[3] - box[1] < 50) return null
  const [t, l, b, r] = box.map(n => n / 1000)
  return fitCrop({ x: (l + r) / 2, y: (t + b) / 2, z: Math.max((r - l) * w, (b - t) * h) / Math.min(w, h) }, w, h)
}
// With nothing to say where the subject is: centred on where the detail and
// colour are, and as close in as holds nearly all of it. data: RGBA, for a small copy.
export function bestCrop(data, w, h) {
  const lum = i => data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11, busy = []
  let all = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, right = x + 1 < w ? i + 4 : i, down = y + 1 < h ? i + w * 4 : i
    const v = Math.abs(lum(i) - lum(right)) + Math.abs(lum(i) - lum(down)) + (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2])) * .25
    busy.push({ x: x + .5, y: y + .5, v }); all += v
  }
  // The table counts for nothing: only what stands out from the rest does.
  const usual = all / busy.length, out = busy.map(p => ({ ...p, v: Math.max(0, p.v - usual) })).filter(p => p.v), sum = out.reduce((a, p) => a + p.v, 0)
  if (usual < 1 || !sum) return { x: .5, y: .5, z: 1 }
  // The point with half of it on each side, so a stray corner doesn't pull it over.
  const half = k => { let n = 0; return [...out].sort((a, b) => a[k] - b[k]).find(p => (n += p.v) >= sum / 2)[k] }
  const cx = half('x'), cy = half('y'), far = out.map(p => ({ d: Math.hypot(p.x - cx, p.y - cy), v: p.v })).sort((a, b) => a.d - b.d)
  let n = 0
  const reach = far.find(p => (n += p.v) >= sum * .9).d
  return fitCrop({ x: cx / w, y: cy / h, z: Math.max(.45, reach * 2.1 / Math.min(w, h)) }, w, h)
}

// The photo a task has: the one with that day's "How did it go?", else one that
// came with the thought it was made from.
export function taskPhoto(task, note) {
  const id = note?.photos?.[0]
  if (id) return photoIcon(id, note.face?.id === id ? note.face : null)
  return task?.thoughtPhotoIds?.[0] ? photoIcon(task.thoughtPhotoIds[0]) : ''
}
export const photoOfDay = (task, date, dayNotes) => taskPhoto(task, (dayNotes || {})[noteKey(date, task?.id)])
