import { familyRequired } from '../lib/errors.js'
import { farFuture, toMs } from '../lib/time.js'

// M0 5.5 的功能列表，P0–P1 全部 true
export const FEATURES = [
  'dictation_multi',
  'review',
  'ocr',
  'dictation_photo',
  'wordlist_import',
  'worksheet',
  'export',
  'capacity',
]

export function featuresDto() {
  return Object.fromEntries(FEATURES.map((f) => [f, true]))
}

export function childDto(child) {
  return {
    id: child.id,
    nickname: child.nickname,
    grade: child.grade,
    term: child.term,
    enrollYear: child.enrollYear,
    textbooks: child.textbooks || {},
    createdAt: toMs(child.createdAt),
  }
}

export function familyDto(member) {
  const family = member.family
  return {
    family: { id: family.id, name: family.name, createdAt: toMs(family.createdAt) },
    me: { memberId: member.id, role: member.role },
    children: family.children.map(childDto),
    entitlement: family.entitlement
      ? {
          plan: family.entitlement.plan,
          expireAt: toMs(family.entitlement.expireAt),
          features: featuresDto(),
        }
      : null,
  }
}

export function findMember(prisma, openid) {
  return prisma.member.findUnique({
    where: { openid },
    include: {
      family: {
        include: {
          children: { where: { deleted: false }, orderBy: { createdAt: 'asc' } },
          entitlement: true,
        },
      },
    },
  })
}

export async function requireMember(prisma, openid) {
  const member = await findMember(prisma, openid)
  if (!member) throw familyRequired()
  return member
}

/**
 * 首次建家庭，幂等：已有家庭直接返回现有数据
 */
export async function createFamily(prisma, openid, name) {
  const existing = await findMember(prisma, openid)
  if (existing) return familyDto(existing)

  try {
    await prisma.$transaction(async (tx) => {
      const family = await tx.family.create({ data: { name: name || null } })
      await tx.member.create({ data: { familyId: family.id, openid, role: 'parent' } })
      await tx.entitlement.create({
        data: {
          familyId: family.id,
          plan: 'default',
          startAt: new Date(),
          expireAt: farFuture(),
          source: 'signup',
        },
      })
    })
  } catch (err) {
    // 并发重复提交时命中 openid 唯一键，回读即可
    if (err.code !== 'P2002') throw err
  }

  return familyDto(await requireMember(prisma, openid))
}

export async function renameFamily(prisma, openid, name) {
  const member = await requireMember(prisma, openid)
  const family = await prisma.family.update({ where: { id: member.familyId }, data: { name } })
  return { family: { id: family.id, name: family.name, createdAt: toMs(family.createdAt) } }
}
