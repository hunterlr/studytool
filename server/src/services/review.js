import { badRequest, childNotFound, notFound } from '../lib/errors.js'
import { toMs } from '../lib/time.js'
import { withSerializable } from '../lib/tx.js'
import { requireMember } from './family.js'
import { addDays, bjDate, bjMidnight, touchCheckin } from './checkins.js'

// 1 → 2 → 4 → 7 → 15 → 30 天，对应 step 1–6
const INTERVALS = [1, 2, 4, 7, 15, 30]

function endOfToday() {
  return new Date(bjMidnight(bjDate()).getTime() + 86400000 - 1)
}

function dayStartAfter(days) {
  return bjMidnight(addDays(bjDate(), days))
}

function nextSchedule(step, grade) {
  if (grade === 'again') {
    return { step: 0, dueAt: dayStartAfter(1), mastered: false }
  }
  if (grade === 'hard') {
    const days = step >= 1 ? INTERVALS[step - 1] : 1
    return { step, dueAt: dayStartAfter(days), mastered: false }
  }
  const nextStep = step + 1
  if (nextStep > 6) {
    return { step: 6, dueAt: null, mastered: true }
  }
  return { step: nextStep, dueAt: dayStartAfter(INTERVALS[nextStep - 1]), mastered: false }
}

async function assertChild(prisma, familyId, childId) {
  const child = await prisma.child.findFirst({
    where: { id: childId, familyId, deleted: false },
  })
  if (!child) throw childNotFound()
  return child
}

function itemDto(item) {
  return {
    itemId: item.id,
    step: item.step,
    dueAt: toMs(item.dueAt),
    mastered: item.mastered,
  }
}

export async function gradeReview(prisma, openid, input) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, input.childId)

  if (input.type === 'wrong') {
    const updated = await withSerializable(prisma, async (tx) => {
      const row = await tx.wrongWord.findFirst({
        where: { id: input.refId, familyId: member.familyId, childId: input.childId },
      })
      if (!row) throw notFound('错词不存在')

      const correct = input.grade === 'good'
      const streak = correct ? row.correctStreak + 1 : 0
      const mastered = correct && streak >= 2
      return tx.wrongWord.update({
        where: { id: row.id },
        data: {
          correctStreak: mastered ? 0 : streak,
          mastered,
          nextReviewAt: dayStartAfter(1),
        },
      })
    })
    return {
      itemId: updated.id,
      step: updated.correctStreak,
      dueAt: toMs(updated.nextReviewAt),
      mastered: updated.mastered,
    }
  }

  if (input.type === 'word') {
    const word = await prisma.word.findUnique({ where: { id: input.refId } })
    if (!word) throw badRequest('词条不存在')
  } else if (input.type === 'poem') {
    const poem = await prisma.poem.findUnique({ where: { id: input.refId } })
    if (!poem) throw badRequest('篇目不存在')
  } else {
    throw badRequest('type 只能是 word / poem / wrong')
  }

  const created = await withSerializable(prisma, async (tx) => {
    const existing = await tx.reviewItem.findUnique({
      where: {
        childId_itemType_refId: {
          childId: input.childId,
          itemType: input.type,
          refId: input.refId,
        },
      },
    })

    const plan = nextSchedule(existing?.step || 0, input.grade)
    const data = {
      step: plan.step,
      dueAt: plan.dueAt,
      mastered: plan.mastered,
      lastResult: input.grade,
    }

    // upsert 自带唯一键保护，并发首次评价不会撞出两条
    return tx.reviewItem.upsert({
      where: {
        childId_itemType_refId: {
          childId: input.childId,
          itemType: input.type,
          refId: input.refId,
        },
      },
      create: {
        familyId: member.familyId,
        childId: input.childId,
        itemType: input.type,
        refId: input.refId,
        ...data,
      },
      update: data,
    })
  })
  return itemDto(created)
}

export async function getReviewSummary(prisma, openid, childId) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  const end = endOfToday()
  const start = bjMidnight(bjDate())

  const [dueWords, dueWrong, reviewedToday, masteredWords] = await Promise.all([
    prisma.reviewItem.count({
      where: { familyId: member.familyId, childId, mastered: false, dueAt: { lte: end } },
    }),
    prisma.wrongWord.count({
      where: {
        familyId: member.familyId,
        childId,
        mastered: false,
        nextReviewAt: { lte: end },
      },
    }),
    prisma.reviewItem.count({
      where: { familyId: member.familyId, childId, updatedAt: { gte: start } },
    }),
    prisma.reviewItem.count({
      where: { familyId: member.familyId, childId, itemType: 'word', mastered: true },
    }),
  ])

  return { due: dueWords + dueWrong, reviewedToday, masteredWords }
}

export async function getReviewQueue(prisma, openid, childId, limit = 30) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  const end = endOfToday()
  const take = Math.min(Math.max(Number(limit) || 30, 1), 100)

  const [items, wrongs] = await Promise.all([
    prisma.reviewItem.findMany({
      where: { familyId: member.familyId, childId, mastered: false, dueAt: { lte: end } },
      orderBy: { dueAt: 'asc' },
      take,
    }),
    prisma.wrongWord.findMany({
      where: {
        familyId: member.familyId,
        childId,
        mastered: false,
        nextReviewAt: { lte: end },
      },
      orderBy: { nextReviewAt: 'asc' },
      take,
    }),
  ])

  const wordIds = [
    ...items.filter((i) => i.itemType === 'word').map((i) => i.refId),
    ...wrongs.map((w) => w.wordId),
  ]
  const poemIds = items.filter((i) => i.itemType === 'poem').map((i) => i.refId)

  const [words, poems] = await Promise.all([
    wordIds.length
      ? prisma.word.findMany({ where: { id: { in: wordIds } } })
      : Promise.resolve([]),
    poemIds.length
      ? prisma.poem.findMany({ where: { id: { in: poemIds } } })
      : Promise.resolve([]),
  ])

  const wordMap = new Map(words.map((w) => [w.id, w]))
  const poemMap = new Map(poems.map((p) => [p.id, p]))
  const typeOrder = { word: 0, poem: 1, wrong: 2 }

  const list = []

  for (const item of items) {
    if (item.itemType === 'word') {
      const word = wordMap.get(item.refId)
      if (!word) continue
      list.push({
        key: `word:${item.refId}`,
        type: 'word',
        refId: item.refId,
        itemId: item.id,
        step: item.step,
        dueAt: toMs(item.dueAt),
        word: {
          text: word.text,
          pinyin: word.pinyin,
          phonetic: word.phonetic,
          meaning: word.meaning,
          sentence: word.sentence,
          audioPath: word.audioPath,
          subject: word.subject,
        },
      })
    } else {
      const poem = poemMap.get(item.refId)
      if (!poem) continue
      list.push({
        key: `poem:${item.refId}`,
        type: 'poem',
        refId: item.refId,
        itemId: item.id,
        step: item.step,
        dueAt: toMs(item.dueAt),
        poem: {
          title: poem.title,
          author: poem.author,
          lines: poem.lines,
          keywords: poem.keywords,
        },
      })
    }
  }

  for (const row of wrongs) {
    const word = wordMap.get(row.wordId)
    list.push({
      key: `wrong:${row.id}`,
      type: 'wrong',
      refId: row.id,
      dueAt: toMs(row.nextReviewAt),
      wrong: {
        wordId: row.wordId,
        text: row.text,
        audioPath: word?.audioPath || '',
        meaning: word?.meaning || '',
        answers: word?.answers || [],
      },
    })
  }

  list.sort((a, b) => a.dueAt - b.dueAt || typeOrder[a.type] - typeOrder[b.type])
  return { items: list.slice(0, take) }
}

export async function finishReview(prisma, openid, childId, itemIds = []) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  // 本轮一个复习项都没做（比如点进来又退出）就不记打卡，避免重复计数
  const ids = [...new Set(itemIds)]
  if (!ids.length) {
    const row = await prisma.checkin.findUnique({
      where: { familyId_childId_date: { familyId: member.familyId, childId, date: bjDate() } },
    })
    return { recite: row?.recite || 0, counted: false }
  }

  const row = await touchCheckin(prisma, {
    familyId: member.familyId,
    childId,
    field: 'recite',
  })
  return { recite: row.recite, counted: true }
}

export async function listPoems(prisma, grade, term) {
  const rows = await prisma.poem.findMany({
    where: { grade, term },
    orderBy: { title: 'asc' },
  })
  return rows.map((p) => ({
    id: p.id,
    title: p.title,
    author: p.author,
    grade: p.grade,
    term: p.term,
    lines: p.lines,
    keywords: p.keywords,
  }))
}
