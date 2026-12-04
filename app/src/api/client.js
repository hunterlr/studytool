import { readSession, writeSession } from '../utils/storage'

const BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3000/api/v1'
const DEV_LOGIN = import.meta.env.VITE_ALLOW_DEV_LOGIN === 'true'
const IS_PROD = import.meta.env.PROD
const UNSAFE_BASE = IS_PROD && /127\.0\.0\.1|localhost/.test(BASE)

if (UNSAFE_BASE) {
  console.error('[studytool] 生产构建还在用本机地址，发布前必须设置 VITE_API_BASE_URL')
}

export const API_BASE = BASE
export const API_ORIGIN = BASE.replace(/\/api\/v1\/?$/, '')

// 后端已经给中文文案；这里只兜底 Zod/Fastify 的英文默认提示
const FALLBACKS = {
  VALIDATION: '填的内容有点问题，检查一下再试',
  RATE_LIMITED: '操作太频繁，歇一会儿再试',
  UNAUTHORIZED: '登录过期了，请重新进入',
  TOKEN_EXPIRED: '登录过期了，请重新进入',
  NETWORK: '网络不太好，请再试一次',
  API_BASE_UNSAFE: '这个版本还没配置服务器地址，请联系家长更新',
}

function friendly(code, message) {
  if (UNSAFE_BASE && code === 'NETWORK') return FALLBACKS.API_BASE_UNSAFE
  // 纯英文的一般是 Zod/Fastify 默认文案，换成中文兜底
  const asciiOnly = /^[\x20-\x7E]+$/.test(String(message || ''))
  if (!message || asciiOnly) return FALLBACKS[code] || message || '没成功，请再试一次'
  return message
}

export class ApiError extends Error {
  constructor(code, message, status) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

function send(options) {
  return new Promise((resolve, reject) => {
    uni.request({
      timeout: 15000,
      ...options,
      success: resolve,
      fail: (err) => reject(new ApiError('NETWORK', '网络不太好，请再试一次', 0)),
    })
  })
}

async function raw(path, { method = 'GET', data, token, auth = true } = {}) {
  const header = { 'Content-Type': 'application/json' }
  if (auth && token) header.Authorization = `Bearer ${token}`

  const res = await send({ url: BASE + path, method, data, header })
  const body = res.data || {}

  if (res.statusCode >= 200 && res.statusCode < 300) return body.data

  const err = body.error || {}
  throw new ApiError(
    err.code || `HTTP_${res.statusCode}`,
    friendly(err.code, err.message),
    res.statusCode,
  )
}

/** 登录：本地开发传 code=dev，生产用 wx.login */
export async function login() {
  let code = 'dev'
  if (!DEV_LOGIN) {
    const res = await new Promise((resolve, reject) => {
      uni.login({ success: resolve, fail: reject })
    })
    code = res.code
  }

  const data = await raw('/auth/login', { method: 'POST', data: { code }, auth: false })
  const session = readSession() || {}
  writeSession({ ...session, token: data.token, expiresAt: data.expiresAt })
  return data
}

export async function request(path, options = {}) {
  const auth = options.auth !== false
  let session = readSession() || {}

  if (auth && !session.token) {
    await login()
    session = readSession() || {}
  }

  try {
    return await raw(path, { ...options, token: session.token })
  } catch (err) {
    // 401 是鉴权层拒的，没进业务，任何方法都可以安全重登后重试一次
    const canRetry = auth && err.status === 401 && (err.code === 'TOKEN_EXPIRED' || err.code === 'UNAUTHORIZED')
    if (!canRetry) throw err
    await login()
    return raw(path, { ...options, token: (readSession() || {}).token })
  }
}

export const api = {
  login,
  getFamily: () => request('/family'),
  createFamily: (data = {}) => request('/family', { method: 'POST', data }),
  patchFamily: (data) => request('/family', { method: 'PATCH', data }),
  saveChild: (data) => request('/children', { method: 'POST', data }),
  deleteChild: (id) => request(`/children/${id}`, { method: 'DELETE' }),
  getEntitlement: () => request('/entitlement'),
  getEditions: (subject) => request(`/content/editions${subject ? `?subject=${subject}` : ''}`),
  getAvailableEditions: (grade, term) =>
    request(`/content/available-editions?grade=${grade}&term=${encodeURIComponent(term)}`),
  getTextbooks: (subject, grade, term) =>
    request(`/content/textbooks?subject=${subject}&grade=${grade}&term=${encodeURIComponent(term)}`),
  getUnits: (textbookId) => request(`/content/units?textbookId=${textbookId}`),
  getLessons: (textbookId, unitId) =>
    request(`/content/lessons?textbookId=${textbookId}${unitId ? `&unitId=${unitId}` : ''}`),
  getWords: (lessonId, page = 1, pageSize = 100) =>
    request(`/content/words?lessonId=${lessonId}&page=${page}&pageSize=${pageSize}`),
  finishDictation: (payload) => request('/dictation/finish', { method: 'POST', data: payload }),
  getSessions: (childId, limit = 3) =>
    request(`/dictation/sessions?childId=${childId}&limit=${limit}`),
  getWrongWords: (childId, { subject, dueOnly } = {}) =>
    request(
      `/dictation/wrong-words?childId=${childId}${subject ? `&subject=${subject}` : ''}${
        dueOnly ? '&dueOnly=1' : ''
      }`,
    ),
  setWrongMastered: (id, mastered) =>
    request(`/dictation/wrong-words/${id}/mastered`, { method: 'POST', data: { mastered } }),
  deleteWrongWord: (id) => request(`/dictation/wrong-words/${id}`, { method: 'DELETE' }),
  deleteSession: (id) => request(`/dictation/sessions/${id}`, { method: 'DELETE' }),

  saveMistake: (data) => request('/mistakes', { method: 'POST', data }),
  getMistakes: (childId, { status = 'todo', subject, reasonTag, q, page = 1, pageSize } = {}) => {
    const params = [`childId=${childId}`, `status=${status}`, `page=${page}`]
    if (pageSize) params.push(`pageSize=${pageSize}`)
    if (subject) params.push(`subject=${subject}`)
    if (reasonTag) params.push(`reasonTag=${encodeURIComponent(reasonTag)}`)
    if (q) params.push(`q=${encodeURIComponent(q)}`)
    return request(`/mistakes?${params.join('&')}`)
  },
  getMistake: (id) => request(`/mistakes/${id}`),
  deleteMistake: (id) => request(`/mistakes/${id}`, { method: 'DELETE' }),
  redoMistake: (id, correct) =>
    request(`/mistakes/${id}/redo`, { method: 'POST', data: { correct } }),
  retryMistake: (id) => request(`/mistakes/${id}/retry`, { method: 'POST' }),
  getReasonTags: () => request('/reason-tags'),
  saveReasonTag: (data) => request('/reason-tags', { method: 'POST', data }),

  getCheckins: (childId) => request(`/checkins?childId=${childId}`),
  getMonthCheckins: (childId, month) =>
    request(`/checkins/month?childId=${childId}&month=${month}`),
  getParentStats: (range = 'week') => request(`/stats/parent?range=${range}`),
  getCardStats: (childId) => request(`/stats/card?childId=${childId}`),

  getReviewSummary: (childId) => request(`/review/summary?childId=${childId}`),
  getReviewQueue: (childId, limit = 30) =>
    request(`/review/queue?childId=${childId}&limit=${limit}`),
  gradeReview: (data) => request('/review/grade', { method: 'POST', data }),
  finishReview: (childId, itemIds = []) =>
    request('/review/finish', { method: 'POST', data: { childId, itemIds } }),
  getPoems: (grade, term) =>
    request(`/content/poems?grade=${grade}&term=${encodeURIComponent(term)}`),

  getCardsOverview: (grade, term, childId) =>
    request(
      `/cards/overview?grade=${grade}&term=${encodeURIComponent(term)}${
        childId ? `&childId=${childId}` : ''
      }`,
    ),
  getCards: (subject, grade, term, group) =>
    request(
      `/cards?subject=${subject}&grade=${grade}&term=${encodeURIComponent(term)}${
        group ? `&group=${encodeURIComponent(group)}` : ''
      }`,
    ),
  getCard: (id, childId) =>
    request(`/cards/${id}${childId ? `?childId=${childId}` : ''}`),
  searchCards: (q, limit = 50) =>
    request(`/cards/search?q=${encodeURIComponent(q)}&limit=${limit}`),
  getFavorites: (childId) => request(`/cards/favorites?childId=${childId}`),
  addFavorite: (id, childId) =>
    request(`/cards/${id}/favorite`, { method: 'POST', data: { childId } }),
  removeFavorite: (id, childId) =>
    request(`/cards/${id}/favorite?childId=${childId}`, { method: 'DELETE' }),
}

/** 上传图片：uni.uploadFile 不吃 request 封装，单独写 */
function uploadOnce(filePath) {
  const token = (readSession() || {}).token || ''
  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: `${BASE}/files`,
      filePath,
      name: 'file',
      header: { Authorization: `Bearer ${token}` },
      success: (res) => {
        try {
          const body = JSON.parse(res.data)
          if (res.statusCode >= 200 && res.statusCode < 300) resolve(body.data)
          else {
            reject(
              new ApiError(
                body.error?.code || 'UPLOAD_FAILED',
                friendly(body.error?.code, body.error?.message || '图片没传上'),
                res.statusCode,
              ),
            )
          }
        } catch (e) {
          reject(new ApiError('UPLOAD_FAILED', '图片没传上', res.statusCode))
        }
      },
      fail: () => reject(new ApiError('NETWORK', '网络不太好，请再试一次', 0)),
    })
  })
}

export async function uploadImage(filePath) {
  try {
    return await uploadOnce(filePath)
  } catch (err) {
    if (err.status !== 401) throw err
    await login()
    return uploadOnce(filePath)
  }
}

/** 带 token 下载图片，换成本地临时路径 */
function downloadOnce(fileId) {
  const token = (readSession() || {}).token || ''
  return new Promise((resolve, reject) => {
    uni.downloadFile({
      url: `${BASE}/files/${fileId}`,
      header: { Authorization: `Bearer ${token}` },
      success: (res) => {
        if (res.statusCode === 200) resolve(res.tempFilePath)
        else reject(new ApiError('FILE_NOT_FOUND', '图片打不开', res.statusCode))
      },
      fail: () => reject(new ApiError('NETWORK', '图片打不开', 0)),
    })
  })
}

export async function downloadImage(fileId) {
  try {
    return await downloadOnce(fileId)
  } catch (err) {
    if (err.status !== 401) throw err
    await login()
    return downloadOnce(fileId)
  }
}
