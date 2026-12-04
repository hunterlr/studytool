import { ok } from '../lib/response.js'
import {
  availableQuerySchema,
  editionsQuerySchema,
  lessonsQuerySchema,
  textbookQuerySchema,
  unitsQuerySchema,
  wordsQuerySchema,
} from '../schemas/index.js'
import {
  availableEditions,
  listEditions,
  listLessons,
  listTextbooks,
  listUnits,
  listWords,
} from '../services/content.js'

export async function contentRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.get('/content/editions', async (request) => {
    const { subject } = editionsQuerySchema.parse(request.query ?? {})
    return ok({ items: await listEditions(app.prisma, subject) })
  })

  app.get('/content/available-editions', async (request) => {
    const { grade, term } = availableQuerySchema.parse(request.query ?? {})
    return ok({ items: await availableEditions(app.prisma, grade, term) })
  })

  app.get('/content/textbooks', async (request) => {
    const query = textbookQuerySchema.parse(request.query ?? {})
    return ok({ items: await listTextbooks(app.prisma, query) })
  })

  app.get('/content/units', async (request) => {
    const { textbookId } = unitsQuerySchema.parse(request.query ?? {})
    return ok({ items: await listUnits(app.prisma, textbookId) })
  })

  app.get('/content/lessons', async (request) => {
    const query = lessonsQuerySchema.parse(request.query ?? {})
    return ok({ items: await listLessons(app.prisma, query) })
  })

  app.get('/content/words', async (request) => {
    const query = wordsQuerySchema.parse(request.query ?? {})
    return ok(await listWords(app.prisma, query))
  })
}
