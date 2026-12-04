import jwt from '@fastify/jwt'
import { config } from '../config.js'
import { tokenExpired, unauthorized } from '../lib/errors.js'

export async function authPlugin(app) {
  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { expiresIn: '7d' },
  })

  // 路由级守卫：验 token，把 openid 放到 request.openid
  app.decorate('authenticate', async function authenticate(request) {
    try {
      await request.jwtVerify()
    } catch (err) {
      if (String(err.code || '').includes('EXPIRED')) throw tokenExpired()
      throw unauthorized()
    }
    request.openid = request.user.sub
    if (!request.openid) throw unauthorized()
  })
}
