import { badRequest } from '../lib/errors.js'
import { requireMember } from './family.js'

export const DEFAULT_REASON_TAGS = [
  '概念不清',
  '计算失误',
  '审题偏差',
  '方法不会',
  '粗心漏步',
  '其他',
]

/** 每个家庭第一次用到标签时建六个默认值 */
export async function ensureDefaultTags(prisma, familyId) {
  const count = await prisma.reasonTag.count({ where: { familyId } })
  if (count > 0) return

  try {
    await prisma.reasonTag.createMany({
      data: DEFAULT_REASON_TAGS.map((name, index) => ({ familyId, name, order: index })),
    })
  } catch (err) {
    // 并发首次访问时可能撞唯一键，忽略即可
    if (err.code !== 'P2002') throw err
  }
}

export async function listTags(prisma, openid) {
  const member = await requireMember(prisma, openid)
  await ensureDefaultTags(prisma, member.familyId)

  const rows = await prisma.reasonTag.findMany({
    where: { familyId: member.familyId, deleted: false },
    orderBy: [{ order: 'asc' }, { name: 'asc' }],
  })
  return rows.map((r) => ({ id: r.id, name: r.name, order: r.order }))
}

export async function saveTag(prisma, openid, { id, name }) {
  const member = await requireMember(prisma, openid)
  await ensureDefaultTags(prisma, member.familyId)

  const clean = String(name || '').trim()
  if (!clean) throw badRequest('标签名不能为空')

  try {
    // 先查重，避免并发外的普通重名走到数据库唯一键报错
    const duplicate = await prisma.reasonTag.findFirst({
      where: {
        familyId: member.familyId,
        name: clean,
        ...(id ? { id: { not: id } } : {}),
      },
      select: { id: true },
    })
    if (duplicate) throw badRequest('已经有这个标签了')

    if (id) {
      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.reasonTag.findFirst({
          where: { id, familyId: member.familyId },
        })
        if (!row) throw badRequest('标签不存在')

        const next = await tx.reasonTag.update({
          where: { id: row.id },
          data: { name: clean },
        })

        // 错题存的是标签名，改名要把旧题一起改，否则编辑旧题会报「标签不存在」
        if (row.name !== clean) {
          await tx.mistake.updateMany({
            where: { familyId: member.familyId, reasonTag: row.name },
            data: { reasonTag: clean },
          })
        }
        return next
      })
      return { id: updated.id, name: updated.name, order: updated.order }
    }

    const count = await prisma.reasonTag.count({
      where: { familyId: member.familyId, deleted: false },
    })
    const created = await prisma.reasonTag.create({
      data: { familyId: member.familyId, name: clean, order: count },
    })
    return { id: created.id, name: created.name, order: created.order }
  } catch (err) {
    if (err.code === 'P2002') throw badRequest('已经有这个标签了')
    throw err
  }
}

/** 错题保存时校验：错因必须是本家庭现有标签 */
export async function assertTagExists(prisma, familyId, name) {
  await ensureDefaultTags(prisma, familyId)
  const tag = await prisma.reasonTag.findFirst({
    where: { familyId, name, deleted: false },
  })
  if (!tag) throw badRequest('这个错因标签不存在')
  return tag
}
