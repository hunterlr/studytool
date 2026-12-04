const KEY = 'st.cards.recent.v1'
const MAX = 6

// 最近查看按孩子分开存，老大看过的卡不会出现在老二那里
function keyOf(childId) {
  return childId ? `${KEY}.${childId}` : KEY
}

export function readRecent(childId = '') {
  try {
    const rows = uni.getStorageSync(keyOf(childId))
    return Array.isArray(rows) ? rows : []
  } catch (e) {
    return []
  }
}

export function pushRecent(card, childId = '') {
  if (!card || !card.id) return readRecent(childId)
  const row = {
    id: card.id,
    title: card.title,
    category: card.category,
    subject: card.subject,
    unit: card.unit,
  }
  const rows = readRecent(childId).filter((item) => item.id !== row.id)
  const next = [row, ...rows].slice(0, MAX)
  try {
    uni.setStorageSync(keyOf(childId), next)
  } catch (e) {
    // 本地存不进去不影响使用
  }
  return next
}

export function subjectName(code) {
  const names = { zh: '语文', ma: '数学', en: '英语' }
  return names[code] || code
}