import { SUBJECTS, subjectName } from '../config/subjects.js'

export async function listEditions(prisma, subject) {
  const rows = await prisma.edition.findMany({
    where: subject ? { subject } : undefined,
    orderBy: [{ subject: 'asc' }, { name: 'asc' }],
  })
  return rows.map((e) => ({ id: e.id, subject: e.subject, name: e.name, publisher: e.publisher }))
}

/**
 * 某年级学期已导入内容的版本，按学科分组；没有内容的学科不返回
 */
export async function availableEditions(prisma, grade, term) {
  const rows = await prisma.textbook.findMany({
    where: { grade, term },
    include: { edition: true },
    orderBy: { editionId: 'asc' },
  })

  const groups = new Map()
  for (const row of rows) {
    const code = row.edition.subject
    if (!groups.has(code)) groups.set(code, new Map())
    const editions = groups.get(code)
    if (!editions.has(row.editionId)) {
      editions.set(row.editionId, {
        id: row.edition.id,
        name: row.edition.name,
        publisher: row.edition.publisher,
      })
    }
  }

  return SUBJECTS.filter((s) => groups.has(s.code)).map((s) => ({
    subject: s.code,
    subjectName: s.name,
    editions: [...groups.get(s.code).values()],
  }))
}

export async function listTextbooks(prisma, { subject, grade, term }) {
  const rows = await prisma.textbook.findMany({
    where: { subject, grade, term },
    include: { edition: true },
    orderBy: [{ revision: 'desc' }],
  })
  return rows.map((t) => ({
    id: t.id,
    subject: t.subject,
    grade: t.grade,
    term: t.term,
    revision: t.revision,
    title: t.title,
    edition: { id: t.edition.id, name: t.edition.name, publisher: t.edition.publisher },
  }))
}

export async function listUnits(prisma, textbookId) {
  const units = await prisma.unit.findMany({
    where: { textbookId },
    orderBy: [{ no: 'asc' }],
    include: { _count: { select: { lessons: true } } },
  })
  return units.map((u) => ({
    id: u.id,
    textbookId: u.textbookId,
    no: u.no,
    title: u.title,
    lessonCount: u._count.lessons,
  }))
}

export async function listLessons(prisma, { textbookId, unitId }) {
  const lessons = await prisma.lesson.findMany({
    where: { textbookId, ...(unitId ? { unitId } : {}) },
    orderBy: [{ unitId: 'asc' }, { no: 'asc' }],
  })
  return lessons.map((l) => ({
    id: l.id,
    unitId: l.unitId,
    textbookId: l.textbookId,
    no: l.no,
    title: l.title,
    wordCount: l.wordCount,
  }))
}

export async function listWords(prisma, { lessonId, page = 1, pageSize = 50 }) {
  const size = Math.min(Math.max(Number(pageSize) || 50, 1), 100)
  const current = Math.max(Number(page) || 1, 1)

  const [total, rows] = await Promise.all([
    prisma.word.count({ where: { lessonId } }),
    prisma.word.findMany({
      where: { lessonId },
      orderBy: [{ order: 'asc' }],
      skip: (current - 1) * size,
      take: size,
    }),
  ])

  return {
    items: rows.map((w) => ({
      id: w.id,
      lessonId: w.lessonId,
      order: w.order,
      text: w.text,
      pinyin: w.pinyin,
      phonetic: w.phonetic,
      meaning: w.meaning,
      sentence: w.sentence,
      hint: w.hint,
      audioPath: w.audioPath,
    })),
    page: current,
    pageSize: size,
    total,
  }
}

export { subjectName }
