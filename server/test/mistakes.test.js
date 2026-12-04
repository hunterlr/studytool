import fs from 'node:fs'
import path from 'node:path'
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
const UPLOAD_DIR = path.resolve('./uploads-test')

let app
let base
let token
let childId

async function api(method, url, payload, authToken = token) {
  const res = await app.inject({
    method,
    url: `/api/v1${url}`,
    headers: authToken ? { authorization: `Bearer ${authToken}` } : {},
    payload,
  })
  return { status: res.statusCode, body: res.json() }
}

// 真的 JPEG 文件头，别让魔数校验把测试挡在外面
const JPEG_HEAD = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])
const IMAGE_BYTES = Buffer.concat([JPEG_HEAD, Buffer.from('fake-image-bytes')])

async function uploadImage(authToken = token, type = 'image/jpeg') {
  const form = new FormData()
  form.append('file', new Blob([IMAGE_BYTES], { type }), 'a.jpg')
  const res = await fetch(`${base}/api/v1/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${authToken}` },
    body: form,
  })
  return { status: res.status, body: await res.json() }
}

function isBeijingMidnight(ms) {
  const bj = new Date(ms + 8 * 60 * 60 * 1000)
  return bj.getUTCHours() === 0 && bj.getUTCMinutes() === 0
}

function newMistake(overrides = {}) {
  return {
    childId,
    subject: 'en',
    images: [],
    stem: '选择正确的介词',
    myAnswer: 'in',
    correctAnswer: 'on',
    reasonTag: '概念不清',
    hint: '看桌面和书的关系',
    ...overrides,
  }
}

beforeAll(async () => {
  app = await buildApp({ logger: false })
  await app.ready()
  base = await app.listen({ port: 0, host: '127.0.0.1' })
})

afterAll(async () => {
  await app.close()
})

beforeEach(async () => {
  await app.prisma.mistake.deleteMany()
  await app.prisma.mistakeFile.deleteMany()
  await app.prisma.reasonTag.deleteMany()
  await app.prisma.dictationSession.deleteMany()
  await app.prisma.wrongWord.deleteMany()
  await app.prisma.entitlement.deleteMany()
  await app.prisma.member.deleteMany()
  await app.prisma.child.deleteMany()
  await app.prisma.family.deleteMany()
  fs.rmSync(UPLOAD_DIR, { recursive: true, force: true })

  token = app.jwt.sign({ sub: OPENID })
  await api('POST', '/family', {})
  const child = await api('POST', '/children', {
    nickname: '老大',
    grade: 7,
    term: '上',
    textbooks: {},
  })
  childId = child.body.data.child.id
})

describe('图片上传与下载', () => {
  it('上传后能原样下载', async () => {
    const up = await uploadImage()
    expect(up.status).toBe(200)
    expect(up.body.data.id).toBeTruthy()

    const res = await fetch(`${base}/api/v1/files/${up.body.data.id}`, {
      headers: { authorization: `Bearer ${token}` },
    })
    expect(res.status).toBe(200)
    const buf = Buffer.from(await res.arrayBuffer())
    expect(buf.equals(IMAGE_BYTES)).toBe(true)
  })

  it('别的家庭下载不到', async () => {
    const up = await uploadImage()
    const other = app.jwt.sign({ sub: 'dev-openid-002' })
    const res = await fetch(`${base}/api/v1/files/${up.body.data.id}`, {
      headers: { authorization: `Bearer ${other}` },
    })
    expect(res.status).toBe(404)
  })

  it('非图片类型被拒', async () => {
    const res = await uploadImage(token, 'application/pdf')
    expect(res.status).toBe(400)
  })
})

describe('错题录入与编辑', () => {
  it('带两张图保存，列表里可重做', async () => {
    const a = await uploadImage()
    const b = await uploadImage()
    const saved = await api('POST', '/mistakes', newMistake({ images: [a.body.data.id, b.body.data.id] }))
    expect(saved.status).toBe(200)
    expect(saved.body.data.mistake.images.length).toBe(2)
    expect(saved.body.data.mistake.status).toBe('todo')

    const list = await api('GET', `/mistakes?childId=${childId}`)
    expect(list.body.data.items.length).toBe(1)
    expect(list.body.data.meta).toMatchObject({ total: 1, due: 1, mastered: 0 })
  })

  it('超过三张图被拒', async () => {
    const ids = []
    for (let i = 0; i < 4; i += 1) {
      const up = await uploadImage()
      ids.push(up.body.data.id)
    }
    const res = await api('POST', '/mistakes', newMistake({ images: ids }))
    expect(res.status).toBe(400)
  })

  it('错因不在标签里被拒', async () => {
    const res = await api('POST', '/mistakes', newMistake({ reasonTag: '随便写的' }))
    expect(res.status).toBe(400)
  })

  it('编辑不动状态与重做记录', async () => {
    const created = await api('POST', '/mistakes', newMistake())
    const id = created.body.data.mistake.id
    await api('POST', `/mistakes/${id}/redo`, { correct: true })

    const edited = await api('POST', '/mistakes', newMistake({ id, stem: '改过的题目' }))
    expect(edited.body.data.mistake.stem).toBe('改过的题目')
    expect(edited.body.data.mistake.redoStreak).toBe(1)
    expect(edited.body.data.mistake.status).toBe('todo')
    expect(edited.body.data.mistake.redoLog.length).toBe(1)
  })
})

describe('重做状态机', () => {
  it('没做对是 3 天后', async () => {
    const created = await api('POST', '/mistakes', newMistake())
    const id = created.body.data.mistake.id

    const res = await api('POST', `/mistakes/${id}/redo`, { correct: false })
    const due = res.body.data.mistake.dueAt
    const days = (due - Date.now()) / 86400000
    // 到期时间改成北京时间自然日 0 点，不再按小时加
    expect(isBeijingMidnight(due)).toBe(true)
    expect(days).toBeGreaterThan(1.9)
    expect(days).toBeLessThan(3.05)
    expect(res.body.data.mistake.redoStreak).toBe(0)
  })

  it('做对一次 7 天后，连对两次进已掌握', async () => {
    const created = await api('POST', '/mistakes', newMistake())
    const id = created.body.data.mistake.id

    const first = await api('POST', `/mistakes/${id}/redo`, { correct: true })
    const firstDays = (first.body.data.mistake.dueAt - Date.now()) / 86400000
    expect(isBeijingMidnight(first.body.data.mistake.dueAt)).toBe(true)
    expect(firstDays).toBeGreaterThan(5.9)
    expect(firstDays).toBeLessThan(7.05)
    expect(first.body.data.mistake.redoStreak).toBe(1)

    const second = await api('POST', `/mistakes/${id}/redo`, { correct: true })
    expect(second.body.data.mistake.status).toBe('mastered')
    expect(second.body.data.mistake.dueAt).toBeNull()
  })

  it('已掌握点再练回到待重做', async () => {
    const created = await api('POST', '/mistakes', newMistake())
    const id = created.body.data.mistake.id
    await api('POST', `/mistakes/${id}/redo`, { correct: true })
    await api('POST', `/mistakes/${id}/redo`, { correct: true })

    const res = await api('POST', `/mistakes/${id}/retry`)
    expect(res.body.data.mistake.status).toBe('todo')
    expect(res.body.data.mistake.redoStreak).toBe(0)
    expect(res.body.data.mistake.dueAt).toBeLessThanOrEqual(Date.now() + 1000)
  })

  it('已掌握后再重做被拒', async () => {
    const created = await api('POST', '/mistakes', newMistake())
    const id = created.body.data.mistake.id
    await api('POST', `/mistakes/${id}/redo`, { correct: true })
    await api('POST', `/mistakes/${id}/redo`, { correct: true })

    const res = await api('POST', `/mistakes/${id}/redo`, { correct: true })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION')
  })

  it('错题 id 不是 uuid 直接 400', async () => {
    const res = await api('GET', '/mistakes/not-a-uuid')
    expect(res.status).toBe(400)
  })
})

describe('删除与筛选', () => {
  it('删除后记录和磁盘文件都没了', async () => {
    const up = await uploadImage()
    const fileId = up.body.data.id
    const created = await api('POST', '/mistakes', newMistake({ images: [fileId] }))
    const id = created.body.data.mistake.id

    const row = await app.prisma.mistakeFile.findUnique({ where: { id: fileId } })
    const abs = path.join(UPLOAD_DIR, row.path)
    expect(fs.existsSync(abs)).toBe(true)

    const del = await api('DELETE', `/mistakes/${id}`)
    expect(del.status).toBe(200)

    expect(await app.prisma.mistakeFile.count({ where: { id: fileId } })).toBe(0)
    expect(fs.existsSync(abs)).toBe(false)
    expect(await app.prisma.mistake.count({ where: { id } })).toBe(1) // 软删，行还在
    const list = await api('GET', `/mistakes?childId=${childId}`)
    expect(list.body.data.items.length).toBe(0)
  })

  it('同一张图挂在两道题上，删一道不误删文件', async () => {
    const up = await uploadImage()
    const fileId = up.body.data.id
    const a = await api('POST', '/mistakes', newMistake({ images: [fileId] }))
    const b = await api('POST', '/mistakes', newMistake({ images: [fileId] }))

    const row = await app.prisma.mistakeFile.findUnique({ where: { id: fileId } })
    const abs = path.join(UPLOAD_DIR, row.path)
    expect(fs.existsSync(abs)).toBe(true)

    await api('DELETE', `/mistakes/${a.body.data.mistake.id}`)
    // 还被另一道题引用，文件要留着
    expect(await app.prisma.mistakeFile.count({ where: { id: fileId } })).toBe(1)
    expect(fs.existsSync(abs)).toBe(true)

    await api('DELETE', `/mistakes/${b.body.data.mistake.id}`)
    expect(await app.prisma.mistakeFile.count({ where: { id: fileId } })).toBe(0)
    expect(fs.existsSync(abs)).toBe(false)
  })

  it('按状态、学科、错因、关键字筛选', async () => {
    await api('POST', '/mistakes', newMistake({ subject: 'en', stem: '介词填空' }))
    const math = await api('POST', '/mistakes', newMistake({ subject: 'ma', stem: '解方程', reasonTag: '计算失误' }))
    await api('POST', `/mistakes/${math.body.data.mistake.id}/redo`, { correct: true })
    await api('POST', `/mistakes/${math.body.data.mistake.id}/redo`, { correct: true })

    const todo = await api('GET', `/mistakes?childId=${childId}&status=todo`)
    expect(todo.body.data.items.length).toBe(1)

    const mastered = await api('GET', `/mistakes?childId=${childId}&status=mastered`)
    expect(mastered.body.data.items.length).toBe(1)

    const bySubject = await api('GET', `/mistakes?childId=${childId}&status=all&subject=ma`)
    expect(bySubject.body.data.items.length).toBe(1)

    const byTag = await api('GET', `/mistakes?childId=${childId}&status=all&reasonTag=计算失误`)
    expect(byTag.body.data.items.length).toBe(1)

    const byQ = await api('GET', `/mistakes?childId=${childId}&status=all&q=方程`)
    expect(byQ.body.data.items.length).toBe(1)

    const meta = await api('GET', `/mistakes?childId=${childId}`)
    expect(meta.body.data.meta).toMatchObject({ total: 2, due: 1, mastered: 1 })
  })
})

describe('错因标签', () => {
  it('首次访问自动建六个，再访问不重复', async () => {
    const first = await api('GET', '/reason-tags')
    expect(first.body.data.items.length).toBe(6)
    expect(first.body.data.items.map((t) => t.name)).toContain('概念不清')

    const second = await api('GET', '/reason-tags')
    expect(second.body.data.items.length).toBe(6)
  })

  it('新增和改名', async () => {
    await api('GET', '/reason-tags')
    const created = await api('POST', '/reason-tags', { name: '单位漏写' })
    expect(created.status).toBe(200)

    const renamed = await api('POST', '/reason-tags', {
      id: created.body.data.tag.id,
      name: '单位写错',
    })
    expect(renamed.body.data.tag.name).toBe('单位写错')

    const list = await api('GET', '/reason-tags')
    expect(list.body.data.items.map((t) => t.name)).toContain('单位写错')
  })

  it('重名被拒', async () => {
    await api('GET', '/reason-tags')
    const res = await api('POST', '/reason-tags', { name: '概念不清' })
    expect(res.status).toBe(400)
  })

  it('改名后旧错题跟着改，编辑不再报标签不存在', async () => {
    await api('GET', '/reason-tags')
    const created = await api('POST', '/mistakes', newMistake())
    const id = created.body.data.mistake.id

    const tags = await api('GET', '/reason-tags')
    const tag = tags.body.data.items.find((t) => t.name === '概念不清')
    await api('POST', '/reason-tags', { id: tag.id, name: '概念没懂' })

    const detail = await api('GET', `/mistakes/${id}`)
    expect(detail.body.data.mistake.reasonTag).toBe('概念没懂')

    const edited = await api('POST', '/mistakes', newMistake({ id, reasonTag: '概念没懂' }))
    expect(edited.status).toBe(200)
  })
})
