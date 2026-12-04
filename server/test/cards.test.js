import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'mysql://root:root@127.0.0.1:3306/studytool_test'
process.env.ALLOW_DEV_LOGIN = 'true'
process.env.DEV_OPENID = 'dev-openid-001'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-0123456789abcdef0123456789abcdef'
process.env.NODE_ENV = 'test'
process.env.UPLOAD_DIR = './uploads-test'

const { buildApp } = await import('../src/app.js')

const OPENID = 'dev-openid-001'
let app
let token
let childA
let childB
let cards = {}

async function api(method, url, payload, authToken = token) {
  const res = await app.inject({
    method,
    url: `/api/v1${url}`,
    headers: authToken ? { authorization: `Bearer ${authToken}` } : {},
    payload,
  })
  return { status: res.statusCode, body: res.json() }
}

function cardData(over) {
  return {
    subject: 'en',
    grade: 7,
    term: '上',
    unit: '时态',
    category: '语法卡',
    title: '卡片',
    summary: '一句话摘要',
    keywords: [],
    body: [{ type: 'text', text: '正文' }],
    order: 1,
    ...over,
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
  await app.prisma.cardFavorite.deleteMany()
  await app.prisma.card.deleteMany()
  await app.prisma.entitlement.deleteMany()
  await app.prisma.member.deleteMany()
  await app.prisma.child.deleteMany()
  await app.prisma.family.deleteMany()

  cards.present = await app.prisma.card.create({
    data: cardData({
      title: '现在完成时',
      summary: 'have / has + 过去分词，常和 since、for 连用。',
      keywords: ['现在完成时', 'since', 'for'],
      order: 1,
    }),
  })
  cards.past = await app.prisma.card.create({
    data: cardData({ title: '一般过去时', summary: '过去发生的动作。', order: 2 }),
  })
  cards.perfect = await app.prisma.card.create({
    data: cardData({ title: '现在完成进行时', summary: 'have been doing。', order: 3 }),
  })
  cards.writing = await app.prisma.card.create({
    data: cardData({ title: '书信开头结尾', unit: '写作', category: '素材卡', order: 1 }),
  })
  cards.area = await app.prisma.card.create({
    data: cardData({
      subject: 'ma',
      grade: 4,
      unit: '面积',
      category: '知识卡',
      title: '三角形面积',
      summary: '底 × 高 ÷ 2。',
      order: 1,
    }),
  })
  cards.area2 = await app.prisma.card.create({
    data: cardData({
      subject: 'ma',
      grade: 4,
      unit: '面积',
      category: '汇总表',
      title: '面积单位对照表',
      summary: '平方米、平方分米、平方厘米。',
      order: 2,
    }),
  })
  cards.reading = await app.prisma.card.create({
    data: cardData({
      subject: 'zh',
      grade: 4,
      unit: '阅读方法',
      category: '方法卡',
      title: '赏析句子的答题公式',
      summary: '手法 → 画面 → 感情。',
      order: 1,
    }),
  })

  token = app.jwt.sign({ sub: OPENID })
  await api('POST', '/family', {})
  const a = await api('POST', '/children', { nickname: '老大', grade: 7, term: '上', textbooks: {} })
  const b = await api('POST', '/children', { nickname: '老二', grade: 4, term: '上', textbooks: {} })
  childA = a.body.data.child.id
  childB = b.body.data.child.id
})

describe('速查卡', () => {
  it('概览按年级统计各科卡数', async () => {
    const res = await api('GET', '/cards/overview?grade=7&term=上&childId=' + childA)
    expect(res.status).toBe(200)
    const { subjects, favorites } = res.body.data
    expect(subjects.map((s) => s.code)).toEqual(['zh', 'ma', 'en'])
    expect(subjects.find((s) => s.code === 'en').count).toBe(4)
    expect(subjects.find((s) => s.code === 'ma').count).toBe(0)
    expect(favorites).toBe(0)
  })

  it('列表按分组返回，组内按 order 排', async () => {
    const res = await api('GET', '/cards?subject=en&grade=7&term=上')
    expect(res.status).toBe(200)
    expect(res.body.data.items.length).toBe(4)
    expect(res.body.data.groups).toEqual([
      { unit: '时态', count: 3 },
      { unit: '写作', count: 1 },
    ])
    expect(res.body.data.items[0].title).toBe('现在完成时')
  })

  it('按分组筛选', async () => {
    const res = await api('GET', '/cards?subject=en&grade=7&term=上&group=时态')
    expect(res.body.data.items.length).toBe(3)
    expect(res.body.data.groups).toEqual([{ unit: '时态', count: 3 }])
  })

  it('空分组返回空列表', async () => {
    const res = await api('GET', '/cards?subject=zh&grade=7&term=上&group=文言文')
    expect(res.status).toBe(200)
    expect(res.body.data.items).toEqual([])
    expect(res.body.data.groups).toEqual([])
  })

  it('详情带正文、相关卡和收藏状态', async () => {
    const res = await api('GET', `/cards/${cards.present.id}?childId=${childA}`)
    expect(res.status).toBe(200)
    const card = res.body.data
    expect(card.title).toBe('现在完成时')
    expect(card.body.length).toBeGreaterThan(0)
    expect(card.related.length).toBe(2)
    expect(card.related.every((c) => c.unit === '时态')).toBe(true)
    expect(card.favorited).toBe(false)
  })

  it('详情不存在返回 404', async () => {
    const res = await api('GET', '/cards/00000000-0000-4000-8000-000000000000')
    expect(res.status).toBe(404)
  })

  it('搜关键词能命中，并按学科分组', async () => {
    const res = await api('GET', '/cards/search?q=since')
    expect(res.status).toBe(200)
    expect(res.body.data.groups.length).toBe(1)
    expect(res.body.data.groups[0].subject).toBe('en')
    expect(res.body.data.groups[0].items.map((c) => c.title)).toEqual(['现在完成时'])
  })

  it('搜不到返回空分组', async () => {
    const res = await api('GET', '/cards/search?q=不存在的词')
    expect(res.status).toBe(200)
    expect(res.body.data.groups).toEqual([])
  })

  it('收藏幂等，概览计数跟着变', async () => {
    const first = await api('POST', `/cards/${cards.present.id}/favorite`, { childId: childA })
    expect(first.body.data.favorited).toBe(true)
    const second = await api('POST', `/cards/${cards.present.id}/favorite`, { childId: childA })
    expect(second.body.data.favorited).toBe(true)

    const list = await api('GET', `/cards/favorites?childId=${childA}`)
    expect(list.body.data.items.length).toBe(1)

    const overview = await api('GET', `/cards/overview?grade=7&term=上&childId=${childA}`)
    expect(overview.body.data.favorites).toBe(1)

    const detail = await api('GET', `/cards/${cards.present.id}?childId=${childA}`)
    expect(detail.body.data.favorited).toBe(true)
  })

  it('两个孩子收藏互不影响，取消也幂等', async () => {
    await api('POST', `/cards/${cards.present.id}/favorite`, { childId: childA })
    const bList = await api('GET', `/cards/favorites?childId=${childB}`)
    expect(bList.body.data.items).toEqual([])

    const del1 = await api('DELETE', `/cards/${cards.present.id}/favorite?childId=${childA}`)
    expect(del1.body.data.favorited).toBe(false)
    const del2 = await api('DELETE', `/cards/${cards.present.id}/favorite?childId=${childA}`)
    expect(del2.body.data.favorited).toBe(false)

    const aList = await api('GET', `/cards/favorites?childId=${childA}`)
    expect(aList.body.data.items).toEqual([])
  })

  it('未登录 401；四年级只看到四年级的卡', async () => {
    const noAuth = await api('GET', '/cards?subject=ma&grade=4&term=上', null, null)
    expect(noAuth.status).toBe(401)

    const res = await api('GET', '/cards?subject=ma&grade=4&term=上')
    expect(res.body.data.items.length).toBe(2)
    expect(res.body.data.groups).toEqual([{ unit: '面积', count: 2 }])
  })
})