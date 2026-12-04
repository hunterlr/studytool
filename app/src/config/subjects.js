export const GRADE_NAMES = ['一', '二', '三', '四', '五', '六', '七', '八', '九']

export const SUBJECTS = [
  { code: 'zh', name: '语文', color: '#f08c3c', primary: '人教部编版', middle: '人教部编版' },
  { code: 'ma', name: '数学', color: '#3b6ef5', primary: '苏教版', middle: '沪科版' },
  { code: 'en', name: '英语', color: '#18a978', primary: '人教PEP', middle: '外研版' },
  { code: 'mo', name: '道德与法治', color: '#c2417c', primary: null, middle: '人教部编版' },
  { code: 'hi', name: '历史', color: '#8a6a3c', primary: null, middle: '人教部编版' },
  { code: 'ph', name: '物理', color: '#7a5cf0', primary: null, middle: '沪科版' },
  { code: 'ch', name: '化学', color: '#e5484d', primary: null, middle: '人教版' },
  { code: 'ge', name: '地理', color: '#2b8fa8', primary: null, middle: '商务星球版' },
  { code: 'bi', name: '生物', color: '#4a9c4a', primary: null, middle: '苏教版' },
]

export function subjectByName(name) {
  return SUBJECTS.find((s) => s.name === name) || null
}

export function subjectAvailableForGrade(code, grade) {
  if (code === 'en') return grade >= 3
  if (code === 'ph') return grade >= 8
  if (code === 'ch') return grade >= 9
  if (['mo', 'hi', 'ge', 'bi'].includes(code)) return grade >= 7
  return code === 'zh' || code === 'ma'
}

export function defaultEditionName(code, grade) {
  const subject = SUBJECTS.find((s) => s.code === code)
  if (!subject) return null
  if (!subjectAvailableForGrade(code, grade)) return null
  return grade <= 6 ? subject.primary : subject.middle
}

export function gradeLabel(grade) {
  return `${GRADE_NAMES[grade - 1] || grade}年级`
}

export function childColor(index) {
  return ['#3b6ef5', '#f08c3c', '#18a978', '#7a5cf0'][index % 4]
}
