import { badRequest, childNotFound } from '../lib/errors.js'
import { BJ_OFFSET_MS, toMs } from '../lib/time.js'
import { requireMember } from './family.js'

export function bjDate(at = new Date()) {
  const bj = new Date(at.getTime() + BJ_OFFSET_MS)
  const y = bj.getUTCFullYear()
  const m = String(bj.getUTCMonth() + 1).padStart(2, '0')
  const d = String(bj.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number)
  const t = Date.UTC(y, m - 1, d) + n * 86400000
  const dt = new Date(t)
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${dt.getUTCFullYear()}-${mm}-${dd}`
}

/** 周一为一周开始 */
export function weekStart(date) {
  const [y, m, d] = date.split('-').map(Number)
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
  return addDays(date, -dow)
}

/** 北京时间某天 0 点对应的 UTC 时刻 */
export function bjMidnight(date) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d) - BJ_OFFSET_MS)
}

function hasActivity(row) {
  return row && (row.dictation > 0 || row.recite > 0 || row.mistakeRedo > 0)
}

async function assertChild(prisma, familyId, childId) {
  const child = await prisma.child.findFirst({
    where: { id: childId, familyId, deleted: false },
  })
  if (!child) throw childNotFound()
  return child
}

/** 活动写入时累加当天计数 */
export function touchCheckin(prisma, { familyId, childId, field, at = new Date() }) {
  const date = bjDate(at)
  return prisma.checkin.upsert({
    where: { familyId_childId_date: { familyId, childId, date } },
    create: { familyId, childId, date, [field]: 1 },
    update: { [field]: { increment: 1 } },
  })
}

function computeStreak(rows, today) {
  const set = new Set(rows.filter(hasActivity).map((r) => r.date))
  let start = set.has(today) ? today : addDays(today, -1)
  let streak = 0
  let cursor = start
  while (set.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return { streak, todayDone: set.has(today) }
}

function computeLongest(rows) {
  const dates = rows.filter(hasActivity).map((r) => r.date).sort()
  let longest = 0
  let run = 0
  let prev = ''
  for (const date of dates) {
    run = prev && addDays(prev, 1) === date ? run + 1 : 1
    if (run > longest) longest = run
    prev = date
  }
  return longest
}

export async function getCheckinSummary(prisma, openid, childId) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  const rows = await prisma.checkin.findMany({
    where: { familyId: member.familyId, childId },
  })
  const today = bjDate()
  const map = new Map(rows.map((r) => [r.date, r]))
  const { streak, todayDone } = computeStreak(rows, today)

  const days = []
  for (let i = 6; i >= 0; i -= 1) {
    const date = addDays(today, -i)
    const row = map.get(date)
    days.push({
      date,
      dictation: row?.dictation || 0,
      recite: row?.recite || 0,
      mistakeRedo: row?.mistakeRedo || 0,
      checked: hasActivity(row),
    })
  }

  return { today, todayDone, streak, longest: computeLongest(rows), days }
}

export async function getMonthCheckins(prisma, openid, childId, month) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  if (!/^\d{4}-\d{2}$/.test(month)) throw badRequest('month 要写成 YYYY-MM')

  const [y, m] = month.split('-').map(Number)
  const start = `${month}-01`
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  const realEnd = addDays(nextMonth, -1)

  const rows = await prisma.checkin.findMany({
    where: {
      familyId: member.familyId,
      childId,
      date: { gte: start, lte: realEnd },
    },
    orderBy: { date: 'asc' },
  })

  const all = await prisma.checkin.findMany({ where: { familyId: member.familyId, childId } })

  return {
    month,
    longest: computeLongest(all),
    today: bjDate(),
    days: rows.map((r) => ({
      date: r.date,
      dictation: r.dictation,
      recite: r.recite,
      mistakeRedo: r.mistakeRedo,
    })),
  }
}

function rangeDates(range) {
  const today = bjDate()
  const start = range === '30d' ? addDays(today, -29) : weekStart(today)
  return { start, end: today }
}

export async function getParentStats(prisma, openid, range) {
  const member = await requireMember(prisma, openid)
  const children = await prisma.child.findMany({
    where: { familyId: member.familyId, deleted: false },
    orderBy: { createdAt: 'asc' },
  })

  const { start, end } = rangeDates(range)
  const startMs = bjMidnight(start)
  const result = []

  for (const child of children) {
    const [checkins, sessions, mistakes] = await Promise.all([
      prisma.checkin.findMany({ where: { familyId: member.familyId, childId: child.id } }),
      prisma.dictationSession.findMany({
        where: { familyId: member.familyId, childId: child.id, finishedAt: { gte: startMs } },
      }),
      prisma.mistake.findMany({
        where: { familyId: member.familyId, childId: child.id, deleted: false },
      }),
    ])

    const checkinMap = new Map(checkins.map((c) => [c.date, c]))
    const { streak } = computeStreak(checkins, bjDate())

    const weekEnd = bjDate()
    const weekBegin = weekStart(weekEnd)
    let weekDays = 0
    for (let d = weekBegin; d <= weekEnd; d = addDays(d, 1)) {
      if (hasActivity(checkinMap.get(d))) weekDays += 1
    }

    const totalWords = sessions.reduce((n, s) => n + s.total, 0)
    const correctWords = sessions.reduce((n, s) => n + s.correct, 0)

    const weekCorrectRedo = mistakes.reduce((n, item) => {
      const log = Array.isArray(item.redoLog) ? item.redoLog : []
      return n + log.filter((l) => l.correct && l.at >= startMs.getTime()).length
    }, 0)

    const byDate = new Map()
    for (const s of sessions) {
      const date = bjDate(s.finishedAt)
      const acc = byDate.get(date) || { total: 0, correct: 0 }
      acc.total += s.total
      acc.correct += s.correct
      byDate.set(date, acc)
    }

    const trend = []
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const acc = byDate.get(d)
      trend.push({ date: d, rate: acc && acc.total ? Number((acc.correct / acc.total).toFixed(3)) : null })
    }

    const last7 = []
    for (let i = 6; i >= 0; i -= 1) {
      const date = addDays(bjDate(), -i)
      const row = checkinMap.get(date)
      last7.push({
        date,
        dictation: row?.dictation || 0,
        recite: row?.recite || 0,
        mistakeRedo: row?.mistakeRedo || 0,
      })
    }

    result.push({
      childId: child.id,
      nickname: child.nickname,
      checkin: { streak, weekDays },
      dictation: {
        count: sessions.length,
        correctRate: totalWords ? Number((correctWords / totalWords).toFixed(3)) : null,
        wrongUnmastered: await prisma.wrongWord.count({
          where: { familyId: member.familyId, childId: child.id, mastered: false },
        }),
      },
      mistakes: {
        todo: mistakes.filter((m) => m.status === 'todo').length,
        weekCorrect: weekCorrectRedo,
        mastered: mistakes.filter((m) => m.status === 'mastered').length,
      },
      trend,
      last7,
    })
  }

  return { range, children: result }
}

export async function getCardStats(prisma, openid, childId) {
  const member = await requireMember(prisma, openid)
  await assertChild(prisma, member.familyId, childId)

  const rows = await prisma.checkin.findMany({ where: { familyId: member.familyId, childId } })
  const { streak } = computeStreak(rows, bjDate())

  const start = weekStart(bjDate())
  const weekRows = rows.filter((r) => r.date >= start)
  const dictations = weekRows.reduce((n, r) => n + r.dictation, 0)
  const redo = weekRows.reduce((n, r) => n + r.mistakeRedo, 0)
  const reviews = weekRows.reduce((n, r) => n + r.recite, 0)

  return {
    streak,
    week: { dictations, redo, reviews },
  }
}