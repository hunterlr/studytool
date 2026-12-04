import { ok } from '../lib/response.js'
import { userRate } from '../lib/rate.js'
import {
  cardDetailQuerySchema,
  cardFavoriteBodySchema,
  cardFavoriteQuerySchema,
  cardsOverviewQuerySchema,
  cardsQuerySchema,
  cardsSearchQuerySchema,
  idParamSchema,
} from '../schemas/index.js'
import {
  addFavorite,
  getCard,
  getOverview,
  listCards,
  listFavorites,
  removeFavorite,
  searchCards,
} from '../services/cards.js'

export async function cardRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.get('/cards/overview', async (request) => {
    const query = cardsOverviewQuerySchema.parse(request.query ?? {})
    return ok(await getOverview(app.prisma, request.openid, query))
  })

  // 静态路径放在 :id 前面，避免被参数路由抢走
  app.get('/cards/search', async (request) => {
    const query = cardsSearchQuerySchema.parse(request.query ?? {})
    return ok(await searchCards(app.prisma, request.openid, query))
  })

  app.get('/cards/favorites', async (request) => {
    const query = cardFavoriteQuerySchema.parse(request.query ?? {})
    return ok(await listFavorites(app.prisma, request.openid, query.childId))
  })

  app.get('/cards', async (request) => {
    const query = cardsQuerySchema.parse(request.query ?? {})
    return ok(await listCards(app.prisma, request.openid, query))
  })

  app.get('/cards/:id', async (request) => {
    const { id } = idParamSchema.parse(request.params)
    const query = cardDetailQuerySchema.parse(request.query ?? {})
    return ok(await getCard(app.prisma, request.openid, id, query.childId))
  })

  app.post('/cards/:id/favorite', userRate(120), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    const { childId } = cardFavoriteBodySchema.parse(request.body ?? {})
    return ok(await addFavorite(app.prisma, request.openid, id, childId))
  })

  app.delete('/cards/:id/favorite', userRate(120), async (request) => {
    const { id } = idParamSchema.parse(request.params)
    const { childId } = cardFavoriteQuerySchema.parse(request.query ?? {})
    return ok(await removeFavorite(app.prisma, request.openid, id, childId))
  })
}