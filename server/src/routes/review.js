import { ok } from '../lib/response.js'
import { userRate } from '../lib/rate.js'
import {
  childQuerySchema,
  finishReviewSchema,
  poemsQuerySchema,
  reviewGradeSchema,
  reviewQueueQuerySchema,
} from '../schemas/index.js'
import {
  finishReview,
  getReviewQueue,
  getReviewSummary,
  gradeReview,
  listPoems,
} from '../services/review.js'

export async function reviewRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.get('/review/summary', async (request) => {
    const { childId } = childQuerySchema.parse(request.query ?? {})
    return ok(await getReviewSummary(app.prisma, request.openid, childId))
  })

  app.get('/review/queue', async (request) => {
    const query = reviewQueueQuerySchema.parse(request.query ?? {})
    return ok(await getReviewQueue(app.prisma, request.openid, query.childId, query.limit))
  })

  app.post('/review/grade', userRate(300), async (request) => {
    const input = reviewGradeSchema.parse(request.body ?? {})
    return ok(await gradeReview(app.prisma, request.openid, input))
  })

  app.post('/review/finish', userRate(60), async (request) => {
    const { childId, itemIds } = finishReviewSchema.parse(request.body ?? {})
    return ok(await finishReview(app.prisma, request.openid, childId, itemIds))
  })

  app.get('/content/poems', async (request) => {
    const { grade, term } = poemsQuerySchema.parse(request.query ?? {})
    return ok({ items: await listPoems(app.prisma, grade, term) })
  })
}
