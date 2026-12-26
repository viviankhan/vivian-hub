// A photo as a round icon: the reference, the crop, and which photo a task shows.
import assert from 'node:assert/strict'
import { bestCrop, cropAround, fitCrop, isPhotoIcon, photoIcon, photoOfDay, readPhotoIcon, squareOf } from '../src/lib/photoFace.js'

assert.deepEqual(readPhotoIcon(photoIcon('wp-1')), { id:'wp-1', crop:null })
assert.deepEqual(readPhotoIcon(photoIcon('wp-1', { x:.25, y:.5, z:.4 })), { id:'wp-1', crop:{ x:.25, y:.5, z:.4 } })
assert.equal(readPhotoIcon('photo:wp-1@a,b').crop, null)
for (const v of ['glyph:sun', '', null, 'data:image/png;base64,x']) assert.equal(isPhotoIcon(v), false)

// The circle never leaves the photo.
for (const c of [{ x:0, y:0, z:.5 }, { x:9, y:-3, z:1 }, { x:.5, y:1, z:0 }, null]) for (const [w, h] of [[400, 300], [300, 400], [100, 100]]) {
  const q = squareOf(c, w, h)
  assert.ok(q.x >= -1e-6 && q.y >= -1e-6 && q.x + q.s <= w + 1e-6 && q.y + q.s <= h + 1e-6, JSON.stringify([c, w, h, q]))
}
assert.equal(fitCrop({ x:.5, y:.5, z:.01 }, 10, 10).z, .2)

// Where the reader said the food is.
assert.deepEqual(squareOf(cropAround([500, 500, 1000, 1000], 200, 200), 200, 200), { x:100, y:100, s:100 })
for (const b of [null, [0, 0, 10, 10], [0, 0, 2000, 10], ['a', 0, 1, 1], [900, 900, 100, 100]]) assert.equal(cropAround(b, 200, 200), null)

// Nothing said: a colourful plate off to one side is found; a flat photo keeps its middle.
const paint = (w, h, on) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([...(on(x, y) || [200, 200, 200]), 255], (y * w + x) * 4); return d }
const plate = bestCrop(paint(48, 36, (x, y) => Math.hypot(x - 36, y - 20) < 10 ? [(x * 37) % 255, (y * 53) % 255, 30] : null), 48, 36)
assert.ok(plate.x > .62 && plate.z < 1, JSON.stringify(plate))
assert.deepEqual(bestCrop(paint(48, 36, () => null), 48, 36), { x:.5, y:.5, z:1 })

// A task shows that day's photo, moved where you put it, then its thought's.
const notes = { '2026-12-26_t':{ photos:['a', 'b'], face:{ id:'a', x:.1, y:.2, z:.3 } }, '2026-12-27_t':{ photos:['c'], face:{ id:'a', x:.1, y:.2, z:.3 } } }
assert.equal(photoOfDay({ id:'t' }, '2026-12-26', notes), 'photo:a@0.1,0.2,0.3')
assert.equal(photoOfDay({ id:'t' }, '2026-12-27', notes), 'photo:c', 'a crop is only for the photo it was made on')
assert.equal(photoOfDay({ id:'t' }, '2026-12-28', notes), '', 'another day of the same task has its own')
assert.equal(photoOfDay({ id:'t', thoughtPhotoIds:['z'] }, '2026-12-28', notes), 'photo:z')
console.log('Photos as icons: all passed')
