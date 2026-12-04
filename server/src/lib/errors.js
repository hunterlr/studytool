export class AppError extends Error {
  /**
   * @param {string} code 业务错误码
   * @param {string} message 给用户看的说明
   * @param {number} status HTTP 状态码
   */
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.status = status
  }
}

export const badRequest = (message) => new AppError('VALIDATION', message, 400)
export const unauthorized = (message = '请重新进入') => new AppError('UNAUTHORIZED', message, 401)
export const tokenExpired = () => new AppError('TOKEN_EXPIRED', '登录状态过期', 401)
export const familyRequired = () => new AppError('FAMILY_REQUIRED', '还没有家庭', 409)
export const childNotFound = () => new AppError('CHILD_NOT_FOUND', '找不到这个孩子', 404)
export const editionNotFound = (message) => new AppError('EDITION_NOT_FOUND', message, 400)
export const notFound = (message = '找不到内容') => new AppError('NOT_FOUND', message, 404)
