import { AppError } from '../lib/errors.js'

export function ok(data) {
  return { data }
}

/**
 * 统一错误处理：AppError 按自带状态返回，Zod 归到 VALIDATION，其余 500
 */
export function errorHandlerPlugin(app) {
  app.setErrorHandler((err, request, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.status).send({ error: { code: err.code, message: err.message } })
    }

    if (err.validation) {
      return reply.status(400).send({ error: { code: 'VALIDATION', message: err.message } })
    }

    // Zod 校验失败：取第一条给用户看
    if (err.name === 'ZodError' && Array.isArray(err.issues)) {
      const first = err.issues[0]
      return reply
        .status(400)
        .send({ error: { code: 'VALIDATION', message: first?.message || '入参不对' } })
    }

    if (err.statusCode === 401) {
      return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: '请重新进入' } })
    }

    // 上传超限或不是表单
    if (err.code === 'FST_REQ_FILE_TOO_LARGE') {
      return reply.status(400).send({ error: { code: 'VALIDATION', message: '图片太大，最多 10MB' } })
    }
    if (err.code === 'FST_INVALID_MULTIPART_CONTENT_TYPE') {
      return reply.status(400).send({ error: { code: 'VALIDATION', message: '要用表单上传图片' } })
    }

    // Fastify 与插件自带的 4xx（限流、请求体过大、坏请求）按原状态返回，不要一律 500
    const status = Number(err.statusCode)
    if (status >= 400 && status < 500) {
      const map = {
        400: ['BAD_REQUEST', '请求不对，请再试一次'],
        413: ['PAYLOAD_TOO_LARGE', '内容太大，请换个小一点的'],
        429: ['RATE_LIMITED', '操作太频繁，请稍后再试'],
      }
      const [code, message] = map[status] || ['REQUEST_ERROR', '请求没成功，请再试一次']
      return reply.status(status).send({ error: { code, message } })
    }

    request.log.error({ err }, '未处理异常')
    return reply.status(500).send({ error: { code: 'INTERNAL', message: '服务出了点问题，请稍后再试' } })
  })

  app.setNotFoundHandler((request, reply) => {
    reply.status(404).send({ error: { code: 'NOT_FOUND', message: '接口不存在' } })
  })
}
