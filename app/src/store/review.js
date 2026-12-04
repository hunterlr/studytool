import { defineStore } from 'pinia'
import { api } from '../api/client'

// 一轮复习的临时队列：单词 → 古诗文 → 错词，走完调 finish
export const useReviewStore = defineStore('review', {
  state: () => ({
    mode: '', // due | new | poem
    childId: '',
    words: [],
    poems: [],
    wrongs: [],
    currentWord: null,
    currentPoem: null,
    currentWrong: null,
    finished: false,
    reciteTasks: [],
    reciteWrong: [],
    totalWords: 0,
    doneWords: 0,
    doneRefs: [],
  }),

  getters: {
    remaining: (state) => state.words.length + state.poems.length + state.wrongs.length,
  },

  actions: {
    setQueue(items, childId) {
      this.mode = 'due'
      this.childId = childId
      this.finished = false
      this.words = items
        .filter((i) => i.type === 'word')
        .map((i) => ({ refId: i.refId, step: i.step, ...i.word }))
      this.totalWords = this.words.length
      this.doneWords = 0
      this.doneRefs = []
      this.poems = items.filter((i) => i.type === 'poem').map((i) => ({ refId: i.refId, ...i.poem }))
      this.wrongs = items
        .filter((i) => i.type === 'wrong')
        .map((i) => ({ refId: i.refId, ...i.wrong }))
    },

    setNewWords(words, childId) {
      this.mode = 'new'
      this.childId = childId
      this.finished = false
      this.words = words.map((w) => ({ refId: w.id, ...w }))
      this.totalWords = this.words.length
      this.doneWords = 0
      this.doneRefs = []
      this.poems = []
      this.wrongs = []
    },

    nextType() {
      if (this.words.length) return 'word'
      if (this.poems.length) return 'poem'
      if (this.wrongs.length) return 'wrong'
      return 'done'
    },

    takeWord() {
      this.currentWord = this.words.shift() || null
      if (this.currentWord) this.doneRefs.push(this.currentWord.refId)
      return this.currentWord
    },

    takePoem() {
      this.currentPoem = this.poems.shift() || null
      if (this.currentPoem) this.doneRefs.push(this.currentPoem.refId)
      return this.currentPoem
    },

    takeWrong() {
      this.currentWrong = this.wrongs.shift() || null
      if (this.currentWrong) this.doneRefs.push(this.currentWrong.refId)
      return this.currentWrong
    },

    async finishRound() {
      if (this.finished || !this.childId) return
      this.finished = true
      try {
        await api.finishReview(this.childId, this.doneRefs)
      } catch (err) {
        // 打卡失败不影响复习结果
      }
    },

    reset() {
      this.mode = ''
      this.childId = ''
      this.words = []
      this.poems = []
      this.wrongs = []
      this.currentWord = null
      this.currentPoem = null
      this.currentWrong = null
      this.finished = false
      this.reciteTasks = []
      this.reciteWrong = []
      this.totalWords = 0
      this.doneWords = 0
      this.doneRefs = []
    },
  },
})
