// Pending food-photo bytes use only Bloom's account-scoped IndexedDB cache.
// Never use dbSet, the outbox, or the wellness photo cloud path for these bytes.
import { cacheRead, updateDeviceCache } from './offline.js'

export const FOOD_PHOTO_TTL = 7 * 86400000
const MAX_ENTRIES = 12
const MAX_BYTES = 750000
const keyFor = owner => owner ? owner + ':device-only:food-photo-drafts' : null
const isImage = url => typeof url === 'string' && url.startsWith('data:image/jpeg;base64,') && url.length <= MAX_BYTES
const belongs = (id, val, entries) => entries == null || (entries[id]?.eatenAt == null && entries[id]?.photoAt === val.photoAt)

export function pruneFoodPhotos(value, now = Date.now(), entries = null) {
  const rows = Object.entries(value || {}).filter(([id,r]) => r && Number.isFinite(r.expiresAt) &&
    r.expiresAt > now && isImage(r.data) && belongs(id,r,entries))
  return Object.fromEntries(rows.sort((a,b) => b[1].expiresAt - a[1].expiresAt).slice(0,MAX_ENTRIES))
}

export async function writeFoodPhoto(owner, id, photoAt, data, { now = Date.now(), allowed = () => true } = {}) {
  const key = keyFor(owner)
  if (!key || !id || !isImage(data) || !Number.isFinite(photoAt) || photoAt > now || photoAt + FOOD_PHOTO_TTL <= now) return false
  const next = await updateDeviceCache(key, value => pruneFoodPhotos({
    ...pruneFoodPhotos(value, now),
    [id]: { photoAt, data, expiresAt:photoAt + FOOD_PHOTO_TTL },
  }, now), allowed)
  // Return a result only after the IndexedDB transaction has committed.
  if (next?.[id]?.photoAt !== photoAt) return false
  return true
}

export async function readFoodPhoto(owner, id, photoAt, { now = Date.now(), allowed = () => true } = {}) {
  const key = keyFor(owner)
  if (!key || !id || !Number.isFinite(photoAt) || !allowed()) return ''
  const rows = pruneFoodPhotos(await cacheRead(key), now)
  if (!allowed()) return ''
  const match = rows?.[id]
  return match?.photoAt === photoAt ? match.data : ''
}

export async function removeFoodPhoto(owner, id, { now = Date.now(), allowed = () => true } = {}) {
  const key = keyFor(owner)
  if (!key || !id) return false
  const rows = await updateDeviceCache(key, value => {
    const next = pruneFoodPhotos(value, now)
    delete next[id]
    return next
  }, allowed)
  return rows != null && !rows[id]
}

export function sweepFoodPhotos(owner, entries, { now = Date.now(), allowed = () => true } = {}) {
  const key = keyFor(owner)
  return key ? updateDeviceCache(key, value => pruneFoodPhotos(value, now, entries), allowed) : Promise.resolve(null)
}
