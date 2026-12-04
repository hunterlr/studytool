#!/usr/bin/env node
// 一键体检：Node 版本、.env、数据库连接、迁移是否落后、表与内容数量、API 是否在跑。
// 只读，不改任何数据。用法：node server/tools/doctor.mjs
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const serverDir = path.resolve(__dirname, '..')
const rootDir = path.resolve(serverDir, '..')
const require = createRequire(path.join(serverDir, 'package.json'))

let fail = 0
let warnCount = 0
const ok = (m) => console.log('  [OK]   ' + m)
const warn = (m) => { warnCount++; console.log('  [WARN] ' + m) }
const err = (m) => { fail++; console.log('  [FAIL] ' + m) }
const head = (m) => console.log('\n' + m)

// 1. Node
head('1. 运行环境')
const major = Number(process.versions.node.split('.')[0])
if (major >= 20) ok(`Node ${process.versions.node}`)
else err(`Node ${process.versions.node}，需要 >= 20`)
if (major > 22) warn('Node 高于 Prisma 官方支持线（18/20/22），migrate 报引擎错时换 20 LTS')

// 2. .env
head('2. 环境变量')
const envPath = path.join(serverDir, '.env')
if (fs.existsSync(envPath)) {
  ok('server/.env 存在')
  const raw = fs.readFileSync(envPath, 'utf8')
  const keys = ['DATABASE_URL', 'JWT_SECRET', 'PORT', 'ALLOW_DEV_LOGIN', 'UPLOAD_DIR']
  for (const k of keys) {
    if (new RegExp(`^${k}=`, 'm').test(raw)) ok(`${k} 已配置`)
    else if (k === 'UPLOAD_DIR') warn(`${k} 未配置，默认 ./uploads`)
    else err(`${k} 缺失`)
  }
  if (/^JWT_SECRET=.{0,31}$/m.test(raw)) warn('JWT_SECRET 短于 32 字节')
} else {
  err('server/.env 不存在，先 copy .env.example .env')
}

// 3. 数据库
head('3. 数据库')
require('dotenv').config({ path: envPath })
if (!process.env.DATABASE_URL) {
  err('DATABASE_URL 为空，跳过数据库检查')
} else {
  const shown = process.env.DATABASE_URL.replace(/:\/\/([^:]+):[^@]*@/, '://$1:***@')
  ok('连接串 ' + shown)
  const { PrismaClient } = require('@prisma/client')
  const prisma = new PrismaClient()
  try {
    await prisma.$queryRawUnsafe('SELECT 1')
    ok('连接成功')

    // 4. 迁移
    head('4. 迁移')
    const local = fs.readdirSync(path.join(serverDir, 'prisma', 'migrations'))
      .filter((n) => fs.statSync(path.join(serverDir, 'prisma', 'migrations', n)).isDirectory())
    const appliedRows = await prisma.$queryRawUnsafe(
      'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name'
    )
    const applied = new Set(appliedRows.map((r) => r.migration_name))
    const pending = local.filter((n) => !applied.has(n))
    ok(`本地 ${local.length} 个迁移，已应用 ${applied.size} 个`)
    if (pending.length) err('未应用：' + pending.join(', ') + '（跑 migrate deploy）')

    // 5. 表与内容
    head('5. 表与内容')
    const [{ c: tableCount }] = await prisma.$queryRawUnsafe(
      "SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name REGEXP '^st_'"
    )
    ok(`业务表 ${Number(tableCount)} 张`)
    const [editions, books, words, poems, cards] = await Promise.all([
      prisma.edition.count(),
      prisma.textbook.count(),
      prisma.word.count(),
      prisma.poem.count(),
      prisma.card.count(),
    ])
    ok(`版本 ${editions} · 课本 ${books} · 词条 ${words} · 古诗文 ${poems} · 速查卡 ${cards}`)
    if (!books || !words) warn('没有可听写的内容，先导入词表')
    if (!cards) warn('速查卡为空')
  } catch (e) {
    const lines = String(e.message || e).split('\n').map((s) => s.trim()).filter(Boolean)
    const detail = lines.filter((l) => !/^Invalid `prisma\./.test(l)).slice(-2).join(' / ')
    err('数据库检查失败：' + (detail || e.code || '未知错误'))
  } finally {
    await prisma.$disconnect()
  }
}

// 6. API
head('6. API')
try {
  const res = await fetch('http://127.0.0.1:3000/api/v1/healthz', { signal: AbortSignal.timeout(1500) })
  const body = await res.json()
  const payload = body.data ?? body
  if (res.ok && payload.status === 'ok') ok(`在线，db=${payload.db}`)
  else err(`响应异常：${JSON.stringify(body)}`)
} catch {
  warn('未在 127.0.0.1:3000 监听到 API（没起服务时正常）')
}

// 7. 客户端产物
head('7. 客户端')
const dist = path.resolve(rootDir, 'app', 'dist', 'build', 'mp-weixin')
if (fs.existsSync(path.join(dist, 'app.json'))) {
  const appJson = JSON.parse(fs.readFileSync(path.join(dist, 'app.json'), 'utf8'))
  ok(`构建产物存在，页面 ${appJson.pages.length} 个，tabBar ${appJson.tabBar.list.length} 项`)
} else {
  warn('没有构建产物，先 build -p mp-weixin')
}

console.log('\n' + '-'.repeat(46))
if (fail) console.log(`结论：${fail} 项失败，${warnCount} 项警告`)
else console.log(`结论：通过${warnCount ? `，${warnCount} 项警告` : ''}`)
process.exit(fail ? 1 : 0)