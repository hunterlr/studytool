import { defineStore } from 'pinia'
import { api } from '../api/client'
import { useSessionStore } from './session'

// 多个 tab 的 onShow 同时触发时只发一次请求
let inflight = null

export const useFamilyStore = defineStore('family', {
  state: () => ({
    family: null,
    children: [],
    entitlement: null,
    loaded: false,
  }),

  getters: {
    hasFamily: (state) => Boolean(state.family),
    currentChild(state) {
      const session = useSessionStore()
      return state.children.find((c) => c.id === session.currentChildId) || state.children[0] || null
    },
  },

  actions: {
    load(force = false) {
      if (inflight && !force) return inflight

      inflight = (async () => {
        const data = await api.getFamily()
        if (!data) {
          this.family = null
          this.children = []
          this.entitlement = null
          this.loaded = true
          return null
        }

        this.family = data.family
        this.children = data.children
        this.entitlement = data.entitlement
        this.loaded = true

        const session = useSessionStore()
        const stillThere = this.children.some((c) => c.id === session.currentChildId)
        if (!stillThere) session.setChild(this.children[0]?.id || '')

        return data
      })()

      return inflight.finally(() => {
        inflight = null
      })
    },

    async ensureFamily() {
      if (this.loaded) return this.family
      await this.load()
      return this.family
    },

    async create() {
      await api.createFamily({})
      return this.load()
    },

    async saveChild(payload) {
      const { child } = await api.saveChild(payload)
      await this.load()
      return child
    },

    async removeChild(id) {
      await api.deleteChild(id)
      await this.load()
    },
  },
})
