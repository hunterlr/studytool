import { badRequest, childNotFound, notFound } from '../lib/errors.js'
import { BJ_OFFSET_MS, toMs } from '../lib/time.js'
import { requireMember } from './family.js'
import { touchCheckin } from './checkins.js'

/** 英语归一化：去首尾空格、转小写、合并连续空格 */
export function normalizeEn(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

/** 判一个词：提示优先，其次跳过，最后按学科比对 */
export function judgeWord(item, word) {
  if (item.skipped) return { result: 'skipped', wrongPositions: [] }
  if (item.hinted) return { result: 'hinted', wrongPositions: [] }

  const input = String(item.input ?? '')

  if (word.subject === 'en') {
    const accepted = [word.text, ...(Array.isArray(word.answers) ? word.answers : [])]
    const ok = accepted.some((a) => normalizeEn(a) === normalizeEn(input))
    return { result: ok ? 'correct' : 'wrong', wrongPositions: [] }
  }

  const target = String(word.text)
  const typed = input.trim()
  if (target === typed) return { result: 'correct', wrongPositions: [] }

  const positions = []
  const len = Math.max(target.length, typed.length)
  for (let i = 0; i < len; i += 1) {
    if (target[i] !== typed[i]) positions.push(i)
  }
  return { result: 'wrong', wrongPositions: positions }
}

/** 次日 0 点（北京时间） */
export function nextBeijingMidnight(now = new Date()) {
  const bj = new Date(now.getTime() + BJ_OFFSET_MS)
  const utcMidnight = Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate() + 1)
  return new Date(utcMidnight - BJ_OFFSET_MS)
}

/**
 * 听写结束：服务端重算对错、写 session、更新错词，一次事务
 */
export async function finishDictation(prisma, openid, input) {
  const member = await requireMember(prisma, openid)

  const child = await prisma.child.findFirst({
    where: { id: input.childId, familyId: member.familyId, deleted: false },
  })
  if (!child) throw childNotFound()

  const lessonIds = [...new Set(input.lessonIds)]
  const textbook = await prisma.textbook.findUnique({
    where: { id: input.textbookId },
    select: { subject: true },
  })
  if (!textbook) throw badRequest('课本不存在')
  if (textbook.subject !== input.subject) throw badRequest('学科和课本对不上')

  const lessons = await prisma.lesson.findMany({
    where: { id: { in: lessonIds }, textbookId: input.textbookId },
    select: { id: true },
  })
  if (lessons.length !== lessonIds.length) throw badRequest('课次不属于这本课本')

  if (new Set(input.items.map((i) => i.wordId)).size !== input.items.length) {
    throw badRequest('同一个词在一轮里出现了两次')
  }

  const wordIds = [...new Set(input.items.map((i) => i.wordId))]
  const words = await prisma.word.findMany({
    where: { id: { in: wordIds }, lessonId: { in: lessonIds } },
  })
  if (words.length !== wordIds.length) throw badRequest('有词条不属于本次课次')
  const wordMap = new Map(words.map((w) => [w.id, w]))

  let correct = 0
  let wrong = 0
  let hinted = 0
  const judged = []
  const wrongItems = []

  for (const item of input.items) {
    const word = wordMap.get(item.wordId)
    const { result, wrongPositions } = judgeWord(item, word)

    if (result === 'correct') correct += 1
    else if (result === 'hinted') hinted += 1
    else wrong += 1

    judged.push({ wordId: item.wordId, input: item.input ?? '', result, wrongPositions })
    if (result !== 'correct') {
      wrongItems.push({ wordId: item.wordId, text: word.text, input: item.input ?? '', result })
    }
  }

  const now = new Date()
  const reviewAt = nextBeijingMidnight(now)

  const sessionId = await prisma.$transaction(async (tx) => {
    const session = await tx.dictationSession.create({
      data: {
        familyId: member.familyId,
        childId: child.id,
        subject: input.subject,
        textbookId: input.textbookId,
        lessonIds,
        mode: input.mode,
        inputMode: input.inputMode || 'typing',
        total: judged.length,
        correct,
        wrong,
        hinted,
        items: judged,
      },
    })

    // 错词与提示词：累计错次、回到未掌握、次日再复习
    for (const entry of judged) {
      if (entry.result === 'correct') continue
      const word = wordMap.get(entry.wordId)
      await tx.wrongWord.upsert({
        where: { childId_wordId: { childId: child.id, wordId: entry.wordId } },
        create: {
          familyId: member.familyId,
          childId: child.id,
          wordId: entry.wordId,
          subject: word.subject,
          text: word.text,
          wrongCount: 1,
          correctStreak: 0,
          lastWrongAt: now,
          nextReviewAt: reviewAt,
          mastered: false,
        },
        update: {
          wrongCount: { increment: 1 },
          correctStreak: 0,
          lastWrongAt: now,
          nextReviewAt: reviewAt,
          mastered: false,
          subject: word.subject,
          text: word.text,
        },
      })
    }

    // 本轮做对的错词：连续两次对就标掌握
    for (const entry of judged) {
      if (entry.result !== 'correct') continue
      const existing = await tx.wrongWord.findUnique({
        where: { childId_wordId: { childId: child.id, wordId: entry.wordId } },
      })
      if (!existing) continue
      // 用 increment 交给数据库累加，避免并发听写互相覆盖 streak
      const bumped = await tx.wrongWord.update({
        where: { id: existing.id },
        data: { correctStreak: { increment: 1 } },
      })
      if (bumped.correctStreak >= 2) {
        await tx.wrongWord.update({
          where: { id: existing.id },
          data: { correctStreak: 0, mastered: true },
        })
      }
    }

    // 一次听写算一次打卡，和成绩一起提交
    await touchCheckin(tx, {
      familyId: member.familyId,
      childId: child.id,
      field: 'dictation',
    })

    return session.id
  })

  return {
    sessionId,
    total: judged.length,
    correct,
    wrong,
    hinted,
    wrongItems,
  }
}

export async function listSessions(prisma, openid, { childId, limit }) {
  const member = await requireMember(prisma, openid)
  const child = await prisma.child.findFirst({
    where: { id: childId, familyId: member.familyId, deleted: false },
  })
  if (!child) throw childNotFound()

  const rows = await prisma.dictationSession.findMany({
    where: { familyId: member.familyId, childId },
    orderBy: { finishedAt: 'desc' },
    take: Math.min(Math.max(Number(limit) || 3, 1), 20),
  })

  const textbookIds = [...new Set(rows.map((r) => r.textbookId))]
  const textbooks = await prisma.textbook.findMany({
    where: { id: { in: textbookIds } },
    select: { id: true, title: true },
  })
  const titleMap = new Map(textbooks.map((t) => [t.id, t.title]))

  return rows.map((r) => ({
    id: r.id,
    subject: r.subject,
    textbookTitle: titleMap.get(r.textbookId) || '',
    lessonCount: Array.isArray(r.lessonIds) ? r.lessonIds.length : 0,
    mode: r.mode,
    total: r.total,
    correct: r.correct,
    wrong: r.wrong,
    finishedAt: toMs(r.finishedAt),
  }))
}

export async function listWrongWords(prisma, openid, { childId, subject, dueOnly }) {
  const member = await requireMember(prisma, openid)
  const child = await prisma.child.findFirst({
    where: { id: childId, familyId: member.familyId, deleted: false },
  })
  if (!child) throw childNotFound()

  const rows = await prisma.wrongWord.findMany({
    where: {
      familyId: member.familyId,
      childId,
      ...(subject ? { subject } : {}),
      ...(dueOnly ? { mastered: false } : {}),
    },
    orderBy: [{ lastWrongAt: 'desc' }],
  })

  const words = await prisma.word.findMany({
    where: { id: { in: rows.map((r) => r.wordId) } },
    select: {
      id: true,
      lessonId: true,
      textbookId: true,
      pinyin: true,
      phonetic: true,
      meaning: true,
      audioPath: true,
      lesson: { select: { title: true } },
    },
  })
  const wordMap = new Map(words.map((w) => [w.id, w]))

  return rows.map((r) => {
    const word = wordMap.get(r.wordId)
    return {
      id: r.id,
      wordId: r.wordId,
      text: r.text,
      subject: r.subject,
      lessonId: word?.lessonId || '',
      textbookId: word?.textbookId || '',
      lessonTitle: word?.lesson?.title || '',
      pinyin: word?.pinyin || '',
      phonetic: word?.phonetic || '',
      meaning: word?.meaning || '',
      audioPath: word?.audioPath || '',
      wrongCount: r.wrongCount,
      lastWrongAt: toMs(r.lastWrongAt),
      nextReviewAt: toMs(r.nextReviewAt),
      mastered: r.mastered,
    }
  })
}

export async function setMastered(prisma, openid, id, mastered) {
  const member = await requireMember(prisma, openid)
  const row = await prisma.wrongWord.findFirst({ where: { id, familyId: member.familyId } })
  if (!row) throw notFound('错词不存在')

  const updated = await prisma.wrongWord.update({
    where: { id: row.id },
    data: { mastered, correctStreak: mastered ? 0 : row.correctStreak },
  })
  return { id: updated.id, mastered: updated.mastered }
}

/** 删除一次听写记录：只删记录本身，打卡和错词不动 */
export async function removeSession(prisma, openid, id) {
  const member = await requireMember(prisma, openid)
  const row = await prisma.dictationSession.findFirst({
    where: { id, familyId: member.familyId },
    select: { id: true },
  })
  if (!row) throw notFound('听写记录不存在')

  await prisma.dictationSession.delete({ where: { id: row.id } })
  return { id: row.id, deleted: true }
}

/** 删除错词：从错词本彻底移除，之后听写再错还会重新出现 */
export async function removeWrongWord(prisma, openid, id) {
  const member = await requireMember(prisma, openid)
  const row = await prisma.wrongWord.findFirst({
    where: { id, familyId: member.familyId },
    select: { id: true },
  })
  if (!row) throw notFound('错词不存在')

  await prisma.wrongWord.delete({ where: { id: row.id } })
  return { id: row.id, deleted: true }
}
