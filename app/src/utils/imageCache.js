import { downloadImage } from '../api/client'

// fileId -> 本地临时路径，页面之间复用，避免重复下载
const cache = new Map()
const MAX = 60

export async function loadImage(fileId) {
  if (!fileId) return ''
  if (cache.has(fileId)) {
    // 碰到就挪到队尾，超出上限时从队头淘汰
    const hit = cache.get(fileId)
    cache.delete(fileId)
    cache.set(fileId, hit)
    return hit
  }
  try {
    const path = await downloadImage(fileId)
    cache.set(fileId, path)
    if (cache.size > MAX) {
      const oldest = cache.keys().next().value
      cache.delete(oldest)
    }
    return path
  } catch (err) {
    return ''
  }
}

export function clearImageCache() {
  cache.clear()
}