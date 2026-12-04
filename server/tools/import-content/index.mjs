// 内容导入：按 90 文档 C 节的 words.json 写入 st_textbooks / st_units / st_lessons / st_words
// 用法：node tools/import-content/index.mjs --file ../data/words.sample.json --revision "2024 秋版" --by 家长
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const USAGE = `用法：
  node tools/import-content/index.mjs --file <words.json> --revision "<版次>" [--by <校对人>]
      [--title <课本名>] [--audio-dir <音频目录>] [--dry-run]
  node tools/import-content/index.mjs --file <poems.json> --type poems [--by <校对人>] [--dry-run]
  node tools/import-content/index.mjs --file <cards.json> --type cards [--by <校对人>] [--dry-run]`

function parseArgs(argv) {
  const args = { dryRun: false }
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i]
    const next = () => {
      const v = argv[i + 1]
      if (v === undefined || v.startsWith('--')) throw new Error(`${key} 后面缺少值`)
      i += 1
      return v
    }
    if (key === '--file') args.file = next()
    else if (key === '--revision') args.revision = next()
    else if (key === '--by') args.by = next()
    else if (key === '--title') args.title = next()
    else if (key === '--type') args.type = next()
    else if (key === '--audio-dir') args.audioDir = next()
    else if (key === '--dry-run') args.dryRun = true
    else if (key === '--help' || key === '-h') {
      console.log(USAGE)
      process.exit(0)
    } else {
      throw new Error(`不认识的参数：${key}`)
    }
  }
  return args
}

const SUBJECT_NAMES = {
  zh: '语文',
  ma: '数学',
  en: '英语',
  mo: '道德与法治',
  hi: '历史',
  ph: '物理',
  ch: '化学',
  ge: '地理',
  bi: '生物',
}

const GRADE_NAMES = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

class ImportError extends Error {}

function fail(message) {
  throw new ImportError(message)
}

/** 极简 CSV：支持双引号包裹、逗号在引号内、"" 转义 */
function parseCsv(text) {
  const rows = []
  let field = ''
  let row = []
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') inQuotes = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }

  const header = rows.shift()
  if (!header) return []
  const keys = header.map((h) => h.trim())
  const result = []
  for (const cells of rows) {
    if (!cells.length || (cells.length === 1 && !cells[0].trim())) continue
    const item = {}
    keys.forEach((key, index) => {
      item[key] = (cells[index] ?? '').trim()
    })
    if (item.grade) item.grade = Number(item.grade)
    if (item.order) item.order = Number(item.order)
    if (typeof item.answers === 'string') {
      item.answers = item.answers ? item.answers.split('|').map((s) => s.trim()).filter(Boolean) : []
    }
    result.push(item)
  }
  return result
}

function readRows(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  if (file.toLowerCase().endsWith('.csv')) return parseCsv(raw)
  try {
    return JSON.parse(raw)
  } catch (err) {
    fail(`JSON 解析不了：${err.message}`)
  }
}

function validateRows(rows) {
  if (!Array.isArray(rows) || !rows.length) fail('文件里要是非空数组')

  const seenOrders = new Map()

  return rows.map((row, index) => {
    const at = `第 ${index + 1} 条`
    if (!SUBJECT_NAMES[row.subject]) fail(`${at} subject 只能是 ${Object.keys(SUBJECT_NAMES).join('/')}`)
    if (!row.edition || !String(row.edition).trim()) fail(`${at} 缺 edition`)
    if (!Number.isInteger(row.grade) || row.grade < 1 || row.grade > 9) fail(`${at} grade 要在 1–9`)
    if (!['上', '下'].includes(row.term)) fail(`${at} term 只能是 上/下`)
    if (!row.unit || !String(row.unit).trim()) fail(`${at} 缺 unit`)
    if (!row.lesson || !String(row.lesson).trim()) fail(`${at} 缺 lesson`)
    if (!Number.isInteger(row.order)) fail(`${at} order 要是整数`)
    if (!row.text || !String(row.text).trim()) fail(`${at} 缺 text`)
    if (row.subject === 'en' && typeof row.answers !== 'undefined' && !Array.isArray(row.answers)) {
      fail(`${at} answers 要是数组`)
    }
    if (row.audio) {
      const audio = String(row.audio)
      if (audio !== path.basename(audio) || audio.includes('..')) {
        fail(`${at} audio 只能是文件名，不能带路径`)
      }
    }

    const unit = String(row.unit).trim()
    const lesson = String(row.lesson).trim()
    const key = [row.subject, row.edition, row.grade, row.term, unit, lesson].join('|')
    const orders = seenOrders.get(key) || new Set()
    if (orders.has(row.order)) fail(`${at} 同一课次里 order 重复：${row.order}`)
    orders.add(row.order)
    seenOrders.set(key, orders)

    return {
      ...row,
      edition: String(row.edition).trim(),
      unit,
      lesson,
      text: String(row.text).trim(),
      pinyin: row.pinyin ? String(row.pinyin).trim() : null,
      phonetic: row.phonetic ? String(row.phonetic).trim() : null,
      meaning: row.meaning ? String(row.meaning).trim() : null,
      sentence: row.sentence ? String(row.sentence).trim() : null,
      hint: row.hint ? String(row.hint).trim() : null,
    }
  })
}

function groupRows(rows) {
  const books = new Map()
  for (const row of rows) {
    const key = [row.subject, row.edition, row.grade, row.term].join('|')
    if (!books.has(key)) {
      books.set(key, {
        subject: row.subject,
        editionName: row.edition,
        grade: row.grade,
        term: row.term,
        rows: [],
      })
    }
    books.get(key).rows.push(row)
  }
  return [...books.values()]
}

/** 按出现顺序给单元、课次编号，并整理成课次 -> 词条 */
function buildTree(bookRows) {
  const units = []
  const unitIndex = new Map()
  for (const row of bookRows) {
    let unit = unitIndex.get(row.unit)
    if (!unit) {
      unit = { title: row.unit, no: units.length + 1, lessons: [], lessonIndex: new Map() }
      units.push(unit)
      unitIndex.set(row.unit, unit)
    }
    let lesson = unit.lessonIndex.get(row.lesson)
    if (!lesson) {
      lesson = { title: row.lesson, no: unit.lessons.length + 1, rows: [] }
      unit.lessons.push(lesson)
      unit.lessonIndex.set(row.lesson, lesson)
    }
    lesson.rows.push(row)
  }
  for (const unit of units) unit.lessons.forEach((l) => l.rows.sort((a, b) => a.order - b.order))
  return units
}

function audioTargetDir() {
  return path.resolve(process.env.UPLOAD_DIR || './uploads', 'public/audio')
}

/** 写库前先看一眼音频齐不齐，缺的只提示，不阻断导入 */
function checkAudio(audioDir, rows) {
  if (!audioDir) return []
  const missing = []
  for (const row of rows) {
    if (!row.audio) continue
    if (!fs.existsSync(path.join(audioDir, row.audio))) missing.push(row.audio)
  }
  return [...new Set(missing)]
}

function copyAudio(audioDir, name) {
  if (!audioDir || !name) return null
  const from = path.join(audioDir, name)
  if (!fs.existsSync(from)) return null
  const targetDir = audioTargetDir()
  fs.mkdirSync(targetDir, { recursive: true })
  fs.copyFileSync(from, path.join(targetDir, name))
  return `/files/public/audio/${name}`
}

function toArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean)
  if (typeof value === 'string' && value.trim()) {
    return value.split('|').map((s) => s.trim()).filter(Boolean)
  }
  return []
}

function validatePoems(rows) {
  if (!Array.isArray(rows) || !rows.length) fail('文件里要是非空数组')

  return rows.map((row, index) => {
    const at = `第 ${index + 1} 首`
    if (!row.title) fail(`${at} 缺 title`)
    if (!Number.isInteger(row.grade) || row.grade < 1 || row.grade > 9) fail(`${at} grade 要在 1–9`)
    if (!['上', '下'].includes(row.term)) fail(`${at} term 只能是 上/下`)

    const lines = toArray(row.lines)
    if (!lines.length) fail(`${at} 缺 lines`)
    return {
      title: String(row.title).trim(),
      author: row.author ? String(row.author).trim() : null,
      grade: row.grade,
      term: row.term,
      lines,
      keywords: toArray(row.keywords),
    }
  })
}

async function importPoems(args) {
  const rows = validatePoems(readRows(args.file))
  let created = 0
  let reused = 0

  for (const row of rows) {
    const existing = await prisma.poem.findFirst({
      where: { title: row.title, grade: row.grade, term: row.term },
    })

    if (existing) {
      reused += 1
      if (!args.dryRun) {
        await prisma.poem.update({
          where: { id: existing.id },
          data: { author: row.author, lines: row.lines, keywords: row.keywords },
        })
      }
    } else {
      created += 1
      if (!args.dryRun) {
        await prisma.poem.create({ data: row })
      }
    }
  }

  if (!args.dryRun) {
    await prisma.importLog.create({
      data: {
        file: path.basename(args.file),
        target: 'poems',
        textbookTitle: '古诗文',
        count: rows.length,
        by: args.by || '未署名',
      },
    })
  }

  console.log(args.dryRun ? '预演结果（未写库）：' : '导入完成：')
  console.log(`- 古诗文 ${rows.length} 首（新建 ${created}，复用 ${reused}）`)
}

const CARD_CATEGORIES = ['知识卡', '语法卡', '方法卡', '素材卡', '汇总表']

function validateCards(rows) {
  if (!Array.isArray(rows) || !rows.length) fail('文件里要是非空数组')

  return rows.map((row, index) => {
    const at = `第 ${index + 1} 张`
    if (!SUBJECT_NAMES[row.subject]) fail(`${at} subject 要是 ${Object.keys(SUBJECT_NAMES).join('/')}`)
    if (!Number.isInteger(row.grade) || row.grade < 1 || row.grade > 9) fail(`${at} grade 要在 1–9`)
    if (!['上', '下'].includes(row.term)) fail(`${at} term 只能是 上/下`)
    if (!row.title) fail(`${at} 缺 title`)
    if (!row.summary) fail(`${at} 缺 summary`)
    if (!CARD_CATEGORIES.includes(row.category)) fail(`${at} category 要是 ${CARD_CATEGORIES.join('/')}`)
    if (!row.unit) fail(`${at} 缺 unit（主题分组）`)

    const body = Array.isArray(row.body) ? row.body : fail(`${at} body 要是数组`)
    body.forEach((block, bi) => {
      const bat = `${at} 正文第 ${bi + 1} 块`
      if (block.type === 'text' && !block.text) fail(`${bat} text 缺内容`)
      else if (block.type === 'list' && (!Array.isArray(block.items) || !block.items.length)) fail(`${bat} list 缺 items`)
      else if (block.type === 'table') {
        if (!Array.isArray(block.header) || !block.header.length) fail(`${bat} table 缺 header`)
        if (!Array.isArray(block.rows) || !block.rows.length) fail(`${bat} table 缺 rows`)
        block.rows.forEach((cells) => {
          if (!Array.isArray(cells) || cells.length !== block.header.length) fail(`${bat} 每行要和表头列数一致`)
        })
      } else if (block.type === 'image' && !block.path) fail(`${bat} image 缺 path`)
      else if (!['text', 'list', 'table', 'image'].includes(block.type)) fail(`${bat} 类型只能是 text/list/table/image`)
    })

    return {
      subject: row.subject,
      grade: row.grade,
      term: row.term,
      unit: String(row.unit).trim(),
      category: row.category,
      title: String(row.title).trim(),
      summary: String(row.summary).trim(),
      body,
      keywords: toArray(row.keywords),
      order: Number.isInteger(row.order) ? row.order : 0,
    }
  })
}

async function importCards(args) {
  const rows = validateCards(readRows(args.file))
  let created = 0
  let reused = 0

  for (const row of rows) {
    const where = {
      subject_grade_term_title: {
        subject: row.subject,
        grade: row.grade,
        term: row.term,
        title: row.title,
      },
    }
    const existing = await prisma.card.findUnique({ where })
    if (existing) {
      reused += 1
      if (!args.dryRun) await prisma.card.update({ where, data: row })
    } else {
      created += 1
      if (!args.dryRun) await prisma.card.create({ data: row })
    }
  }

  if (!args.dryRun) {
    await prisma.importLog.create({
      data: {
        file: path.basename(args.file),
        target: 'cards',
        textbookTitle: '速查卡',
        count: rows.length,
        by: args.by || '未署名',
      },
    })
  }

  console.log(args.dryRun ? '预演结果（未写库）：' : '导入完成：')
  console.log(`- 速查卡 ${rows.length} 张（新建 ${created}，复用 ${reused}）`)
}

/**
 * 同步一个课次的词条：已有的更新（保留 id），缺的新建，多余的删掉。
 * 多余词条如果被错词或复习项引用，保留不动，避免把孩子的记录变成孤儿。
 */
async function syncLessonWords(tx, { lessonId, textbookId, rows, audioDir }) {
  const existing = await tx.word.findMany({ where: { lessonId } })
  const byOrder = new Map(existing.map((word) => [word.order, word]))
  const kept = new Set()
  let created = 0
  let updated = 0

  for (const row of rows) {
    const hit =
      byOrder.get(row.order) ||
      existing.find((word) => !kept.has(word.id) && word.text === row.text) ||
      null

    const audioPath = hit?.audioPath ?? null
    const copied = row.audio ? copyAudio(audioDir, row.audio) : null
    if (copied) audioPath = copied

    const data = {
      lessonId,
      textbookId,
      subject: row.subject,
      order: row.order,
      text: row.text,
      pinyin: row.pinyin ?? null,
      phonetic: row.phonetic ?? null,
      meaning: row.meaning ?? null,
      sentence: row.sentence ?? null,
      answers: row.answers ?? [],
      hint: row.hint ?? null,
      audioPath,
    }

    if (hit) {
      await tx.word.update({ where: { id: hit.id }, data })
      kept.add(hit.id)
      updated += 1
    } else {
      await tx.word.create({ data })
      created += 1
    }
  }

  let removed = 0
  let keptStale = 0
  for (const word of existing) {
    if (kept.has(word.id)) continue
    const [wrongRefs, reviewRefs] = await Promise.all([
      tx.wrongWord.count({ where: { wordId: word.id } }),
      tx.reviewItem.count({ where: { itemType: 'word', refId: word.id } }),
    ])
    if (wrongRefs || reviewRefs) {
      keptStale += 1
      continue
    }
    await tx.word.delete({ where: { id: word.id } })
    removed += 1
  }

  const wordCount = await tx.word.count({ where: { lessonId } })
  await tx.lesson.update({ where: { id: lessonId }, data: { wordCount } })

  return { created, updated, removed, keptStale }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.file) fail('缺 --file')

  const type = args.type || 'words'
  if (type === 'poems') {
    await importPoems(args)
    return
  }
  if (type === 'cards') {
    await importCards(args)
    return
  }
  if (type !== 'words') fail('--type 只能是 words、poems 或 cards')

  if (!args.revision) fail('缺 --revision（90 的 words.json 没有版次，必须补）')

  const rows = validateRows(readRows(args.file))
  const books = groupRows(rows)
  const summary = []
  let wordCreated = 0
  let wordUpdated = 0
  let wordRemoved = 0
  let staleKept = 0

  // 先确认所有课本的版本都存在，再动库；否则前面写了一半才发现后面缺版本
  const editions = await prisma.edition.findMany({
    select: { id: true, subject: true, name: true },
  })
  for (const book of books) {
    const hit = editions.find((e) => e.subject === book.subject && e.name === book.editionName)
    if (hit) continue
    const options = editions.filter((e) => e.subject === book.subject).map((e) => e.name)
    fail(
      `st_editions 里没有「${book.editionName}」（${SUBJECT_NAMES[book.subject]}）。现有：${
        options.join('、') || '（无）'
      }`,
    )
  }

  const missingAudio = checkAudio(args.audioDir, rows)

  for (const book of books) {
    const subjectName = SUBJECT_NAMES[book.subject]
    const edition = editions.find((e) => e.subject === book.subject && e.name === book.editionName)

    const title =
      args.title ||
      `${subjectName}·${GRADE_NAMES[book.grade - 1]}年级·${book.term}·${edition.name}`

    const where = {
      subject: book.subject,
      editionId: edition.id,
      grade: book.grade,
      term: book.term,
      revision: args.revision,
    }

    const existing = await prisma.textbook.findFirst({ where })
    const units = buildTree(book.rows)
    const wordTotal = book.rows.length

    if (args.dryRun) {
      summary.push({
        title,
        textbook: existing ? '复用' : '新建',
        units: units.length,
        lessons: units.reduce((n, u) => n + u.lessons.length, 0),
        words: wordTotal,
      })
      continue
    }

    const textbook = existing || (await prisma.textbook.create({ data: { ...where, title } }))
    // 标题按规则变了（或传了 --title）时同步，避免同一本书两个叫法
    if (existing && existing.title !== title) {
      await prisma.textbook.update({ where: { id: existing.id }, data: { title } })
    }

    let unitCreated = 0
    let lessonCreated = 0
    // 分多个文件导入同一本书时，编号接着已有的往下排，不要每个文件都从 1 开始
    const unitMax = await prisma.unit.aggregate({
      where: { textbookId: textbook.id },
      _max: { no: true },
    })
    let nextUnitNo = (unitMax._max.no || 0) + 1

    for (const unit of units) {
      let unitRow = await prisma.unit.findFirst({
        where: { textbookId: textbook.id, title: unit.title },
      })
      if (!unitRow) {
        unitRow = await prisma.unit.create({
          data: { textbookId: textbook.id, title: unit.title, no: nextUnitNo },
        })
        nextUnitNo += 1
        unitCreated += 1
      }

      const lessonMax = await prisma.lesson.aggregate({
        where: { unitId: unitRow.id },
        _max: { no: true },
      })
      let nextLessonNo = (lessonMax._max.no || 0) + 1

      for (const lesson of unit.lessons) {
        let lessonRow = await prisma.lesson.findFirst({
          where: { unitId: unitRow.id, title: lesson.title },
        })
        if (!lessonRow) {
          lessonRow = await prisma.lesson.create({
            data: {
              textbookId: textbook.id,
              unitId: unitRow.id,
              title: lesson.title,
              no: nextLessonNo,
            },
          })
          nextLessonNo += 1
          lessonCreated += 1
        }

        const lessonId = lessonRow.id
        // 按 order（找不到再按 text）对齐已有词条，保住 word id；错词、复习项才不会变孤儿
        const stat = await prisma.$transaction((tx) =>
          syncLessonWords(tx, {
            lessonId,
            textbookId: textbook.id,
            rows: lesson.rows,
            audioDir: args.audioDir,
          }),
        )
        wordCreated += stat.created
        wordUpdated += stat.updated
        wordRemoved += stat.removed
        staleKept += stat.keptStale
      }
    }

    await prisma.importLog.create({
      data: {
        file: path.basename(args.file),
        target: 'words',
        textbookTitle: title,
        count: wordTotal,
        by: args.by || '未署名',
      },
    })

    summary.push({
      title,
      textbook: existing ? '复用' : '新建',
      units: unitCreated,
      lessons: lessonCreated,
      words: wordTotal,
    })
  }

  console.log(args.dryRun ? '预演结果（未写库）：' : '导入完成：')
  for (const s of summary) {
    if (args.dryRun) {
      console.log(
        `- ${s.title}：课本${s.textbook}，涉及单元 ${s.units}、课次 ${s.lessons}、词条 ${s.words}`,
      )
    } else {
      console.log(
        `- ${s.title}：课本${s.textbook}，新增单元 ${s.units}，新增课次 ${s.lessons}，词条 ${s.words}`,
      )
    }
  }
  if (!args.dryRun) {
    console.log(
      `- 词条变化：新建 ${wordCreated}，更新 ${wordUpdated}，清理 ${wordRemoved}，因被引用保留 ${staleKept}`,
    )
  }
  if (missingAudio.length) {
    console.log(`- 提醒：有 ${missingAudio.length} 个音频文件没找到（${missingAudio.slice(0, 5).join('、')}${missingAudio.length > 5 ? '…' : ''}）`)
  }
}

main()
  .catch((err) => {
    if (err instanceof ImportError) {
      console.error(`导入失败：${err.message}`)
    } else {
      console.error('导入异常：', err)
    }
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
