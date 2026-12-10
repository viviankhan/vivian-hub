// Checks the photo helpers in DUET's chat: stored size and where each photo is stored.
import assert from 'node:assert/strict'
import { fitSize, photoPath, MAX_PHOTOS } from '../duet/src/images.js'

// A phone photo is scaled so its long side is 1600 pixels, keeping its shape.
assert.deepEqual(fitSize(4032, 3024), { width: 1600, height: 1200 })
assert.deepEqual(fitSize(1206, 2622), { width: 736, height: 1600 })
// A small picture stays as it is.
assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 })
// A picture the phone couldn't measure is left alone.
assert.deepEqual(fitSize(0, 0), { width: 0, height: 0 })

// Her folder, the message, then the photo's place; a retry writes the same name.
assert.equal(photoPath('u1', 'vk-20261210T0600-abcd', 0), 'u1/vk-20261210T0600-abcd/1.jpg')
assert.equal(photoPath('u1', 'vk-1', 2, 'image/png'), 'u1/vk-1/3.png')
assert.equal(photoPath('u1', 'vk-1', 0, 'image/heic'), 'u1/vk-1/1.heic')
assert.equal(photoPath('u1', 'vk-1', 0, 'application/octet-stream'), 'u1/vk-1/1.jpg')
assert.equal(MAX_PHOTOS, 6)

console.log('duet photos: ok')
