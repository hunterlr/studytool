const KEY = 'st.session.v1'

export function readSession() {
  try {
    const value = uni.getStorageSync(KEY)
    // 旧版本可能存过字符串，展开会把字符当字段
    return value && typeof value === 'object' ? value : null
  } catch (e) {
    return null
  }
}

export function writeSession(next) {
  try {
    uni.setStorageSync(KEY, next)
  } catch (e) {
    // 存储满了或被禁用，不影响本次使用
  }
  return next
}

export function patchSession(patch) {
  return writeSession({ ...(readSession() || {}), ...patch })
}

export function clearSession() {
  try {
    uni.removeStorageSync(KEY)
  } catch (e) {
    // 忽略
  }
}