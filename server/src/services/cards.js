import { childNotFound, notFound } from '../lib/errors.js'
import { requireMember } from './family.js'

// 展示顺序固定：语文、数学、英语
const SUBJECTS = [
  { code: 'zh', name: '语文' },
  { code: 'ma', name: '数学' },
  { code: 'en', name: '英语' },
]

const BRIEF = {
  id: true,
  title: true,
  summary: true,
  category: true,
  unit: true,
  subject: true,
  grade: true,
  term: true,
  order: true,
}

function brief(card) {
  return {
    id: card.id,
    title: card.title,
    summary: card.summary,
    category: card.category,
    unit: card.unit,
    subject: card.subject,
    grade: card.grade,
    term: card.term,
  }
}

async function assertChild(prisma, familyId, childId) {
  const child = await prisma.child.findFirst({
    where: { id: childId, familyId, deleted: false },
  })
  if (!child) throw childNotFound()
  return child
}

export async function getOverview(prisma, openid, query) {
  const member = await requireMember(prisma, openid)

  const counts = await prisma.card.groupBy({
    by: ['subject'],
    where: { grade: query.grade, term: query.term },
    _count: { _all: true },
  })
  const bySubject = new Map(counts.map((row) => [row.subject, row._count._all]))

  let favorites = 0
  if (query.childId) {
    await assertChild(prisma, member.familyId, query.childId)
    favorites = await prisma.cardFavorite.count({ where: { childId: query.childId } })
  }

  return {
    subjects: SUBJECTS.map((s) => ({ ...s, count: bySubject.get(s.code) ?? 0 })),
    favorites,
  }
}

export async function listCards(prisma, openid, query) {
  await requireMember(prisma, openid)

  const where = { subject: query.subject, grade: query.grade, term: query.term }
  if (query.group) where.unit = query.group

  const rows = await prisma.card.findMany({
    where,
    select: BRIEF,
    orderBy: [{ order: 'asc' }, { title: 'asc' }],
  })

  // 分组顺序：组内最小 order → 卡数多的先 → 组名
  const groups = []
  for (const row of rows) {
    let group = groups.find((g) => g.unit === row.unit)
    if (!group) {
      group = { unit: row.unit, count: 0, minOrder: row.order, items: [] }
      groups.push(group)
    }
    group.count += 1
    group.minOrder = Math.min(group.minOrder, row.order)
    group.items.push(row)
  }
  groups.sort(
    (a, b) => a.minOrder - b.minOrder || b.count - a.count || a.unit.localeCompare(b.unit),
  )

  return {
    items: groups.flatMap((g) => g.items.map(brief)),
    groups: groups.map((g) => ({ unit: g.unit, count: g.count })),
  }
}

export async function getCard(prisma, openid, id, childId) {
  const member = await requireMember(prisma, openid)

  const card = await prisma.card.findUnique({ where: { id } })
  if (!card) throw notFound('卡片不存在')

  const related = await prisma.card.findMany({
    where: {
      subject: card.subject,
      grade: card.grade,
      term: card.term,
      unit: card.unit,
      id: { not: card.id },
    },
    select: BRIEF,
    orderBy: [{ order: 'asc' }, { title: 'asc' }],
    take: 5,
  })

  let favorited = false
  if (childId) {
    await assertChild(prisma, member.familyId, childId)
    favorited = Boolean(
      await prisma.cardFavorite.findFirst({ where: { childId, cardId: card.id } }),
    )
  }

  return {
    ...brief(card),
    keywords: card.keywords,
    body: card.body,
    related: related.map(brief),
    favorited,
  }
}

function like(q) {
  return `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`
}

export async function searchCards(prisma, openid, query) {
  await requireMember(prisma, openid)

  const q = query.q.trim()
  if (!q) return { groups: [] }

  const pattern = like(q)
  const rows = await prisma.$queryRaw`
    SELECT id FROM st_cards
    WHERE title LIKE ${pattern}
       OR summary LIKE ${pattern}
       OR CAST(keywords AS CHAR) LIKE ${pattern}
    ORDER BY subject, grade, \`order\`, title
    LIMIT ${query.limit}
  `
  const ids = rows.map((r) => r.id)
  if (!ids.length) return { groups: [] }

  const cards = await prisma.card.findMany({ where: { id: { in: ids } }, select: BRIEF })
  const order = new Map(ids.map((id, i) => [id, i]))
  cards.sort((a, b) => order.get(a.id) - order.get(b.id))

  const groups = []
  for (const card of cards) {
    const name = SUBJECTS.find((s) => s.code === card.subject)?.name ?? card.subject
    let group = groups.find((g) => g.subject === card.subject)
    if (!group) {
      group = { subject: card.subject, name, items: [] }
      groups.push(group)
    }
    group.items.push(brief(card))
  }

  return { groups }
}

export async function addFavorite(prisma, openid, cardId, childId) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  const card = await prisma.card.findUnique({ where: { id: cardId } })
  if (!card) throw notFound('卡片不存在')

  await prisma.cardFavorite.upsert({
    where: { childId_cardId: { childId, cardId } },
    create: { familyId: member.familyId, childId, cardId },
    update: {},
  })
  return { favorited: true }
}

export async function removeFavorite(prisma, openid, cardId, childId) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  await prisma.cardFavorite.deleteMany({ where: { childId, cardId } })
  return { favorited: false }
}

export async function listFavorites(prisma, openid, childId) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  const rows = await prisma.cardFavorite.findMany({
    where: { childId },
    orderBy: { createdAt: 'desc' },
  })
  if (!rows.length) return { items: [] }

  const cards = await prisma.card.findMany({
    where: { id: { in: rows.map((r) => r.cardId) } },
    select: BRIEF,
  })
  const byId = new Map(cards.map((c) => [c.id, c]))

  return {
    items: rows
      .map((row) => {
        const card = byId.get(row.cardId)
        return card ? { ...brief(card), favoritedAt: row.createdAt } : null
      })
      .filter(Boolean),
  }
}