import { useReviewStore } from '../store/review'

/**
 * 一轮复习按「单词 → 古诗文 → 错词」顺序推进；
 * 全部走完就记一次打卡，回背诵首页。
 */
export function goNextReview() {
  const store = useReviewStore()
  const next = store.nextType()

  if (next === 'word') {
    uni.redirectTo({ url: '/pages/review/card' })
    return
  }
  if (next === 'poem') {
    uni.redirectTo({ url: '/pages/review/recite?from=queue' })
    return
  }
  if (next === 'wrong') {
    uni.redirectTo({ url: '/pages/review/wrong' })
    return
  }

  store.finishRound().finally(() => {
    uni.redirectTo({ url: '/pages/review/index' })
  })
}

/** 去掉标点和空白，只比汉字 */
export function stripPunct(text) {
  return String(text || '').replace(/[\s，。！？；：、“”‘’（）《》〈〉·,.!?;:'"()\-]/g, '')
}

/**
 * 逐句接龙：给上一句，写下一句，不给字数和首字。
 * from=redo 时只重做上次错的句子。
 */
export function buildReciteTasks(lines, options = {}) {
  const { from = 'list', redo = [] } = options
  if (from === 'redo' && redo.length) {
    return redo.map((item) => ({ prompt: item.prompt, expected: item.expected }))
  }
  const list = Array.isArray(lines) ? lines : []
  return list.slice(1).map((line, i) => ({ prompt: list[i], expected: line }))
}

export function compareLine(expected, input) {
  const target = stripPunct(expected)
  const typed = stripPunct(input)
  if (target === typed) return { correct: true, wrongPositions: [] }

  const positions = []
  const len = Math.max(target.length, typed.length)
  for (let i = 0; i < len; i += 1) {
    if (target[i] !== typed[i]) positions.push(i)
  }
  return { correct: false, wrongPositions: positions }
}
