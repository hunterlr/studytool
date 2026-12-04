import { ok } from '../lib/response.js'
import { userRate } from '../lib/rate.js'
import { childInputSchema, idParamSchema } from '../schemas/index.js'
import { removeChild, saveChild } from '../services/children.js'

export async function childrenRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.post('/children', userRate(30), async (request) => {
    const input = childInputSchema.parse(request.body ?? {})
    const child = await saveChild(app.prisma, request.openid, input)
    return ok({ child })
  })

  app.delete('/children/:id', userRate(30), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    const data = await removeChild(app.prisma, request.openid, id)
    return ok(data)
  })
}