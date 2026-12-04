import { badRequest, childNotFound, editionNotFound } from '../lib/errors.js'
import { calcEnrollYear } from '../lib/time.js'
import { subjectAvailableForGrade, subjectByName } from '../config/subjects.js'
import { childDto, requireMember } from './family.js'

/**
 * 校验 textbooks：键是学科中文名，值必须是该学科下已存在的版本
 */
async function assertTextbooks(prisma, grade, textbooks) {
  const entries = Object.entries(textbooks || {})
  if (!entries.length) return {}

  const clean = {}
  for (const [name, editionId] of entries) {
    const subject = subjectByName(name)
    if (!subject) throw badRequest(`没有这门学科：${name}`)
    if (!subjectAvailableForGrade(subject.code, grade)) {
      throw badRequest(`${grade} 年级不用${name}`)
    }

    const edition = await prisma.edition.findUnique({ where: { id: editionId } })
    if (!edition || edition.subject !== subject.code) {
      const options = await prisma.edition.findMany({
        where: { subject: subject.code },
        select: { name: true },
      })
      const names = options.map((o) => o.name).join('、') || '（暂无）'
      throw editionNotFound(`${name}没有这个版本，可选：${names}`)
    }
    clean[name] = editionId
  }
  return clean
}

function sameStage(a, b) {
  return (a <= 6 && b <= 6) || (a >= 7 && b >= 7)
}

export async function saveChild(prisma, openid, input) {
  const member = await requireMember(prisma, openid)
  // 不传 textbooks 表示保持原样；传了才校验并整体替换
  const textbooks =
    input.textbooks === undefined ? undefined : await assertTextbooks(prisma, input.grade, input.textbooks)

  if (input.id) {
    const existing = await prisma.child.findFirst({
      where: { id: input.id, familyId: member.familyId, deleted: false },
    })
    if (!existing) throw childNotFound()

    const updated = await prisma.child.update({
      where: { id: existing.id },
      data: {
        nickname: input.nickname,
        grade: input.grade,
        term: input.term,
        ...(textbooks === undefined ? {} : { textbooks }),
        // 只有跨学段（小学升初中）才重算入学年份，同段内改年级不动
        enrollYear: sameStage(existing.grade, input.grade)
          ? existing.enrollYear
          : calcEnrollYear(input.grade),
      },
    })
    return childDto(updated)
  }

  const count = await prisma.child.count({ where: { familyId: member.familyId, deleted: false } })
  if (count >= 6) throw badRequest('一个家庭最多 6 个孩子')

  const created = await prisma.child.create({
    data: {
      familyId: member.familyId,
      nickname: input.nickname,
      grade: input.grade,
      term: input.term,
      enrollYear: calcEnrollYear(input.grade),
      textbooks: textbooks || {},
    },
  })
  return childDto(created)
}

export async function removeChild(prisma, openid, childId) {
  const member = await requireMember(prisma, openid)
  const existing = await prisma.child.findFirst({
    where: { id: childId, familyId: member.familyId, deleted: false },
  })
  if (!existing) throw childNotFound()

  await prisma.child.update({ where: { id: existing.id }, data: { deleted: true } })
  return { id: existing.id, deleted: true }
}
