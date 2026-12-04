import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'mysql://root:root@127.0.0.1:3306/studytool_test'
process.env.ALLOW_DEV_LOGIN = 'true'
process.env.DEV_OPENID = 'dev-openid-001'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-0123456789abcdef0123456789abcdef'
process.env.NODE_ENV = 'test'
process.env.UPLOAD_DIR = './uploads-test'

const { buildApp } = await import('../src/app.js')
const { bjDate, addDays } = await import('../src/services/checkins.js')

const OPENID = 'dev-openid-001'
let app
let token
let childA
let childB
let wordIds = []
let poemId
let wrongId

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
    data: {
      subject: 'en',
      editionId: edition.id,
      grade: 7,
      term: '上',
      revision: 'test',
      title: '测试英语',
    },
  })
  const unit = await app.prisma.unit.create({ data: { textbookId: book.id, no: 1, title: 'M1' } })
  const lesson = await app.prisma.lesson.create({
    data: { textbookId: book.id, unitId: unit.id, no: 1, title: 'U1', wordCount: 12 },
  })
  const words = []
  for (let i = 1; i <= 12; i += 1) {
    words.push(
      await app.prisma.word.create({
        data: {
          lessonId: lesson.id,
          textbookId: book.id,
          subject: 'en',
          order: i,
          text: `word${i}`,
          meaning: `词${i}`,
          answers: [],
        },
      }),
    )
  }
  const poem = await app.prisma.poem.create({
    data: {
      title: '测试诗',
      author: '测试',
      grade: 7,
      term: '上',
      lines: ['第一句，', '第二句，', '第三句。', '第四句。'],
      keywords: ['测试'],
    },
  })
  return { words, poem }
}

beforeAll(async () => {
  app = await buildApp({ logger: false })
  await app.ready()
})

afterAll(async () => {
  await app.close()
})

beforeEach(async () => {
  await app.prisma.reviewItem.deleteMany()
  await app.prisma.poem.deleteMany()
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

  const seed = await seedContent()
  wordIds = seed.words.map((w) => w.id)
  poemId = seed.poem.id

  token = app.jwt.sign({ sub: OPENID })
  await api('POST', '/family', {})
  const a = await api('POST', '/children', { nickname: '老大', grade: 7, term: '上', textbooks: {} })
  const b = await api('POST', '/children', { nickname: '老二', grade: 4, term: '上', textbooks: {} })
  childA = a.body.data.child.id
  childB = b.body.data.child.id

  const wrong = await api('POST', '/dictation/finish', {
    childId: childA,
    subject: 'en',
    textbookId: (await app.prisma.word.findUnique({ where: { id: wordIds[0] } })).textbookId,
    lessonIds: [(await app.prisma.word.findUnique({ where: { id: wordIds[0] } })).lessonId],
    mode: 'meaning',
    inputMode: 'typing',
    items: [{ wordId: wordIds[0], input: 'x' }],
  })
  void wrong
  const row = await app.prisma.wrongWord.findFirst({ where: { childId: childA } })
  wrongId = row.id
})

describe('单词排期', () => {
  it('背 10 个新词全认识，10 项排到明天', async () => {
    for (let i = 0; i < 10; i += 1) {
      const res = await api('POST', '/review/grade', {
        childId: childA,
        type: 'word',
        refId: wordIds[i],
        grade: 'good',
      })
      expect(res.body.data.step).toBe(1)
      expect(res.body.data.dueAt).toBeGreaterThan(Date.now())
    }

    // 明天到期，所以今天的不含它们（4.3：dueAt ≤ 今天 24 点才算今日待复习）
    const summary = await api('GET', `/review/summary?childId=${childA}`)
    expect(summary.body.data.due).toBe(0)

    const count = await app.prisma.reviewItem.count({
      where: { childId: childA, itemType: 'word' },
    })
    expect(count).toBe(10)
  })

  it('不认识回到 0，明天再来', async () => {
    const res = await api('POST', '/review/grade', {
      childId: childA,
      type: 'word',
      refId: wordIds[1],
      grade: 'again',
    })
    expect(res.body.data.step).toBe(0)
    const days = (res.body.data.dueAt - Date.now()) / 86400000
    expect(days).toBeGreaterThan(0)
    expect(days).toBeLessThan(2)
  })

  it('模糊保持档位，认识逐档推进，第 6 档后掌握', async () => {
    for (let i = 0; i < 6; i += 1) {
      await api('POST', '/review/grade', {
        childId: childA,
        type: 'word',
        refId: wordIds[2],
        grade: 'good',
      })
    }
    const item = await app.prisma.reviewItem.findFirst({
      where: { childId: childA, refId: wordIds[2] },
    })
    expect(item.step).toBe(6)

    const hard = await api('POST', '/review/grade', {
      childId: childA,
      type: 'word',
      refId: wordIds[2],
      grade: 'hard',
    })
    expect(hard.body.data.step).toBe(6)
    const hardDays = (hard.body.data.dueAt - Date.now()) / 86400000
    expect(hardDays).toBeGreaterThan(29)

    const done = await api('POST', '/review/grade', {
      childId: childA,
      type: 'word',
      refId: wordIds[2],
      grade: 'good',
    })
    expect(done.body.data.mastered).toBe(true)
    expect(done.body.data.dueAt).toBeNull()
  })

  it('两个孩子进度独立', async () => {
    await api('POST', '/review/grade', { childId: childA, type: 'word', refId: wordIds[3], grade: 'good' })
    await api('POST', '/review/grade', { childId: childB, type: 'word', refId: wordIds[3], grade: 'again' })

    const a = await app.prisma.reviewItem.findFirst({ where: { childId: childA, refId: wordIds[3] } })
    const b = await app.prisma.reviewItem.findFirst({ where: { childId: childB, refId: wordIds[3] } })
    expect(a.step).toBe(1)
    expect(b.step).toBe(0)
  })
})

describe('古诗文与队列', () => {
  it('诗文全对推进，有错回 0', async () => {
    const good = await api('POST', '/review/grade', {
      childId: childA,
      type: 'poem',
      refId: poemId,
      grade: 'good',
    })
    expect(good.body.data.step).toBe(1)

    const again = await api('POST', '/review/grade', {
      childId: childA,
      type: 'poem',
      refId: poemId,
      grade: 'again',
    })
    expect(again.body.data.step).toBe(0)
  })

  it('队列含到期的单词与错词', async () => {
    await api('POST', '/review/grade', { childId: childA, type: 'word', refId: wordIds[4], grade: 'good' })
    // 把到期时间挪到今天，模拟已到期的项
    await app.prisma.reviewItem.updateMany({
      where: { childId: childA },
      data: { dueAt: new Date(Date.now() - 1000) },
    })
    await app.prisma.wrongWord.updateMany({
      where: { childId: childA },
      data: { nextReviewAt: new Date(Date.now() - 1000) },
    })

    const queue = await api('GET', `/review/queue?childId=${childA}`)
    expect(queue.body.data.items.length).toBeGreaterThan(0)
    const types = queue.body.data.items.map((i) => i.type)
    expect(types).toContain('word')
    expect(types).toContain('wrong')
  })

  it('未到期的项不进队列', async () => {
    await api('POST', '/review/grade', { childId: childA, type: 'word', refId: wordIds[5], grade: 'good' })
    await app.prisma.wrongWord.updateMany({ where: { childId: childA }, data: { mastered: true } })
    await app.prisma.reviewItem.updateMany({
      where: { childId: childA },
      data: { dueAt: new Date(Date.now() + 3 * 86400000) },
    })
    const queue = await api('GET', `/review/queue?childId=${childA}`)
    expect(queue.body.data.items.length).toBe(0)
  })

  it('错词连对两次移出队列', async () => {
    const first = await api('POST', '/review/grade', {
      childId: childA,
      type: 'wrong',
      refId: wrongId,
      grade: 'good',
    })
    expect(first.body.data.mastered).toBe(false)

    const second = await api('POST', '/review/grade', {
      childId: childA,
      type: 'wrong',
      refId: wrongId,
      grade: 'good',
    })
    expect(second.body.data.mastered).toBe(true)

    const queue = await api('GET', `/review/queue?childId=${childA}`)
    expect(queue.body.data.items.find((i) => i.type === 'wrong')).toBeUndefined()
  })

  it('结束一轮记打卡 recite', async () => {
    const itemIds = ['11111111-1111-4111-8111-111111111111']
    const res = await api('POST', '/review/finish', { childId: childA, itemIds })
    expect(res.body.data.recite).toBe(1)
    expect(res.body.data.counted).toBe(true)

    const again = await api('POST', '/review/finish', { childId: childA, itemIds })
    expect(again.body.data.recite).toBe(2)
  })

  it('没做任何复习项不计打卡', async () => {
    const res = await api('POST', '/review/finish', { childId: childA, itemIds: [] })
    expect(res.body.data.counted).toBe(false)
    expect(res.body.data.recite).toBe(0)
  })

  it('篇目列表按年级学期', async () => {
    const res = await api('GET', '/content/poems?grade=7&term=%E4%B8%8A')
    expect(res.body.data.items.length).toBe(1)
    expect(res.body.data.items[0].title).toBe('测试诗')
  })

  it('跨家庭拿不到别人的复习项', async () => {
    const other = app.jwt.sign({ sub: 'dev-openid-002' })
    const res = await api('GET', `/review/summary?childId=${childA}`, null, other)
    expect([403, 404, 409]).toContain(res.status)
  })
})
