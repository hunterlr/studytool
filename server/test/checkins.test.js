import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'mysql://root:root@127.0.0.1:3306/studytool_test'
process.env.ALLOW_DEV_LOGIN = 'true'
process.env.DEV_OPENID = 'dev-openid-001'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-0123456789abcdef0123456789abcdef'
process.env.NODE_ENV = 'test'
process.env.UPLOAD_DIR = './uploads-test'

const { buildApp } = await import('../src/app.js')
const { bjDate, addDays, weekStart } = await import('../src/services/checkins.js')

const OPENID = 'dev-openid-001'
let app
let token
let childA
let childB
let content

async function api(method, url, payload, authToken = token) {
  const res = await app.inject({
    method,
    url: `/api/v1${url}`,
    headers: authToken ? { authorization: `Bearer ${authToken}` } : {},
    payload,
  })
  return { status: res.statusCode, body: res.json() }
}

async function seedContent() {
  const edition = await app.prisma.edition.findFirst({ where: { subject: 'en', name: '外研版' } })
  const book = await app.prisma.textbook.create({
    data: { subject: 'en', editionId: edition.id, grade: 7, term: '上', revision: 'test', title: '测试英语' },
  })
  const unit = await app.prisma.unit.create({ data: { textbookId: book.id, no: 1, title: 'M1' } })
  const lesson = await app.prisma.lesson.create({
    data: { textbookId: book.id, unitId: unit.id, no: 1, title: 'U1', wordCount: 1 },
  })
  const word = await app.prisma.word.create({
    data: {
      lessonId: lesson.id,
      textbookId: book.id,
      subject: 'en',
      order: 1,
      text: 'healthy',
      answers: [],
    },
  })
  return { textbookId: book.id, lessonId: lesson.id, wordId: word.id }
}

async function finish(childId, correct = true) {
  return api('POST', '/dictation/finish', {
    childId,
    subject: 'en',
    textbookId: content.textbookId,
    lessonIds: [content.lessonId],
    mode: 'listen',
    inputMode: 'typing',
    items: [{ wordId: content.wordId, input: correct ? 'healthy' : 'helthy' }],
  })
}

beforeAll(async () => {
  app = await buildApp({ logger: false })
  await app.ready()
})

afterAll(async () => {
  await app.close()
})

beforeEach(async () => {
  await app.prisma.checkin.deleteMany()
  await app.prisma.dictationSession.deleteMany()
  await app.prisma.wrongWord.deleteMany()
  await app.prisma.mistake.deleteMany()
  await app.prisma.mistakeFile.deleteMany()
  await app.prisma.reasonTag.deleteMany()
  await app.prisma.entitlement.deleteMany()
  await app.prisma.member.deleteMany()
  await app.prisma.child.deleteMany()
  await app.prisma.family.deleteMany()

  const old = await app.prisma.textbook.findMany({ where: { revision: 'test' } })
  const ids = old.map((b) => b.id)
  if (ids.length) {
    await app.prisma.word.deleteMany({ where: { textbookId: { in: ids } } })
    await app.prisma.lesson.deleteMany({ where: { textbookId: { in: ids } } })
    await app.prisma.unit.deleteMany({ where: { textbookId: { in: ids } } })
    await app.prisma.textbook.deleteMany({ where: { id: { in: ids } } })
  }

  content = await seedContent()
  token = app.jwt.sign({ sub: OPENID })
  await api('POST', '/family', {})
  const a = await api('POST', '/children', { nickname: '老大', grade: 7, term: '上', textbooks: {} })
  const b = await api('POST', '/children', { nickname: '老二', grade: 4, term: '上', textbooks: {} })
  childA = a.body.data.child.id
  childB = b.body.data.child.id
})

describe('打卡写入', () => {
  it('一次听写点亮今天，连续 1 天', async () => {
    await finish(childA)
    const res = await api('GET', `/checkins?childId=${childA}`)
    expect(res.body.data.todayDone).toBe(true)
    expect(res.body.data.streak).toBe(1)
    expect(res.body.data.days[6].dictation).toBe(1)
  })

  it('同一天两次听写仍算一天，次数累加', async () => {
    await finish(childA)
    await finish(childA)
    const res = await api('GET', `/checkins?childId=${childA}`)
    expect(res.body.data.streak).toBe(1)
    expect(res.body.data.days[6].dictation).toBe(2)
  })

  it('什么都没做时今天没打卡', async () => {
    const res = await api('GET', `/checkins?childId=${childA}`)
    expect(res.body.data.todayDone).toBe(false)
    expect(res.body.data.streak).toBe(0)
  })

  it('重做错题也算打卡', async () => {
    const created = await api('POST', '/mistakes', {
      childId: childA,
      subject: 'ma',
      images: [],
      reasonTag: '计算失误',
      stem: '1+1',
    })
    await api('POST', `/mistakes/${created.body.data.mistake.id}/redo`, { correct: false })

    const res = await api('GET', `/checkins?childId=${childA}`)
    expect(res.body.data.todayDone).toBe(true)
    expect(res.body.data.days[6].mistakeRedo).toBe(1)
  })

  it('再练不算打卡', async () => {
    const created = await api('POST', '/mistakes', {
      childId: childA,
      subject: 'ma',
      images: [],
      reasonTag: '计算失误',
      stem: '1+1',
    })
    const id = created.body.data.mistake.id
    await api('POST', `/mistakes/${id}/redo`, { correct: true })
    await api('POST', `/mistakes/${id}/redo`, { correct: true })
    const before = await api('GET', `/checkins?childId=${childA}`)

    await api('POST', `/mistakes/${id}/retry`)
    const after = await api('GET', `/checkins?childId=${childA}`)
    expect(after.body.data.days[6].mistakeRedo).toBe(before.body.data.days[6].mistakeRedo)
  })
})

describe('连续天数', () => {
  it('昨天有记录今天没有时，连续天数算到昨天', async () => {
    const today = bjDate()
    const yesterday = addDays(today, -1)
    await app.prisma.checkin.create({
      data: {
        familyId: (await app.prisma.child.findUnique({ where: { id: childA } })).familyId,
        childId: childA,
        date: yesterday,
        dictation: 1,
      },
    })

    const res = await api('GET', `/checkins?childId=${childA}`)
    expect(res.body.data.todayDone).toBe(false)
    expect(res.body.data.streak).toBe(1)
  })

  it('中间断一天，连续从断点后重算，最长保留', async () => {
    const family = await app.prisma.child.findUnique({ where: { id: childA } })
    const today = bjDate()
    const dates = [today, addDays(today, -1), addDays(today, -3), addDays(today, -4), addDays(today, -5)]
    for (const date of dates) {
      await app.prisma.checkin.create({
        data: { familyId: family.familyId, childId: childA, date, dictation: 1 },
      })
    }

    const res = await api('GET', `/checkins?childId=${childA}`)
    expect(res.body.data.streak).toBe(2)
    expect(res.body.data.longest).toBe(3)
  })
})

describe('家长视图与卡片', () => {
  it('两个孩子各自独立', async () => {
    await finish(childA)
    await finish(childA)
    await finish(childB)

    const res = await api('GET', '/stats/parent?range=week')
    expect(res.body.data.children.length).toBe(2)
    const a = res.body.data.children.find((c) => c.childId === childA)
    const b = res.body.data.children.find((c) => c.childId === childB)
    expect(a.dictation.count).toBe(2)
    expect(b.dictation.count).toBe(1)
    expect(a.checkin.streak).toBe(1)
    expect(a.trend.length).toBeGreaterThanOrEqual(1)
    expect(a.last7.length).toBe(7)
  })

  it('分享卡片数字与打卡一致', async () => {
    await finish(childA)
    await finish(childA)
    const card = await api('GET', `/stats/card?childId=${childA}`)
    expect(card.body.data.streak).toBe(1)
    expect(card.body.data.week.dictations).toBe(2)
    expect(card.body.data.week.reviews).toBe(0)
  })

  it('30 天档返回 30 个趋势点', async () => {
    await finish(childA)
    const res = await api('GET', '/stats/parent?range=30d')
    const a = res.body.data.children.find((c) => c.childId === childA)
    expect(a.trend.length).toBe(30)
  })

  it('月历返回当月的记录', async () => {
    await finish(childA)
    const month = bjDate().slice(0, 7)
    const res = await api('GET', `/checkins/month?childId=${childA}&month=${month}`)
    expect(res.body.data.month).toBe(month)
    expect(res.body.data.days.length).toBe(1)
    expect(res.body.data.today).toBe(bjDate())
  })

  it('非法月份被拒', async () => {
    const bad = await api('GET', `/checkins/month?childId=${childA}&month=2026-13`)
    expect(bad.status).toBe(400)
  })
})

describe('隔离', () => {
  it('别人家查不到', async () => {
    const other = app.jwt.sign({ sub: 'dev-openid-002' })
    const res = await api('GET', `/checkins?childId=${childA}`, null, other)
    expect([403, 404, 409]).toContain(res.status)
  })

  it('本周从周一开始', async () => {
    const start = weekStart(bjDate())
    const d = new Date(`${start}T00:00:00Z`)
    expect((d.getUTCDay() + 6) % 7).toBe(0)
  })
})