import Fastify from 'fastify'
import rateLimit from '@fastify/rate-limit'
import fastifyStatic from '@fastify/static'
import multipart from '@fastify/multipart'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.js'
import { authPlugin } from './plugins/auth.js'
import { errorHandlerPlugin } from './plugins/errors.js'
import { prismaPlugin } from './plugins/prisma.js'
import { authRoutes } from './routes/auth.js'
import { checkinRoutes } from './routes/checkins.js'
import { cardRoutes } from './routes/cards.js'
import { childrenRoutes } from './routes/children.js'
import { contentRoutes } from './routes/content.js'
import { dictationRoutes } from './routes/dictation.js'
import { familyRoutes } from './routes/family.js'
import { fileRoutes } from './routes/files.js'
import { healthRoutes } from './routes/health.js'
import { mistakeRoutes } from './routes/mistakes.js'
import { reviewRoutes } from './routes/review.js'
import { FILE_LIMITS } from './services/files.js'

const PREFIX = '/api/v1'

export async function buildApp(options = {}) {
  const app = Fastify({
    logger: options.logger ?? { level: process.env.LOG_LEVEL || 'info' },
    bodyLimit: 1024 * 1024,
    trustProxy: config.trustProxy,
  })

  // 直接调用，避免被 register 封装后装饰器不可见
  prismaPlugin(app)
  errorHandlerPlugin(app)
  await authPlugin(app)
  await app.register(rateLimit, { global: false })

  // 基础安全响应头；详细策略由 Caddy 再补一层
  app.addHook('onSend', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('X-Frame-Options', 'DENY')
    reply.header('Referrer-Policy', 'no-referrer')
    if (config.nodeEnv === 'production') {
      reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
  })
  await app.register(multipart, { limits: FILE_LIMITS })

  // 全局内容文件：音频、卡片图片。本地由 API 托管，部署时交给 Caddy
  const publicDir = path.resolve(config.uploadDir, 'public')
  fs.mkdirSync(publicDir, { recursive: true })
  await app.register(fastifyStatic, {
    root: publicDir,
    prefix: '/files/public/',
    decorateReply: false,
    index: false,
  })

  await app.register(healthRoutes, { prefix: PREFIX })
  await app.register(authRoutes, { prefix: PREFIX })
  await app.register(familyRoutes, { prefix: PREFIX })
  await app.register(childrenRoutes, { prefix: PREFIX })
  await app.register(contentRoutes, { prefix: PREFIX })
  await app.register(dictationRoutes, { prefix: PREFIX })
  await app.register(fileRoutes, { prefix: PREFIX })
  await app.register(mistakeRoutes, { prefix: PREFIX })
  await app.register(checkinRoutes, { prefix: PREFIX })
  await app.register(reviewRoutes, { prefix: PREFIX })
  await app.register(cardRoutes, { prefix: PREFIX })

  return app
}
