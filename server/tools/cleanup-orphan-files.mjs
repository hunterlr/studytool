// 清理没人引用的错题图片：上传后放弃录入、编辑换图留下的孤儿。
// 用法：node tools/cleanup-orphan-files.mjs [保留小时数，默认 24]
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { cleanupOrphanFiles } from '../src/services/files.js'

const prisma = new PrismaClient()

const hours = Math.max(Number(process.argv[2]) || 24, 1)

try {
  const result = await cleanupOrphanFiles(prisma, { olderThanMs: hours * 60 * 60 * 1000 })
  console.log(`检查 ${result.scanned} 个超过 ${hours} 小时的文件，清掉 ${result.removed} 个`)
} catch (err) {
  console.error('清理失败：', err)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}