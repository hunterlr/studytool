// 听写用到的小工具：判分、抽词、音频地址
export function normalizeEn(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

/**
 * 客户端即时判分，规则与服务端一致
 * @returns {{ result: 'correct'|'wrong'|'hinted'|'skipped', wrongPositions: number[] }}
 */
export function judgeWord(word, input, { hinted = false, skipped = false } = {}) {
  if (skipped) return { result: 'skipped', wrongPositions: [] }
  if (hinted) return { result: 'hinted', wrongPositions: [] }

  if (word.subject === 'en') {
    const accepted = [word.text, ...(Array.isArray(word.answers) ? word.answers : [])]
    const ok = accepted.some((a) => normalizeEn(a) === normalizeEn(input))
    return { result: ok ? 'correct' : 'wrong', wrongPositions: [] }
  }

  const target = String(word.text)
  const typed = String(input ?? '').trim()
  if (target === typed) return { result: 'correct', wrongPositions: [] }

  const positions = []
  const len = Math.max(target.length, typed.length)
  for (let i = 0; i < len; i += 1) {
    if (target[i] !== typed[i]) positions.push(i)
  }
  return { result: 'wrong', wrongPositions: positions }
}

export function shuffle(list) {
  const arr = [...list]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function pickWords(words, count) {
  const total = Number(count) || 0
  if (!total || total >= words.length) return shuffle(words)
  return shuffle(words).slice(0, total)
}

export function audioUrl(path) {
  if (!path) return ''
  const base = (import.meta.env.VITE_PUBLIC_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '')
  return `${base}${path}`
}

export const MODES = {
  en: [
    { key: 'meaning', name: '看中文写词', desc: '默认（暂无读音）' },
    { key: 'listen', name: '听音写词', desc: '有音频后用' },
  ],
  zh: [
    { key: 'pinyin', name: '看拼音写词', desc: '默认' },
    { key: 'listen', name: '听音写词', desc: '' },
  ],
}

export function modeName(subject, mode) {
  return MODES[subject]?.find((m) => m.key === mode)?.name || ''
}
