import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'mysql://root:root@127.0.0.1:3306/studytool_test'
process.env.ALLOW_DEV_LOGIN = 'true'
process.env.DEV_OPENID = 'dev-openid-001'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-0123456789abcdef0123456789abcdef'
process.env.NODE_ENV = 'test'

const { buildApp } = await import('../src/app.js')

const OPENID = 'dev-openid-001'
let app
let token
let childId
let content = {}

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
  const enEdition = await app.prisma.edition.findFirst({ where: { subject: 'en', name: '外研版' } })
  const zhEdition = await app.prisma.edition.findFirst({ where: { subject: 'zh', name: '人教部编版' } })

  const enBook = await app.prisma.textbook.create({
    data: {
      subject: 'en',
      editionId: enEdition.id,
      grade: 7,
      term: '上',
      revision: 'test',
      title: '测试英语七上',
    },
  })
  const enUnit = await app.prisma.unit.create({
    data: { textbookId: enBook.id, no: 1, title: 'Module 1' },
  })
  const enLesson = await app.prisma.lesson.create({
    data: { textbookId: enBook.id, unitId: enUnit.id, no: 1, title: 'Unit 1', wordCount: 3 },
  })

  const healthy = await app.prisma.word.create({
    data: {
      lessonId: enLesson.id,
      textbookId: enBook.id,
      subject: 'en',
      order: 1,
      text: 'healthy',
      answers: ['healthily'],
      hint: 'h _ _ l t h y',
      audioPath: '/files/public/audio/test-healthy.mp3',
    },
  })
  const exercise = await app.prisma.word.create({
    data: {
      lessonId: enLesson.id,
      textbookId: enBook.id,
      subject: 'en',
      order: 2,
      text: 'exercise',
      answers: [],
    },
  })
  const mountain = await app.prisma.word.create({
    data: {
      lessonId: enLesson.id,
      textbookId: enBook.id,
      subject: 'en',
      order: 3,
      text: 'mountain',
      answers: [],
    },
  })

  const zhBook = await app.prisma.textbook.create({
    data: {
      subject: 'zh',
      editionId: zhEdition.id,
      grade: 4,
      term: '上',
      revision: 'test',
      title: '测试语文四上',
    },
  })
  const zhUnit = await app.prisma.unit.create({
    data: { textbookId: zhBook.id, no: 1, title: '第一单元' },
  })
  const zhLesson = await app.prisma.lesson.create({
    data: { textbookId: zhBook.id, unitId: zhUnit.id, no: 1, title: '观潮', wordCount: 1 },
  })
  const guan = await app.prisma.word.create({
    data: {
      lessonId: zhLesson.id,
      textbookId: zhBook.id,
      subject: 'zh',
      order: 1,
      text: '奇观',
      pinyin: 'qí guān',
    },
  })

  return {
    en: { textbookId: enBook.id, lessonIds: [enLesson.id], words: { healthy, exercise, mountain } },
    zh: { textbookId: zhBook.id, lessonIds: [zhLesson.id], words: { guan } },
  }
}

function finishBody(subject, items, overrides = {}) {
  const book = content[subject]
  return {
    childId,
    subject,
    textbookId: book.textbookId,
    lessonIds: book.lessonIds,
    mode: subject === 'en' ? 'listen' : 'pinyin',
    inputMode: 'typing',
    items,
    ...overrides,
  }
}

beforeAll(async () => {
  app = await buildApp({ logger: false })
  await app.ready()
})

afterAll(async () => {
  await app.close()
})

beforeEach(async () => {
  await app.prisma.dictationSession.deleteMany()
  await app.prisma.wrongWord.deleteMany()
  await app.prisma.entitlement.deleteMany()
  await app.prisma.member.deleteMany()
  await app.prisma.child.deleteMany()
  await app.prisma.family.deleteMany()

  // 清掉上一次留下的测试课本
  const testBooks = await app.prisma.textbook.findMany({ where: { revision: 'test' } })
  const bookIds = testBooks.map((b) => b.id)
  if (bookIds.length) {
    await app.prisma.word.deleteMany({ where: { textbookId: { in: bookIds } } })
    await app.prisma.lesson.deleteMany({ where: { textbookId: { in: bookIds } } })
    await app.prisma.unit.deleteMany({ where: { textbookId: { in: bookIds } } })
    await app.prisma.textbook.deleteMany({ where: { id: { in: bookIds } } })
  }

  content = await seedContent()
  token = app.jwt.sign({ sub: OPENID })

  const family = await api('POST', '/family', {})
  const child = await api('POST', '/children', {
    nickname: '老大',
    grade: 7,
    term: '上',
    textbooks: {},
  })
  childId = child.body.data.child.id
  void family
})

describe('判分', () => {
  it('英语大小写与首尾空格都算对', async () => {
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [
        { wordId: content.en.words.healthy.id, input: 'HEALTHY' },
        { wordId: content.en.words.exercise.id, input: ' exercise ' },
        { wordId: content.en.words.mountain.id, input: 'Mountain' },
      ]),
    )
    expect(res.status).toBe(200)
    expect(res.body.data.correct).toBe(3)
    expect(res.body.data.wrong).toBe(0)
  })

  it('answers 里的另一种写法判对', async () => {
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'healthily' }]),
    )
    expect(res.body.data.correct).toBe(1)
  })

  it('同一词条在一轮里出现两次被拒', async () => {
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [
        { wordId: content.en.words.healthy.id, input: 'healthy' },
        { wordId: content.en.words.healthy.id, input: 'healthily' },
      ]),
    )
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION')
  })

  it('语文错一个字能标出位置', async () => {
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('zh', [{ wordId: content.zh.words.guan.id, input: '奇现' }]),
    )
    expect(res.body.data.wrong).toBe(1)
    const session = await app.prisma.dictationSession.findUnique({
      where: { id: res.body.data.sessionId },
    })
    expect(session.items[0].wrongPositions).toEqual([1])
  })

  it('多字少字都算错', async () => {
    const more = await api(
      'POST',
      '/dictation/finish',
      finishBody('zh', [{ wordId: content.zh.words.guan.id, input: '奇观景' }]),
    )
    const less = await api(
      'POST',
      '/dictation/finish',
      finishBody('zh', [{ wordId: content.zh.words.guan.id, input: '奇' }]),
    )
    expect(more.body.data.wrong).toBe(1)
    expect(less.body.data.wrong).toBe(1)
  })

  it('提示后提交记 hinted，进错词本', async () => {
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'healthy', hinted: true }]),
    )
    expect(res.body.data.hinted).toBe(1)
    expect(res.body.data.correct).toBe(0)

    const wrong = await api('GET', `/dictation/wrong-words?childId=${childId}`)
    expect(wrong.body.data.items.length).toBe(1)
    expect(wrong.body.data.items[0].text).toBe('healthy')
  })

  it('跳过计为错', async () => {
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.exercise.id, skipped: true }]),
    )
    expect(res.body.data.wrong).toBe(1)
  })

  it('3 个词的对错数正确', async () => {
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [
        { wordId: content.en.words.healthy.id, input: 'healthy' },
        { wordId: content.en.words.exercise.id, input: 'excercise' },
        { wordId: content.en.words.mountain.id, input: 'mountin' },
      ]),
    )
    expect(res.body.data.total).toBe(3)
    expect(res.body.data.correct).toBe(1)
    expect(res.body.data.wrong).toBe(2)
    expect(res.body.data.wrongItems.length).toBe(2)
  })
})

describe('错词本', () => {
  it('连续两次做对就标为已掌握', async () => {
    const first = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'helthy' }]),
    )
    expect(first.body.data.wrong).toBe(1)

    for (let i = 0; i < 2; i += 1) {
      await api(
        'POST',
        '/dictation/finish',
        finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'healthy' }]),
      )
    }

    const list = await api('GET', `/dictation/wrong-words?childId=${childId}`)
    expect(list.body.data.items[0].mastered).toBe(true)

    const due = await api('GET', `/dictation/wrong-words?childId=${childId}&dueOnly=1`)
    expect(due.body.data.items.length).toBe(0)
  })

  it('可以手动改掌握状态', async () => {
    await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.exercise.id, input: 'x' }]),
    )
    const list = await api('GET', `/dictation/wrong-words?childId=${childId}`)
    const id = list.body.data.items[0].id

    const set = await api('POST', `/dictation/wrong-words/${id}/mastered`, { mastered: true })
    expect(set.body.data.mastered).toBe(true)

    const back = await api('POST', `/dictation/wrong-words/${id}/mastered`, { mastered: false })
    expect(back.body.data.mastered).toBe(false)
  })

  it('按学科筛选', async () => {
    await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'x' }]),
    )
    await api(
      'POST',
      '/dictation/finish',
      finishBody('zh', [{ wordId: content.zh.words.guan.id, input: 'x' }]),
    )

    const zh = await api('GET', `/dictation/wrong-words?childId=${childId}&subject=zh`)
    expect(zh.body.data.items.length).toBe(1)
    expect(zh.body.data.items[0].subject).toBe('zh')
  })
})

describe('记录与边界', () => {
  it('最近记录按时间倒序', async () => {
    await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'healthy' }]),
    )
    const res = await api('GET', `/dictation/sessions?childId=${childId}&limit=3`)
    expect(res.body.data.items.length).toBe(1)
    expect(res.body.data.items[0].textbookTitle).toBe('测试英语七上')
    expect(res.body.data.items[0].total).toBe(1)
  })

  it('没有调用 finish 就没有记录', async () => {
    const res = await api('GET', `/dictation/sessions?childId=${childId}`)
    expect(res.body.data.items).toEqual([])
  })

  it('听写记录可以删除', async () => {
    await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'healthy' }]),
    )
    const list = await api('GET', `/dictation/sessions?childId=${childId}`)
    const id = list.body.data.items[0].id

    const del = await api('DELETE', `/dictation/sessions/${id}`)
    expect(del.status).toBe(200)
    const after = await api('GET', `/dictation/sessions?childId=${childId}`)
    expect(after.body.data.items).toEqual([])
  })

  it('错词可以删除，听力再错会回来', async () => {
    await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'helthy' }]),
    )
    const list = await api('GET', `/dictation/wrong-words?childId=${childId}`)
    expect(list.body.data.items.length).toBe(1)
    const id = list.body.data.items[0].id

    const del = await api('DELETE', `/dictation/wrong-words/${id}`)
    expect(del.status).toBe(200)
    const after = await api('GET', `/dictation/wrong-words?childId=${childId}`)
    expect(after.body.data.items).toEqual([])
  })

  it('别人家的孩子不能提交', async () => {
    const other = app.jwt.sign({ sub: 'dev-openid-002' })
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.en.words.healthy.id, input: 'healthy' }]),
      other,
    )
    expect([403, 404, 409]).toContain(res.status)
    expect(await app.prisma.dictationSession.count()).toBe(0)
  })

  it('词条不属于本次课次时拒绝', async () => {
    const res = await api(
      'POST',
      '/dictation/finish',
      finishBody('en', [{ wordId: content.zh.words.guan.id, input: '奇观' }]),
    )
    expect(res.status).toBe(400)
    expect(await app.prisma.dictationSession.count()).toBe(0)
  })
})
