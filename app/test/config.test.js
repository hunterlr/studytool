import { describe, expect, it } from 'vitest'
import {
  childColor,
  defaultEditionName,
  gradeLabel,
  subjectAvailableForGrade,
  subjectByName,
} from '../src/config/subjects'

describe('年级显示', () => {
  it('1–9 年级都有中文名', () => {
    expect(gradeLabel(1)).toBe('一年级')
    expect(gradeLabel(4)).toBe('四年级')
    expect(gradeLabel(7)).toBe('七年级')
  })
})

describe('学科可用范围', () => {
  it('英语 3 年级起，物理 8 年级，化学 9 年级', () => {
    expect(subjectAvailableForGrade('en', 2)).toBe(false)
    expect(subjectAvailableForGrade('en', 3)).toBe(true)
    expect(subjectAvailableForGrade('ph', 7)).toBe(false)
    expect(subjectAvailableForGrade('ph', 8)).toBe(true)
    expect(subjectAvailableForGrade('ch', 8)).toBe(false)
    expect(subjectAvailableForGrade('ch', 9)).toBe(true)
  })

  it('语文数学全年级都有，其余初中才有', () => {
    expect(subjectAvailableForGrade('zh', 1)).toBe(true)
    expect(subjectAvailableForGrade('ma', 9)).toBe(true)
    expect(subjectAvailableForGrade('hi', 6)).toBe(false)
    expect(subjectAvailableForGrade('hi', 7)).toBe(true)
  })
})

describe('默认版本', () => {
  it('小学与初中各按学段取默认', () => {
    expect(defaultEditionName('ma', 4)).toBe('苏教版')
    expect(defaultEditionName('ma', 7)).toBe('沪科版')
    expect(defaultEditionName('en', 4)).toBe('人教PEP')
    expect(defaultEditionName('en', 7)).toBe('外研版')
    expect(defaultEditionName('ph', 7)).toBe(null)
  })
})

describe('孩子色块', () => {
  it('按序号循环取色', () => {
    expect(childColor(0)).toBe(childColor(4))
    expect(childColor(0)).not.toBe(childColor(1))
  })
})

describe('学科名反查', () => {
  it('能按中文名找到学科', () => {
    expect(subjectByName('英语')?.code).toBe('en')
    expect(subjectByName('没有这科')).toBe(null)
  })
})
