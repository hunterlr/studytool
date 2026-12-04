import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { config } from '../config.js'
import { badRequest, notFound } from '../lib/errors.js'
import { familyRequired } from '../lib/errors.js'
import { findMember } from './family.js'

const ALLOWED = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const MAX_SIZE = 10 * 1024 * 1024

/** 按文件头识别真实图片类型，mimetype 可以伪造 */
const MAGIC = [
  {
    mime: 'image/jpeg',
    check: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    mime: 'image/png',
    check: (buf) =>
      buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: 'image/webp',
    check: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('latin1') === 'RIFF' &&
      buf.subarray(8, 12).toString('latin1') === 'WEBP',
  },
]

export function uploadRoot() {
  return path.resolve(config.uploadDir)
}

async function sniffImage(abs) {
  const handle = await fsp.open(abs, 'r')
  try {
    const buf = Buffer.alloc(12)
    const { bytesRead } = await handle.read(buf, 0, 12, 0)
    return MAGIC.find((item) => item.check(buf.subarray(0, bytesRead))) || null
  } finally {
    await handle.close()
  }
}

export async function saveUpload(prisma, openid, file) {
  const member = await findMember(prisma, openid)
  if (!member) throw familyRequired()

  const ext = ALLOWED[file.mimetype]
  if (!ext) throw badRequest('只收 jpg、png、webp 图片')
  const declared = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype

  const dir = path.join(uploadRoot(), 'family', member.familyId)
  fs.mkdirSync(dir, { recursive: true })

  const name = `${crypto.randomUUID()}.${ext}`
  const abs = path.join(dir, name)

  try {
    await pipeline(file.file, fs.createWriteStream(abs))

    if (file.file.truncated) throw badRequest('图片太大，最多 10MB')

    const stat = await fsp.stat(abs)
    if (!stat.size) throw badRequest('图片是空的')

    const sniffed = await sniffImage(abs)
    if (!sniffed || sniffed.mime !== declared) {
      throw badRequest('文件内容不像图片，只收 jpg、png、webp')
    }

    const row = await prisma.mistakeFile.create({
      data: {
        familyId: member.familyId,
        kind: 'mistake',
        path: `family/${member.familyId}/${name}`,
        mime: declared,
        size: stat.size,
      },
    })

    return { id: row.id, path: row.path, mime: row.mime, size: row.size }
  } catch (err) {
    // 流中断、超限、校验失败都要把半截文件清掉
    await fsp.unlink(abs).catch(() => {})
    throw err
  }
}

export async function getFileForRead(prisma, openid, id) {
  const member = await findMember(prisma, openid)
  // 没有家庭或不是本家庭，一律当作不存在，不透露文件有没有
  if (!member) throw notFound('图片不存在')

  const row = await prisma.mistakeFile.findFirst({
    where: { id, familyId: member.familyId },
  })
  if (!row) throw notFound('图片不存在')

  const abs = path.join(uploadRoot(), row.path)
  if (!fs.existsSync(abs)) throw notFound('图片不存在')
  return { row, abs }
}

/** 一个文件是否还被某道未删除的错题引用 */
async function isReferenced(prisma, familyId, fileId) {
  const count = await prisma.mistake.count({
    where: { familyId, deleted: false, images: { array_contains: fileId } },
  })
  return count > 0
}

/** 删错题/编辑去掉图片时用：只删没有其它错题引用的文件，删不掉也不影响主流程 */
export async function removeFilesIfUnreferenced(prisma, familyId, fileIds) {
  if (!fileIds?.length) return 0

  const rows = await prisma.mistakeFile.findMany({
    where: { id: { in: [...new Set(fileIds)] }, familyId },
  })

  let removed = 0
  for (const row of rows) {
    if (await isReferenced(prisma, familyId, row.id)) continue
    await prisma.mistakeFile.delete({ where: { id: row.id } }).catch(() => {})
    await fsp.unlink(path.join(uploadRoot(), row.path)).catch(() => {})
    removed += 1
  }
  return removed
}

/**
 * 清理没人引用的图片：上传后放弃录入、编辑换图留下的孤儿。
 * 只清早于 olderThanMs 的文件，避免刚传上来还没保存的图被误删。
 */
export async function cleanupOrphanFiles(prisma, { olderThanMs = 24 * 60 * 60 * 1000 } = {}) {
  const cutoff = new Date(Date.now() - olderThanMs)
  const rows = await prisma.mistakeFile.findMany({
    where: { createdAt: { lt: cutoff } },
    select: { id: true, familyId: true, path: true },
  })

  let removed = 0
  for (const row of rows) {
    if (await isReferenced(prisma, row.familyId, row.id)) continue
    await prisma.mistakeFile.delete({ where: { id: row.id } }).catch(() => {})
    await fsp.unlink(path.join(uploadRoot(), row.path)).catch(() => {})
    removed += 1
  }
  return { scanned: rows.length, removed }
}

export const FILE_LIMITS = { fileSize: MAX_SIZE, files: 1 }
