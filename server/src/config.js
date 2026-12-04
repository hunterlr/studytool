import 'dotenv/config'

export const config = {
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || '',
  allowDevLogin: process.env.ALLOW_DEV_LOGIN === 'true',
  devOpenid: process.env.DEV_OPENID || 'dev-openid-001',
  wxAppId: process.env.WX_APPID || '',
  wxSecret: process.env.WX_SECRET || '',
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  // 反向代理后按 X-Forwarded-For 取客户端 IP；Caddy 需透传
  trustProxy:
    process.env.TRUST_PROXY === 'true'
      ? true
      : Number.isInteger(Number(process.env.TRUST_PROXY)) && process.env.TRUST_PROXY
        ? Number(process.env.TRUST_PROXY)
        : false,
}

if (!config.jwtSecret) {
  throw new Error('缺少 JWT_SECRET，检查 server/.env')
}

if (config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET 太短，至少 32 个字符')
}

// 生产环境不允许开发登录兜底，启动即退出
if (config.nodeEnv === 'production' && config.allowDevLogin) {
  console.error('生产环境检测到 ALLOW_DEV_LOGIN=true，已拒绝启动')
  process.exit(1)
}
