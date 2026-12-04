import { ok } from '../lib/response.js'
import { familyInputSchema } from '../schemas/index.js'
import {
  createFamily,
  familyDto,
  featuresDto,
  findMember,
  renameFamily,
  requireMember,
} from '../services/family.js'

export async function familyRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.get('/family', async (request) => {
    const member = await findMember(app.prisma, request.openid)
    return ok(member ? familyDto(member) : null)
  })

  app.post('/family', async (request) => {
    const body = familyInputSchema.parse(request.body ?? {})
    const data = await createFamily(app.prisma, request.openid, body.name)
    return ok(data)
  })

  app.patch('/family', async (request) => {
    const body = familyInputSchema.parse(request.body ?? {})
    const data = await renameFamily(app.prisma, request.openid, body.name ?? null)
    return ok(data)
  })

  app.get('/entitlement', async (request) => {
    const member = await requireMember(app.prisma, request.openid)
    const ent = member.family.entitlement
    return ok({
      plan: ent?.plan ?? 'default',
      expireAt: ent ? ent.expireAt.getTime() : null,
      features: featuresDto(),
    })
  })
}
