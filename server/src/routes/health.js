import { ok } from '../lib/response.js'

export async function healthRoutes(app) {
  app.get('/healthz', async (request, reply) => {
    try {
      await app.prisma.$queryRaw`SELECT 1`
    } catch (err) {
      request.log.error({ err }, '数据库连接失败')
      return reply.status(503).send({ data: { status: 'degraded', db: 'down' } })
    }
    return ok({ status: 'ok', db: 'ok' })
  })
}
