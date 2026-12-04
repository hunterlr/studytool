import { buildApp } from './app.js'
import { config } from './config.js'

const app = await buildApp()
app.log.info(`启动中，环境 ${config.nodeEnv}，开发登录 ${config.allowDevLogin ? '开' : '关'}`)

const close = async (signal) => {
  app.log.info(`收到 ${signal}，正在关闭`)
  await app.close()
  process.exit(0)
}

process.on('SIGINT', () => close('SIGINT'))
process.on('SIGTERM', () => close('SIGTERM'))

await app.listen({ port: config.port, host: config.host })
