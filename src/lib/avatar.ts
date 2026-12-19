import { loadBitmap } from './image'
import { authConfig, type FerdaSession } from './ferdaAuth'

export function avatarUrl(path: string | null | undefined): string | null {
  if (!path || !/^[0-9a-f-]{36}\/avatar\.(jpg|png|webp)$/.test(path)) return null
  const { base } = authConfig()
  return `${base}/storage/v1/object/public/ferda-avatars/${path}`
}

export const avatarTypes = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
export const avatarHelp =
  'Photos up to 20 MB. Large photos are resized before upload. Members can see your name, picture and handicap. Your picture may also appear on public draft boards.'

export async function prepareAvatar(file: File): Promise<Blob> {
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a photo up to 20 MB.')
  if (!avatarTypes.split(',').includes(file.type) && !/\.hei[cf]$/i.test(file.name))
    throw new Error('Choose a JPEG, PNG, WebP or supported HEIC photo.')
  const bitmap = await loadBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not resize this photo.')
    ctx.fillStyle = '#fbf7ee'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!photo || photo.size > 2 * 1024 * 1024)
      throw new Error('Could not resize this photo. Try a different picture.')
    return photo
  } finally {
    if ('close' in bitmap) bitmap.close()
  }
}

export async function uploadAvatar(file: File, session: FerdaSession, userId: string): Promise<string> {
  if (!/^[0-9a-f-]{36}$/.test(userId)) throw new Error('Account verification required before uploading.')
  const { base, key } = authConfig()
  const photo = await prepareAvatar(file)
  const path = `${userId}/avatar.jpg`
  const response = await fetch(`${base}/storage/v1/object/ferda-avatars/${path}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': photo.type,
      'x-upsert': 'true',
    },
    body: photo,
  })
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as { message?: string; error?: string }
    throw new Error(error.message || error.error || 'Could not upload profile picture')
  }
  return path
}
