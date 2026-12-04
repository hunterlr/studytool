import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

// 测试库；必须在 import app 之前设置，dotenv 不会覆盖已存在的变量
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
let editionIds = {}

async function api(method, url, payload, authToken = token) {
  const res = await app.inject({
    method,
    url: `/api/v1${url}`,
    headers: authToken ? { authorization: `Bearer ${authToken}` } : {},
    payload,
  })
  return { status: res.statusCode, body: res.json() }
}

beforeAll(async () => {
  app = await buildApp({ logger: false })
  await app.ready()
})

afterAll(async () => {
  await app.close()
})

beforeEach(async () => {
  // 测试库每次清空家庭侧数据，内容表保留
  await app.prisma.entitlement.deleteMany()
  await app.prisma.member.deleteMany()
  await app.prisma.child.deleteMany()
  await app.prisma.family.deleteMany()

  const editions = await app.prisma.edition.findMany()
  editionIds = Object.fromEntries(editions.map((e) => [`${e.subject}:${e.name}`, e.id]))

  // 直接签 token，避免每个用例都打登录接口触发限流
  token = app.jwt.sign({ sub: OPENID })
})

describe('登录与鉴权', () => {
  it('无 token 访问 /family 返回 401', async () => {
    const res = await api('GET', '/family', null, null)
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
  })

  it('开发登录拿到 token 和过期时间', async () => {
    const res = await api('POST', '/auth/login', { code: 'dev' }, null)
    expect(res.status).toBe(200)
    expect(res.body.data.token).toBeTruthy()
    expect(res.body.data.expiresAt).toBeGreaterThan(Date.now())
    expect(res.body.data.hasFamily).toBe(false)
  })

  it('healthz 通', async () => {
    const res = await api('GET', '/healthz', null, null)
    expect(res.status).toBe(200)
    expect(res.body.data.db).toBe('ok')
  })
})

describe('家庭', () => {
  it('首次建家庭幂等', async () => {
    const first = await api('POST', '/family', {})
    const second = await api('POST', '/family', {})
    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(second.body.data.family.id).toBe(first.body.data.family.id)

    const families = await app.prisma.family.count()
    const entitlements = await app.prisma.entitlement.count()
    expect(families).toBe(1)
    expect(entitlements).toBe(1)
  })

  it('没有家庭时 GET /family 返回 null，建家庭后返回孩子数组', async () => {
    const empty = await api('GET', '/family')
    expect(empty.body.data).toBeNull()

    await api('POST', '/family', {})
    const res = await api('GET', '/family')
    expect(res.body.data.family.id).toBeTruthy()
    expect(res.body.data.children).toEqual([])
    expect(res.body.data.entitlement.plan).toBe('default')
  })

  it('改家庭名', async () => {
    await api('POST', '/family', {})
    const res = await api('PATCH', '/family', { name: '我们家' })
    expect(res.status).toBe(200)
    expect(res.body.data.family.name).toBe('我们家')
  })
})

describe('孩子', () => {
  beforeEach(async () => {
    await api('POST', '/family', {})
  })

  it('加两个孩子，入学年份按学段算对', async () => {
    const a = await api('POST', '/children', {
      nickname: '老大',
      grade: 7,
      term: '上',
      textbooks: { 英语: editionIds['en:外研版'], 语文: editionIds['zh:人教部编版'] },
    })
    const b = await api('POST', '/children', {
      nickname: '老二',
      grade: 4,
      term: '上',
      textbooks: { 语文: editionIds['zh:人教部编版'], 数学: editionIds['ma:苏教版'] },
    })
    expect(a.status).toBe(200)
    expect(b.status).toBe(200)

    const list = await api('GET', '/family')
    expect(list.body.data.children.length).toBe(2)
    const [first, second] = list.body.data.children
    expect(first.grade).toBe(7)
    expect(second.grade).toBe(4)
    // 初一与四年级的入学年份相差 3 年
    expect(first.enrollYear - second.enrollYear).toBe(3)
  })

  it('改教材版本整对象覆盖', async () => {
    const created = await api('POST', '/children', {
      nickname: '老大',
      grade: 7,
      term: '上',
      textbooks: { 英语: editionIds['en:外研版'] },
    })
    const id = created.body.data.child.id

    const updated = await api('POST', '/children', {
      id,
      nickname: '老大',
      grade: 7,
      term: '下',
      textbooks: { 英语: editionIds['en:人教版'] },
    })
    expect(updated.status).toBe(200)
    expect(updated.body.data.child.term).toBe('下')
    expect(Object.keys(updated.body.data.child.textbooks)).toEqual(['英语'])
  })

  it('删除孩子是软删，列表里没有，再删返回 404', async () => {
    const created = await api('POST', '/children', {
      nickname: '老二',
      grade: 4,
      term: '上',
      textbooks: {},
    })
    const id = created.body.data.child.id

    const del = await api('DELETE', `/children/${id}`)
    expect(del.status).toBe(200)

    const list = await api('GET', '/family')
    expect(list.body.data.children.length).toBe(0)

    const row = await app.prisma.child.findUnique({ where: { id } })
    expect(row.deleted).toBe(true)

    const again = await api('DELETE', `/children/${id}`)
    expect(again.status).toBe(404)
    expect(again.body.error.code).toBe('CHILD_NOT_FOUND')
  })

  it('年级超范围、学期非法、版本不存在都返回 400', async () => {
    const badGrade = await api('POST', '/children', {
      nickname: '老三',
      grade: 10,
      term: '上',
      textbooks: {},
    })
    expect(badGrade.status).toBe(400)
    expect(badGrade.body.error.code).toBe('VALIDATION')

    const badTerm = await api('POST', '/children', {
      nickname: '老三',
      grade: 3,
      term: '中',
      textbooks: {},
    })
    expect(badTerm.status).toBe(400)

    const badEdition = await api('POST', '/children', {
      nickname: '老大',
      grade: 7,
      term: '上',
      textbooks: { 英语: '11111111-1111-1111-1111-111111111111' },
    })
    expect(badEdition.status).toBe(400)
    expect(badEdition.body.error.code).toBe('EDITION_NOT_FOUND')
  })
})

describe('权益与内容', () => {
  it('权益 8 项全 true', async () => {
    await api('POST', '/family', {})
    const res = await api('GET', '/entitlement')
    expect(res.body.data.plan).toBe('default')
    expect(Object.keys(res.body.data.features).length).toBe(8)
    expect(Object.values(res.body.data.features).every(Boolean)).toBe(true)
  })

  it('版本列表按学科过滤', async () => {
    const all = await api('GET', '/content/editions')
    expect(all.body.data.items.length).toBe(22)

    const english = await api('GET', '/content/editions?subject=en')
    expect(english.body.data.items.every((e) => e.subject === 'en')).toBe(true)
  })

  it('没有导入内容的年级学期返回空数组', async () => {
    const res = await api('GET', '/content/available-editions?grade=9&term=下')
    expect(res.status).toBe(200)
    expect(res.body.data.items).toEqual([])
  })
})

describe('家庭隔离', () => {
  it('换一个 openid 看不到别人的家庭', async () => {
    await api('POST', '/family', {})
    const other = app.jwt.sign({ sub: 'dev-openid-002' })

    const res = await api('GET', '/family', null, other)
    expect(res.body.data).toBeNull()
  })

  it('不能改别人家的孩子', async () => {
    await api('POST', '/family', {})
    const created = await api('POST', '/children', {
      nickname: '老大',
      grade: 7,
      term: '上',
      textbooks: {},
    })
    const other = app.jwt.sign({ sub: 'dev-openid-002' })

    const res = await api(
      'POST',
      '/children',
      { id: created.body.data.child.id, nickname: '改', grade: 7, term: '上', textbooks: {} },
      other,
    )
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('FAMILY_REQUIRED')
  })
})
