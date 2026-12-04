import { ok } from '../lib/response.js'
import { childQuerySchema, monthQuerySchema, rangeQuerySchema } from '../schemas/index.js'
import {
  getCardStats,
  getCheckinSummary,
  getMonthCheckins,
  getParentStats,
} from '../services/checkins.js'

export async function checkinRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.get('/checkins', async (request) => {
    const { childId } = childQuerySchema.parse(request.query ?? {})
    return ok(await getCheckinSummary(app.prisma, request.openid, childId))
  })

  app.get('/checkins/month', async (request) => {
    const { childId, month } = monthQuerySchema.parse(request.query ?? {})
    return ok(await getMonthCheckins(app.prisma, request.openid, childId, month))
  })

  app.get('/stats/parent', async (request) => {
    const { range } = rangeQuerySchema.parse(request.query ?? {})
    return ok(await getParentStats(app.prisma, request.openid, range))
  })

  app.get('/stats/card', async (request) => {
    const { childId } = childQuerySchema.parse(request.query ?? {})
    return ok(await getCardStats(app.prisma, request.openid, childId))
  })
}