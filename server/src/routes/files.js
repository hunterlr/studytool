import fs from 'node:fs'
import { badRequest } from '../lib/errors.js'
import { ok } from '../lib/response.js'
import { userRate } from '../lib/rate.js'
import { idParamSchema } from '../schemas/index.js'
import { getFileForRead, saveUpload } from '../services/files.js'

export async function fileRoutes(app) {
  app.addHook('preHandler', app.authenticate)

  app.post('/files', userRate(60), async (request) => {
    if (!request.isMultipart()) throw badRequest('要用表单上传图片')
    const file = await request.file()
    if (!file) throw badRequest('没有收到文件')

    const saved = await saveUpload(app.prisma, request.openid, file)
    return ok(saved)
  })

  app.get('/files/:id', async (request, reply) => {
    const { id } = idParamSchema.parse(request.params)
    const { row, abs } = await getFileForRead(app.prisma, request.openid, id)
    reply.type(row.mime)
    return reply.send(fs.createReadStream(abs))
  })
}