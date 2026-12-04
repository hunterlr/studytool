import { badRequest, childNotFound, notFound } from '../lib/errors.js'
import { toMs } from '../lib/time.js'
import { withSerializable } from '../lib/tx.js'
import { requireMember } from './family.js'
import { assertTagExists } from './reasonTags.js'
import { removeFilesIfUnreferenced } from './files.js'
import { addDays, bjDate, bjMidnight, touchCheckin } from './checkins.js'

export const DEFAULT_PAGE_SIZE = 50
export const MAX_PAGE_SIZE = 200

/** 搜索词里的 LIKE 通配符要转义，和 cards 的搜索口径保持一致 */
function likePattern(value) {
  return `%${String(value || '').replace(/[\\%_]/g, (m) => `\\${m}`)}%`
}

async function searchIds(prisma, familyId, childId, keyword) {
  if (!keyword) return null
  const rows = await prisma.$queryRaw`
    SELECT id FROM st_mistakes
    WHERE family_id = ${familyId}
      AND child_id = ${childId}
      AND deleted = 0
      AND stem LIKE ${likePattern(keyword)}
  `
  return rows.map((r) => r.id)
}

function listDto(row) {
  return {
    id: row.id,
    childId: row.childId,
    subject: row.subject,
    stem: row.stem || '',
    images: row.images || [],
    reasonTag: row.reasonTag,
    status: row.status,
    dueAt: toMs(row.dueAt),
    createdAt: toMs(row.createdAt),
  }
}

function detailDto(row) {
  return {
    ...listDto(row),
    myAnswer: row.myAnswer || '',
    correctAnswer: row.correctAnswer || '',
    hint: row.hint || '',
    hintSource: row.hintSource || '',
    redoStreak: row.redoStreak,
    redoLog: row.redoLog || [],
    updatedAt: toMs(row.updatedAt),
  }
}

async function assertChild(prisma, familyId, childId) {
  const child = await prisma.child.findFirst({
    where: { id: childId, familyId, deleted: false },
  })
  if (!child) throw childNotFound()
  return child
}

async function assertImages(prisma, familyId, ids) {
  const list = Array.isArray(ids) ? ids : []
  if (list.length > 3) throw badRequest('最多 3 张图')
  if (!list.length) return []

  const rows = await prisma.mistakeFile.findMany({
    where: { id: { in: list }, familyId, kind: 'mistake' },
    select: { id: true },
  })
  if (rows.length !== list.length) throw badRequest('有图片不存在')
  return list
}

export async function saveMistake(prisma, openid, input) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, input.childId)
  const images = await assertImages(prisma, member.familyId, input.images)
  await assertTagExists(prisma, member.familyId, input.reasonTag)

  const base = {
    subject: input.subject,
    images,
    stem: input.stem || null,
    myAnswer: input.myAnswer || null,
    correctAnswer: input.correctAnswer || null,
    reasonTag: input.reasonTag,
    hint: input.hint || null,
    hintSource: input.hint ? 'parent' : null,
  }

  if (input.id) {
    const row = await prisma.mistake.findFirst({
      where: { id: input.id, familyId: member.familyId, deleted: false },
    })
    if (!row) throw notFound('错题不存在')

    const oldImages = Array.isArray(row.images) ? row.images : []
    const updated = await prisma.mistake.update({
      where: { id: row.id },
      data: base,
    })
    // 编辑时去掉的图，确认没有别的错题引用后再删
    await removeFilesIfUnreferenced(
      prisma,
      member.familyId,
      oldImages.filter((id) => !images.includes(id)),
    )
    return detailDto(updated)
  }

  const created = await prisma.mistake.create({
    data: {
      ...base,
      familyId: member.familyId,
      childId: input.childId,
      status: 'todo',
      redoStreak: 0,
      dueAt: new Date(),
      redoLog: [],
    },
  })
  return detailDto(created)
}

export async function listMistakes(prisma, openid, query) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, query.childId)

  const keyword = String(query.q || '').trim()
  const page = Math.max(Number(query.page) || 1, 1)
  const pageSize = Math.min(Math.max(Number(query.pageSize) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE)
  const matchedIds = await searchIds(prisma, member.familyId, query.childId, keyword)

  const where = {
    familyId: member.familyId,
    childId: query.childId,
    deleted: false,
    ...(query.subject ? { subject: query.subject } : {}),
    ...(query.reasonTag ? { reasonTag: query.reasonTag } : {}),
    ...(matchedIds ? { id: { in: matchedIds } } : {}),
    ...(query.status === 'mastered'
      ? { status: 'mastered' }
      : query.status === 'todo'
        ? { status: 'todo' }
        : {}),
  }

  const [rows, matched, total, due, mastered] = await Promise.all([
    prisma.mistake.findMany({
      where,
      orderBy:
        query.status === 'mastered'
          ? [{ updatedAt: 'desc' }]
          : [{ dueAt: 'asc' }, { createdAt: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.mistake.count({ where }),
    prisma.mistake.count({ where: { familyId: member.familyId, childId: query.childId, deleted: false } }),
    prisma.mistake.count({
      where: {
        familyId: member.familyId,
        childId: query.childId,
        deleted: false,
        status: 'todo',
        dueAt: { lte: new Date() },
      },
    }),
    prisma.mistake.count({
      where: {
        familyId: member.familyId,
        childId: query.childId,
        deleted: false,
        status: 'mastered',
      },
    }),
  ])

  return {
    items: rows.map(listDto),
    meta: {
      total,
      due,
      mastered,
      matched,
      page,
      pageSize,
      truncated: page * pageSize < matched,
    },
  }
}

export async function getMistake(prisma, openid, id) {
  const member = await requireMember(prisma, openid)
  const row = await prisma.mistake.findFirst({
    where: { id, familyId: member.familyId, deleted: false },
  })
  if (!row) throw notFound('错题不存在')
  return detailDto(row)
}

export async function removeMistake(prisma, openid, id) {
  const member = await requireMember(prisma, openid)
  const row = await prisma.mistake.findFirst({
    where: { id, familyId: member.familyId, deleted: false },
  })
  if (!row) throw notFound('错题不存在')

  const images = Array.isArray(row.images) ? row.images : []
  // 按 80 §0 软删记录；图片引用先摘掉，再只清没有被别的题引用的文件
  await prisma.mistake.update({
    where: { id: row.id },
    data: { deleted: true, images: [] },
  })
  await removeFilesIfUnreferenced(prisma, member.familyId, images)
  return { id: row.id, deleted: true }
}

export async function redoMistake(prisma, openid, id, correct) {
  const member = await requireMember(prisma, openid)

  const updated = await withSerializable(prisma, async (tx) => {
    const row = await tx.mistake.findFirst({
      where: { id, familyId: member.familyId, deleted: false },
    })
    if (!row) throw notFound('错题不存在')
    if (row.status === 'mastered') {
      throw badRequest('这道题已经掌握了，点「再练」可以重新练')
    }

    const now = new Date()
    const log = [...(row.redoLog || []), { at: now.getTime(), correct }]

    let status = 'todo'
    let streak = row.redoStreak
    let dueAt

    if (correct) {
      streak += 1
      if (streak >= 2) {
        status = 'mastered'
        streak = 0
        dueAt = null
      } else {
        dueAt = bjMidnight(addDays(bjDate(now), 7))
      }
    } else {
      streak = 0
      dueAt = bjMidnight(addDays(bjDate(now), 3))
    }

    const next = await tx.mistake.update({
      where: { id: row.id },
      data: { status, redoStreak: streak, dueAt, redoLog: log },
    })

    // 重做一次错题也算当天打卡（和状态写入同一个事务）
    await touchCheckin(tx, {
      familyId: member.familyId,
      childId: row.childId,
      field: 'mistakeRedo',
    })

    return next
  })

  return detailDto(updated)
}

export async function retryMistake(prisma, openid, id) {
  const member = await requireMember(prisma, openid)
  const row = await prisma.mistake.findFirst({
    where: { id, familyId: member.familyId, deleted: false },
  })
  if (!row) throw notFound('错题不存在')

  const updated = await prisma.mistake.update({
    where: { id: row.id },
    data: { status: 'todo', redoStreak: 0, dueAt: new Date() },
  })
  return detailDto(updated)
}
