import { defineStore } from 'pinia'
import { api } from '../api/client'
import { patchSession, readSession } from '../utils/storage'

export const useSessionStore = defineStore('session', {
  state: () => ({
    token: '',
    expiresAt: 0,
    role: 'parent',
    currentChildId: '',
    passcode: '',
  }),

  getters: {
    isParent: (state) => state.role === 'parent',
    hasPasscode: (state) => Boolean(state.passcode),
  },

  actions: {
    restore() {
      const s = readSession()
      if (!s) return
      this.token = s.token || ''
      this.expiresAt = s.expiresAt || 0
      this.role = s.role === 'child' ? 'child' : 'parent'
      this.currentChildId = s.currentChildId || ''
      this.passcode = s.passcode || ''
    },

    persist() {
      patchSession({
        token: this.token,
        expiresAt: this.expiresAt,
        role: this.role,
        currentChildId: this.currentChildId,
        passcode: this.passcode,
      })
    },

    async ensureLogin() {
      const stillValid = this.token && this.expiresAt - Date.now() > 60 * 1000
      if (stillValid) return
      const data = await api.login()
      this.token = data.token
      this.expiresAt = data.expiresAt
      this.persist()
    },

    setRole(role) {
      this.role = role === 'child' ? 'child' : 'parent'
      this.persist()
    },

    setChild(childId) {
      this.currentChildId = childId
      this.persist()
    },

    setPasscode(code) {
      this.passcode = code || ''
      this.persist()
    },

    checkPasscode(code) {
      return Boolean(this.passcode) && this.passcode === code
    },
  },
})
