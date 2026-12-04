import { z } from 'zod'

export const childInputSchema = z.object({
  id: z.string().uuid().nullish(),
  nickname: z.string().trim().min(1, '先给孩子取个名字。').max(20, '昵称最多 20 个字'),
  grade: z.number().int().min(1, '年级在 1–9 之间').max(9, '年级在 1–9 之间'),
  term: z.enum(['上', '下'], { errorMap: () => ({ message: '学期只有上和下' }) }),
  // 不传表示不动已有版本（编辑孩子时避免整表覆盖）
  textbooks: z.record(z.string().uuid('版本 id 不对')).optional(),
})

export const familyInputSchema = z.object({
  name: z.string().trim().max(20, '家庭名最多 20 个字').nullish(),
})

export const loginInputSchema = z.object({
  code: z.string().min(1, '缺少登录 code').max(200, '登录 code 太长'),
})

export const textbookQuerySchema = z.object({
  subject: z.enum(['zh', 'ma', 'en', 'mo', 'hi', 'ph', 'ch', 'ge', 'bi']),
  grade: z.coerce.number().int().min(1).max(9),
  term: z.enum(['上', '下']),
})

export const availableQuerySchema = z.object({
  grade: z.coerce.number().int().min(1).max(9),
  term: z.enum(['上', '下']),
})

export const editionsQuerySchema = z.object({
  subject: z.enum(['zh', 'ma', 'en', 'mo', 'hi', 'ph', 'ch', 'ge', 'bi']).optional(),
})

export const unitsQuerySchema = z.object({
  textbookId: z.string().uuid('课本 id 不对'),
})

export const lessonsQuerySchema = z.object({
  textbookId: z.string().uuid('课本 id 不对'),
  unitId: z.string().uuid('单元 id 不对').optional(),
})

export const wordsQuerySchema = z.object({
  lessonId: z.string().uuid('课次 id 不对'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
})

export const finishSchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
  subject: z.enum(['en', 'zh']),
  textbookId: z.string().uuid('课本 id 不对'),
  lessonIds: z
    .array(z.string().uuid('课次 id 不对'))
    .min(1, '至少选一课')
    .max(50, '一次最多 50 课'),
  mode: z.enum(['listen', 'meaning', 'pinyin']),
  inputMode: z.enum(['typing', 'photo']).default('typing'),
  items: z
    .array(
      z.object({
        wordId: z.string().uuid('词条 id 不对'),
        input: z.string().max(200).default(''),
        hinted: z.boolean().default(false),
        skipped: z.boolean().default(false),
      }),
    )
    .min(1, '没有词条')
    .max(200, '一次最多 200 个词'),
})

export const sessionsQuerySchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
  limit: z.coerce.number().int().min(1).max(20).default(3),
})

export const wrongWordsQuerySchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
  subject: z.enum(['en', 'zh']).optional(),
  dueOnly: z.coerce.number().int().min(0).max(1).default(0),
})

export const masteredSchema = z.object({
  mastered: z.boolean(),
})

const subjectEnum = z.enum(['zh', 'ma', 'en', 'mo', 'hi', 'ph', 'ch', 'ge', 'bi'])

export const mistakeInputSchema = z.object({
  id: z.string().uuid('错题 id 不对').nullish(),
  childId: z.string().uuid('孩子 id 不对'),
  subject: subjectEnum,
  images: z.array(z.string().uuid('图片 id 不对')).max(3, '最多 3 张图').default([]),
  stem: z.string().max(2000, '题目文字太长').nullish(),
  myAnswer: z.string().max(500, '我的写法太长').nullish(),
  correctAnswer: z.string().max(500, '正确写法太长').nullish(),
  reasonTag: z.string().trim().min(1, '选一个错因').max(20),
  hint: z.string().max(200, '提示太长').nullish(),
})

export const mistakeListQuerySchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
  status: z.enum(['todo', 'mastered', 'all']).default('todo'),
  subject: subjectEnum.optional(),
  reasonTag: z.string().max(20).optional(),
  q: z.string().max(50).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
})

export const redoSchema = z.object({
  correct: z.boolean(),
})

export const tagInputSchema = z.object({
  id: z.string().uuid('标签 id 不对').nullish(),
  name: z.string().trim().min(1, '标签名不能为空').max(20, '标签最多 20 个字'),
})

export const childQuerySchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
})

export const monthQuerySchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month 要写成 YYYY-MM'),
})

export const rangeQuerySchema = z.object({
  range: z.enum(['week', '30d']).default('week'),
})

export const reviewGradeSchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
  type: z.enum(['word', 'poem', 'wrong']),
  refId: z.string().uuid('内容 id 不对'),
  grade: z.enum(['again', 'hard', 'good']),
})

export const reviewQueueQuerySchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
  limit: z.coerce.number().int().min(1).max(100).default(30),
})

export const finishReviewSchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
  // 本轮实际评过的复习项；为空说明没复习，不计打卡
  itemIds: z.array(z.string().uuid('复习项 id 不对')).max(200).default([]),
})

/** 路径参数里的 id 统一按 uuid 校验，挡掉明显不对的输入 */
export const idParamSchema = z.object({
  id: z.string().uuid('id 不对'),
})

export const poemsQuerySchema = z.object({
  grade: z.coerce.number().int().min(1).max(9),
  term: z.enum(['上', '下']),
})

const gradeTermQuery = {
  grade: z.coerce.number().int().min(1).max(9),
  term: z.enum(['上', '下']),
}

export const cardsOverviewQuerySchema = z.object({
  ...gradeTermQuery,
  childId: z.string().uuid('孩子 id 不对').optional(),
})

export const cardsQuerySchema = z.object({
  subject: z.enum(['zh', 'ma', 'en', 'mo', 'hi', 'ph', 'ch', 'ge', 'bi']),
  ...gradeTermQuery,
  group: z.string().trim().max(30, '分组名太长').optional(),
})

export const cardsSearchQuerySchema = z.object({
  q: z.string().trim().min(1, '搜索词不能为空').max(30, '搜索词太长'),
  limit: z.coerce.number().int().min(1).max(50).default(50),
})

export const cardDetailQuerySchema = z.object({
  childId: z.string().uuid('孩子 id 不对').optional(),
})

export const cardFavoriteBodySchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
})

export const cardFavoriteQuerySchema = z.object({
  childId: z.string().uuid('孩子 id 不对'),
})
