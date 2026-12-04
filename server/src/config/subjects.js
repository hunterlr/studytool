// 学科代码与显示名，以及各学段的默认版本（不入库）
export const SUBJECTS = [
  { code: 'zh', name: '语文', primary: '人教部编版', middle: '人教部编版' },
  { code: 'ma', name: '数学', primary: '苏教版', middle: '沪科版' },
  { code: 'en', name: '英语', primary: '人教PEP', middle: '外研版' },
  { code: 'mo', name: '道德与法治', primary: null, middle: '人教部编版' },
  { code: 'hi', name: '历史', primary: null, middle: '人教部编版' },
  { code: 'ph', name: '物理', primary: null, middle: '沪科版' },
  { code: 'ch', name: '化学', primary: null, middle: '人教版' },
  { code: 'ge', name: '地理', primary: null, middle: '商务星球版' },
  { code: 'bi', name: '生物', primary: null, middle: '苏教版' },
]

const BY_CODE = new Map(SUBJECTS.map((s) => [s.code, s]))
const BY_NAME = new Map(SUBJECTS.map((s) => [s.name, s]))

export function subjectByCode(code) {
  return BY_CODE.get(code) || null
}

export function subjectByName(name) {
  return BY_NAME.get(name) || null
}

export function subjectName(code) {
  return BY_CODE.get(code)?.name || code
}

// 某年级是否用这门学科：英语 3 年级起，物理 8 年级起，化学 9 年级，其余初中科目 7 年级起
export function subjectAvailableForGrade(code, grade) {
  if (code === 'en') return grade >= 3
  if (code === 'ph') return grade >= 8
  if (code === 'ch') return grade >= 9
  if (['mo', 'hi', 'ge', 'bi'].includes(code)) return grade >= 7
  return code === 'zh' || code === 'ma'
}

export function defaultEditionName(code, grade) {
  const subject = BY_CODE.get(code)
  if (!subject) return null
  return grade <= 6 ? subject.primary : subject.middle
}
