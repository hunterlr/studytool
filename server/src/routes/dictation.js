import { ok } from '../lib/response.js'
import { userRate } from '../lib/rate.js'
import {
  finishSchema,
  idParamSchema,
  masteredSchema,
  sessionsQuerySchema,
  wrongWordsQuerySchema,
} from '../schemas/index.js'
import {
  finishDictation,
  listSessions,
  listWrongWords,
  removeSession,
  removeWrongWord,
  setMastered,
} from '../services/dictation.js'

export async function dictationRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.post('/dictation/finish', userRate(60), async (request) => {
    const input = finishSchema.parse(request.body ?? {})
    const data = await finishDictation(app.prisma, request.openid, input)
    return ok(data)
  })

  app.get('/dictation/sessions', async (request) => {
    const query = sessionsQuerySchema.parse(request.query ?? {})
    return ok({ items: await listSessions(app.prisma, request.openid, query) })
  })

  app.delete('/dictation/sessions/:id', userRate(60), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    return ok(await removeSession(app.prisma, request.openid, id))
  })

  app.get('/dictation/wrong-words', async (request) => {
    const query = wrongWordsQuerySchema.parse(request.query ?? {})
    return ok({
      items: await listWrongWords(app.prisma, request.openid, {
        ...query,
        dueOnly: query.dueOnly === 1,
      }),
    })
  })

  app.post('/dictation/wrong-words/:id/mastered', userRate(120), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    const { mastered } = masteredSchema.parse(request.body ?? {})
    return ok(await setMastered(app.prisma, request.openid, id, mastered))
  })

  app.delete('/dictation/wrong-words/:id', userRate(60), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    return ok(await removeWrongWord(app.prisma, request.openid, id))
  })
}