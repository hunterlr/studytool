import { defineStore } from 'pinia'
import { api } from '../api/client'
import { pickWords } from '../utils/dictation'

export const useDictationStore = defineStore('dictation', {
  state: () => ({
    // { childId, subject, textbookId, lessonIds, mode, count, from }
    config: null,
    pool: [],
    words: [],
    result: null,
  }),

  getters: {
    hasRun: (state) => state.words.length > 0,
  },

  actions: {
    setRun(config, pool, words) {
      this.config = config
      this.pool = pool
      this.words = words
      this.result = null
    },

    // 再来一轮：从同一个池子里重新抽
    reshuffle() {
      if (!this.pool.length) return false
      this.words = pickWords(this.pool, this.config?.count || 0)
      this.result = null
      return true
    },

    // 错词复听：只留本轮错词
    onlyWrong(wordIds) {
      const set = new Set(wordIds)
      const words = this.pool.filter((w) => set.has(w.id))
      if (!words.length) return false
      this.words = words
      this.result = null
      return true
    },

    async submit(items) {
      const { childId, subject, textbookId, lessonIds, mode } = this.config
      const result = await api.finishDictation({
        childId,
        subject,
        textbookId,
        lessonIds,
        mode,
        inputMode: 'typing',
        items,
      })
      this.result = result
      return result
    },

    reset() {
      this.config = null
      this.pool = []
      this.words = []
      this.result = null
    },
  },
})
