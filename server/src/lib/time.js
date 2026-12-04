// 时间统一按北京时间处理，出口转毫秒时间戳
export const BJ_OFFSET_MS = 8 * 60 * 60 * 1000

export function toMs(value) {
  if (!value) return null
  return value instanceof Date ? value.getTime() : new Date(value).getTime()
}

/** 学年起始年：9 月 1 日起算 */
export function schoolYearStart(now = new Date()) {
  const bj = new Date(now.getTime() + BJ_OFFSET_MS)
  const year = bj.getUTCFullYear()
  const month = bj.getUTCMonth() + 1
  return month >= 9 ? year : year - 1
}

/** 入学年份：小学按一年级算，初中按初一算 */
export function calcEnrollYear(grade, now = new Date()) {
  const start = schoolYearStart(now)
  return grade <= 6 ? start - (grade - 1) : start - (grade - 7)
}

/** 2099 年年底（北京时间） */
export function farFuture() {
  return new Date('2099-12-31T15:59:59.999Z')
}
