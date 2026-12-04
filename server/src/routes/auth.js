import { config } from '../config.js'
import { AppError } from '../lib/errors.js'
import { ok } from '../lib/response.js'
import { loginInputSchema } from '../schemas/index.js'
import { findMember } from '../services/family.js'

/** 用 code 换 openid；本地没有 AppID 时走开发登录 */
async function exchangeOpenid(code) {
  if (config.allowDevLogin) return config.devOpenid

  if (!config.wxAppId || !config.wxSecret) {
    throw new AppError('WX_NOT_CONFIGURED', '还没有配置小程序 AppID', 500)
  }

  const url = new URL('https://api.weixin.qq.com/sns/jscode2session')
  url.searchParams.set('appid', config.wxAppId)
  url.searchParams.set('secret', config.wxSecret)
  url.searchParams.set('js_code', code)
  url.searchParams.set('grant_type', 'authorization_code')

  let res
  try {
    res = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    })
  } catch (err) {
    throw new AppError('WX_LOGIN_FAILED', '微信登录没连上，请再试一次', 502)
  }
  const data = await res.json().catch(() => ({}))
  if (!data.openid) {
    throw new AppError('WX_LOGIN_FAILED', '微信登录没有成功，请再试一次', 502)
  }
  return data.openid
}

export async function authRoutes(app) {
  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request) => {
      const { code } = loginInputSchema.parse(request.body ?? {})
      const openid = await exchangeOpenid(code)

      const token = app.jwt.sign({ sub: openid })
      const decoded = app.jwt.decode(token)
      const member = await findMember(app.prisma, openid)

      return ok({
        token,
        expiresAt: decoded.exp * 1000,
        hasFamily: Boolean(member),
      })
    },
  )
}
