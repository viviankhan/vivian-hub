// Photos she attaches to a chat message. Each is made smaller on the phone before it is
// stored (a long side of 1600 pixels is plenty to read a screenshot or a gel and keeps the
// free storage from filling up), then saved privately under her own folder.

// The size a picture is stored at: unchanged when it already fits, otherwise scaled down
// so its longer side is `max` pixels.
export function fitSize(width, height, max = 1600) {
  if (!width || !height || (width <= max && height <= max)) return { width, height }
  const scale = max / Math.max(width, height)
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

// Where a photo is stored: her account's folder, then the message id, then its place in the
// message. A retried send writes the same names again, so one message never stores two copies.
export function photoPath(userId, messageId, index, type = 'image/jpeg') {
  const ext = { 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif' }[type] || 'jpg'
  return `${userId}/${messageId}/${index + 1}.${ext}`
}

// The most photos one message carries.
export const MAX_PHOTOS = 6

// Makes a smaller JPEG copy in the browser. If the phone can't decode the picture, the
// original goes instead.
export async function shrink(file, max = 1600) {
  try {
    const bitmap = await createImageBitmap(file)
    const { width, height } = fitSize(bitmap.width, bitmap.height, max)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85))
    if (blob) return { blob, type: 'image/jpeg', width, height }
  } catch { /* fall through to the original file */ }
  return { blob: file, type: file.type || 'image/jpeg', width: null, height: null }
}
