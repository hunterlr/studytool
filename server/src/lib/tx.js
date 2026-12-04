/**
 * 冲突重试用的事务：读-改-写的地方用 Serializable，撞了就重来。
 * Prisma 在写冲突时抛 P2034。
 */
export async function withSerializable(prisma, fn, attempts = 3) {
  let lastError
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await prisma.$transaction(fn, { isolationLevel: 'Serializable' })
    } catch (err) {
      lastError = err
      if (err.code !== 'P2034') throw err
    }
  }
  throw lastError
}