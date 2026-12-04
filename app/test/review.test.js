import { describe, expect, it } from 'vitest'
import { compareLine, buildReciteTasks, stripPunct } from '../src/utils/reviewFlow'

describe('默写判分', () => {
  it('标点不计', () => {
    expect(stripPunct('水何澹澹，山岛竦峙。')).toBe('水何澹澹山岛竦峙')
    expect(compareLine('山岛竦峙。', '山岛竦峙').correct).toBe(true)
  })

  it('错一个字能标出位置', () => {
    const res = compareLine('山岛竦峙。', '山岛耸峙')
    expect(res.correct).toBe(false)
    expect(res.wrongPositions).toEqual([2])
  })

  it('错两个字返回两个位置', () => {
    const res = compareLine('树木丛生，百草丰茂。', '树木从生，百草丰荗')
    expect(res.correct).toBe(false)
    expect(res.wrongPositions.length).toBe(2)
  })

  it('多字少字都算错', () => {
    expect(compareLine('秋风萧瑟', '秋风萧瑟起').correct).toBe(false)
    expect(compareLine('秋风萧瑟', '秋风萧').correct).toBe(false)
  })
})

describe('逐句接龙排题', () => {
  const lines = ['东临碣石，以观沧海。', '水何澹澹，山岛竦峙。', '树木丛生，百草丰茂。']

  it('第一句当提示，不单独出题', () => {
    const tasks = buildReciteTasks(lines)
    expect(tasks.length).toBe(2)
    expect(tasks[0]).toEqual({ prompt: lines[0], expected: lines[1] })
    expect(tasks[1].prompt).toBe(lines[1])
  })

  it('一句的篇目不出题', () => {
    expect(buildReciteTasks(['秋风萧瑟，洪波涌起。']).length).toBe(0)
  })

  it('重做错句只保留错的那几句', () => {
    const redo = [{ prompt: lines[0], expected: lines[1], input: '错的', correct: false }]
    const tasks = buildReciteTasks(lines, { from: 'redo', redo })
    expect(tasks.length).toBe(1)
    expect(tasks[0].expected).toBe(lines[1])
  })

  it('重做列表为空时回到整篇', () => {
    expect(buildReciteTasks(lines, { from: 'redo', redo: [] }).length).toBe(2)
  })
})