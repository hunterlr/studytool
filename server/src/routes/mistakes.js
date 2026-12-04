import { ok } from '../lib/response.js'
import { userRate } from '../lib/rate.js'
import {
  idParamSchema,
  mistakeInputSchema,
  mistakeListQuerySchema,
  redoSchema,
  tagInputSchema,
} from '../schemas/index.js'
import {
  getMistake,
  listMistakes,
  redoMistake,
  removeMistake,
  retryMistake,
  saveMistake,
} from '../services/mistakes.js'
import { listTags, saveTag } from '../services/reasonTags.js'

export async function mistakeRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.post('/mistakes', userRate(60), async (request) => {
    const input = mistakeInputSchema.parse(request.body ?? {})
    return ok({ mistake: await saveMistake(app.prisma, request.openid, input) })
  })

  app.get('/mistakes', async (request) => {
    const query = mistakeListQuerySchema.parse(request.query ?? {})
    return ok(await listMistakes(app.prisma, request.openid, query))
  })

  app.get('/mistakes/:id', async (request) => {
    const { id } = idParamSchema.parse(request.params)
    return ok({ mistake: await getMistake(app.prisma, request.openid, id) })
  })

  app.delete('/mistakes/:id', userRate(60), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    return ok(await removeMistake(app.prisma, request.openid, id))
  })

  app.post('/mistakes/:id/redo', userRate(120), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    const { correct } = redoSchema.parse(request.body ?? {})
    return ok({
      mistake: await redoMistake(app.prisma, request.openid, id, correct),
    })
  })

  app.post('/mistakes/:id/retry', userRate(120), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    return ok({ mistake: await retryMistake(app.prisma, request.openid, id) })
  })

  app.get('/reason-tags', async (request) => {
    return ok({ items: await listTags(app.prisma, request.openid) })
  })

  app.post('/reason-tags', userRate(60), async (request) => {
    const input = tagInputSchema.parse(request.body ?? {})
    return ok({ tag: await saveTag(app.prisma, request.openid, input) })
  })
}